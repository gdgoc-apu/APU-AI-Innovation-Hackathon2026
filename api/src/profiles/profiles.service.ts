import {
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common'
import {
  hostInstitution,
  resumeProblems,
  validateProfileFields,
} from '../../../shared/portal/field-rules'
import { audienceRule } from '../../../shared/portal/notice'
import {
  INSTITUTION_STORE,
  type InstitutionStore,
} from '../institutions/institutions.service'
import type { Profile, ProfileInput } from './profile'
import { PROFILE_STORE, type ProfileStore } from './profile-store'

const unknownUniversity =
  'Choose your university from the list of institutions.'

@Injectable()
export class ProfilesService {
  constructor(
    @Inject(PROFILE_STORE) private readonly store: ProfileStore,
    @Inject(INSTITUTION_STORE) private readonly institutions: InstitutionStore,
  ) {}

  read(token: string, userId: string): Promise<Profile | null> {
    return this.store.read(token, userId)
  }

  /** Whether the caller is on a team; their institution is fixed while they are. */
  onTeam(token: string, userId: string): Promise<boolean> {
    return this.store.hasTeam(token, userId)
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
    if (
      existing !== null &&
      existing.university !== input.university.trim() &&
      (await this.store.hasTeam(token, userId))
    )
      throw new UnprocessableEntityException({
        code: 'invalid_profile',
        message: 'Leave your team before changing your institution.',
        errors: ['Leave your team before changing your institution.'],
      })
    // The reference in the database is the boundary; asking first is what turns it into a sentence.
    if (!(await this.institutions.has(token, input.university.trim())))
      throw new UnprocessableEntityException({
        code: 'invalid_profile',
        message: unknownUniversity,
        errors: [unknownUniversity],
      })
    if (input.university.trim() !== hostInstitution)
      throw new UnprocessableEntityException({
        code: 'invalid_profile',
        message: audienceRule,
        errors: [audienceRule],
      })
    return this.store.save(token, userId, input)
  }
}
