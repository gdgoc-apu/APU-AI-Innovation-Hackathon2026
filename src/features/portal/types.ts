export type SubmissionStatus = 'draft' | 'submitted'

export type SubmissionDraft = {
  team_name: string
  project_title: string
  track_id: string
  summary: string
  repository_url: string
  demo_url: string
}

export type Submission = SubmissionDraft & {
  id: string
  owner_id: string
  deck_path: string | null
  status: SubmissionStatus
  version: number
  created_at: string
  updated_at: string
  submitted_at: string | null
}

export type PortalSettings = {
  id: boolean
  submissions_open: boolean
  deadline: string | null
}

export type PortalTeam = {
  id: string
  leader_id: string
  name: string
  created_at: string
}
export type TeamMember = {
  user_id: string
  team_id: string
  display_name: string
  joined_at: string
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
        Args: { team_name: string; member_name: string }
        Returns: string
      }
      portal_rotate_invite: { Args: Record<string, never>; Returns: string }
      portal_join_team: {
        Args: { invite_token: string; member_name: string }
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
