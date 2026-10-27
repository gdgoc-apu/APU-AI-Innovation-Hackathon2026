export function PortalProgress({ stage }: { stage: 0 | 1 | 2 | 3 }) {
  const steps = ['Sign in', 'Set up team', 'Prepare entry', 'Submitted']
  return (
    <nav aria-label="Submission progress" className="mb-8">
      <ol className="grid grid-cols-4 gap-2 border-b border-ink/10 pb-5 sm:gap-4">
        {steps.map((label, index) => {
          const current = index === stage
          const done = index < stage
          return (
            <li
              key={label}
              aria-current={current ? 'step' : undefined}
              className={`flex flex-col gap-2 text-[11px] leading-tight sm:flex-row sm:items-center sm:gap-2.5 sm:text-sm ${current ? 'font-semibold text-brand' : done ? 'font-medium text-leaf' : 'text-ink/45'}`}
            >
              <span
                aria-hidden="true"
                className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs ${current ? 'border-brand bg-brand text-white' : done ? 'border-leaf/30 bg-panel-green text-leaf' : 'border-ink/15 bg-white'}`}
              >
                {done ? (
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                    <path
                      d="m3 8 3 3 7-7"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : (
                  index + 1
                )}
              </span>
              <span className="sm:truncate">{label}</span>
              {done && <span className="sr-only"> complete</span>}
            </li>
          )
        })}
      </ol>
      <p className="mt-3 text-xs text-ink/55 sm:text-sm">
        Current step:{' '}
        <span className="font-medium text-ink">{steps[stage]}</span>
      </p>
    </nav>
  )
}
