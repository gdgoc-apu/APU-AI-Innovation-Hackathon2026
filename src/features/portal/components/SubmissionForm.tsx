import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import type { PortalSettings, Submission, SubmissionDraft } from '../types'
import { portalError, saveDraft } from '../api'
import { removeUpload } from '../uploadApi'
import { attachDeck, readEntry } from '../submissionApi'
import { startFinalise } from '../jobApi'
import { useJobStream } from '../useJobStream'
import {
  emptyDraft,
  formatDeadline,
  isAccepting,
  trackOptions,
  validateDraft,
  videoLink,
} from '../validation'
import { SubmissionReceipt } from './SubmissionReceipt'
import { DeckDownload } from './DeckDownload'
import { inputStyle, Notice, PortalButton, StatusPill } from './PortalUI'
import { PortalDropzone } from './PortalDropzone'
import { PortalHelp } from './PortalHelp'

function draftFrom(entry: Submission | null): SubmissionDraft {
  return entry
    ? {
        team_name: entry.team_name,
        project_title: entry.project_title,
        track_id: entry.track_id,
        summary: entry.summary,
        repository_url: entry.repository_url,
        demo_url: entry.demo_url,
        website_url: entry.website_url,
      }
    : { ...emptyDraft }
}

export function SubmissionForm({
  token,
  initialEntry,
  settings,
  onDirtyChange,
  teamName,
  onSubmitted,
}: {
  token: string
  initialEntry: Submission | null
  settings: PortalSettings
  onDirtyChange: (dirty: boolean) => void
  teamName: string
  onSubmitted: (entry: Submission) => void
}) {
  const [saved, setSaved] = useState(initialEntry)
  const [draft, setDraft] = useState(() => ({
    ...draftFrom(initialEntry),
    team_name: teamName,
  }))
  const [phase, setPhase] = useState<
    'saving' | 'uploading' | 'submitting' | null
  >(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reviewing, setReviewing] = useState(false)
  const [jobId, setJobId] = useState<string | null>(null)
  const jobEvent = useJobStream(jobId, token)
  const reviewSummary = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(Date.now())
  const errorSummary = useRef<HTMLDivElement>(null)
  const unsaved =
    JSON.stringify(draft) !==
    JSON.stringify({ ...draftFrom(saved), team_name: teamName })
  const finalized = saved?.status === 'submitted'
  const editable = !finalized && isAccepting(settings, now)

  useEffect(() => {
    if (error) errorSummary.current?.focus()
  }, [error])
  useEffect(() => {
    if (reviewing) {
      reviewSummary.current?.focus()
      reviewSummary.current?.scrollIntoView({ block: 'center' })
    }
  }, [reviewing])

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

  // The queued lock settles the form: the receipt comes from re-reading the entry.
  useEffect(() => {
    if (!jobEvent) return
    if (jobEvent.status === 'completed') {
      setJobId(null)
      setPhase(null)
      setNotice('Your final entry has been locked.')
      void (async () => {
        const { submission } = await readEntry(token)
        if (!submission) return
        setSaved(submission)
        onSubmitted(submission)
      })()
      return
    }
    if (jobEvent.status === 'failed') {
      setJobId(null)
      setPhase(null)
      setError(
        `Your entry is not locked. ${jobEvent.error ?? 'The lock could not be completed.'} Your saved draft is unchanged, so you can try again.`,
      )
    }
  }, [jobEvent, token, onSubmitted])

  function change(field: keyof SubmissionDraft, value: string) {
    setDraft((previous) => ({ ...previous, [field]: value }))
    setNotice('')
  }

  // The drop area signs and uploads; the API records the key it handed out. A failure
  // is rethrown so the drop area reports it next to the retry actions.
  async function recordDeck(key: string) {
    setError('')
    setNotice('')
    const previous = saved?.deck_path ?? null
    const { submission } = await attachDeck(token, key)
    setSaved(submission)
    if (previous && previous !== key)
      void removeUpload(token, 'deck', previous).catch(() => undefined)
  }

  async function persist(final: boolean) {
    setError('')
    setNotice('')
    const errors = validateDraft(draft, final)
    if (final && !saved?.deck_path) errors.push('Upload your PDF pitch deck.')
    if (errors.length) {
      setError(errors.join(' '))
      return
    }
    setPhase('saving')
    let submitted = false
    try {
      const entry = await saveDraft(token, draft, saved)
      setSaved(entry)
      if (final) {
        setPhase('submitting')
        const queued = await startFinalise(token)
        setJobId(queued.jobId)
        setNotice('Your entry is being locked. This takes a moment.')
        submitted = true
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
      if (!submitted) setPhase(null)
    }
  }

  function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (reviewing) return
    void persist(false)
  }

  function reviewEntry() {
    const errors = validateDraft(draft, true)
    if (!saved?.deck_path) errors.push('Upload your PDF pitch deck.')
    setError(errors.join(' '))
    if (!errors.length) setReviewing(true)
  }

  if (finalized && saved)
    return <SubmissionReceipt token={token} entry={saved} />

  const requirements = [
    {
      label: 'Team name and project title',
      href: '#team-name',
      complete:
        draft.team_name.trim().length >= 2 &&
        draft.project_title.trim().length >= 3,
    },
    {
      label: 'Challenge selected',
      href: '#challenge',
      complete: trackOptions.some((track) => track.id === draft.track_id),
    },
    {
      label: 'Project summary (50+ characters)',
      href: '#summary',
      complete: draft.summary.trim().length >= 50,
    },
    {
      label: 'HTTPS repository link',
      href: '#repository',
      complete:
        !validateDraft({ ...emptyDraft, repository_url: draft.repository_url })
          .length && !!draft.repository_url,
    },
    {
      label: 'HTTPS deployed website demo URL',
      href: '#website',
      complete:
        !validateDraft({ ...emptyDraft, website_url: draft.website_url })
          .length && !!draft.website_url,
    },
    {
      label: 'Demo video link',
      href: '#demo',
      complete:
        !validateDraft({ ...emptyDraft, demo_url: draft.demo_url }).length &&
        !!draft.demo_url,
    },
    {
      label: 'Pitch deck attached',
      href: '#pitch-deck',
      complete: !!saved?.deck_path,
    },
  ]
  const completed = requirements.filter((item) => item.complete).length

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
        <StatusPill
          tone={
            finalized
              ? 'success'
              : unsaved
                ? 'warning'
                : saved
                  ? 'brand'
                  : 'neutral'
          }
        >
          {finalized
            ? 'Submitted & locked'
            : unsaved
              ? 'Unsaved changes'
              : saved
                ? 'Draft saved'
                : 'New draft'}
        </StatusPill>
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
      {error && (
        <div ref={errorSummary} tabIndex={-1}>
          <Notice error>{error}</Notice>
        </div>
      )}
      {notice && <Notice>{notice}</Notice>}
      <form
        onSubmit={save}
        aria-busy={!!phase}
        className="rounded-2xl border border-ink/15 bg-white p-6 md:p-8"
      >
        <fieldset
          disabled={!editable || !!phase || reviewing}
          className="space-y-8"
        >
          <legend className="mb-2 text-2xl font-semibold tracking-tight">
            Project details
          </legend>
          <p className="text-sm leading-relaxed text-ink/75">
            Save an incomplete draft anytime. Complete required details before
            you submit.
          </p>
          <div className="grid gap-6 border-t border-ink/10 pt-6 sm:grid-cols-2">
            <label className="text-sm font-medium" htmlFor="team-name">
              Team name
              <input
                id="team-name"
                value={draft.team_name}
                readOnly
                aria-describedby="team-name-help"
                maxLength={80}
                autoComplete="organization"
                className={inputStyle}
              />
              <span
                id="team-name-help"
                className="mt-2 block text-xs font-normal text-ink/70"
              >
                Set when your team was created.
              </span>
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
              Use an HTTPS link to GitHub, GitLab or Bitbucket. If the
              repository is private, arrange reviewer access with the
              organisers.
            </span>
          </div>
          <div className="text-sm font-medium">
            <label htmlFor="website">Deployed website demo URL</label>
            <input
              id="website"
              type="url"
              value={draft.website_url}
              onChange={(e) => change('website_url', e.target.value)}
              maxLength={500}
              placeholder="https://your-project.vercel.app"
              aria-describedby="website-help"
              className={inputStyle}
            />
            <span
              id="website-help"
              className="mt-2 block text-xs font-normal text-ink/65"
            >
              Use an HTTPS link where judges can try your live project.
            </span>
          </div>
          <label className="block text-sm font-medium" htmlFor="demo">
            {videoLink.label}
            <input
              id="demo"
              type="url"
              value={draft.demo_url}
              onChange={(e) => change('demo_url', e.target.value)}
              maxLength={500}
              placeholder="https://youtu.be/…"
              aria-describedby="demo-help"
              className={inputStyle}
            />
            <span
              id="demo-help"
              className="mt-1 block text-sm font-normal text-ink/65"
            >
              {videoLink.hint}
            </span>
          </label>
          <div className="text-sm font-medium">
            <span>Pitch deck PDF</span>
            {editable ? (
              <PortalDropzone
                token={token}
                kind="deck"
                note="PDF only, up to 10 MB."
                savedKey={saved?.deck_path ?? null}
                onUploaded={recordDeck}
              />
            ) : null}
            <span
              id="deck-help"
              className="mt-2 block text-xs font-normal text-ink/65"
            >
              PDF only, up to 10 MB. Your team members and organisers can view
              the saved file.
            </span>
          </div>
        </fieldset>
        <div className="mt-8 space-y-5">
          <section
            aria-labelledby="readiness-title"
            className="border-t border-ink/15 pt-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id="readiness-title" className="font-semibold">
                Before you submit
              </h3>
              <span className="text-sm text-ink/70">
                {completed} of {requirements.length} requirements added
              </span>
            </div>
            <ul className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {requirements.map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    className="flex min-h-11 items-center justify-between gap-3 rounded-md text-sm underline decoration-ink/20 hover:text-brand"
                  >
                    <span>{item.label}</span>
                    <span
                      className={`shrink-0 text-xs font-medium ${item.complete ? 'text-leaf' : 'text-ink/70'}`}
                    >
                      {item.complete ? 'Added' : 'Needed'}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-ink/70">
              Selected files are uploaded when you save or submit. All details
              and the PDF are validated before final submission.
            </p>
          </section>
          {saved?.deck_path && (
            <DeckDownload token={token} fileKey={saved.deck_path} />
          )}
          {!finalized && (
            <>
              <p className="text-sm text-ink/70">
                Save a draft to keep working. Final submission locks your entry
                and pitch deck.
              </p>
              {reviewing ? (
                <div
                  ref={reviewSummary}
                  tabIndex={-1}
                  className="rounded-xl border border-brand/25 bg-[#edf2ff] p-5"
                >
                  <h3 className="text-xl font-semibold">Ready to submit?</h3>
                  <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-ink/70">Project</dt>
                      <dd className="mt-1 break-words font-semibold">
                        {draft.project_title}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink/70">Team</dt>
                      <dd className="mt-1 break-words font-semibold">
                        {draft.team_name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink/70">Challenge</dt>
                      <dd className="mt-1 font-medium">
                        {
                          trackOptions.find(
                            (track) => track.id === draft.track_id,
                          )?.label
                        }
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink/70">Pitch deck</dt>
                      <dd className="mt-1 break-words font-medium">
                        {saved?.deck_path
                          ? 'Your saved PDF'
                          : 'No PDF attached'}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-5 text-sm leading-relaxed">
                    Submitting locks your project and PDF for the whole team.
                    Make sure everyone is ready before you confirm.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <PortalButton
                      type="button"
                      disabled={!editable || !!phase}
                      onClick={() => void persist(true)}
                    >
                      {phase === 'saving'
                        ? 'Saving project…'
                        : phase === 'uploading'
                          ? 'Uploading PDF…'
                          : phase === 'submitting'
                            ? 'Submitting…'
                            : 'Confirm final submission'}
                    </PortalButton>
                    <PortalButton
                      type="button"
                      variant="secondary"
                      disabled={!!phase}
                      onClick={() => setReviewing(false)}
                    >
                      Back to editing
                    </PortalButton>
                  </div>
                </div>
              ) : (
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
                    onClick={reviewEntry}
                  >
                    {phase === 'submitting'
                      ? 'Submitting…'
                      : 'Review final entry'}
                  </PortalButton>
                </div>
              )}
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
      {!error && <PortalHelp />}
    </div>
  )
}
