import { Inject, Injectable } from '@nestjs/common'
import type { SupabaseClient } from '@supabase/supabase-js'
import { API_CONFIG, type ApiConfig } from '../config'
import { organiserClient } from '../supabase/caller'
import {
  type EntryFilter,
  type PortalSettings,
  type PortalSettingsInput,
  type RegistrationMember,
  type Registrations,
  type RegistrationTeam,
  type ReviewEntry,
  type ShortlistState,
} from './review'
import {
  bySubmission,
  entryScores,
  shortlistRows,
  toScores,
  toShortlist,
  type ShortlistRow,
} from './served-scores'

/** The settings columns the resource reads and writes; one list so a read and a write cannot diverge. */
const SETTINGS_COLUMNS =
  'submissions_open, deadline, auto_shortlist, auto_shortlist_threshold'

type SettingsRow = {
  submissions_open: boolean
  deadline: string | null
  auto_shortlist: boolean
  /** PostgREST hands a numeric column back as a string. */
  auto_shortlist_threshold: string | number
}

/** The stored row, plus the score minimum the schema owns rather than any caller writing it down. */
function toSettings(row: SettingsRow, minimumScores: number): PortalSettings {
  return {
    submissionsOpen: row.submissions_open,
    deadline: row.deadline,
    autoShortlist: {
      enabled: row.auto_shortlist,
      threshold: Number(row.auto_shortlist_threshold),
      minimumScores,
    },
  }
}

/** Whether the entry exists in the submitted state, the only state a shortlist row may describe. */
async function isSubmittedEntry(
  client: SupabaseClient,
  submissionId: string,
): Promise<boolean> {
  const row = await client
    .from('submissions')
    .select('id')
    .eq('id', submissionId)
    .eq('status', 'submitted')
    .maybeSingle()
  if (row.error !== null)
    throw new ReviewStoreError('unavailable', row.error.message)
  return row.data !== null
}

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
  settings(token: string, userId: string): Promise<PortalSettings>
  setSettings(
    token: string,
    userId: string,
    settings: PortalSettingsInput,
  ): Promise<PortalSettings>
  /** Adds an organiser shortlist row; null when the entry is not a submitted entry. */
  shortlist(
    token: string,
    userId: string,
    submissionId: string,
  ): Promise<ShortlistState | null>
  /** Removes whatever shortlist row the entry has; false when it is not a submitted entry. */
  removeShortlist(
    token: string,
    userId: string,
    submissionId: string,
  ): Promise<boolean>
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

    const submissionIds = submissions.map((row) => row.id)
    const outage = (message: string) =>
      new ReviewStoreError('unavailable', message)
    const served = bySubmission(
      await entryScores(client, submissionIds, outage),
    )
    const listed = bySubmission(
      await shortlistRows(client, outage, submissionIds),
    )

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
          shortlist: toShortlist(listed.get(submission.id) ?? null),
          scores: toScores(served.get(submission.id)),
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

  async settings(token: string, userId: string): Promise<PortalSettings> {
    const client = await this.organiserClient(token, userId)
    const result = await client
      .from('portal_settings')
      .select(SETTINGS_COLUMNS)
      .single()
    if (result.error !== null)
      throw new ReviewStoreError('unavailable', result.error.message)
    return toSettings(result.data, await this.minimumScores(client))
  }

  async setSettings(
    token: string,
    userId: string,
    settings: PortalSettingsInput,
  ): Promise<PortalSettings> {
    const client = await this.organiserClient(token, userId)
    const result = await client
      .from('portal_settings')
      .update({
        submissions_open: settings.submissionsOpen,
        deadline: settings.deadline,
        auto_shortlist: settings.autoShortlist.enabled,
        auto_shortlist_threshold: settings.autoShortlist.threshold,
      })
      .eq('id', true)
      .select(SETTINGS_COLUMNS)
      .single()
    if (result.error !== null)
      throw new ReviewStoreError('unavailable', result.error.message)
    return toSettings(result.data, await this.minimumScores(client))
  }

  /** The number of scores the schema requires before the rule may act. */
  private async minimumScores(client: SupabaseClient): Promise<number> {
    const result = await client.rpc('portal_shortlist_min_scores')
    if (result.error !== null)
      throw new ReviewStoreError('unavailable', result.error.message)
    return Number(result.data)
  }

  async shortlist(
    token: string,
    userId: string,
    submissionId: string,
  ): Promise<ShortlistState | null> {
    const client = await this.organiserClient(token, userId)
    if (!(await isSubmittedEntry(client, submissionId))) return null
    const added = await client.from('submission_shortlist').upsert(
      {
        submission_id: submissionId,
        source: 'organiser',
        shortlisted_by: userId,
      },
      { onConflict: 'submission_id', ignoreDuplicates: true },
    )
    if (added.error !== null)
      throw new ReviewStoreError('unavailable', added.error.message)
    return this.shortlistState(client, submissionId)
  }

  async removeShortlist(
    token: string,
    userId: string,
    submissionId: string,
  ): Promise<boolean> {
    const client = await this.organiserClient(token, userId)
    if (!(await isSubmittedEntry(client, submissionId))) return false
    const removed = await client
      .from('submission_shortlist')
      .delete()
      .eq('submission_id', submissionId)
    if (removed.error !== null)
      throw new ReviewStoreError('unavailable', removed.error.message)
    return true
  }

  /** What the caller sees as the entry's shortlist state, whatever source put the row there. */
  private async shortlistState(
    client: SupabaseClient,
    submissionId: string,
  ): Promise<ShortlistState | null> {
    const row = await client
      .from('submission_shortlist')
      .select('source, shortlisted_at')
      .eq('submission_id', submissionId)
      .maybeSingle()
    if (row.error !== null)
      throw new ReviewStoreError('unavailable', row.error.message)
    return toShortlist(
      row.data as Pick<ShortlistRow, 'source' | 'shortlisted_at'> | null,
    )
  }

  /** The caller's client, once their own rows confirm they organise. */
  private async organiserClient(token: string, userId: string) {
    return organiserClient({
      config: this.config,
      token,
      userId,
      outage: (message) => new ReviewStoreError('unavailable', message),
      refusal: () =>
        new ReviewStoreError(
          'not_organizer',
          'Only organisers can review registrations.',
        ),
    })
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
