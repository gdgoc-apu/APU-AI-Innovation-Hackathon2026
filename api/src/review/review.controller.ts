import { Body, Controller, Get, Put, Query } from '@nestjs/common'
import { AccessToken } from '../auth/access-token.decorator'
import type { AuthenticatedUser } from '../auth/authenticated-user'
import { CurrentUser } from '../auth/current-user.decorator'
import { ReviewService } from './review.service'

@Controller('review')
export class ReviewController {
  constructor(private readonly review: ReviewService) {}

  @Get('entries')
  entries(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.entries(token, user.id, query)
  }

  @Get('registrations')
  registrations(
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.registrations(token, user.id)
  }

  @Get('window')
  window(@CurrentUser() user: AuthenticatedUser, @AccessToken() token: string) {
    return this.review.window(token, user.id)
  }

  @Put('window')
  setWindow(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.setWindow(token, user.id, body)
  }
}
