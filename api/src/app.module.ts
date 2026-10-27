import 'reflect-metadata'
import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { AuthModule } from './auth/auth.module'
import { AuthGuard } from './auth/auth.guard'
import { HealthController } from './health/health.controller'
import { ProfilesModule } from './profiles/profiles.module'
import { SubmissionsModule } from './submissions/submissions.module'
import { UploadsModule } from './uploads/uploads.module'
import { SessionController } from './session/session.controller'

@Module({
  imports: [AuthModule, ProfilesModule, SubmissionsModule, UploadsModule],
  controllers: [HealthController, SessionController],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
