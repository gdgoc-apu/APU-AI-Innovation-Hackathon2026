import {
  createParamDecorator,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common'
import type { AuthenticatedRequest } from './authenticated-user'

export const AccessToken = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>()
    if (!request.accessToken)
      throw new UnauthorizedException('Sign in to continue.')
    return request.accessToken
  },
)
