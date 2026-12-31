import type { RomeMap } from '@roma-cognita/engine'
import type { EventEntry } from '@roma-cognita/schema'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { EventPoint, REACH } from '@/components/EventPoint.tsx'
import { COLUMN } from '@/components/Panel.tsx'
import { useEvents } from '@/eventsStore.ts'
import { type Events, spotOf, whenIn } from '@/lib/events.ts'
import {
  along,
  type Box,
  gather,
  type Offset,
  placePlates,
  type Point,
  STUB,
  type ToPlace,
} from '@/lib/plates.ts'
import { phoneCovers } from '@/lib/phone.ts'
import { cn } from '@/lib/utils'
import { formatYear } from '@/lib/year.ts'
import { useExplorer } from '@/store.ts'

/** Metres per CSS px at which each prominence is named; further out it is a bare point. */
const NAMED_FROM = [Infinity, Infinity, Infinity, 1100, 600]
/** The name and the date on a plate, em in CSS px, by prominence. */
const NAME_EM = [0, 16.5, 15.5, 15, 15]
const DATE_EM = [0, 14, 13.5, 13, 13]
/** A plate's height, its padding and rule across, and the gap inside it, px. */
const PLATE = { h: 28, pad: 20, gap: 8 }
/** The box that opens the rest of the events at a spot, and its gap from the plate, px. */
const MORE = 32
/** How long after the view stops moving the plates are placed afresh, ms. */
const SETTLE_MS = 90
/** The map never goes closer than this to show an event, m per CSS px. */
const CLOSEST = 400

/** One mark as drawn: its plate's events, where the plate hangs, and how many are behind it. */
interface Mark {
  id: string
  events: EventEntry[]
  offset?: Offset
  more: string[]
}

/**
 * The marks of the events the reader has open, over the map: the year's while its list
 * is open or one of its events is, or the whole of a war, with its years. Each is a
 * point drawn by how surely its place is known (EventPoint.tsx), and the larger events a
 * plate with the name and day on a leader. HTML, not the engine's lettering: plates are
 * the interface's paper, and follow the reader's theme. They move with the map each
 * frame; which side of its point each plate takes is settled when the map rests.
 */
export function EventMarks({ keepView }: { keepView: boolean }) {
  const map = useExplorer((s) => s.map)
  const year = useExplorer((s) => s.year)
  const modelShown = useExplorer((s) => s.modelShown)
  const events = useEvents((s) => s.events)
  const listOpen = useEvents((s) => s.listOpen)
  const selected = useEvents((s) => s.event)
  const { shown, war } = useMemo(
    () => marked(events, { listOpen, selected, year }),
    [events, listOpen, selected, year],
  )
  useBringIntoView(map, shown, { selected: war ? null : selected, listOpen, keepView })
  // In the model of Rome the ground is the city's: a point for all of Rome is no place in it.
  if (!map || modelShown || !shown.length) return null
  return (
    <Marks
      map={map}
      events={shown}
      selected={selected}
      date={(e) => (war ? formatYear(e.from.year) : whenIn(e, year, true))}
    />
  )
}

function marked(
  events: Events | null,
  s: { listOpen: boolean; selected: string | null; year: number },
) {
  const placed = (list: EventEntry[]) => list.filter((e) => e.where)
  const open = s.selected ? events?.get(s.selected) : undefined
  // A war with no place of its own is shown by its events, whatever their year.
  if (events && open && !open.where) {
    const parts = placed(events.parts(open.id))
    if (parts.length) return { shown: parts, war: true }
  }
  if (!events || !(s.listOpen || open)) return { shown: [], war: false }
  return { shown: placed(events.inYear(s.year).events), war: false }
}

/**
 * The part of the window clear of the panels, as gaps from its edges, CSS px: between
 * the two columns where the window has room for both, with a margin for a mark's plate.
 */
function clearOf() {
  const covered = phoneCovers()
  if (covered) {
    const { top, right, bottom, left } = covered
    return { top: top + 24, right: right + 40, bottom: bottom + 32, left: left + 40 }
  }
  if (window.innerWidth < 1000) return { top: 70, right: 40, bottom: 110, left: 40 }
  const left = panels()
    .filter((b) => b[0] < window.innerWidth / 4)
    .map((b) => b[2])
  return {
    top: 60,
    right: COLUMN.width + COLUMN.gap + 40,
    bottom: 110,
    left: Math.max(0, ...left) + 40,
  }
}

