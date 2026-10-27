import { Body, Controller, Get, Put } from '@nestjs/common'
import { AccessToken } from '../auth/access-token.decorator'
import type { AuthenticatedUser } from '../auth/authenticated-user'
import { CurrentUser } from '../auth/current-user.decorator'
import type { ProfileInput } from './profile'
import { ProfilesService } from './profiles.service'

@Controller('profile')
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  @Get()
  async read(
    @AccessToken() token: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return { profile: await this.profiles.read(token, user.id) }
  }

  @Put()
  async save(
    @AccessToken() token: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
  ) {
    return { profile: await this.profiles.save(token, user.id, toInput(body)) }
  }
}

function toInput(body: unknown): ProfileInput {
  // A body that is not an object never reaches here; the JSON parser rejects it first.
  const source = (body ?? {}) as Record<string, unknown>
  const text = (value: unknown) => (typeof value === 'string' ? value : '')
  const studyYear =
    typeof source.studyYear === 'number'
      ? source.studyYear
      : Number.parseInt(text(source.studyYear), 10)

  return {
    icName: text(source.icName),
    university: text(source.university),
    course: text(source.course),
    studyYear: Number.isFinite(studyYear) ? studyYear : 0,
    whatsapp: text(source.whatsapp),
    consented: source.consented === true,
    ...(source.resumePath === null
      ? { resumePath: null }
      : typeof source.resumePath === 'string'
        ? { resumePath: source.resumePath }
        : {}),
  }
}
