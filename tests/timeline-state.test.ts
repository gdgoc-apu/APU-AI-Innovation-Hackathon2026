import { test } from 'node:test'
import assert from 'node:assert/strict'
import { milestoneState } from '../src/features/hackathon/timeline-state.ts'
import type { Milestone } from '../src/features/hackathon/content.ts'

const deadline: Milestone = {
  id: 'registration-closes',
  date: '8 Nov',
  dateTime: '2026-11-08T23:59:00+08:00',
  title: 'Registration closes',
  description: '',
  category: 'Deadline',
}
test('deadline status uses the exact Malaysia timestamp, independent of the viewer timezone', () => {
  assert.equal(
    milestoneState(deadline, Date.parse('2026-11-07T16:30:00Z')).label,
    'Due today',
  )
  assert.equal(
    milestoneState(deadline, Date.parse('2026-11-08T15:58:59Z')).phase,
    'now',
  )
  assert.equal(
    milestoneState(deadline, Date.parse('2026-11-08T15:59:01Z')).label,
    'Deadline passed',
  )
})
test('briefing shows as active only during its confirmed time window', () => {
  const briefing: Milestone = {
    ...deadline,
    id: 'briefing',
    category: 'Workshop',
    dateTime: '2026-11-03T18:00:00+08:00',
    endsAt: '2026-11-03T21:00:00+08:00',
  }
  assert.equal(
    milestoneState(briefing, Date.parse('2026-11-03T17:00:00+08:00')).label,
    'Later today',
  )
  assert.equal(
    milestoneState(briefing, Date.parse('2026-11-03T19:00:00+08:00')).label,
    'Happening now',
  )
  assert.equal(
    milestoneState(briefing, Date.parse('2026-11-03T21:01:00+08:00')).phase,
    'past',
  )
})
test('multi-day assessment includes the entire final Malaysia calendar day', () => {
  const assessment: Milestone = {
    ...deadline,
    category: 'Judging',
    dateTime: '2026-11-11',
    end: '2026-11-14',
  }
  assert.equal(
    milestoneState(assessment, Date.parse('2026-11-14T23:59:59+08:00')).phase,
    'now',
  )
  assert.equal(
    milestoneState(assessment, Date.parse('2026-11-15T00:00:00+08:00')).phase,
    'past',
  )
})
