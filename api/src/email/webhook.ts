import { createHmac, timingSafeEqual } from 'node:crypto'
import { asObject } from '../http/body'

/** The parts of Supabase's send-email payload this endpoint reads. */
export type SendEmailHook = {
  email: string
  actionType: string
  tokenHash: string
  redirectTo: string
  siteUrl: string
}

/** How far the hook timestamp may drift from our clock before a request is treated as replayed. */
export const HOOK_TOLERANCE_SECONDS = 300

export class HookSecretError extends Error {}

/**
 * Decodes the base64 payload of the `v1,whsec_…` secret Supabase issues for the hook,
 * throwing when the configured value could never verify anything.
 */
export function signingKey(secret: string): Buffer {
  const trimmed = secret.trim()
  const prefix = 'v1,whsec_'
  if (!trimmed.startsWith(prefix))
    throw new HookSecretError(
      'SEND_EMAIL_HOOK_SECRET must start with v1,whsec_ as Supabase shows it.',
    )
  const encoded = trimmed.slice(prefix.length)
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))
    throw new HookSecretError(
      'SEND_EMAIL_HOOK_SECRET must be the base64 secret Supabase shows for the hook.',
    )
  const key = Buffer.from(encoded, 'base64')
  if (key.length === 0)
    throw new HookSecretError(
      'SEND_EMAIL_HOOK_SECRET must be the base64 secret Supabase shows for the hook.',
    )
  return key
}

/** Reads the payload fields the email needs, or null when a required one is missing. */
export function readHookPayload(rawBody: string): SendEmailHook | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawBody)
  } catch {
    return null
  }
  const root = asObject(parsed)
  const user = asObject(root.user)
  const data = asObject(root.email_data)
  const email = text(user.email)
  const actionType = text(data.email_action_type)
  const tokenHash = text(data.token_hash)
  if (!email || !actionType || !tokenHash) return null
  return {
    email,
    actionType,
    tokenHash,
    redirectTo: text(data.redirect_to) ?? '',
    siteUrl: text(data.site_url) ?? '',
  }
}

/**
 * Checks the Standard Webhooks signature Supabase sends, over the exact bytes it sent.
 * Several signatures may be present; a request passes when any one matches.
 */
export function verifyHookSignature(input: {
  secret: string
  id: string | undefined
  timestamp: string | undefined
  signature: string | undefined
  body: string
  nowSeconds?: number
}): boolean {
  const { id, timestamp, signature } = input
  if (!id || !timestamp || !signature) return false
  const seconds = Number.parseInt(timestamp, 10)
  if (!Number.isFinite(seconds)) return false
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000)
  if (Math.abs(now - seconds) > HOOK_TOLERANCE_SECONDS) return false

  const expected = createHmac('sha256', signingKey(input.secret))
    .update(`${id}.${timestamp}.${input.body}`)
    .digest()

  return signature.split(' ').some((entry) => {
    const [version, value] = entry.split(',', 2)
    if (version !== 'v1' || !value) return false
    const candidate = Buffer.from(value, 'base64')
    return (
      candidate.length === expected.length &&
      timingSafeEqual(candidate, expected)
    )
  })
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}
