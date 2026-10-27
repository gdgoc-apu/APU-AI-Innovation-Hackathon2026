import { portalRequest } from './http'

export type JobEvent = {
  status: 'queued' | 'active' | 'completed' | 'failed'
  progress: number | null
  error: string | null
}

/** Accepts the submission and hands back the job whose progress settles it. */
export function startFinalise(
  token: string,
): Promise<{ jobId: string; status: 'queued' }> {
  return portalRequest<{ jobId: string; status: 'queued' }>(
    '/v1/submissions/finalise',
    token,
    { method: 'POST' },
  )
}
