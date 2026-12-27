import { ChevronLeft, ChevronRight, MoveHorizontal, X } from 'lucide-react'
import { Slider as SliderPrimitive } from 'radix-ui'
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Compass } from '@/components/Compass.tsx'
import { cn } from '@/lib/utils'
import { count } from '@/lib/events.ts'
import { formatYear } from '@/lib/year.ts'
import { useEvents } from '@/eventsStore.ts'
import { useExplorer } from '@/store.ts'

/**
 * The timeline (DESIGN.md §8.3): a slim ink strip in the bottom-right corner that
 * always shows the year shown, between two steps. Its toggle opens a ruler to the
 * year's left, to drag or click through the data's window; ← → work anywhere (shift
 * for five years). Every change cross-fades on the map. The compass sits to its right.
 */
export function Timeline() {
  const map = useExplorer((s) => s.map)
  const year = useExplorer((s) => s.year)
  const goToYear = useExplorer((s) => s.goToYear)
  const span = map?.politics.window
  const events = useEvents((s) => s.events)
  const counts = useMemo(() => events?.counts(), [events])
  const reading = useEvents((s) => s.listOpen || s.event !== null)

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      const step = e.shiftKey ? 5 : 1
      const now = useExplorer.getState().year
      if (e.key === 'ArrowLeft') goToYear(now - step)
      else if (e.key === 'ArrowRight') goToYear(now + step)
      else return
      e.preventDefault()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [goToYear])

  if (!map || !span) return null
  return (
    // The compass stands to the year's right, the corner's last word.
    <div data-over-map className="fixed right-4 bottom-4 flex items-center gap-2">
      <TimelinePanel
        year={year}
        span={span}
        onYear={goToYear}
        counts={counts}
        showCounts={reading}
      />
      <Compass map={map} />
    </div>
  )
}

const STORE = 'timeline-open'

/** Open on a first visit, so the scale is seen once; after that, as it was left. */
function initialOpen() {
  try {
    return localStorage.getItem(STORE) !== 'false'
  } catch {
    return true
  }
}

