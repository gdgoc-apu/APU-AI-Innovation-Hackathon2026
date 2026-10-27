import assert from 'node:assert/strict'
import test from 'node:test'
import { ServiceUnavailableException } from '@nestjs/common'
import request from 'supertest'
import { AccountService } from '../src/account/account.service'
import { RolesStoreError } from '../src/account/roles-store'
import {
  MemoryJudgeStore,
  MemoryReviewStore,
  USER_ID,
  buildApp,
  sessionToken,
} from './harness'

/** Marks the caller's account with exactly the roles named. */
async function appWith(roles: { organizer?: boolean; judge?: boolean }) {
  const review = new MemoryReviewStore()
  const judge = new MemoryJudgeStore()
  review.organiserIds = new Set(roles.organizer ? [USER_ID] : [])
  judge.judgeIds = new Set(roles.judge ? [USER_ID] : [])
  const app = await buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    review,
    judge,
  )
  return app
}

async function readRoles(app: Awaited<ReturnType<typeof buildApp>>) {
  const response = await request(app.getHttpServer())
    .get('/v1/me')
    .set({ Authorization: `Bearer ${sessionToken(USER_ID)}` })
  return { status: response.status, body: response.body as unknown }
}

test('an organiser alone is answered with the organiser role only', async (t) => {
  const app = await appWith({ organizer: true })
  t.after(() => app.close())
  const { status, body } = await readRoles(app)
  assert.equal(status, 200)
  assert.deepEqual(body, { organizer: true, judge: false })
})

test('a judge alone is answered with the judge role only', async (t) => {
  const app = await appWith({ judge: true })
  t.after(() => app.close())
  const { status, body } = await readRoles(app)
  assert.equal(status, 200)
  assert.deepEqual(body, { organizer: false, judge: true })
})

test('an account holding both roles is told both', async (t) => {
  const app = await appWith({ organizer: true, judge: true })
  t.after(() => app.close())
  const { status, body } = await readRoles(app)
  assert.equal(status, 200)
  assert.deepEqual(body, { organizer: true, judge: true })
})

test('an account with neither role is told so rather than refused', async (t) => {
  const app = await appWith({})
  t.after(() => app.close())
  const { status, body } = await readRoles(app)
  assert.equal(status, 200)
  assert.deepEqual(body, { organizer: false, judge: false })
})

test('a lookup that cannot be answered becomes an unavailable answer, not "no roles"', async () => {
  const service = new AccountService({
    read: async () => {
      throw new RolesStoreError('the role tables could not be read')
    },
  })
  await assert.rejects(
    () => service.roles('token', USER_ID),
    (error: unknown) =>
      error instanceof ServiceUnavailableException &&
      (error.getResponse() as { code?: string }).code === 'unavailable',
  )
})

test('the roles of an unauthenticated caller are not disclosed', async (t) => {
  const app = await appWith({ organizer: true })
  t.after(() => app.close())
  const response = await request(app.getHttpServer()).get('/v1/me')
  assert.equal(response.status, 401)
})
