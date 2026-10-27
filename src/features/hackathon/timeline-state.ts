import type { Milestone } from './content'

export function milestoneState(item: Milestone, now: number) {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
  }).format(now)
  const day = item.dateTime.slice(0, 10)
  const start = Date.parse(
    item.dateTime.includes('T') ? item.dateTime : `${day}T00:00:00+08:00`,
  )
  const end = Date.parse(
    item.endsAt ??
      (item.category === 'Deadline' && item.dateTime.includes('T')
        ? item.dateTime
        : `${item.end ?? day}T23:59:59.999+08:00`),
  )
  if (now > end)
    return {
      phase: 'past',
      label:
        item.category === 'Deadline' ? 'Deadline passed' : 'Past milestone',
    } as const
  if (item.category === 'Deadline' && today === day)
    return { phase: 'now', label: 'Due today' } as const
  if (now >= start)
    return {
      phase: 'now',
      label: item.end || item.endsAt ? 'Happening now' : 'Today',
    } as const
  return {
    phase: 'upcoming',
    label: today === day ? 'Later today' : 'Upcoming',
  } as const
}
