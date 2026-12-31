import {
  type ClaimKind,
  type Evidence,
  type MarksShown,
  MODEL_KEY,
  type PoliticsLegend,
} from '@roma-cognita/engine'
import {
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Eye } from 'lucide-react'
import { create } from 'zustand'
import { EVIDENCE, EvidenceIcon } from '@/components/Evidence.tsx'
import { LegendIcon } from '@/components/icons/menu.tsx'
import { cn } from '@/lib/utils'
import { EventPoint } from '@/components/EventPoint.tsx'
import { useEvents } from '@/eventsStore.ts'
import { type Spot, spotOf } from '@/lib/events.ts'
import { Header } from '@/components/Panel.tsx'
import { formatYear } from '@/lib/year.ts'
import { useExplorer } from '@/store.ts'

/**
 * The legend (DESIGN.md §8.3): what each colour and mark on the map means, for the year
 * shown. Its row is in the title block, under the index, and the key opens beside the
 * block, about half its height: anchored to the block, which never changes width, it
 * neither moves nor covers the person panel beneath. It is not a dialog: the
 * map and the timeline stay live while it is open, and only its row closes it. Colours
 * are read from the engine, never restated here, so a change to the palette cannot
 * leave the legend behind. Each kind of doubt is keyed only in a year that has some.
 * Zoomed right into Rome, where the model of the city stands, it keys the model
 * instead: how what stands there is known, and what it is built of.
 */
export function Legend() {
  const open = useLegend((s) => s.open)
  const data = useLegendData()
  if (!open || !data) return null
  return (
    <aside
      id="legend-key"
      aria-label="Legend"
      className={cn(
        'pointer-events-auto absolute top-0 left-full ml-3 flex w-max animate-in rounded-lg rule-double bg-card/95 text-card-foreground shadow-plate backdrop-blur-sm duration-150 fade-in-0 slide-in-from-left-1 select-none',
        // The model's key has pictures: it takes the block's whole height, or more if its
        // text needs it.
        data.model ? 'min-h-full px-4 py-3' : 'py-2.5 pr-3.5 pl-2',
      )}
    >
      <LegendKey {...data} />
    </aside>
  )
}

/** The legend as a panel of the phone's sheet, its columns one under another. */
export function LegendPanel() {
  const data = useLegendData()
  const year = useExplorer((s) => s.year)
  if (!data) return null
  return (
    <div className="flex flex-col gap-2 pb-4">
      <Header
        title="Legend"
        standing={data.model ? 'The model of Rome' : `The map in ${formatYear(year)}`}
        onClose={() => {}}
      />
      <LegendKey {...data} className="px-(--card-spacing)" />
    </div>
  )
}

/** What the key keys: the year shown, at the zoom shown. */
function useLegendData(): LegendData | null {
  const map = useExplorer((s) => s.map)
  const year = useExplorer((s) => s.year)
  const modelShown = useExplorer((s) => s.modelShown)
  const marks = useExplorer((s) => s.marks)
  const events = useEvents((s) => s.events)
  const spots = useMemo(() => {
    const on = events?.inYear(year).events.flatMap((e) => spotOf(e) ?? [])
    return on?.length ? new Set(on) : undefined
  }, [events, year])
  const data = useMemo(() => {
    if (!map) return null
    const politics = map.politics.legend(year)
    if (!politics) return null
    const seat = map.places.seatsIn(year)[0]
    return {
      politics,
      seat: seat && {
        fill: `#${map.politics.colourOf(seat.polity, year).getHexString()}`,
      },
    }
  }, [map, year])
  return data && { ...data, marks, spots, model: modelShown ? MODEL_KEY : undefined }
}

/** The legend's row in the title block, under the index: it opens the key beside it. */
export function LegendRow() {
  const open = useLegend((s) => s.open)
  const toggle = useLegend((s) => s.toggle)
  return (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={open}
      aria-controls="legend-key"
      className="group flex w-full items-center gap-2 rounded-md px-3 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
    >
      <LegendIcon
        className={cn(
          'transition-colors group-hover:text-primary',
          open ? 'text-primary' : 'text-muted-foreground',
        )}
      />
      <span
        className={cn('transition-colors group-hover:text-primary', open && 'text-primary')}
      >
        Legend
      </span>
      {/* Open, the row is marked as a list's chosen row is: the seat's diamond, in gold. */}
      <span
        className={cn(
          'mr-1 ml-auto size-1.5 rotate-45 bg-gold transition-opacity duration-200',
          !open && 'opacity-0',
        )}
        aria-hidden
      />
    </button>
  )
}

