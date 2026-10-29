import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import {
  ADDS_PER_MINUTE,
  RedisInstitutionAddLimit,
} from '../src/institutions/add-limit'
import { RedisInstitutionCache } from '../src/institutions/institution-cache'
import {
  MemoryInstitutionCache,
  MemoryInstitutionStore,
  buildApp,
  sessionToken,
} from './harness'

const canonicalApu = 'Asia Pacific University of Technology & Innovation (APU)'

const catalogueApp = (
  store = new MemoryInstitutionStore(),
  cache = new MemoryInstitutionCache(),
) =>
  buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    store,
    cache,
  )

test('a participant reads the institution catalogue', async (t) => {
  const app = await catalogueApp()
  const server = app.getHttpServer()
  const auth = sessionToken()

  try {
    await t.test('the list comes back alphabetically', async () => {
      const response = await request(server)
        .get('/v1/institutions')
        .set('Authorization', `Bearer ${auth}`)
      assert.equal(response.status, 200)
      assert.deepEqual(response.body.institutions, [
        'AIMST University',
        canonicalApu,
        'Sunway University',
        'Universiti Malaya (UM)',
      ])
    })

    await t.test('reading the list needs a session', async () => {
      const response = await request(server).get('/v1/institutions')
      assert.equal(response.status, 401)
    })
  } finally {
    await app.close()
  }
})

test('a participant adds an institution the list is missing', async (t) => {
  const store = new MemoryInstitutionStore()
  const app = await catalogueApp(store)
  const server = app.getHttpServer()
  const auth = `Bearer ${sessionToken()}`

  try {
    await t.test('the new name is stored and listed', async () => {
      const response = await request(server)
        .post('/v1/institutions')
        .set('Authorization', auth)
        .send({ name: '  Institut   Teknologi Baharu ' })
      assert.equal(response.status, 201)
      assert.equal(response.body.name, 'Institut Teknologi Baharu')
      assert.deepEqual(store.added, ['Institut Teknologi Baharu'])

      const listed = await request(server)
        .get('/v1/institutions')
        .set('Authorization', auth)
      assert.ok(listed.body.institutions.includes('Institut Teknologi Baharu'))
    })

    await t.test(
      'a re-spelled name answers with the existing entry',
      async () => {
        const response = await request(server)
          .post('/v1/institutions')
          .set('Authorization', auth)
          .send({ name: 'aimst  UNIVERSITY' })
        assert.equal(response.status, 201)
        assert.equal(response.body.name, 'AIMST University')
        assert.deepEqual(store.added, ['Institut Teknologi Baharu'])
      },
    )

    await t.test('a blank or short name is refused', async () => {
      for (const name of ['', '   ', 'A']) {
        const response = await request(server)
          .post('/v1/institutions')
          .set('Authorization', auth)
          .send({ name })
        assert.equal(response.status, 422, `name ${JSON.stringify(name)}`)
        assert.equal(response.body.code, 'invalid_institution')
        assert.equal(
          response.body.message,
          'Institution name must be at least 2 characters.',
        )
      }
    })

    await t.test('an overlong name is refused', async () => {
      const response = await request(server)
        .post('/v1/institutions')
        .set('Authorization', auth)
        .send({ name: 'x'.repeat(121) })
      assert.equal(response.status, 422)
      assert.equal(
        response.body.message,
        'Institution name must be 120 characters or fewer.',
      )
    })

    await t.test('adding a name needs a session', async () => {
      const response = await request(server)
        .post('/v1/institutions')
        .send({ name: 'Anonymous College' })
      assert.equal(response.status, 401)
    })
  } finally {
    await app.close()
  }
})

test('the catalogue is served from the cache between reads', async (t) => {
  const store = new MemoryInstitutionStore()
  const cache = new MemoryInstitutionCache()
  const app = await catalogueApp(store, cache)
  const server = app.getHttpServer()
  const auth = `Bearer ${sessionToken()}`

  const read = () =>
    request(server).get('/v1/institutions').set('Authorization', auth)

  try {
    await t.test('the first read fills the cache', async () => {
      const response = await read()
      assert.equal(response.status, 200)
      assert.equal(store.reads, 1)
      assert.ok(cache.names?.includes(canonicalApu))
    })

    await t.test('a second read does not reach the database', async () => {
      const response = await read()
      assert.equal(response.status, 200)
      assert.equal(response.body.institutions.length, 4)
      assert.equal(store.reads, 1)
    })

    await t.test('a stored list answers on its own', async () => {
      cache.names = ['Cached College']
      const response = await read()
      assert.deepEqual(response.body.institutions, ['Cached College'])
      assert.equal(store.reads, 1)
    })

    await t.test('adding a name drops the stored list', async () => {
      const added = await request(server)
        .post('/v1/institutions')
        .set('Authorization', auth)
        .send({ name: 'Institut Teknologi Baharu' })
      assert.equal(added.status, 201)
      assert.equal(cache.clears, 1)
      assert.equal(cache.names, null)

      const response = await read()
      assert.ok(
        response.body.institutions.includes('Institut Teknologi Baharu'),
        'the name added a moment ago is offered by the next read',
      )
      assert.equal(store.reads, 2)
    })
  } finally {
    await app.close()
  }
})

test('adding institutions is limited per participant', async (t) => {
  const store = new MemoryInstitutionStore()
  const app = await catalogueApp(store)
  const server = app.getHttpServer()

  const add = (userId: string, name: string) =>
    request(server)
      .post('/v1/institutions')
      .set('Authorization', `Bearer ${sessionToken(userId)}`)
      .send({ name })

  try {
    await t.test('thirty adds in a minute go through', async () => {
      for (let index = 0; index < ADDS_PER_MINUTE; index += 1) {
        const response = await add('busy-user', `College Number ${index}`)
        assert.equal(response.status, 201, `add ${index + 1}`)
      }
    })

    await t.test('the next add in the same minute is refused', async () => {
      const response = await add('busy-user', 'One Too Many College')
      assert.equal(response.status, 429)
      assert.equal(response.body.code, 'institution_add_limited')
      assert.ok(!store.added.includes('One Too Many College'))
    })

    await t.test('another participant still has their own budget', async () => {
      const response = await add('quiet-user', 'Quiet College')
      assert.equal(response.status, 201)
    })
  } finally {
    await app.close()
  }
})

test('an unreachable Redis lets adds through', async () => {
  const limit = new RedisInstitutionAddLimit('redis://127.0.0.1:1')
  assert.equal(await limit.take('some-user'), true)
})

test('an unreachable Redis leaves the catalogue to the database', async () => {
  // Port 1 refuses the connection at once, which is the case of a Redis that is not running.
  const cache = new RedisInstitutionCache('redis://127.0.0.1:1')

  assert.equal(await cache.read(), null)
  await cache.write(['Cached College'])
  await cache.clear()
})
