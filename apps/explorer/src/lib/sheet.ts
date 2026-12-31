/**
 * The arithmetic of the phone's sheet (components/Sheet.tsx): the heights it rests at, and
 * which of them a drag lets go to. Heights are CSS px showing over the timeline.
 */

/** `peek`, its heading alone; `half`, beside the map; `full`, over it, to be read. */
export type Snap = 'peek' | 'half' | 'full'
export type Snaps = Record<Snap, number>

/** The share of the room over the timeline that a sheet at half takes. */
export const HALF = 0.5
/** A short sheet's heights closer than this are one: there is nothing more to show. */
const SAME_PX = 32

/**
 * The three heights, for a heading's height, the whole content's, and the room there is.
 * None is higher than the content, so a short sheet never opens on blank paper.
 */
export function snapsFor(head: number, content: number, room: number): Snaps {
  const full = Math.min(content, room)
  const half = Math.min(full, Math.max(room * HALF, head))
  const peek = Math.min(head, half)
  return {
    full,
    half: full - half < SAME_PX ? full : half,
    peek: full - peek < SAME_PX ? full : peek,
  }
}

/** How far on a flick carries the sheet, ms of its speed. */
const FLICK_MS = 160
/** Let go this far under its lowest height, as a share of it, the sheet closes. */
const CLOSE_AT = 0.55

/** Where a sheet let go at height `h`, moving at `speed` px a ms (up is positive), rests. */
export function settle(h: number, speed: number, snaps: Snaps): Snap | 'closed' {
  const to = h + speed * FLICK_MS
  if (to < snaps.peek * CLOSE_AT) return 'closed'
  const order: Snap[] = ['peek', 'half', 'full']
  return order.reduce((a, b) => (Math.abs(snaps[b] - to) < Math.abs(snaps[a] - to) ? b : a))
}

/** What a tap on the handle does: a step up, and from the top back down to half. */
export function step(at: Snap, snaps: Snaps): Snap {
  if (at === 'peek' && snaps.half > snaps.peek) return 'half'
  if (at !== 'full' && snaps.full > snaps[at]) return 'full'
  return snaps.half < snaps.full ? 'half' : 'peek'
}
