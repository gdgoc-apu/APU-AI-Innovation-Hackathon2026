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
    }
    Views: Record<string, never>
    Functions: {
      portal_accepting_submissions: {
        Args: Record<string, never>
        Returns: boolean
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
