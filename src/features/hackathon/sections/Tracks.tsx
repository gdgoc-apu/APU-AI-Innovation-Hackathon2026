import { tracks, type Accent } from '../content'
import { Section } from '../../../components/ui/Section'
const accents: Record<Accent, string> = {
  brand: 'bg-panel-blue border-[#a1b9e6] [--track-ink:#274a9d]',
  leaf: 'bg-panel-violet border-[#bda6df] [--track-ink:#63399c]',
  rose: 'bg-panel-pink border-[#dca7c4] [--track-ink:#8d2c65]',
}
export function Tracks() {
  return (
    <Section id="tracks" title="Explore the challenges.">
      <div className="grid gap-5 md:grid-cols-3">
        {tracks.map((track) => (
          <article
            data-reveal-item
            key={track.id}
            className={`${accents[track.accent]} challenge-card group relative flex min-h-80 flex-col overflow-hidden rounded-2xl border p-7 text-ink md:min-h-96`}
          >
            <svg
              viewBox="0 0 64 64"
              width="64"
              height="64"
              fill="none"
              aria-hidden="true"
              className="challenge-card__art mb-10 text-[var(--track-ink)]"
            >
              <path
                d="m32 5 25 14v28L32 61 7 47V19L32 5Z"
                stroke="currentColor"
              />
              <path
                d="m7 19 25 14 25-14M32 33v28M19 12l26 14v28M45 12 19 26v28"
                stroke="currentColor"
                strokeWidth=".7"
              />
            </svg>
            <h3 className="font-display text-2xl leading-tight font-semibold tracking-tight text-[var(--track-ink)]">
              {track.title}
            </h3>
            <p className="mt-4 text-sm leading-relaxed text-ink/75">
              {track.description}
            </p>
          </article>
        ))}
      </div>
    </Section>
  )
}
