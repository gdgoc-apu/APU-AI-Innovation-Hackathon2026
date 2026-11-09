import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SubmissionStoreError,
  SupabaseSubmissionStore,
} from '../src/submissions/submission-store'
import { testConfig, USER_ID } from './harness'

/**
 * A database that is behind the API answers with an unknown-column error, which used to
 * reach the caller as "try again in a moment" and send everyone hunting for a bug in the
 * form. The in-memory store cannot see a column that does not exist, so these cases answer
 * the real store from a stubbed fetch.
 */

type Answer = { status: number; body: unknown }

function stubPostgrest(answer: Answer) {
  const original = globalThis.fetch
  globalThis.fetch = (async () =>
    new Response(JSON.stringify(answer.body), {
      status: answer.status,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch
  return () => {
    globalThis.fetch = original
  }
}

const draft = {
  team_name: 'TestTeam',
  project_title: '',
  track_id: '',
  summary: '',
  repository_url: '',
  demo_url: '',
  website_url: '',
}

const unknownColumn = {
  status: 400,
  body: {
    code: '42703',
    details: null,
    hint: 'Perhaps you meant to reference the column "submissions.repository_url".',
    message: 'column submissions.demo_url does not exist',
  },
}

/** A save must name the mismatch rather than invite a retry that cannot work. */
async function assertNamesTheSchema(draftVersion: number | null) {
  await assert.rejects(
    new SupabaseSubmissionStore(testConfig).save(
      'token',
      'b66488a2-9f14-4a7f-866e-c19988e6ad3d',
      draft,
      draftVersion,
    ),
    (error: unknown) => {
      assert.ok(error instanceof SubmissionStoreError)
      assert.equal(error.kind, 'unavailable')
      assert.match(error.message, /schema/)
      assert.doesNotMatch(error.message, /try again/i)
      return true
    },
  )
}

test('a column the database is missing is reported as a schema mismatch', async (t) => {
  t.after(stubPostgrest(unknownColumn))
  await t.test('a first save is refused with the reason', async () => {
    await assertNamesTheSchema(null)
  })
  await t.test('a later save reports the same reason', async () => {
    await assertNamesTheSchema(1)
  })
})

test('a refusal raised by the submission trigger keeps its own words', async (t) => {
  t.after(
    stubPostgrest({
      status: 400,
      body: {
        code: '23514',
        message: 'Upload your pitch deck before submitting.',
      },
    }),
  )
  await assert.rejects(
    new SupabaseSubmissionStore(testConfig).save('token', USER_ID, draft, 1),
    (error: unknown) => {
      assert.ok(error instanceof SubmissionStoreError)
      assert.equal(error.kind, 'conflict')
      assert.equal(error.message, 'Upload your pitch deck before submitting.')
      return true
    },
  )
})
