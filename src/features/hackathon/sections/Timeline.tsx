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

// Static page: statuses and scroll travel are wired up on load. Without JS the
// full schedule still renders and scrolls sideways by touch, trackpad or keyboard.
const timelineScript = `(() => {
  const root = document.getElementById('timeline')
  const track = root && root.querySelector('[data-track]')
  if (!track) return
  const hint = root.querySelector('[data-timeline-hint]')
  const dots = root.querySelectorAll('[data-timeline-dots] [data-dot]')
  const items = () => root.querySelectorAll('[data-milestone]')
  const syncDots = () => {
    const list = items()
    const centers = []
    list.forEach((el) => {
      centers.push(el.offsetLeft + el.offsetWidth / 2)
    })
    const mid = track.scrollLeft + track.clientWidth / 2
    // mirrors nearestMilestoneIndex(mid, centers)
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < centers.length; i++) {
      const d = Math.abs(centers[i] - mid)
      if (d < bestDist) {
        bestDist = d
        best = i
      }
    }
    dots.forEach((dot, i) => {
      if (i === best) dot.setAttribute('data-active', '')
      else dot.removeAttribute('data-active')
    })
  }
  const hideHint = () => {
    if (hint) hint.hidden = true
  }
  // Scroll travel: on desktop, pin the stage while the page scrolls past a
  // runway as tall as the hidden overflow, then map that travel onto the track.
  const runway = root.querySelector('[data-runway]')
  const stage = root.querySelector('[data-stage]')
  const header = document.querySelector('header')
  let max = 0
  let offset = 0
  let pinActive = false
  const update = () => {
    if (!pinActive || max <= 0) return
    const p = Math.min(1, Math.max(0, (offset - runway.getBoundingClientRect().top) / max))
    track.scrollLeft = p * max
    track.toggleAttribute('data-at-end', p > 0.995)
  }
  const layout = () => {
    Object.assign(stage.style, { position: '', top: '', minHeight: '' })
    Object.assign(track.style, { overflowX: '', scrollSnapType: '' })
    runway.style.height = ''
    pinActive = false
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
    const desktop = matchMedia('(min-width: 768px)').matches
    // mirrors shouldPinTimeline()
    if (!desktop || reduceMotion) {
      track.toggleAttribute(
        'data-at-end',
        track.scrollLeft + track.clientWidth >= track.scrollWidth - 2,
      )
      syncDots()
      return
    }
    offset = header ? header.offsetHeight : 0
    // Force a reflow so scrollWidth reflects the full milestone row.
    void track.offsetWidth
    max = Math.max(0, track.scrollWidth - track.clientWidth)
    if (max <= 0) return
    const view = Math.max(innerHeight - offset, stage.scrollHeight)
    Object.assign(stage.style, {
      position: 'sticky',
      top: offset + 'px',
      minHeight: view + 'px',
    })
    Object.assign(track.style, { overflowX: 'hidden', scrollSnapType: 'none' })
    runway.style.height = stage.offsetHeight + max + 'px'
    pinActive = true
    update()
  }
  let queued = false
  let layoutTimer = 0
  const scheduleLayout = () => {
    clearTimeout(layoutTimer)
    layoutTimer = setTimeout(layout, 50)
  }
  addEventListener('scroll', () => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => ((queued = false), update()))
  }, { passive: true })
  track.addEventListener(
    'scroll',
    () => {
      hideHint()
      if (!pinActive) {
        track.toggleAttribute(
          'data-at-end',
          track.scrollLeft + track.clientWidth >= track.scrollWidth - 2,
        )
        syncDots()
      }
    },
    { passive: true },
  )
  track.addEventListener('pointerdown', hideHint, { passive: true })
  addEventListener('resize', scheduleLayout)
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(scheduleLayout).observe(track)
  }
  addEventListener('load', scheduleLayout)
  // After fonts / reveal animations settle, remeasure horizontal overflow.
  requestAnimationFrame(() => requestAnimationFrame(layout))
  setTimeout(layout, 400)
  layout()
})()`

const weekday = (iso: string, style: 'long' | 'short') =>
  new Date(
    Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)),
  ).toLocaleDateString('en-GB', { weekday: style, timeZone: 'UTC' })

