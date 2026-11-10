import type { SubmissionFields } from '../../../shared/portal/field-rules'
import type { ServedScores, ShortlistState } from '../review/review'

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
  shortlist: ShortlistState | null
  scores: ServedScores
}

/** A ranking as a surface receives it: the entries it may show, and the counts behind it. */
export type Ranked<T> = {
  entries: T[]
  shortlistedCount: number
  markedCount: number
}

export type TopFive = Ranked<JudgeProject>

/** How many ranked entries a top five shows. */
export const TOP_FIVE = 5

/**
 * The entries a top five may show: those a judge has scored, in the order they were served, capped.
 * The counts say whether the shortlist is empty or merely unmarked.
 */
export function rankTopFive<T extends { scores: ServedScores }>(
  entries: T[],
): Ranked<T> {
  const marked = entries.filter((entry) => entry.scores.judgeCount > 0)
  return {
    entries: marked.slice(0, TOP_FIVE),
    shortlistedCount: entries.length,
    markedCount: marked.length,
  }
}

export type ReviewInput = { body: string; score: number | null }

export const reviewRules = {
  body: { min: 1, max: 2000 },
  score: { min: 1, max: 10, decimals: 2 },
} as const
