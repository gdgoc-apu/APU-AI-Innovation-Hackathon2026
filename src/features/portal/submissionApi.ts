import { portalRequest } from './http'
import type { Submission, SubmissionDraft } from './types'

/** The team entry the caller may see: the leader owns it, members read the same row. */
export function readEntry(
  token: string,
): Promise<{ submission: Submission | null }> {
  return portalRequest<{ submission: Submission | null }>(
    '/v1/submissions/current',
    token,
  )
}

/** A stale version makes the server refuse with 409 rather than overwrite a newer tab. */
export function saveEntry(
  token: string,
  draft: SubmissionDraft,
  version: number | null,
): Promise<{ submission: Submission }> {
  return portalRequest<{ submission: Submission }>('/v1/submissions', token, {
    method: 'PUT',
    body: JSON.stringify({ ...draft, version }),
  })
}

/** Records a key the API signed, so the uploaded bytes become the team's deck. */
export function attachDeck(
  token: string,
  key: string,
): Promise<{ submission: Submission }> {
  return portalRequest<{ submission: Submission }>(
    '/v1/submissions/deck',
    token,
    { method: 'POST', body: JSON.stringify({ key }) },
  )
}
