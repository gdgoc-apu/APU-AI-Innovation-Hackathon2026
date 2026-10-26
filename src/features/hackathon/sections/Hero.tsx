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
        className={`${container} grid min-h-[76svh] items-center gap-6 py-12 md:py-16 lg:grid-cols-[1.15fr_1fr]`}
      >
        <div className="relative z-10">
          <h1
            id="event-title"
            className="font-display text-[clamp(2.5rem,5.1vw,5.2rem)] leading-[1.07] font-bold tracking-[-0.04em] text-balance"
          >
            APU <span className="text-[#7356ff]">AI</span> Innovation
            <br />
            <span className="bg-linear-to-r from-[#008eff] via-[#8855ff] to-[#f52dbe] bg-clip-text text-transparent">
              Hackathon
            </span>{' '}
            2026
          </h1>
          <p
            data-hero-copy
            className="mt-7 max-w-lg text-xl leading-snug font-medium tracking-tight sm:text-2xl"
          >
            {event.description}
          </p>
          <p
            data-hero-copy
            className="mt-5 max-w-md text-base leading-relaxed text-ink/75"
          >
            Build. Learn. Create impact. Bring your ideas to life with the GDGOC
            APU community.
          </p>
          <div
            data-hero-copy
            className="mt-8 flex flex-wrap items-center gap-6"
          >
            <Registration />
            <a
              href="#tracks"
              className="explore-link inline-flex min-h-11 items-center gap-2 border-b border-ink text-sm"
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
          className="mx-auto -mt-2 w-full max-w-xs sm:max-w-md lg:mt-0 lg:max-w-lg"
        >
          <InnovationArtwork />
        </div>
      </div>
      <div
        className={`${container} grid gap-4 border-t border-ink/15 py-5 text-sm sm:grid-cols-3`}
      >
        <p>
          <span className="mr-3 text-ink/65">When</span>
          {event.date}
        </p>
        <p>
          <span className="mr-3 text-ink/65">Where</span>
          {event.venue}
        </p>
        <p className="text-ink/65 sm:text-right">Organised by GDGOC APU</p>
      </div>
    </section>
  )
}
