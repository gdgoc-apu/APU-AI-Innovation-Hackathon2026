import { Body, Controller, Get, Post } from '@nestjs/common'
import { AccessToken } from '../auth/access-token.decorator'
import { InstitutionsService } from './institutions.service'

@Controller('institutions')
export class InstitutionsController {
  constructor(private readonly institutions: InstitutionsService) {}

  @Get()
  async list(@AccessToken() token: string) {
    return { institutions: await this.institutions.list(token) }
  }

  @Post()
  async add(@AccessToken() token: string, @Body() body: unknown) {
    const source = (body ?? {}) as Record<string, unknown>
    const name = typeof source.name === 'string' ? source.name : ''
    return { name: await this.institutions.add(token, name) }
  }
}
