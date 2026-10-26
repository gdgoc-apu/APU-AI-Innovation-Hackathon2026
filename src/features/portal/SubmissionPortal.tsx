import { useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { usePortalAuth } from './usePortalAuth'
import { loadWorkspace, portalError } from './api'
import type { PortalClient } from './client'
import { SignInForm } from './components/SignInForm'
import { SubmissionForm } from './components/SubmissionForm'
import { OrganizerDashboard } from './components/OrganizerDashboard'
import { Notice, PortalButton } from './components/PortalUI'

function Workspace({
  client,
  user,
  review,
  onDirtyChange,
}: {
  client: PortalClient
  user: User
  review: boolean
  onDirtyChange: (dirty: boolean) => void
}) {
  const [data, setData] = useState<Awaited<
    ReturnType<typeof loadWorkspace>
  > | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setError('')
    setData(null)
    void loadWorkspace(client, user.id)
      .then((data) => {
        if (active) setData(data)
      })
      .catch((error) => {
        if (active) setError(portalError(error))
      })
    return () => {
      active = false
    }
  }, [client, user.id, retry])

  if (error)
    return (
      <div className="space-y-4">
        <Notice error>We couldn’t load your entry. {error}</Notice>
        <PortalButton onClick={() => setRetry((value) => value + 1)}>
          Try again
        </PortalButton>
      </div>
    )
  if (!data) return <Notice>Loading your workspace…</Notice>
  if (review && !data.isOrganizer)
    return (
      <Notice error>
        This account does not have organiser access. Your team entry is
        available in the participant portal.
      </Notice>
    )
  return (
    <div className="space-y-6">
      {data.isOrganizer && (
        <a
          href={review ? '/portal/' : '/portal/review/'}
          className="inline-flex min-h-11 items-center text-sm text-brand underline"
        >
          {review ? 'Open my team entry' : 'Open organiser review'}
        </a>
      )}
      {review ? (
        <OrganizerDashboard client={client} initialSettings={data.settings} />
      ) : (
        <SubmissionForm
          client={client}
          userId={user.id}
          initialEntry={data.submission}
          settings={data.settings}
          onDirtyChange={onDirtyChange}
        />
      )}
    </div>
  )
}

export function SubmissionPortal({ review = false }: { review?: boolean }) {
  const auth = usePortalAuth()
  const [signOutError, setSignOutError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [dirty, setDirty] = useState(false)
  if (auth.phase === 'loading')
    return <Notice>Loading the submission portal…</Notice>
  if (auth.phase === 'unavailable')
    return (
      <Notice error={!!auth.error}>
        {auth.error ||
          'The submission portal is being prepared. Sign-in will be available here once the organisers open it.'}
      </Notice>
    )
  const { client, session } = auth
  async function signOut() {
    if (
      dirty &&
      !window.confirm('You have unsaved changes. Sign out without saving them?')
    )
      return
    setSigningOut(true)
    setSignOutError('')
    try {
      const result = await client.auth.signOut({ scope: 'local' })
      if (result.error) throw result.error
    } catch {
      setSignOutError('Sign-out failed. Please try again.')
    } finally {
      setSigningOut(false)
    }
  }
  return (
    <div className="space-y-6">
      {auth.error && <Notice error>{auth.error}</Notice>}
      {!session ? (
        <SignInForm
          client={client}
          returnPath={review ? '/portal/review/' : '/portal/'}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/15 pb-6">
            <p className="min-w-0 break-all text-sm text-ink/70">
              Signed in as{' '}
              <span className="font-medium text-ink">{session.user.email}</span>
            </p>
            <PortalButton
              variant="secondary"
              onClick={() => void signOut()}
              disabled={signingOut}
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </PortalButton>
          </div>
          {signOutError && <Notice error>{signOutError}</Notice>}
          <Workspace
            key={session.user.id}
            client={client}
            user={session.user}
            review={review}
            onDirtyChange={setDirty}
          />
        </>
      )}
    </div>
  )
}
