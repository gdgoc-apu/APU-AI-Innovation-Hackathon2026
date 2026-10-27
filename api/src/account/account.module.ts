import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { AccountController } from './account.controller'
import { AccountService } from './account.service'
import { ROLES_STORE, SupabaseRolesStore } from './roles-store'

@Module({
  imports: [AuthModule],
  controllers: [AccountController],
  providers: [
    AccountService,
    { provide: ROLES_STORE, useClass: SupabaseRolesStore },
  ],
})
export class AccountModule {}
