import { tracks, type Accent } from '../content'
import { Section } from '../../../components/ui/Section'
const accents: Record<Accent, string> = {
  brand: 'bg-[#b9d4ff] border-[#4285F4] [--track-ink:#14357a]',
  leaf: 'bg-[#9ee0b8] border-[#34A853] [--track-ink:#0c4a28]',
  rose: 'bg-[#ffe08a] border-[#e0a800] [--track-ink:#5c4300]',
}
export function Tracks() {
  return (
    <Section id="tracks" title="Explore the challenges.">
      <p
        data-reveal-support
        className="-mt-6 mb-10 max-w-2xl text-base leading-relaxed text-ink/65 md:-mt-8 md:mb-12 md:text-lg"
      >
        Pick a challenge that fits your idea. Teams can explore any track.
      </p>
      <div className="grid items-start gap-5 md:-mb-16 md:auto-rows-[minmax(34rem,auto)] md:grid-cols-3 md:gap-6">
        {tracks.map((track) => (
          <article
            data-reveal-item
            key={track.id}
            className={`${accents[track.accent]} challenge-card chroma-card group relative flex min-h-72 flex-col overflow-hidden rounded-2xl border p-7 text-ink md:min-h-88`}
          >
            <svg
              viewBox="0 0 64 64"
              width="56"
              height="56"
              fill="none"
              aria-hidden="true"
              className="challenge-card__art mb-8 text-[var(--track-ink)]"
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
            <p className="mt-3 text-sm leading-relaxed text-ink/75">
              {track.description}
            </p>
            <details className="group/details mt-6 border-t border-current/15 pt-2">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[var(--track-ink)] [&::-webkit-details-marker]:hidden">
                Explore directions
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                  className="shrink-0 transition-transform duration-200 group-open/details:rotate-45"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </summary>
              <div className="pb-2 pt-3">
                <p className="text-xs font-medium text-ink/70">
                  Ideas to explore, not required features:
                </p>
                <ul className="mt-3 list-disc space-y-2 pl-4 text-sm leading-relaxed text-ink/80">
                  {track.ideas.map((idea) => (
                    <li key={idea}>{idea}</li>
                  ))}
                </ul>
                <a
                  href="/portal/"
                  className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--track-ink)] underline"
                >
                  Open your team workspace
                </a>
              </div>
            </details>
          </article>
        ))}
      </div>
    </Section>
  )
}
