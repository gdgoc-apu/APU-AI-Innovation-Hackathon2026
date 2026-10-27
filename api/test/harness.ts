import type { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import jwt from 'jsonwebtoken'
import { configureApp } from '../src/app'
import { AppModule } from '../src/app.module'
import { API_CONFIG, type ApiConfig } from '../src/config'
import type { Profile, ProfileInput } from '../src/profiles/profile'
import { PROFILE_STORE, type ProfileStore } from '../src/profiles/profile-store'
import { toDraftFields, type Submission } from '../src/submissions/submission'
import {
  SUBMISSION_STORE,
  SubmissionStoreError,
  type SubmissionStore,
} from '../src/submissions/submission-store'
import type { UploadKind } from '../../shared/portal/field-rules'
import { FILE_ACCESS, type FileAccess } from '../src/uploads/file-access'
import { STORAGE, type StoragePort } from '../src/uploads/s3-storage'

export const USER_ID = '11111111-1111-4111-8111-111111111111'
export const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222'
export const JWT_SECRET = 'test-only-secret-long-enough-for-hs256-signing'

export const testConfig: ApiConfig = {
  supabaseUrl: 'https://test-project.supabase.co',
  publishableKey: 'test-publishable-key',
  jwtSecret: JWT_SECRET,
  jwksUrl: null,
  allowedOrigin: 'http://localhost:4321',
  port: 0,
  redisUrl: 'redis://127.0.0.1:6379',
  aws: {
    region: 'ap-southeast-1',
    accessKeyId: 'test-access-key',
    secretAccessKey: 'test-secret-key',
    buckets: {
      deck: 'test-decks',
      resume: 'test-resumes',
      video: 'test-videos',
    },
  },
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
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(API_CONFIG)
    .useValue(testConfig)
    .overrideProvider(PROFILE_STORE)
    .useValue(store)
    .overrideProvider(STORAGE)
    .useValue(uploads.storage)
    .overrideProvider(FILE_ACCESS)
    .useValue(uploads.access)
    .overrideProvider(SUBMISSION_STORE)
    .useValue(submissions)
    .compile()
  const app = moduleRef.createNestApplication()
  configureApp(app, testConfig)
  await app.init()
  return app
}

export type MemoryStore = ProfileStore & { profiles: Map<string, Profile> }

export function memoryStore(seed: Profile[] = []): MemoryStore {
  const profiles = new Map(seed.map((profile) => [profile.userId, profile]))
  return {
    profiles,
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

/** Stands in for S3: records what was signed and which keys were completed. */
export class FakeStorage implements StoragePort {
  signed: { bucket: string; key: string; contentType: string }[] = []
  objects = new Set<string>()
  removed: { bucket: string; key: string }[] = []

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

  async exists(bucket: string, key: string): Promise<boolean> {
    return this.objects.has(`${bucket}/${key}`)
  }

  async signDownload(input: {
    bucket: string
    key: string
    expiresIn: number
    fileName: string
  }): Promise<string> {
    return `https://storage.test/download/${input.bucket}/${input.key}`
  }
}

/** Mirrors the real rule: your own prefix, or a caller the test marks as an organiser. */
export class FakeAccess implements FileAccess {
  organisers = new Set<string>()

  async mayRead(input: {
    token: string
    userId: string
    kind: UploadKind
    key: string
  }): Promise<boolean> {
    return (
      input.key.startsWith(`${input.userId}/`) ||
      this.organisers.has(input.userId)
    )
  }
}

export class MemorySubmissionStore implements SubmissionStore {
  entries = new Map<string, Submission>()
  closed = false
  private counter = 0

  async read(_token: string, userId: string): Promise<Submission | null> {
    return this.entries.get(userId) ?? null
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
        video_url: null,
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
