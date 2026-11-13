export type ProblemStatementId = 'human' | 'campus' | 'open'

export interface ProblemStatement {
  id: ProblemStatementId
  title: string
}

export const problemStatements: readonly ProblemStatement[] = [
  { id: 'human', title: 'Smart Campus & Student Experience' },
  { id: 'campus', title: 'Intelligent Automation & Digital Transformation' },
  { id: 'open', title: 'Data-Driven Research & Intelligent Decision Making' },
]

export const teamSize = { min: 2, max: 5 } as const

export function isProblemStatementId(
  value: string,
): value is ProblemStatementId {
  return problemStatements.some((statement) => statement.id === value)
}

/** An institution name, and the bound the university field stores it under. */
export const institutionRules = {
  name: { minLength: 2, maxLength: 120 },
} as const

/**
 * The only institution a registration may carry. The catalogue is seeded with this name and the
 * database points `portal_profiles.university` at it.
 */
export const hostInstitution =
  'Asia Pacific University of Technology & Innovation (APU)'

/** The problems that stop a name being added to the catalogue; the database checks the same bounds. */
export function institutionNameProblems(name: string): string[] {
  return lengthProblems(
    'name',
    'Institution name',
    name,
    institutionRules.name,
  ).map((problem) => problem.message)
}

/**
 * Whether a picker offers adding the typed text as a new name: the bound is met and nothing matched.
 * The count is read from the search result, so this file stays free of a dependency on the matcher.
 */
export function offerAddInstitution(
  query: string,
  matches: { total: number },
): boolean {
  return (
    matches.total === 0 &&
    query.trim().length >= institutionRules.name.minLength
  )
}

export const profileRules = {
  icName: { minLength: 2, maxLength: 80 },
  university: institutionRules.name,
  course: { minLength: 2, maxLength: 120 },
  studyYear: { min: 1, max: 8 },
  whatsapp: { pattern: /^\+[1-9][0-9]{7,14}$/, example: '+60123456789' },
} as const

export interface ProfileFields {
  icName: string
  university: string
  course: string
  studyYear: string
  whatsapp: string
  consented: boolean
}

/** A problem with one named field, so a screen can mark the input it belongs to. */
export interface FieldProblem {
  field: string
  message: string
}

/**
 * The problems in the fields a participant types. Consent is not part of this, so an organiser
 * correcting a registration is held to the same rules without re-recording a consent.
 */
export function profileFieldProblems(
  fields: Omit<ProfileFields, 'consented'>,
): FieldProblem[] {
  const problems: FieldProblem[] = [
    ...lengthProblems(
      'icName',
      'Full name as per IC/passport',
      fields.icName,
      profileRules.icName,
    ),
    ...lengthProblems(
      'university',
      'University',
      fields.university,
      profileRules.university,
    ),
    ...lengthProblems('course', 'Course', fields.course, profileRules.course),
  ]

  const studyYear = Number(fields.studyYear.trim())
  if (
    !/^[0-9]+$/.test(fields.studyYear.trim()) ||
    studyYear < profileRules.studyYear.min ||
    studyYear > profileRules.studyYear.max
  )
    problems.push({
      field: 'studyYear',
      message: `Year of study must be a whole number from ${profileRules.studyYear.min} to ${profileRules.studyYear.max}.`,
    })

  if (!profileRules.whatsapp.pattern.test(fields.whatsapp.trim()))
    problems.push({
      field: 'whatsapp',
      message: `WhatsApp number must be in international format, for example ${profileRules.whatsapp.example}.`,
    })

  return problems
}

export function validateProfileFields(fields: ProfileFields): string[] {
  const problems = profileFieldProblems(fields)
  if (!fields.consented)
    problems.push({
      field: 'consented',
      message: 'Confirm that you agree to the data privacy notice.',
    })
  return problems.map((problem) => problem.message)
}

export const teamRules = {
  name: { minLength: 2, maxLength: 80 },
} as const

export interface TeamFields {
  name: string
  trackId: string
}

/** Problems that stop a team being created or renamed; the database checks the same bounds. */
export function teamProblems(fields: TeamFields): FieldProblem[] {
  const problems = lengthProblems(
    'name',
    'Team name',
    fields.name,
    teamRules.name,
  )
  if (!isProblemStatementId(fields.trackId))
    problems.push({
      field: 'trackId',
      message: 'Choose one of the listed challenges.',
    })
  return problems
}

/**
 * The problems that stop a profile being saved without a resume. A save that keeps the stored resume
 * passes, so only a resulting state with no resume at all is refused.
 */
export function resumeProblems(resumePath: string | null): string[] {
  return resumePath === null
    ? ['Attach your resume as a PDF before you save.']
    : []
}

