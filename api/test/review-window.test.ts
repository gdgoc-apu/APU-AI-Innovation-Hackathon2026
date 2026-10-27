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

function settingsAnswer(settings: Answer) {
  return (url: string): Answer =>
    url.includes('/portal_organizers')
      ? { status: 200, body: [{ user_id: USER_ID }] }
      : settings
}

test('saving the window names the settings row it changes', async (t) => {
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  const requests = stubPostgrest(
    settingsAnswer({
      status: 200,
      body: { submissions_open: true, deadline },
    }),
  )

  const saved = await new SupabaseReviewStore(testConfig).setWindow(
    'token',
    USER_ID,
    { submissionsOpen: true, deadline },
  )

  const update = requests.find((request) => request.method === 'PATCH')
  assert.ok(update, 'the store updated nothing')
  assert.match(
    update.url,
    /id=eq\.true/,
    'the settings update must carry a row filter, or PostgREST refuses it as unsafe',
  )
  assert.deepEqual(saved, { submissionsOpen: true, deadline })
})

test('a refused window update is reported instead of looking saved', async (t) => {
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
    new SupabaseReviewStore(testConfig).setWindow('token', USER_ID, {
      submissionsOpen: true,
      deadline,
    }),
    (error: unknown) =>
      error instanceof ReviewStoreError && error.kind === 'unavailable',
  )
})

test('a caller who does not organise is not allowed to write the window', async (t) => {
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  const requests = stubPostgrest(() => ({ status: 200, body: [] }))

  await assert.rejects(
    new SupabaseReviewStore(testConfig).setWindow('token', USER_ID, {
      submissionsOpen: true,
      deadline,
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
