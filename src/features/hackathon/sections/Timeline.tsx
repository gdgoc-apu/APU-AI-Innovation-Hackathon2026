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
    dot: 'border-signal-violet group-data-[state=past]:bg-signal-violet group-hover:ring-signal-violet/20',
    date: 'group-hover:text-signal-violet',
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
  const DAY = 864e5
  const d = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
  const t = d(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date()))
  const days = (n) => (n === 1 ? 'Tomorrow' : 'In ' + n + ' days')

  let next = null
  track.querySelectorAll('[data-milestone]').forEach((el) => {
    const s = d(el.dataset.start)
    const e = d(el.dataset.end || el.dataset.start)
    let state, text
    if (t > e) [state, text] = ['past', 'Done']
    else if (t >= s) [state, text] = ['now', s === e ? 'Today' : 'Happening now']
    else if (!next) [state, text] = ['next', days((s - t) / DAY)]
    else [state, text] = ['upcoming', days((s - t) / DAY)]
    if (state === 'next' || state === 'now') next = next || el
    if (state === 'now') el.setAttribute('aria-current', 'step')
    el.dataset.state = state
    // The dark card shows "next" visually; screen readers get it in words.
    const status = el.querySelector('[data-status]')
    status.textContent = text
    if (state === 'next') status.insertAdjacentHTML('afterbegin', '<span class="sr-only">Up next: </span>')
  })

  // Scroll travel: pin the stage while the page scrolls past a runway as tall
  // as the hidden overflow, and map that vertical distance onto the track.
  // Runs on every viewport — including large screens — so vertical scroll
  // advances the timeline before the next section, same as on mobile.
  const runway = root.querySelector('[data-runway]')
  const stage = root.querySelector('[data-stage]')
  const header = document.querySelector('header')
  let max = 0
  let offset = 0
  const update = () => {
    if (max <= 0) return
    const p = Math.min(1, Math.max(0, (offset - runway.getBoundingClientRect().top) / max))
    track.scrollLeft = p * max
    track.toggleAttribute('data-at-end', p > 0.995)
  }
  const layout = () => {
    Object.assign(stage.style, { position: '', top: '', minHeight: '' })
    Object.assign(track.style, { overflowX: '', scrollSnapType: '' })
    runway.style.height = ''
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
            aria-label="Hackathon timeline, scroll sideways for more dates"
            className={`grid snap-x snap-mandatory auto-cols-[16.5rem] grid-flow-col grid-rows-[auto_2.5rem_auto] gap-x-(--gap) overflow-x-auto overscroll-x-contain pt-3 pb-6 [--gap:3rem] [mask-image:linear-gradient(to_right,transparent,black_2rem,black_calc(100%-5rem),transparent)] [scrollbar-width:none] focus-visible:outline-offset-[-2px] data-[at-end]:[mask-image:linear-gradient(to_right,transparent,black_2rem)] sm:auto-cols-[18rem] md:[--gap:5rem] [&::-webkit-scrollbar]:hidden ${gutter}`}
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
                    <span className="absolute top-1/2 right-[calc(-50%-var(--gap))] left-1/2 h-0.5 origin-left -translate-y-1/2 scale-x-0 bg-linear-to-r from-brand via-signal-violet to-rose transition-transform duration-700 ease-out group-last:hidden group-data-[state=past]:scale-x-100" />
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
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: timelineScript }} />
    </Section>
  )
}
