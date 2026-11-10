import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import { asObject } from '../http/body'
import { guardStore, unavailable } from '../http/store-guard'
import { reviewRules, type ReviewInput } from './judge'
import { JUDGE_STORE, JudgeStoreError, type JudgeStore } from './judge-store'

@Injectable()
export class JudgeService {
  constructor(@Inject(JUDGE_STORE) private readonly store: JudgeStore) {}

  async projects(token: string, userId: string) {
    return this.guard(() => this.store.projects(token, userId))
  }

  async topFive(token: string, userId: string) {
    return this.guard(() => this.store.topFive(token, userId))
  }

  async reviews(token: string, userId: string) {
    return this.guard(() => this.store.reviews(token, userId))
  }

  async save(
    token: string,
    userId: string,
    submissionId: string,
    body: unknown,
  ) {
    const input = readReview(body)
    const owner = await this.guard(() => this.store.owner(token, submissionId))
    if (owner === null)
      throw new NotFoundException({
        code: 'project_not_found',
        message: 'That project is not open for judging.',
      })
    const ownLeader = await this.guard(() =>
      this.store.ownTeamLeader(token, userId),
    )
    if (ownLeader !== null && ownLeader === owner)
      throw new ForbiddenException({
        code: 'own_team',
        message: 'You cannot review a project from your own team.',
      })
    const review = await this.guard(() =>
      this.store.save(token, userId, submissionId, input),
    )
    return { review }
  }

  private readonly guard = guardStore(
    (error): error is JudgeStoreError => error instanceof JudgeStoreError,
    (error) =>
      error.kind === 'not_judge' || error.kind === 'not_allowed'
        ? new ForbiddenException({ code: error.kind, message: error.message })
        : unavailable(error.message),
  )
}

function readReview(body: unknown): ReviewInput {
  const value = asObject(body)
  const text = typeof value.body === 'string' ? value.body.trim() : ''
  if (text.length < reviewRules.body.min || text.length > reviewRules.body.max)
    throw new UnprocessableEntityException({
      code: 'invalid_review',
      message: `Write between ${reviewRules.body.min} and ${reviewRules.body.max} characters.`,
    })
  return { body: text, score: readScore(value.score) }
}

function readScore(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = typeof value === 'number' ? value : Number(value)
  if (
    !Number.isFinite(parsed) ||
    parsed < reviewRules.score.min ||
    parsed > reviewRules.score.max
  )
    throw new UnprocessableEntityException({
      code: 'invalid_review',
      message: `A score is a number from ${reviewRules.score.min} to ${reviewRules.score.max} with up to ${reviewRules.score.decimals} decimals, or left empty.`,
    })
  const factor = 10 ** reviewRules.score.decimals
  return Math.round(parsed * factor) / factor
}
