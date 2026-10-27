/** Covers delivery through the queue: one job per request, an honest failure answer, and the retry budget. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  EMAIL_QUEUE_NAME,
  EMAIL_WAIT_MS,
  EmailWorker,
  emailJobOptions,
} from '../src/email/email-queue'
import type { EmailMessage } from '../src/email/email-sender'
import { MAILGUN_TIMEOUT_MS } from '../src/email/mailgun-sender'
import {
  PARTICIPANT,
  buildApp,
  emailDoubles,
  hookBody,
  postHook,
  signHookHeaders,
  testConfig,
} from './harness'

const MESSAGE: EmailMessage = {
  to: PARTICIPANT,
  subject: 'Sign in to APU Cloud Innovation Hackathon 2026',
  html: '<p>link</p>',
  confirmationUrl: 'https://project.supabase.co/auth/v1/verify?token=abc',
}

test('a signed request delivers exactly one email through the queue', async () => {
  const email = emailDoubles()
  const app = await buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    email,
  )

  const body = hookBody()
  const response = await postHook(app, body, signHookHeaders(body))

  assert.equal(response.status, 200)
  assert.deepEqual(response.body, {})
  assert.equal(email.queue.delivered.length, 1)
  assert.equal(email.queue.delivered[0]?.to, PARTICIPANT)
  await app.close()
})

test('a queue that rejects is answered as the unavailable error, never as success', async () => {
  const email = emailDoubles()
  email.queue.failure = new Error('provider is down')
  const app = await buildApp(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    email,
  )

  const body = hookBody()
  const response = await postHook(app, body, signHookHeaders(body))

  assert.equal(response.status, 503)
  assert.equal(response.body.error.http_code, 503)
  assert.match(response.body.error.message, /could not be delivered/i)
  assert.equal(email.queue.delivered.length, 1)
  await app.close()
})

test('the worker hands the job payload to the sender', async () => {
  const sent: EmailMessage[] = []
  const worker = new EmailWorker(testConfig, {
    send: async (message) => {
      sent.push(message)
    },
  })

  await worker.deliver(MESSAGE)

  assert.deepEqual(sent, [MESSAGE])
})

test('the retry budget fits inside the wait', () => {
  const options = emailJobOptions()
  const worstCase =
    options.attempts * MAILGUN_TIMEOUT_MS +
    options.backoff.delay * (options.attempts - 1)

  assert.equal(EMAIL_QUEUE_NAME, 'email')
  assert.equal(options.attempts, 2, 'two attempts, not one')
  assert.ok(
    worstCase <= EMAIL_WAIT_MS,
    `worst case ${worstCase}ms must fit inside the ${EMAIL_WAIT_MS}ms wait`,
  )
  assert.deepEqual(options.backoff, { type: 'fixed', delay: 300 })
})
