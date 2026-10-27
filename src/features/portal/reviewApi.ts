import { portalRequest } from './http'
import type { Submission } from './types'

export type ReviewEntry = {
  submission: Submission
  teamName: string
  trackId: string
  memberCount: number
}

export type RegistrationMember = {
  userId: string
  icName: string
  university: string
  course: string
  studyYear: number
  whatsapp: string
  resumePath: string | null
  consentedAt: string
}

export type Registrations = {
  teams: {
    teamId: string
    teamName: string
    trackId: string
    members: RegistrationMember[]
  }[]
  withoutTeam: RegistrationMember[]
}

export type PortalWindow = { submissionsOpen: boolean; deadline: string | null }

const PAGE_SIZE = 25

export function listEntries(
  token: string,
  options: { status: string; page: number },
): Promise<{ entries: ReviewEntry[]; total: number }> {
  const params = new URLSearchParams({
    limit: String(PAGE_SIZE),
    offset: String(options.page * PAGE_SIZE),
  })
  if (options.status) params.set('status', options.status)
  return portalRequest<{ entries: ReviewEntry[]; total: number }>(
    `/v1/review/entries?${params.toString()}`,
    token,
  )
}

export function readRegistrations(token: string): Promise<Registrations> {
  return portalRequest<Registrations>('/v1/review/registrations', token)
}

export function saveWindow(
  token: string,
  window: PortalWindow,
): Promise<PortalWindow> {
  return portalRequest<PortalWindow>('/v1/review/window', token, {
    method: 'PUT',
    body: JSON.stringify(window),
  })
}

/** One row per participant, grouped by team, for the spreadsheet organisers keep. */
export function registrationsCsv(registrations: Registrations): string {
  const rows: string[][] = [
    [
      'Team',
      'Problem statement',
      'Member',
      'University',
      'Course',
      'Year of study',
      'WhatsApp',
      'Resume on file',
      'Consent recorded',
    ],
  ]
  for (const team of registrations.teams)
    for (const member of team.members)
      rows.push([
        team.teamName,
        team.trackId || 'not chosen',
        member.icName,
        member.university,
        member.course,
        String(member.studyYear),
        member.whatsapp,
        member.resumePath ? 'yes' : 'no',
        member.consentedAt,
      ])
  for (const member of registrations.withoutTeam)
    rows.push([
      'No team yet',
      '',
      member.icName,
      member.university,
      member.course,
      String(member.studyYear),
      member.whatsapp,
      member.resumePath ? 'yes' : 'no',
      member.consentedAt,
    ])
  return rows
    .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
    .join('\n')
}

export function downloadCsv(name: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}
