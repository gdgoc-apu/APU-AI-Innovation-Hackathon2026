import { event } from '../content'
import { container } from '../../../components/ui/styles'
import { Registration } from '../components/Registration'
import { InnovationArtwork } from '../components/InnovationArtwork'

export function Hero() {
  return (
    <section
      id="about"
      aria-labelledby="event-title"
      className="relative isolate overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="hero-wash pointer-events-none absolute inset-0 -z-10"
      >
        <div className="hero-wash__blue" />
        <div className="hero-wash__pink" />
      </div>
      <div
        className={`${container} grid min-h-[72svh] items-center gap-8 py-14 md:py-20 lg:grid-cols-[1.15fr_1fr] lg:gap-12`}
      >
        <div className="relative z-10">
          <p className="mb-5 text-sm font-medium tracking-wide text-ink/55">
            GDG on Campus · Asia Pacific University
          </p>
          <h1
            id="event-title"
            className="font-display text-[clamp(2.5rem,5.1vw,5.2rem)] leading-[1.07] font-bold tracking-[-0.04em] text-balance text-ink"
          >
            APU <span className="text-brand">AI</span> Innovation Hackathon{' '}
            <span className="text-ink/70">2026</span>
          </h1>
          <p
            data-hero-copy
            className="mt-7 max-w-lg text-lg leading-relaxed text-ink/75 sm:text-xl"
          >
            {event.description}
          </p>
          <div
            data-hero-copy
            className="mt-9 flex flex-wrap items-center gap-5"
          >
            <Registration />
            <a
              href="#tracks"
              className="explore-link inline-flex min-h-11 items-center gap-2 border-b border-ink/40 text-sm font-medium text-ink transition-colors hover:border-brand hover:text-brand"
            >
              Explore the challenges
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
          </div>
        </div>
        <div
          data-hero-art
          className="mx-auto w-full max-w-xs sm:max-w-md lg:max-w-lg"
        >
          <InnovationArtwork />
        </div>
      </div>
      <div className="border-t border-ink/10 bg-canvas/80">
        <div
          className={`${container} grid gap-5 py-6 text-sm sm:grid-cols-3 sm:gap-8`}
        >
          <p>
            <span className="mb-1 block text-xs font-medium tracking-wide text-ink/45 uppercase">
              When
            </span>
            <span className="font-medium text-ink">{event.date}</span>
          </p>
          <p>
            <span className="mb-1 block text-xs font-medium tracking-wide text-ink/45 uppercase">
              Where
            </span>
            <span className="font-medium text-ink">{event.venue}</span>
          </p>
          <p className="sm:text-right">
            <span className="mb-1 block text-xs font-medium tracking-wide text-ink/45 uppercase">
              Organised by
            </span>
            <span className="font-medium text-ink">GDGOC APU</span>
          </p>
        </div>
      </div>
    </section>
  )
}
