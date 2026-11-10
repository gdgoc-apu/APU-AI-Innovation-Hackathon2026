import type { SupabaseClient } from '@supabase/supabase-js'
import type { ServedScores, ShortlistSource, ShortlistState } from './review'

/** One entry's served scores as the schema returns them; numerics arrive as text. */
export type ScoreRow = {
  submission_id: string
  staff_score: string | number | null
  staff_count: number
  judge_score: string | number | null
  judge_count: number
  organiser_score: string | number | null
  organiser_count: number
}

export type ShortlistRow = {
  submission_id: string
  source: ShortlistSource
  shortlisted_at: string
}

const NO_SCORES: ServedScores = {
  staffScore: null,
  staffCount: 0,
  judgeScore: null,
  judgeCount: 0,
  organiserScore: null,
  organiserCount: 0,
}

function asScore(value: string | number | null): number | null {
  return value === null ? null : Number(value)
}

/** The served numbers as the browser should see them, or no scores at all for an unreviewed entry. */
export function toScores(row: ScoreRow | undefined): ServedScores {
  if (row === undefined) return NO_SCORES
  return {
    staffScore: asScore(row.staff_score),
    staffCount: Number(row.staff_count),
    judgeScore: asScore(row.judge_score),
    judgeCount: Number(row.judge_count),
    organiserScore: asScore(row.organiser_score),
    organiserCount: Number(row.organiser_count),
  }
}

export function toShortlist(
  row: Pick<ShortlistRow, 'source' | 'shortlisted_at'> | null,
): ShortlistState | null {
  return row === null ? null : { source: row.source, at: row.shortlisted_at }
}

/** The rows keyed by the submission they describe, so a page pairs them without a scan per entry. */
export function bySubmission<T extends { submission_id: string }>(
  rows: T[],
): Map<string, T> {
  return new Map(rows.map((row) => [row.submission_id, row]))
}

/** The served scores for a page of entries, in one call. */
export async function entryScores(
  client: SupabaseClient,
  targets: string[],
  outage: (message: string) => Error,
): Promise<ScoreRow[]> {
  if (targets.length === 0) return []
  const result = await client.rpc('portal_entry_scores', { targets })
  if (result.error !== null) throw outage(result.error.message)
  return (result.data ?? []) as ScoreRow[]
}

/** The shortlist rows for the named entries, or every shortlist row when none are named. */
export async function shortlistRows(
  client: SupabaseClient,
  outage: (message: string) => Error,
  targets?: string[],
): Promise<ShortlistRow[]> {
  if (targets?.length === 0) return []
  const query = client
    .from('submission_shortlist')
    .select('submission_id, source, shortlisted_at')
  const result = await (targets === undefined
    ? query
    : query.in('submission_id', targets))
  if (result.error !== null) throw outage(result.error.message)
  return (result.data ?? []) as ShortlistRow[]
}
