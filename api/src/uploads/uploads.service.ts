import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { API_CONFIG, type ApiConfig } from '../config'
import {
  isUploadKind,
  resolveUploadExtension,
  uploadProblem,
  uploadRules,
  type UploadKind,
  type UploadProblem,
} from '../../../shared/portal/field-rules'
import { STORAGE, type StoragePort } from './s3-storage'
import { FILE_ACCESS, type FileAccess } from './file-access'

const downloadSeconds = 5 * 60

@Injectable()
export class UploadsService {
  constructor(
    @Inject(API_CONFIG) private readonly config: ApiConfig,
    @Inject(STORAGE) private readonly storage: StoragePort,
    @Inject(FILE_ACCESS) private readonly access: FileAccess,
  ) {}

  /** Mints a one-shot PUT URL for a file the caller is about to upload under their own prefix. */
  async sign(
    input: unknown,
    userId: string,
  ): Promise<{ key: string; url: string }> {
    const body = asObject(input)
    const kind = typeof body.kind === 'string' ? body.kind : ''
    const fileName = typeof body.fileName === 'string' ? body.fileName : ''
    const contentType =
      typeof body.contentType === 'string' ? body.contentType : ''
    const size =
      typeof body.size === 'number' && Number.isFinite(body.size)
        ? body.size
        : 0

    const problem = uploadProblem(kind, {
      name: fileName,
      size,
      type: contentType,
    })
    if (!isUploadKind(kind) || problem !== null) throw refusal(kind, problem)

    const extension = resolveUploadExtension(kind, fileName) ?? ''
    const key = `${userId}/${randomUUID()}${extension}`
    const url = await this.storage.signUpload({
      bucket: this.bucketFor(kind),
      key,
      contentType: uploadRules[kind].mimeTypes[0] ?? 'application/octet-stream',
    })
    return { key, url }
  }

  async download(
    input: unknown,
    userId: string,
    token: string,
  ): Promise<{ url: string }> {
    const body = asObject(input)
    const kind = typeof body.kind === 'string' ? body.kind : ''
    const key = typeof body.key === 'string' ? body.key : ''
    if (!isUploadKind(kind) || resolveUploadExtension(kind, key) === null)
      throw new NotFoundException({
        code: 'not_found',
        message: 'That file is not available.',
      })
    if (!(await this.access.mayRead({ token, userId, kind, key })))
      throw new ForbiddenException({
        code: 'forbidden',
        message: 'You do not have access to that file.',
      })
    return {
      url: await this.storage.signDownload({
        bucket: this.bucketFor(kind),
        key,
        expiresIn: downloadSeconds,
        fileName: kind === 'deck' ? 'pitch-deck.pdf' : 'resume.pdf',
      }),
    }
  }

  /** Deletes one of the caller's own files, so a replaced file does not linger. */
  async remove(input: unknown, userId: string): Promise<void> {
    const body = asObject(input)
    const kind = typeof body.kind === 'string' ? body.kind : ''
    const key = typeof body.key === 'string' ? body.key : ''
    if (
      !isUploadKind(kind) ||
      !key.startsWith(`${userId}/`) ||
      resolveUploadExtension(kind, key) === null
    )
      throw new ForbiddenException({
        code: 'forbidden',
        message: 'You can only remove your own files.',
      })
    await this.storage.deleteObject(this.bucketFor(kind), key)
  }

  private bucketFor(kind: UploadKind): string {
    return kind === 'deck'
      ? this.config.aws.buckets.deck
      : this.config.aws.buckets.resume
  }
}

function asObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function refusal(kind: string, problem: UploadProblem): Error {
  if (!isUploadKind(kind))
    return new UnprocessableEntityException({
      code: 'invalid_upload',
      message: 'Choose a pitch deck or a resume.',
    })
  const rule = uploadRules[kind]
  const label = rule.label.charAt(0).toUpperCase() + rule.label.slice(1)
  const message =
    problem === 'too-large'
      ? `${label} must be ${megabytes(rule.maxBytes)} or smaller.`
      : problem === 'empty'
        ? `${label} cannot be empty.`
        : `${label} must be ${rule.mimeTypes.join(' or ')}.`
  return new UnprocessableEntityException({ code: 'invalid_upload', message })
}

function megabytes(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`
}
