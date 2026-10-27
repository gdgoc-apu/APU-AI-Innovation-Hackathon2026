import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import type { PortalClient } from '../client'
import type { PortalSettings, Submission } from '../types'
import { listComments, portalError } from '../api'
import {
  downloadCsv,
  listEntries,
  readRegistrations,
  registrationsCsv,
  saveWindow,
} from '../reviewApi'
import type { SubmissionComment } from '../types'
import {
  formatDeadline,
  isHttpsUrl,
  malaysiaDateTimeInput,
} from '../validation'
import { submissionDeadline } from '../../hackathon/content'
import { DeckDownload } from './DeckDownload'
import { inputStyle, Notice, PortalButton, StatusPill } from './PortalUI'

export function OrganizerDashboard({
  token,
  client,
  initialSettings,
}: {
  token: string
  client: PortalClient
  initialSettings: PortalSettings
}) {
  const [settings, setSettings] = useState(initialSettings)
  const [deadline, setDeadline] = useState(() =>
    malaysiaDateTimeInput(initialSettings.deadline),
  )
  const [open, setOpen] = useState(initialSettings.submissions_open)
  const [page, setPage] = useState(0)
  const [status, setStatus] = useState('submitted')
  const [reload, setReload] = useState(0)
  const [entries, setEntries] = useState<Submission[]>([])
  const [total, setTotal] = useState(0)
  const [selected, setSelected] = useState<Submission | null>(null)
  const [comments, setComments] = useState<SubmissionComment[]>([])
  const [pending, setPending] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const detailHeading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (selected) detailHeading.current?.focus()
  }, [selected])

  useEffect(() => {
    if (!selected || selected.status !== 'submitted') {
      setComments([])
      return
    }
    let active = true
    void listComments(client, selected.id)
      .then((rows) => {
        if (active) setComments(rows)
      })
      .catch(() => {
        if (active) setComments([])
      })
    return () => {
      active = false
    }
  }, [client, selected])

  useEffect(() => {
    let active = true
    setPending(true)
    setError('')
    setSelected(null)
    void listEntries(token, { status, page })
      .then((result) => {
        if (active) {
          setEntries(result.entries.map((entry) => entry.submission))
          setTotal(result.total)
        }
      })
      .catch((error) => {
        if (active) setError(portalError(error))
      })
      .finally(() => {
        if (active) setPending(false)
      })
    return () => {
      active = false
    }
  }, [token, page, status, reload])

  async function exportRegistrations() {
    setError('')
    setNotice('')
    try {
      const registrations = await readRegistrations(token)
      downloadCsv(
        'hackathon-registrations.csv',
        registrationsCsv(registrations),
      )
      setNotice('Registration export downloaded.')
    } catch (error) {
      setError(portalError(error))
    }
  }

  async function saveSettings(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const value = deadline
        ? new Date(`${deadline}:00+08:00`).toISOString()
        : null
      const updated = await saveWindow(token, {
        submissionsOpen: open,
        deadline: value,
      })
      setSettings({
        id: true,
        submissions_open: updated.submissionsOpen,
        deadline: updated.deadline,
      })
      setNotice('Submission window updated.')
    } catch (error) {
      setError(portalError(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-8">
      <form
        onSubmit={saveSettings}
        className="rounded-2xl border border-ink/10 bg-white p-6 md:p-8"
      >
        <h2 className="text-2xl font-semibold tracking-tight">
          Submission window
        </h2>
        <p className="mt-2 text-sm text-ink/70">
          Current deadline: {formatDeadline(settings.deadline)}. Changes are
          enforced by the database for every team.
        </p>
        {Date.parse(settings.deadline ?? '') !==
          Date.parse(submissionDeadline) && (
          <div className="mt-4">
            <Notice>
              The website publishes {formatDeadline(submissionDeadline)} as the
              submission deadline. The saved portal deadline differs. Review and
              save the matching deadline below if the published schedule is
              correct.
            </Notice>
            <PortalButton
              type="button"
              variant="secondary"
              className="mt-3"
              disabled={saving}
              onClick={() =>
                setDeadline(malaysiaDateTimeInput(submissionDeadline))
              }
            >
              Use published deadline
            </PortalButton>
            <p className="mt-2 text-xs text-ink/70">
              This fills the field only. Save the submission window to apply it.
            </p>
          </div>
        )}
        <div className="mt-5 flex flex-wrap items-end gap-5">
          <label className="text-sm font-medium" htmlFor="deadline">
            Deadline (Malaysia time)
            <input
              id="deadline"
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className={inputStyle}
              disabled={saving}
            />
          </label>
          <label className="flex min-h-12 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={open}
              onChange={(e) => setOpen(e.target.checked)}
              disabled={saving}
              className="size-5 accent-brand"
            />
            Accept submissions
          </label>
          <PortalButton type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save submission window'}
          </PortalButton>
          <PortalButton
            type="button"
            variant="secondary"
            onClick={() => void exportRegistrations()}
          >
            Download registrations (CSV)
          </PortalButton>
        </div>
      </form>
      {error && <Notice error>{error}</Notice>}
      {notice && <Notice>{notice}</Notice>}
      <section aria-labelledby="review-title">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <h2
            id="review-title"
            tabIndex={-1}
            className="text-2xl font-semibold"
          >
            Review entries
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm" htmlFor="status-filter">
              Show
              <select
                id="status-filter"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value)
                  setPage(0)
                }}
                className={`${inputStyle} ml-3 inline-block w-auto`}
              >
                <option value="submitted">Submitted</option>
                <option value="draft">Drafts</option>
                <option value="all">All entries</option>
              </select>
            </label>
            <PortalButton
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => setReload((value) => value + 1)}
            >
              Refresh
            </PortalButton>
          </div>
        </div>
        <p className="my-5 text-sm text-ink/65">
          {total} matching entries · 25 per page
        </p>
        {pending ? (
          <Notice>Loading entries…</Notice>
        ) : entries.length === 0 ? (
          <Notice>No entries match this filter yet.</Notice>
        ) : (
          <ul className="divide-y divide-ink/10 overflow-hidden rounded-2xl border border-ink/10 bg-white">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className={`flex flex-col gap-3 px-4 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 ${selected?.id === entry.id ? 'bg-panel-blue/40' : 'hover:bg-canvas'}`}
              >
                <div className="min-w-0">
                  <p className="break-words font-semibold">
                    {entry.team_name || 'Untitled team'}
                  </p>
                  <p className="mt-1 break-words text-sm text-ink/70">
                    {entry.project_title || 'Untitled project'} ·{' '}
                    <span className="capitalize">{entry.status}</span>
                  </p>
                </div>
                <PortalButton
                  type="button"
                  variant="secondary"
                  onClick={() => setSelected(entry)}
                  aria-label={`View entry for ${entry.team_name || 'untitled team'}`}
                  className="w-full sm:w-auto"
                >
                  View entry
                </PortalButton>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <PortalButton
            type="button"
            variant="secondary"
            disabled={pending || page === 0}
            onClick={() => setPage((value) => value - 1)}
          >
            Previous
          </PortalButton>
          <span className="text-sm">Page {page + 1}</span>
          <PortalButton
            type="button"
            variant="secondary"
            disabled={pending || (page + 1) * 25 >= total}
            onClick={() => setPage((value) => value + 1)}
          >
            Next
          </PortalButton>
        </div>
      </section>
      {selected && (
        <section
          aria-labelledby="entry-review-title"
          className="space-y-5 rounded-2xl border border-brand/20 bg-panel-blue/50 p-6 md:sticky md:top-24 md:p-8"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2
              ref={detailHeading}
              tabIndex={-1}
              id="entry-review-title"
              className="break-words text-2xl font-semibold tracking-tight"
            >
              {selected.project_title || 'Untitled project'}
            </h2>
            <PortalButton
              type="button"
              variant="secondary"
              onClick={() => {
                setSelected(null)
                document.getElementById('review-title')?.focus()
              }}
            >
              Close entry
            </PortalButton>
          </div>
          <p className="text-sm text-ink/70">
            {selected.team_name} ·{' '}
            <span className="capitalize">{selected.status}</span>
          </p>
          <p className="break-words whitespace-pre-wrap leading-relaxed text-ink/85">
            {selected.summary || 'No summary yet.'}
          </p>
          <div className="flex flex-wrap gap-6">
            {isHttpsUrl(selected.repository_url) && (
              <a
                href={selected.repository_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand underline"
              >
                Open repository
              </a>
            )}
            {isHttpsUrl(selected.demo_url) && (
              <a
                href={selected.demo_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand underline"
              >
                Open demo
              </a>
            )}
          </div>
          {selected.deck_path && (
            <DeckDownload token={token} fileKey={selected.deck_path} />
          )}
          <p className="text-sm text-ink/70">
            Last saved: {formatDeadline(selected.updated_at)}
          </p>
          <p className="break-all text-xs text-ink/60">
            Entry reference: {selected.id}
          </p>
          {selected.status === 'submitted' && (
            <div className="space-y-3 border-t border-ink/10 pt-5">
              <h3 className="text-lg font-semibold">Judge comments</h3>
              {comments.length === 0 ? (
                <p className="text-sm text-ink/65">No judge comments yet.</p>
              ) : (
                <ul className="space-y-3">
                  {comments.map((comment) => (
                    <li
                      key={comment.id}
                      className="rounded-xl border border-ink/10 bg-white p-4"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink/55">
                        {comment.score != null && (
                          <StatusPill tone="brand">
                            Score {comment.score}/10
                          </StatusPill>
                        )}
                        <span>{formatDeadline(comment.updated_at)}</span>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
                        {comment.body}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
