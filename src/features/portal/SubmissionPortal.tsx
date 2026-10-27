import { useEffect, useRef, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { usePortalAuth } from './usePortalAuth'
import { loadWorkspace, portalError } from './api'
import { describeError } from './http'
import { readSession, readProfile } from './profileApi'
import type { PortalClient } from './client'
import type { PortalProfile } from './types'
import { OnboardingForm } from './components/OnboardingForm'
import { SignInForm } from './components/SignInForm'
import { SubmissionForm } from './components/SubmissionForm'
import { OrganizerDashboard } from './components/OrganizerDashboard'
import { Notice, PortalButton, StatusPill } from './components/PortalUI'
import { TeamSetup } from './components/TeamSetup'
import { TeamRoster } from './components/TeamRoster'
import { SubmissionReceipt } from './components/SubmissionReceipt'
import { PortalProgress } from './components/PortalProgress'

function Workspace({
  token,
  client,
  user,
  review,
  onDirtyChange,
  dirty,
}: {
  token: string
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
    void loadWorkspace(client, user.id, token)
      .then((data) => {
        if (active) setData(data)
      })
      .catch((error) => {
        if (active) setError(portalError(error))
      })
    return () => {
      active = false
    }
  }, [client, user.id, token, retry])

  if (error)
    return (
      <div className="space-y-4">
        <Notice error>We couldn’t load your entry. {error}</Notice>
        <PortalButton onClick={() => setRetry((value) => value + 1)}>
          Try again
        </PortalButton>
      </div>
    )
  if (!data)
    return (
      <div className="space-y-3" aria-busy="true">
        <Notice>Loading your workspace…</Notice>
        <div className="h-24 animate-pulse rounded-2xl bg-ink/5" />
      </div>
    )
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
      <div className="flex flex-wrap gap-4">
        {data.isOrganizer && (
          <a
            href={review ? '/portal/' : '/portal/review/'}
            className="inline-flex min-h-11 items-center text-sm text-brand underline"
          >
            {review ? 'Open my team entry' : 'Open organiser review'}
          </a>
        )}
      </div>
      {review ? (
        <OrganizerDashboard
          token={token}
          client={client}
          initialSettings={data.settings}
        />
      ) : data.team ? (
        <>
          <div className="sticky top-20 z-20 -mx-1 space-y-4 border-b border-ink/10 bg-canvas/95 px-1 py-4 backdrop-blur-sm md:static md:z-auto md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <StatusPill
                    tone={
                      data.submission?.status === 'submitted'
                        ? 'success'
                        : 'brand'
                    }
                  >
                    {data.submission?.status === 'submitted'
                      ? 'Submitted'
                      : 'In progress'}
                  </StatusPill>
                </div>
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
                      ? 'Prepare the entry and invite your teammates.'
                      : 'You’re on the team. Your leader manages the final entry.'}
                </p>
              </div>
              <div
                role="group"
                aria-label="Workspace views"
                className="flex w-full rounded-full border border-ink/15 bg-white p-1 sm:w-auto"
              >
                <PortalButton
                  variant={view === 'project' ? 'primary' : 'secondary'}
                  aria-pressed={view === 'project'}
                  aria-controls="workspace-project"
                  onClick={() => setView('project')}
                  className="min-h-11 flex-1 px-4 sm:flex-none"
                >
                  Project
                </PortalButton>
                <PortalButton
                  variant={view === 'team' ? 'primary' : 'secondary'}
                  aria-pressed={view === 'team'}
                  aria-controls="workspace-team"
                  onClick={() => setView('team')}
                  className="min-h-11 flex-1 px-4 sm:flex-none"
                >
                  Team ({data.members.length})
                </PortalButton>
              </div>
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
                token={token}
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
              <SubmissionReceipt token={token} entry={data.submission} />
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
          onComplete={() => setRetry((value) => value + 1)}
        />
      )}
    </div>
  )
}

function SignedIn({
  client,
  session,
  user,
  review,
  dirty,
  onDirtyChange,
}: {
  client: PortalClient
  session: Session
  user: User
  review: boolean
  dirty: boolean
  onDirtyChange: (dirty: boolean) => void
}) {
  const token = session.access_token
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<
    | { phase: 'checking' }
    | { phase: 'failed'; message: string }
    | {
        phase: 'ready'
        onboarded: boolean
        profile: PortalProfile | null
      }
  >({ phase: 'checking' })

  useEffect(() => {
    let active = true
    setState({ phase: 'checking' })
    void readSession(token)
      .then(async (info) => {
        const profile = info.onboarded
          ? (await readProfile(token)).profile
          : null
        if (active)
          setState({ phase: 'ready', onboarded: info.onboarded, profile })
      })
      .catch((error: unknown) => {
        if (active) setState({ phase: 'failed', message: describeError(error) })
      })
    return () => {
      active = false
    }
  }, [token, attempt])

  if (state.phase === 'checking')
    return <Notice>Checking your registration…</Notice>
  if (state.phase === 'failed')
    return (
      <div className="space-y-4">
        <Notice error>{state.message}</Notice>
        <PortalButton onClick={() => setAttempt((value) => value + 1)}>
          Try again
        </PortalButton>
      </div>
    )
  if (!state.onboarded)
    return (
      <OnboardingForm
        token={token}
        email={session.user.email ?? null}
        onSaved={() => setAttempt((value) => value + 1)}
      />
    )
  return (
    <div className="space-y-6">
      {!review && (
        <details className="rounded-2xl border border-ink/10 bg-canvas p-4">
          <summary className="cursor-pointer text-sm font-semibold">
            Your details
          </summary>
          <div className="mt-4">
            <OnboardingForm
              token={token}
              email={session.user.email ?? null}
              initial={state.profile}
              mode="edit"
              onSaved={() => setAttempt((value) => value + 1)}
            />
          </div>
        </details>
      )}
      <Workspace
        token={session.access_token}
        client={client}
        user={user}
        review={review}
        dirty={dirty}
        onDirtyChange={onDirtyChange}
      />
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
  const returnPath = review ? '/portal/review/' : '/portal/'
  return (
    <div className="portal-surface space-y-6">
      {auth.error && <Notice error>{auth.error}</Notice>}
      {!session ? (
        <SignInForm client={client} returnPath={returnPath} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-canvas px-4 py-3 sm:px-5">
            <p className="min-w-0 break-all text-sm text-ink/70">
              Signed in as{' '}
              <span className="font-medium text-ink">{session.user.email}</span>
            </p>
            <PortalButton
              variant="secondary"
              onClick={() => void signOut()}
              disabled={signingOut}
              className="min-h-11"
            >
              {signingOut ? 'Signing out…' : 'Sign out'}
            </PortalButton>
          </div>
          {signOutError && <Notice error>{signOutError}</Notice>}
          <SignedIn
            key={session.user.id}
            client={client}
            session={session}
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
