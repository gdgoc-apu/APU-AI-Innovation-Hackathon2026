import { Body, Controller, Get, Put } from '@nestjs/common'
import { AccessToken } from '../auth/access-token.decorator'
import type { AuthenticatedUser } from '../auth/authenticated-user'
import { CurrentUser } from '../auth/current-user.decorator'
import { SubmissionsService } from './submissions.service'

@Controller('submissions')
export class SubmissionsController {
  constructor(private readonly submissions: SubmissionsService) {}

  @Get('current')
  read(@CurrentUser() user: AuthenticatedUser, @AccessToken() token: string) {
    return this.submissions.read(token, user.id)
  }

  @Put()
  save(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.submissions.save(token, user.id, body)
  }
}
