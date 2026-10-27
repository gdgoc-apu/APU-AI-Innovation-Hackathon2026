import type {
  SubmissionFields,
  SubmissionStatus,
} from '../../../shared/portal/field-rules'

export type ReviewEntry = {
  submission: SubmissionFields
  teamName: string
  trackId: string
  memberCount: number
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

export type PortalWindow = {
  submissionsOpen: boolean
  deadline: string | null
}

export type EntryFilter = {
  status: SubmissionStatus | null
  limit: number
  offset: number
}
