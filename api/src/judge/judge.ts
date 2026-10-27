import type { SubmissionFields } from '../../../shared/portal/field-rules'

export type JudgeReview = {
  submissionId: string
  authorId: string
  body: string
  score: number | null
  updatedAt: string
}

export type JudgeProject = {
  submission: SubmissionFields
  teamName: string
  trackId: string
  myReview: JudgeReview | null
}

export type ReviewInput = { body: string; score: number | null }

export const reviewRules = {
  body: { min: 1, max: 2000 },
  score: { min: 1, max: 10, decimals: 2 },
} as const
