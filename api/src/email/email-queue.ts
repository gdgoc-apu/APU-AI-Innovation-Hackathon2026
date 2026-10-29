import { Inject, Injectable, Logger } from '@nestjs/common'
import { Queue, QueueEvents, Worker } from 'bullmq'
import { API_CONFIG, type ApiConfig } from '../config'
import {
  EMAIL_SENDER,
  type EmailMessage,
  type EmailSender,
} from './email-sender'

export const EMAIL_QUEUE = Symbol('EMAIL_QUEUE')
export const EMAIL_QUEUE_NAME = 'email'

const EMAIL_RETRY_DELAY_MS = 300

/**
 * How long a hook request waits for its job. Supabase abandons an HTTP hook after 5 seconds,
 * retries included, so this stays under it. `emailJobOptions` keeps the worst case inside it:
 * `attempts × MAILGUN_TIMEOUT_MS + backoff × (attempts − 1) ≤ EMAIL_WAIT_MS`, so a job cannot
 * succeed after the hook has already answered failure.
 */
export const EMAIL_WAIT_MS = 4_000

export type EmailQueue = {
  deliver(message: EmailMessage): Promise<void>
}

/** Two attempts cover a dropped connection without stalling a sign-in. */
export function emailJobOptions() {
  return {
    attempts: 2,
    backoff: { type: 'fixed' as const, delay: EMAIL_RETRY_DELAY_MS },
    removeOnComplete: { age: 900, count: 200 },
    removeOnFail: { age: 3600, count: 500 },
  }
}

@Injectable()
export class BullEmailQueue implements EmailQueue {
  private queueClient: Queue<EmailMessage> | null = null
  private eventClient: QueueEvents | null = null

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  /** Enqueues one send and waits for its outcome, so the caller answers only for a real result. */
  async deliver(message: EmailMessage): Promise<void> {
    const queued = await this.queue().add('send', message, emailJobOptions())
    try {
      await queued.waitUntilFinished(this.events(), EMAIL_WAIT_MS)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      throw new Error(
        `Sign-in email job ${queued.id ?? 'unknown'} failed: ${reason}`,
      )
    }
  }

  private queue(): Queue<EmailMessage> {
    this.queueClient ??= new Queue<EmailMessage>(EMAIL_QUEUE_NAME, {
      connection: { url: this.config.redisUrl },
    })
    return this.queueClient
  }

  private events(): QueueEvents {
    this.eventClient ??= new QueueEvents(EMAIL_QUEUE_NAME, {
      connection: { url: this.config.redisUrl },
    })
    return this.eventClient
  }
}

/**
 * Sends queued mail off the request thread. Each job's wait starts at enqueue, so a sign-in burst
 * would outlast `EMAIL_WAIT_MS` if sends ran one at a time; a few in parallel keep the queue short.
 */
@Injectable()
export class EmailWorker {
  private readonly logger = new Logger(EmailWorker.name)
  private worker: Worker<EmailMessage> | null = null

  constructor(
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(EMAIL_SENDER) private readonly sender: EmailSender,
  ) {}

  start(): void {
    if (this.worker) return
    this.worker = new Worker<EmailMessage>(
      EMAIL_QUEUE_NAME,
      async (job) => this.deliver(job.data),
      { connection: { url: this.config.redisUrl }, concurrency: 5 },
    )
    this.worker.on('failed', (job, error) => {
      this.logger.warn(
        `Email job ${job?.id ?? 'unknown'} failed: ${error.message}`,
      )
    })
  }

  /** Sends one message; the worker calls this per job, and tests call it directly. */
  async deliver(message: EmailMessage): Promise<void> {
    await this.sender.send(message)
  }
}
