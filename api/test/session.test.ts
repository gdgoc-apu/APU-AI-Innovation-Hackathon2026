import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import jwt from 'jsonwebtoken'
import {
  JWT_SECRET,
  USER_ID,
  buildApp,
  memoryStore,
  sessionToken,
  testConfig,
} from './harness'

test('the API answers for a signed-in participant and refuses everyone else', async (t) => {
  const store = memoryStore()
  await store.save('', USER_ID, {
    icName: 'Nur Aisyah Rahman',
    university: 'Asia Pacific University',
    course: 'Computer Science',
    studyYear: 2,
    whatsapp: '+60123456789',
    consented: true,
  })
  const app = await buildApp(memoryStore())
  const onboardedApp = await buildApp(store)
  const server = app.getHttpServer()

  try {
    await t.test('liveness needs no token', async () => {
      const response = await request(server).get('/health')
      assert.equal(response.status, 200)
      assert.deepEqual(response.body, { status: 'ok' })
    })

    await t.test('a request with no token is rejected', async () => {
      const response = await request(server).get('/v1/session')
      assert.equal(response.status, 401)
    })

    await t.test('an unusable authorization header is rejected', async () => {
      const response = await request(server)
        .get('/v1/session')
        .set('Authorization', 'Bearer not-a-token')
      assert.equal(response.status, 401)
    })

    await t.test('a valid token identifies the caller', async () => {
      const response = await request(server)
        .get('/v1/session')
        .set('Authorization', `Bearer ${sessionToken()}`)
      assert.equal(response.status, 200)
      assert.equal(response.body.user.id, USER_ID)
      assert.equal(response.body.user.email, 'leader@example.com')
    })

    await t.test('a caller with no profile has not onboarded', async () => {
      const response = await request(server)
        .get('/v1/session')
        .set('Authorization', `Bearer ${sessionToken()}`)
      assert.equal(response.status, 200)
      assert.equal(response.body.onboarded, false)
    })

    await t.test('a caller on a team is reported as such', async () => {
      const memberStore = memoryStore()
      memberStore.teams.add(USER_ID)
      const memberApp = await buildApp(memberStore)
      try {
        const response = await request(memberApp.getHttpServer())
          .get('/v1/session')
          .set('Authorization', `Bearer ${sessionToken()}`)
        assert.equal(response.status, 200)
        assert.equal(response.body.onTeam, true)
      } finally {
        await memberApp.close()
      }
    })

    await t.test('a caller with a profile has onboarded', async () => {
      const response = await request(onboardedApp.getHttpServer())
        .get('/v1/session')
        .set('Authorization', `Bearer ${sessionToken()}`)
      assert.equal(response.status, 200)
      assert.equal(response.body.onboarded, true)
    })

    await t.test('an expired token is rejected', async () => {
      const expired = jwt.sign({ email: 'leader@example.com' }, JWT_SECRET, {
        subject: USER_ID,
        issuer: `${testConfig.supabaseUrl}/auth/v1`,
        audience: 'authenticated',
        algorithm: 'HS256',
        expiresIn: '-1m',
      })
      const response = await request(server)
        .get('/v1/session')
        .set('Authorization', `Bearer ${expired}`)
      assert.equal(response.status, 401)
    })

    await t.test('a token issued for another project is rejected', async () => {
      const foreign = sessionToken(USER_ID, {
        issuer: 'https://another-project.supabase.co/auth/v1',
      })
      const response = await request(server)
        .get('/v1/session')
        .set('Authorization', `Bearer ${foreign}`)
      assert.equal(response.status, 401)
    })

    await t.test('a token signed with another secret is rejected', async () => {
      const forged = sessionToken(
        USER_ID,
        {},
        'a-different-secret-that-is-long-enough',
      )
      const response = await request(server)
        .get('/v1/session')
        .set('Authorization', `Bearer ${forged}`)
      assert.equal(response.status, 401)
    })
  } finally {
    await app.close()
    await onboardedApp.close()
  }
})
