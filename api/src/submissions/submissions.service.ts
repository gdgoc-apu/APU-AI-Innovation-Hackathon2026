import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common'
import { validateSubmissionDraft } from '../../../shared/portal/field-rules'
import { toDraftFields, type Submission } from './submission'
import {
  SUBMISSION_STORE,
  SubmissionStoreError,
  type SubmissionStore,
} from './submission-store'

@Injectable()
export class SubmissionsService {
  constructor(
    @Inject(SUBMISSION_STORE) private readonly store: SubmissionStore,
  ) {}

  async read(
    token: string,
    userId: string,
  ): Promise<{ submission: Submission | null }> {
    return {
      submission: await this.guard(() => this.store.read(token, userId)),
    }
  }

  async save(
    token: string,
    userId: string,
    body: unknown,
  ): Promise<{ submission: Submission }> {
    const value = (
      typeof body === 'object' && body !== null ? body : {}
    ) as Record<string, unknown>
    const draft = toDraftFields(value)

    // Drafts save with almost nothing filled in; the finalise step owns the strict rules.
    const errors = validateSubmissionDraft(draft)
    if (errors.length > 0)
      throw new UnprocessableEntityException({
        code: 'invalid_draft',
        message: errors[0],
        errors,
      })

    const version =
      typeof value.version === 'number' && Number.isInteger(value.version)
        ? value.version
        : null
    return {
      submission: await this.guard(() =>
        this.store.save(token, userId, draft, version),
      ),
    }
  }

  private async guard<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run()
    } catch (error) {
      if (!(error instanceof SubmissionStoreError)) throw error
      if (error.kind === 'conflict')
        throw new ConflictException({
          code: 'conflict',
          message: error.message,
        })
      if (error.kind === 'closed')
        throw new ForbiddenException({ code: 'closed', message: error.message })
      throw new ServiceUnavailableException({
        code: 'unavailable',
        message: error.message,
      })
    }
  }
}
