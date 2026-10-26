import { milestones } from '../content'
import { Section } from '../../../components/ui/Section'
export function Timeline() {
  return (
    <Section id="timeline" title="From first thought to final pitch.">
      <ol className="grid gap-8 md:grid-cols-3 md:gap-12">
        {milestones.map((item, index) => (
          <li
            data-reveal-item
            key={item.id}
            className="relative flex flex-col gap-6 pt-6"
          >
            <span
              data-connection-line
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-px origin-left bg-brand/40"
            />
            <span className="flex size-11 items-center justify-center rounded-full border border-ink/20 text-sm text-brand">
              {index + 1}
            </span>
            <div>
              <h3 className="text-2xl font-semibold">{item.title}</h3>
              <p className="mt-2 text-ink/60">{item.description}</p>
            </div>
          </li>
        ))}
      </ol>
    </Section>
  )
}
