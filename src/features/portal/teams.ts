import type { PortalClient } from './client'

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

export function participantName(value: string): string {
  const name = value.trim()
  if (name.length < 2 || name.length > 80)
    throw new Error('Use a name between 2 and 80 characters.')
  return name
}

export async function createTeam(
  client: PortalClient,
  name: string,
  displayName: string,
) {
  const { error } = await client.rpc('portal_create_team', {
    team_name: participantName(name),
    member_name: participantName(displayName),
  })
  if (error) throw error
  clearInvite()
}

export async function joinTeam(
  client: PortalClient,
  invite: string,
  displayName: string,
) {
  const { error } = await client.rpc('portal_join_team', {
    invite_token: parseInvite(invite),
    member_name: participantName(displayName),
  })
  if (error) {
    if (error.code === '22023')
      throw new Error(
        'This invite is invalid or expired. Ask your leader for a new link.',
      )
    throw error
  }
  clearInvite()
}
