import { benefits } from '../content'
import { Section } from '../../../components/ui/Section'
export function Benefits() {
  return (
    <Section id="community" title="Come curious. Leave capable.">
      <p
        data-reveal-support
        className="-mt-6 mb-10 max-w-2xl text-base leading-relaxed text-ink/65 md:-mt-8 md:mb-12 md:text-lg"
      >
        What you take away from a weekend with GDGOC APU.
      </p>
      <ul className="grid gap-10 md:grid-cols-3 md:gap-12">
        {benefits.map((benefit) => (
          <li
            data-reveal-item
            key={benefit}
            className="relative pt-6 text-lg leading-relaxed text-ink/85 md:text-xl"
          >
            <span
              data-connection-line
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-px origin-left bg-brand/35"
            />
            {benefit}
          </li>
        ))}
      </ul>
    </Section>
  )
}
