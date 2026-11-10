import { Body, Controller, Get, Param, Put } from '@nestjs/common'
import { AccessToken } from '../auth/access-token.decorator'
import type { AuthenticatedUser } from '../auth/authenticated-user'
import { CurrentUser } from '../auth/current-user.decorator'
import { JudgeService } from './judge.service'

@Controller('judge')
export class JudgeController {
  constructor(private readonly judge: JudgeService) {}

  @Get('projects')
  projects(
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.judge.projects(token, user.id)
  }

  @Get('top-five')
  topFive(
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.judge.topFive(token, user.id)
  }

  @Get('reviews')
  reviews(
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.judge.reviews(token, user.id)
  }

  @Put('reviews/:submissionId')
  save(
    @Param('submissionId') submissionId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.judge.save(token, user.id, submissionId, body)
  }
}
