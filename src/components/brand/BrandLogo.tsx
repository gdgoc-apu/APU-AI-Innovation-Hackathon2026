import { BrandMark } from './BrandMark'

interface BrandLogoProps {
  compact?: boolean
}

// Vector wordmark treatment using the reference's four-colour developer palette.
// Replace the symbol with the approved chapter asset when it becomes available.
export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-3">
      <BrandMark />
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
