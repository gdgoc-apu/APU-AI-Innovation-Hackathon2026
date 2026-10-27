import { Inject, Injectable } from '@nestjs/common'
import { API_CONFIG, type ApiConfig } from '../config'
import { callerClient, isJudge, isOrganiser } from '../supabase/caller'

export const ROLES_STORE = Symbol('ROLES_STORE')

/** Thrown when a role lookup could not be answered, so an outage is never read as "no roles". */
export class RolesStoreError extends Error {}

/** Which of the two staff roles the caller holds. Organisers live in `portal_organizers`, judges in `portal_judges`. */
export interface AccountRoles {
  organizer: boolean
  judge: boolean
}

export interface RolesStore {
  read(token: string, userId: string): Promise<AccountRoles>
}

@Injectable()
export class SupabaseRolesStore implements RolesStore {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  async read(token: string, userId: string): Promise<AccountRoles> {
    const client = callerClient(this.config, token)
    const failure = (message: string) => new RolesStoreError(message)
    const [organizer, judge] = await Promise.all([
      isOrganiser(client, userId, failure),
      isJudge(client, userId, failure),
    ])
    return { organizer, judge }
  }
}
