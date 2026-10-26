import { benefits } from '../content'
import { Section } from '../../../components/ui/Section'
export function Benefits() {
  return (
    <Section id="community" title="Come curious. Leave capable.">
      <ul className="grid gap-8 md:grid-cols-3">
        {benefits.map((benefit) => (
          <li
            key={benefit}
            className="border-t border-brand/40 pt-6 text-xl leading-relaxed"
          >
            {benefit}
          </li>
        ))}
      </ul>
    </Section>
  )
}
