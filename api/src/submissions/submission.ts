import type {
  SubmissionDraftFields,
  SubmissionFields,
} from '../../../shared/portal/field-rules'

export type Submission = SubmissionFields

/** One wording for the deck refusal, shared by the sign and record steps. */
export const DECK_LEADER_REFUSAL =
  'Only the team leader can attach the pitch deck.'

/** The draft fields already use the column names, so one shape is the wire contract and the row. */
export function toDraftFields(
  value: Record<string, unknown>,
): SubmissionDraftFields {
  return {
    team_name: text(value.team_name),
    project_title: text(value.project_title),
    track_id: text(value.track_id),
    summary: text(value.summary),
    repository_url: text(value.repository_url),
    demo_url: text(value.demo_url),
    website_url: text(value.website_url),
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}
