import { ChevronLeft } from 'lucide-react'
import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { InSheet } from '@/components/Panel.tsx'
import type { Phone } from '@/lib/phone.ts'
import { settle, type Snaps, snapsFor, step } from '@/lib/sheet.ts'
import { cn } from '@/lib/utils'
import { useSheet } from '@/sheetStore.ts'

/** How far a finger moves before it is dragging, px, and not a tap that slipped. */
const SLOP = 6
/** The room under a heading that stands alone, px. */
const FOOT = 12
/** How long it takes to slide out of view, ms: most of its transition. */
const LEAVE_MS = 220

/** A drag under way. */
interface Drag {
  x: number
  y: number
  /** The sheet's height, and its content's scroll, as it began. */
  h: number
  scroll: number
  /** Whose the movement is: not yet known, the sheet's, or the content's own scrolling. */
  of: 'undecided' | 'sheet' | 'content'
  /** The latest height, and its time and speed, px and px a ms, up being positive. */
  now: number
  at: number
  speed: number
}

/**
 * The phone's one panel: a sheet of the same paper that rises from behind the timeline,
 * to its heading, to half beside the map, or over it to be read (lib/sheet.ts). Short of
 * the top all of it is a handle; at the top its content scrolls, and pulling down from
 * the content's beginning draws the sheet down again. On a phone held sideways, where a
 * sheet would leave no map, it is a column at the right edge and only scrolls.
 *
 * Its place is written straight to the DOM: it follows the finger every frame.
 */
