import { benefits } from '../content'
import { Section } from '../../../components/ui/Section'
export function Benefits() {
  return (
    <Section id="community" title="Come curious. Leave capable.">
      <ul className="grid gap-8 md:grid-cols-3">
        {benefits.map((benefit) => (
          <li
            data-reveal-item
            key={benefit}
            className="relative pt-6 text-xl leading-relaxed"
          >
            <span
              data-connection-line
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-px origin-left bg-brand/40"
            />
            {benefit}
          </li>
        ))}
      </ul>
    </Section>
  )
}
