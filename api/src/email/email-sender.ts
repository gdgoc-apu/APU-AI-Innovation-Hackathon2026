import { Injectable, Logger } from '@nestjs/common'

export const EMAIL_SENDER = Symbol('EMAIL_SENDER')

export type EmailMessage = {
  to: string
  subject: string
  html: string
  confirmationUrl: string
}

export interface EmailSender {
  send(message: EmailMessage): Promise<void>
}

/** Stands in for a provider when none is configured, so local sign-in stays usable. */
@Injectable()
export class LogEmailSender implements EmailSender {
  private readonly logger = new Logger('SendEmailHook')

  async send(message: EmailMessage): Promise<void> {
    this.logger.log(
      `Email not sent · to=${message.to} · subject="${message.subject}" · link=${message.confirmationUrl}`,
    )
  }
}
