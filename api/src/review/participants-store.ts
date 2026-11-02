import { Inject, Injectable } from '@nestjs/common'
import { API_CONFIG, type ApiConfig } from '../config'
import { organiserClient } from '../supabase/caller'
import { objectKey } from '../uploads/object-key'
import { STORAGE, type StoragePort } from '../uploads/s3-storage'
import {
  ParticipantsRefusal,
  type NewTeam,
  type ParticipantFields,
  type RosterPage,
  type RosterQuery,
  type TeamFields,
} from './participants'

export const PARTICIPANTS_STORE = Symbol('PARTICIPANTS_STORE')

export interface ParticipantsStore {
  roster(token: string, userId: string, query: RosterQuery): Promise<RosterPage>
  updateProfile(
    token: string,
    userId: string,
    participantId: string,
    fields: ParticipantFields,
  ): Promise<void>
  deleteProfile(
    token: string,
    userId: string,
    participantId: string,
  ): Promise<void>
  createTeam(token: string, userId: string, team: NewTeam): Promise<void>
  updateTeam(
    token: string,
    userId: string,
    teamId: string,
    fields: TeamFields,
  ): Promise<void>
  deleteTeam(token: string, userId: string, teamId: string): Promise<void>
  setMemberTeam(
    token: string,
    userId: string,
    teamId: string,
    participantId: string,
    teamMax: number,
  ): Promise<void>
  removeMember(
    token: string,
    userId: string,
    teamId: string,
    participantId: string,
  ): Promise<void>
  setTeamLeader(
    token: string,
    userId: string,
    teamId: string,
    participantId: string,
  ): Promise<void>
  discardEntry(token: string, userId: string, teamId: string): Promise<void>
}

type RpcError = { message: string; code?: string }

type RpcAnswer = { data: unknown; error: RpcError | null }

const REFUSAL_CODES = new Set([
  'submitted_entry',
  'leader_locked',
  'team_full',
  'already_on_team',
  'entry_exists',
  'not_a_member',
])

const NOT_FOUND_CODES = new Set(['participant_not_found', 'team_not_found'])

/** Reads the code a schema refusal carries before its message; anything else is read as an outage. */
export function refusalFrom(error: RpcError): ParticipantsRefusal {
  if (error.code === '23503')
    return new ParticipantsRefusal(
      'refused',
      'unknown_institution',
      'That institution is not on the list. Choose one from the catalogue.',
    )
  const message = error.message
  const match = /^([a-z_]+): ([\s\S]+)$/.exec(message.trim())
  const code = match?.[1]
  const text = match?.[2] ?? message
  if (code === 'not_organizer')
    return new ParticipantsRefusal('not_organizer', code, text)
  if (code !== undefined && NOT_FOUND_CODES.has(code))
    return new ParticipantsRefusal('not_found', code, text)
  if (code !== undefined && REFUSAL_CODES.has(code))
    return new ParticipantsRefusal('refused', code, text)
  return new ParticipantsRefusal('unavailable', 'unavailable', message)
}

@Injectable()
export class SupabaseParticipantsStore implements ParticipantsStore {
  constructor(
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(STORAGE) private readonly storage: StoragePort,
  ) {}

  async roster(
    token: string,
    userId: string,
    query: RosterQuery,
  ): Promise<RosterPage> {
    const client = await this.client(token, userId)
    const result: RpcAnswer = await client.rpc('portal_admin_roster', {
      p_query: query.query,
      p_group_limit: query.limit,
      p_group_offset: query.offset,
      p_member_limit: query.memberLimit,
      p_member_offset: query.memberOffset,
      p_on_team: query.filters.onTeam,
      p_min_size: query.filters.minSize,
      p_max_size: query.filters.maxSize,
      p_leaders_only: query.filters.leadersOnly,
      p_entry_status: query.filters.entryStatus,
      p_track_id: query.filters.trackId,
    })
    if (result.error !== null) throw refusalFrom(result.error)
    return result.data as RosterPage
  }

