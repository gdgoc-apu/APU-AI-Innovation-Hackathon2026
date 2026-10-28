import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { UploadsModule } from '../uploads/uploads.module'
import {
  PARTICIPANTS_STORE,
  SupabaseParticipantsStore,
} from './participants-store'
import { ReviewController } from './review.controller'
import { ReviewService } from './review.service'
import { REVIEW_STORE, SupabaseReviewStore } from './review-store'

@Module({
  imports: [AuthModule, UploadsModule],
  controllers: [ReviewController],
  providers: [
    ReviewService,
    { provide: REVIEW_STORE, useClass: SupabaseReviewStore },
    { provide: PARTICIPANTS_STORE, useClass: SupabaseParticipantsStore },
  ],
})
export class ReviewModule {}
