export const API_CONFIG = Symbol('API_CONFIG')

export type ApiConfig = {
  supabaseUrl: string
  publishableKey: string
  jwtSecret: string | null
  jwksUrl: string | null
  allowedOrigin: string | null
  port: number
  redisUrl: string
  aws: {
    region: string
    accessKeyId: string | null
    secretAccessKey: string | null
    buckets: { deck: string; resume: string; video: string }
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
    allowedOrigin: orNull(env.FRONTEND_ORIGIN),
    port,
    redisUrl: orNull(env.REDIS_URL) ?? 'redis://127.0.0.1:6379',
    aws: {
      region: required(
        env.AWS_REGION,
        'AWS_REGION is required so uploads can be signed for the right bucket region.',
      ),
      // Absent keys fall back to the runtime's own credentials, such as an instance role.
      accessKeyId: orNull(env.AWS_ACCESS_KEY_ID),
      secretAccessKey: orNull(env.AWS_SECRET_ACCESS_KEY),
      buckets: {
        deck: required(
          env.S3_BUCKET_DECKS,
          'S3_BUCKET_DECKS is required to store pitch decks.',
        ),
        resume: required(
          env.S3_BUCKET_RESUMES,
          'S3_BUCKET_RESUMES is required to store resumes.',
        ),
        video: required(
          env.S3_BUCKET_VIDEOS,
          'S3_BUCKET_VIDEOS is required to store demo videos.',
        ),
      },
    },
  }
}

function required(value: string | undefined, message: string): string {
  const trimmed = (value ?? '').trim()
  if (!trimmed) throw new ConfigError(message)
  return trimmed
}

function orNull(value: string | undefined): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed.length > 0 ? trimmed : null
}
