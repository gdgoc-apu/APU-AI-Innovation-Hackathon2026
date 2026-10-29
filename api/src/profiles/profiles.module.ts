import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { InstitutionsModule } from '../institutions/institutions.module'
import { PROFILE_STORE, SupabaseProfileStore } from './profile-store'
import { ProfilesController } from './profiles.controller'
import { ProfilesService } from './profiles.service'

@Module({
  imports: [AuthModule, InstitutionsModule],
  controllers: [ProfilesController],
  providers: [
    ProfilesService,
    { provide: PROFILE_STORE, useClass: SupabaseProfileStore },
  ],
  exports: [ProfilesService],
})
export class ProfilesModule {}
