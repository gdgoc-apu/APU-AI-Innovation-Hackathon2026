/** Pin only when the entire stage fits below the header. */
export function shouldPinTimeline(opts: {
  desktop: boolean
  reduceMotion: boolean
  stageHeight: number
  availableHeight: number
}): boolean {
  return (
    opts.desktop &&
    !opts.reduceMotion &&
    opts.availableHeight > 0 &&
    opts.stageHeight <= opts.availableHeight
  )
}

/**
 * Pick the milestone whose center is nearest to the viewport mid of the track.
 * `centers` are each item's offsetLeft + offsetWidth/2.
 * `viewportMid` is scrollLeft + clientWidth/2.
 */
export function nearestMilestoneIndex(
  viewportMid: number,
  centers: readonly number[],
): number {
  if (centers.length === 0) return 0
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < centers.length; i++) {
    const d = Math.abs(centers[i]! - viewportMid)
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  }
  return best
}

export function initTimelineScroll() {
  const root = document.querySelector<HTMLElement>('#timeline')
  const track = root?.querySelector<HTMLElement>('[data-track]')
  const runway = root?.querySelector<HTMLElement>('[data-runway]')
  const stage = root?.querySelector<HTMLElement>('[data-stage]')
  if (!root || !track || !runway || !stage) return

  const header = document.querySelector<HTMLElement>('header')
  const hint = root.querySelector<HTMLElement>('[data-timeline-hint]')
  const dotsContainer = root.querySelector<HTMLElement>('[data-timeline-dots]')
  const dots = root.querySelectorAll<HTMLElement>('[data-dot]')
  const items = root.querySelectorAll<HTMLElement>('[data-milestone]')
  const desktop = window.matchMedia('(min-width: 768px)')
  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)')
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let max = 0
  let offset = 0
  let pinActive = false
  let hintDismissed = false
  let disposed = false
  let frame = 0
  let layoutTimer = 0

  const resetPinStyles = () => {
    Object.assign(stage.style, { position: '', top: '', minHeight: '' })
    Object.assign(track.style, { overflowX: '', scrollSnapType: '' })
    runway.style.height = ''
  }
  const syncNativeUI = () => {
    track.toggleAttribute(
      'data-at-end',
      track.scrollLeft + track.clientWidth >= track.scrollWidth - 2,
    )
    const centers = Array.from(
      items,
      (item) => item.offsetLeft + item.offsetWidth / 2,
    )
    const active = nearestMilestoneIndex(
      track.scrollLeft + track.clientWidth / 2,
      centers,
    )
    dots.forEach((dot, index) => {
      dot.toggleAttribute('data-active', index === active)
    })
  }
  const update = () => {
    if (!pinActive || max <= 0) return
    const progress = Math.min(
      1,
      Math.max(0, (offset - runway.getBoundingClientRect().top) / max),
    )
    track.scrollLeft = progress * max
    track.toggleAttribute('data-at-end', progress > 0.995)
  }
  const layout = () => {
    if (disposed) return
    resetPinStyles()
    pinActive = false
    // Measure without native-scroll affordances; they are not part of the pinned stage.
    if (hint) hint.hidden = true
    if (dotsContainer) dotsContainer.hidden = true
    offset = header?.offsetHeight ?? 0
    const availableHeight = window.innerHeight - offset
    const desktopLayout = desktop.matches && mouse.matches
    max = Math.max(0, track.scrollWidth - track.clientWidth)
    pinActive =
      max > 0 &&
      shouldPinTimeline({
        desktop: desktopLayout,
        reduceMotion: reduceMotion.matches,
        stageHeight: stage.scrollHeight,
        availableHeight,
      })
    root.dataset.timelineMode = !desktopLayout
      ? 'flow'
      : pinActive
        ? 'pinned'
        : 'native'
    if (!pinActive) {
      if (hint) hint.hidden = !desktopLayout || hintDismissed
      if (dotsContainer) dotsContainer.hidden = !desktopLayout
      if (desktopLayout) syncNativeUI()
      return
    }
    Object.assign(stage.style, {
      position: 'sticky',
      top: `${offset}px`,
      minHeight: `${availableHeight}px`,
    })
    Object.assign(track.style, { overflowX: 'hidden', scrollSnapType: 'none' })
    runway.style.height = `${stage.offsetHeight + max}px`
    update()
  }
  const scheduleLayout = () => {
    window.clearTimeout(layoutTimer)
    layoutTimer = window.setTimeout(layout, 50)
  }
  const onPageScroll = () => {
    if (frame) return
    frame = window.requestAnimationFrame(() => {
      frame = 0
      update()
    })
  }
  const hideHint = () => {
    if (pinActive) return
    hintDismissed = true
    if (hint) hint.hidden = true
  }
  const onTrackScroll = () => {
    if (pinActive) return
    hideHint()
    syncNativeUI()
  }

  window.addEventListener('scroll', onPageScroll, { passive: true })
  window.addEventListener('resize', scheduleLayout)
  window.addEventListener('load', scheduleLayout)
  desktop.addEventListener('change', layout)
  mouse.addEventListener('change', layout)
  reduceMotion.addEventListener('change', layout)
  track.addEventListener('scroll', onTrackScroll, { passive: true })
  track.addEventListener('pointerdown', hideHint, { passive: true })
  const observer =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(scheduleLayout)
  observer?.observe(track)
  if (header) observer?.observe(header)
  void document.fonts?.ready.then(() => {
    if (!disposed) layout()
  })
  layout()

  return () => {
    disposed = true
    window.clearTimeout(layoutTimer)
    window.cancelAnimationFrame(frame)
    observer?.disconnect()
    window.removeEventListener('scroll', onPageScroll)
    window.removeEventListener('resize', scheduleLayout)
    window.removeEventListener('load', scheduleLayout)
    desktop.removeEventListener('change', layout)
    mouse.removeEventListener('change', layout)
    reduceMotion.removeEventListener('change', layout)
    track.removeEventListener('scroll', onTrackScroll)
    track.removeEventListener('pointerdown', hideHint)
    resetPinStyles()
    delete root.dataset.timelineMode
    if (hint) hint.hidden = false
    if (dotsContainer) dotsContainer.hidden = false
  }
}
