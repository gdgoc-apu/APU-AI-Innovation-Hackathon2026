import { join } from 'node:path'
import type { UploadKind } from '../../shared/portal/field-rules'
import { HookSecretError, signingKey } from './email/webhook'

export const API_CONFIG = Symbol('API_CONFIG')

export type MailgunConfig = {
  apiKey: string
  domain: string
  from: string
  apiBase: string
}

export type ApiConfig = {
  supabaseUrl: string
  publishableKey: string
  jwtSecret: string | null
  jwksUrl: string | null
  allowedOrigins: string[]
  port: number
  redisUrl: string
  aws: {
    region: string
    roleArn: string | null
    accessKeyId: string | null
    secretAccessKey: string | null
    /** One bucket holds both files; the kind decides which prefix inside it. */
    bucket: string
    prefixes: Record<UploadKind, string>
  }
  email: {
    /** Supabase's Standard Webhooks secret for the send-email hook, as the dashboard shows it. */
    hookSecret: string
    templatePath: string
    /** Null keeps delivery on the log-only sender, so a laptop needs no provider account. */
    mailgun: MailgunConfig | null
  }
}

export class ConfigError extends Error {}

export function readConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const supabaseUrl = required(
    env.PUBLIC_SUPABASE_URL,
    'PUBLIC_SUPABASE_URL is required so the API can verify session tokens and reach the database.',
  ).replace(/\/+$/, '')
  const publishableKey = required(
    env.PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    'PUBLIC_SUPABASE_PUBLISHABLE_KEY is required so the API can call Supabase as the signed-in participant.',
  )

  const port = Number.parseInt(env.PORT ?? '3000', 10)
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new ConfigError('PORT must be a port number between 0 and 65535.')

  return {
    supabaseUrl,
    publishableKey,
    jwtSecret: orNull(env.SUPABASE_JWT_SECRET),
    jwksUrl:
      orNull(env.SUPABASE_JWKS_URL) ??
      `${supabaseUrl}/auth/v1/.well-known/jwks.json`,
    allowedOrigins: readOrigins(env.FRONTEND_ORIGIN),
    port,
    redisUrl: orNull(env.REDIS_URL) ?? 'redis://127.0.0.1:6379',
    aws: {
      region: required(
        env.AWS_REGION,
        'AWS_REGION is required so uploads can be signed for the right bucket region.',
      ),
      roleArn: orNull(env.AWS_ROLE_ARN),
      // Absent keys fall back to the runtime's own credentials, such as an instance role.
      accessKeyId: orNull(env.AWS_ACCESS_KEY_ID),
      secretAccessKey: orNull(env.AWS_SECRET_ACCESS_KEY),
      bucket: required(
        env.S3_BUCKET,
        'S3_BUCKET is required so uploads have somewhere to go.',
      ),
      prefixes: {
        deck: slashes(env.S3_PREFIX_DECKS, 'S3_PREFIX_DECKS', 'pitch decks'),
        resume: slashes(env.S3_PREFIX_RESUMES, 'S3_PREFIX_RESUMES', 'resumes'),
      },
    },
    email: {
      hookSecret: hookSecret(env.SEND_EMAIL_HOOK_SECRET),
      templatePath:
        orNull(env.EMAIL_TEMPLATE_PATH) ??
        join(process.cwd(), 'supabase/templates/sign-in.html'),
      mailgun: mailgun(env),
    },
  }
}

function required(value: string | undefined, message: string): string {
  const trimmed = (value ?? '').trim()
  if (!trimmed) throw new ConfigError(message)
  return trimmed
}

/** Rejects a hook secret that could never verify a request, at boot rather than at the first sign-in. */
function hookSecret(value: string | undefined): string {
  const secret = required(
    value,
    'SEND_EMAIL_HOOK_SECRET is required so the API can tell real Supabase hook requests from forgeries.',
  )
  try {
    signingKey(secret)
  } catch (error) {
    throw new ConfigError(
      error instanceof HookSecretError
        ? error.message
        : 'SEND_EMAIL_HOOK_SECRET is not a usable hook secret.',
    )
  }
  return secret
}

/** Credentials select the provider sender; their absence leaves delivery to the log-only sender. */
function mailgun(env: NodeJS.ProcessEnv): MailgunConfig | null {
  const apiKey = orNull(env.MAILGUN_API_KEY)
  const domain = orNull(env.MAILGUN_DOMAIN)
  if (!apiKey && !domain) return null

  return {
    apiKey: required(
      apiKey ?? undefined,
      'MAILGUN_API_KEY is required once MAILGUN_DOMAIN is set, so delivery has an account.',
    ),
    domain: required(
      domain ?? undefined,
      'MAILGUN_DOMAIN is required once MAILGUN_API_KEY is set, so delivery reaches the right account.',
    ),
    from: required(
      env.MAILGUN_FROM,
      'MAILGUN_FROM is required so the sign-in email has a sender identity.',
    ),
    apiBase: orNull(env.MAILGUN_API_BASE) ?? 'https://api.mailgun.net',
  }
}

function orNull(value: string | undefined): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed.length > 0 ? trimmed : null
}

/** Object keys carry no leading or trailing slash, so accept the prefix however it was typed. */
function slashes(
  value: string | undefined,
  name: string,
  subject: string,
): string {
  const trimmed = required(
    value,
    `${name} is required to keep ${subject} apart.`,
  )
  const prefix = trimmed.replace(/^\/+|\/+$/g, '')
  if (!prefix)
    throw new ConfigError(`${name} must name a key prefix, not just slashes.`)
  return prefix
}

/** More than one deployable calls this API, so FRONTEND_ORIGIN is a comma-separated allow list. */
function readOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0)
}
