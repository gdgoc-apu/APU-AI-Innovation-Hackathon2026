import { Inject, Injectable } from '@nestjs/common'
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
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
  exists(bucket: string, key: string): Promise<boolean>
  signDownload(input: {
    bucket: string
    key: string
    expiresIn: number
    fileName: string
  }): Promise<string>
}

const uploadUrlSeconds = 15 * 60

@Injectable()
export class S3Storage implements StoragePort {
  private readonly client: S3Client

  constructor(@Inject(API_CONFIG) config: ApiConfig) {
    this.client = new S3Client({
      region: config.aws.region,
      ...(config.aws.accessKeyId !== null && config.aws.secretAccessKey !== null
        ? {
            credentials: {
              accessKeyId: config.aws.accessKeyId,
              secretAccessKey: config.aws.secretAccessKey,
            },
          }
        : {}),
    })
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

  async exists(bucket: string, key: string): Promise<boolean> {
    try {
      await this.client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: key }),
      )
      return true
    } catch {
      return false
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
