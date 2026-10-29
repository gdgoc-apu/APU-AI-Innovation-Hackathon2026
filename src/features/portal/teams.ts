import type { PortalClient } from './client'
import { isProblemStatementId } from '../../../shared/portal/field-rules.ts'

const inviteKey = 'apu-team-invite'
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Keep invite out of OAuth redirect URLs and referrer headers. Never auto-join. */
export function captureInvite(): string {
  const params = new URLSearchParams(window.location.hash.slice(1))
  const token = params.get('invite')
  if (token && uuidPattern.test(token)) {
    try {
      sessionStorage.setItem(inviteKey, token)
    } catch {
      /* User can paste their link after sign-in. */
    }
    window.history.replaceState(
      {},
      '',
      window.location.pathname + window.location.search,
    )
    return token
  }
  try {
    return sessionStorage.getItem(inviteKey) ?? ''
  } catch {
    return ''
  }
}

export function parseInvite(value: string): string {
  const text = value.trim()
  if (uuidPattern.test(text)) return text
  try {
    const token =
      new URLSearchParams(new URL(text).hash.slice(1)).get('invite') ?? ''
    if (uuidPattern.test(token)) return token
  } catch {
    /* Report a useful error below. */
  }
  throw new Error('Paste the full invite link shared by your team leader.')
}

export function clearInvite() {
  try {
    sessionStorage.removeItem(inviteKey)
  } catch {
    /* Optional local state. */
  }
}

/** Team names are the only free text left here; people's names live on their profile. */
export function teamName(value: string): string {
  const name = value.trim()
  if (name.length < 2 || name.length > 80)
    throw new Error('Use a team name between 2 and 80 characters.')
  return name
}

export async function createTeam(
  client: PortalClient,
  name: string,
  trackId: string,
) {
  if (!isProblemStatementId(trackId))
    throw new Error('Choose one of the published problem statements.')
  const { error } = await client.rpc('portal_create_team', {
    team_name: teamName(name),
    track_id: trackId,
  })
  if (error) throw error
  clearInvite()
}

export async function joinTeam(client: PortalClient, invite: string) {
  const { error } = await client.rpc('portal_join_team', {
    invite_token: parseInvite(invite),
  })
  if (error) {
    if (error.code === '22023')
      throw new Error(
        'This invite is invalid or expired. Ask your leader for a new link.',
      )
    if (error.code === '23514')
      throw new Error(
        'This team is for participants from one institution only. Your details are registered under a different one.',
      )
    throw error
  }
  clearInvite()
}

export type InvitePreview = {
  team_name: string
  track_id: string
  institution: string
}

/** Whether the link joins a team from a different institution than the participant's own. */
export function differentInstitution(
  preview: InvitePreview,
  institution: string,
): boolean {
  return (
    institution !== '' &&
    preview.institution !== '' &&
    preview.institution !== institution
  )
}

/** The leader's live invite, or null when none has been generated. Never rotates. */
export async function currentInvite(
  client: PortalClient,
): Promise<string | null> {
  const { data, error } = await client.rpc('portal_current_invite')
  if (error) throw error
  return typeof data === 'string' && data.length > 0 ? data : null
}

/** What a link joins, without joining. Null means invalid, expired, or replaced. */
export async function previewInvite(
  client: PortalClient,
  invite: string,
): Promise<InvitePreview | null> {
  const { data, error } = await client.rpc('portal_invite_preview', {
    invite_token: parseInvite(invite),
  })
  if (error) throw error
  const rows = (data ?? []) as InvitePreview[]
  return rows[0] ?? null
}

export function inviteLink(token: string): string {
  return `${window.location.origin}/portal/#invite=${token}`
}
