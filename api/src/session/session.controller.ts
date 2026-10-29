import { Controller, Get } from '@nestjs/common'
import { AccessToken } from '../auth/access-token.decorator'
import type { AuthenticatedUser } from '../auth/authenticated-user'
import { CurrentUser } from '../auth/current-user.decorator'
import { ProfilesService } from '../profiles/profiles.service'

@Controller('session')
export class SessionController {
  constructor(private readonly profiles: ProfilesService) {}

  @Get()
  async read(
    @CurrentUser() user: AuthenticatedUser,
    @AccessToken() token: string,
  ) {
    // A profile row existing is what "onboarding complete" means.
    const [profile, onTeam] = await Promise.all([
      this.profiles.read(token, user.id),
      this.profiles.onTeam(token, user.id),
    ])
    return { user, onboarded: profile !== null, onTeam }
  }
}
