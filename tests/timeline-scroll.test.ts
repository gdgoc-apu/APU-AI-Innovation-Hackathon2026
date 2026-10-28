import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  shouldPinTimeline,
  nearestMilestoneIndex,
} from '../src/features/hackathon/timeline-scroll.ts'

test('shouldPinTimeline only when desktop and motion allowed', () => {
  assert.equal(shouldPinTimeline({ desktop: true, reduceMotion: false }), true)
  assert.equal(
    shouldPinTimeline({ desktop: false, reduceMotion: false }),
    false,
  )
  assert.equal(shouldPinTimeline({ desktop: true, reduceMotion: true }), false)
  assert.equal(shouldPinTimeline({ desktop: false, reduceMotion: true }), false)
})

test('nearestMilestoneIndex picks closest center', () => {
  const centers = [100, 300, 500]
  assert.equal(nearestMilestoneIndex(100, centers), 0)
  assert.equal(nearestMilestoneIndex(280, centers), 1)
  assert.equal(nearestMilestoneIndex(490, centers), 2)
  assert.equal(nearestMilestoneIndex(0, []), 0)
})
