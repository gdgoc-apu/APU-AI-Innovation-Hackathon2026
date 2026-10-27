import { Inject, Module, type OnModuleInit } from '@nestjs/common'
import { API_CONFIG, type ApiConfig } from '../config'
import { AuthModule } from '../auth/auth.module'
import { authEmailTemplateProvider } from './auth-email-template'
import { EMAIL_QUEUE, BullEmailQueue, EmailWorker } from './email-queue'
import { EMAIL_SENDER } from './email-sender'
import {
  MAILGUN_CLIENT,
  createMailgunClient,
  selectEmailSender,
  type MailgunMessagesClient,
} from './mailgun-sender'
import { SendEmailController } from './send-email.controller'
import { SendEmailService } from './send-email.service'

@Module({
  imports: [AuthModule],
  controllers: [SendEmailController],
  providers: [
    SendEmailService,
    authEmailTemplateProvider,
    EmailWorker,
    { provide: EMAIL_QUEUE, useClass: BullEmailQueue },
    {
      provide: MAILGUN_CLIENT,
      inject: [API_CONFIG],
      useFactory: (config: ApiConfig) => createMailgunClient(config),
    },
    {
      provide: EMAIL_SENDER,
      inject: [API_CONFIG, MAILGUN_CLIENT],
      useFactory: (config: ApiConfig, client: MailgunMessagesClient | null) =>
        selectEmailSender(config, client),
    },
  ],
})
export class SendEmailModule implements OnModuleInit {
  constructor(@Inject(EmailWorker) private readonly worker: EmailWorker) {}

  onModuleInit(): void {
    this.worker.start()
  }
}
