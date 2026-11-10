import type { INestApplication } from '@nestjs/common'
import { createHmac } from 'node:crypto'
import { join } from 'node:path'
import { Test } from '@nestjs/testing'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { configureApp } from '../src/app'
import { AppModule } from '../src/app.module'
import { API_CONFIG, type ApiConfig, type MailgunConfig } from '../src/config'
import {
  INSTITUTION_STORE,
  type InstitutionStore,
} from '../src/institutions/institutions.service'
import {
  INSTITUTION_CACHE,
  type InstitutionCache,
} from '../src/institutions/institution-cache'
import {
  ADDS_PER_MINUTE,
  INSTITUTION_ADD_LIMIT,
  type InstitutionAddLimit,
} from '../src/institutions/add-limit'
import type { Profile, ProfileInput } from '../src/profiles/profile'
import { PROFILE_STORE, type ProfileStore } from '../src/profiles/profile-store'
import { from } from 'rxjs'
import { toDraftFields, type Submission } from '../src/submissions/submission'
import {
  type FinaliseJob,
  type FinaliseQueue,
  type JobEvent,
} from '../src/submissions/finalise-queue'
import {
  SUBMISSION_STORE,
  SubmissionStoreError,
  type FinaliseContext,
  type SubmissionStore,
} from '../src/submissions/submission-store'
import {
  FINALISE_QUEUE,
  FinaliseWorker,
} from '../src/submissions/finalise-queue'
import {
  type PortalSettings,
  type PortalSettingsInput,
  type Registrations,
  type ReviewEntry,
  type ShortlistState,
} from '../src/review/review'
import {
  REVIEW_STORE,
  ReviewStoreError,
  type ReviewStore,
} from '../src/review/review-store'
import {
  ParticipantsRefusal,
  type NewTeam,
  type ParticipantFields,
  type RosterGroup,
  type RosterPage,
  type RosterQuery,
  type TeamFields,
} from '../src/review/participants'
import {
  PARTICIPANTS_STORE,
  type ParticipantsStore,
} from '../src/review/participants-store'
import { ROLES_STORE } from '../src/account/roles-store'
import {
  rankTopFive,
  type JudgeProject,
  type JudgeReview,
  type ReviewInput,
  type TopFive,
} from '../src/judge/judge'
import {
  JUDGE_STORE,
  JudgeStoreError,
  type JudgeStore,
} from '../src/judge/judge-store'
import type { UploadKind } from '../../shared/portal/field-rules'
import { FILE_ACCESS, type FileAccess } from '../src/uploads/file-access'
import { STORAGE, type StoragePort } from '../src/uploads/s3-storage'
import {
  EMAIL_SENDER,
  type EmailMessage,
  type EmailSender,
} from '../src/email/email-sender'
import {
  EMAIL_QUEUE,
  EmailWorker,
  type EmailQueue,
} from '../src/email/email-queue'
import {
  MAILGUN_CLIENT,
  MailgunEmailSender,
  type MailgunMessage,
  type MailgunMessagesClient,
} from '../src/email/mailgun-sender'

import { CallerLookupError } from '../src/supabase/caller'

export const USER_ID = '11111111-1111-4111-8111-111111111111'
export const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222'
export const PARTICIPANT = 'participant@example.edu'
export const JWT_SECRET = 'test-only-secret-long-enough-for-hs256-signing'

export const testConfig: ApiConfig = {
  supabaseUrl: 'https://test-project.supabase.co',
  publishableKey: 'test-publishable-key',
  jwtSecret: JWT_SECRET,
  jwksUrl: null,
  allowedOrigins: ['http://localhost:4321', 'http://localhost:5173'],
  port: 0,
  redisUrl: 'redis://127.0.0.1:6379',
  aws: {
    region: 'ap-southeast-1',
    roleArn: null,
    accessKeyId: 'test-access-key',
    secretAccessKey: 'test-secret-key',
    bucket: 'test-bucket',
    prefixes: {
      deck: 'decks',
      resume: 'resumes',
    },
  },
  email: {
    hookSecret: 'v1,whsec_dGVzdC1vbmx5LWhvb2stc2VjcmV0',
    templatePath: join(process.cwd(), 'supabase/templates/sign-in.html'),
    mailgun: null,
  },
}

