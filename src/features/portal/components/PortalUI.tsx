import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { PortalHelp } from './PortalHelp'

export const inputStyle =
  'mt-2 min-h-12 w-full rounded-xl border border-[#c8cde2] bg-white px-4 py-3 text-base text-ink shadow-none transition-[border-color,box-shadow] placeholder:text-ink/60 focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/25 disabled:cursor-not-allowed disabled:bg-ink/5 disabled:text-ink/65'

export function PortalButton({
  children,
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary'
}) {
  return (
    <button
      {...props}
      className={`inline-flex min-h-12 items-center justify-center rounded-full px-6 py-3 text-sm font-semibold transition-colors duration-200 active:scale-[0.98] motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${variant === 'primary' ? 'bg-brand text-white hover:bg-[#233fa8]' : 'border border-[#c8cde2] bg-white text-ink hover:border-brand/40 hover:bg-panel-violet/45'} ${className}`}
    >
      {children}
    </button>
  )
}

export function Notice({
  children,
  error = false,
}: {
  children: ReactNode
  error?: boolean
}) {
  return (
    <div
      role={error ? 'alert' : 'status'}
      className={`rounded-xl border p-4 text-sm leading-relaxed ${error ? 'border-red-300 bg-red-50 text-red-900' : 'border-brand/20 bg-panel-blue/70 text-ink'}`}
    >
      {children}
      {error && <PortalHelp />}
    </div>
  )
}

export function StatusPill({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'brand' | 'success' | 'warning'
}) {
  const tones = {
    neutral: 'border-ink/15 bg-white text-ink/70',
    brand: 'border-brand/20 bg-panel-blue text-brand',
    success: 'border-leaf/20 bg-panel-green text-leaf',
    warning: 'border-rose/25 bg-panel-pink/70 text-signal-rose',
  } as const
  return (
    <span
      className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  )
}
