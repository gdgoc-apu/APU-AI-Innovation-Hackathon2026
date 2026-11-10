import { Inject, Injectable } from '@nestjs/common'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { SubmissionFields } from '../../../shared/portal/field-rules'
import { API_CONFIG, type ApiConfig } from '../config'
import type {
  ServedScores,
  ShortlistSource,
  ShortlistState,
} from '../review/review'
import {
  bySubmission,
  entryScores,
  shortlistRows,
  toScores,
  toShortlist,
  type ScoreRow,
} from '../review/served-scores'
import { callerClient, isJudge, isOrganiser } from '../supabase/caller'
import {
  rankTopFive,
  type JudgeProject,
  type JudgeReview,
  type ReviewInput,
  type TopFive,
} from './judge'

export const JUDGE_STORE = Symbol('JUDGE_STORE')

export type JudgeStoreFailure = 'not_judge' | 'not_allowed' | 'unavailable'

export class JudgeStoreError extends Error {
  constructor(
    readonly kind: JudgeStoreFailure,
    message: string,
  ) {
    super(message)
  }
}

export interface JudgeStore {
  projects(token: string, userId: string): Promise<JudgeProject[]>
  topFive(token: string, userId: string): Promise<TopFive>
  reviews(token: string, userId: string): Promise<JudgeReview[]>
  save(
    token: string,
    userId: string,
    submissionId: string,
    input: ReviewInput,
  ): Promise<JudgeReview>
  /** The leader of the caller's own team, so a judge cannot score their own entry. */
  ownTeamLeader(token: string, userId: string): Promise<string | null>
  owner(token: string, submissionId: string): Promise<string | null>
}

/** A row of the schema's ranked shortlist read: one entry's scores plus how it was shortlisted. */
type RankedRow = ScoreRow & {
  shortlist_source: ShortlistSource
  shortlisted_at: string
}

/** An entry that still needs its own review, its team's track and its submission attached. */
type ServedEntry = {
  submission: SubmissionFields
  shortlist: ShortlistState | null
  scores: ServedScores
}

type CommentRow = {
  submission_id: string
  author_id: string
  body: string
  score: number | string | null
  updated_at: string
}

@Injectable()
export class SupabaseJudgeStore implements JudgeStore {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  async projects(token: string, userId: string): Promise<JudgeProject[]> {
    const client = await this.judgeClient(token, userId)
    const outage = this.outage()
    const listed = bySubmission(await shortlistRows(client, outage))
    if (listed.size === 0) return []

    const entries = await client
      .from('submissions')
      .select('*')
      .eq('status', 'submitted')
      .order('submitted_at', { ascending: false })
    if (entries.error !== null) throw outage(entries.error.message)
    const submissions = ((entries.data ?? []) as SubmissionFields[]).filter(
      (row) => listed.has(row.id),
    )
    const served = bySubmission(
      await entryScores(
        client,
        submissions.map((row) => row.id),
        outage,
      ),
    )

    return this.hydrate(
      client,
      userId,
      outage,
      submissions.map((submission) => ({
        submission,
        shortlist: toShortlist(listed.get(submission.id) ?? null),
        scores: toScores(served.get(submission.id)),
      })),
    )
  }

  async topFive(token: string, userId: string): Promise<TopFive> {
    const client = await this.commenterClient(token, userId)
    const outage = this.outage()
    const ranked = await client.rpc('portal_shortlist_ranked')
    if (ranked.error !== null) throw outage(ranked.error.message)

    const trimmed = rankTopFive(
      ((ranked.data ?? []) as RankedRow[]).map((row) => ({
        submissionId: row.submission_id,
        shortlist: { source: row.shortlist_source, at: row.shortlisted_at },
        scores: toScores(row),
      })),
    )
    if (trimmed.entries.length === 0)
      return {
        entries: [],
        shortlistedCount: trimmed.shortlistedCount,
        markedCount: trimmed.markedCount,
      }

    const found = await client
      .from('submissions')
      .select('*')
      .in(
        'id',
        trimmed.entries.map((row) => row.submissionId),
      )
      .eq('status', 'submitted')
    if (found.error !== null) throw outage(found.error.message)
    const byId = new Map(
      ((found.data ?? []) as SubmissionFields[]).map((row) => [row.id, row]),
    )

    const entries = await this.hydrate(
      client,
      userId,
      outage,
      trimmed.entries.flatMap((row) => {
        const submission = byId.get(row.submissionId)
        return submission === undefined
          ? []
          : [{ submission, shortlist: row.shortlist, scores: row.scores }]
      }),
    )
    return {
      entries,
      shortlistedCount: trimmed.shortlistedCount,
      markedCount: trimmed.markedCount,
    }
  }

