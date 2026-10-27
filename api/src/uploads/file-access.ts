import { Inject, Injectable } from '@nestjs/common'
import type { SupabaseClient } from '@supabase/supabase-js'
import { API_CONFIG, type ApiConfig } from '../config'
import {
  CallerLookupError,
  callerClient,
  isOrganiser,
  teamOf,
} from '../supabase/caller'
import type { UploadKind } from '../../../shared/portal/field-rules'

export const FILE_ACCESS = Symbol('FILE_ACCESS')

export interface FileAccess {
  mayRead(input: {
    token: string
    userId: string
    kind: UploadKind
    key: string
  }): Promise<boolean>
  /** Whether the caller leads their team, which is who may write the team's deck. */
  leadsTeam(token: string, userId: string): Promise<boolean>
}

/** Allows the object's owner, an organiser, or a judge reading an already-submitted deck. */
@Injectable()
export class SupabaseFileAccess implements FileAccess {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  async mayRead(input: {
    token: string
    userId: string
    kind: UploadKind
    key: string
  }): Promise<boolean> {
    if (input.key.startsWith(`${input.userId}/`)) return true
    const client = callerClient(this.config, input.token)
    const failure = (message: string) => new CallerLookupError(message)
    if (await isOrganiser(client, input.userId, failure)) return true
    return (
      input.kind === 'deck' &&
      (await isSubmittedDeck(client, input.key, failure))
    )
  }

  async leadsTeam(token: string, userId: string): Promise<boolean> {
    const client = callerClient(this.config, token)
    const team = await teamOf(
      client,
      userId,
      (message) => new CallerLookupError(message),
    )
    return team?.leaderId === userId
  }
}

async function isSubmittedDeck(
  client: SupabaseClient,
  key: string,
  failure: (message: string) => Error,
): Promise<boolean> {
  const deck = await client
    .from('submissions')
    .select('id')
    .eq('deck_path', key)
    .eq('status', 'submitted')
    .maybeSingle()
  if (deck.error !== null) throw failure(deck.error.message)
  return deck.data !== null
}
