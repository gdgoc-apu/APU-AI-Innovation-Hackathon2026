import { useEffect, useRef } from 'react'
import type { PortalClient } from '../client'
import type { Submission } from '../types'
import { formatDeadline, isHttpsUrl, trackOptions } from '../validation'
import { DeckDownload } from './DeckDownload'
import { StatusPill } from './PortalUI'

export function SubmissionReceipt({
  client,
  entry,
}: {
  client: PortalClient
  entry: Submission
}) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (entry.status === 'submitted') title.current?.focus()
  }, [entry.status])
  return (
    <section
      aria-labelledby="receipt-title"
      className="space-y-8 rounded-2xl border border-ink/15 bg-white p-6 md:p-8"
    >
      <div className="border-b border-ink/15 pb-6">
        <span role="status">
          <StatusPill tone={entry.status === 'submitted' ? 'success' : 'brand'}>
            {entry.status === 'submitted'
              ? 'Submitted and locked'
              : 'Saved team draft · read only'}
          </StatusPill>
        </span>
        <h2
          id="receipt-title"
          ref={title}
          tabIndex={-1}
          className="mt-4 scroll-mt-28 break-words text-3xl font-semibold tracking-tight"
        >
          {entry.project_title || 'Your team’s project'}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink/75">
          {entry.status === 'submitted'
            ? `Received ${formatDeadline(entry.submitted_at)}. Your team’s entry is saved. Project details and the pitch deck can no longer be edited.`
            : `Last saved ${formatDeadline(entry.updated_at)}. Only your team leader can edit, upload, or submit. Refresh the team to see their latest saved changes.`}
        </p>
      </div>
      <dl className="grid gap-6 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-ink/70">Team</dt>
          <dd className="mt-1 break-words font-medium">{entry.team_name}</dd>
        </div>
        <div>
          <dt className="text-sm text-ink/70">Challenge</dt>
          <dd className="mt-1 font-medium">
            {trackOptions.find((track) => track.id === entry.track_id)?.label ??
              entry.track_id}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-sm text-ink/70">Project summary</dt>
          <dd className="mt-2 break-words whitespace-pre-wrap leading-relaxed">
            {entry.summary || 'Your leader has not added a summary yet.'}
          </dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-5">
        {entry.deck_path && (
          <DeckDownload client={client} path={entry.deck_path} />
        )}
        {(
          [
            ['Repository', entry.repository_url],
            ['Demo', entry.demo_url],
          ] as const
        ).map(([label, url]) =>
          isHttpsUrl(url) ? (
            <a
              key={label}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline"
            >
              Open {label.toLowerCase()}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : null,
        )}
      </div>
      <p className="border-t border-ink/15 pt-5 text-sm text-ink/70">
        Submission reference{' '}
        <span className="mt-2 block break-all font-mono text-xs text-ink">
          {entry.id}
        </span>
      </p>
    </section>
  )
}
