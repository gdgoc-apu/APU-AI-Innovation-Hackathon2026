import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { SupabaseSubmissionStore, SUBMISSION_STORE } from './submission-store'
import { SubmissionsController } from './submissions.controller'
import { SubmissionsService } from './submissions.service'

@Module({
  imports: [AuthModule],
  controllers: [SubmissionsController],
  providers: [
    SubmissionsService,
    { provide: SUBMISSION_STORE, useClass: SupabaseSubmissionStore },
  ],
})
export class SubmissionsModule {}
