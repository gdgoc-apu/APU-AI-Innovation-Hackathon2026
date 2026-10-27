import { Inject, Injectable } from '@nestjs/common'
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { fromTemporaryCredentials } from '@aws-sdk/credential-providers'
import { API_CONFIG, type ApiConfig } from '../config'

export const STORAGE = Symbol('STORAGE')

export interface StoragePort {
  /** A one-shot URL the browser PUTs a single file to. */
  signUpload(input: {
    bucket: string
    key: string
    contentType: string
  }): Promise<string>
  deleteObject(bucket: string, key: string): Promise<void>
  /** The size of a stored object, or null when the bucket no longer holds it. */
  head(bucket: string, key: string): Promise<{ size: number } | null>
  signDownload(input: {
    bucket: string
    key: string
    expiresIn: number
    fileName: string
  }): Promise<string>
}

const uploadUrlSeconds = 15 * 60

/** HeadObject reports an absent key as a 404, which is an answer rather than an outage. */
function isMissing(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { $metadata?: { httpStatusCode?: number } }).$metadata
      ?.httpStatusCode === 404
  )
}

/**
 * Client settings for the S3 bucket. An assume-role setup supplies expiring credentials, so the
 * provider renews them instead of a fixed key pair sitting in the environment.
 */
export function s3ClientOptions(config: ApiConfig): S3ClientConfig {
  const { region, roleArn, accessKeyId, secretAccessKey } = config.aws
  const keys =
    accessKeyId !== null && secretAccessKey !== null
      ? { accessKeyId, secretAccessKey }
      : null

  const base: S3ClientConfig = {
    region,
    // Left on, the SDK signs a checksum of an empty body into a presigned PUT, so the browser's real
    // file no longer matches it.
    requestChecksumCalculation: 'WHEN_REQUIRED',
  }

  if (roleArn !== null)
    return {
      ...base,
      credentials: fromTemporaryCredentials({
        params: { RoleArn: roleArn, RoleSessionName: 'portal-api' },
        ...(keys ? { masterCredentials: keys } : {}),
      }),
    }

  return keys ? { ...base, credentials: keys } : base
}

@Injectable()
export class S3Storage implements StoragePort {
  private readonly client: S3Client

  constructor(@Inject(API_CONFIG) config: ApiConfig) {
    this.client = new S3Client(s3ClientOptions(config))
  }

  async signUpload(input: {
    bucket: string
    key: string
    contentType: string
  }): Promise<string> {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: input.bucket,
        Key: input.key,
        ContentType: input.contentType,
      }),
      { expiresIn: uploadUrlSeconds },
    )
  }

  async deleteObject(bucket: string, key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: bucket, Key: key }),
    )
  }

  async head(bucket: string, key: string): Promise<{ size: number } | null> {
    try {
      const stored = await this.client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: key }),
      )
      return { size: stored.ContentLength ?? 0 }
    } catch (error) {
      if (isMissing(error)) return null
      throw error
    }
  }

  async signDownload(input: {
    bucket: string
    key: string
    expiresIn: number
    fileName: string
  }): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: input.bucket,
        Key: input.key,
        ResponseContentDisposition: `attachment; filename="${input.fileName}"`,
      }),
      { expiresIn: input.expiresIn },
    )
  }
}
