import type { PortalClient } from './client'
import type { Submission, SubmissionComment, SubmissionDraft } from './types'
import { readEntry, saveEntry } from './submissionApi'
import { downloadUrl } from './uploadApi'
import { validateDraft } from './validation'

export function portalError(error: unknown): string {
  const code =
    typeof error === 'object' && error && 'code' in error
      ? error.code
      : undefined
  if (code === '23505')
    return 'You already have a team or entry. Refresh the portal to see your current team.'
  if (code === 'PGRST116')
    return 'This entry changed in another tab. Reload your saved draft before trying again.'
  if (code === '42501')
    return 'This change was not allowed. Check whether submissions are still open, then refresh.'
  if (error instanceof Error) return error.message
  return 'The request could not be completed. Please try again.'
}

function checkDraft(draft: SubmissionDraft, final = false) {
  const errors = validateDraft(draft, final)
  if (errors.length) throw new Error(errors.join(' '))
}

export async function loadWorkspace(
  client: PortalClient,
  userId: string,
  token: string,
) {
  const [settings, membership, organizer, judge, entry] = await Promise.all([
    client.from('portal_settings').select('*').eq('id', true).single(),
    client
      .from('portal_team_members')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle(),
    client
      .from('portal_organizers')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle(),
    client
      .from('portal_judges')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle(),
    readEntry(token),
  ])
  if (settings.error) throw settings.error
  if (membership.error) throw membership.error
  if (organizer.error) throw organizer.error
  if (judge.error) throw judge.error
  const teamId = membership.data?.team_id
  if (!teamId)
    return {
      settings: settings.data,
      submission: null,
      isOrganizer: !!organizer.data,
      isJudge: !!judge.data,
      team: null,
      members: [],
    }
  const [team, members] = await Promise.all([
    client.from('portal_teams').select('*').eq('id', teamId).single(),
    client
      .from('portal_team_members')
      .select('*')
      .eq('team_id', teamId)
      .order('joined_at'),
  ])
  if (team.error) throw team.error
  if (members.error) throw members.error
  // Names live on profiles; a missing name is cosmetic, so a failed lookup does not block the workspace.
  const names = await client
    .from('portal_profiles')
    .select('user_id, ic_name')
    .in(
      'user_id',
      members.data.map((member) => member.user_id),
    )
  return {
    settings: settings.data,
    submission: entry.submission,
    isOrganizer: !!organizer.data,
    isJudge: !!judge.data,
    team: team.data,
    members: members.data.map((member) => ({
      ...member,
      ic_name:
        names.data?.find((profile) => profile.user_id === member.user_id)
          ?.ic_name ?? null,
    })),
  }
}

export async function saveDraft(
  token: string,
  draft: SubmissionDraft,
  previous: Submission | null,
): Promise<Submission> {
  checkDraft(draft)
  return (await saveEntry(token, draft, previous?.version ?? null)).submission
}

export async function downloadDeck(
  token: string,
  fileKey: string,
): Promise<void> {
  const { url } = await downloadUrl(token, 'deck', fileKey)
  const link = document.createElement('a')
  link.href = url
  link.rel = 'noopener'
  link.download = 'pitch-deck.pdf'
  link.click()
}

export async function listComments(
  client: PortalClient,
  submissionId: string,
): Promise<SubmissionComment[]> {
  const result = await client
    .from('submission_comments')
    .select('*')
    .eq('submission_id', submissionId)
    .order('created_at', { ascending: true })
  if (result.error) throw result.error
  return result.data
}
