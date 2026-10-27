const stepTones = [
  {
    ink: 'text-[#14357a]',
    fill: 'border-[#1a56d6] bg-[#1a56d6] text-white',
    soft: 'border-[#4285F4] bg-[#d6e6ff] text-[#14357a]',
  },
  {
    ink: 'text-[#5c4300]',
    fill: 'border-[#e0a800] bg-[#ffe08a] text-[#5c4300]',
    soft: 'border-[#e0a800] bg-[#fff3c4] text-[#5c4300]',
  },
  {
    ink: 'text-[#0c4a28]',
    fill: 'border-[#0d7a3a] bg-[#0d7a3a] text-white',
    soft: 'border-[#34A853] bg-[#d7f5e3] text-[#0c4a28]',
  },
  {
    ink: 'text-[#8a241c]',
    fill: 'border-[#d93025] bg-[#d93025] text-white',
    soft: 'border-[#EA4335] bg-[#ffd9d4] text-[#8a241c]',
  },
] as const

export function PortalProgress({ stage }: { stage: 0 | 1 | 2 | 3 }) {
  const steps = ['Sign in', 'Set up team', 'Prepare entry', 'Submitted']
  return (
    <nav aria-label="Submission progress" className="mb-8">
      <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-ink/10">
        <div
          className="h-full w-full origin-left rounded-full bg-[linear-gradient(90deg,#4285F4,#EA4335,#FBBC05,#34A853)] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
          style={{ transform: `scaleX(${(stage + 1) / 4})` }}
        />
      </div>
      <ol className="grid grid-cols-4 gap-2 rounded-2xl border border-brand/15 bg-white/90 p-4 sm:gap-4 sm:p-5">
        {steps.map((label, index) => {
          const current = index === stage
          const done = index < stage
          const tone = stepTones[index] ?? stepTones[0]
          return (
            <li
              key={label}
              aria-current={current ? 'step' : undefined}
              className={`flex flex-col gap-2 text-[11px] leading-tight sm:flex-row sm:items-center sm:gap-2.5 sm:text-sm ${current || done ? `font-semibold ${tone.ink}` : 'text-ink/65'}`}
            >
              <span
                aria-hidden="true"
                className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs ${current ? tone.fill : done ? tone.soft : 'border-ink/15 bg-white'}`}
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
