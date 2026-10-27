import { Controller, Param, Sse } from '@nestjs/common'
import { map, type Observable } from 'rxjs'
import { CurrentUser } from '../auth/current-user.decorator'
import type { AuthenticatedUser } from '../auth/authenticated-user'
import { SubmissionsService } from './submissions.service'

@Controller('jobs')
export class JobsController {
  constructor(private readonly submissions: SubmissionsService) {}

  @Sse(':jobId/events')
  async events(
    @Param('jobId') jobId: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<Observable<{ data: unknown }>> {
    const stream = await this.submissions.jobEvents(jobId, user.id)
    return stream.pipe(map((event) => ({ data: event })))
  }
}
