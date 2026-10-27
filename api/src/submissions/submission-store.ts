import { Inject, Injectable } from '@nestjs/common'
import { createClient } from '@supabase/supabase-js'
import { API_CONFIG, type ApiConfig } from '../config'
import type { SubmissionDraftFields } from '../../../shared/portal/field-rules'
import type { Submission } from './submission'

export const SUBMISSION_STORE = Symbol('SUBMISSION_STORE')

export type SubmissionStoreFailure = 'closed' | 'conflict' | 'unavailable'

export class SubmissionStoreError extends Error {
  constructor(
    readonly kind: SubmissionStoreFailure,
    message: string,
  ) {
    super(message)
  }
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

  private client(token: string) {
    return createClient(this.config.supabaseUrl, this.config.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    })
  }
}

function failure(code: string | undefined): SubmissionStoreError {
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
