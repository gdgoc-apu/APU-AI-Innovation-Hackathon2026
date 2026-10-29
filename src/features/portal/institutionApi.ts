import { portalRequest } from './http'

let pending: Promise<string[]> | null = null

/** The institution names every picker offers. Read once per session; a failure is not remembered. */
export function readInstitutions(token: string): Promise<string[]> {
  pending ??= portalRequest<{ institutions: string[] }>(
    '/institutions',
    token,
  ).then(
    (body) => body.institutions,
    (error: unknown) => {
      pending = null
      throw error
    },
  )
  return pending
}

/** Drops the cached list so the next read asks the API again. */
export function forgetInstitutions() {
  pending = null
}

/**
 * Adds a name the catalogue is missing and returns the name it stored, which is the existing entry
 * when the spelling only differed by case or spacing. The cached list is dropped so a later read
 * sees the addition.
 */
export function addInstitution(token: string, name: string): Promise<string> {
  return portalRequest<{ name: string }>('/institutions', token, {
    method: 'POST',
    body: JSON.stringify({ name }),
  }).then((body) => {
    forgetInstitutions()
    return body.name
  })
}
