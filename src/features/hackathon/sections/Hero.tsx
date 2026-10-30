import { event } from '../content'
import { audienceRule } from '../../../../shared/portal/notice.ts'
import { container } from '../../../components/ui/styles'
import { Registration } from '../components/Registration'
import { InnovationArtwork } from '../components/InnovationArtwork'

export function Hero() {
  return (
    <section
      id="about"
      aria-labelledby="event-title"
      className="poster-surface relative isolate overflow-hidden"
    >
      <div
        aria-hidden="true"
        className="hero-wash pointer-events-none absolute inset-0 -z-10"
      >
        <div className="hero-wash__blue" />
        <div className="hero-wash__pink" />
        <div className="hero-wash__yellow" />
        <div className="hero-wash__green" />
      </div>
      <div
        className={`${container} grid items-start gap-8 pt-5 pb-8 md:pt-6 md:pb-10 lg:grid-cols-[1.15fr_1fr] lg:gap-12`}
      >
        <div className="relative self-center z-10 lg:pt-2">
          <p
            data-hero-eyebrow
            className="mb-4 text-sm font-medium tracking-wide text-ink/55"
          >
            GDG on Campus · Asia Pacific University
          </p>
          <h1
            id="event-title"
            data-hero-title
            className="font-display text-[clamp(2.5rem,5.1vw,5.2rem)] leading-[1.07] font-bold tracking-[-0.04em] text-balance text-ink"
          >
            APU <span className="text-brand">Cloud</span> Innovation Hackathon{' '}
            <span className="text-rose">2026</span>
          </h1>
          <p
            data-hero-copy
            className="mt-5 max-w-lg text-lg leading-relaxed text-ink/75 sm:text-xl"
          >
            {event.description}
          </p>
          <div
            data-hero-copy
            className="mt-7 flex flex-wrap items-center gap-5"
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
          <p data-hero-copy className="mt-4 text-sm font-medium text-ink/70">
            {audienceRule}
          </p>
        </div>
        <div
          data-hero-art
          className="mx-auto w-full max-w-xs sm:max-w-md lg:max-w-lg"
        >
          <div
            className="sculpture-viewport sculpture-viewport--hero"
            aria-hidden="true"
          >
            <InnovationArtwork />
          </div>
        </div>
      </div>
      <div data-hero-meta className="border-t border-ink/10 bg-white/80">
        <div
          className={`${container} flex flex-col gap-3 py-4 text-sm text-ink/75 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-8 sm:gap-y-2`}
        >
          <p data-hero-meta-item>
            <span className="font-semibold text-brand">When</span>{' '}
            <span className="font-medium text-ink">{event.date}</span>
          </p>
          <p data-hero-meta-item>
            <span className="font-semibold text-[#8a5200]">Where</span>{' '}
            <span className="font-medium text-ink">{event.venue}</span>
          </p>
          <p data-hero-meta-item className="sm:ml-auto">
            <span className="font-semibold text-leaf">Organised by</span>{' '}
            <span className="font-medium text-ink">{event.organizer}</span>
            <span className="text-ink/60">
              {' '}
              · supported by {event.supportingOrganization}
            </span>
          </p>
        </div>
      </div>
    </section>
  )
}
