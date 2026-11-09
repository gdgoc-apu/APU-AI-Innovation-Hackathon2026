import { useEffect, useState, type SubmitEvent } from 'react'
import { teamInstitutionRule } from '../../../../shared/portal/notice.ts'
import type { PortalClient } from '../client'
import { portalError } from '../api'
import {
  captureInvite,
  createTeam,
  differentInstitution,
  joinTeam,
  previewInvite,
  type InvitePreview,
} from '../teams'
import { trackOptions } from '../validation'
import { inputStyle, Notice, PortalButton } from './PortalUI'

const registrationClosedHint =
  'Team registrations are over. You can still join a team with your leader’s invite link.'

export function TeamSetup({
  client,
  institution,
  onComplete,
}: {
  client: PortalClient
  institution: string
  onComplete: () => void
}) {
  const [invite, setInvite] = useState(captureInvite)
  // Team registration is closed: always start on joining. Creating is disabled below.
  const [mode, setMode] = useState<'create' | 'join'>('join')
  const [track, setTrack] = useState('')
  const [teamName, setTeamName] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<InvitePreview | null>(null)
  const [previewError, setPreviewError] = useState('')
  const mismatch =
    preview !== null && differentInstitution(preview, institution)

  // Show what the link joins before anything is joined.
  useEffect(() => {
    if (mode !== 'join' || !invite.trim()) {
      setPreview(null)
      setPreviewError('')
      return
    }
    let active = true
    const timer = window.setTimeout(() => {
      void previewInvite(client, invite)
        .then((found) => {
          if (!active) return
          setPreview(found)
          setPreviewError(
            found
              ? ''
              : 'This invite is invalid, expired, or was replaced. Ask your leader for a new link.',
          )
        })
        .catch((problem: unknown) => {
          if (!active) return
          setPreview(null)
          setPreviewError(portalError(problem))
        })
    }, 300)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [client, invite, mode])

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      if (mode === 'create') await createTeam(client, teamName, track)
      else await joinTeam(client, invite)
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
        {/* Wrapper carries the tooltip: disabled buttons don't reliably show their own. */}
        <span className="flex" title={registrationClosedHint}>
          <PortalButton
            type="button"
            variant="secondary"
            aria-pressed={false}
            aria-description={registrationClosedHint}
            disabled
            className="flex-1"
          >
            Create a team
          </PortalButton>
        </span>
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
        Teams need 2–5 members, including the leader. {teamInstitutionRule} You
        can create the team first, then invite your teammates.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-5" aria-busy={pending}>
        {mode === 'create' ? (
          <>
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
                You will be the team leader. Only you can edit, upload, and
                submit the project. Check the name with your team before
                creating it.
              </span>
            </div>
            <div className="text-sm font-medium">
              <label htmlFor="problem-statement">Problem statement</label>
              <select
                id="problem-statement"
                aria-describedby="problem-statement-help"
                value={track}
                onChange={(event) => setTrack(event.target.value)}
                required
                disabled={pending}
                className={inputStyle}
              >
                <option value="">Choose one</option>
                {trackOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              <span
                id="problem-statement-help"
                className="mt-2 block font-normal text-ink/70"
              >
                You can change this until your team finalises its entry.
              </span>
            </div>
          </>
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
              Sign in, add your details, then confirm joining here. Your name
              comes from the details you added.
            </span>
            {preview && (
              <div className="mt-3 rounded-xl border border-brand/20 bg-panel-blue/70 p-4 font-normal">
                <p className="text-ink">
                  You are joining{' '}
                  <span className="font-semibold">{preview.team_name}</span>.
                </p>
                <p className="mt-1 text-ink/75">
                  Problem statement:{' '}
                  {trackOptions.find((option) => option.id === preview.track_id)
                    ?.label ?? 'not chosen yet'}
                </p>
                <p className="mt-1 text-ink/75">
                  Institution: {preview.institution}
                </p>
              </div>
            )}
            {mismatch && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-red-300 bg-red-50 p-4 font-normal text-red-900"
              >
                <p>
                  This team is for participants from{' '}
                  <span className="font-semibold">{preview.institution}</span>.
                  Your details are registered under{' '}
                  <span className="font-semibold">{institution}</span>.
                </p>
                <p className="mt-1">
                  Teams are made up of members from one institution. Ask your
                  leader for an invite only if you are on the same campus, or
                  create your own team.
                </p>
              </div>
            )}
            {previewError && (
              <span className="mt-2 block font-normal text-red-900">
                {previewError}
              </span>
            )}
          </div>
        )}
        {error && <Notice error>{error}</Notice>}
        <PortalButton
          type="submit"
          disabled={pending || (mode === 'join' && (!preview || mismatch))}
        >
          {pending
            ? 'Setting up your team…'
            : mode === 'create'
              ? 'Create team & continue'
              : preview && !mismatch
                ? `Join ${preview.team_name}`
                : 'Join team & continue'}
        </PortalButton>
      </form>
    </section>
  )
}
