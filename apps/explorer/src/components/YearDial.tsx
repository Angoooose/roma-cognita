import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import { formatYear } from '@/lib/year.ts'

/** A year's width on the dial, px: wide enough for a finger to stop on the one it means. */
const PITCH = 11
/** The tallest bar of events, px (Timeline.tsx has the same on its ruler). */
const BAR_MAX = 12
/** The most years the dial glides to by itself; farther it is simply there. */
const GLIDE = 3

/**
 * The phone's timeline: the same engraved ruler, moving under a gold index that stays,
 * where the full layout moves the index along a ruler that stays. A hundred years across a
 * phone's width would be three pixels each; here each has room, and a flick carries on
 * through the decades. It is the browser's own scrolling, so it feels as every list does.
 */
export function YearDial(props: {
  year: number
  span: [number, number]
  onYear: (year: number) => void
  /** How many events each year has, for the bars on the rule. */
  counts?: Map<number, number>
  /** Whether the bars are out: while the reader has the events open. */
  showCounts: boolean
}) {
  const { year, onYear, counts, showCounts } = props
  const [first, last] = props.span
  const scroller = useRef<HTMLDivElement>(null)
  /** The year the dial is moving to by itself: what it passes on the way is not chosen. */
  const aim = useRef<number | null>(null)
  const under = (el: HTMLElement) =>
    Math.min(last, Math.max(first, first + Math.round(el.scrollLeft / PITCH)))

  useEffect(() => {
    const el = scroller.current
    if (!el || under(el) === year) return
    const near = Math.abs(under(el) - year) <= GLIDE
    aim.current = year
    el.scrollTo({ left: (year - first) * PITCH, behavior: near ? 'smooth' : 'instant' })
  }, [year, first, last])

  const onScroll = () => {
    const el = scroller.current!
    const y = under(el)
    if (aim.current !== null) {
      if (y === aim.current) aim.current = null
      return
    }
    if (y !== year) onYear(y)
  }
  const onKey = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[e.key]
    if (by) onYear(year + by * (e.shiftKey ? 5 : 1))
    else if (e.key === 'Home') onYear(first)
    else if (e.key === 'End') onYear(last)
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const ruler = useMemo(
    () => <Ruler first={first} last={last} counts={counts} showCounts={showCounts} />,
    [first, last, counts, showCounts],
  )

  return (
    <div className="flex h-full items-stretch select-none">
      <Step label="Previous year" disabled={year <= first} onClick={() => onYear(year - 1)}>
        <ChevronLeft />
      </Step>
      <div className="relative min-w-0 flex-1">
        <div className="pointer-events-none absolute inset-x-0 top-1.5 text-center font-heading text-base leading-none font-semibold tracking-[0.1em]">
          {formatYear(year)}
        </div>
        {/* The index: a small pointer whose tip meets the rule. */}
        <svg
          viewBox="0 0 12 9"
          className="pointer-events-none absolute top-[27px] left-1/2 h-2 w-[11px] -translate-x-1/2 overflow-visible"
          aria-hidden
        >
          <polygon points="0,0 12,0 6,9" fill="var(--gold)" />
        </svg>
        <div
          ref={scroller}
          role="slider"
          tabIndex={0}
          aria-label="Year"
          aria-valuemin={first}
          aria-valuemax={last}
          aria-valuenow={year}
          aria-valuetext={formatYear(year)}
          onKeyDown={onKey}
          onScroll={onScroll}
          // The reader's hand on it, whatever it was doing by itself is over.
          onPointerDown={() => (aim.current = null)}
          onWheel={() => (aim.current = null)}
          // A tap on a year goes to it.
          onClick={(e) => {
            const el = e.currentTarget
            const box = el.getBoundingClientRect()
            const off = Math.round((e.clientX - box.left - box.width / 2) / PITCH)
            if (off) onYear(under(el) + off)
          }}
          className="no-scrollbar @container absolute inset-0 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain rounded-sm outline-none [mask-image:linear-gradient(90deg,transparent,#000_18%,#000_82%,transparent)] focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          {ruler}
        </div>
      </div>
      <Step label="Next year" disabled={year >= last} onClick={() => onYear(year + 1)}>
        <ChevronRight />
      </Step>
    </div>
  )
}

function Ruler(props: {
  first: number
  last: number
  counts?: Map<number, number>
  showCounts: boolean
}) {
  const { first, last, counts, showCounts } = props
  const years = Array.from({ length: last - first + 1 }, (_, i) => first + i)
  const most = Math.max(1, ...years.map((y) => counts?.get(y) ?? 0))
  return (
    // Room at either end for its first and last years to come under the index.
    <div
      className="figures flex h-full w-max pt-[36px] text-xs"
      style={{ paddingInline: `calc(50cqw - ${PITCH / 2}px)` }}
      aria-hidden
    >
      {years.map((y) => {
        // Counted in its own era.
        const n = y <= 0 ? 1 - y : y
        const long = n % 5 === 0
        const events = counts?.get(y) ?? 0
        return (
          <span
            key={y}
            className="relative block h-full shrink-0 snap-center border-t border-foreground/70"
            style={{ width: PITCH }}
          >
            <span
              className={cn(
                'absolute top-0 left-1/2 w-px -translate-x-1/2 bg-foreground',
                long ? 'h-[7px] opacity-85' : 'h-1 opacity-50',
              )}
            />
            {events > 0 && (
              <span
                className={cn(
                  'absolute bottom-full left-1/2 w-1 origin-bottom -translate-x-1/2 bg-muted-foreground/60 transition-transform duration-250 ease-out motion-reduce:transition-none',
                  !showCounts && 'scale-y-0',
                )}
                style={{ height: BAR_MAX * Math.sqrt(events / most) }}
              />
            )}
            {n % 10 === 0 && (
              <span className="absolute top-2 left-1/2 -translate-x-1/2 leading-none opacity-85">
                {n}
              </span>
            )}
          </span>
        )
      })}
    </div>
  )
}

function Step(props: {
  label: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={props.label}
      disabled={props.disabled}
      onClick={props.onClick}
      className="grid w-12 shrink-0 place-items-center text-foreground/80 outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset active:text-primary disabled:opacity-30 [&_svg]:size-5"
    >
      {props.children}
    </button>
  )
}
