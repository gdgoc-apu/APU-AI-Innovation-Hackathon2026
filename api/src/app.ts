import type { INestApplication } from '@nestjs/common'
import type { ApiConfig } from './config'

export function configureApp(
  app: INestApplication,
  config: ApiConfig,
): INestApplication {
  app.setGlobalPrefix('v1', { exclude: ['health'] })
  if (config.allowedOrigin) app.enableCors({ origin: config.allowedOrigin })
  return app
}
