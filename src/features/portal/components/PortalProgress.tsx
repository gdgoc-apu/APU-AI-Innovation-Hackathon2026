export function PortalProgress({ stage }: { stage: 0 | 1 | 2 | 3 }) {
  const steps = ['Sign in', 'Set up team', 'Prepare entry', 'Submitted']
  return (
    <ol
      aria-label="Submission progress"
      className="mb-8 grid grid-cols-4 gap-2 border-b border-ink/15 pb-6 sm:gap-6"
    >
      {steps.map((label, index) => (
        <li
          key={label}
          aria-current={index === stage ? 'step' : undefined}
          className={`flex flex-col gap-2 text-xs sm:flex-row sm:items-center sm:gap-3 sm:text-sm ${index === stage ? 'font-semibold text-brand' : index < stage ? 'text-leaf' : 'text-ink/60'}`}
        >
          <span
            aria-hidden="true"
            className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs ${index === stage ? 'border-brand bg-brand text-white' : index < stage ? 'border-leaf/25 bg-panel-green' : 'border-ink/20'}`}
          >
            {index < stage ? (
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
          {label}
          {index < stage && <span className="sr-only"> complete</span>}
        </li>
      ))}
    </ol>
  )
}
