import {
  ConflictException,
  NotFoundException,
  ForbiddenException,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common'
import { Observable } from 'rxjs'
import {
  PORTAL_PDF,
  teamSize,
  validateSubmissionDraft,
} from '../../../shared/portal/field-rules'
import { asObject } from '../http/body'
import { guardStore, unavailable } from '../http/store-guard'
import {
  FINALISE_QUEUE,
  type FinaliseQueue,
  type JobEvent,
} from './finalise-queue'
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
    @Inject(FINALISE_QUEUE) private readonly queue: FinaliseQueue,
  ) {}

  /** Only the atomic lock is queued; anything that answers "may I submit" stays immediate. */
  async finalise(
    token: string,
    userId: string,
  ): Promise<{ jobId: string; status: 'queued' }> {
    const context = await this.guard(() =>
      this.store.finaliseContext(token, userId),
    )
    if (!context.isLeader)
      throw new ForbiddenException({
        code: 'not_leader',
        message: 'Only the team leader can submit the entry.',
      })
    if (context.status === 'submitted')
      throw new ConflictException({
        code: 'already_submitted',
        message: 'This entry is already submitted.',
      })
    if (!context.hasDeck)
      throw new UnprocessableEntityException({
        code: 'deck_missing',
        message: 'Upload your pitch deck before submitting.',
      })
    const missing = teamSize.min - context.memberCount
    if (missing > 0)
      throw new UnprocessableEntityException({
        code: 'team_too_small',
        message: `A team needs at least ${teamSize.min} members before submitting. Invite ${missing} more.`,
      })
    const jobId = await this.queue.add({
      userId,
      version: context.version,
      accessToken: token,
    })
    return { jobId, status: 'queued' }
  }

  async attachDeck(
    token: string,
    userId: string,
    body: unknown,
  ): Promise<{ submission: Submission }> {
    const value = asObject(body)
    const key = typeof value.key === 'string' ? value.key : ''
    if (!key.startsWith(`${userId}/`) || !key.endsWith(PORTAL_PDF.extension))
      throw new UnprocessableEntityException({
        code: 'invalid_deck',
        message: 'That file is not a pitch deck of yours.',
      })
    const submission = await this.guard(() =>
      this.store.attachDeck(token, userId, key),
    )
    if (submission === null)
      throw new ForbiddenException({
        code: 'not_leader',
        message: 'Only the team leader can attach the pitch deck.',
      })
    return { submission }
  }

  async jobEvents(
    jobId: string,
    userId: string,
  ): Promise<Observable<JobEvent>> {
    const owner = await this.queue.ownerOf(jobId)
    if (owner === null)
      throw new NotFoundException({
        code: 'job_not_found',
        message: 'That submission is no longer being tracked.',
      })
    if (owner !== userId)
      throw new ForbiddenException({
        code: 'not_owner',
        message: 'You can only follow your own submission.',
      })
    return this.queue.events(jobId)
  }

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
    const value = asObject(body)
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

  private readonly guard = guardStore(
    (error): error is SubmissionStoreError =>
      error instanceof SubmissionStoreError,
    (error) => {
      if (error.kind === 'conflict' || error.kind === 'locked')
        return new ConflictException({
          code: error.kind,
          message: error.message,
        })
      if (error.kind === 'closed')
        return new ForbiddenException({
          code: 'closed',
          message: error.message,
        })
      return unavailable(error.message)
    },
  )
}
