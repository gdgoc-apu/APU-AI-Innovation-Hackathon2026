import { event } from '../content'
import { container } from '../../../components/ui/styles'
import { Registration } from '../components/Registration'
import { InnovationArtwork } from '../components/InnovationArtwork'

export function Hero() {
  return (
    <section
      id="about"
      aria-labelledby="event-title"
      className="relative isolate overflow-hidden border-b border-ink/15"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_75%_30%,#e3edff_0%,transparent_48%),radial-gradient(ellipse_at_15%_100%,#ffe9ef_0%,transparent_45%)]"
      />
      <div
        className={`${container} grid min-h-[76svh] items-center gap-6 py-12 md:py-16 lg:grid-cols-[1.15fr_1fr]`}
      >
        <div className="relative z-10">
          <p className="mb-7 text-sm font-medium text-ink/65">
            A place for your next big idea.
          </p>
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
          <p className="mt-7 text-sm text-ink/65">The theme</p>
          <p className="mt-2 max-w-lg text-xl leading-snug font-medium tracking-tight sm:text-2xl">
            {event.description}
          </p>
          <p className="mt-5 max-w-md text-base leading-relaxed text-ink/75">
            Build. Learn. Create impact. Bring your ideas to life with the GDGOC
            APU community.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-6">
            <Registration />
            <a href="#tracks" className="border-b border-ink pb-1 text-sm">
              Explore the challenges <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
        <div className="mx-auto -mt-2 w-full max-w-xs sm:max-w-md lg:mt-0 lg:max-w-lg">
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