  /**
   * Fills each entry in with its team's name and track and the caller's own review, keeping the
   * order given.
   */
  private async hydrate(
    client: SupabaseClient,
    userId: string,
    outage: (message: string) => Error,
    rows: ServedEntry[],
  ): Promise<JudgeProject[]> {
    const leaderIds = [...new Set(rows.map((row) => row.submission.owner_id))]
    const [teams, comments] = await Promise.all([
      leaderIds.length
        ? client
            .from('portal_teams')
            .select('leader_id, name, track_id')
            .in('leader_id', leaderIds)
        : Promise.resolve({ data: [], error: null }),
      rows.length
        ? client
            .from('submission_comments')
            .select('*')
            .eq('author_id', userId)
            .in(
              'submission_id',
              rows.map((row) => row.submission.id),
            )
        : Promise.resolve({ data: [], error: null }),
    ])
    for (const result of [teams, comments])
      if ('error' in result && result.error !== null)
        throw outage(result.error.message)

    const teamRows = (teams.data ?? []) as {
      leader_id: string
      name: string
      track_id: string
    }[]
    const mine = (comments.data ?? []) as CommentRow[]

    return rows.map(({ submission, shortlist, scores }) => {
      const team = teamRows.find((row) => row.leader_id === submission.owner_id)
      const comment = mine.find((row) => row.submission_id === submission.id)
      return {
        submission,
        teamName: team?.name ?? submission.team_name,
        trackId: team?.track_id ?? '',
        myReview: comment ? toReview(comment) : null,
        shortlist,
        scores,
      }
    })
  }

  private outage() {
    return (message: string) => new JudgeStoreError('unavailable', message)
  }

  async reviews(token: string, userId: string): Promise<JudgeReview[]> {
    const client = this.client(token)
    const organiser = await isOrganiser(
      client,
      userId,
      (message) => new JudgeStoreError('unavailable', message),
    )
    let query = client.from('submission_comments').select('*')
    if (!organiser) query = query.eq('author_id', userId)
    const result = await query.order('updated_at', { ascending: false })
    if (result.error !== null)
      throw new JudgeStoreError('unavailable', result.error.message)
    return ((result.data ?? []) as CommentRow[]).map(toReview)
  }

  async save(
    token: string,
    userId: string,
    submissionId: string,
    input: ReviewInput,
  ): Promise<JudgeReview> {
    const client = await this.commenterClient(token, userId)
    const result = await client
      .from('submission_comments')
      .upsert(
        {
          submission_id: submissionId,
          author_id: userId,
          body: input.body,
          score: input.score,
        },
        { onConflict: 'submission_id,author_id' },
      )
      .select('*')
      .single()
    if (result.error !== null)
      throw new JudgeStoreError('unavailable', result.error.message)
    return toReview(result.data as CommentRow)
  }

  async ownTeamLeader(token: string, userId: string): Promise<string | null> {
    const client = this.client(token)
    const membership = await client
      .from('portal_team_members')
      .select('team_id')
      .eq('user_id', userId)
      .maybeSingle()
    if (membership.error !== null)
      throw new JudgeStoreError('unavailable', membership.error.message)
    if (membership.data === null) return null
    const team = await client
      .from('portal_teams')
      .select('leader_id')
      .eq('id', membership.data.team_id)
      .maybeSingle()
    if (team.error !== null)
      throw new JudgeStoreError('unavailable', team.error.message)
    return team.data?.leader_id ?? null
  }

  async owner(token: string, submissionId: string): Promise<string | null> {
    const client = this.client(token)
    const result = await client
      .from('submissions')
      .select('owner_id')
      .eq('id', submissionId)
      .maybeSingle()
    if (result.error !== null)
      throw new JudgeStoreError('unavailable', result.error.message)
    return result.data?.owner_id ?? null
  }

  private async judgeClient(token: string, userId: string) {
    const client = this.client(token)
    const judges = await isJudge(
      client,
      userId,
      (message) => new JudgeStoreError('unavailable', message),
    )
    if (!judges)
      throw new JudgeStoreError(
        'not_judge',
        'Only judges can open the judging workspace.',
      )
    return client
  }

  /**
   * Anyone who may review: judges and organisers both leave a note and a score.
   * The database accepts both authors, so this mirrors its rule.
   */
  private async commenterClient(token: string, userId: string) {
    const client = this.client(token)
    const outage = (message: string) =>
      new JudgeStoreError('unavailable', message)
    if (await isJudge(client, userId, outage)) return client
    if (await isOrganiser(client, userId, outage)) return client
    throw new JudgeStoreError(
      'not_allowed',
      'Only judges and organisers can review an entry.',
    )
  }

  private client(token: string) {
    return callerClient(this.config, token)
  }
}

function toReview(row: CommentRow): JudgeReview {
  return {
    submissionId: row.submission_id,
    authorId: row.author_id,
    body: row.body,
    // A numeric column can arrive as text, which would reach the browser as a string.
    score: row.score === null ? null : Number(row.score),
    updatedAt: row.updated_at,
  }
}
