import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { initTimelineScroll } from '../src/features/hackathon/timeline-scroll.ts'

class ElementStub extends EventTarget {
  style = {
    position: '',
    top: '',
    minHeight: '',
    overflowX: '',
    scrollSnapType: '',
    height: '',
  }
  dataset: Record<string, string> = {}
  hidden = false
  scrollLeft = 0
  scrollWidth = 2000
  clientWidth = 1000
  offsetLeft = 0
  offsetWidth = 288
  attributes = new Set<string>()
  naturalHeight = 628
  top = 89

  get scrollHeight() {
    return Math.max(
      this.naturalHeight,
      Number.parseFloat(this.style.minHeight) || 0,
    )
  }
  get offsetHeight() {
    return this.scrollHeight
  }
  getBoundingClientRect() {
    return { top: this.top }
  }
  toggleAttribute(name: string, enabled: boolean) {
    if (enabled) this.attributes.add(name)
    else this.attributes.delete(name)
    return enabled
  }
}

class MediaQueryStub extends EventTarget {
  matches: boolean
  constructor(matches: boolean) {
    super()
    this.matches = matches
  }
  change(matches: boolean) {
    this.matches = matches
    this.dispatchEvent(new Event('change'))
  }
}

function mountTimeline(
  t: TestContext,
  { desktop = true, height = 900, mouse = true } = {},
) {
  const stage = new ElementStub()
  const track = new ElementStub()
  const runway = new ElementStub()
  const hint = new ElementStub()
  const dotsContainer = new ElementStub()
  const header = new ElementStub()
  header.naturalHeight = 89
  const desktopQuery = new MediaQueryStub(desktop)
  const inputQuery = new MediaQueryStub(mouse)
  const motionQuery = new MediaQueryStub(false)
  const elements = new Map([
    ['[data-stage]', stage],
    ['[data-track]', track],
    ['[data-runway]', runway],
    ['[data-timeline-hint]', hint],
    ['[data-timeline-dots]', dotsContainer],
  ])
  const root = Object.assign(new ElementStub(), {
    querySelector: (selector: string) => elements.get(selector) ?? null,
    querySelectorAll: () => [],
  })
  const windowStub = Object.assign(new EventTarget(), {
    innerHeight: height,
    matchMedia: (query: string) => {
      if (query.includes('min-width')) return desktopQuery
      if (query.includes('pointer: fine')) return inputQuery
      return motionQuery
    },
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
    cancelAnimationFrame: clearTimeout,
  })
  const globals = {
    window: windowStub,
    document: {
      querySelector: (selector: string) =>
        selector === '#timeline' ? root : header,
    },
  }
  const descriptors = new Map(
    Object.keys(globals).map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  )
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, value })
  }

  t.after(() => {
    cleanup?.()
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    }
  })
  const cleanup = initTimelineScroll()
  return {
    root,
    stage,
    track,
    runway,
    hint,
    dotsContainer,
    motionQuery,
    desktopQuery,
    inputQuery,
    windowStub,
    cleanup,
  }
}

test('a live reduced-motion change releases pinning without a resize or reload', (t) => {
  const dom = mountTimeline(t)
  assert.equal(dom.stage.style.position, 'sticky')
  assert.equal(dom.root.dataset.timelineMode, 'pinned')
  dom.track.scrollLeft = 300

  dom.motionQuery.change(true)

  assert.equal(dom.root.dataset.timelineMode, 'native')
  assert.equal(dom.stage.style.position, '')
  assert.equal(dom.stage.style.minHeight, '')
  assert.equal(dom.runway.style.height, '')
  assert.equal(dom.track.style.overflowX, '')
  assert.equal(dom.track.scrollLeft, 300)
  assert.equal(dom.dotsContainer.hidden, false)

  dom.motionQuery.change(false)
  assert.equal(dom.stage.style.position, 'sticky')
})

test('short desktops retain a native horizontal track and no tall runway', (t) => {
  const dom = mountTimeline(t, { height: 600 })
  assert.equal(dom.root.dataset.timelineMode, 'native')
  assert.equal(dom.stage.style.position, '')
  assert.equal(dom.runway.style.height, '')
  assert.equal(dom.track.style.overflowX, '')
  assert.equal(dom.hint.hidden, false)
  assert.equal(dom.dotsContainer.hidden, false)
})

test('mobile uses normal page flow without carousel controls, and responds to breakpoint changes', (t) => {
  const dom = mountTimeline(t, { desktop: false })
  assert.equal(dom.root.dataset.timelineMode, 'flow')
  assert.equal(dom.hint.hidden, true)
  assert.equal(dom.dotsContainer.hidden, true)
  assert.equal(dom.stage.style.position, '')
  dom.desktopQuery.change(true)
  assert.equal(dom.root.dataset.timelineMode, 'pinned')
  dom.desktopQuery.change(false)
  assert.equal(dom.root.dataset.timelineMode, 'flow')
  assert.equal(dom.runway.style.height, '')
})

test('touch-first tablets show every milestone in normal page flow', (t) => {
  const dom = mountTimeline(t, { desktop: true, mouse: false, height: 1180 })
  assert.equal(dom.root.dataset.timelineMode, 'flow')
  assert.equal(dom.stage.style.position, '')
  assert.equal(dom.runway.style.height, '')
  assert.equal(dom.track.style.overflowX, '')
  assert.equal(dom.hint.hidden, true)
  assert.equal(dom.dotsContainer.hidden, true)
})

test('input-capability changes release or restore desktop pinning immediately', (t) => {
  const dom = mountTimeline(t)
  assert.equal(dom.root.dataset.timelineMode, 'pinned')
  dom.inputQuery.change(false)
  assert.equal(dom.root.dataset.timelineMode, 'flow')
  assert.equal(dom.runway.style.height, '')
  dom.inputQuery.change(true)
  assert.equal(dom.root.dataset.timelineMode, 'pinned')
})

test('viewport-height changes recalculate whether the stage fits', async (t) => {
  const dom = mountTimeline(t)
  dom.windowStub.innerHeight = 600
  dom.windowStub.dispatchEvent(new Event('resize'))
  await new Promise((resolve) => setTimeout(resolve, 80))
  assert.equal(dom.root.dataset.timelineMode, 'native')
  dom.windowStub.innerHeight = 900
  dom.windowStub.dispatchEvent(new Event('resize'))
  await new Promise((resolve) => setTimeout(resolve, 80))
  assert.equal(dom.root.dataset.timelineMode, 'pinned')
})

test('cleanup restores the native layout and removes media listeners', (t) => {
  const dom = mountTimeline(t)
  dom.cleanup?.()
  assert.equal(dom.stage.style.position, '')
  assert.equal(dom.root.dataset.timelineMode, undefined)
  dom.motionQuery.change(true)
  dom.motionQuery.change(false)
  dom.inputQuery.change(false)
  dom.inputQuery.change(true)
  assert.equal(dom.stage.style.position, '')
  assert.equal(dom.runway.style.height, '')
})
