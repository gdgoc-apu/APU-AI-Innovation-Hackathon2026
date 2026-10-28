/** Pin sticky runway only on desktop when motion is allowed. */
export function shouldPinTimeline(opts: {
  desktop: boolean
  reduceMotion: boolean
}): boolean {
  return opts.desktop && !opts.reduceMotion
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
