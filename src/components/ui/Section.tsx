import type { ReactNode } from 'react'
import { container, heading } from './styles'

interface SectionProps {
  id: string
  title: string
  children: ReactNode
}
export function Section({ id, title, children }: SectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`${container} scroll-mt-24 py-16 md:py-24`}
    >
      <h2
        data-reveal-heading
        id={`${id}-title`}
        className={`${heading} mb-12 max-w-3xl`}
      >
        {title}
      </h2>
      {children}
    </section>
  )
}
