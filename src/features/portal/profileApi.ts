import { portalRequest } from './http'
import type { PortalProfile } from './types'

export type ProfileInput = {
  icName: string
  university: string
  course: string
  studyYear: string
  whatsapp: string
  consented: boolean
}

export type SessionInfo = {
  user: { id: string; email: string | null }
  onboarded: boolean
}

export function readSession(token: string): Promise<SessionInfo> {
  return portalRequest<SessionInfo>('/v1/session', token)
}

export function readProfile(
  token: string,
): Promise<{ profile: PortalProfile | null }> {
  return portalRequest<{ profile: PortalProfile | null }>('/v1/profile', token)
}

export function saveProfile(
  token: string,
  input: ProfileInput & { resumePath?: string | null },
): Promise<{ profile: PortalProfile }> {
  return portalRequest<{ profile: PortalProfile }>('/v1/profile', token, {
    method: 'PUT',
    body: JSON.stringify({
      ...input,
      studyYear: Number.parseInt(input.studyYear, 10) || 0,
    }),
  })
}
