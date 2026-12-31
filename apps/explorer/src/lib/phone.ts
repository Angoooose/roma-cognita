import { useSyncExternalStore } from 'react'
import { HALF } from './sheet.ts'

/**
 * Which layout the interface takes, and how the reader points at it: two questions, as a
 * tablet is touched but has room for the full layout. The first is by the window's size
 * alone. The queries are index.css's `phone` and `phone-wide` variants: change them together.
 */

/** `tall`, a phone held upright; `wide`, one on its side; null, room for the full layout. */
export type Phone = 'tall' | 'wide' | null

const watch = (query: string) => {
  const list = typeof matchMedia === 'function' ? matchMedia(query) : null
  return {
    now: () => list?.matches ?? false,
    subscribe: (listen: () => void) => {
      list?.addEventListener('change', listen)
      return () => list?.removeEventListener('change', listen)
    },
  }
}

const narrow = watch('(max-width: 719px)')
const low = watch('(min-width: 560px) and (max-height: 479px)')
const coarse = watch('(pointer: coarse)')

export const phone = (): Phone => (low.now() ? 'wide' : narrow.now() ? 'tall' : null)

const subscribePhone = (listen: () => void) => {
  const off = [narrow.subscribe(listen), low.subscribe(listen)]
  return () => off.forEach((f) => f())
}

export const usePhone = () => useSyncExternalStore(subscribePhone, phone)

/** Whether the reader points with a finger, which cannot rest on a thing to ask about it. */
export const useTouch = () => useSyncExternalStore(coarse.subscribe, coarse.now)

/** The width of the column a phone on its side sets its panels in: index.css's `--column`. */
export const phoneColumn = () => Math.min(330, 0.45 * window.innerWidth)

/** The plate at the foot with its gap, CSS px: upright, and on its side. */
const DOCK = { tall: 116, wide: 82 }
/** Room for the status bar over the map, CSS px. */
const TOP = 16

/**
 * What the phone's layout covers of the map along each edge while its sheet stands at
 * half, CSS px: the map frames what it flies to in the rest. Null in the full layout.
 */
export function phoneCovers() {
  const form = phone()
  if (!form) return null
  if (form === 'wide')
    return { top: TOP, right: phoneColumn() + 16, bottom: DOCK.wide, left: 0 }
  const sheet = HALF * (window.innerHeight - DOCK.tall)
  return { top: TOP, right: 0, bottom: DOCK.tall + sheet, left: 0 }
}
