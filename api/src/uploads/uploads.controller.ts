import { Body, Controller, HttpCode, Post } from '@nestjs/common'
import { AccessToken } from '../auth/access-token.decorator'
import type { AuthenticatedUser } from '../auth/authenticated-user'
import { CurrentUser } from '../auth/current-user.decorator'
import { UploadsService } from './uploads.service'

@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @Post('sign')
  sign(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.uploads.sign(body, user.id, token)
  }

  @Post('remove')
  @HttpCode(204)
  async remove(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.uploads.remove(body, user.id)
  }

  @Post('download')
  download(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.uploads.download(body, user.id, token)
  }

  @Post('info')
  info(
    @Body() body: unknown,
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    return this.uploads.info(body, user.id, token)
  }
}
