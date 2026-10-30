import { milestones, type MilestoneCategory } from '../content'
import { Section } from '../../../components/ui/Section'
import { MilestoneArt, MilestoneArtDefs } from '../components/MilestoneArt'

// Site palette (brand, hero violet, rose, leaf), one tone per kind of milestone.
const tones: Record<
  MilestoneCategory,
  { panel: string; dot: string; date: string }
> = {
  Registration: {
    panel: 'bg-panel-blue',
    dot: 'border-brand group-data-[state=past]:bg-brand group-hover:ring-brand/20',
    date: 'group-hover:text-brand',
  },
  Workshop: {
    panel: 'bg-panel-violet',
    dot: 'border-[#e0a800] group-data-[state=past]:bg-[#e0a800] group-hover:ring-[#e0a800]/25',
    date: 'group-hover:text-[#8a5200]',
  },
  Deadline: {
    panel: 'bg-panel-pink',
    dot: 'border-rose group-data-[state=past]:bg-rose group-hover:ring-rose/20',
    date: 'group-hover:text-rose',
  },
  Judging: {
    panel: 'bg-panel-green',
    dot: 'border-leaf group-data-[state=past]:bg-leaf group-hover:ring-leaf/20',
    date: 'group-hover:text-leaf',
  },
  Results: {
    panel: 'bg-panel-green',
    dot: 'border-leaf group-data-[state=past]:bg-leaf group-hover:ring-leaf/20',
    date: 'group-hover:text-leaf',
  },
}

const weekday = (iso: string, style: 'long' | 'short') =>
  new Date(
    Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)),
  ).toLocaleDateString('en-GB', { weekday: style, timeZone: 'UTC' })

// Matches the page container (max-w-7xl, px-6 / md:px-12) so the full-width
// track starts and ends on the same edges as the content around it.
const gutter =
  'px-6 scroll-px-6 timeline-desktop:px-[max(3rem,calc((100%-80rem)/2+3rem))] timeline-desktop:scroll-px-[max(3rem,calc((100%-80rem)/2+3rem))]'

