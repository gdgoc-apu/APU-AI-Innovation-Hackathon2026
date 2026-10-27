import { Inject, Injectable } from '@nestjs/common'
import { guardStore, unavailable } from '../http/store-guard'
import {
  ROLES_STORE,
  RolesStoreError,
  type AccountRoles,
  type RolesStore,
} from './roles-store'

@Injectable()
export class AccountService {
  constructor(@Inject(ROLES_STORE) private readonly store: RolesStore) {}

  roles(token: string, userId: string): Promise<AccountRoles> {
    return this.guard(() => this.store.read(token, userId))
  }

  private readonly guard = guardStore(
    (error): error is RolesStoreError => error instanceof RolesStoreError,
    (error) => unavailable(error.message),
  )
}
