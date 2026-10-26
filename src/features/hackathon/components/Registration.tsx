import { ActionLink } from '../../../components/ui/ActionLink'
import { event, type RegistrationState } from '../content'

export function Registration({
  state = event.registration,
}: {
  state?: RegistrationState
}) {
  if (state.status === 'open') {
    return (
      <ActionLink
        href={state.url}
        variant="soft"
        target="_blank"
        rel="noopener noreferrer"
      >
        Register your team
        <span className="sr-only"> (opens in a new tab)</span>
      </ActionLink>
    )
  }
  return (
    <div className="max-w-md rounded-xl border border-ink/15 bg-white/70 px-5 py-4">
      <p className="text-sm font-semibold">
        {state.status === 'upcoming'
          ? 'Registration opening soon'
          : 'Registration closed'}
      </p>
      <p className="mt-1 text-sm leading-relaxed text-ink/70">
        {state.message}
      </p>
    </div>
  )
}
