import {
  ForbiddenException,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common'
import type { SubmissionStatus } from '../../../shared/portal/field-rules'
import { asObject } from '../http/body'
import { guardStore, unavailable } from '../http/store-guard'
import {
  REVIEW_STORE,
  ReviewStoreError,
  type ReviewStore,
} from './review-store'

const DEFAULT_LIMIT = 25
const MAX_LIMIT = 100

@Injectable()
export class ReviewService {
  constructor(@Inject(REVIEW_STORE) private readonly store: ReviewStore) {}

  async entries(token: string, userId: string, query: Record<string, unknown>) {
    const status = readStatus(query.status)
    const limit = readNumber(query.limit, DEFAULT_LIMIT, 1, MAX_LIMIT)
    const offset = readNumber(query.offset, 0, 0, Number.MAX_SAFE_INTEGER)
    return this.guard(() =>
      this.store.entries(token, userId, { status, limit, offset }),
    )
  }

  async registrations(token: string, userId: string) {
    return this.guard(() => this.store.registrations(token, userId))
  }

  async window(token: string, userId: string) {
    return this.guard(() => this.store.window(token, userId))
  }

  async setWindow(token: string, userId: string, body: unknown) {
    const value = asObject(body)
    if (typeof value.submissionsOpen !== 'boolean')
      throw new UnprocessableEntityException({
        code: 'invalid_window',
        message: 'Say whether submissions are open.',
      })
    const submissionsOpen = value.submissionsOpen === true
    const deadline = readDeadline(value.deadline)
    if (deadline === undefined)
      throw new UnprocessableEntityException({
        code: 'invalid_window',
        message: 'The deadline must be a date and time, or empty.',
      })
    return this.guard(() =>
      this.store.setWindow(token, userId, { submissionsOpen, deadline }),
    )
  }

  private readonly guard = guardStore(
    (error): error is ReviewStoreError => error instanceof ReviewStoreError,
    (error) =>
      error.kind === 'not_organizer'
        ? new ForbiddenException({
            code: 'not_organizer',
            message: error.message,
          })
        : unavailable(error.message),
  )
}

function readStatus(value: unknown): SubmissionStatus | null {
  return value === 'draft' || value === 'submitted' ? value : null
}

function readNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number.parseInt(String(value ?? ''), 10)
  if (!Number.isInteger(parsed)) return fallback
  return Math.min(Math.max(parsed, min), max)
}

function readDeadline(value: unknown): string | null | undefined {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string') return undefined
  const stamp = new Date(value)
  if (Number.isNaN(stamp.getTime())) return undefined
  return stamp.toISOString()
}
