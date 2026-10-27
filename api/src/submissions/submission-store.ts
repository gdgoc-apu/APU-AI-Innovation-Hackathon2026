import { Inject, Injectable } from '@nestjs/common'
import { API_CONFIG, type ApiConfig } from '../config'
import { callerClient } from '../supabase/caller'
import type { SubmissionDraftFields } from '../../../shared/portal/field-rules'
import type { Submission } from './submission'

export const SUBMISSION_STORE = Symbol('SUBMISSION_STORE')

export type SubmissionStoreFailure =
  'closed' | 'locked' | 'conflict' | 'unavailable'

export class SubmissionStoreError extends Error {
  constructor(
    readonly kind: SubmissionStoreFailure,
    message: string,
  ) {
    super(message)
  }
}

export type FinaliseContext = {
  isLeader: boolean
  memberCount: number
  hasDeck: boolean
  status: 'draft' | 'submitted' | null
  version: number | null
}

export interface SubmissionStore {
  /** The caller's team entry: the leader owns it, members read the same row. */
  read(token: string, userId: string): Promise<Submission | null>
  save(
    token: string,
    userId: string,
    draft: SubmissionDraftFields,
    version: number | null,
  ): Promise<Submission>
  /** Records a key the API itself signed; null when the caller owns no entry. */
  attachDeck(
    token: string,
    userId: string,
    key: string,
  ): Promise<Submission | null>
  /** What the cheap gates need before anything is queued. */
  finaliseContext(token: string, userId: string): Promise<FinaliseContext>
  /** Performs the atomic lock; the database triggers refuse an incomplete or already-locked entry. */
  markSubmitted(
    token: string,
    userId: string,
    version: number | null,
  ): Promise<void>
}

/** Every call carries the participant's own token, so row-level security stays the boundary. */
@Injectable()
export class SupabaseSubmissionStore implements SubmissionStore {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  async read(token: string, userId: string): Promise<Submission | null> {
    const client = this.client(token)
    const membership = await client
      .from('portal_team_members')
      .select('team_id')
      .eq('user_id', userId)
      .maybeSingle()
    if (membership.error !== null)
      throw new SubmissionStoreError('unavailable', membership.error.message)
    if (membership.data === null) return null

    const team = await client
      .from('portal_teams')
      .select('leader_id')
      .eq('id', membership.data.team_id)
      .maybeSingle()
    if (team.error !== null)
      throw new SubmissionStoreError('unavailable', team.error.message)
    if (team.data === null) return null

    const entry = await client
      .from('submissions')
      .select('*')
      .eq('owner_id', team.data.leader_id)
      .maybeSingle()
    if (entry.error !== null)
      throw new SubmissionStoreError('unavailable', entry.error.message)
    return (entry.data as Submission | null) ?? null
  }

  async save(
    token: string,
    userId: string,
    draft: SubmissionDraftFields,
    version: number | null,
  ): Promise<Submission> {
    const client = this.client(token)
    if (version === null) {
      const created = await client
        .from('submissions')
        .insert({ ...draft, owner_id: userId, status: 'draft' })
        .select('*')
        .single()
      if (created.error !== null) throw failure(created.error.code)
      return created.data as Submission
    }

    // Scoping by owner_id as well as version keeps a member from writing the leader's entry.
    const updated = await client
      .from('submissions')
      .update(draft)
      .eq('owner_id', userId)
      .eq('version', version)
      .select('*')
      .maybeSingle()
    if (updated.error !== null) throw failure(updated.error.code)
    if (updated.data === null)
      throw new SubmissionStoreError(
        'conflict',
        'This entry changed in another tab. Reload your saved draft before trying again.',
      )
    return updated.data as Submission
  }

  async attachDeck(
    token: string,
    userId: string,
    key: string,
  ): Promise<Submission | null> {
    const client = this.client(token)
    const updated = await client
      .from('submissions')
      .update({ deck_path: key })
      .eq('owner_id', userId)
      .select('*')
      .maybeSingle()
    if (updated.error !== null) throw failure(updated.error.code)
    return (updated.data as Submission | null) ?? null
  }

  async finaliseContext(
    token: string,
    userId: string,
  ): Promise<FinaliseContext> {
    const client = this.client(token)
    const membership = await client
      .from('portal_team_members')
      .select('team_id')
      .eq('user_id', userId)
      .maybeSingle()
    if (membership.error !== null)
      throw new SubmissionStoreError('unavailable', membership.error.message)
    if (membership.data === null)
      return {
        isLeader: false,
        memberCount: 0,
        hasDeck: false,
        status: null,
        version: null,
      }

    const team = await client
      .from('portal_teams')
      .select('leader_id')
      .eq('id', membership.data.team_id)
      .maybeSingle()
    if (team.error !== null)
      throw new SubmissionStoreError('unavailable', team.error.message)

    const roster = await client
      .from('portal_team_members')
      .select('user_id', { count: 'exact', head: true })
      .eq('team_id', membership.data.team_id)
    if (roster.error !== null)
      throw new SubmissionStoreError('unavailable', roster.error.message)

    const entry = await client
      .from('submissions')
      .select('deck_path, status, version')
      .eq('owner_id', userId)
      .maybeSingle()
    if (entry.error !== null)
      throw new SubmissionStoreError('unavailable', entry.error.message)

    return {
      isLeader: team.data?.leader_id === userId,
      memberCount: roster.count ?? 0,
      hasDeck: !!entry.data?.deck_path,
      status: entry.data?.status ?? null,
      version: entry.data?.version ?? null,
    }
  }

  async markSubmitted(
    token: string,
    userId: string,
    version: number | null,
  ): Promise<void> {
    const client = this.client(token)
    const updated = await client
      .from('submissions')
      .update({ status: 'submitted' })
      .eq('owner_id', userId)
      .eq('version', version ?? -1)
      .select('id')
      .maybeSingle()
    if (updated.error !== null) throw failure(updated.error.code)
    if (updated.data === null)
      throw new SubmissionStoreError(
        'conflict',
        'This entry changed before it could be locked. Reload and try again.',
      )
  }

  private client(token: string) {
    return callerClient(this.config, token)
  }
}

function failure(code: string | undefined): SubmissionStoreError {
  if (code === '55000')
    return new SubmissionStoreError(
      'locked',
      'This entry is already submitted, so it can no longer be changed.',
    )
  if (code === '42501')
    return new SubmissionStoreError(
      'closed',
      'Submissions are closed, so this change was not saved.',
    )
  if (code === '23505')
    return new SubmissionStoreError(
      'conflict',
      'This team already has an entry. Refresh the portal to see it.',
    )
  return new SubmissionStoreError(
    'unavailable',
    'The entry could not be saved. Try again in a moment.',
  )
}