export type { MailgunMessagesClient }

/** Signs a hook body the way Supabase's sender does, so the signature path is exercised for real. */
export function signHookHeaders(
  body: string,
  options: { id?: string; timestamp?: number; secret?: string } = {},
): Record<string, string> {
  const id = options.id ?? 'msg_0001'
  const timestamp = options.timestamp ?? Math.floor(Date.now() / 1000)
  const key = Buffer.from(
    (options.secret ?? testConfig.email.hookSecret).replace(/^v1,whsec_/, ''),
    'base64',
  )
  const signature = createHmac('sha256', key)
    .update(`${id}.${timestamp}.${body}`)
    .digest('base64')
  return {
    'webhook-id': id,
    'webhook-timestamp': String(timestamp),
    'webhook-signature': `v1,${signature}`,
  }
}

/** A sign-in payload in the shape Supabase posts to the hook. */
export function hookBody(
  overrides: {
    actionType?: string
    redirectTo?: string
    tokenHash?: string
  } = {},
): string {
  return JSON.stringify({
    user: { id: USER_ID, email: PARTICIPANT },
    email_data: {
      token: '305805',
      token_hash: overrides.tokenHash ?? 'token-hash-from-supabase',
      redirect_to: overrides.redirectTo ?? 'http://localhost:4321/portal/',
      email_action_type: overrides.actionType ?? 'magiclink',
      site_url: 'http://localhost:4321',
      token_new: '',
      token_hash_new: '',
    },
  })
}

export function postHook(
  app: INestApplication,
  body: string,
  headers: Record<string, string> | null,
) {
  const call = request(app.getHttpServer()).post('/v1/hooks/send-email')
  if (headers)
    for (const [name, value] of Object.entries(headers)) call.set(name, value)
  return call.send(body)
}

export function sessionToken(
  userId = USER_ID,
  options: jwt.SignOptions = {},
  secret = JWT_SECRET,
) {
  return jwt.sign({ email: 'leader@example.com' }, secret, {
    subject: userId,
    issuer: `${testConfig.supabaseUrl}/auth/v1`,
    audience: 'authenticated',
    expiresIn: '5m',
    algorithm: 'HS256',
    ...options,
  })
}

