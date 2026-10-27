import { Controller, HttpCode, Post, Req } from '@nestjs/common'
import { Public } from '../auth/public.decorator'
import { SendEmailService, type HookHeaders } from './send-email.service'

type HookRequest = {
  rawBody?: Buffer
  headers: HookHeaders
}

@Controller('hooks')
export class SendEmailController {
  constructor(private readonly email: SendEmailService) {}

  /** Supabase calls this instead of sending authentication email itself. */
  @Public()
  @Post('send-email')
  @HttpCode(200)
  async send(@Req() request: HookRequest): Promise<Record<string, never>> {
    await this.email.handle(request.rawBody, request.headers)
    return {}
  }
}
