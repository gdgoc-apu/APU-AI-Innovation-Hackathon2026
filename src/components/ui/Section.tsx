import type { ReactNode } from 'react'
import { container, heading } from './styles'

interface SectionProps {
  id: string
  title: string
  hideTitle?: boolean
  /** Let children span the full page width; they handle their own gutters. */
  bleed?: boolean
  children: ReactNode
}
export function Section({
  id,
  title,
  hideTitle,
  bleed,
  children,
}: SectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`${bleed ? '' : container} scroll-mt-24 ${hideTitle ? 'pb-16 md:pb-24' : 'py-16 md:py-28'}`}
    >
      {/* A hidden title stays in the heading outline for screen readers. */}
      <div className={bleed ? container : undefined}>
        <h2
          id={`${id}-title`}
          data-reveal-heading={hideTitle ? undefined : ''}
          className={
            hideTitle ? 'sr-only' : `${heading} mb-10 max-w-3xl md:mb-14`
          }
        >
          {title}
        </h2>
      </div>
      {children}
    </section>
  )
}
