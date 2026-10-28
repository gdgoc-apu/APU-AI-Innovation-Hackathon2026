import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { ApiConfig } from '../config'

/** A client that acts as the signed-in caller, so row-level security stays the boundary. */
export function callerClient(config: ApiConfig, token: string): SupabaseClient {
  return createClient(config.supabaseUrl, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
}

/** Thrown when a lookup could not be answered, so an outage is never read as "no". */
export class CallerLookupError extends Error {}

/** A client that acts as the caller once their own rows confirm they organise. */
export async function organiserClient(options: {
  config: ApiConfig
  token: string
  userId: string
  /** Wraps a lookup outage in the caller's own failure type. */
  outage: (message: string) => Error
  /** The failure a caller who does not organise receives. */
  refusal: () => Error
}): Promise<SupabaseClient> {
  const client = callerClient(options.config, options.token)
  const organises = await isOrganiser(client, options.userId, options.outage)
  if (!organises) throw options.refusal()
  return client
}

/** Whether the caller's own rows list them as an organiser. */
export async function isOrganiser(
  client: SupabaseClient,
  userId: string,
  failure: (message: string) => Error,
): Promise<boolean> {
  return hasListing(client, 'portal_organizers', userId, failure)
}

/** Whether the caller's own rows list them as a judge. */
export async function isJudge(
  client: SupabaseClient,
  userId: string,
  failure: (message: string) => Error,
): Promise<boolean> {
  return hasListing(client, 'portal_judges', userId, failure)
}

/** Reads one role table for the caller's own row, so RLS decides what is visible. */
async function hasListing(
  client: SupabaseClient,
  table: 'portal_organizers' | 'portal_judges',
  userId: string,
  failure: (message: string) => Error,
): Promise<boolean> {
  const result = await client
    .from(table)
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (result.error !== null) throw failure(result.error.message)
  return result.data !== null
}

/** The caller's own team and the member who leads it, or null when they are on no team. */
export async function teamOf(
  client: SupabaseClient,
  userId: string,
  failure: (message: string) => Error,
): Promise<{ teamId: string; leaderId: string } | null> {
  const membership = await client
    .from('portal_team_members')
    .select('team_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (membership.error !== null) throw failure(membership.error.message)
  if (membership.data === null) return null
  const team = await client
    .from('portal_teams')
    .select('leader_id')
    .eq('id', membership.data.team_id)
    .maybeSingle()
  if (team.error !== null) throw failure(team.error.message)
  if (team.data === null) return null
  return { teamId: membership.data.team_id, leaderId: team.data.leader_id }
}
