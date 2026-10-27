import { HttpException, Inject, Injectable, Logger } from '@nestjs/common'
import {
  authEmailSubject,
  authEmailSubjects,
  renderAuthEmail,
} from '../../../shared/email/auth-email'
import { API_CONFIG, type ApiConfig } from '../config'
import { AUTH_EMAIL_TEMPLATE } from './auth-email-template'
import { confirmationUrl } from './email-link'
import { EMAIL_QUEUE, type EmailQueue } from './email-queue'
import type { EmailMessage } from './email-sender'
import { readHookPayload, verifyHookSignature } from './webhook'

export type HookHeaders = Record<string, string | string[] | undefined>

@Injectable()
export class SendEmailService {
  private readonly logger = new Logger(SendEmailService.name)

  constructor(
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(AUTH_EMAIL_TEMPLATE) private readonly template: string,
    @Inject(EMAIL_QUEUE) private readonly queue: EmailQueue,
  ) {}

  /** Verifies the hook, renders the branded email and hands it to the sender. Throws a hook-shaped error otherwise. */
  async handle(
    rawBody: Buffer | undefined,
    headers: HookHeaders,
  ): Promise<void> {
    const body = rawBody?.toString('utf8')
    if (!body) throw hookError(401, 'The send-email hook request was empty.')

    const verified = verifyHookSignature({
      secret: this.config.email.hookSecret,
      id: header(headers, 'webhook-id'),
      timestamp: header(headers, 'webhook-timestamp'),
      signature: header(headers, 'webhook-signature'),
      body,
    })
    if (!verified)
      throw hookError(401, 'The send-email hook request could not be verified.')

    const hook = readHookPayload(body)
    if (!hook)
      throw hookError(401, 'The send-email hook payload was not readable.')

    const link = confirmationUrl({
      supabaseUrl: this.config.supabaseUrl,
      tokenHash: hook.tokenHash,
      actionType: hook.actionType,
      redirectTo: hook.redirectTo,
      siteUrl: hook.siteUrl,
      allowedOrigins: this.config.allowedOrigins,
    })
    if (!(hook.actionType in authEmailSubjects))
      this.logger.warn(
        `No authored subject for email action type "${hook.actionType}"; sending the generic one.`,
      )

    const message: EmailMessage = {
      to: hook.email,
      subject: authEmailSubject(hook.actionType),
      html: renderAuthEmail(this.template, {
        confirmationUrl: link,
        email: hook.email,
        siteUrl: hook.siteUrl,
      }),
      confirmationUrl: link,
    }

    try {
      await this.queue.deliver(message)
    } catch (error) {
      this.logger.error(
        `Delivery of the sign-in email to ${hook.email} failed: ${error instanceof Error ? error.message : String(error)}`,
      )
      throw hookError(503, 'The sign-in email could not be delivered.')
    }
  }
}

function header(headers: HookHeaders, name: string): string | undefined {
  const value = headers[name]
  return Array.isArray(value) ? value[0] : value
}

function hookError(status: number, message: string): HttpException {
  return new HttpException({ error: { http_code: status, message } }, status)
}
