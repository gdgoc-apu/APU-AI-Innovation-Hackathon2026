import { useCallback, useEffect, useRef, useState } from 'react'
import Uppy from '@uppy/core'
import AwsS3 from '@uppy/aws-s3'
import { Dropzone, UppyContextProvider } from '@uppy/react'
import '@uppy/react/css/style.css'
import {
  fileNameFromKey,
  uploadRules,
  type UploadKind,
  type UploadRule,
} from '../../../../shared/portal/field-rules.ts'
import { describeError } from '../http'
import { removeUpload, signUpload, uploadInfo } from '../uploadApi'
import { Notice, PortalButton } from './PortalUI'

type PendingFile = { fileName: string; size: number; contentType: string }

type Uploaded = { key: string; size: number; fileId: string }

type Failure = {
  message: string
  retry:
    | { kind: 'transfer'; fileId: string }
    | { kind: 'record'; uploaded: Uploaded }
    | null
}

/** The file the card describes, whether this visit uploaded it or an earlier one did. */
type Shown = {
  /** Null for a file stored before object keys carried a name. */
  fileName: string | null
  /** Null only for a stored file whose details have not come back yet. */
  size: number | null
  /** The queued upload behind this card, so removing or replacing can drop it. */
  fileId: string | null
}

export function PortalDropzone({
  token,
  kind,
  note,
  savedKey = null,
  onUploaded,
  onRemoved,
}: {
  token: string
  kind: UploadKind
  note?: string
  savedKey?: string | null
  onUploaded: (key: string) => Promise<void> | void
  onRemoved?: () => Promise<void> | void
}) {
  const rule = uploadRules[kind]
  const [uppy, setUppy] = useState<Uppy | null>(null)
  const [percent, setPercent] = useState<number | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [uploaded, setUploaded] = useState<Uploaded | null>(null)
  const [stored, setStored] = useState<{
    name: string | null
    size: number
  } | null>(null)
  // A stored file opens the drop area only once its card's Replace is pressed.
  const [accepting, setAccepting] = useState(savedKey === null)
  const shown: Shown | null = uploaded
    ? {
        fileName: fileNameFromKey(uploaded.key),
        size: uploaded.size,
        fileId: uploaded.fileId,
      }
    : savedKey === null
      ? null
      : {
          fileName: stored?.name ?? null,
          size: stored?.size ?? null,
          fileId: null,
        }
  const record = useRef(onUploaded)
  record.current = onUploaded
  const forget = useRef(onRemoved)
  forget.current = onRemoved

  // The transfer counts as done only once the caller stores the key it was handed.
  const recordUploaded = useCallback(async (next: Uploaded) => {
    try {
      await record.current(next.key)
    } catch (error) {
      setFailure({
        message: describeError(error),
        retry: { kind: 'record', uploaded: next },
      })
      return
    }
    setFailure(null)
    setUploaded(next)
  }, [])

  // The name and size of a stored file live with the object, so they are asked for once per key.
  useEffect(() => {
    if (savedKey === null) {
      setStored(null)
      return
    }
    let live = true
    uploadInfo(token, kind, savedKey)
      .then((info) => {
        if (live) setStored(info)
      })
      .catch(() => {
        if (live) setStored(null)
      })
    return () => {
      live = false
    }
  }, [token, kind, savedKey])

  useEffect(() => {
    const pending = new Map<string, PendingFile>()
    const instance = new Uppy({
      autoProceed: true,
      allowMultipleUploads: false,
      restrictions: {
        maxNumberOfFiles: 1,
        maxFileSize: rule.maxBytes,
        allowedFileTypes: [...rule.mimeTypes],
      },
    }).use(AwsS3, {
      shouldUseMultipart: false,
      generateObjectKey: (file) => {
        const generated = `pending/${file.id ?? 'file'}`
        pending.set(generated, {
          fileName: file.name ?? `upload${rule.extensions[0] ?? ''}`,
          size: file.size ?? 0,
          contentType:
            file.type ?? rule.mimeTypes[0] ?? 'application/octet-stream',
        })
        return generated
      },
      signRequest: async (request) => {
        const meta = pending.get(request.key)
        if (!meta) throw new Error('Upload this file again from this page.')
        const signed = await signUpload(token, { kind, ...meta })
        return { url: signed.url, key: signed.key }
      },
    })

    instance.on('upload-progress', (_file, progress) => {
      setPercent(
        progress.bytesTotal
          ? Math.round((progress.bytesUploaded / progress.bytesTotal) * 100)
          : null,
      )
    })
    instance.on('upload-success', (file, response) => {
      setPercent(null)
      setAccepting(false)
      const key = (response?.body as { key?: string } | undefined)?.key
      if (!key) {
        setFailure({
          message: 'The upload finished without a file reference. Try again.',
          retry: null,
        })
        return
      }
      void recordUploaded({
        key,
        size: file?.size ?? 0,
        fileId: file?.id ?? '',
      })
    })
    instance.on('upload-error', (file, error) => {
      setPercent(null)
      setFailure({
        message: describeError(error),
        retry: file?.id ? { kind: 'transfer', fileId: file.id } : null,
      })
    })
    instance.on('restriction-failed', () => {
      setPercent(null)
      // A refusal must not hide a failure that still has an action.
      setFailure((previous) =>
        previous?.retry ? previous : { message: refusal(rule), retry: null },
      )
    })

    setUppy(instance)
    return () => {
      instance.destroy()
    }
  }, [token, kind, rule, recordUploaded])

  function retry() {
    const plan = failure?.retry
    if (!plan) return
    setFailure(null)
    if (plan.kind === 'transfer') {
      void uppy?.retryUpload(plan.fileId)
      return
    }
    void recordUploaded(plan.uploaded)
  }

  // A transfer that failed left nothing behind, so dropping the file is enough. A
  // transfer that landed but could not be recorded leaves an object to delete.
  function chooseDifferent() {
    const plan = failure?.retry
    if (!plan) return
    if (plan.kind === 'transfer') {
      uppy?.removeFile(plan.fileId)
    } else {
      uppy?.removeFile(plan.uploaded.fileId)
      void removeUpload(token, kind, plan.uploaded.key).catch(() => undefined)
    }
    setFailure(null)
    setAccepting(true)
  }

  function remove() {
    if (uploaded?.fileId) uppy?.removeFile(uploaded.fileId)
    setUploaded(null)
    setAccepting(true)
    setFailure(null)
    void Promise.resolve(forget.current?.()).catch(() => undefined)
  }

  // The card stays until a replacement lands, so a failed swap keeps it.
  function replace() {
    if (uploaded?.fileId) uppy?.removeFile(uploaded.fileId)
    setAccepting(true)
    setFailure(null)
  }

  return (
    <div className="space-y-2">
      {shown && (
        <div className="rounded-xl border border-leaf/20 bg-panel-green p-4">
          <p role="status" className="text-sm font-medium break-all text-ink">
            {shown.fileName === null
              ? `${labelOf(rule)} PDF is on file.`
              : `${shown.fileName} uploaded.`}
          </p>
          <p className="mt-1 text-sm text-ink/70">
            {shown.size === null
              ? 'Saved earlier · size unknown'
              : `${labelOf(rule)} PDF · ${describeSize(shown.size)}`}
          </p>
          {!accepting && (
            <div className="mt-3 flex flex-wrap gap-2">
              {onRemoved && (
                <PortalButton
                  type="button"
                  variant="secondary"
                  className="min-h-11"
                  onClick={remove}
                >
                  Remove
                </PortalButton>
              )}
              <PortalButton
                type="button"
                variant="secondary"
                className="min-h-11"
                onClick={replace}
              >
                Replace
              </PortalButton>
            </div>
          )}
        </div>
      )}
      {accepting && !failure?.retry && uppy && (
        <UppyContextProvider uppy={uppy}>
          <Dropzone note={note ?? refusal(rule)} />
        </UppyContextProvider>
      )}
      {percent !== null && (
        <p className="text-sm text-ink/70" role="status">
          Uploading… {percent}%
        </p>
      )}
      {failure && <Notice error>{failure.message}</Notice>}
      {failure?.retry && (
        <div className="flex flex-wrap gap-2">
          <PortalButton type="button" className="min-h-11" onClick={retry}>
            Try again
          </PortalButton>
          <PortalButton
            type="button"
            variant="secondary"
            className="min-h-11"
            onClick={chooseDifferent}
          >
            Choose a different file
          </PortalButton>
        </div>
      )}
    </div>
  )
}

function labelOf(rule: UploadRule): string {
  return rule.label.charAt(0).toUpperCase() + rule.label.slice(1)
}

function refusal(rule: UploadRule): string {
  const megabytes = Math.round(rule.maxBytes / (1024 * 1024))
  return `${labelOf(rule)} must be a PDF file of ${megabytes} MB or less.`
}

function describeSize(bytes: number): string {
  const megabytes = bytes / (1024 * 1024)
  return megabytes >= 1
    ? `${megabytes.toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`
}