  async updateProfile(
    token: string,
    userId: string,
    participantId: string,
    fields: ParticipantFields,
  ): Promise<void> {
    await this.write(token, userId, 'portal_admin_update_profile', {
      p_user_id: participantId,
      p_ic_name: fields.icName,
      p_university: fields.university,
      p_course: fields.course,
      p_study_year: fields.studyYear,
      p_whatsapp: fields.whatsapp,
    })
  }

  async deleteProfile(
    token: string,
    userId: string,
    participantId: string,
  ): Promise<void> {
    await this.write(token, userId, 'portal_admin_delete_profile', {
      p_user_id: participantId,
    })
  }

  async createTeam(
    token: string,
    userId: string,
    team: NewTeam,
  ): Promise<void> {
    await this.write(token, userId, 'portal_admin_create_team', {
      p_name: team.name,
      p_track_id: team.trackId,
      p_leader_id: team.leaderId,
    })
  }

  async updateTeam(
    token: string,
    userId: string,
    teamId: string,
    fields: TeamFields,
  ): Promise<void> {
    await this.write(token, userId, 'portal_admin_update_team', {
      p_team_id: teamId,
      p_name: fields.name,
      p_track_id: fields.trackId,
    })
  }

  async deleteTeam(
    token: string,
    userId: string,
    teamId: string,
  ): Promise<void> {
    const deck = await this.write(token, userId, 'portal_admin_delete_team', {
      p_team_id: teamId,
    })
    await this.removeDeck(deck)
  }

  async setMemberTeam(
    token: string,
    userId: string,
    teamId: string,
    participantId: string,
    teamMax: number,
  ): Promise<void> {
    await this.write(token, userId, 'portal_admin_set_member_team', {
      p_team_id: teamId,
      p_user_id: participantId,
      p_team_max: teamMax,
    })
  }

  async removeMember(
    token: string,
    userId: string,
    teamId: string,
    participantId: string,
  ): Promise<void> {
    await this.write(token, userId, 'portal_admin_remove_member', {
      p_team_id: teamId,
      p_user_id: participantId,
    })
  }

  async setTeamLeader(
    token: string,
    userId: string,
    teamId: string,
    participantId: string,
  ): Promise<void> {
    await this.write(token, userId, 'portal_admin_set_team_leader', {
      p_team_id: teamId,
      p_user_id: participantId,
    })
  }

  async discardEntry(
    token: string,
    userId: string,
    teamId: string,
  ): Promise<void> {
    const deck = await this.write(token, userId, 'portal_admin_discard_entry', {
      p_team_id: teamId,
    })
    await this.removeDeck(deck)
  }

  /** Runs one elevated function, answering with the deck path it reports when it removed a row. */
  private async write(
    token: string,
    userId: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<string | null> {
    const client = await this.client(token, userId)
    const result: RpcAnswer = await client.rpc(name, args)
    if (result.error !== null) throw refusalFrom(result.error)
    return typeof result.data === 'string' && result.data !== ''
      ? result.data
      : null
  }

  /** Removes the stored file a discarded entry or deleted team leaves behind. */
  private async removeDeck(path: string | null): Promise<void> {
    if (path === null) return
    try {
      await this.storage.deleteObject(
        this.config.aws.bucket,
        objectKey('deck', path, this.config.aws.prefixes),
      )
    } catch {
      throw new ParticipantsRefusal(
        'unavailable',
        'unavailable',
        'The entry was removed, but its stored deck could not be deleted.',
      )
    }
  }

  private client(token: string, userId: string) {
    return organiserClient({
      config: this.config,
      token,
      userId,
      outage: (message) =>
        new ParticipantsRefusal('unavailable', 'unavailable', message),
      refusal: () =>
        new ParticipantsRefusal(
          'not_organizer',
          'not_organizer',
          'Only organisers can manage registrations.',
        ),
    })
  }
}
