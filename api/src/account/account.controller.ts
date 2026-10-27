import { Controller, Get } from '@nestjs/common'
import { AccessToken } from '../auth/access-token.decorator'
import type { AuthenticatedUser } from '../auth/authenticated-user'
import { CurrentUser } from '../auth/current-user.decorator'
import { AccountService } from './account.service'

@Controller()
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser, @AccessToken() token: string) {
    return this.account.roles(token, user.id)
  }
}
