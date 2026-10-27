import { Module } from '@nestjs/common'
import { API_CONFIG, readConfig, type ApiConfig } from '../config'
import { AuthGuard } from './auth.guard'
import { TOKEN_VERIFIER, createTokenVerifier } from './token-verifier'

@Module({
  providers: [
    { provide: API_CONFIG, useFactory: () => readConfig() },
    {
      provide: TOKEN_VERIFIER,
      useFactory: (config: ApiConfig) => createTokenVerifier(config),
      inject: [API_CONFIG],
    },
    AuthGuard,
  ],
  exports: [API_CONFIG, TOKEN_VERIFIER, AuthGuard],
})
export class AuthModule {}
