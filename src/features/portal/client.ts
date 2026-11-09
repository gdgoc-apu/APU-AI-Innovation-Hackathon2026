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
  // TEMPORARY (revert after use): accept an admin-generated sign-in link, whose tokens
  // arrive in the URL fragment instead of as a PKCE code.
  const fragment = new URLSearchParams(window.location.hash.slice(1))
  const accessToken = fragment.get('access_token')
  const refreshToken = fragment.get('refresh_token')
  if (accessToken && refreshToken) {
    // Remove the tokens from the address bar so they aren't kept in history.
    history.replaceState(null, '', window.location.pathname + window.location.search)
    void client.auth
      .setSession({ access_token: accessToken, refresh_token: refreshToken })
      .then(({ error }) => {
        if (error) console.error('Admin sign-in link failed:', error.message)
      })
  }
  return client
}
