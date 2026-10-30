import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  shouldPinTimeline,
  nearestMilestoneIndex,
} from '../src/features/hackathon/timeline-scroll.ts'

const dimensions = { stageHeight: 500, availableHeight: 700 }

test('shouldPinTimeline only when desktop and motion allowed', () => {
  assert.equal(
    shouldPinTimeline({ ...dimensions, desktop: true, reduceMotion: false }),
    true,
  )
  assert.equal(
    shouldPinTimeline({ ...dimensions, desktop: false, reduceMotion: false }),
    false,
  )
  assert.equal(
    shouldPinTimeline({ ...dimensions, desktop: true, reduceMotion: true }),
    false,
  )
  assert.equal(
    shouldPinTimeline({ ...dimensions, desktop: false, reduceMotion: true }),
    false,
  )
})

test('short desktop viewports use native scrolling instead of clipping the stage', () => {
  const opts = {
    desktop: true,
    reduceMotion: false,
    stageHeight: 628,
    availableHeight: 511,
  }
  assert.equal(shouldPinTimeline(opts), false)
})

test('pinning allows an exact fit but rejects even one pixel of clipping', () => {
  const opts = {
    desktop: true,
    reduceMotion: false,
    stageHeight: 600,
    availableHeight: 600,
  }
  assert.equal(shouldPinTimeline(opts), true)
  assert.equal(shouldPinTimeline({ ...opts, availableHeight: 599 }), false)
})

test('a header that fills the viewport cannot enable pinning', () => {
  const opts = {
    desktop: true,
    reduceMotion: false,
    stageHeight: 500,
    availableHeight: 0,
  }
  assert.equal(shouldPinTimeline(opts), false)
})

test('nearestMilestoneIndex picks closest center', () => {
  const centers = [100, 300, 500]
  assert.equal(nearestMilestoneIndex(100, centers), 0)
  assert.equal(nearestMilestoneIndex(280, centers), 1)
  assert.equal(nearestMilestoneIndex(490, centers), 2)
  assert.equal(nearestMilestoneIndex(0, []), 0)
})
