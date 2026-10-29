import type {
  SubmissionDraftFields,
  SubmissionFields,
  SubmissionStatus as SharedSubmissionStatus,
} from '../../../shared/portal/field-rules.ts'

export type SubmissionStatus = SharedSubmissionStatus

export type PortalProfile = {
  userId: string
  icName: string
  university: string
  course: string
  studyYear: number
  whatsapp: string
  resumePath: string | null
  consentedAt: string
  updatedAt: string
}

/** The stored column shape, which differs from the API's camelCase response. */
type ProfileRow = {
  user_id: string
  ic_name: string
  university: string
  course: string
  study_year: number
  whatsapp: string
  resume_path: string | null
  consented_at: string
  updated_at: string
}

export type SubmissionDraft = SubmissionDraftFields

export type Submission = SubmissionFields

export type PortalSettings = {
  id: boolean
  submissions_open: boolean
  deadline: string | null
}

export type PortalTeam = {
  id: string
  leader_id: string
  name: string
  track_id: string
  created_at: string
}
export type TeamMember = {
  user_id: string
  team_id: string
  joined_at: string
  ic_name?: string | null
}

export type SubmissionComment = {
  id: string
  submission_id: string
  author_id: string
  body: string
  score: number | null
  created_at: string
  updated_at: string
}

type Table<Row, Insert, Update> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      submissions: Table<
        Submission,
        Partial<Submission> & Pick<Submission, 'owner_id'>,
        Partial<SubmissionDraft> & {
          deck_path?: string | null
          status?: SubmissionStatus
        }
      >
      portal_settings: Table<
        PortalSettings,
        PortalSettings,
        Partial<Omit<PortalSettings, 'id'>>
      >
      portal_organizers: Table<{ user_id: string }, { user_id: string }, never>
      portal_judges: Table<{ user_id: string }, { user_id: string }, never>
      portal_teams: Table<PortalTeam, never, never>
      portal_team_members: Table<TeamMember, never, never>
      portal_profiles: Table<
        ProfileRow,
        Partial<ProfileRow> & Pick<ProfileRow, 'user_id'>,
        never
      >
      submission_comments: Table<
        SubmissionComment,
        Pick<SubmissionComment, 'submission_id' | 'author_id' | 'body'> & {
          score?: number | null
        },
        Partial<Pick<SubmissionComment, 'body' | 'score'>>
      >
    }
    Views: Record<string, never>
    Functions: {
      portal_create_team: {
        Args: { team_name: string; track_id: string }
        Returns: string
      }
      portal_rotate_invite: { Args: Record<string, never>; Returns: string }
      portal_current_invite: { Args: Record<string, never>; Returns: string }
      portal_invite_preview: {
        Args: { invite_token: string }
        Returns: { team_name: string; track_id: string; institution: string }[]
      }
      portal_join_team: {
        Args: { invite_token: string }
        Returns: string
      }
      portal_leave_team: { Args: Record<string, never>; Returns: undefined }
      portal_accepting_submissions: {
        Args: Record<string, never>
        Returns: boolean
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
