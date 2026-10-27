import { useEffect, useState } from 'react'
import type { PortalClient } from '../client'
import type { PortalTeam, TeamMember } from '../types'
import { portalError } from '../api'
import { currentInvite, inviteLink } from '../teams'
import { inputStyle, Notice, PortalButton } from './PortalUI'
import { teamSize } from '../../hackathon/content'

export function TeamRoster({
  client,
  team,
  members,
  userId,
  locked,
  onRefresh,
}: {
  client: PortalClient
  team: PortalTeam
  members: TeamMember[]
  userId: string
  locked: boolean
  onRefresh: () => void
}) {
  const leader = team.leader_id === userId
  const [invite, setInvite] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Show a link the leader already has, so copying it never rotates it.
  useEffect(() => {
    if (!leader || locked) return
    let active = true
    void currentInvite(client)
      .then((token) => {
        if (active && token) setInvite(inviteLink(token))
      })
      .catch(() => {
        /* No invite yet, or not a leader: the create button covers this. */
      })
    return () => {
      active = false
    }
  }, [client, leader, locked])

  async function rotateInvite() {
    setPending(true)
    setError('')
    setNotice('')
    try {
      const { data, error } = await client.rpc('portal_rotate_invite')
      if (error) throw error
      setInvite(inviteLink(data as string))
      setNotice(
        'Invite ready. It expires in 7 days; older links no longer work. Share it only with your teammates.',
      )
    } catch (error) {
      setError(portalError(error))
    } finally {
      setPending(false)
    }
  }

  async function leave() {
    if (
      !window.confirm(
        'Leave this team? You will lose access to its project and pitch deck.',
      )
    )
      return
    setPending(true)
    setError('')
    try {
      const { error } = await client.rpc('portal_leave_team')
      if (error) throw error
      onRefresh()
    } catch (error) {
      setError(portalError(error))
    } finally {
      setPending(false)
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(invite)
      setNotice('Invite link copied.')
    } catch {
      setNotice('Select and copy the invite link below.')
    }
  }

  return (
    <section
      aria-labelledby="roster-title"
      className="rounded-2xl border border-ink/15 bg-white p-6 md:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="roster-title" className="break-words text-2xl font-semibold">
            {team.name}
          </h2>
          <p className="mt-2 text-sm text-ink/75">
            {leader
              ? 'You are the team leader. You manage the project and final submission.'
              : 'You are a team member. You can view the saved project; your leader manages the submission.'}
          </p>
        </div>
        <PortalButton
          type="button"
          variant="secondary"
          disabled={pending}
          onClick={onRefresh}
        >
          Refresh team
        </PortalButton>
      </div>
      <p className="mt-5 text-sm font-medium text-ink/75">
        {members.length} of {teamSize.max} members ·{' '}
        {members.length < teamSize.min
          ? 'Invite at least one teammate before final submission.'
          : members.length > teamSize.max
            ? 'Your roster exceeds the 5-member limit. Contact the organisers before submitting.'
            : 'Your team meets the 2–5 member requirement.'}
      </p>
      <ul className="mt-4 divide-y divide-ink/15 border-y border-ink/15">
        {members.map((member) => (
          <li
            key={member.user_id}
            className="flex items-center justify-between gap-4 py-4"
          >
            <span className="min-w-0 break-words font-medium">
              {member.ic_name ?? 'Team member'}
              {member.user_id === userId && (
                <span className="ml-2 text-sm font-normal text-ink/70">
                  (you)
                </span>
              )}
            </span>
            <span className="shrink-0 rounded-full bg-panel-blue/50 px-3 py-1 text-xs font-medium">
              {member.user_id === team.leader_id ? 'Team leader' : 'Member'}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-5 space-y-4">
        {locked ? (
          <p className="text-sm text-ink/75">
            The project has been submitted. Team membership is locked.
          </p>
        ) : leader ? (
          <>
            <PortalButton
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => void rotateInvite()}
            >
              {pending
                ? 'Creating invite…'
                : invite
                  ? 'Replace invite link'
                  : 'Create member invite link'}
            </PortalButton>
            <p className="text-sm text-ink/70">
              Share the link yourself. Each member signs in with their own
              account and confirms joining.
            </p>
          </>
        ) : (
          <PortalButton
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => void leave()}
          >
            {pending ? 'Leaving…' : 'Leave team'}
          </PortalButton>
        )}
        {invite && !locked && (
          <div>
            <label htmlFor="share-team-invite" className="text-sm font-medium">
              Private team invite link
            </label>
            <input
              id="share-team-invite"
              readOnly
              value={invite}
              className={inputStyle}
              onFocus={(event) => event.currentTarget.select()}
            />
            <PortalButton
              type="button"
              variant="secondary"
              className="mt-3"
              onClick={() => void copyInvite()}
            >
              Copy invite link
            </PortalButton>
          </div>
        )}
        {error && <Notice error>{error}</Notice>}
        {notice && <Notice>{notice}</Notice>}
      </div>
    </section>
  )
}
