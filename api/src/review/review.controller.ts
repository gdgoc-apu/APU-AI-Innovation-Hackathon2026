import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common'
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

  @Get('participants')
  participants(
    @Query() query: Record<string, unknown>,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.roster(token, user.id, query)
  }

  @Patch('participants/:userId')
  @HttpCode(204)
  updateParticipant(
    @Param('userId') participantId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.updateParticipant(token, user.id, participantId, body)
  }

  @Delete('participants/:userId')
  @HttpCode(204)
  removeParticipant(
    @Param('userId') participantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.deleteParticipant(token, user.id, participantId)
  }

  @Post('teams')
  @HttpCode(204)
  createTeam(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.createTeam(token, user.id, body)
  }

  @Patch('teams/:teamId')
  @HttpCode(204)
  updateTeam(
    @Param('teamId') teamId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.updateTeam(token, user.id, teamId, body)
  }

  @Delete('teams/:teamId')
  @HttpCode(204)
  removeTeam(
    @Param('teamId') teamId: string,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.deleteTeam(token, user.id, teamId)
  }

  @Put('teams/:teamId/leader')
  @HttpCode(204)
  setTeamLeader(
    @Param('teamId') teamId: string,
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.setTeamLeader(token, user.id, teamId, body)
  }

  @Delete('teams/:teamId/entry')
  @HttpCode(204)
  discardEntry(
    @Param('teamId') teamId: string,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.discardEntry(token, user.id, teamId)
  }

  @Put('teams/:teamId/members/:userId')
  @HttpCode(204)
  addTeamMember(
    @Param('teamId') teamId: string,
    @Param('userId') participantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.addTeamMember(token, user.id, teamId, participantId)
  }

  @Delete('teams/:teamId/members/:userId')
  @HttpCode(204)
  removeTeamMember(
    @Param('teamId') teamId: string,
    @Param('userId') participantId: string,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.removeTeamMember(token, user.id, teamId, participantId)
  }

  @Get('settings')
  settings(
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.settings(token, user.id)
  }

  @Put('settings')
  setSettings(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.setSettings(token, user.id, body)
  }

  @Put('shortlist/:submissionId')
  shortlist(
    @Param('submissionId') submissionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.review.shortlist(token, user.id, submissionId)
  }

  @Delete('shortlist/:submissionId')
  @HttpCode(204)
  async removeShortlist(
    @Param('submissionId') submissionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    await this.review.removeShortlist(token, user.id, submissionId)
  }
}
