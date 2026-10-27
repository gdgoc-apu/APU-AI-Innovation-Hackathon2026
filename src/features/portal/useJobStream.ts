import { useEffect, useState } from 'react'
import { API_URL } from './http'
import type { JobEvent } from './jobApi'

/** Reads one job's status stream with a bearer token over fetch, until the job settles. */
export function useJobStream(
  jobId: string | null,
  token: string | null,
): JobEvent | null {
  const [event, setEvent] = useState<JobEvent | null>(null)

  useEffect(() => {
    if (!jobId || !token) return
    const controller = new AbortController()
    let buffer = ''

    void (async () => {
      try {
        const response = await fetch(`${API_URL}/v1/jobs/${jobId}/events`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          signal: controller.signal,
        })
        if (!response.ok || !response.body) return
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        for (;;) {
          const chunk = await reader.read()
          if (chunk.done) break
          buffer += decoder.decode(chunk.value, { stream: true })
          const frames = buffer.split('\n\n')
          buffer = frames.pop() ?? ''
          for (const frame of frames) {
            const line = frame
              .split('\n')
              .find((candidate) => candidate.startsWith('data:'))
            if (!line) continue
            try {
              setEvent(JSON.parse(line.slice(5).trim()))
            } catch {
              // A partial or unknown frame is not worth reporting.
            }
          }
        }
      } catch {
        // An aborted stream is the normal path when the view unmounts.
      }
    })()

    return () => controller.abort()
  }, [jobId, token])

  return event
}
