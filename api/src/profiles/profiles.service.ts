import {
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common'
import {
  resumeProblems,
  validateProfileFields,
} from '../../../shared/portal/field-rules'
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
    // A body that leaves the key out keeps the stored resume, so the stored one decides.
    const existing = await this.store.read(token, userId)
    const resumePath =
      input.resumePath === undefined
        ? (existing?.resumePath ?? null)
        : input.resumePath
    const errors = [
      ...validateProfileFields({
        icName: input.icName,
        university: input.university,
        course: input.course,
        studyYear: String(input.studyYear),
        whatsapp: input.whatsapp,
        consented: input.consented,
      }),
      ...resumeProblems(resumePath),
    ]
    if (errors.length > 0)
      throw new UnprocessableEntityException({
        code: 'invalid_profile',
        message: errors[0],
        errors,
      })
    return this.store.save(token, userId, input)
  }
}
