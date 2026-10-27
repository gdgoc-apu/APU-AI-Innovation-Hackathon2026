import type { PortalClient } from './client'
import type {
  PortalSettings,
  Submission,
  SubmissionComment,
  SubmissionDraft,
} from './types'
import { PORTAL_BUCKET, validateDeck, validateDraft } from './validation'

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

export async function loadWorkspace(client: PortalClient, userId: string) {
  const [settings, membership, organizer, judge] = await Promise.all([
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
  const submission = await client
    .from('submissions')
    .select('*')
    .eq('owner_id', team.data.leader_id)
    .maybeSingle()
  if (submission.error) throw submission.error
  return {
    settings: settings.data,
    submission: submission.data,
    isOrganizer: !!organizer.data,
    isJudge: !!judge.data,
    team: team.data,
    members: members.data,
  }
}

export async function saveDraft(
  client: PortalClient,
  userId: string,
  draft: SubmissionDraft,
  previous: Submission | null,
): Promise<Submission> {
  checkDraft(draft)
  const result = previous
    ? await client
        .from('submissions')
        .update(draft)
        .eq('id', previous.id)
        .eq('version', previous.version)
        .select()
        .single()
    : await client
        .from('submissions')
        .insert({ ...draft, owner_id: userId })
        .select()
        .single()
  if (result.error) throw result.error
  return result.data
}

export async function uploadDeck(
  client: PortalClient,
  entry: Submission,
  file: File,
): Promise<Submission> {
  await validateDeck(file)
  const path = `${entry.owner_id}/${crypto.randomUUID()}.pdf`
  const uploaded = await client.storage.from(PORTAL_BUCKET).upload(path, file, {
    upsert: false,
    contentType: 'application/pdf',
    cacheControl: '0',
  })
  if (uploaded.error) throw uploaded.error
  const result = await client
    .from('submissions')
    .update({ deck_path: path })
    .eq('id', entry.id)
    .eq('version', entry.version)
    .select()
    .single()
  if (result.error) {
    await client.storage.from(PORTAL_BUCKET).remove([path])
    throw result.error
  }
  if (entry.deck_path)
    await client.storage.from(PORTAL_BUCKET).remove([entry.deck_path])
  return result.data
}

export async function finalizeSubmission(
  client: PortalClient,
  entry: Submission,
): Promise<Submission> {
  checkDraft(entry, true)
  if (!entry.deck_path)
    throw new Error('Upload a PDF pitch deck before submitting.')
  const result = await client
    .from('submissions')
    .update({ status: 'submitted' })
    .eq('id', entry.id)
    .eq('version', entry.version)
    .select()
    .single()
  if (result.error) throw result.error
  return result.data
}

export async function downloadDeck(
  client: PortalClient,
  path: string,
): Promise<void> {
  const result = await client.storage.from(PORTAL_BUCKET).download(path)
  if (result.error) throw result.error
  const url = URL.createObjectURL(result.data)
  const link = document.createElement('a')
  link.href = url
  link.download = 'pitch-deck.pdf'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function listSubmissions(
  client: PortalClient,
  page: number,
  status: string,
) {
  let query = client
    .from('submissions')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(page * 25, page * 25 + 24)
  if (status === 'draft' || status === 'submitted')
    query = query.eq('status', status)
  const result = await query
  if (result.error) throw result.error
  return { entries: result.data, total: result.count ?? 0 }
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

export async function upsertComment(
  client: PortalClient,
  userId: string,
  submissionId: string,
  body: string,
  score: number | null,
  existingId?: string,
): Promise<SubmissionComment> {
  const trimmed = body.trim()
  if (trimmed.length < 1 || trimmed.length > 2000)
    throw new Error('Comments must be between 1 and 2,000 characters.')
  if (score !== null && (score < 1 || score > 10 || !Number.isInteger(score)))
    throw new Error('Score must be a whole number from 1 to 10.')
  const result = existingId
    ? await client
        .from('submission_comments')
        .update({ body: trimmed, score })
        .eq('id', existingId)
        .eq('author_id', userId)
        .select()
        .single()
    : await client
        .from('submission_comments')
        .insert({
          submission_id: submissionId,
          author_id: userId,
          body: trimmed,
          score,
        })
        .select()
        .single()
  if (result.error) throw result.error
  return result.data
}

export async function deleteComment(
  client: PortalClient,
  userId: string,
  commentId: string,
) {
  const result = await client
    .from('submission_comments')
    .delete()
    .eq('id', commentId)
    .eq('author_id', userId)
  if (result.error) throw result.error
}

export async function updateSettings(
  client: PortalClient,
  settings: PortalSettings,
) {
  if (
    settings.submissions_open &&
    (!settings.deadline || Date.parse(settings.deadline) <= Date.now())
  )
    throw new Error('Set a future deadline before opening submissions.')
  const result = await client
    .from('portal_settings')
    .update({
      submissions_open: settings.submissions_open,
      deadline: settings.deadline,
    })
    .eq('id', true)
    .select()
    .single()
  if (result.error) throw result.error
  return result.data
}
