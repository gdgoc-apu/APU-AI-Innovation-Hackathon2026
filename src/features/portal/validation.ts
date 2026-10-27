import type { SubmissionDraft } from './types'
import { tracks } from '../hackathon/content.ts'

export const MAX_DECK_BYTES = 10 * 1024 * 1024
export const PORTAL_BUCKET = 'pitch-decks'
export const trackOptions = tracks.map((track) => ({
  id: track.id,
  label: track.title,
}))

export const emptyDraft: SubmissionDraft = {
  team_name: '',
  project_title: '',
  track_id: '',
  summary: '',
  repository_url: '',
  demo_url: '',
}

export function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      !!url.hostname &&
      !url.username &&
      !url.password
    )
  } catch {
    return false
  }
}

export function validateDraft(draft: SubmissionDraft, final = false): string[] {
  const errors: string[] = []
  if (draft.team_name.length > 80)
    errors.push('Team name must be 80 characters or fewer.')
  if (draft.project_title.length > 120)
    errors.push('Project title must be 120 characters or fewer.')
  if (draft.summary.length > 2000)
    errors.push('Summary must be 2,000 characters or fewer.')
  if (
    draft.track_id &&
    !trackOptions.some((track) => track.id === draft.track_id)
  )
    errors.push('Choose one of the listed challenges.')
  for (const field of ['repository_url', 'demo_url'] as const) {
    if (
      draft[field] &&
      (!isHttpsUrl(draft[field]) || draft[field].length > 500)
    )
      errors.push(
        `${field === 'repository_url' ? 'Repository' : 'Demo'} must be an HTTPS URL of at most 500 characters, without login credentials.`,
      )
  }
  if (final) {
    if (draft.team_name.trim().length < 2)
      errors.push('Enter a team name of at least 2 characters.')
    if (draft.project_title.trim().length < 3)
      errors.push('Enter a project title of at least 3 characters.')
    if (!draft.track_id) errors.push('Choose a challenge.')
    if (draft.summary.trim().length < 50)
      errors.push('Write a project summary of at least 50 characters.')
    if (!draft.repository_url) errors.push('Add your HTTPS repository link.')
  }
  return errors
}

export async function validateDeck(file: File): Promise<void> {
  if (
    !file.name.toLowerCase().endsWith('.pdf') ||
    file.type !== 'application/pdf'
  )
    throw new Error('Choose a PDF pitch deck.')
  if (file.size === 0 || file.size > MAX_DECK_BYTES)
    throw new Error('Your PDF must be between 1 byte and 10 MB.')
  const signature = new TextDecoder().decode(
    await file.slice(0, 5).arrayBuffer(),
  )
  if (signature !== '%PDF-')
    throw new Error(
      'This file does not appear to be a PDF. Export the deck as a PDF and try again.',
    )
}

export function isAccepting(
  settings: { submissions_open: boolean; deadline: string | null },
  now = Date.now(),
): boolean {
  return (
    settings.submissions_open &&
    settings.deadline !== null &&
    Date.parse(settings.deadline) > now
  )
}

export function formatDeadline(value: string | null): string {
  return value
    ? new Intl.DateTimeFormat('en-MY', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kuala_Lumpur',
      }).format(new Date(value)) + ' MYT'
    : 'Not announced'
}

export function malaysiaDateTimeInput(value: string | null): string {
  if (!value || !Number.isFinite(Date.parse(value))) return ''
  return new Date(Date.parse(value) + 8 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16)
}
