interface BrandLogoProps {
  compact?: boolean
}

// Vector wordmark treatment using the reference's four-colour developer palette.
// Replace the symbol with the approved chapter asset when it becomes available.
export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-3">
      <svg
        viewBox="0 0 64 40"
        width="48"
        height="30"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M25 8 8 20"
          stroke="#EA4335"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="m8 20 17 12"
          stroke="#4285F4"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="m39 8 17 12"
          stroke="#34A853"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M56 20 39 32"
          stroke="#FBBC04"
          strokeWidth="10"
          strokeLinecap="round"
        />
      </svg>
      <span className="flex flex-col text-left">
        <span className="text-lg leading-tight font-semibold tracking-[-0.025em] text-ink">
          GDG<span className="font-normal"> on Campus</span>
        </span>
        <span
          className={`${compact ? 'text-xs' : 'text-[11px]'} mt-1 font-medium tracking-wide text-ink/65`}
        >
          Asia Pacific University
        </span>
      </span>
    </span>
  )
}