/**
 * When the list or an event is opened, moves the map just enough to show what was
 * opened beside the panel, and leaves it still if it already does. Stepping from
 * one year with events to another does not move it. `keepView`: the address set the view, so the first opening does not.
 */
function useBringIntoView(
  map: RomeMap | null,
  shown: EventEntry[],
  opts: { selected: string | null; listOpen: boolean; keepView: boolean },
) {
  const { selected, listOpen, keepView } = opts
  const latest = useRef(shown)
  latest.current = shown
  const keep = useRef(keepView)
  const key = shown.length ? (selected ?? (listOpen ? 'list' : 'war')) : null
  useEffect(() => {
    if (!map || !key) return
    if (keep.current) {
      keep.current = false
      return
    }
    const wanted = latest.current.filter((e) => !selected || e.id === selected)
    // The phone's sheet is still rising: judged by where it will stand, not where it is.
    const phone = phoneCovers()
    const over = phone ? [] : panels()
    const edge = phone ?? { top: 0, right: 0, bottom: 0, left: 0 }
    const seen = wanted.every(({ where: w }) => {
      const p = map.project(w!.x, w!.y, w!.z)
      const m = 24
      return (
        p &&
        p.x > edge.left + m &&
        p.y > edge.top + m &&
        p.x < window.innerWidth - edge.right - m &&
        p.y < window.innerHeight - edge.bottom - m &&
        !over.some(
          (b) => p.x > b[0] - m && p.x < b[2] + m && p.y > b[1] - m && p.y < b[3] + m,
        )
      )
    })
    if (seen) return
    map.flyToAll(
      wanted.map((e) => e.where!),
      { inset: clearOf(), closest: Math.max(CLOSEST, map.view.metresPerPixel) },
    )
  }, [map, key, selected])
}

