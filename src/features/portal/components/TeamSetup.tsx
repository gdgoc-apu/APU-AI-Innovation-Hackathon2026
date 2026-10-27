import { useState, type SubmitEvent } from 'react'
import type { PortalClient } from '../client'
import { portalError } from '../api'
import { captureInvite, createTeam, joinTeam } from '../teams'
import { inputStyle, Notice, PortalButton } from './PortalUI'

export function TeamSetup({
  client,
  onComplete,
  defaultName = '',
}: {
  client: PortalClient
  onComplete: () => void
  defaultName?: string
}) {
  const [invite, setInvite] = useState(captureInvite)
  const [mode, setMode] = useState<'create' | 'join'>(() =>
    invite ? 'join' : 'create',
  )
  const [name, setName] = useState(defaultName)
  const [teamName, setTeamName] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      if (mode === 'create') await createTeam(client, teamName, name)
      else await joinTeam(client, invite, name)
      onComplete()
    } catch (error) {
      setError(portalError(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <section
      aria-labelledby="team-setup-title"
      className="max-w-2xl rounded-2xl border border-ink/10 bg-white p-6 md:p-8"
    >
      <h2
        id="team-setup-title"
        className="text-2xl font-semibold tracking-tight"
      >
        {invite ? 'Your team invite is ready' : 'Let’s get your team ready'}
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-ink/75">
        {mode === 'create'
          ? 'Creating a team makes you its leader. You’ll invite members and manage the project submission.'
          : 'Use the invite from your leader to join their team. You’ll be able to view the roster and saved project.'}{' '}
        You can belong to one team.
      </p>
      <div
        className="mt-6 flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-3"
        role="group"
        aria-label="Team setup options"
      >
        <PortalButton
          type="button"
          variant={mode === 'create' ? 'primary' : 'secondary'}
          aria-pressed={mode === 'create'}
          disabled={pending}
          onClick={() => {
            setMode('create')
            setError('')
          }}
        >
          Create a team
        </PortalButton>
        <PortalButton
          type="button"
          variant={mode === 'join' ? 'primary' : 'secondary'}
          aria-pressed={mode === 'join'}
          disabled={pending}
          onClick={() => {
            setMode('join')
            setError('')
          }}
        >
          Join a team
        </PortalButton>
      </div>
      <p className="mt-4 text-sm text-ink/70">
        Teams need 2–5 members, including the leader. You can create the team
        first, then invite your teammates.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-5" aria-busy={pending}>
        <label htmlFor="member-name" className="block text-sm font-medium">
          Your name
          <input
            id="member-name"
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            minLength={2}
            maxLength={80}
            disabled={pending}
            className={inputStyle}
          />
        </label>
        {mode === 'create' ? (
          <div className="text-sm font-medium">
            <label htmlFor="new-team-name">Team name</label>
            <input
              id="new-team-name"
              aria-describedby="new-team-help"
              value={teamName}
              onChange={(event) => setTeamName(event.target.value)}
              required
              minLength={2}
              maxLength={80}
              disabled={pending}
              className={inputStyle}
            />
            <span
              id="new-team-help"
              className="mt-2 block font-normal text-ink/70"
            >
              You will be the team leader. Only you can edit, upload, and submit
              the project. Check the name with your team before creating it.
            </span>
          </div>
        ) : (
          <div className="text-sm font-medium">
            <label htmlFor="team-invite">Team invite link</label>
            <input
              id="team-invite"
              placeholder="Paste your leader’s invite link"
              aria-describedby="team-invite-help"
              value={invite}
              onChange={(event) => setInvite(event.target.value)}
              required
              disabled={pending}
              className={inputStyle}
            />
            <span
              id="team-invite-help"
              className="mt-2 block font-normal text-ink/70"
            >
              Joining shares your name with your teammates and gives you read
              access to the saved project.
            </span>
          </div>
        )}
        {error && <Notice error>{error}</Notice>}
        <PortalButton type="submit" disabled={pending}>
          {pending
            ? 'Setting up your team…'
            : mode === 'create'
              ? 'Create team & continue'
              : 'Join team & continue'}
        </PortalButton>
      </form>
    </section>
  )
}