export async function buildApp(
  store: ProfileStore = memoryStore(),
  uploads: UploadDoubles = uploadDoubles(),
  submissions: MemorySubmissionStore = new MemorySubmissionStore(),
  queue: MemoryFinaliseQueue = new MemoryFinaliseQueue(),
  review: MemoryReviewStore = new MemoryReviewStore(),
  judge: MemoryJudgeStore = new MemoryJudgeStore(),
  email: EmailDoubles = emailDoubles(),
  participants: MemoryParticipantsStore = new MemoryParticipantsStore(),
  institutions: MemoryInstitutionStore = new MemoryInstitutionStore(),
  institutionCache: MemoryInstitutionCache = new MemoryInstitutionCache(),
  institutionAddLimit: MemoryInstitutionAddLimit = new MemoryInstitutionAddLimit(),
): Promise<INestApplication> {
  const config: ApiConfig = email.mailgun
    ? { ...testConfig, email: { ...testConfig.email, mailgun: email.mailgun } }
    : testConfig

  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_CONFIG)
    .useValue(config)
    .overrideProvider(PROFILE_STORE)
    .useValue(store)
    .overrideProvider(STORAGE)
    .useValue(uploads.storage)
    .overrideProvider(FILE_ACCESS)
    .useValue(uploads.access)
    .overrideProvider(SUBMISSION_STORE)
    .useValue(submissions)
    .overrideProvider(FINALISE_QUEUE)
    .useValue(queue)
    .overrideProvider(REVIEW_STORE)
    .useValue(review)
    .overrideProvider(PARTICIPANTS_STORE)
    .useValue(participants)
    .overrideProvider(INSTITUTION_STORE)
    .useValue(institutions)
    .overrideProvider(INSTITUTION_CACHE)
    .useValue(institutionCache)
    .overrideProvider(INSTITUTION_ADD_LIMIT)
    .useValue(institutionAddLimit)
    .overrideProvider(JUDGE_STORE)
    .useValue(judge)
    // Roles are read from the same doubles the review and judge stores use, so a test marks a
    // user once and both the role answer and the store guards agree.
    .overrideProvider(ROLES_STORE)
    .useValue({
      read: async (_token: string, userId: string) => ({
        organizer: review.organiserIds.has(userId),
        judge: judge.judgeIds.has(userId),
      }),
    })
    .overrideProvider(MAILGUN_CLIENT)
    .useValue(email.provider)
    .overrideProvider(EMAIL_QUEUE)
    .useValue(email.queue)

  // With a provider configured the real sender runs, so the fake only stands in for log-only mode.
  if (!email.mailgun)
    builder.overrideProvider(EMAIL_SENDER).useValue(email.sender)

  const moduleRef = await builder
    .overrideProvider(FinaliseWorker)
    .useValue({ start() {} })
    .overrideProvider(EmailWorker)
    .useValue({ start() {}, deliver: async () => {} })
    .compile()
  const app = moduleRef.createNestApplication({ rawBody: true })
  configureApp(app, config)
  await app.init()
  return app
}