export function Sheet(props: {
  form: NonNullable<Phone>
  open: boolean
  label: string
  /** Changes with what is shown, which then starts from its top. */
  contentKey: string
  /** What is under it, to go back to. */
  back?: ReactNode
  children: ReactNode
}) {
  const { form, open, back } = props
  const snap = useSheet((s) => s.snap)
  const setSnap = useSheet((s) => s.setSnap)
  const closeAll = useSheet((s) => s.closeAll)
  const goBack = useSheet((s) => s.back)
  const root = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const [snaps, setSnaps] = useState<Snaps>({ peek: 0, half: 0, full: 0 })
  const drag = useRef<Drag | null>(null)
  /** A drag ends in a click where it began, which is not a tap. */
  const dragged = useRef(false)
  const tall = form === 'tall'

  /** Stands the sheet `h` px over the timeline. */
  const place = useCallback((h: number, eased: boolean) => {
    const el = root.current
    if (!el) return
    const room = el.offsetHeight
    el.style.transition = eased ? '' : 'none'
    el.style.transform = `translateY(${room - h}px)`
    // Where its top comes to rest, for what is laid out round it before it has (EventMarks).
    el.dataset.overMap = String(el.offsetTop + room - h)
    // Closed, it would show round the plate at the foot: hidden once it is down.
    el.style.visibility = h > 0 ? '' : 'hidden'
  }, [])

  useLayoutEffect(() => {
    const [el, scroller, inner] = [root.current, body.current, content.current]
    if (!el || !scroller || !inner || !tall) return
    const measure = () => {
      const over = scroller.offsetTop
      const heading = inner.querySelector('[data-sheet-heading]')
      const top = inner.getBoundingClientRect().top
      const head = heading ? heading.getBoundingClientRect().bottom - top : 0
      // A heading that stays in view as the rest scrolls is only where it belongs at the top.
      if (scroller.scrollTop > 0) return
      const next = snapsFor(over + head + FOOT, over + inner.offsetHeight, el.offsetHeight)
      setSnaps((s) =>
        s.peek === next.peek && s.half === next.half && s.full === next.full ? s : next,
      )
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(inner)
    watch.observe(el)
    return () => watch.disconnect()
  }, [tall, props.contentKey, open, !!back])

  // Another thing to read starts from its beginning.
  useLayoutEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [props.contentKey])

  /** Slides away before what it shows is put away, so it does not go down blank. */
  const leave = () => {
    const { stack } = useSheet.getState()
    if (!tall) return closeAll()
    place(0, true)
    setTimeout(() => useSheet.getState().stack === stack && closeAll(), LEAVE_MS)
  }

  const atFull = !tall || snaps[snap] >= snaps.full
  useLayoutEffect(() => {
    if (!tall) return
    if (!drag.current) place(open ? snaps[snap] : 0, true)
    if (!atFull && body.current) body.current.scrollTop = 0
  }, [tall, open, snap, snaps, atFull, place])

  // Read by the listeners below, which are added once.
  const latest = useRef({ snap, snaps, atFull })
  latest.current = { snap, snaps, atFull }

  const start = (x: number, y: number) => {
    const { snap, snaps } = latest.current
    dragged.current = false
    drag.current = {
      x,
      y,
      h: snaps[snap],
      scroll: body.current?.scrollTop ?? 0,
      of: 'undecided',
      now: snaps[snap],
      at: performance.now(),
      speed: 0,
    }
  }

  /** Follows the finger; whether the movement was the sheet's to take. */
  const move = (x: number, y: number, inBody: boolean) => {
    const d = drag.current
    if (!d || d.of === 'content') return false
    const { snaps, atFull } = latest.current
    const up = d.y - y
    if (d.of === 'undecided') {
      const across = Math.abs(x - d.x)
      const reads = inBody && atFull && (d.scroll > 0 || up > 0)
      if (reads || across > Math.max(SLOP, Math.abs(up))) {
        d.of = 'content'
        return false
      }
      if (Math.abs(up) < SLOP) return true
      d.of = 'sheet'
      dragged.current = true
    }
    const h = d.h + up
    const t = performance.now()
    const dt = Math.max(1, t - d.at)
    d.speed = 0.6 * d.speed + (0.4 * (h - d.now)) / dt
    d.now = h
    d.at = t
    place(Math.min(snaps.full, Math.max(0, h)), false)
    // Past the top, the rest of the movement scrolls what it has uncovered.
    if (body.current) body.current.scrollTop = Math.max(0, h - snaps.full)
    return true
  }

  const end = () => {
    const d = drag.current
    drag.current = null
    if (!d || d.of !== 'sheet') return
    const { snaps } = latest.current
    const still = performance.now() - d.at > 80
    const to = settle(d.now, still ? 0 : d.speed, snaps)
    if (to === 'closed') return leave()
    place(snaps[to], true)
    setSnap(to)
  }

  // Touches, not pointers: a pointer is taken away once the browser starts to scroll, and
  // only a touch can still be claimed from it as the content comes to its top.
  const act = useRef({ start, move, end })
  act.current = { start, move, end }
  useEffect(() => {
    const el = root.current
    if (!el || !tall) return
    const inBody = (e: TouchEvent) => !!body.current?.contains(e.target as Node)
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 1)
        act.current.start(e.touches[0].clientX, e.touches[0].clientY)
    }
    const onMove = (e: TouchEvent) => {
      const { clientX, clientY } = e.touches[0]
      if (act.current.move(clientX, clientY, inBody(e)) && e.cancelable) e.preventDefault()
    }
    const onEnd = () => act.current.end()
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    return () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [tall])

  // A mouse drags it by the handle, in a window made as narrow as a phone.
  const mouse = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'mouse') return
      e.currentTarget.setPointerCapture(e.pointerId)
      start(e.clientX, e.clientY)
    },
    onPointerMove: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') move(e.clientX, e.clientY, false)
    },
    onPointerUp: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') end()
    },
  }

  return (
    <section
      ref={root}
      aria-label={props.label}
      inert={!open}
      data-over-map
      className={cn(
        'pointer-events-auto fixed flex flex-col bg-card text-sm text-card-foreground [--card-spacing:--spacing(4)]',
        tall
          ? 'inset-x-0 top-[calc(env(safe-area-inset-top)+8px)] bottom-(--dock) z-20 rounded-t-xl border-t border-rule shadow-[0_-8px_24px_-12px_rgb(27_22_18/0.55)] transition-[transform,visibility] duration-300 ease-[cubic-bezier(0.3,0.7,0.4,1)] motion-reduce:transition-none'
          : 'top-2 right-[max(8px,env(safe-area-inset-right))] bottom-[max(8px,env(safe-area-inset-bottom))] z-20 w-(--column) overflow-hidden rounded-lg rule-double p-1',
        !tall && !open && 'hidden',
      )}
      style={
        tall
          ? ({ transform: 'translateY(100%)', visibility: 'hidden' } as CSSProperties)
          : undefined
      }
    >
      {tall && (
        <button
          type="button"
          aria-label={atFull ? 'Show less' : 'Show more'}
          aria-expanded={snap !== 'peek'}
          onClick={() => !dragged.current && setSnap(step(snap, snaps))}
          {...mouse}
          className="group grid h-6 w-full shrink-0 touch-none place-items-center rounded-t-xl outline-none"
        >
          <span className="h-1 w-10 rounded-full bg-foreground/25 group-focus-visible:bg-ring" />
        </button>
      )}
      {back && (
        <button
          type="button"
          onClick={goBack}
          className={cn(
            'flex h-9 shrink-0 items-center gap-0.5 px-3 text-left text-muted-foreground outline-none focus-visible:text-primary',
            tall && '-mt-1',
          )}
        >
          <ChevronLeft className="size-4 shrink-0" />
          <span className="truncate">{back}</span>
        </button>
      )}
      <div
        ref={body}
        // Short of the top a tap on the heading, off its links, brings up the rest.
        onClick={(e) => {
          if (!tall || snap !== 'peek' || dragged.current) return
          if (!(e.target as Element).closest('button, a, [role=button]')) setSnap('half')
        }}
        // The keyboard reaches what a sheet part way up still hides.
        onFocus={(e) => {
          if (tall && !atFull && e.target.matches(':focus-visible')) setSnap('full')
        }}
        className={cn(
          'min-h-0 flex-1 overscroll-contain',
          atFull ? 'touch-pan-y overflow-y-auto' : 'touch-none overflow-hidden',
        )}
      >
        {/* The handle or the way back stands over the heading; else it needs room of its own. */}
        <div ref={content} className={cn(!tall && !back && 'pt-3')}>
          <InSheet value={leave}>{props.children}</InSheet>
        </div>
      </div>
    </section>
  )
}
