import { Inject, Injectable } from '@nestjs/common'
import { API_CONFIG, type ApiConfig } from '../config'
import { callerClient, isOrganiser } from '../supabase/caller'
import {
  type EntryFilter,
  type PortalWindow,
  type RegistrationMember,
  type Registrations,
  type RegistrationTeam,
  type ReviewEntry,
} from './review'

export const REVIEW_STORE = Symbol('REVIEW_STORE')

export type ReviewStoreFailure = 'not_organizer' | 'unavailable'

export class ReviewStoreError extends Error {
  constructor(
    readonly kind: ReviewStoreFailure,
    message: string,
  ) {
    super(message)
  }
}

export interface ReviewStore {
  entries(
    token: string,
    userId: string,
    filter: EntryFilter,
  ): Promise<{ entries: ReviewEntry[]; total: number }>
  registrations(token: string, userId: string): Promise<Registrations>
  window(token: string, userId: string): Promise<PortalWindow>
  setWindow(
    token: string,
    userId: string,
    window: PortalWindow,
  ): Promise<PortalWindow>
}

type ProfileRow = {
  user_id: string
  ic_name: string
  university: string
  course: string
  study_year: number
  whatsapp: string
  resume_path: string | null
  consented_at: string
}

@Injectable()
export class SupabaseReviewStore implements ReviewStore {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  async entries(
    token: string,
    userId: string,
    filter: EntryFilter,
  ): Promise<{ entries: ReviewEntry[]; total: number }> {
    const client = await this.organiserClient(token, userId)
    let query = client
      .from('submissions')
      .select('*', { count: 'exact' })
      .order('updated_at', { ascending: false })
      .range(filter.offset, filter.offset + filter.limit - 1)
    if (filter.status !== null) query = query.eq('status', filter.status)
    const rows = await query
    if (rows.error !== null)
      throw new ReviewStoreError('unavailable', rows.error.message)
    const submissions = (rows.data ?? []) as ReviewEntry['submission'][]

    const leaderIds = [...new Set(submissions.map((row) => row.owner_id))]
    const teams = leaderIds.length
      ? await client
          .from('portal_teams')
          .select('id, leader_id, name, track_id')
          .in('leader_id', leaderIds)
      : { data: [], error: null }
    if ('error' in teams && teams.error !== null)
      throw new ReviewStoreError('unavailable', teams.error.message)
    const teamRows = (teams.data ?? []) as {
      id: string
      leader_id: string
      name: string
      track_id: string
    }[]

    const teamIds = teamRows.map((team) => team.id)
    const roster = teamIds.length
      ? await client
          .from('portal_team_members')
          .select('team_id')
          .in('team_id', teamIds)
      : { data: [], error: null }
    if ('error' in roster && roster.error !== null)
      throw new ReviewStoreError('unavailable', roster.error.message)
    const memberRows = (roster.data ?? []) as { team_id: string }[]

    return {
      entries: submissions.map((submission) => {
        const team = teamRows.find(
          (row) => row.leader_id === submission.owner_id,
        )
        return {
          submission,
          teamName: team?.name ?? '',
          trackId: team?.track_id ?? '',
          memberCount: memberRows.filter((row) => row.team_id === team?.id)
            .length,
        }
      }),
      total: rows.count ?? submissions.length,
    }
  }

  async registrations(token: string, userId: string): Promise<Registrations> {
    const client = await this.organiserClient(token, userId)
    const [profiles, teams, members] = await Promise.all([
      client.from('portal_profiles').select('*'),
      client.from('portal_teams').select('id, name, track_id'),
      client.from('portal_team_members').select('team_id, user_id'),
    ])
    for (const result of [profiles, teams, members])
      if (result.error !== null)
        throw new ReviewStoreError('unavailable', result.error.message)

    const people = new Map(
      ((profiles.data ?? []) as ProfileRow[]).map((row) => [
        row.user_id,
        toMember(row),
      ]),
    )
    const roster = (members.data ?? []) as {
      team_id: string
      user_id: string
    }[]
    const teamRows = (teams.data ?? []) as {
      id: string
      name: string
      track_id: string
    }[]

    const grouped: RegistrationTeam[] = teamRows.map((team) => ({
      teamId: team.id,
      teamName: team.name,
      trackId: team.track_id,
      members: roster
        .filter((row) => row.team_id === team.id)
        .map((row) => people.get(row.user_id))
        .filter((member): member is RegistrationMember => !!member),
    }))

    const onATeam = new Set(roster.map((row) => row.user_id))
    return {
      teams: grouped,
      withoutTeam: [...people.entries()]
        .filter(([id]) => !onATeam.has(id))
        .map(([, member]) => member),
    }
  }

  async window(token: string, userId: string): Promise<PortalWindow> {
    const client = await this.organiserClient(token, userId)
    const result = await client
      .from('portal_settings')
      .select('submissions_open, deadline')
      .single()
    if (result.error !== null)
      throw new ReviewStoreError('unavailable', result.error.message)
    return {
      submissionsOpen: result.data.submissions_open,
      deadline: result.data.deadline,
    }
  }

  async setWindow(
    token: string,
    userId: string,
    window: PortalWindow,
  ): Promise<PortalWindow> {
    const client = await this.organiserClient(token, userId)
    const result = await client
      .from('portal_settings')
      .update({
        submissions_open: window.submissionsOpen,
        deadline: window.deadline,
      })
      .eq('id', true)
      .select('submissions_open, deadline')
      .single()
    if (result.error !== null)
      throw new ReviewStoreError('unavailable', result.error.message)
    return {
      submissionsOpen: result.data.submissions_open,
      deadline: result.data.deadline,
    }
  }

  /** The caller's client, once their own rows confirm they organise. */
  private async organiserClient(token: string, userId: string) {
    const client = this.client(token)
    const organises = await isOrganiser(
      client,
      userId,
      (message) => new ReviewStoreError('unavailable', message),
    )
    if (!organises)
      throw new ReviewStoreError(
        'not_organizer',
        'Only organisers can review registrations.',
      )
    return client
  }

  private client(token: string) {
    return callerClient(this.config, token)
  }
}

function toMember(row: ProfileRow): RegistrationMember {
  return {
    userId: row.user_id,
    icName: row.ic_name,
    university: row.university,
    course: row.course,
    studyYear: row.study_year,
    whatsapp: row.whatsapp,
    resumePath: row.resume_path,
    consentedAt: row.consented_at,
  }
}