const STORE = 'legend-open'

/**
 * Whether the key is open, shared by its row and its plate: closed until the reader
 * opens it, then as they left it.
 */
const useLegend = create<{ open: boolean; toggle(): void }>()((set, get) => ({
  open: (() => {
    try {
      return localStorage.getItem(STORE) === 'true'
    } catch {
      return false
    }
  })(),
  toggle() {
    const open = !get().open
    set({ open })
    try {
      localStorage.setItem(STORE, String(open))
    } catch {}
  },
}))

export interface LegendData {
  politics: PoliticsLegend
  /** A kingdom drawn by its seat this year, in its colour. The map names it. */
  seat?: { fill: string }
  /** Which marks this zoom draws. */
  marks: MarksShown
  /** How the year's events are placed, where it has any: each kind is keyed that occurs. */
  spots?: Set<Spot>
  /** The model of Rome's colours, while it stands: the legend keys it instead. */
  model?: typeof MODEL_KEY
}

/**
 * A row of the key's first two columns. One with a kind shows its ground alone on the map;
 * unclaimed land has none, being what is left when every colour is gone.
 */
interface KindRow {
  kind?: ClaimKind
  swatch: ReactNode
  title: string
}

/**
 * The key itself, from data; the playground draws it from a sample. Short columns of
 * three rows at most: who holds the ground, how well that is known (each only in a year
 * that has some), the marks this zoom draws, and how surely the year's events are placed,
 * where it has any. Pointing at a row of the first two
 * shows that ground alone on the map, every other claim thinned; a click keeps it so.
 */
export function LegendKey({
  politics,
  seat,
  marks,
  spots,
  model,
  className,
}: LegendData & { className?: string }) {
  if (model) return <ModelKey model={model} className={className} />
  return (
    <ClaimsKey
      politics={politics}
      seat={seat}
      marks={marks}
      spots={spots}
      className={className}
    />
  )
}

