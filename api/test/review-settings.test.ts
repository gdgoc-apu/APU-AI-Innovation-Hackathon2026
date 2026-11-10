import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ReviewStoreError,
  SupabaseReviewStore,
} from '../src/review/review-store'
import { testConfig, USER_ID } from './harness'

/**
 * The in-memory store cannot catch a malformed query: PostgREST is what refuses an
 * update with no row filter ("UPDATE requires a WHERE clause"). These cases answer
 * the real store's requests from a stubbed fetch so the filter is asserted.
 */

type Answer = { status: number; body: unknown }

function stubPostgrest(answer: (url: string, method: string) => Answer) {
  const requests: { url: string; method: string }[] = []
  globalThis.fetch = (async (
    input: Parameters<typeof fetch>[0],
    init?: Parameters<typeof fetch>[1],
  ) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url
    const method = init?.method ?? 'GET'
    requests.push({ url, method })
    const { status, body } = answer(url, method)
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    })
  }) as typeof fetch
  return requests
}

const deadline = '2026-11-10T15:59:00+00:00'

/** What the settings row looks like over PostgREST: a numeric column arrives as a string. */
const row = {
  submissions_open: true,
  deadline,
  auto_shortlist: true,
  auto_shortlist_threshold: '9.00',
}

function settingsAnswer(settings: Answer) {
  return (url: string): Answer =>
    url.includes('/portal_organizers')
      ? { status: 200, body: [{ user_id: USER_ID }] }
      : url.includes('/rpc/portal_shortlist_min_scores')
        ? { status: 200, body: 2 }
        : settings
}

test('reading the settings serves the score minimum from the database', async (t) => {
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  const requests = stubPostgrest(settingsAnswer({ status: 200, body: row }))

  const settings = await new SupabaseReviewStore(testConfig).settings(
    'token',
    USER_ID,
  )

  assert.deepEqual(settings, {
    submissionsOpen: true,
    deadline,
    autoShortlist: { enabled: true, threshold: 9, minimumScores: 2 },
  })
  const select = requests.find(
    (request) =>
      request.method === 'GET' && request.url.includes('/portal_settings'),
  )
  assert.ok(select, 'nothing read the settings row')
  for (const column of [
    'submissions_open',
    'deadline',
    'auto_shortlist',
    'auto_shortlist_threshold',
  ])
    assert.match(select.url, new RegExp(column))
})

test('saving the settings names the settings row it changes', async (t) => {
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  const requests = stubPostgrest(
    settingsAnswer({
      status: 200,
      body: {
        ...row,
        submissions_open: false,
        auto_shortlist: false,
        auto_shortlist_threshold: '8.75',
      },
    }),
  )

  const saved = await new SupabaseReviewStore(testConfig).setSettings(
    'token',
    USER_ID,
    {
      submissionsOpen: false,
      deadline,
      autoShortlist: { enabled: false, threshold: 8.75 },
    },
  )

  const update = requests.find((request) => request.method === 'PATCH')
  assert.ok(update, 'the store updated nothing')
  assert.match(
    update.url,
    /id=eq\.true/,
    'the settings update must carry a row filter, or PostgREST refuses it as unsafe',
  )
  assert.deepEqual(saved, {
    submissionsOpen: false,
    deadline,
    autoShortlist: { enabled: false, threshold: 8.75, minimumScores: 2 },
  })
})

test('a refused settings update is reported instead of looking saved', async (t) => {
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  stubPostgrest(
    settingsAnswer({
      status: 400,
      body: { code: '21000', message: 'UPDATE requires a WHERE clause' },
    }),
  )

  await assert.rejects(
    new SupabaseReviewStore(testConfig).setSettings('token', USER_ID, {
      submissionsOpen: true,
      deadline,
      autoShortlist: { enabled: true, threshold: 9 },
    }),
    (error: unknown) =>
      error instanceof ReviewStoreError && error.kind === 'unavailable',
  )
})

test('a caller who does not organise is not allowed to write the settings', async (t) => {
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  const requests = stubPostgrest(() => ({ status: 200, body: [] }))

  await assert.rejects(
    new SupabaseReviewStore(testConfig).setSettings('token', USER_ID, {
      submissionsOpen: true,
      deadline,
      autoShortlist: { enabled: true, threshold: 9 },
    }),
    (error: unknown) =>
      error instanceof ReviewStoreError && error.kind === 'not_organizer',
  )
  assert.equal(
    requests.some((request) => request.method === 'PATCH'),
    false,
    'a refused caller must not reach the settings table',
  )
})
