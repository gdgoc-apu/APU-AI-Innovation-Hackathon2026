import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PARTICIPANT,
  buildApp,
  emailDoubles,
  hookBody,
  postHook,
  signHookHeaders,
  testConfig,
} from './harness'

const SIGN_IN_SUBJECT = 'Sign in to APU Cloud Innovation Hackathon 2026'
const SIGNUP_SUBJECT =
  'Welcome to APU Cloud Innovation Hackathon 2026 · Confirm your account'
const GENERIC_SUBJECT = 'Your APU Cloud Innovation Hackathon 2026 sign-in link'
const VERIFY_ENDPOINT = `${testConfig.supabaseUrl}/auth/v1/verify?`

test('a signed sign-in request renders the branded message and one link', async () => {
  const doubles = emailDoubles()
  const app = await buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    doubles,
  )
  const body = hookBody()
  const response = await postHook(app, body, signHookHeaders(body))

  assert.equal(response.status, 200)
  assert.equal(doubles.sender.sent.length, 1)
  const message = doubles.sender.sent[0]
  assert.ok(message)
  assert.equal(message.to, PARTICIPANT)
  assert.equal(message.subject, SIGN_IN_SUBJECT)
  assert.ok(message.html.includes(PARTICIPANT))
  assert.ok(message.html.includes(VERIFY_ENDPOINT))
  assert.ok(message.html.includes('token=token-hash-from-supabase'))
  assert.ok(message.html.includes('type=magiclink'))
  assert.ok(
    message.html.includes(encodeURIComponent('http://localhost:4321/portal/')),
  )
  await app.close()
})

test('a signup request uses the signup subject and the same body', async () => {
  const doubles = emailDoubles()
  const app = await buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    doubles,
  )
  const body = hookBody({ actionType: 'signup' })
  const response = await postHook(app, body, signHookHeaders(body))

  assert.equal(response.status, 200)
  const message = doubles.sender.sent[0]
  assert.ok(message)
  assert.equal(message.subject, SIGNUP_SUBJECT)
  assert.ok(message.html.includes('type=signup'))
  await app.close()
})

test('an unverifiable request is refused and sends nothing', async (t) => {
  const doubles = emailDoubles()
  const app = await buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    doubles,
  )
  const body = hookBody()
  const attempts: { name: string; headers: Record<string, string> | null }[] = [
    { name: 'no signature headers', headers: null },
    {
      name: 'a signature from another secret',
      headers: signHookHeaders(body, {
        secret: 'v1,whsec_bm90LXRoZS1zZWNyZXQ=',
      }),
    },
    {
      name: 'a stale timestamp',
      headers: signHookHeaders(body, {
        timestamp: Math.floor(Date.now() / 1000) - 3600,
      }),
    },
    {
      name: 'a signature over different content',
      headers: signHookHeaders(hookBody({ tokenHash: 'other' })),
    },
  ]

  for (const attempt of attempts) {
    const response = await postHook(app, body, attempt.headers)
    assert.equal(response.status, 401, attempt.name)
    assert.equal(response.body.error.http_code, 401, attempt.name)
    assert.equal(typeof response.body.error.message, 'string', attempt.name)
    assert.equal(doubles.sender.sent.length, 0, attempt.name)
  }

  await t.test('a verified but malformed payload is refused', async () => {
    const malformed = JSON.stringify({ user: { email: PARTICIPANT } })
    const response = await postHook(app, malformed, signHookHeaders(malformed))
    assert.equal(response.status, 401)
    assert.equal(doubles.sender.sent.length, 0)
  })

  await app.close()
})

test('a redirect target on another origin falls back to the portal home', async () => {
  const doubles = emailDoubles()
  const app = await buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    doubles,
  )
  const body = hookBody({ redirectTo: 'https://evil.example/collect' })
  const response = await postHook(app, body, signHookHeaders(body))

  assert.equal(response.status, 200)
  const message = doubles.sender.sent[0]
  assert.ok(message)
  assert.ok(
    message.html.includes(encodeURIComponent('http://localhost:4321/portal/')),
  )
  assert.ok(!message.html.includes(encodeURIComponent('https://evil.example')))
  await app.close()
})

test('an action type without authored copy is still delivered', async () => {
  const doubles = emailDoubles()
  const app = await buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    doubles,
  )
  const body = hookBody({ actionType: 'recovery' })
  const response = await postHook(app, body, signHookHeaders(body))

  assert.equal(response.status, 200)
  const message = doubles.sender.sent[0]
  assert.ok(message)
  assert.equal(message.subject, GENERIC_SUBJECT)
  await app.close()
})
