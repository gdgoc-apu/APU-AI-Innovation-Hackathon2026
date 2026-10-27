import type { UploadKind } from '../../../shared/portal/field-rules.ts'
import { portalRequest } from './http'

export type SignedUpload = { key: string; url: string }

/** Asks the API for a one-shot PUT target under the caller's own prefix. */
export function signUpload(
  token: string,
  input: {
    kind: UploadKind
    fileName: string
    size: number
    contentType: string
  },
): Promise<SignedUpload> {
  return portalRequest<SignedUpload>('/v1/uploads/sign', token, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

/** A short-lived read URL the API only issues to someone allowed to see the file. */
export function downloadUrl(
  token: string,
  kind: UploadKind,
  key: string,
): Promise<{ url: string }> {
  return portalRequest<{ url: string }>('/v1/uploads/download', token, {
    method: 'POST',
    body: JSON.stringify({ kind, key }),
  })
}

/** Removes one of the caller's own uploads after it has been replaced. */
export function removeUpload(
  token: string,
  kind: UploadKind,
  key: string,
): Promise<void> {
  return portalRequest<void>('/v1/uploads/remove', token, {
    method: 'POST',
    body: JSON.stringify({ kind, key }),
  })
}
