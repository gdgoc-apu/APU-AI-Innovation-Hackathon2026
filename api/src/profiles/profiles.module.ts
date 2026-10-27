import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { PROFILE_STORE, SupabaseProfileStore } from './profile-store'
import { ProfilesController } from './profiles.controller'
import { ProfilesService } from './profiles.service'

@Module({
  imports: [AuthModule],
  controllers: [ProfilesController],
  providers: [
    ProfilesService,
    { provide: PROFILE_STORE, useClass: SupabaseProfileStore },
  ],
  exports: [ProfilesService],
})
export class ProfilesModule {}
