import { Inject, Injectable } from '@nestjs/common'
import Mailgun from 'mailgun.js'
import type { ApiConfig, MailgunConfig } from '../config'
import {
  LogEmailSender,
  type EmailMessage,
  type EmailSender,
} from './email-sender'

export const MAILGUN_CLIENT = Symbol('MAILGUN_CLIENT')

/** Per-attempt cap. Two attempts plus one backoff must fit in `EMAIL_WAIT_MS` in `email-queue.ts`. */
export const MAILGUN_TIMEOUT_MS = 1_500

export type MailgunMessage = {
  from: string
  to: string
  subject: string
  html: string
}

/** The slice of the Mailgun client this module uses, so a test can stand in for it. */
export type MailgunMessagesClient = {
  messages: {
    create(domain: string, message: MailgunMessage): Promise<{ status: number }>
  }
}

/** Options the official client needs: basic auth as `api`, the account's endpoint and a timeout. */
export function mailgunClientOptions(mailgun: MailgunConfig) {
  return {
    username: 'api',
    key: mailgun.apiKey,
    url: mailgun.apiBase,
    timeout: MAILGUN_TIMEOUT_MS,
  }
}

/** Builds the official client, or nothing when delivery is log-only. */
export function createMailgunClient(
  config: ApiConfig,
): MailgunMessagesClient | null {
  if (!config.email.mailgun) return null
  return new Mailgun(FormData).client(
    mailgunClientOptions(config.email.mailgun),
  )
}

/** Sends one message per call through the client's messages endpoint. */
@Injectable()
export class MailgunEmailSender implements EmailSender {
  constructor(
    private readonly mailgun: MailgunConfig,
    @Inject(MAILGUN_CLIENT) private readonly client: MailgunMessagesClient,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    const result = await this.client.messages.create(this.mailgun.domain, {
      from: this.mailgun.from,
      to: message.to,
      subject: message.subject,
      html: message.html,
    })

    // The client rejects on provider errors; a status here means it answered without accepting.
    if (result.status >= 400)
      throw new Error(
        `Mailgun answered ${result.status} instead of accepting the message.`,
      )
  }
}

/** Configured credentials select the provider; without them delivery stays on the log-only sender. */
export function selectEmailSender(
  config: ApiConfig,
  client: MailgunMessagesClient | null,
): EmailSender {
  return config.email.mailgun && client
    ? new MailgunEmailSender(config.email.mailgun, client)
    : new LogEmailSender()
}
