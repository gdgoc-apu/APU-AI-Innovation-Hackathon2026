import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { JudgeController } from './judge.controller'
import { JudgeService } from './judge.service'
import { JUDGE_STORE, SupabaseJudgeStore } from './judge-store'

@Module({
  imports: [AuthModule],
  controllers: [JudgeController],
  providers: [
    JudgeService,
    { provide: JUDGE_STORE, useClass: SupabaseJudgeStore },
  ],
})
export class JudgeModule {}
