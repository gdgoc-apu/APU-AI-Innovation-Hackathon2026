import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { PortalHelp } from './PortalHelp'

export const inputStyle =
  'mt-2 min-h-12 w-full rounded-lg border border-ink/25 bg-white px-4 py-3 text-base text-ink placeholder:text-ink/50 disabled:bg-ink/5 disabled:text-ink/65'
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
      className={`inline-flex min-h-12 items-center justify-center rounded-full px-6 py-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variant === 'primary' ? 'bg-ink text-white hover:bg-brand' : 'border border-ink/25 bg-white text-ink hover:bg-panel-blue'} ${className}`}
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
      className={`rounded-xl border p-4 text-sm leading-relaxed ${error ? 'border-red-300 bg-red-50 text-red-900' : 'border-brand/20 bg-panel-blue text-ink'}`}
    >
      {children}
      {error && <PortalHelp />}
    </div>
  )
}
