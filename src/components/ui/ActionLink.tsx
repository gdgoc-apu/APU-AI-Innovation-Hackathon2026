import type { ComponentPropsWithoutRef } from 'react'

type ActionLinkProps = Omit<ComponentPropsWithoutRef<'a'>, 'href'> & {
  href: string
  variant?: 'primary' | 'soft'
}

const variants = {
  primary: 'bg-brand text-white hover:bg-[#14357a]',
  soft: 'border border-ink/25 bg-butter text-ink hover:border-brand/40 hover:bg-white',
} as const

export function ActionLink({
  href,
  variant = 'primary',
  className = '',
  children,
  ...props
}: ActionLinkProps) {
  return (
    <a
      {...props}
      href={href}
      className={`action-link inline-flex min-h-12 items-center justify-center gap-4 rounded-full px-6 py-3 text-sm font-semibold motion-reduce:transition-none ${variants[variant]} ${className}`}
    >
      {children}
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        <path d="M6 18 18 6M6 6h12v12" />
      </svg>
    </a>
  )
}
