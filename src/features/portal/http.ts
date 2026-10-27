export const API_URL = (
  import.meta.env.PUBLIC_PORTAL_API_URL ?? 'http://localhost:3000/v1'
).replace(/\/+$/, '')

export class PortalApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: readonly string[] = [],
  ) {
    super(message)
  }
}

type ErrorBody = {
  code?: unknown
  message?: unknown
  errors?: unknown
}

export async function portalRequest<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...init.headers,
      },
    })
  } catch {
    throw new PortalApiError(
      0,
      'unavailable',
      'The portal service is unreachable. Check your connection and try again.',
    )
  }

  if (response.status === 204) return undefined as T

  const body: unknown = await response.json().catch(() => null)
  if (response.ok) return body as T

  const failure = (body ?? {}) as ErrorBody
  throw new PortalApiError(
    response.status,
    typeof failure.code === 'string' ? failure.code : 'request_failed',
    typeof failure.message === 'string'
      ? failure.message
      : 'The portal could not complete that request.',
    Array.isArray(failure.errors)
      ? failure.errors.filter(
          (item): item is string => typeof item === 'string',
        )
      : [],
  )
}

export function describeError(error: unknown): string {
  return error instanceof PortalApiError
    ? error.message
    : 'Something went wrong. Please try again.'
}
