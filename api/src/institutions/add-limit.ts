import { Logger } from '@nestjs/common'
import { Redis } from 'ioredis'

export const INSTITUTION_ADD_LIMIT = Symbol('INSTITUTION_ADD_LIMIT')

/** How many names one participant may add to the catalogue in a minute. */
export const ADDS_PER_MINUTE = 30

const WINDOW_SECONDS = 60

/** Counts each participant's adds, so one account cannot flood the shared catalogue. */
export interface InstitutionAddLimit {
  /** Records one add for this user and answers whether it is still within the limit. */
  take(userId: string): Promise<boolean>
}

/** After a failed connection the limit is left alone this long, so an outage costs one attempt. */
const OUTAGE_MS = 30_000
const CONNECT_TIMEOUT_MS = 1_000

/**
 * A fixed one-minute window per user in Redis, shared by every API instance. The window start is
 * part of the key, so a key only ever counts up and expires on its own once its minute is over.
 */
export class RedisInstitutionAddLimit implements InstitutionAddLimit {
  private readonly logger = new Logger('InstitutionAddLimit')
  private connection: Promise<Redis> | null = null
  private downUntil = 0
  private reported = false

  constructor(
    private readonly url: string,
    private readonly limit: number = ADDS_PER_MINUTE,
  ) {}

  async take(userId: string): Promise<boolean> {
    // An unreachable Redis lets the add through: the limit guards against abuse, not correctness.
    if (Date.now() < this.downUntil) return true
    try {
      const window = Math.floor(Date.now() / (WINDOW_SECONDS * 1000))
      const key = `portal:institutions:adds:${userId}:${window}`
      const client = await this.client()
      const results = await client
        .multi()
        .incr(key)
        .expire(key, WINDOW_SECONDS)
        .exec()
      const [incrError, count] = results?.[0] ?? [null, null]
      if (incrError) throw incrError
      this.reported = false
      return typeof count === 'number' && count <= this.limit
    } catch (error) {
      this.downUntil = Date.now() + OUTAGE_MS
      this.connection = null
      if (!this.reported) {
        this.reported = true
        this.logger.warn(
          `Institution add limit unreachable, allowing adds: ${describe(error)}`,
        )
      }
      return true
    }
  }

  private client(): Promise<Redis> {
    this.connection ??= this.open()
    return this.connection
  }

  private async open(): Promise<Redis> {
    const client = new Redis(this.url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: CONNECT_TIMEOUT_MS,
      retryStrategy: () => null,
    })
    await client.connect()
    return client
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error'
}
