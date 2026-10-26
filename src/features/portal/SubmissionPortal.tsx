import { useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { usePortalAuth } from './usePortalAuth'
import { loadWorkspace, portalError } from './api'
import type { PortalClient } from './client'
import { SignInForm } from './components/SignInForm'
import { SubmissionForm } from './components/SubmissionForm'
import { OrganizerDashboard } from './components/OrganizerDashboard'
import { Notice, PortalButton } from './components/PortalUI'
import { TeamSetup } from './components/TeamSetup'
import { TeamRoster } from './components/TeamRoster'
import { SubmissionReceipt } from './components/SubmissionReceipt'
import { PortalProgress } from './components/PortalProgress'

function Workspace({
  client,
  user,
  review,
  onDirtyChange,
  dirty,
}: {
  client: PortalClient
  user: User
  review: boolean
  onDirtyChange: (dirty: boolean) => void
  dirty: boolean
}) {
  const [data, setData] = useState<Awaited<
    ReturnType<typeof loadWorkspace>
  > | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [view, setView] = useState<'project' | 'team'>('project')
  const workspaceTitle = useRef<HTMLHeadingElement>(null)
  const teamId = data?.team?.id
  useEffect(() => {
    if (teamId) workspaceTitle.current?.focus()
  }, [teamId])
  function refreshTeam() {
    if (
      !dirty ||
      window.confirm(
        'Refresh the team? Any unsaved project changes will be discarded.',
      )
    )
      setRetry((value) => value + 1)
  }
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
      <div className="space-y-4">
        <Notice error>
          This account does not have organiser access. Your team entry is
          available in the participant portal.
        </Notice>
        <a
          href="/portal/"
          className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline"
        >
          Go to my team workspace
        </a>
      </div>
    )
  return (
    <div className="space-y-6">
      {!review && (
        <PortalProgress
          stage={
            !data.team ? 1 : data.submission?.status === 'submitted' ? 3 : 2
          }
        />
      )}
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
      ) : data.team ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2
                ref={workspaceTitle}
                tabIndex={-1}
                className="scroll-mt-28 break-words text-2xl font-semibold tracking-tight"
              >
                {data.team.name}
              </h2>
              <p className="mt-1 text-sm text-ink/70">
                {data.submission?.status === 'submitted'
                  ? 'Your final entry is received. You can view your project and team below.'
                  : data.team.leader_id === user.id
                    ? 'Your next step: prepare the entry and invite your teammates.'
                    : 'You’re on the team. Your leader manages the final entry.'}
              </p>
            </div>
            <div
              role="group"
              aria-label="Workspace views"
              className="flex rounded-full border border-ink/20 p-1"
            >
              <PortalButton
                variant={view === 'project' ? 'primary' : 'secondary'}
                aria-pressed={view === 'project'}
                aria-controls="workspace-project"
                onClick={() => setView('project')}
              >
                Project
              </PortalButton>
              <PortalButton
                variant={view === 'team' ? 'primary' : 'secondary'}
                aria-pressed={view === 'team'}
                aria-controls="workspace-team"
                onClick={() => setView('team')}
              >
                Team ({data.members.length})
              </PortalButton>
            </div>
          </div>
          <div id="workspace-team" hidden={view !== 'team'}>
            <TeamRoster
              key={`${data.team.id}-${retry}`}
              client={client}
              team={data.team}
              members={data.members}
              userId={user.id}
              locked={data.submission?.status === 'submitted'}
              onRefresh={refreshTeam}
            />
          </div>
          <div id="workspace-project" hidden={view !== 'project'}>
            {data.team.leader_id === user.id ? (
              <SubmissionForm
                client={client}
                userId={user.id}
                initialEntry={data.submission}
                teamName={data.team.name}
                settings={data.settings}
                onDirtyChange={onDirtyChange}
                onSubmitted={(entry) =>
                  setData((previous) =>
                    previous?.team
                      ? { ...previous, submission: entry }
                      : previous,
                  )
                }
              />
            ) : data.submission ? (
              <SubmissionReceipt client={client} entry={data.submission} />
            ) : (
              <Notice>
                You’ve joined successfully. Your leader hasn’t saved a project
                yet. You can view your teammates in the Team view, or check for
                an update below.
                <div className="mt-3">
                  <PortalButton variant="secondary" onClick={refreshTeam}>
                    Check for project updates
                  </PortalButton>
                </div>
              </Notice>
            )}
          </div>
        </>
      ) : (
        <TeamSetup
          client={client}
          defaultName={
            typeof user.user_metadata?.full_name === 'string'
              ? user.user_metadata.full_name
              : ''
          }
          onComplete={() => setRetry((value) => value + 1)}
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
      <div className="space-y-4">
        <Notice error={!!auth.error}>
          {auth.error ||
            'The submission portal is being prepared. Sign-in will be available here once the organisers open it.'}
        </Notice>
        <PortalButton
          variant="secondary"
          onClick={() => window.location.reload()}
        >
          Reload portal
        </PortalButton>
      </div>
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
      setDirty(false)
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
        <>
          {!review && <PortalProgress stage={0} />}
          <SignInForm
            client={client}
            returnPath={review ? '/portal/review/' : '/portal/'}
          />
        </>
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
            dirty={dirty}
          />
        </>
      )}
    </div>
  )
}
