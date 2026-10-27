import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import type { PortalClient } from '../client'
import type { Submission, SubmissionComment } from '../types'
import {
  deleteComment,
  listComments,
  listSubmissions,
  portalError,
  upsertComment,
} from '../api'
import { formatDeadline, isHttpsUrl, trackOptions } from '../validation'
import { DeckDownload } from './DeckDownload'
import { inputStyle, Notice, PortalButton, StatusPill } from './PortalUI'

export function JudgeDashboard({
  client,
  user,
}: {
  client: PortalClient
  user: User
}) {
  const [page, setPage] = useState(0)
  const [reload, setReload] = useState(0)
  const [entries, setEntries] = useState<Submission[]>([])
  const [total, setTotal] = useState(0)
  const [selected, setSelected] = useState<Submission | null>(null)
  const [comments, setComments] = useState<SubmissionComment[]>([])
  const [pending, setPending] = useState(true)
  const [commentPending, setCommentPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [body, setBody] = useState('')
  const [score, setScore] = useState('')
  const detailHeading = useRef<HTMLHeadingElement>(null)
  const mine = comments.find((comment) => comment.author_id === user.id)

  useEffect(() => {
    if (selected) detailHeading.current?.focus()
  }, [selected])

  useEffect(() => {
    let active = true
    setPending(true)
    setError('')
    setSelected(null)
    setComments([])
    void listSubmissions(client, page, 'submitted')
      .then((result) => {
        if (active) {
          setEntries(result.entries)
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
  }, [client, page, reload])

  useEffect(() => {
    if (!selected) return
    let active = true
    setNotice('')
    setError('')
    void listComments(client, selected.id)
      .then((rows) => {
        if (!active) return
        setComments(rows)
        const own = rows.find((row) => row.author_id === user.id)
        setBody(own?.body ?? '')
        setScore(own?.score != null ? String(own.score) : '')
      })
      .catch((error) => {
        if (active) setError(portalError(error))
      })
    return () => {
      active = false
    }
  }, [client, selected, user.id])

  async function saveComment(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected) return
    setCommentPending(true)
    setError('')
    setNotice('')
    try {
      const nextScore = score === '' ? null : Number(score)
      await upsertComment(
        client,
        user.id,
        selected.id,
        body,
        nextScore,
        mine?.id,
      )
      const rows = await listComments(client, selected.id)
      setComments(rows)
      setNotice(mine ? 'Your comment was updated.' : 'Your comment was saved.')
    } catch (error) {
      setError(portalError(error))
    } finally {
      setCommentPending(false)
    }
  }

  async function removeComment() {
    if (!mine) return
    if (!window.confirm('Delete your comment on this project?')) return
    setCommentPending(true)
    setError('')
    setNotice('')
    try {
      await deleteComment(client, user.id, mine.id)
      setComments(await listComments(client, mine.submission_id))
      setBody('')
      setScore('')
      setNotice('Your comment was deleted.')
    } catch (error) {
      setError(portalError(error))
    } finally {
      setCommentPending(false)
    }
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="judge-list-title">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2
              id="judge-list-title"
              className="text-2xl font-semibold tracking-tight"
            >
              Submitted projects
            </h2>
            <p className="mt-2 text-sm text-ink/70">
              Leave one private comment and optional score (1–10) per project.
              Teams cannot see these notes.
            </p>
          </div>
          <PortalButton
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => setReload((value) => value + 1)}
          >
            Refresh
          </PortalButton>
        </div>
        <p className="my-5 text-sm text-ink/65">
          {total} submitted entries · 25 per page
        </p>
        {error && !selected && <Notice error>{error}</Notice>}
        {pending ? (
          <Notice>Loading submitted projects…</Notice>
        ) : entries.length === 0 ? (
          <Notice>No submitted projects are available to review yet.</Notice>
        ) : (
          <ul className="divide-y divide-ink/10 overflow-hidden rounded-2xl border border-ink/10 bg-white">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className={`flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 ${selected?.id === entry.id ? 'bg-panel-blue/40' : 'hover:bg-canvas'}`}
              >
                <div className="min-w-0">
                  <p className="break-words font-semibold">
                    {entry.team_name || 'Untitled team'}
                  </p>
                  <p className="mt-1 break-words text-sm text-ink/70">
                    {entry.project_title || 'Untitled project'} ·{' '}
                    {trackOptions.find((track) => track.id === entry.track_id)
                      ?.label ?? entry.track_id}
                  </p>
                </div>
                <PortalButton
                  type="button"
                  variant="secondary"
                  className="w-full sm:w-auto"
                  onClick={() => setSelected(entry)}
                  aria-label={`Review ${entry.team_name || 'project'}`}
                >
                  Review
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
          aria-labelledby="judge-entry-title"
          className="space-y-6 rounded-2xl border border-brand/20 bg-panel-blue/40 p-6 md:p-8"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <StatusPill tone="success">Submitted</StatusPill>
              <h2
                ref={detailHeading}
                tabIndex={-1}
                id="judge-entry-title"
                className="mt-3 break-words text-2xl font-semibold tracking-tight"
              >
                {selected.project_title || 'Untitled project'}
              </h2>
              <p className="mt-2 text-sm text-ink/70">
                {selected.team_name} ·{' '}
                {trackOptions.find((track) => track.id === selected.track_id)
                  ?.label ?? selected.track_id}
              </p>
            </div>
            <PortalButton
              type="button"
              variant="secondary"
              onClick={() => {
                setSelected(null)
                document.getElementById('judge-list-title')?.focus()
              }}
            >
              Close
            </PortalButton>
          </div>
          <p className="break-words whitespace-pre-wrap leading-relaxed text-ink/85">
            {selected.summary || 'No summary yet.'}
          </p>
          <div className="flex flex-wrap gap-5">
            {isHttpsUrl(selected.repository_url) && (
              <a
                href={selected.repository_url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-brand underline"
              >
                Open repository
              </a>
            )}
            {isHttpsUrl(selected.demo_url) && (
              <a
                href={selected.demo_url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-brand underline"
              >
                Open demo
              </a>
            )}
            {selected.deck_path && (
              <DeckDownload client={client} path={selected.deck_path} />
            )}
          </div>
          <p className="text-sm text-ink/65">
            Submitted {formatDeadline(selected.submitted_at)}
          </p>

          <div className="space-y-4 border-t border-ink/10 pt-6">
            <h3 className="text-lg font-semibold">Judge notes</h3>
            {comments.length === 0 ? (
              <p className="text-sm text-ink/65">No comments yet.</p>
            ) : (
              <ul className="space-y-3">
                {comments.map((comment) => (
                  <li
                    key={comment.id}
                    className="rounded-xl border border-ink/10 bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs text-ink/55">
                      <span>
                        {comment.author_id === user.id ? 'You' : 'Judge'}
                      </span>
                      {comment.score != null && (
                        <StatusPill tone="brand">
                          Score {comment.score}/10
                        </StatusPill>
                      )}
                      <span>{formatDeadline(comment.updated_at)}</span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink/85">
                      {comment.body}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {error && <Notice error>{error}</Notice>}
            {notice && <Notice>{notice}</Notice>}

            <form
              onSubmit={saveComment}
              className="space-y-4"
              aria-busy={commentPending}
            >
              <label className="block text-sm font-medium" htmlFor="judge-note">
                Your comment
                <textarea
                  id="judge-note"
                  rows={5}
                  required
                  maxLength={2000}
                  value={body}
                  disabled={commentPending}
                  onChange={(event) => setBody(event.target.value)}
                  className={inputStyle}
                />
              </label>
              <label
                className="block text-sm font-medium"
                htmlFor="judge-score"
              >
                Score (optional)
                <select
                  id="judge-score"
                  value={score}
                  disabled={commentPending}
                  onChange={(event) => setScore(event.target.value)}
                  className={`${inputStyle} max-w-xs`}
                >
                  <option value="">No score</option>
                  {Array.from({ length: 10 }, (_, index) => index + 1).map(
                    (value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <div className="flex flex-wrap gap-3">
                <PortalButton type="submit" disabled={commentPending}>
                  {commentPending
                    ? 'Saving…'
                    : mine
                      ? 'Update my comment'
                      : 'Save my comment'}
                </PortalButton>
                {mine && (
                  <PortalButton
                    type="button"
                    variant="secondary"
                    disabled={commentPending}
                    onClick={() => void removeComment()}
                  >
                    Delete my comment
                  </PortalButton>
                )}
              </div>
            </form>
          </div>
        </section>
      )}
    </div>
  )
}
