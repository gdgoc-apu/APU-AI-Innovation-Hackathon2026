import type {
  FieldProblem,
  SubmissionStatus,
} from '../../../shared/portal/field-rules'
import type { RegistrationMember } from './review'

/** A registered person as the participants panel lists them, with the address they signed up with. */
export type RosterMember = RegistrationMember & {
  email: string | null
  isLeader: boolean
}

/** One team, or the trailing group of people on no team, with the entry it has started. */
export type RosterGroup = {
  teamId: string | null
  teamName: string
  trackId: string
  entryStatus: SubmissionStatus | null
  memberCount: number
  members: RosterMember[]
}

/** One page of groups. The page unit is a team, so a roster is never split across pages. */
export type RosterPage = {
  groups: RosterGroup[]
  totalGroups: number
  totalTeams: number
  totalMembers: number
  withoutTeamTotal: number
}

export type RosterQuery = {
  query: string
  limit: number
  offset: number
}

/** The profile fields an organiser may correct, which are exactly the ones a participant types. */
export type ParticipantFields = {
  icName: string
  university: string
  course: string
  studyYear: number
  whatsapp: string
}

export type TeamFields = {
  name: string
  trackId: string
}

export type NewTeam = TeamFields & { leaderId: string }

export type ParticipantsFailureKind =
  'not_organizer' | 'unavailable' | 'invalid' | 'refused' | 'not_found'

/**
 * Why an organiser action was turned away, in the vocabulary the API answers with: `code` names the
 * specific reason so a screen can point at the right row, and `problems` names fields for a form.
 */
export class ParticipantsRefusal extends Error {
  constructor(
    readonly kind: ParticipantsFailureKind,
    readonly code: string,
    message: string,
    readonly problems: readonly FieldProblem[] = [],
  ) {
    super(message)
  }
}
