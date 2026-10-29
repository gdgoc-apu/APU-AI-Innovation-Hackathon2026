import { Logger } from '@nestjs/common'
import { Redis } from 'ioredis'

export const INSTITUTION_CACHE = Symbol('INSTITUTION_CACHE')

/** The catalogue kept outside the database, so a page load does not re-read every name. */
export interface InstitutionCache {
  /** The stored list, or null when nothing usable is cached. */
  read(): Promise<string[] | null>
  write(names: string[]): Promise<void>
  /** Drops the list, so the next read sees a name that was just added. */
  clear(): Promise<void>
}

export const CATALOGUE_KEY = 'portal:institutions:names'

/** Ten minutes. An add drops the list, so this only bounds changes made straight in SQL. */
export const CATALOGUE_TTL_SECONDS = 600

/** After a failed connection the cache is left alone this long, so an outage costs one attempt. */
const OUTAGE_MS = 30_000
const CONNECT_TIMEOUT_MS = 1_000

/**
 * The catalogue in Redis under one shared key. Every signed-in participant reads the same rows, so
 * the list is not kept per caller; a name added through the API drops the key.
 */
export class RedisInstitutionCache implements InstitutionCache {
  private readonly logger = new Logger('InstitutionCache')
  private connection: Promise<Redis> | null = null
  private downUntil = 0
  private reported = false

  constructor(
    private readonly url: string,
    private readonly ttlSeconds: number = CATALOGUE_TTL_SECONDS,
  ) {}

  async read(): Promise<string[] | null> {
    return this.attempt(async (client) => {
      const stored = await client.get(CATALOGUE_KEY)
      return stored === null ? null : parse(stored)
    }, null)
  }

  async write(names: string[]): Promise<void> {
    await this.attempt(async (client) => {
      await client.set(
        CATALOGUE_KEY,
        JSON.stringify(names),
        'EX',
        this.ttlSeconds,
      )
    }, undefined)
  }

  async clear(): Promise<void> {
    await this.attempt(async (client) => {
      await client.del(CATALOGUE_KEY)
    }, undefined)
  }

  /**
   * Runs one command and answers `fallback` when Redis cannot be reached, so a read falls through
   * to the database and a write is simply lost.
   */
  private async attempt<T>(
    run: (client: Redis) => Promise<T>,
    fallback: T,
  ): Promise<T> {
    if (Date.now() < this.downUntil) return fallback
    try {
      const answer = await run(await this.client())
      this.reported = false
      return answer
    } catch (error) {
      this.downUntil = Date.now() + OUTAGE_MS
      this.connection = null
      if (!this.reported) {
        this.reported = true
        this.logger.warn(
          `Institution cache unreachable, using the database: ${describe(error)}`,
        )
      }
      return fallback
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
      // Retrying forever would queue catalogue reads behind a Redis that is gone.
      retryStrategy: () => null,
    })
    await client.connect()
    return client
  }
}

/** Names only: a value that is not a list of names counts as a miss, never as an error. */
function parse(stored: string): string[] | null {
  try {
    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) return null
    return parsed.filter((name): name is string => typeof name === 'string')
  } catch {
    return null
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown error'
}
