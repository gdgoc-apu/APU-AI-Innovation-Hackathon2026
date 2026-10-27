import jwt from 'jsonwebtoken'
import jwksClient from 'jwks-rsa'
import { ConfigError, type ApiConfig } from '../config'
import type { AuthenticatedUser } from './authenticated-user'

export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER')

export type TokenVerifier = (token: string) => Promise<AuthenticatedUser>

export class InvalidTokenError extends Error {}

export class TokenKeyUnavailableError extends Error {}

const AUDIENCE = 'authenticated'

export function createTokenVerifier(config: ApiConfig): TokenVerifier {
  const secret = config.jwtSecret ? Buffer.from(config.jwtSecret) : null
  const keys = secret ? null : createKeyLookup(config.jwksUrl)
  const options: jwt.VerifyOptions = {
    issuer: `${config.supabaseUrl}/auth/v1`,
    audience: AUDIENCE,
    algorithms: secret ? ['HS256'] : ['RS256', 'ES256'],
  }

  return async (token) => {
    const key: jwt.Secret = secret ?? (await keys!.publicKeyFor(token))
    const payload = await verifySignature(token, key, options)
    if (!payload.sub)
      throw new InvalidTokenError('The session token has no subject.')

    return {
      id: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : null,
    }
  }
}

function verifySignature(
  token: string,
  key: jwt.Secret,
  options: jwt.VerifyOptions,
): Promise<jwt.JwtPayload> {
  return new Promise((resolve, reject) => {
    jwt.verify(token, key, options, (error, decoded) => {
      if (error || !decoded || typeof decoded === 'string') {
        reject(new InvalidTokenError('The session token is not valid.'))
        return
      }
      resolve(decoded)
    })
  })
}

function createKeyLookup(jwksUrl: string | null) {
  if (!jwksUrl)
    throw new ConfigError(
      'Set SUPABASE_JWT_SECRET or SUPABASE_URL so session tokens can be verified.',
    )

  const client = jwksClient({ jwksUri: jwksUrl, cache: true, rateLimit: true })

  return {
    async publicKeyFor(token: string): Promise<string> {
      const decoded = jwt.decode(token, { complete: true })
      const kid =
        decoded && typeof decoded !== 'string' ? decoded.header.kid : undefined
      if (!kid) throw new InvalidTokenError('The session token has no key id.')

      try {
        const signingKey = await client.getSigningKey(kid)
        return signingKey.getPublicKey()
      } catch {
        throw new TokenKeyUnavailableError(
          'Session signing keys are unavailable.',
        )
      }
    },
  }
}
