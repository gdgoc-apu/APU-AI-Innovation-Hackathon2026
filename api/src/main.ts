import { Logger } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { configureApp } from './app'
import { AppModule } from './app.module'
import { API_CONFIG, type ApiConfig } from './config'

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { rawBody: true })
  const config = app.get<ApiConfig>(API_CONFIG)
  configureApp(app, config)
  await app.listen(config.port)
  Logger.log(`Portal API listening on port ${config.port}`, 'Bootstrap')
}

void bootstrap()
