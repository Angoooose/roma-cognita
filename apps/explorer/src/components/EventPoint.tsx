import type { Spot } from '@/lib/events.ts'

const LIGHT = '#f8f1e2'
const INK = '#2a241e'
/** The event the reader has open: Rome's red, in either theme, since it is on the map. */
export const SELECTED = '#9a3e35'

/** How far from its middle a mark's leader starts, px. */
export const REACH: Record<Spot, number> = { at: 4.4, near: 8.5, doubt: 8.5 }

/**
 * An event's mark on the map, drawn round the origin: a solid point where it happened,
 * an open ring where only the neighbourhood is known, and a dashed one where the place
 * itself is in doubt.
 */
export function EventPoint({ spot, selected }: { spot: Spot; selected?: boolean }) {
  if (spot === 'at')
    return (
      <circle
        r={selected ? 4.4 : 3.6}
        fill={selected ? SELECTED : LIGHT}
        stroke={selected ? LIGHT : INK}
        strokeWidth="1.3"
      />
    )
  return (
    <>
      <circle r="8.5" fill="none" stroke="#1b1612" strokeOpacity="0.4" strokeWidth="3" />
      <circle
        r="8.5"
        fill={SELECTED}
        fillOpacity={selected ? 0.88 : 0}
        stroke={LIGHT}
        strokeWidth="1.5"
        strokeDasharray={spot === 'doubt' ? '3.4 2.6' : undefined}
      />
    </>
  )
}

/** The same mark for a list, in the type's own ink; nothing for an event with no place. */
export function SpotMark({ spot }: { spot: Spot | null }) {
  if (!spot) return null
  return (
    <svg width="16" height="16" viewBox="-8 -8 16 16" className="block" aria-hidden>
      {spot === 'at' ? (
        <circle r="2.8" fill="currentColor" />
      ) : (
        <circle
          r="5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeDasharray={spot === 'doubt' ? '2.6 2' : undefined}
        />
      )}
    </svg>
  )
}
