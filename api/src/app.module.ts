import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { AccountModule } from './account/account.module'
import { AuthModule } from './auth/auth.module'
import { AuthGuard } from './auth/auth.guard'
import { SendEmailModule } from './email/send-email.module'
import { HealthController } from './health/health.controller'
import { InstitutionsModule } from './institutions/institutions.module'
import { JudgeModule } from './judge/judge.module'
import { ProfilesModule } from './profiles/profiles.module'
import { ReviewModule } from './review/review.module'
import { SubmissionsModule } from './submissions/submissions.module'
import { UploadsModule } from './uploads/uploads.module'
import { SessionController } from './session/session.controller'

@Module({
  imports: [
    AccountModule,
    AuthModule,
    SendEmailModule,
    InstitutionsModule,
    JudgeModule,
    ProfilesModule,
    ReviewModule,
    SubmissionsModule,
    UploadsModule,
  ],
  controllers: [HealthController, SessionController],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
