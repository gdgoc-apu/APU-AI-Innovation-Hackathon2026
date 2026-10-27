import { milestones } from './content'
import { milestoneState } from './timeline-state'

export function initTimeline() {
  const root = document.querySelector<HTMLElement>('#timeline')
  if (!root) return
  const update = () => {
    const now = Date.now()
    const states = milestones.map((item) => milestoneState(item, now))
    let next = states.findIndex((state) => state.phase === 'now')
    if (next < 0) next = states.findIndex((state) => state.phase === 'upcoming')
    root
      .querySelectorAll<HTMLElement>('[data-milestone]')
      .forEach((row, index) => {
        const state = states[index]
        if (!state) return
        row.dataset.state = index === next ? 'next' : state.phase
        const status = row.querySelector<HTMLElement>('[data-status]')
        if (status)
          status.textContent =
            index === next && state.phase === 'upcoming'
              ? 'Up next'
              : state.label
        if (index === next) row.setAttribute('aria-current', 'step')
        else row.removeAttribute('aria-current')
      })
  }
  update()
  window.setInterval(() => {
    if (!document.hidden) update()
  }, 60000)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) update()
  })
}
