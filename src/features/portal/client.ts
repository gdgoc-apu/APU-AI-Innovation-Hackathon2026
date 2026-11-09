import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './types'

export type PortalClient = SupabaseClient<Database>
let client: PortalClient | null = null

export function getPortalClient(): PortalClient | null {
  if (typeof window === 'undefined') return null
  if (client) return client
  const url = import.meta.env.PUBLIC_SUPABASE_URL as string | undefined
  const key = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY as
    string | undefined
  if (!url || !key) return null
  if (!key.startsWith('sb_publishable_'))
    throw new Error('The portal requires a Supabase publishable key.')
  const endpoint = new URL(url)
  if (endpoint.protocol !== 'https:')
    throw new Error('The portal requires an HTTPS Supabase URL.')
  client = createClient<Database>(url, key, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    },
  })
  return client
}