function lengthProblems(
  field: string,
  label: string,
  value: string,
  rule: { minLength: number; maxLength: number },
): FieldProblem[] {
  const trimmed = value.trim()
  if (trimmed.length < rule.minLength)
    return [
      {
        field,
        message: `${label} must be at least ${rule.minLength} characters.`,
      },
    ]
  if (trimmed.length > rule.maxLength)
    return [
      {
        field,
        message: `${label} must be ${rule.maxLength} characters or fewer.`,
      },
    ]
  return []
}

export const PORTAL_PDF = {
  maxBytes: 10 * 1024 * 1024,
  extension: '.pdf',
  mimeType: 'application/pdf',
} as const

export type PdfFileProblem = 'not-pdf' | 'too-large' | null

export function pdfFileProblem(file: {
  name: string
  size: number
  type?: string | undefined
}): PdfFileProblem {
  if (!file.name.toLowerCase().endsWith(PORTAL_PDF.extension)) return 'not-pdf'
  if (file.type !== undefined && file.type !== PORTAL_PDF.mimeType)
    return 'not-pdf'
  if (file.size === 0 || file.size > PORTAL_PDF.maxBytes) return 'too-large'
  return null
}

export type UploadKind = 'deck' | 'resume'

export interface UploadRule {
  label: string
  extensions: readonly string[]
  mimeTypes: readonly string[]
  maxBytes: number
  /** The name a download falls back to when the key carries none. */
  defaultFileName: string
}

export const uploadRules: Record<UploadKind, UploadRule> = {
  deck: {
    label: 'pitch deck',
    extensions: [PORTAL_PDF.extension],
    mimeTypes: [PORTAL_PDF.mimeType],
    maxBytes: PORTAL_PDF.maxBytes,
    defaultFileName: 'pitch-deck.pdf',
  },
  resume: {
    label: 'resume',
    extensions: [PORTAL_PDF.extension],
    mimeTypes: [PORTAL_PDF.mimeType],
    maxBytes: PORTAL_PDF.maxBytes,
    defaultFileName: 'resume.pdf',
  },
}

const uploadKinds = Object.keys(uploadRules) as UploadKind[]

export function isUploadKind(value: string): value is UploadKind {
  return uploadKinds.includes(value as UploadKind)
}

export type UploadProblem =
  'unknown-kind' | 'empty' | 'too-large' | 'wrong-type' | null

/** The accepted extension for a file name, or null when the name does not end in one. */
export function resolveUploadExtension(
  kind: UploadKind,
  fileName: string,
): string | null {
  const lower = fileName.toLowerCase()
  return (
    uploadRules[kind].extensions.find((extension) =>
      lower.endsWith(extension),
    ) ?? null
  )
}

/** Longest readable stem an object key carries, keeping a key short and scannable. */
const keyStemLength = 60

/**
 * The readable tail an object key gains after its identifier: the original stem reduced to
 * path-safe characters plus the extension the kind accepts. Empty when the name has no usable
 * characters left, so the key falls back to its identifier alone.
 */
export function storedFileName(fileName: string, extension: string): string {
  const stem = fileName.toLowerCase().endsWith(extension)
    ? fileName.slice(0, fileName.length - extension.length)
    : fileName
  const safe = stem
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .slice(0, keyStemLength)
    .replace(/^[._-]+|[._-]+$/g, '')
  return safe === '' ? '' : `${safe}${extension}`
}

/**
 * The readable name an object key carries, or null when the key holds its identifier alone, as
 * files stored before names were kept do.
 */
export function fileNameFromKey(key: string): string | null {
  const tail = /\/[0-9a-f-]{36}-([^/]+)$/.exec(key)
  return tail?.[1] ?? null
}

/** The name a downloaded file is saved under: the one the key carries, else the kind's default. */
export function downloadFileName(kind: UploadKind, key: string): string {
  return fileNameFromKey(key) ?? uploadRules[kind].defaultFileName
}

export function uploadProblem(
  kind: string,
  file: { name: string; size: number; type?: string | undefined },
): UploadProblem {
  if (!isUploadKind(kind)) return 'unknown-kind'
  const rule = uploadRules[kind]
  if (resolveUploadExtension(kind, file.name) === null) return 'wrong-type'
  if (
    file.type !== undefined &&
    file.type !== '' &&
    !rule.mimeTypes.includes(file.type)
  )
    return 'wrong-type'
  if (file.size === 0) return 'empty'
  if (file.size > rule.maxBytes) return 'too-large'
  return null
}

/** A demo video is a link, so two hosts are allowed: YouTube (watch, short, shorts, embed) and Google Drive files. */
export const videoLink = {
  label: 'Demo video link',
  hint: 'Paste a YouTube or Google Drive link so judges can watch it.',
} as const

const youtubeHosts = [
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'www.youtu.be',
]
const driveHosts = ['drive.google.com']

export type VideoLinkProblem = 'unsupported' | null

