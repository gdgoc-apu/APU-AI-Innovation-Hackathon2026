import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { AuthenticatedRequest } from './authenticated-user'
import { IS_PUBLIC } from './public.decorator'
import {
  InvalidTokenError,
  TOKEN_VERIFIER,
  type TokenVerifier,
} from './token-verifier'

const SIGN_IN_REQUIRED = 'Sign in to continue with a valid session.'

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(TOKEN_VERIFIER) private readonly verifyToken: TokenVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) return true

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>()
    const token = bearerToken(request.headers.authorization)
    if (!token) throw new UnauthorizedException(SIGN_IN_REQUIRED)

    try {
      request.user = await this.verifyToken(token)
      request.accessToken = token
    } catch (error) {
      if (error instanceof InvalidTokenError)
        throw new UnauthorizedException(SIGN_IN_REQUIRED)
      throw error
    }

    return true
  }
}

function bearerToken(header: string | undefined): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec((header ?? '').trim())
  return match?.[1] ?? null
}
