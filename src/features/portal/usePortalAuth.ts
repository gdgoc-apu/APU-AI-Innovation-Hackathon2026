import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { getPortalClient, type PortalClient } from './client'
import { captureInvite } from './teams'

type AuthState =
  | { phase: 'loading' }
  | { phase: 'unavailable'; error?: string }
  | {
      phase: 'ready'
      client: PortalClient
      session: Session | null
      error?: string
    }

export function usePortalAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ phase: 'loading' })
  useEffect(() => {
    let mounted = true
    let unsubscribe: (() => void) | undefined
    try {
      captureInvite()
      const client = getPortalClient()
      if (!client) {
        setState({ phase: 'unavailable' })
        return
      }
      const listener = client.auth.onAuthStateChange((_event, session) => {
        if (mounted) setState({ phase: 'ready', client, session })
      })
      unsubscribe = () => listener.data.subscription.unsubscribe()
      void client.auth
        .getSession()
        .then(({ data, error }) => {
          if (!mounted) return
          const params = new URLSearchParams(window.location.search)
          const hash = new URLSearchParams(window.location.hash.slice(1))
          const failedLink = error || params.has('error') || hash.has('error')
          if (params.has('code') || params.has('error') || hash.has('error'))
            window.history.replaceState({}, '', window.location.pathname)
          setState({
            phase: 'ready',
            client,
            session: data.session,
            ...(failedLink
              ? {
                  error:
                    'Sign-in could not be completed. Try Google again or request a new email link in this browser.',
                }
              : {}),
          })
        })
        .catch(() => {
          if (mounted)
            setState({
              phase: 'unavailable',
              error: 'Sign-in could not be loaded. Please reload the page.',
            })
        })
    } catch {
      setState({
        phase: 'unavailable',
        error: 'The submission portal is temporarily unavailable.',
      })
    }
    return () => {
      mounted = false
      unsubscribe?.()
    }
  }, [])
  return state
}
