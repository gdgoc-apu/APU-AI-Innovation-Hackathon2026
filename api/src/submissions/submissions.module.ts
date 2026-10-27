import { Inject, Module, type OnModuleInit } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import {
  BullFinaliseQueue,
  FINALISE_QUEUE,
  FinaliseWorker,
} from './finalise-queue'
import { JobsController } from './jobs.controller'
import { SupabaseSubmissionStore, SUBMISSION_STORE } from './submission-store'
import { SubmissionsController } from './submissions.controller'
import { SubmissionsService } from './submissions.service'

@Module({
  imports: [AuthModule],
  controllers: [SubmissionsController, JobsController],
  providers: [
    SubmissionsService,
    FinaliseWorker,
    { provide: SUBMISSION_STORE, useClass: SupabaseSubmissionStore },
    { provide: FINALISE_QUEUE, useClass: BullFinaliseQueue },
  ],
})
export class SubmissionsModule implements OnModuleInit {
  constructor(
    @Inject(FinaliseWorker) private readonly worker: FinaliseWorker,
  ) {}

  onModuleInit(): void {
    this.worker.start()
  }
}
