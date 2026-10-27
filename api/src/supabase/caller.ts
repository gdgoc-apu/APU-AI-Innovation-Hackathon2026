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

/** Whether the caller's own rows list them as an organiser. */
export async function isOrganiser(
  client: SupabaseClient,
  userId: string,
  failure: (message: string) => Error,
): Promise<boolean> {
  const result = await client
    .from('portal_organizers')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (result.error !== null) throw failure(result.error.message)
  return result.data !== null
}
