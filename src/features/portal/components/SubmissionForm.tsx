import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import type { PortalClient } from '../client'
import type { PortalSettings, Submission, SubmissionDraft } from '../types'
import { finalizeSubmission, portalError, saveDraft, uploadDeck } from '../api'
import {
  emptyDraft,
  formatDeadline,
  isAccepting,
  trackOptions,
  validateDraft,
} from '../validation'
import { DeckDownload } from './DeckDownload'
import { inputStyle, Notice, PortalButton } from './PortalUI'

function draftFrom(entry: Submission | null): SubmissionDraft {
  return entry
    ? {
        team_name: entry.team_name,
        project_title: entry.project_title,
        track_id: entry.track_id,
        summary: entry.summary,
        repository_url: entry.repository_url,
        demo_url: entry.demo_url,
      }
    : { ...emptyDraft }
}

export function SubmissionForm({
  client,
  userId,
  initialEntry,
  settings,
  onDirtyChange,
}: {
  client: PortalClient
  userId: string
  initialEntry: Submission | null
  settings: PortalSettings
  onDirtyChange: (dirty: boolean) => void
}) {
  const [saved, setSaved] = useState(initialEntry)
  const [draft, setDraft] = useState(() => draftFrom(initialEntry))
  const [file, setFile] = useState<File | null>(null)
  const [phase, setPhase] = useState<
    'saving' | 'uploading' | 'submitting' | null
  >(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [now, setNow] = useState(Date.now())
  const fileInput = useRef<HTMLInputElement>(null)
  const unsaved =
    !!file || JSON.stringify(draft) !== JSON.stringify(draftFrom(saved))
  const finalized = saved?.status === 'submitted'
  const editable = !finalized && isAccepting(settings, now)

  useEffect(() => {
    onDirtyChange(unsaved)
    return () => onDirtyChange(false)
  }, [unsaved, onDirtyChange])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  function change(field: keyof SubmissionDraft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }))
    setNotice('')
  }

  async function persist(final: boolean) {
    setError('')
    setNotice('')
    const errors = validateDraft(draft, final)
    if (final && !file && !saved?.deck_path)
      errors.push('Upload your PDF pitch deck.')
    if (errors.length) {
      setError(errors.join(' '))
      return
    }
    if (
      final &&
      !window.confirm(
        'Submit your final entry? Your project details and pitch deck will be locked and cannot be edited.',
      )
    )
      return
    setPhase('saving')
    try {
      let entry = await saveDraft(client, userId, draft, saved)
      setSaved(entry)
      if (file) {
        setPhase('uploading')
        entry = await uploadDeck(client, entry, file)
        setSaved(entry)
        setFile(null)
        if (fileInput.current) fileInput.current.value = ''
      }
      if (final) {
        setPhase('submitting')
        entry = await finalizeSubmission(client, entry)
        setSaved(entry)
        setNotice('Your final entry has been submitted successfully.')
      } else {
        setNotice(
          'Draft saved. You can return and continue editing before the deadline.',
        )
      }
    } catch (error) {
      setError(
        `${final ? 'Your final entry was not submitted. ' : ''}${portalError(error)} Any completed draft save has been kept.`,
      )
    } finally {
      setPhase(null)
    }
  }

  function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    void persist(false)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl bg-panel-blue p-5">
        <div>
          <p className="font-semibold">
            {finalized ? 'Final entry submitted' : 'Your team’s entry'}
          </p>
          <p className="mt-1 text-sm text-ink/70">
            Deadline: {formatDeadline(settings.deadline)}
          </p>
        </div>
        <span className="rounded-full border border-ink/20 bg-white px-3 py-1 text-xs font-medium">
          {finalized
            ? 'Submitted & locked'
            : unsaved
              ? 'Unsaved changes'
              : saved
                ? 'Draft saved'
                : 'New draft'}
        </span>
      </div>
      {!editable && !finalized && (
        <Notice>
          Submissions are not currently open. You can still view an existing
          entry. The organisers control the submission window.
        </Notice>
      )}
      {finalized && (
        <Notice>
          Submitted on {formatDeadline(saved.submitted_at)}. Keep this
          reference: <span className="break-all font-mono">{saved.id}</span>.
          Your entry and PDF are locked.
        </Notice>
      )}
      {error && <Notice error>{error}</Notice>}
      {notice && <Notice>{notice}</Notice>}
      <form
        onSubmit={save}
        className="rounded-2xl border border-ink/15 bg-white p-6 md:p-8"
      >
        <fieldset disabled={!editable || !!phase} className="space-y-6">
          <legend className="mb-6 text-2xl font-semibold tracking-tight">
            Project details
          </legend>
          <div className="grid gap-6 sm:grid-cols-2">
            <label className="text-sm font-medium" htmlFor="team-name">
              Team name
              <input
                id="team-name"
                value={draft.team_name}
                onChange={(e) => change('team_name', e.target.value)}
                maxLength={80}
                autoComplete="organization"
                className={inputStyle}
              />
            </label>
            <label className="text-sm font-medium" htmlFor="project-title">
              Project title
              <input
                id="project-title"
                value={draft.project_title}
                onChange={(e) => change('project_title', e.target.value)}
                maxLength={120}
                className={inputStyle}
              />
            </label>
          </div>
          <div className="text-sm font-medium">
            <label htmlFor="challenge">Challenge</label>
            <select
              id="challenge"
              value={draft.track_id}
              onChange={(e) => change('track_id', e.target.value)}
              className={inputStyle}
            >
              <option value="">Choose a challenge</option>
              {trackOptions.map((track) => (
                <option key={track.id} value={track.id}>
                  {track.label}
                </option>
              ))}
            </select>
          </div>
          <div className="text-sm font-medium">
            <label htmlFor="summary">Project summary</label>
            <textarea
              id="summary"
              rows={7}
              value={draft.summary}
              onChange={(e) => change('summary', e.target.value)}
              maxLength={2000}
              aria-describedby="summary-help"
              className={inputStyle}
            />
            <span
              id="summary-help"
              className="mt-2 block text-xs font-normal text-ink/65"
            >
              Explain the problem, your approach, and what you built. At least
              50 characters for final submission. {draft.summary.length}/2,000
            </span>
          </div>
          <div className="text-sm font-medium">
            <label htmlFor="repository">Repository link</label>
            <input
              id="repository"
              type="url"
              value={draft.repository_url}
              onChange={(e) => change('repository_url', e.target.value)}
              maxLength={500}
              placeholder="https://github.com/your-team/project"
              aria-describedby="repository-help"
              className={inputStyle}
            />
            <span
              id="repository-help"
              className="mt-2 block text-xs font-normal text-ink/65"
            >
              Use HTTPS. If the repository is private, arrange reviewer access
              with the organisers.
            </span>
          </div>
          <label className="block text-sm font-medium" htmlFor="demo">
            Demo link{' '}
            <span className="font-normal text-ink/65">(optional)</span>
            <input
              id="demo"
              type="url"
              value={draft.demo_url}
              onChange={(e) => change('demo_url', e.target.value)}
              maxLength={500}
              placeholder="https://your-demo.example"
              className={inputStyle}
            />
          </label>
          <div className="text-sm font-medium">
            <label htmlFor="pitch-deck">Pitch deck PDF</label>
            <input
              ref={fileInput}
              id="pitch-deck"
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null)
                setNotice('')
              }}
              aria-describedby="deck-help"
              className={`${inputStyle} file:mr-4 file:rounded-md file:border-0 file:bg-panel-blue file:px-3 file:py-1 file:text-sm`}
            />
            <span
              id="deck-help"
              className="mt-2 block text-xs font-normal text-ink/65"
            >
              PDF only, up to 10 MB. The file is private to your captain account
              and organisers.{' '}
              {file
                ? `Selected: ${file.name}`
                : saved?.deck_path
                  ? 'A saved PDF is attached.'
                  : 'No saved PDF yet.'}
            </span>
          </div>
        </fieldset>
        <div className="mt-8 space-y-5">
          {saved?.deck_path && (
            <DeckDownload client={client} path={saved.deck_path} />
          )}
          {!finalized && (
            <>
              <p className="text-sm text-ink/70">
                Save a draft to keep working. Final submission locks your entry
                and pitch deck.
              </p>
              <div className="flex flex-wrap gap-3">
                <PortalButton
                  type="submit"
                  variant="secondary"
                  disabled={!editable || !!phase}
                >
                  {phase === 'saving'
                    ? 'Saving…'
                    : phase === 'uploading'
                      ? 'Uploading PDF…'
                      : 'Save draft'}
                </PortalButton>
                <PortalButton
                  type="button"
                  disabled={!editable || !!phase}
                  onClick={() => void persist(true)}
                >
                  {phase === 'submitting'
                    ? 'Submitting…'
                    : 'Submit final entry'}
                </PortalButton>
              </div>
            </>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-11 text-sm text-brand underline"
          >
            Reload saved entry
          </button>
        </div>
      </form>
    </div>
  )
}
