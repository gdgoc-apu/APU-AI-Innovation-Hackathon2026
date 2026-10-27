import { Inject, Injectable, Logger } from '@nestjs/common'
import { Queue, QueueEvents, Worker } from 'bullmq'
import { Observable } from 'rxjs'
import { API_CONFIG, type ApiConfig } from '../config'
import { SUBMISSION_STORE, type SubmissionStore } from './submission-store'

export const FINALISE_QUEUE = Symbol('FINALISE_QUEUE')
export const FINALISE_QUEUE_NAME = 'finalise'

export type JobStatus = 'queued' | 'active' | 'completed' | 'failed'

export type JobEvent = {
  status: JobStatus
  progress: number | null
  error: string | null
}

export type FinaliseJob = {
  userId: string
  version: number | null
  accessToken: string
}

export interface FinaliseQueue {
  add(job: FinaliseJob): Promise<string>
  ownerOf(jobId: string): Promise<string | null>
  events(jobId: string): Observable<JobEvent>
}

/** Jobs are short-lived: the caller's token is not kept after the job finishes or fails. */
@Injectable()
export class BullFinaliseQueue implements FinaliseQueue {
  private queueClient: Queue | null = null
  private eventClient: QueueEvents | null = null

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {}

  async add(job: FinaliseJob): Promise<string> {
    const queued = await this.queue().add('finalise', job, {
      removeOnComplete: { age: 900, count: 200 },
      removeOnFail: { age: 900, count: 200 },
    })
    return String(queued.id)
  }

  async ownerOf(jobId: string): Promise<string | null> {
    const job = await this.queue().getJob(jobId)
    const data = job?.data as FinaliseJob | undefined
    return data?.userId ?? null
  }

  events(jobId: string): Observable<JobEvent> {
    const events = this.eventStream()
    return new Observable<JobEvent>((subscriber) => {
      const emit =
        (status: JobStatus) =>
        (args: {
          jobId: string
          failedReason?: string
          progress?: unknown
        }) => {
          if (String(args.jobId) !== jobId) return
          subscriber.next({
            status,
            progress: typeof args.progress === 'number' ? args.progress : null,
            error:
              status === 'failed'
                ? (args.failedReason ?? 'The entry could not be locked.')
                : null,
          })
          if (status === 'completed' || status === 'failed')
            subscriber.complete()
        }
      const active = emit('active')
      const completed = emit('completed')
      const failed = emit('failed')
      events.on('active', active)
      events.on('completed', completed)
      events.on('failed', failed)
      return () => {
        events.off('active', active)
        events.off('completed', completed)
        events.off('failed', failed)
      }
    })
  }

  private queue(): Queue {
    this.queueClient ??= new Queue(FINALISE_QUEUE_NAME, {
      connection: { url: this.config.redisUrl },
    })
    return this.queueClient
  }

  private eventStream(): QueueEvents {
    this.eventClient ??= new QueueEvents(FINALISE_QUEUE_NAME, {
      connection: { url: this.config.redisUrl },
    })
    return this.eventClient
  }
}

/** Runs the lock with the caller's own token, so the database still authorises the write. */
@Injectable()
export class FinaliseWorker {
  private readonly logger = new Logger(FinaliseWorker.name)
  private worker: Worker | null = null

  constructor(
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(SUBMISSION_STORE) private readonly store: SubmissionStore,
  ) {}

  start(): void {
    if (this.worker) return
    this.worker = new Worker(
      FINALISE_QUEUE_NAME,
      async (job) => {
        const data = job.data as FinaliseJob
        await this.store.markSubmitted(
          data.accessToken,
          data.userId,
          data.version,
        )
      },
      { connection: { url: this.config.redisUrl } },
    )
    this.worker.on('failed', (job, error) => {
      this.logger.warn(
        `Finalise job ${job?.id ?? 'unknown'} failed: ${error.message}`,
      )
    })
  }
}
