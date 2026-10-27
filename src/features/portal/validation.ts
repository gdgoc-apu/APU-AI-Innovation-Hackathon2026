import {
  PORTAL_PDF,
  emptySubmissionDraft,
  isHttpsUrl,
  pdfFileProblem,
  problemStatements,
  validateSubmissionDraft,
  videoLink,
} from '../../../shared/portal/field-rules.ts'

export { isHttpsUrl, videoLink }
export const emptyDraft = emptySubmissionDraft
export const validateDraft = validateSubmissionDraft

export const MAX_DECK_BYTES = PORTAL_PDF.maxBytes
export const trackOptions = problemStatements.map((statement) => ({
  id: statement.id,
  label: statement.title,
}))

export async function validateDeck(file: File): Promise<void> {
  const problem = pdfFileProblem(file)
  if (problem === 'not-pdf') throw new Error('Choose a PDF pitch deck.')
  if (problem === 'too-large')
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
