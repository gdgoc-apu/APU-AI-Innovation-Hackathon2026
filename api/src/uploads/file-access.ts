import { Inject, Injectable } from '@nestjs/common'
import { createClient } from '@supabase/supabase-js'
import { API_CONFIG, type ApiConfig } from '../config'
import type { UploadKind } from '../../../shared/portal/field-rules'

export const FILE_ACCESS = Symbol('FILE_ACCESS')

export interface FileAccess {
  mayRead(input: {
    token: string
    userId: string
    kind: UploadKind
    key: string
  }): Promise<boolean>
}

/**
 * Own files are readable by their prefix. Everything else is an organiser decision for now; teammate
 * and judge reads arrive with the screens that need them.
 */
@Injectable()
export class SupabaseFileAccess implements FileAccess {
  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  async mayRead(input: {
    token: string
    userId: string
    key: string
  }): Promise<boolean> {
    if (input.key.startsWith(`${input.userId}/`)) return true
    const client = createClient(
      this.config.supabaseUrl,
      this.config.publishableKey,
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${input.token}` } },
      },
    )
    const organiser = await client
      .from('portal_organizers')
      .select('user_id')
      .eq('user_id', input.userId)
      .maybeSingle()
    return organiser.error === null && organiser.data !== null
  }
}