export function Timeline({ hideTitle = false }: { hideTitle?: boolean }) {
  return (
    <Section
      id="timeline"
      title="The road from briefing to breakthrough."
      hideTitle={hideTitle}
      bleed
    >
      <div data-runway>
        <div data-stage className="flex flex-col justify-center">
          <MilestoneArtDefs />
          <ol
            data-track
            tabIndex={0}
            aria-label="Hackathon timeline"
            className={`relative grid grid-cols-1 gap-y-8 overflow-visible py-3 focus-visible:outline-offset-[-2px] timeline-desktop:snap-x timeline-desktop:snap-mandatory timeline-desktop:auto-cols-[18rem] timeline-desktop:grid-flow-col timeline-desktop:grid-cols-none timeline-desktop:grid-rows-[auto_2.5rem_auto] timeline-desktop:gap-x-(--gap) timeline-desktop:gap-y-0 timeline-desktop:overflow-x-auto timeline-desktop:overscroll-x-contain timeline-desktop:pb-6 timeline-desktop:[--gap:5rem] timeline-desktop:[mask-image:linear-gradient(to_right,transparent,black_2rem,black_calc(100%-5rem),transparent)] timeline-desktop:[scrollbar-width:none] timeline-desktop:data-[at-end]:[mask-image:linear-gradient(to_right,transparent,black_2rem)] timeline-desktop:[&::-webkit-scrollbar]:hidden ${gutter}`}
          >
            {milestones.map((item, index) => {
              const tone = tones[item.category]
              // Mobile entries stay in page flow; only desktop alternates around the track.
              const cardOnTop = index % 2 === 0
              return (
                <li
                  key={item.id}
                  data-milestone
                  data-reveal-item
                  data-start={item.dateTime.slice(0, 10)}
                  data-end={item.end}
                  className="group relative grid grid-cols-[4rem_minmax(0,1fr)] items-start gap-x-4 timeline-desktop:row-span-3 timeline-desktop:snap-start timeline-desktop:grid-cols-none timeline-desktop:grid-rows-subgrid timeline-desktop:items-stretch timeline-desktop:gap-x-0"
                >
                  <div
                    className={`relative col-start-2 row-start-1 flex min-w-0 flex-col timeline-desktop:col-start-1 ${
                      cardOnTop
                        ? 'timeline-desktop:row-start-1 timeline-desktop:justify-end timeline-desktop:pb-5'
                        : 'timeline-desktop:row-start-3 timeline-desktop:justify-start timeline-desktop:pt-5'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute top-0 left-1/2 hidden h-5 w-px -translate-x-1/2 bg-ink/20 transition-colors duration-300 group-hover:bg-ink/40 timeline-desktop:block ${
                        cardOnTop
                          ? 'timeline-desktop:top-auto timeline-desktop:bottom-0'
                          : ''
                      }`}
                    />
                    <article
                      className={`relative isolate flex min-w-0 flex-col overflow-hidden rounded-2xl p-4 transition-[translate,background-color,box-shadow] timeline-desktop:min-h-64 timeline-desktop:p-6 duration-300 ease-out [--paper:#fffef8] group-hover:shadow-[0_22px_40px_-24px_rgba(25,25,25,0.45)] group-data-[state=next]:bg-ink group-data-[state=next]:[--paper:#2b2b2b] group-data-[state=next]:text-canvas group-data-[state=now]:bg-ink group-data-[state=now]:[--paper:#2b2b2b] group-data-[state=now]:text-canvas ${
                        cardOnTop
                          ? 'timeline-desktop:group-hover:-translate-y-1.5'
                          : 'timeline-desktop:group-hover:translate-y-1.5'
                      } ${tone.panel}`}
                    >
                      <MilestoneArt
                        id={item.id}
                        className="absolute -right-2 -bottom-3 -z-10 size-16 opacity-25 transition-[translate,rotate,opacity] timeline-desktop:size-28 timeline-desktop:opacity-45 duration-500 ease-out group-hover:-translate-y-2 group-hover:-rotate-6 group-hover:opacity-90 group-data-[state=next]:opacity-60 group-data-[state=now]:opacity-60"
                      />

                      <h3 className="text-lg leading-snug font-semibold tracking-tight text-balance timeline-desktop:text-xl">
                        {item.title}
                      </h3>
                      <p className="mt-2 max-w-[28ch] text-sm leading-relaxed opacity-75">
                        {item.description}
                      </p>
                      <p className="mt-auto pt-4 text-sm timeline-desktop:pt-6">
                        <span
                          data-status
                          className="block font-semibold empty:hidden"
                        />
                        <span className="opacity-70 timeline-desktop:whitespace-nowrap">
                          {item.category} ·{' '}
                          {item.end
                            ? `${weekday(item.dateTime, 'short')}–${weekday(item.end, 'short')}`
                            : weekday(item.dateTime, 'long')}
                        </span>
                      </p>
                    </article>
                  </div>

                  <div
                    aria-hidden="true"
                    className="absolute top-0 -bottom-8 left-18 w-px timeline-desktop:hidden"
                  >
                    <span className="absolute inset-0 bg-ink/12 group-first:top-7 group-last:bottom-[calc(100%-1.75rem)]" />
                    <span
                      className={`absolute top-7 left-1/2 size-3 -translate-1/2 rounded-full border-2 bg-canvas ${tone.dot}`}
                    />
                  </div>

                  <div
                    aria-hidden="true"
                    className="relative row-start-2 hidden timeline-desktop:block"
                  >
                    <span className="absolute top-1/2 right-[calc(var(--gap)*-1)] left-0 h-0.5 -translate-y-1/2 bg-ink/12 group-first:left-1/2 group-last:right-1/2" />
                    <span className="absolute top-1/2 right-[calc(-50%-var(--gap))] left-1/2 h-0.5 origin-left -translate-y-1/2 scale-x-0 bg-linear-to-r from-brand via-[#e0a800] to-rose transition-transform duration-700 ease-out group-last:hidden group-data-[state=past]:scale-x-100" />
                    <span
                      className={`absolute top-1/2 left-1/2 size-5 -translate-1/2 rounded-full border-[3px] bg-canvas ring-0 transition-[scale,box-shadow] duration-300 ease-out group-hover:scale-125 group-hover:ring-8 ${tone.dot}`}
                    />
                  </div>

                  <p
                    className={`col-start-1 row-start-1 flex min-w-0 flex-col items-start pt-4 text-left timeline-desktop:items-center timeline-desktop:text-center ${
                      cardOnTop
                        ? 'timeline-desktop:row-start-3 timeline-desktop:justify-start'
                        : 'timeline-desktop:justify-end timeline-desktop:pt-0 timeline-desktop:pb-4'
                    }`}
                  >
                    <time
                      dateTime={item.dateTime}
                      className={`text-lg leading-snug font-semibold tracking-tight tabular-nums transition-colors duration-300 group-data-[state=past]:text-ink/55 timeline-desktop:text-3xl ${tone.date}`}
                    >
                      {item.date}
                    </time>
                    {item.time && (
                      <span className="mt-1 text-xs font-medium text-ink/70 timeline-desktop:text-sm">
                        {item.time}
                      </span>
                    )}
                  </p>
                </li>
              )
            })}
          </ol>
          <p
            data-timeline-hint
            className="mt-2 hidden px-6 text-center text-sm text-ink/55 timeline-desktop:block"
          >
            Swipe for dates
          </p>
          <div
            data-timeline-dots
            className="mt-3 hidden justify-center gap-2 px-6 timeline-desktop:flex"
            aria-hidden="true"
          >
            {milestones.map((item) => (
              <span
                key={item.id}
                data-dot
                className="size-2 rounded-full bg-ink/20 data-[active]:bg-ink"
              />
            ))}
          </div>
        </div>
      </div>
    </Section>
  )
}