/** The timeline itself, from a year and a window; the playground drives it locally. */
export function TimelinePanel({
  year,
  span: [first, last],
  onYear,
  counts,
  showCounts = false,
  className,
}: {
  year: number
  span: [number, number]
  onYear: (year: number) => void
  /** How many events each year has, for the bars on the rule. */
  counts?: Map<number, number>
  /** Whether the bars are out: while the reader has the events open. */
  showCounts?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(initialOpen)
  const toggle = () =>
    setOpen((o) => {
      try {
        localStorage.setItem(STORE, String(!o))
      } catch {}
      return !o
    })

  return (
    // One slim strip in the reader's theme. The year never moves; the ruler opens to its
    // left on the same line, so nothing stacks on the year.
    <div
      className={cn(
        // One height, open or folded: the ruler's, so nothing shifts when it opens.
        'flex h-10 items-center rounded-lg border border-rule bg-background/90 pr-1 pl-1.5 text-foreground shadow-plate backdrop-blur-sm select-none',
        className,
      )}
    >
      <div
        className="overflow-hidden transition-[width,opacity] duration-300 ease-out"
        style={{ width: open ? scaleWidth(first, last) : 0, opacity: open ? 1 : 0 }}
        aria-hidden={!open}
      >
        {open && (
          <Scale
            year={year}
            first={first}
            last={last}
            onYear={onYear}
            counts={counts}
            showCounts={showCounts}
          />
        )}
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-controls="timeline-scale"
            aria-label={open ? 'Hide the timeline' : 'Show the timeline'}
            className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 [&_svg]:size-4"
          >
            {open ? <X /> : <MoveHorizontal />}
          </button>
        </TooltipTrigger>
        <TooltipContent>{open ? 'Hide the timeline' : 'Timeline'}</TooltipContent>
      </Tooltip>
      <span className="mx-1 h-5 w-px bg-rule" aria-hidden />
      <Step label="Previous year" disabled={year <= first} onClick={() => onYear(year - 1)}>
        <ChevronLeft />
      </Step>
      <span className="min-w-[5.5em] text-center font-heading text-base leading-none font-semibold tracking-[0.1em]">
        {formatYear(year)}
      </span>
      <Step label="Next year" disabled={year >= last} onClick={() => onYear(year + 1)}>
        <ChevronRight />
      </Step>
    </div>
  )
}

/**
 * The ruler grows with the window, 4.2 px a year, between 300 px and 620, so each year
 * keeps its own tick and bar without the ruler taking the whole foot of the map.
 */
const scaleWidth = (first: number, last: number) =>
  Math.round(Math.min(620, Math.max(300, (last - first) * 4.2)))
/** The narrowest gap, in px, a number on the ruler keeps from its neighbour. */
const LABEL_GAP = 22
/** The index is the sea names' gold (labels/LabelLayer.ts), apart from the cream rule. */
const INDEX = 'var(--gold)'
/** Where the rule runs, from the top of the scale. */
const RULE_Y = 14
/** The width of a year's bar of events: a year's pitch, less a gap to the next. */
const BAR = 2.6
/** The tallest bar, for the year with the most events: it stops short of the strip's edge. */
const BAR_MAX = 11

function Scale(props: {
  year: number
  first: number
  last: number
  onYear: (y: number) => void
  counts?: Map<number, number>
  showCounts: boolean
}) {
  const { year, first, last, onYear, counts, showCounts } = props
  const bars = [...(counts ?? [])].filter(([y]) => first <= y && y <= last)
  const most = Math.max(1, ...bars.map(([, n]) => n))
  const at = (y: number) => `${((y - first) / (last - first)) * 100}%`
  // A fine tick every year, a longer one every five. The window's ends are numbered,
  // and the fives between them, or only the tens when fives would crowd; a round number
  // too close to an end gives way to it.
  const perYear = (scaleWidth(first, last) - 28) / (last - first)
  const every = perYear * 5 >= LABEL_GAP ? 5 : 10
  const ticks: { year: number; text: string; major: boolean; label: boolean }[] = []
  for (let y = first; y <= last; y++) {
    // Counted in its own era, which the last year names where it is not BCE.
    const n = y <= 0 ? 1 - y : y
    const major = n % 5 === 0
    const end = y === first || y === last
    const clear = Math.min(y - first, last - y) * perYear >= LABEL_GAP
    const text = y === last && y > 0 ? formatYear(y) : String(n)
    ticks.push({ year: y, text, major, label: end || (n % every === 0 && clear) })
  }
  const [pointed, setPointed] = useState<{ year: number; x: number; top: number } | null>(
    null,
  )
  /** The year under the pointer, and the middle of its bar in the window. */
  const onPoint = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const [left, width] = [box.left + 6, box.width - 12]
    const share = Math.min(1, Math.max(0, (e.clientX - left) / width))
    const y = first + Math.round(share * (last - first))
    const x = left + ((y - first) / (last - first)) * width
    setPointed((p) => (p?.year === y ? p : { year: y, x, top: box.top }))
  }
  // ← → belong to the page-wide handler, which knows shift means five years; stop the
  // slider stepping too when it has focus.
  const onSliderKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.preventDefault()
  }
  return (
    // Radix does the dragging, clicks and keys; the Track fills the root, so the whole
    // strip takes clicks, not only the rule.
    // Padding outside the Root: Radix measures pointer positions against its box.
    <div className="px-2">
      <SliderPrimitive.Root
        id="timeline-scale"
        data-slot="slider"
        className="relative flex h-[38px] w-full touch-none items-start select-none"
        aria-label="Year"
        min={first}
        max={last}
        step={1}
        value={[year]}
        onValueChange={([y]) => onYear(y)}
        onKeyDown={onSliderKey}
        onPointerMove={showCounts ? onPoint : undefined}
        onPointerLeave={() => setPointed(null)}
      >
        <SliderPrimitive.Track className="relative h-full grow">
          {/* Inset by half the thumb, where Radix keeps its centre. */}
          <svg className="absolute inset-y-0 left-1.5 h-full w-[calc(100%-12px)] animate-in overflow-visible duration-300 fade-in-0">
            <line
              x1="0"
              x2="100%"
              y1={RULE_Y}
              y2={RULE_Y}
              stroke="currentColor"
              strokeOpacity="0.7"
            />
            {ticks.map((t) => (
              <g key={t.year}>
                <line
                  x1={at(t.year)}
                  x2={at(t.year)}
                  y1={RULE_Y}
                  y2={RULE_Y - (t.major || t.label ? 6 : 3.5)}
                  stroke="currentColor"
                  strokeOpacity={t.major ? 0.85 : 0.5}
                  // The bars stand where the ticks do, and take their place.
                  className={cn(
                    'transition-opacity duration-250 ease-out motion-reduce:transition-none',
                    showCounts && 'opacity-0',
                  )}
                />
                {t.label && (
                  <text
                    x={at(t.year)}
                    // The last, with its era, keeps inside the strip.
                    dx={t.text.includes(' ') ? 7 : 0}
                    y={RULE_Y + 18}
                    textAnchor={t.text.includes(' ') ? 'end' : 'middle'}
                    fill="currentColor"
                    fillOpacity={t.major ? 0.9 : 0.65}
                    className="figures text-xs"
                  >
                    {t.text}
                  </text>
                )}
              </g>
            ))}
            {/* A bar stands on each year with events, taller where there are more: by the
                square root, so a quiet year still shows beside the fullest. They grow out
                of the rule together, and fold back into it. The year shown and the one
                pointed at are picked out from the rest. */}
            <g
              className="transition-transform duration-250 ease-out motion-reduce:transition-none"
              style={{
                transform: `scaleY(${showCounts ? 1 : 0})`,
                transformOrigin: `0 ${RULE_Y}px`,
              }}
            >
              {bars.map(([y, n]) => (
                <rect
                  key={y}
                  x={at(y)}
                  y={RULE_Y - BAR_MAX * Math.sqrt(n / most)}
                  width={BAR}
                  height={BAR_MAX * Math.sqrt(n / most)}
                  transform={`translate(${-BAR / 2} 0)`}
                  className={
                    y === year || y === pointed?.year
                      ? 'fill-primary'
                      : 'fill-muted-foreground/60'
                  }
                />
              ))}
            </g>
          </svg>
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          aria-valuetext={formatYear(year)}
          className="group/thumb relative block w-3 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          style={{ height: RULE_Y + 10 }}
        >
          {/* The index: a small pointer under the rule, whose tip meets it. */}
          <svg
            viewBox="0 0 12 9"
            className="absolute inset-x-0 bottom-0.5 h-2 w-[11px] overflow-visible transition-transform group-hover/thumb:scale-110"
          >
            <polygon points="0,9 12,9 6,0" fill={INDEX} />
          </svg>
        </SliderPrimitive.Thumb>
      </SliderPrimitive.Root>
      {showCounts && pointed && <Count {...pointed} n={counts?.get(pointed.year) ?? 0} />}
    </div>
  )
}

/** How many events the year pointed at has, over its bar; outside the strip, which clips. */
function Count({ year, x, top, n }: { year: number; x: number; top: number; n: number }) {
  return createPortal(
    <div
      className="figures pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-md bg-foreground px-2.5 py-1 text-xs font-medium whitespace-nowrap text-background"
      style={{ left: x, top: top - 8 }}
      aria-hidden
    >
      {formatYear(year)} · {n ? count(n, 'event') : 'none recorded'}
    </div>,
    document.body,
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
      className="grid size-7 place-items-center rounded-md text-foreground/80 transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-30 [&_svg]:size-4"
    >
      {props.children}
    </button>
  )
}