// Matches the page container (max-w-7xl, px-6 / md:px-12) so the full-width
// track starts and ends on the same edges as the content around it.
const gutter =
  'px-6 scroll-px-6 md:px-[max(3rem,calc((100%-80rem)/2+3rem))] md:scroll-px-[max(3rem,calc((100%-80rem)/2+3rem))]'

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
            aria-label="Hackathon timeline, swipe sideways for more dates"
            className={`grid snap-x snap-mandatory auto-cols-[min(17rem,78vw)] grid-flow-col grid-rows-[auto_2.5rem_auto] gap-x-(--gap) overflow-x-auto overscroll-x-contain pt-3 pb-6 [--gap:3rem] [mask-image:linear-gradient(to_right,transparent,black_2rem,black_calc(100%-5rem),transparent)] [scrollbar-width:none] focus-visible:outline-offset-[-2px] data-[at-end]:[mask-image:linear-gradient(to_right,transparent,black_2rem)] sm:auto-cols-[18rem] md:[--gap:5rem] [&::-webkit-scrollbar]:hidden ${gutter}`}
          >
            {milestones.map((item, index) => {
              const tone = tones[item.category]
              // Even milestones put the card above the line and the date below; odd ones flip.
              const cardOnTop = index % 2 === 0
              return (
                <li
                  key={item.id}
                  data-milestone
                  data-reveal-item
                  data-start={item.dateTime.slice(0, 10)}
                  data-end={item.end}
                  className="group relative row-span-3 grid snap-start grid-rows-subgrid"
                >
                  <div
                    className={`relative flex flex-col ${
                      cardOnTop
                        ? 'row-start-1 justify-end pb-5'
                        : 'row-start-3 justify-start pt-5'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute left-1/2 h-5 w-px -translate-x-1/2 bg-ink/20 transition-colors duration-300 group-hover:bg-ink/40 ${
                        cardOnTop ? 'bottom-0' : 'top-0'
                      }`}
                    />
                    <article
                      className={`relative isolate flex min-h-64 flex-col overflow-hidden rounded-2xl p-6 transition-[translate,background-color,box-shadow] duration-300 ease-out [--paper:#fffef8] group-hover:shadow-[0_22px_40px_-24px_rgba(25,25,25,0.45)] group-data-[state=next]:bg-ink group-data-[state=next]:[--paper:#2b2b2b] group-data-[state=next]:text-canvas group-data-[state=now]:bg-ink group-data-[state=now]:[--paper:#2b2b2b] group-data-[state=now]:text-canvas ${
                        cardOnTop
                          ? 'group-hover:-translate-y-1.5'
                          : 'group-hover:translate-y-1.5'
                      } ${tone.panel}`}
                    >
                      <MilestoneArt
                        id={item.id}
                        className="absolute -right-2 -bottom-3 -z-10 size-28 opacity-45 transition-[translate,rotate,opacity] duration-500 ease-out group-hover:-translate-y-2 group-hover:-rotate-6 group-hover:opacity-90 group-data-[state=next]:opacity-60 group-data-[state=now]:opacity-60"
                      />

                      <h3 className="text-xl leading-snug font-semibold tracking-tight text-balance">
                        {item.title}
                      </h3>
                      <p className="mt-2 max-w-[28ch] text-sm leading-relaxed opacity-75">
                        {item.description}
                      </p>
                      <p className="mt-auto pt-6 text-sm">
                        <span
                          data-status
                          className="block font-semibold empty:hidden"
                        />
                        <span className="whitespace-nowrap opacity-70">
                          {item.category} ·{' '}
                          {item.end
                            ? `${weekday(item.dateTime, 'short')}–${weekday(item.end, 'short')}`
                            : weekday(item.dateTime, 'long')}
                        </span>
                      </p>
                    </article>
                  </div>

                  <div aria-hidden="true" className="relative row-start-2">
                    <span className="absolute top-1/2 right-[calc(var(--gap)*-1)] left-0 h-0.5 -translate-y-1/2 bg-ink/12 group-first:left-1/2 group-last:right-1/2" />
                    <span className="absolute top-1/2 right-[calc(-50%-var(--gap))] left-1/2 h-0.5 origin-left -translate-y-1/2 scale-x-0 bg-linear-to-r from-brand via-[#e0a800] to-rose transition-transform duration-700 ease-out group-last:hidden group-data-[state=past]:scale-x-100" />
                    <span
                      className={`absolute top-1/2 left-1/2 size-5 -translate-1/2 rounded-full border-[3px] bg-canvas ring-0 transition-[scale,box-shadow] duration-300 ease-out group-hover:scale-125 group-hover:ring-8 ${tone.dot}`}
                    />
                  </div>

                  <p
                    className={`flex flex-col items-center text-center ${
                      cardOnTop
                        ? 'row-start-3 justify-start pt-4'
                        : 'row-start-1 justify-end pb-4'
                    }`}
                  >
                    <time
                      dateTime={item.dateTime}
                      className={`text-3xl font-semibold tracking-tight tabular-nums transition-colors duration-300 group-data-[state=past]:text-ink/55 ${tone.date}`}
                    >
                      {item.date}
                    </time>
                    {item.time && (
                      <span className="mt-1 text-sm font-medium text-ink/70">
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
            className="mt-2 px-6 text-center text-sm text-ink/55 md:hidden"
          >
            Swipe for dates
          </p>
          <div
            data-timeline-dots
            className="mt-3 flex justify-center gap-2 px-6 md:hidden"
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
      <script dangerouslySetInnerHTML={{ __html: timelineScript }} />
    </Section>
  )
}
