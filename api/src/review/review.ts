import type {
  SubmissionFields,
  SubmissionStatus,
} from '../../../shared/portal/field-rules'

/** The bounds an auto-shortlist threshold is held to, mirrored by the staff app's contract copy. */
export const shortlistRules = {
  threshold: { min: 1, max: 10, decimals: 2 },
} as const

export type ShortlistSource = 'organiser' | 'auto'

/** How an entry came to be shortlisted, and when. An entry that is not shortlisted says null. */
export type ShortlistState = { source: ShortlistSource; at: string }

/** The scores the schema serves for an entry: staff, judge and organiser means with their counts. */
export type ServedScores = {
  staffScore: number | null
  staffCount: number
  judgeScore: number | null
  judgeCount: number
  organiserScore: number | null
  organiserCount: number
}

export type ReviewEntry = {
  submission: SubmissionFields
  teamName: string
  trackId: string
  memberCount: number
  shortlist: ShortlistState | null
  scores: ServedScores
}

export type RegistrationMember = {
  userId: string
  icName: string
  university: string
  course: string
  studyYear: number
  whatsapp: string
  resumePath: string | null
  consentedAt: string
}

export type RegistrationTeam = {
  teamId: string
  teamName: string
  trackId: string
  members: RegistrationMember[]
}

export type Registrations = {
  teams: RegistrationTeam[]
  withoutTeam: RegistrationMember[]
}

/** The auto-shortlist rule an organiser writes. */
export type AutoShortlistRule = {
  enabled: boolean
  threshold: number
}

/** The rule as it is served: the stored rule plus the score minimum the schema fixes. */
export type AutoShortlist = AutoShortlistRule & { minimumScores: number }

export type PortalSettings = {
  submissionsOpen: boolean
  deadline: string | null
  autoShortlist: AutoShortlist
}

export type PortalSettingsInput = {
  submissionsOpen: boolean
  deadline: string | null
  autoShortlist: AutoShortlistRule
}

export type EntryFilter = {
  status: SubmissionStatus | null
  limit: number
  offset: number
}
