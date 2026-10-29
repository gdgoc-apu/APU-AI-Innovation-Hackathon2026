import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { API_CONFIG, type ApiConfig } from '../config'
import {
  INSTITUTION_ADD_LIMIT,
  RedisInstitutionAddLimit,
} from './add-limit'
import {
  INSTITUTION_CACHE,
  RedisInstitutionCache,
} from './institution-cache'
import { InstitutionsController } from './institutions.controller'
import {
  INSTITUTION_STORE,
  InstitutionsService,
  SupabaseInstitutionStore,
} from './institutions.service'

@Module({
  imports: [AuthModule],
  controllers: [InstitutionsController],
  providers: [
    InstitutionsService,
    { provide: INSTITUTION_STORE, useClass: SupabaseInstitutionStore },
    {
      provide: INSTITUTION_CACHE,
      useFactory: (config: ApiConfig) =>
        new RedisInstitutionCache(config.redisUrl),
      inject: [API_CONFIG],
    },
    {
      provide: INSTITUTION_ADD_LIMIT,
      useFactory: (config: ApiConfig) =>
        new RedisInstitutionAddLimit(config.redisUrl),
      inject: [API_CONFIG],
    },
  ],
  exports: [INSTITUTION_STORE],
})
export class InstitutionsModule {}
