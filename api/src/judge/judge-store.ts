import { Inject, Injectable } from '@nestjs/common'
import { API_CONFIG, type ApiConfig } from '../config'
import { callerClient, isJudge, isOrganiser } from '../supabase/caller'
import type { JudgeProject, JudgeReview, ReviewInput } from './judge'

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
    const [entries, comments] = await Promise.all([
      client
        .from('submissions')
        .select('*')
        .eq('status', 'submitted')
        .order('submitted_at', { ascending: false }),
      client.from('submission_comments').select('*').eq('author_id', userId),
    ])
    for (const result of [entries, comments])
      if (result.error !== null)
        throw new JudgeStoreError('unavailable', result.error.message)

    const submissions = (entries.data ?? []) as JudgeProject['submission'][]
    const leaderIds = [...new Set(submissions.map((row) => row.owner_id))]
    const teams = leaderIds.length
      ? await client
          .from('portal_teams')
          .select('leader_id, name, track_id')
          .in('leader_id', leaderIds)
      : { data: [], error: null }
    if ('error' in teams && teams.error !== null)
      throw new JudgeStoreError('unavailable', teams.error.message)
    const teamRows = (teams.data ?? []) as {
      leader_id: string
      name: string
      track_id: string
    }[]
    const mine = (comments.data ?? []) as CommentRow[]

    return submissions.map((submission) => {
      const team = teamRows.find((row) => row.leader_id === submission.owner_id)
      const comment = mine.find((row) => row.submission_id === submission.id)
      return {
        submission,
        teamName: team?.name ?? submission.team_name,
        trackId: team?.track_id ?? '',
        myReview: comment ? toReview(comment) : null,
      }
    })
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
