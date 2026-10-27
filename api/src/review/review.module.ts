import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { ReviewController } from './review.controller'
import { ReviewService } from './review.service'
import { REVIEW_STORE, SupabaseReviewStore } from './review-store'

@Module({
  imports: [AuthModule],
  controllers: [ReviewController],
  providers: [
    ReviewService,
    { provide: REVIEW_STORE, useClass: SupabaseReviewStore },
  ],
})
export class ReviewModule {}
