import type { INestApplication } from '@nestjs/common'
import type { ApiConfig } from './config'

export function configureApp(
  app: INestApplication,
  config: ApiConfig,
): INestApplication {
  app.setGlobalPrefix('v1', { exclude: ['health'] })
  if (config.allowedOrigins.length > 0)
    app.enableCors({ origin: config.allowedOrigins })
  return app
}
