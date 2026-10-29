import { Inject, Injectable } from '@nestjs/common'
import { API_CONFIG, type ApiConfig } from '../config'
import { callerClient } from '../supabase/caller'
import {
  toProfile,
  toProfileRow,
  type Profile,
  type ProfileInput,
  type ProfileRow,
} from './profile'

export const PROFILE_STORE = Symbol('PROFILE_STORE')

export interface ProfileStore {
  read(token: string, userId: string): Promise<Profile | null>
  save(token: string, userId: string, input: ProfileInput): Promise<Profile>
  /** Whether the caller belongs to a team, which is what pins their institution. */
  hasTeam(token: string, userId: string): Promise<boolean>
}

export class ProfileStoreError extends Error {}

@Injectable()
export class SupabaseProfileStore implements ProfileStore {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  async read(token: string, userId: string): Promise<Profile | null> {
    const { data, error } = await callerClient(this.config, token)
      .from('portal_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) throw new ProfileStoreError(error.message)
    return data ? toProfile(data as ProfileRow) : null
  }

  async save(
    token: string,
    userId: string,
    input: ProfileInput,
  ): Promise<Profile> {
    const { data, error } = await callerClient(this.config, token)
      .from('portal_profiles')
      .upsert(toProfileRow(userId, input), { onConflict: 'user_id' })
      .select('*')
      .single()
    if (error) throw new ProfileStoreError(error.message)
    return toProfile(data as ProfileRow)
  }

  async hasTeam(token: string, userId: string): Promise<boolean> {
    const { data, error } = await callerClient(this.config, token)
      .from('portal_team_members')
      .select('team_id')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) throw new ProfileStoreError(error.message)
    return data !== null
  }
}
