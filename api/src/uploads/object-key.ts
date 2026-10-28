import type { UploadKind } from '../../../shared/portal/field-rules'

/** Where a stored file path lives in the bucket: the kind's prefix plus the path the database holds. */
export function objectKey(
  kind: UploadKind,
  path: string,
  prefixes: Record<UploadKind, string>,
): string {
  return `${prefixes[kind]}/${path}`
}