function ClaimsKey({
  politics,
  seat,
  marks,
  spots,
  className,
}: Omit<LegendData, 'model'> & { className?: string }) {
  const map = useExplorer((s) => s.map)
  const rome = politics.powers.find((p) => p.id === 'rome')
  const others = [...new Set(politics.powers.filter((p) => p !== rome).map((p) => p.fill))]
  // Doubt is keyed in Rome's colour, as most of the map is.
  const fill = rome?.fill ?? others[0]

  const holders: KindRow[] = []
  if (rome)
    holders.push({ kind: 'rome', swatch: <Swatch fill={rome.fill} />, title: 'Rome' })
  if (rome?.client)
    holders.push({
      kind: 'client',
      swatch: <Swatch fill={rome.client} />,
      title: 'Client kingdom',
    })
  if (others.length)
    holders.push({
      kind: 'other',
      swatch: <Strip fills={others.slice(0, 3)} />,
      title: 'Another power',
    })
  const known: KindRow[] = []
  if (fill && politics.schematic)
    known.push({
      kind: 'schematic',
      swatch: <Rough fill={fill} />,
      title: 'Frontier rough',
    })
  if (politics.unclaimed)
    known.push({
      swatch: <Swatch fill={GROUND} />,
      title: 'No claim recorded',
    })
  // The map draws a doubtful claim as any other, so this row keys no colour: it asks.
  if (politics.uncertain)
    known.push({
      kind: 'uncertain',
      swatch: (
        <span className="grid w-5 shrink-0 place-items-center">
          <Eye className="size-3.5" aria-hidden />
        </span>
      ),
      title: 'Show uncertain claims',
    })

  const keyed = [...holders, ...known].flatMap((r) => r.kind ?? [])
  const point = usePointing<ClaimKind>((kind) => map?.showKind(kind), keyed)
  const column = (rows: KindRow[]) => (
    <div className="flex flex-col">
      {rows.map(({ kind, swatch, title }) =>
        !kind ? (
          <div
            key={title}
            className={cn(
              'flex h-6 items-center gap-2 px-1.5 whitespace-nowrap phone:h-10 phone:gap-3 transition-opacity duration-300 ease-out',
              point.shown && 'opacity-50',
            )}
          >
            {swatch}
            {title}
          </div>
        ) : (
          <button
            key={kind}
            type="button"
            {...point.row(kind)}
            className={cn(
              'flex h-6 cursor-pointer items-center gap-2 rounded-sm phone:h-10 phone:gap-3 px-1.5 text-left whitespace-nowrap transition-[opacity,background-color] duration-300 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
              point.shown === kind && 'bg-foreground/[0.07]',
              point.shown && point.shown !== kind && 'opacity-50',
            )}
          >
            {swatch}
            <span
              className={cn(
                'transition-colors duration-300 ease-out',
                point.shown === kind && 'text-primary',
              )}
            >
              {title}
            </span>
            <Kept on={point.kept === kind} />
          </button>
        ),
      )}
    </div>
  )

  const closeMarks = [
    marks.seats && seat && (
      <MarkRow key="seat" mark={<Seat fill={seat.fill} />}>
        Kingdom, extent unknown
      </MarkRow>
    ),
    marks.roads && (
      <MarkRow key="road" mark={<Road />}>
        Road, where dated
      </MarkRow>
    ),
  ].filter(Boolean)

  return (
    <div
      className={cn(
        'flex gap-1.5 text-[13px] leading-none phone:flex-col phone:text-base phone:leading-none',
        className,
      )}
    >
      {/* Left as a whole: the gap between two rows is no leaving. */}
      <div className="flex gap-1.5 phone:flex-col" onPointerLeave={point.leave}>
        {column(holders)}
        {known.length > 0 && (
          <>
            <Rule />
            {column(known)}
          </>
        )}
      </div>
      <Rule />
      <div className="flex flex-col pl-1 phone:pl-1.5">
        <MarkRow mark={<Capital />}>Provincial or royal seat</MarkRow>
        {/* A named dot says what it is: it gives up its row where others need one. */}
        {closeMarks.length < 2 && <MarkRow mark={<Town />}>Town</MarkRow>}
        {closeMarks}
      </div>
      {spots && (
        <>
          <Rule />
          <div className="flex flex-col pl-1 phone:pl-1.5">
            {EVENT_SPOTS.filter(({ spot }) => spots.has(spot)).map(({ spot, title }) => (
              <div
                key={spot}
                className="flex h-6 items-center gap-2 whitespace-nowrap phone:h-9 phone:gap-3"
              >
                <EventChip spot={spot} />
                {title}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

const EVENT_SPOTS: { spot: Spot; title: string }[] = [
  { spot: 'at', title: 'Event here' },
  { spot: 'near', title: 'Event near here' },
  { spot: 'doubt', title: 'Event perhaps here' },
]

/** An event's mark as the map draws it: light, so it sits on a chip of the sea. */
function EventChip({ spot }: { spot: Spot }) {
  return (
    <svg
      width="20"
      height="18"
      viewBox="-12 -10.8 24 21.6"
      className="block shrink-0 rounded-[2px] bg-[#35527a]"
      aria-hidden
    >
      <EventPoint spot={spot} />
    </svg>
  )
}

function MarkRow({ mark, children }: { mark: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-6 items-center gap-2 whitespace-nowrap phone:h-9 phone:gap-3">
      <Mark>{mark}</Mark>
      {children}
    </div>
  )
}

/** Kept, a row is marked as the title block's open one is. */
function Kept({ on }: { on: boolean }) {
  return (
    <span
      className={cn(
        'mr-1 ml-auto size-1.5 shrink-0 rotate-45 bg-gold transition-opacity',
        !on && 'opacity-0',
      )}
      aria-hidden
    />
  )
}

/**
 * Rows that show something alone on the map: while the pointer or the keyboard's focus
 * is on one, and after a click until the next, while the reader moves about. Only what
 * is in `keyed` shows, so a row that goes with the year lets the map go.
 */
function usePointing<K extends string>(
  show: (kind: K | null) => void,
  keyed: readonly K[],
) {
  const [over, setOver] = useState<K | null>(null)
  const [kept, setKept] = useState<K | null>(null)
  const wanted = over ?? kept
  const shown = wanted && keyed.includes(wanted) ? wanted : null
  const latest = useRef(show)
  latest.current = show
  // Once the pointer has rested on a row, so that running past one does not stir the map.
  useEffect(() => {
    const t = setTimeout(() => latest.current(shown), REST_MS)
    return () => clearTimeout(t)
  }, [shown])
  // The key gone, nothing would say why the colours are gone.
  useEffect(() => () => latest.current(null), [])
  return {
    shown,
    kept,
    leave: () => setOver(null),
    row: (kind: K) => ({
      'aria-pressed': kept === kind,
      onPointerEnter: (e: PointerEvent) => e.pointerType === 'mouse' && setOver(kind),
      onFocus: (e: FocusEvent) => e.target.matches(':focus-visible') && setOver(kind),
      onBlur: () => setOver(null),
      onClick: () => setKept(kept === kind ? null : kind),
    }),
  }
}

/** How long the pointer rests on a row before the map shows it, ms. */
const REST_MS = 70
const EVIDENCE_KINDS = EVIDENCE.map((e) => e.kind)

/**
 * The model of Rome's key: how what stands there is known, then its stones. Pointing at
 * a kind of evidence shows it alone on the map, the rest turned to plaster; a click
 * keeps it so while the reader moves about.
 */
function ModelKey({ model, className }: { model: typeof MODEL_KEY; className?: string }) {
  const map = useExplorer((s) => s.map)
  const point = usePointing<Evidence>((kind) => map?.showEvidence(kind), EVIDENCE_KINDS)
  const { shown } = point
  return (
    <div className={cn('flex gap-4 text-sm phone:flex-col', className)}>
      {/* Left as a whole: the gap between two rows is no leaving. */}
      <div
        className="-mx-2 flex w-[308px] flex-col justify-between phone:w-auto"
        onPointerLeave={point.leave}
      >
        {EVIDENCE.map(({ kind, title, line }) => (
          <button
            key={kind}
            type="button"
            {...point.row(kind)}
            className={cn(
              'flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-left transition-[opacity,background-color] duration-300 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
              shown === kind && 'bg-foreground/[0.07]',
              shown && shown !== kind && 'opacity-50',
            )}
          >
            <EvidenceIcon kind={kind} />
            <span className="leading-tight">
              <span
                className={cn(
                  'transition-colors duration-300 ease-out',
                  shown === kind && 'text-primary',
                )}
              >
                {title}
              </span>
              <span className="block text-xs text-muted-foreground">{line}</span>
            </span>
            <Kept on={point.kept === kind} />
          </button>
        ))}
      </div>
      <Rule />
      <div className="flex flex-col justify-center gap-2 phone:grid phone:grid-cols-2">
        <Key swatch={<Swatch fill={model.marble} />}>Marble</Key>
        <Key swatch={<Swatch fill={model.stucco} />}>Stucco over tufa</Key>
        <Key swatch={<Swatch fill={model.travertine} />}>Travertine</Key>
        <Key swatch={<Swatch fill={model.basalt} />}>Basalt paving</Key>
      </div>
    </div>
  )
}

/** The hairline between the key's columns, or on a phone its parts. */
function Rule() {
  return <span className="w-px self-stretch bg-rule phone:h-px phone:w-auto" aria-hidden />
}

/**
 * A map mark, as it is drawn: ink on a paper hairline. Over Parchment that reads as is;
 * over Ink & gold the ink would vanish, so the mark sits on a small tile of paper, as
 * it sits on land on the map.
 */
export function Mark({ children }: { children: ReactNode }) {
  return (
    <span className="grid h-[18px] w-5 place-items-center rounded-[2px] dark:bg-[#EDE6D6]/90">
      {children}
    </span>
  )
}

function Key({ swatch, children }: { swatch: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid w-5 shrink-0 place-items-center">{swatch}</span>
      <span className="leading-tight whitespace-nowrap">{children}</span>
    </div>
  )
}

/** A fill as the map shows it. */
export function Swatch({ fill }: { fill: string }) {
  return <span className={SWATCH} style={{ background: fill }} />
}

const SWATCH =
  'block h-3 w-5 shrink-0 overflow-hidden rounded-[1px] ring-1 ring-foreground/25'

/** Bare ground (DESIGN.md §8.1 `ground-green`): what shows through, and past, a claim. */
const GROUND = '#7C8848'

/** A schematic frontier: the claim gives out into the ground, with no line. */
function Rough({ fill }: { fill: string }) {
  return (
    <span
      className={SWATCH}
      style={{ background: `linear-gradient(90deg, ${fill} 30%, ${GROUND} 90%)` }}
    />
  )
}

function Strip({ fills }: { fills: string[] }) {
  return (
    <span className={cn(SWATCH, 'flex')}>
      {fills.map((f) => (
        <span key={f} className="flex-1" style={{ background: f }} />
      ))}
    </span>
  )
}

// The engine's own marks (labels/PlaceLayer.ts): engraved symbols in ink, on a paper
// hairline. Colours are the renderer's INK and PAPER.
const INK = '#2A241E'
const PAPER = '#EDE6D6'

export const Town = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
    <circle cx="8" cy="8" r="3.2" fill={PAPER} opacity="0.55" />
    <circle cx="8" cy="8" r="2.4" fill={INK} />
  </svg>
)
export const Capital = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
    <circle cx="8" cy="8" r="4.5" fill={PAPER} stroke={INK} strokeWidth="1.3" />
    <circle cx="8" cy="8" r="1.8" fill={INK} />
  </svg>
)
export const Caput = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
    <circle
      cx="8"
      cy="8"
      r="7"
      fill={PAPER}
      fillOpacity="0.5"
      stroke={INK}
      strokeWidth="0.9"
    />
    <circle cx="8" cy="8" r="4.3" fill={PAPER} stroke={INK} strokeWidth="1.2" />
    <circle cx="8" cy="8" r="1.7" fill={INK} />
  </svg>
)
export const Seat = ({ fill }: { fill: string }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
    <rect
      x="4.5"
      y="4.5"
      width="7"
      height="7"
      transform="rotate(45 8 8)"
      fill={fill}
      stroke={INK}
      strokeWidth="1.1"
    />
  </svg>
)
/**
 * A person, for the index: not a mark the map draws, but engraved as those are, as a
 * coin shows a Roman: a head in profile, the bust cut off by the rim. It has no wreath:
 * at this size a laurel cannot be told from hair.
 */
export const Portrait = () => {
  const clip = useId()
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <defs>
        <clipPath id={clip}>
          <circle cx="8" cy="8" r="7.2" />
        </clipPath>
      </defs>
      <circle cx="8" cy="8" r="7.2" fill={PAPER} />
      <path
        clipPath={`url(#${clip})`}
        fill={INK}
        d="M5.2 15.5 5.5 12.4C5.5 11.6 5 11 4.6 10.3 3.7 8.9 3.6 6.6 4.6 5.1 5.6 3.6 7.6 3.1 8.9 3.6 10.2 3.9 10.9 4.9 11 6.1L12.4 8.4C12.4 8.6 12.1 8.7 11.5 8.7L11.65 9.15 11.3 9.35 11.5 9.75C11.5 10.6 11.1 11 10.4 11.1 10 11.15 9.8 11.4 9.8 11.9L10.3 15.5Z"
      />
      {/* The rim over the bust, so that no paper shows between them. */}
      <circle cx="8" cy="8" r="7.2" fill="none" stroke={INK} strokeWidth="0.8" />
    </svg>
  )
}
// A main road (roads/shading.ts): 3.2 px, a warm core between 0.8 px edges.
const Road = () => (
  <svg width="20" height="8" viewBox="0 0 20 8" aria-hidden>
    <rect x="0" y="2.4" width="20" height="3.2" fill="#2E1C13" />
    <rect x="0" y="3.2" width="20" height="1.6" fill="#E4D3AE" />
  </svg>
)
