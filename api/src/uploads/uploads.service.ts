import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { API_CONFIG, type ApiConfig } from '../config'
import { asObject } from '../http/body'
import { CallerLookupError } from '../supabase/caller'
import {
  downloadFileName,
  fileNameFromKey,
  isUploadKind,
  resolveUploadExtension,
  storedFileName,
  uploadProblem,
  uploadRules,
  type UploadKind,
  type UploadProblem,
} from '../../../shared/portal/field-rules'
import { STORAGE, type StoragePort } from './s3-storage'
import { objectKey } from './object-key'
import { FILE_ACCESS, type FileAccess } from './file-access'
import { DECK_LEADER_REFUSAL } from '../submissions/submission'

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
    token: string,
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
    // The deck is stored on the leader's row under the leader's prefix, so anyone else would
    // only upload an object that could never be recorded.
    if (
      kind === 'deck' &&
      !(await this.checked(() => this.access.leadsTeam(token, userId)))
    )
      throw new ForbiddenException({
        code: 'not_leader',
        message: DECK_LEADER_REFUSAL,
      })

    const extension = resolveUploadExtension(kind, fileName) ?? ''
    // The original name rides along in the key, so a stored file can be named again on a later
    // visit without a second table to keep in step.
    const named = storedFileName(fileName, extension)
    const key = `${userId}/${randomUUID()}${named === '' ? extension : `-${named}`}`
    const url = await this.storage.signUpload({
      bucket: this.config.aws.bucket,
      key: this.objectKey(kind, key),
      contentType: uploadRules[kind].mimeTypes[0] ?? 'application/octet-stream',
    })
    return { key, url }
  }

  async download(
    input: unknown,
    userId: string,
    token: string,
  ): Promise<{ url: string; name: string }> {
    const { kind, key } = await this.readable(input, userId, token)
    const name = downloadFileName(kind, key)
    return {
      name,
      url: await this.storage.signDownload({
        bucket: this.config.aws.bucket,
        key: this.objectKey(kind, key),
        expiresIn: downloadSeconds,
        fileName: name,
      }),
    }
  }

  /** The name and size a stored file has now, so a later visit can name it again. */
  async info(
    input: unknown,
    userId: string,
    token: string,
  ): Promise<{ name: string | null; size: number }> {
    const { kind, key } = await this.readable(input, userId, token)
    const stored = await this.storage.head(
      this.config.aws.bucket,
      this.objectKey(kind, key),
    )
    if (stored === null)
      throw new NotFoundException({
        code: 'not_found',
        message: 'That file is not available.',
      })
    return { name: fileNameFromKey(key), size: stored.size }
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
    await this.storage.deleteObject(
      this.config.aws.bucket,
      this.objectKey(kind, key),
    )
  }

  /** The bucket path for a stored file, which callers and the database name by key alone. */
  private objectKey(kind: UploadKind, key: string): string {
    return objectKey(kind, key, this.config.aws.prefixes)
  }

  /** The kind and key of a file the caller may read, refused the same way for every file action. */
  private async readable(
    input: unknown,
    userId: string,
    token: string,
  ): Promise<{ kind: UploadKind; key: string }> {
    const body = asObject(input)
    const kind = typeof body.kind === 'string' ? body.kind : ''
    const key = typeof body.key === 'string' ? body.key : ''
    if (!isUploadKind(kind) || resolveUploadExtension(kind, key) === null)
      throw new NotFoundException({
        code: 'not_found',
        message: 'That file is not available.',
      })
    if (
      !(await this.checked(() =>
        this.access.mayRead({ token, userId, kind, key }),
      ))
    )
      throw new ForbiddenException({
        code: 'forbidden',
        message: 'You do not have access to that file.',
      })
    return { kind, key }
  }

  /** A lookup the caller's own rows answer; an outage is reported, never read as "no". */
  private async checked<T>(lookup: () => Promise<T>): Promise<T> {
    try {
      return await lookup()
    } catch (error) {
      if (!(error instanceof CallerLookupError)) throw error
      throw new ServiceUnavailableException({
        code: 'unavailable',
        message: 'Access to that file could not be checked. Try again.',
      })
    }
  }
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