function Marks(props: {
  map: RomeMap
  events: EventEntry[]
  selected: string | null
  date: (e: EventEntry) => string
}) {
  const { map, events, selected, date } = props
  const hovered = useEvents((s) => s.hovered)
  const hover = useEvents((s) => s.hover)
  const open = useEvents((s) => s.open)
  const [marks, setMarks] = useState<Mark[]>([])
  /** The spot whose events are all listed, by its leading event. */
  const [spread, setSpread] = useState<string | null>(null)
  // It folds again when other events come up.
  useEffect(() => setSpread(null), [events])
  const layer = useRef<HTMLDivElement>(null)
  const els = useRef(new Map<string, HTMLDivElement>())
  const offsets = useRef(new Map<string, Offset>())

  /** Moves each mark to its point: every frame the camera moves, without React. */
  const follow = useCallback(() => {
    for (const e of events) {
      const el = els.current.get(e.id)
      if (!el) continue
      const p = map.project(e.where!.x, e.where!.y, e.where!.z)
      el.style.visibility = p ? 'visible' : 'hidden'
      if (p) el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`
    }
  }, [map, events])

  const settle = useCallback(() => {
    const byId = new Map(events.map((e) => [e.id, e]))
    const points = events.flatMap((e, i): Point[] => {
      const p = map.project(e.where!.x, e.where!.y, e.where!.z)
      const rank = e.id === selected ? -1 : e.prominence * 1000 + i
      return p ? [{ id: e.id, ...p, rank }] : []
    })
    const clusters = gather(points).map((c) => {
      const all = [c.lead, ...c.rest]
      const pointed = all.find((p) => p.id === hovered)
      // The one pointed at in the list stands for its spot, unless all there are listed.
      const lead = pointed && spread !== c.lead.id ? pointed : c.lead
      return { lead, rest: all.filter((p) => p !== lead), spread: spread === c.lead.id }
    })
    const mpp = map.view.metresPerPixel
    const next: Mark[] = []
    const plates: ToPlace[] = []
    for (const { lead, rest, spread } of clusters) {
      const e = byId.get(lead.id)!
      const listed = spread ? [e, ...rest.map((r) => byId.get(r.id)!)] : [e]
      next.push({
        id: e.id,
        events: listed,
        more: spread ? [] : rest.map((r) => r.id),
      })
      const must = spread || [selected, hovered].includes(e.id)
      if (!must && mpp > NAMED_FROM[e.prominence]) continue
      plates.push({
        ...lead,
        rank: must ? -1 : lead.rank,
        must,
        w:
          Math.max(...listed.map((x) => plateWidth(x, date(x)))) +
          (!spread && rest.length ? MORE : 0),
        h: PLATE.h * listed.length,
        was: offsets.current.get(e.id),
      })
    }
    const view: [number, number] = [window.innerWidth, window.innerHeight]
    offsets.current = placePlates(plates, {
      view,
      panels: panels(),
      names: map.placeBoxes(),
      points: clusters.map((c) => c.lead),
      narrow: phoneCovers() !== null,
    })
    for (const m of next) m.offset = offsets.current.get(m.id)
    setMarks(next)
  }, [map, events, selected, hovered, spread, date])

  // Read through a ref, so that a new year or a new pointer does not re-subscribe.
  const work = useRef({ follow, settle })
  work.current = { follow, settle }
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const unwatch = map.watchCamera(() => {
      work.current.follow()
      clearTimeout(timer)
      timer = setTimeout(() => work.current.settle(), SETTLE_MS)
    })
    // Plates are measured in the page's own face, which may still be arriving.
    document.fonts.ready.then(() => work.current.settle())
    return () => {
      unwatch()
      clearTimeout(timer)
    }
  }, [map])
  // What is open changed: place at once, and again when the panels have taken their size
  // and the town names their places.
  useLayoutEffect(() => {
    settle()
    const timer = setTimeout(() => work.current.settle(), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [events, selected, hovered, spread, map])
  useLayoutEffect(follow)

  return (
    <div
      ref={layer}
      aria-label="Events on the map"
      className="pointer-events-none fixed inset-0 overflow-hidden"
      // The map zooms under a plate as it does beside one.
      onWheel={(e) =>
        map.renderer.domElement.dispatchEvent(new WheelEvent('wheel', e.nativeEvent))
      }
    >
      {marks.map((m) => {
        const [lead] = m.events
        const spot = spotOf(lead)!
        const isOpen = m.events.length === 1 && lead.id === selected
        const raised = m.offset && [selected, hovered].includes(m.id)
        return (
          <div
            key={m.id}
            ref={(el) => {
              if (el) els.current.set(m.id, el)
              else els.current.delete(m.id)
            }}
            className="absolute top-0 left-0"
            style={{ zIndex: raised || m.events.length > 1 ? 1 : undefined }}
          >
            <svg className="absolute overflow-visible" width="1" height="1" aria-hidden>
              {m.offset && <Line offset={m.offset} from={REACH[spot]} />}
              <EventPoint spot={spot} selected={isOpen} />
            </svg>
            <button
              type="button"
              aria-label={lead.name}
              tabIndex={m.offset ? -1 : 0}
              className="pointer-events-auto absolute -top-3 -left-3 size-6 rounded-full phone:-top-5 phone:-left-5 phone:size-10 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => open(lead.id)}
              onPointerEnter={(p) => p.pointerType === 'mouse' && hover(lead.id)}
              onPointerLeave={() => hover(null)}
            />
            {m.offset && (
              <div
                className={cn(
                  'absolute flex gap-1',
                  m.offset.side === 'w' && 'flex-row-reverse',
                )}
                style={hang(m.offset)}
              >
                <div className="rounded-[2px] shadow-[0_3px_8px_-3px_rgb(27_22_18/0.6)]">
                  {m.events.map((e, i) => (
                    <Plate
                      key={e.id}
                      event={e}
                      date={date(e)}
                      selected={e.id === selected}
                      lit={e.id === hovered}
                      joined={i > 0}
                      onOpen={() => open(e.id)}
                      onHover={(on) => hover(on ? e.id : null)}
                    />
                  ))}
                </div>
                {m.more.length > 0 && (
                  <button
                    type="button"
                    aria-label={`${m.more.length} more here`}
                    onClick={() => setSpread(m.id)}
                    className={cn(
                      PLATE_LOOK,
                      'figures pointer-events-auto h-7 px-1.5 text-[13px] text-[#6b5d4b] decoration-dotted underline-offset-[3px] shadow-[0_3px_8px_-3px_rgb(27_22_18/0.6)] hover:text-[#9a3e35] hover:underline dark:text-[#cbbd9f] dark:hover:text-[#d4ae66]',
                    )}
                  >
                    +{m.more.length}
                  </button>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** The interface's own paper, a little lighter than its panels so it reads over the map. */
const PLATE_LOOK =
  'rounded-[2px] border border-[rgb(42_36_30/0.42)] bg-[rgb(244_239_227/0.97)] text-[#2a241e] dark:border-[rgb(212_174_102/0.38)] dark:bg-[rgb(37_32_26/0.94)] dark:text-[#f3ebda]'

function Plate(props: {
  event: EventEntry
  date: string
  selected: boolean
  lit: boolean
  /** Under another at the same spot. */
  joined: boolean
  onOpen: () => void
  onHover: (on: boolean) => void
}) {
  const { event: e, selected, lit } = props
  return (
    <button
      type="button"
      onClick={props.onOpen}
      onPointerEnter={() => props.onHover(true)}
      onPointerLeave={() => props.onHover(false)}
      className={cn(
        PLATE_LOOK,
        'pointer-events-auto flex h-7 w-full items-baseline gap-2 px-[9px] pt-[3px] leading-[19px] whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring',
        props.joined && '-mt-px',
        selected &&
          'border-[rgb(248_241_226/0.55)] bg-[#9a3e35] text-[#f8f1e2] dark:border-[rgb(248_241_226/0.55)] dark:bg-[#9a3e35] dark:text-[#f8f1e2]',
      )}
    >
      <span
        className={cn(
          'font-medium decoration-dotted underline-offset-[3px]',
          lit && 'underline',
          lit && !selected && 'text-[#9a3e35] dark:text-[#d4ae66]',
        )}
        style={{ fontSize: NAME_EM[e.prominence] }}
      >
        {plateName(e)}
      </span>
      {props.date && (
        <span
          className={cn(
            'figures ml-auto',
            selected ? 'text-[#f0d9c6]' : 'text-[#6b5d4b] dark:text-[#cbbd9f]',
          )}
          style={{ fontSize: DATE_EM[e.prominence] }}
        >
          {props.date}
        </span>
      )}
    </button>
  )
}

/** The query mark is the map's sign of doubt: here, of where it was. */
const plateName = (e: EventEntry) => (spotOf(e) === 'doubt' ? `${e.name}?` : e.name)

/** From the point's edge, up or down to the elbow, then level to the plate. */
function Line({ offset: o, from }: { offset: Offset; from: number }) {
  const d = o.side === 'e' ? 1 : -1
  const elbow = along(o)
  const length = Math.hypot(elbow, o.dy)
  const x = (elbow * from) / length
  const y = (o.dy * from) / length
  const path = `M${x} ${y}L${elbow} ${o.dy}` + (o.run < 0 ? '' : `h${d * STUB}`)
  return (
    <>
      <path d={path} fill="none" stroke="#1b1612" strokeOpacity="0.4" strokeWidth="3" />
      <path d={path} fill="none" stroke="#f8f1e2" strokeWidth="1.1" />
    </>
  )
}

function hang(o: Offset) {
  const x = o.run + STUB
  return o.side === 'e'
    ? { left: x, top: o.dy, transform: 'translateY(-50%)' }
    : { right: x, top: o.dy, transform: 'translateY(-50%)' }
}

let measure: CanvasRenderingContext2D | null = null
function plateWidth(e: EventEntry, date: string) {
  measure ??= document.createElement('canvas').getContext('2d')
  if (!measure) return 160
  measure.font = `500 ${NAME_EM[e.prominence]}px 'EB Garamond Variable'`
  const name = measure.measureText(plateName(e)).width
  measure.font = `400 ${DATE_EM[e.prominence]}px 'EB Garamond Variable'`
  const day = date ? measure.measureText(date).width + PLATE.gap : 0
  return Math.ceil(name + day + PLATE.pad)
}

/** The panels lying over the map now, which mark themselves `data-over-map`. */
function panels(): Box[] {
  return [...document.querySelectorAll<HTMLElement>('[data-over-map]')].map((el): Box => {
    const r = el.getBoundingClientRect()
    // The phone's sheet says where its top comes to rest, which it may not have reached.
    const rest = Number(el.dataset.overMap || NaN)
    return [r.left, Number.isNaN(rest) ? r.top : rest, r.right, r.bottom]
  })
}
