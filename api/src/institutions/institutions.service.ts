import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common'
import { institutionNameProblems } from '../../../shared/portal/field-rules'
import { API_CONFIG, type ApiConfig } from '../config'
import { unavailable, guardStore } from '../http/store-guard'
import { callerClient } from '../supabase/caller'
import {
  ADDS_PER_MINUTE,
  INSTITUTION_ADD_LIMIT,
  type InstitutionAddLimit,
} from './add-limit'
import { INSTITUTION_CACHE, type InstitutionCache } from './institution-cache'

export const INSTITUTION_STORE = Symbol('INSTITUTION_STORE')

export interface InstitutionStore {
  /** Every institution name, alphabetically. */
  list(token: string): Promise<string[]>
  /** Whether the catalogue holds this exact name. */
  has(token: string, name: string): Promise<boolean>
  /** The stored name: the new row, or the existing one when the spelling already folded to it. */
  add(token: string, name: string): Promise<string>
}

export class InstitutionStoreError extends Error {}

@Injectable()
export class SupabaseInstitutionStore implements InstitutionStore {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  async list(token: string): Promise<string[]> {
    const { data, error } = await callerClient(this.config, token)
      .from('portal_institutions')
      .select('name')
      .order('name')
    if (error) throw new InstitutionStoreError(error.message)
    return (data as { name: string }[]).map((row) => row.name)
  }

  async has(token: string, name: string): Promise<boolean> {
    const { data, error } = await callerClient(this.config, token)
      .from('portal_institutions')
      .select('name')
      .eq('name', name)
      .maybeSingle()
    if (error) throw new InstitutionStoreError(error.message)
    return data !== null
  }

  async add(token: string, name: string): Promise<string> {
    const { data, error } = await callerClient(this.config, token).rpc(
      'portal_add_institution',
      { p_name: name },
    )
    if (error) throw new InstitutionStoreError(error.message)
    return data as string
  }
}

@Injectable()
export class InstitutionsService {
  constructor(
    @Inject(INSTITUTION_STORE) private readonly store: InstitutionStore,
    @Inject(INSTITUTION_CACHE) private readonly cache: InstitutionCache,
    @Inject(INSTITUTION_ADD_LIMIT) private readonly addLimit: InstitutionAddLimit,
  ) {}

  private readonly guard = guardStore(
    (error): error is InstitutionStoreError =>
      error instanceof InstitutionStoreError,
    (failure) => unavailable(failure.message),
  )

  /** The cached catalogue when it is warm, otherwise the database, which then fills the cache. */
  async list(token: string): Promise<string[]> {
    const cached = await this.cache.read()
    if (cached !== null) return cached
    const names = await this.guard(() => this.store.list(token))
    await this.cache.write(names)
    return names
  }

  has(token: string, name: string): Promise<boolean> {
    return this.guard(() => this.store.has(token, name))
  }

  /** Adds a name the catalogue is missing, or returns the entry the spelling already names. */
  async add(token: string, userId: string, name: string): Promise<string> {
    // Counted before validation, so refused attempts spend the budget too.
    if (!(await this.addLimit.take(userId)))
      throw new HttpException(
        {
          code: 'institution_add_limited',
          message: `You can add up to ${ADDS_PER_MINUTE} institutions a minute. Try again shortly.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      )
    const problems = institutionNameProblems(name)
    if (problems.length > 0)
      throw new UnprocessableEntityException({
        code: 'invalid_institution',
        message: problems[0],
        errors: problems,
      })
    const stored = await this.guard(() => this.store.add(token, name.trim()))
    // The new name must be visible to the next read, including the catalogue check on a profile save.
    await this.cache.clear()
    return stored
  }
}