export function videoLinkProblem(value: string): VideoLinkProblem {
  const trimmed = value.trim()
  if (trimmed === '') return null
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return 'unsupported'
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    return 'unsupported'
  const host = url.hostname.toLowerCase()
  if (youtubeHosts.includes(host))
    return youtubeId(url) === null ? 'unsupported' : null
  if (driveHosts.includes(host))
    return driveFileId(url) === null ? 'unsupported' : null
  return 'unsupported'
}

function youtubeId(url: URL): string | null {
  if (url.hostname.toLowerCase().endsWith('youtu.be'))
    return segment(url.pathname, 0)
  const query = url.searchParams.get('v')
  if (query !== null && query !== '') return query
  const [first, second] = url.pathname.split('/').filter((part) => part !== '')
  if (first === 'shorts' || first === 'embed' || first === 'live')
    return second ?? null
  return null
}

function driveFileId(url: URL): string | null {
  const parts = url.pathname.split('/').filter((part) => part !== '')
  const marker = parts.indexOf('d')
  return marker === -1 ? null : (parts[marker + 1] ?? null)
}

function segment(pathname: string, index: number): string | null {
  return pathname.split('/').filter((part) => part !== '')[index] ?? null
}

/** The entry a team prepares. Field names match the database columns so one shape serves both sides. */
export type SubmissionDraftFields = {
  team_name: string
  project_title: string
  track_id: string
  summary: string
  repository_url: string
  demo_url: string
  website_url: string
}

export const emptySubmissionDraft: SubmissionDraftFields = {
  team_name: '',
  project_title: '',
  track_id: '',
  summary: '',
  repository_url: '',
  demo_url: '',
  website_url: '',
}

/** Hosts a team may submit its code from. */
export const repositoryHosts = [
  'github.com',
  'www.github.com',
  'gitlab.com',
  'www.gitlab.com',
  'bitbucket.org',
  'www.bitbucket.org',
] as const

export function isRepositoryUrl(value: string): boolean {
  if (!isHttpsUrl(value)) return false
  const host = new URL(value).hostname.toLowerCase()
  return (repositoryHosts as readonly string[]).includes(host)
}

export function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      url.protocol === 'https:' &&
      !!url.hostname &&
      !url.username &&
      !url.password
    )
  } catch {
    return false
  }
}

/** Drafts save with almost nothing filled in; only finalising demands the project fields. */
export function validateSubmissionDraft(
  draft: SubmissionDraftFields,
  final = false,
): string[] {
  const errors: string[] = []
  if (draft.team_name.length > 80)
    errors.push('Team name must be 80 characters or fewer.')
  if (draft.project_title.length > 120)
    errors.push('Project title must be 120 characters or fewer.')
  if (draft.summary.length > 2000)
    errors.push('Summary must be 2,000 characters or fewer.')
  if (draft.track_id && !isProblemStatementId(draft.track_id))
    errors.push('Choose one of the listed challenges.')
  for (const field of ['repository_url'] as const) {
    if (
      draft[field] &&
      (!isRepositoryUrl(draft[field]) || draft[field].length > 500)
    )
      errors.push(
        `Repository must be an HTTPS link to GitHub, GitLab or Bitbucket, of at most 500 characters, without login credentials.`,
      )
  }
  if (
    draft.demo_url &&
    (draft.demo_url.length > 500 || videoLinkProblem(draft.demo_url) !== null)
  )
    errors.push(`${videoLink.label} must be a YouTube or Google Drive link.`)
  // Any host is fine for a deployed site; the database checks the same HTTPS shape and bound.
  if (
    draft.website_url &&
    (!isHttpsUrl(draft.website_url) || draft.website_url.length > 500)
  )
    errors.push(
      'Deployed website demo URL must be an HTTPS link of at most 500 characters, without login credentials.',
    )
  if (final) {
    if (draft.team_name.trim().length < 2)
      errors.push('Enter a team name of at least 2 characters.')
    if (draft.project_title.trim().length < 3)
      errors.push('Enter a project title of at least 3 characters.')
    if (!draft.track_id) errors.push('Choose a challenge.')
    if (draft.summary.trim().length < 50)
      errors.push('Write a project summary of at least 50 characters.')
    if (!draft.repository_url) errors.push('Add your HTTPS repository link.')
    if (!draft.website_url) errors.push('Add your deployed website demo URL.')
    if (!draft.demo_url) errors.push('Add your demo video link.')
  }
  return errors
}

export type SubmissionStatus = 'draft' | 'submitted'

/** A team entry as the database row and the API both return it, so no surface needs a mapper. */
export type SubmissionFields = SubmissionDraftFields & {
  id: string
  owner_id: string
  deck_path: string | null
  status: SubmissionStatus
  version: number
  created_at: string
  updated_at: string
  submitted_at: string | null
}
