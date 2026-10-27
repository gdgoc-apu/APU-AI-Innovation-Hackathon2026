import { test } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import {
  buildApp,
  OTHER_USER_ID,
  sessionToken,
  uploadDoubles,
  USER_ID,
} from './harness'

test('uploads are one-shot signed targets that belong to one caller', async (t) => {
  const doubles = uploadDoubles()
  const app = await buildApp(undefined, doubles)
  const server = app.getHttpServer()
  const auth = (token = sessionToken()) => ({
    Authorization: `Bearer ${token}`,
  })
  const post = (path: string, body: unknown, token?: string) =>
    request(server)
      .post(path)
      .set(auth(token))
      .send(body as object)

  try {
    await t.test('a caller must be signed in', async () => {
      const response = await request(server)
        .post('/v1/uploads/sign')
        .send({ kind: 'deck', fileName: 'deck.pdf', size: 1024 })
      assert.equal(response.status, 401)
    })

    await t.test('an unknown file kind is refused by name', async () => {
      const response = await post('/v1/uploads/sign', {
        kind: 'trophy',
        fileName: 'a.pdf',
        size: 1,
      })
      assert.equal(response.status, 422)
      assert.equal(response.body.code, 'invalid_upload')
      assert.equal(response.body.message, 'Choose a pitch deck or a resume.')
    })

    await t.test('a file past the published limit is refused', async () => {
      const response = await post('/v1/uploads/sign', {
        kind: 'deck',
        fileName: 'deck.pdf',
        contentType: 'application/pdf',
        size: 10 * 1024 * 1024 + 1,
      })
      assert.equal(response.status, 422)
      assert.match(response.body.message, /10 MB/)
    })

    await t.test('a wrong file type names the accepted type', async () => {
      const response = await post('/v1/uploads/sign', {
        kind: 'deck',
        fileName: 'notes.txt',
        contentType: 'text/plain',
        size: 1024,
      })
      assert.equal(response.status, 422)
      assert.match(response.body.message, /application\/pdf/)
    })

    let key = ''
    await t.test('a valid deck is signed under the caller prefix', async () => {
      const response = await post('/v1/uploads/sign', {
        kind: 'deck',
        fileName: 'Deck.PDF',
        contentType: 'application/pdf',
        size: 2 * 1024 * 1024,
      })
      assert.equal(response.status, 201)
      assert.ok(response.body.key.startsWith(`${USER_ID}/`))
      assert.ok(response.body.key.endsWith('.pdf'))
      assert.match(response.body.url, /storage\.test\/upload/)
      key = response.body.key
      assert.equal(doubles.storage.signed.length, 1)
    })

    await t.test('a resume is signed against the resume bucket', async () => {
      const response = await post('/v1/uploads/sign', {
        kind: 'resume',
        fileName: 'cv.pdf',
        contentType: 'application/pdf',
        size: 2048,
      })
      assert.equal(response.status, 201)
      assert.equal(doubles.storage.signed[1]?.bucket, 'test-resumes')
    })

    await t.test('a caller downloads their own file', async () => {
      const response = await post('/v1/uploads/download', {
        kind: 'deck',
        key,
      })
      assert.equal(response.status, 201)
      assert.match(response.body.url, /storage\.test\/download\/test-decks/)
    })

    await t.test('another participant cannot download it', async () => {
      const response = await post(
        '/v1/uploads/download',
        { kind: 'deck', key },
        sessionToken(OTHER_USER_ID),
      )
      assert.equal(response.status, 403)
      assert.equal(response.body.code, 'forbidden')
    })

    await t.test(
      'an organiser can be granted a file outside their prefix',
      async () => {
        doubles.access.organisers.add(OTHER_USER_ID)
        const response = await post(
          '/v1/uploads/download',
          { kind: 'deck', key },
          sessionToken(OTHER_USER_ID),
        )
        assert.equal(response.status, 201)
        assert.match(response.body.url, /storage\.test\/download/)
        doubles.access.organisers.delete(OTHER_USER_ID)
      },
    )

    await t.test(
      'a key that is not an accepted type is not found',
      async () => {
        const response = await post('/v1/uploads/download', {
          kind: 'deck',
          key: `${USER_ID}/notes.txt`,
        })
        assert.equal(response.status, 404)
      },
    )

    await t.test(
      'a caller removes their own file but not a stranger key',
      async () => {
        const own = await request(server)
          .post('/v1/uploads/remove')
          .set(auth())
          .send({ kind: 'deck', key })
        assert.equal(own.status, 204)
        assert.equal(doubles.storage.removed.length, 1)
        const stranger = await request(server)
          .post('/v1/uploads/remove')
          .set(auth())
          .send({ kind: 'deck', key: `${OTHER_USER_ID}/abc.pdf` })
        assert.equal(stranger.status, 403)
        assert.equal(doubles.storage.removed.length, 1)
      },
    )

    await t.test('a video is no longer an upload kind', async () => {
      const response = await post('/v1/uploads/sign', {
        kind: 'video',
        fileName: 'demo.mp4',
        contentType: 'video/mp4',
        size: 1024,
      })
      assert.equal(response.status, 422)
      assert.equal(response.body.message, 'Choose a pitch deck or a resume.')
    })
  } finally {
    await app.close()
  }
})
