import { Controller, Get } from '@nestjs/common'
import { Public } from '../auth/public.decorator'

@Controller()
export class HealthController {
  @Public()
  @Get('health')
  check(): { status: 'ok' } {
    return { status: 'ok' }
  }
}
