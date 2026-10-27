import { benefits } from '../content'
import { Section } from '../../../components/ui/Section'
const benefitTones = [
  'bg-[#ffe08a] text-[#5c4300]',
  'bg-[#9ee0b8] text-[#0c4a28]',
  'bg-[#ffc7c2] text-[#8a241c]',
] as const
export function Benefits() {
  return (
    <Section id="community" title="Come curious. Leave capable.">
      <p
        data-reveal-support
        className="-mt-6 mb-10 max-w-2xl text-base leading-relaxed text-ink/65 md:-mt-8 md:mb-12 md:text-lg"
      >
        Build something of your own, with a community around you.
      </p>
      <ul className="grid gap-5 md:grid-cols-3 md:gap-6">
        {benefits.map((benefit, index) => (
          <li
            data-reveal-item
            key={benefit}
            className={`chroma-card relative flex min-h-60 flex-col justify-between overflow-hidden rounded-2xl p-7 text-lg leading-relaxed md:text-xl ${benefitTones[index]}`}
          >
            <svg
              aria-hidden="true"
              width="44"
              height="44"
              viewBox="0 0 44 44"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="mb-8"
            >
              {index === 0 ? (
                <>
                  <circle cx="22" cy="22" r="15" />
                  <path d="M22 7v30M7 22h30M11 11l22 22M11 33l22-22" />
                </>
              ) : index === 1 ? (
                <>
                  <circle cx="10" cy="12" r="5" />
                  <circle cx="34" cy="12" r="5" />
                  <circle cx="22" cy="34" r="5" />
                  <path d="M15 12h14M12 17l8 12M32 17l-8 12" />
                </>
              ) : (
                <>
                  <path d="M10 10h24v24H10zM16 4h24v24M16 22l5 5 9-11" />
                </>
              )}
            </svg>
            {benefit}
          </li>
        ))}
      </ul>
    </Section>
  )
}
