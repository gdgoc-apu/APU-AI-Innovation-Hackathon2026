/**
 * Covers provider delivery: what Mailgun would receive, what the hook answers when delivery fails,
 * and that configuration alone selects the provider or the log-only sender.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ConfigError, readConfig, type ApiConfig } from '../src/config'
import { LogEmailSender } from '../src/email/email-sender'
import {
  MAILGUN_TIMEOUT_MS,
  MailgunEmailSender,
  mailgunClientOptions,
  selectEmailSender,
} from '../src/email/mailgun-sender'
import {
  PARTICIPANT,
  buildApp,
  emailDoubles,
  hookBody,
  postHook,
  signHookHeaders,
  testConfig,
} from './harness'

const MAILGUN = {
  apiKey: 'key-9f2c4a1b',
  domain: 'mg.apu-hackathon.example',
  from: 'APU Cloud Innovation Hackathon <signin@mg.apu-hackathon.example>',
  apiBase: 'https://api.eu.mailgun.net',
}
const SIGN_IN_SUBJECT = 'Sign in to APU Cloud Innovation Hackathon 2026'

function configWith(mailgun: ApiConfig['email']['mailgun']): ApiConfig {
  return { ...testConfig, email: { ...testConfig.email, mailgun } }
}

test('a configured provider receives exactly one message for a signed request', async () => {
  const email = emailDoubles({ mailgun: MAILGUN })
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
  assert.equal(email.provider.created.length, 1)

  const [sent] = email.provider.created
  assert.ok(sent)
  assert.equal(sent.domain, MAILGUN.domain)
  assert.equal(sent.message.from, MAILGUN.from)
  assert.equal(sent.message.to, PARTICIPANT)
  assert.equal(sent.message.subject, SIGN_IN_SUBJECT)
  assert.match(sent.message.html, /href=/)
  assert.match(sent.message.html, /\/auth\/v1\/verify\?/)
  await app.close()
})

test('a provider rejection is answered as the unavailable error, with no second attempt', async () => {
  const email = emailDoubles({ mailgun: MAILGUN })
  email.provider.answer = () => {
    throw new Error('Mailgun answered 401: Forbidden')
  }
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
  assert.equal(email.provider.created.length, 1, 'the hook must not retry')
  await app.close()
})

test('a provider answer that is not an acceptance is never reported as success', async () => {
  const email = emailDoubles({ mailgun: MAILGUN })
  email.provider.answer = () => ({ status: 500 })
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
  assert.equal(email.provider.created.length, 1)
  await app.close()
})

test('client options carry the account endpoint and a timeout', () => {
  assert.deepEqual(mailgunClientOptions(MAILGUN), {
    username: 'api',
    key: MAILGUN.apiKey,
    url: 'https://api.eu.mailgun.net',
    timeout: MAILGUN_TIMEOUT_MS,
  })
})

test('without credentials nothing is sent to a provider and the hook still succeeds', async () => {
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
  assert.equal(email.provider.created.length, 0)
  await app.close()
})

test('credentials select the provider sender and their absence falls back to logging', () => {
  const client = emailDoubles().provider

  assert.ok(
    selectEmailSender(configWith(null), client) instanceof LogEmailSender,
  )
  assert.ok(
    selectEmailSender(configWith(MAILGUN), client) instanceof
      MailgunEmailSender,
  )
  assert.ok(
    selectEmailSender(configWith(MAILGUN), null) instanceof LogEmailSender,
    'a configured account still needs a client before it can send',
  )
})

test('mailgun configuration is read from the environment', () => {
  const base = {
    PUBLIC_SUPABASE_URL: 'https://project.supabase.co',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'publishable',
    SEND_EMAIL_HOOK_SECRET: testConfig.email.hookSecret,
    AWS_REGION: 'ap-southeast-1',
    S3_BUCKET: 'bucket',
    S3_PREFIX_DECKS: 'slides',
    S3_PREFIX_RESUMES: 'resumes',
  }

  assert.equal(readConfig(base).email.mailgun, null)

  const configured = readConfig({
    ...base,
    MAILGUN_API_KEY: MAILGUN.apiKey,
    MAILGUN_DOMAIN: MAILGUN.domain,
    MAILGUN_FROM: MAILGUN.from,
  })
  assert.deepEqual(configured.email.mailgun, {
    apiKey: MAILGUN.apiKey,
    domain: MAILGUN.domain,
    from: MAILGUN.from,
    apiBase: 'https://api.mailgun.net',
  })

  const eu = readConfig({
    ...base,
    MAILGUN_API_KEY: MAILGUN.apiKey,
    MAILGUN_DOMAIN: MAILGUN.domain,
    MAILGUN_FROM: MAILGUN.from,
    MAILGUN_API_BASE: 'https://api.eu.mailgun.net',
  })
  assert.equal(eu.email.mailgun?.apiBase, 'https://api.eu.mailgun.net')

  assert.throws(
    () => readConfig({ ...base, MAILGUN_API_KEY: MAILGUN.apiKey }),
    (error: unknown) =>
      error instanceof ConfigError && /MAILGUN_DOMAIN/.test(error.message),
  )
})