/** The spelling rule the database folds on, so a double answers the way the database does. */
function foldInstitution(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

/** The catalogue a test hands the API, in the order it should come back. */
export class MemoryInstitutionStore implements InstitutionStore {
  /** The names a test added, in the order they landed. */
  readonly added: string[] = []
  /** How many times the database was asked for the list, so a test can see the cache answer. */
  reads = 0
  private names: string[]

  constructor(names: string[] = defaultInstitutionNames) {
    this.names = [...names]
  }

  async list(): Promise<string[]> {
    this.reads += 1
    return [...this.names].sort((left, right) =>
      left.localeCompare(right, 'en'),
    )
  }

  async has(...[, name]: [token: string, name: string]): Promise<boolean> {
    return this.names.includes(name)
  }

  async add(...[, name]: [token: string, name: string]): Promise<string> {
    const folded = foldInstitution(name)
    const existing = this.names.find(
      (entry) => foldInstitution(entry) === folded,
    )
    if (existing !== undefined) return existing
    const normalised = name.trim().replace(/\s+/g, ' ')
    this.names = [...this.names, normalised].sort((left, right) =>
      left.localeCompare(right, 'en'),
    )
    this.added.push(normalised)
    return normalised
  }
}

/** The catalogue cache a test hands the API, standing in for the Redis key. */
export class MemoryInstitutionCache implements InstitutionCache {
  /** What is stored, as the key would hold it. */
  names: string[] | null = null
  /** How many times the list was dropped, so a test can see an add clear it. */
  clears = 0

  async read(): Promise<string[] | null> {
    return this.names === null ? null : [...this.names]
  }

  async write(names: string[]): Promise<void> {
    this.names = [...names]
  }

  async clear(): Promise<void> {
    this.names = null
    this.clears += 1
  }
}

/** The per-user add limit a test hands the API, as one minute that never ends. */
export class MemoryInstitutionAddLimit implements InstitutionAddLimit {
  private readonly counts = new Map<string, number>()

  async take(userId: string): Promise<boolean> {
    const count = (this.counts.get(userId) ?? 0) + 1
    this.counts.set(userId, count)
    return count <= ADDS_PER_MINUTE
  }
}

const defaultInstitutionNames = [
  'AIMST University',
  'Asia Pacific University of Technology & Innovation (APU)',
  'Sunway University',
  'Universiti Malaya (UM)',
]

export type MemoryStore = ProfileStore & {
  profiles: Map<string, Profile>
  /** The user ids a test places on a team. */
  teams: Set<string>
}

export function memoryStore(seed: Profile[] = []): MemoryStore {
  const profiles = new Map(seed.map((profile) => [profile.userId, profile]))
  const teams = new Set<string>()
  return {
    profiles,
    teams,
    async hasTeam(...[, userId]: [token: string, userId: string]) {
      return teams.has(userId)
    },
    async read(_token, userId) {
      return profiles.get(userId) ?? null
    },
    async save(_token, userId, input: ProfileInput) {
      const now = new Date().toISOString()
      const existing = profiles.get(userId)
      const profile: Profile = {
        userId,
        icName: input.icName.trim(),
        university: input.university.trim(),
        course: input.course.trim(),
        studyYear: input.studyYear,
        whatsapp: input.whatsapp.trim(),
        resumePath:
          input.resumePath === undefined
            ? (existing?.resumePath ?? null)
            : input.resumePath,
        consentedAt: existing?.consentedAt ?? now,
        updatedAt: now,
      }
      profiles.set(userId, profile)
      return profile
    },
  }
}

export type UploadDoubles = {
  storage: FakeStorage
  access: FakeAccess
}

export function uploadDoubles(): UploadDoubles {
  return { storage: new FakeStorage(), access: new FakeAccess() }
}

export type EmailDoubles = {
  sender: FakeEmailSender
  provider: FakeMailgunClient
  queue: FakeEmailQueue
  /** Set to exercise the provider path; null keeps delivery on the stand-in log-only sender. */
  mailgun: MailgunConfig | null
}

export function emailDoubles(
  options: { mailgun?: MailgunConfig } = {},
): EmailDoubles {
  const mailgun = options.mailgun ?? null
  const sender = new FakeEmailSender()
  const provider = new FakeMailgunClient()
  return {
    sender,
    provider,
    queue: new FakeEmailQueue(
      mailgun ? new MailgunEmailSender(mailgun, provider) : sender,
    ),
    mailgun,
  }
}

/** Stands in for the queue: records each delivery, then hands it to whichever sender would run. */
export class FakeEmailQueue implements EmailQueue {
  delivered: EmailMessage[] = []
  /** Set to make delivery fail the way an exhausted job would. */
  failure: Error | null = null

  constructor(private readonly sink: EmailSender) {}

  async deliver(message: EmailMessage): Promise<void> {
    this.delivered.push(message)
    if (this.failure) throw this.failure
    await this.sink.send(message)
  }
}

export type SentMessage = {
  domain: string
  message: MailgunMessage
}

/** Stands in for the official Mailgun client: records each send and answers however the test says. */
export class FakeMailgunClient implements MailgunMessagesClient {
  created: SentMessage[] = []
  answer: (
    sent: SentMessage,
  ) => Promise<{ status: number }> | { status: number } = () => ({
    status: 200,
  })

  messages = {
    create: async (domain: string, message: MailgunMessage) => {
      const sent: SentMessage = { domain, message }
      this.created.push(sent)
      return this.answer(sent)
    },
  }
}

/** Records what the hook tried to deliver; a set failure stands in for a provider that refuses. */
export class FakeEmailSender implements EmailSender {
  sent: EmailMessage[] = []
  failure: string | null = null

  async send(message: EmailMessage): Promise<void> {
    if (this.failure) throw new Error(this.failure)
    this.sent.push(message)
  }
}

/** Stands in for S3: records what was signed and which keys were completed. */
export class FakeStorage implements StoragePort {
  signed: { bucket: string; key: string; contentType: string }[] = []
  objects = new Set<string>()
  /** Byte counts the bucket reports for objects a test has stored, keyed `bucket/key`. */
  sizes = new Map<string, number>()
  removed: { bucket: string; key: string }[] = []
  downloads: { bucket: string; key: string; fileName: string }[] = []

  async signUpload(input: {
    bucket: string
    key: string
    contentType: string
  }): Promise<string> {
    this.signed.push(input)
    this.objects.add(`${input.bucket}/${input.key}`)
    return `https://storage.test/upload/${input.bucket}/${input.key}`
  }

  async deleteObject(bucket: string, key: string): Promise<void> {
    this.objects.delete(`${bucket}/${key}`)
    this.removed.push({ bucket, key })
  }

  async head(bucket: string, key: string): Promise<{ size: number } | null> {
    const stored = `${bucket}/${key}`
    if (!this.objects.has(stored)) return null
    return { size: this.sizes.get(stored) ?? 0 }
  }

  async signDownload(input: {
    bucket: string
    key: string
    expiresIn: number
    fileName: string
  }): Promise<string> {
    this.downloads.push({
      bucket: input.bucket,
      key: input.key,
      fileName: input.fileName,
    })
    return `https://storage.test/download/${input.bucket}/${input.key}`
  }
}

/** Mirrors the real rule: your own prefix, or a caller the test marks as an organiser or a submitted deck. */
export class FakeAccess implements FileAccess {
  organisers = new Set<string>()
  submittedDecks = new Set<string>()
  /** Whether the caller leads their team, which is who may be signed a deck target. */
  leader = true
  /** Set to make the lookup itself fail, as a database outage would. */
  failure: string | null = null

  async mayRead(input: {
    token: string
    userId: string
    kind: UploadKind
    key: string
  }): Promise<boolean> {
    if (this.failure !== null) throw new CallerLookupError(this.failure)
    if (input.key.startsWith(`${input.userId}/`)) return true
    if (this.organisers.has(input.userId)) return true
    return input.kind === 'deck' && this.submittedDecks.has(input.key)
  }

  async leadsTeam(): Promise<boolean> {
    if (this.failure !== null) throw new CallerLookupError(this.failure)
    return this.leader
  }
}

export class MemorySubmissionStore implements SubmissionStore {
  entries = new Map<string, Submission>()
  closed = false
  memberCount = 2
  leader = true
  private counter = 0

  async read(_token: string, userId: string): Promise<Submission | null> {
    return this.entries.get(userId) ?? null
  }

  async attachDeck(
    _token: string,
    userId: string,
    key: string,
  ): Promise<Submission | null> {
    if (!this.leader) return null
    const existing = this.entries.get(userId)
    if (existing?.status === 'submitted') return null
    const stamp = new Date().toISOString()
    if (existing) {
      const updated: Submission = {
        ...existing,
        deck_path: key,
        updated_at: stamp,
      }
      this.entries.set(userId, updated)
      return updated
    }
    this.counter += 1
    const created: Submission = {
      id: `submission-${this.counter}`,
      owner_id: userId,
      ...toDraftFields({}),
      deck_path: key,
      status: 'draft',
      version: 1,
      created_at: stamp,
      updated_at: stamp,
      submitted_at: null,
    }
    this.entries.set(userId, created)
    return created
  }

  async finaliseContext(
    _token: string,
    userId: string,
  ): Promise<FinaliseContext> {
    const entry = this.entries.get(userId) ?? null
    return {
      isLeader: this.leader,
      memberCount: this.memberCount,
      hasDeck: !!entry?.deck_path,
      status: entry?.status ?? null,
      version: entry?.version ?? null,
    }
  }

  async markSubmitted(
    _token: string,
    userId: string,
    version: number | null,
  ): Promise<void> {
    const entry = this.entries.get(userId)
    if (!entry || entry.version !== version)
      throw new SubmissionStoreError(
        'conflict',
        'This entry changed before it could be locked. Reload and try again.',
      )
    this.entries.set(userId, {
      ...entry,
      status: 'submitted',
      version: entry.version + 1,
      submitted_at: new Date().toISOString(),
    })
  }

  async save(
    _token: string,
    userId: string,
    draft: ReturnType<typeof toDraftFields>,
    version: number | null,
  ): Promise<Submission> {
    if (this.closed)
      throw new SubmissionStoreError(
        'closed',
        'Submissions are closed, so this change was not saved.',
      )
    const existing = this.entries.get(userId)
    if (existing?.status === 'submitted')
      throw new SubmissionStoreError(
        'locked',
        'This entry is already submitted, so it can no longer be changed.',
      )
    const stamp = new Date().toISOString()
    if (version === null) {
      if (existing)
        throw new SubmissionStoreError(
          'conflict',
          'This team already has an entry. Refresh the portal to see it.',
        )
      this.counter += 1
      const created: Submission = {
        id: `submission-${this.counter}`,
        owner_id: userId,
        ...draft,
        deck_path: null,
        status: 'draft',
        version: 1,
        created_at: stamp,
        updated_at: stamp,
        submitted_at: null,
      }
      this.entries.set(userId, created)
      return created
    }
    if (!existing || existing.version !== version)
      throw new SubmissionStoreError(
        'conflict',
        'This entry changed in another tab. Reload your saved draft before trying again.',
      )
    const updated: Submission = {
      ...existing,
      ...draft,
      version: existing.version + 1,
      updated_at: stamp,
    }
    this.entries.set(userId, updated)
    return updated
  }
}

export class MemoryFinaliseQueue implements FinaliseQueue {
  jobs = new Map<string, FinaliseJob>()
  emitted: JobEvent[] = []
  private counter = 0

  async add(job: FinaliseJob): Promise<string> {
    this.counter += 1
    const id = `job-${this.counter}`
    this.jobs.set(id, job)
    return id
  }

  async ownerOf(jobId: string): Promise<string | null> {
    return this.jobs.get(jobId)?.userId ?? null
  }

  events() {
    return from(this.emitted)
  }
}

export class MemoryReviewStore implements ReviewStore {
  organiserIds = new Set<string>([USER_ID])
  entryRows: ReviewEntry[] = []
  registrationsData: Registrations = { teams: [], withoutTeam: [] }
  organizerData: PortalSettingsInput = {
    submissionsOpen: true,
    deadline: null,
    autoShortlist: { enabled: true, threshold: 9 },
  }
  minimumScores = 2
  shortlistRows = new Map<string, ShortlistState>()

  private assertOrganiser(userId: string): void {
    if (!this.organiserIds.has(userId))
      throw new ReviewStoreError(
        'not_organizer',
        'Only organisers can review registrations.',
      )
  }

  async entries(
    _token: string,
    userId: string,
    filter: { status: string | null; limit: number; offset: number },
  ) {
    this.assertOrganiser(userId)
    const matching = this.entryRows.filter(
      (entry) =>
        filter.status === null || entry.submission.status === filter.status,
    )
    return {
      entries: matching
        .slice(filter.offset, filter.offset + filter.limit)
        .map((entry) => ({
          ...entry,
          shortlist:
            this.shortlistRows.get(entry.submission.id) ?? entry.shortlist,
        })),
      total: matching.length,
    }
  }

  async registrations(_token: string, userId: string): Promise<Registrations> {
    this.assertOrganiser(userId)
    return this.registrationsData
  }

  async settings(_token: string, userId: string): Promise<PortalSettings> {
    this.assertOrganiser(userId)
    return this.servedSettings()
  }

  async setSettings(
    _token: string,
    userId: string,
    settings: PortalSettingsInput,
  ): Promise<PortalSettings> {
    this.assertOrganiser(userId)
    this.organizerData = settings
    return this.servedSettings()
  }

  async shortlist(
    _token: string,
    userId: string,
    submissionId: string,
  ): Promise<ShortlistState | null> {
    this.assertOrganiser(userId)
    if (!this.submittedEntry(submissionId)) return null
    const existing = this.shortlistRows.get(submissionId)
    if (existing) return existing
    const added: ShortlistState = {
      source: 'organiser',
      at: new Date().toISOString(),
    }
    this.shortlistRows.set(submissionId, added)
    return added
  }

  async removeShortlist(
    _token: string,
    userId: string,
    submissionId: string,
  ): Promise<boolean> {
    this.assertOrganiser(userId)
    if (!this.submittedEntry(submissionId)) return false
    this.shortlistRows.delete(submissionId)
    return true
  }

  private submittedEntry(submissionId: string): boolean {
    return this.entryRows.some(
      (row) =>
        row.submission.id === submissionId &&
        row.submission.status === 'submitted',
    )
  }

  private servedSettings(): PortalSettings {
    return {
      ...this.organizerData,
      autoShortlist: {
        ...this.organizerData.autoShortlist,
        minimumScores: this.minimumScores,
      },
    }
  }
}

export class MemoryJudgeStore implements JudgeStore {
  judgeIds = new Set<string>([USER_ID])
  organiserIds = new Set<string>()
  projectRows: JudgeProject[] = []
  reviewRows: JudgeReview[] = []
  teamLeader: string | null = null

  private assertJudge(userId: string): void {
    if (!this.judgeIds.has(userId))
      throw new JudgeStoreError(
        'not_judge',
        'Only judges can open the judging workspace.',
      )
  }

  private assertCommenter(userId: string): void {
    if (!this.judgeIds.has(userId) && !this.organiserIds.has(userId))
      throw new JudgeStoreError(
        'not_allowed',
        'Only judges and organisers can review an entry.',
      )
  }

  /** Every stored entry with the caller's own review attached, in the order it serves. */
  private withMyReview(userId: string): JudgeProject[] {
    return this.projectRows.map((project) => ({
      ...project,
      myReview:
        this.reviewRows.find(
          (review) =>
            review.submissionId === project.submission.id &&
            review.authorId === userId,
        ) ?? null,
    }))
  }

  async projects(_token: string, userId: string): Promise<JudgeProject[]> {
    this.assertJudge(userId)
    return this.withMyReview(userId).filter(
      (project) => project.shortlist !== null,
    )
  }

  async topFive(_token: string, userId: string): Promise<TopFive> {
    this.assertCommenter(userId)
    return rankTopFive(this.withMyReview(userId))
  }

  async reviews(_token: string, userId: string): Promise<JudgeReview[]> {
    if (this.organiserIds.has(userId)) return this.reviewRows
    return this.reviewRows.filter((review) => review.authorId === userId)
  }

  async save(
    _token: string,
    userId: string,
    submissionId: string,
    input: ReviewInput,
  ): Promise<JudgeReview> {
    this.assertCommenter(userId)
    const review: JudgeReview = {
      submissionId,
      authorId: userId,
      body: input.body,
      score: input.score,
      updatedAt: new Date().toISOString(),
    }
    this.reviewRows = this.reviewRows.filter(
      (row) => !(row.submissionId === submissionId && row.authorId === userId),
    )
    this.reviewRows.push(review)
    return review
  }

  async ownTeamLeader(): Promise<string | null> {
    return this.teamLeader
  }

  async owner(_token: string, submissionId: string): Promise<string | null> {
    return (
      this.projectRows.find((project) => project.submission.id === submissionId)
        ?.submission.owner_id ?? null
    )
  }
}

export type ParticipantCall = { action: string; args: unknown[] }

/**
 * Stands in for the organiser administration schema: groups, filters and pages the roster the way
 * the database function does, records every write, and fails on demand so refusals can be mapped.
 */
export class MemoryParticipantsStore implements ParticipantsStore {
  organiserIds = new Set<string>([USER_ID])
  groups: RosterGroup[] = []
  calls: ParticipantCall[] = []
  /** Keyed by store method, so a test names the action it expects to be turned away. */
  refusals = new Map<string, ParticipantsRefusal>()

  refuse(action: string, refusal: ParticipantsRefusal): void {
    this.refusals.set(action, refusal)
  }

  private assertOrganiser(userId: string): void {
    if (!this.organiserIds.has(userId))
      throw new ParticipantsRefusal(
        'not_organizer',
        'not_organizer',
        'Only organisers can manage registrations.',
      )
  }

  private record(action: string, args: unknown[]): void {
    this.calls.push({ action, args })
    const refusal = this.refusals.get(action)
    if (refusal) throw refusal
  }

  async roster(
    _token: string,
    userId: string,
    query: RosterQuery,
  ): Promise<RosterPage> {
    this.assertOrganiser(userId)
    this.record('roster', [query])
    const term = query.query.trim().toLowerCase()
    const matches = (group: RosterGroup) =>
      term === '' ||
      group.teamName.toLowerCase().includes(term) ||
      group.members.some((member) =>
        [
          member.icName,
          member.university,
          member.course,
          member.whatsapp,
          member.email ?? '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(term.replace('+', '')),
      )
    const filtered = this.groups.filter(matches)
    const page = filtered.slice(query.offset, query.offset + query.limit)
    return {
      groups: page.map((group) =>
        group.teamId === null
          ? {
              ...group,
              members: group.members.slice(
                query.memberOffset,
                query.memberOffset + query.memberLimit,
              ),
            }
          : group,
      ),
      totalGroups: filtered.length,
      totalTeams: filtered.filter((group) => group.teamId !== null).length,
      totalMembers: filtered.reduce(
        (total, group) => total + group.memberCount,
        0,
      ),
      withoutTeamTotal:
        filtered.find((group) => group.teamId === null)?.memberCount ?? 0,
    }
  }

  async updateProfile(
    _token: string,
    userId: string,
    participantId: string,
    fields: ParticipantFields,
  ): Promise<void> {
    this.assertOrganiser(userId)
    this.record('updateProfile', [participantId, fields])
  }

  async deleteProfile(
    _token: string,
    userId: string,
    participantId: string,
  ): Promise<void> {
    this.assertOrganiser(userId)
    this.record('deleteProfile', [participantId])
  }

  async createTeam(
    _token: string,
    userId: string,
    team: NewTeam,
  ): Promise<void> {
    this.assertOrganiser(userId)
    this.record('createTeam', [team])
  }

  async updateTeam(
    _token: string,
    userId: string,
    teamId: string,
    fields: TeamFields,
  ): Promise<void> {
    this.assertOrganiser(userId)
    this.record('updateTeam', [teamId, fields])
  }

  async deleteTeam(
    _token: string,
    userId: string,
    teamId: string,
  ): Promise<void> {
    this.assertOrganiser(userId)
    this.record('deleteTeam', [teamId])
  }

  async setMemberTeam(
    _token: string,
    userId: string,
    teamId: string,
    participantId: string,
    teamMax: number,
  ): Promise<void> {
    this.assertOrganiser(userId)
    this.record('setMemberTeam', [teamId, participantId, teamMax])
  }

  async removeMember(
    _token: string,
    userId: string,
    teamId: string,
    participantId: string,
  ): Promise<void> {
    this.assertOrganiser(userId)
    this.record('removeMember', [teamId, participantId])
  }

  async setTeamLeader(
    _token: string,
    userId: string,
    teamId: string,
    participantId: string,
  ): Promise<void> {
    this.assertOrganiser(userId)
    this.record('setTeamLeader', [teamId, participantId])
  }

  async discardEntry(
    _token: string,
    userId: string,
    teamId: string,
  ): Promise<void> {
    this.assertOrganiser(userId)
    this.record('discardEntry', [teamId])
  }
}
