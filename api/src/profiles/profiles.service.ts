import {
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common'
import { validateProfileFields } from '../../../shared/portal/field-rules'
import type { Profile, ProfileInput } from './profile'
import { PROFILE_STORE, type ProfileStore } from './profile-store'

@Injectable()
export class ProfilesService {
  constructor(@Inject(PROFILE_STORE) private readonly store: ProfileStore) {}

  read(token: string, userId: string): Promise<Profile | null> {
    return this.store.read(token, userId)
  }

  async save(
    token: string,
    userId: string,
    input: ProfileInput,
  ): Promise<Profile> {
    const errors = validateProfileFields({
      icName: input.icName,
      university: input.university,
      course: input.course,
      studyYear: String(input.studyYear),
      whatsapp: input.whatsapp,
      consented: input.consented,
    })
    if (errors.length > 0)
      throw new UnprocessableEntityException({
        code: 'invalid_profile',
        message: errors[0],
        errors,
      })
    return this.store.save(token, userId, input)
  }
}
