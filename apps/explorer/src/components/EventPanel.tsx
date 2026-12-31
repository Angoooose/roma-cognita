import type { EventEntry, EventSource } from '@roma-cognita/schema'
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { EventRow, OPENS, ROW, Under } from '@/components/EventRow.tsx'
import { Certainty } from '@/components/Marks.tsx'
import { Cite, NAME, Plate, Scroll, STAYS, useClose } from '@/components/Panel.tsx'
import { PersonLink } from '@/components/PersonLink.tsx'
import { Button } from '@/components/ui/button'
import { useEvents } from '@/eventsStore.ts'
import {
  cap,
  count,
  type Events,
  type Evidence,
  evidence,
  naming,
  type Participant,
  restsOn,
  type Side,
  sides,
  spotOf,
  WHERE,
  whenFull,
  whereIs,
} from '@/lib/events.ts'
import { cn } from '@/lib/utils'
import { formatSpan, formatYear } from '@/lib/year.ts'
import { useExplorer } from '@/store.ts'

/**
 * One event (DESIGN.md §8.3): the war it was part of, when and where, a sentence, the
 * sides, a war's course by year, and what came before and after. How we know it is a
 * page of its own, reached from the panel.
 */
export function EventPanel({ event: e, events }: { event: EventEntry; events: Events }) {
  const [proof, setProof] = useState(false)
  return (
    <Plate data-over-map className="pointer-events-auto min-h-0 w-full gap-0 py-0">
      {/* Keyed, so that each page opens at its top. */}
      <Scroll key={String(proof)}>
        <div className="px-4 pt-1.5 pb-2 text-sm phone:pt-0 phone:pb-6">
          {proof ? (
            <Proof event={e} onBack={() => setProof(false)} />
          ) : (
            <About event={e} events={events} onProof={() => setProof(true)} />
          )}
        </div>
      </Scroll>
    </Plate>
  )
}

/** The way back, and the way out. */
function TopRow({ children, onBack }: { children: ReactNode; onBack: () => void }) {
  const close = useClose(useEvents((s) => s.close))
  return (
    <div className={cn('flex items-center', STAYS)}>
      <button
        type="button"
        onClick={onBack}
        className="figures -ml-1 flex min-w-0 items-center gap-0.5 rounded-sm py-1 text-left text-xs text-muted-foreground phone:py-2.5 phone:text-sm transition-colors outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        <ChevronLeft className="size-3.5 shrink-0" />
        <span className="truncate">{children}</span>
      </button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Close"
        onClick={close}
        className="-mr-2 ml-auto"
      >
        <X />
      </Button>
    </div>
  )
}

const Title = ({ children }: { children: ReactNode }) => (
  <h2 className="text-base leading-snug font-semibold text-balance phone:text-lg">
    {children}
  </h2>
)

function About(props: { event: EventEntry; events: Events; onProof: () => void }) {
  const { event: e, events } = props
  const year = useExplorer((s) => s.year)
  const backToList = useEvents((s) => s.backToList)
  const open = useEvents((s) => s.open)
  const parts = events.parts(e.id)
  const parents = e.partOf.flatMap((id) => events.get(id) ?? [])
  const before = events.before(e)
  const after = events.following(e)
  return (
    <>
      <TopRow onBack={backToList}>All events of {formatYear(year)}</TopRow>
      <header data-sheet-heading className="pt-0.5 pb-3.5">
        {parents.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => open(p.id)}
            className={cn(ROW, 'mb-0.5 text-xs text-primary')}
          >
            <span className={OPENS}>{p.name}</span>
            <span className="figures text-muted-foreground">
              {' '}
              · {formatSpan([p.from.year, p.to.year])}
            </span>
          </button>
        ))}
        <Title>{e.name}</Title>
        <p className="figures mt-0.5 text-pretty text-muted-foreground">
          {cap(whenFull(e))}
          {whereIs(e) && (
            <>
              {' · '}
              <Place event={e} year={year} />
            </>
          )}
          {parts.length > 0 && ` · ${count(parts.length, 'event')}`}
        </p>
        <p className="mt-2.5 text-pretty">{e.summary}</p>
      </header>
      <Sides event={e} year={year} />
      {parts.length > 0 && <Course parts={parts} />}
      <button
        type="button"
        onClick={props.onProof}
        className={cn(ROW, 'flex items-center border-t border-rule py-2.5')}
      >
        <span>
          <span className={cn(OPENS, 'font-medium')}>How we know</span>
          <Under>{restsOn(e)}</Under>
        </span>
        <ChevronRight className="ml-auto size-3.5 shrink-0" />
      </button>
      {before.length + after.length > 0 && (
        <div className="border-t border-rule py-1.5">
          <Steps label="Before" events={before} />
          <Steps label="After" events={after} />
        </div>
      )}
    </>
  )
}

/** What led to the event, or followed from it: a line each, the first of them labelled. */
function Steps({ label, events }: { label: string; events: EventEntry[] }) {
  const open = useEvents((s) => s.open)
  return events.map((e, i) => (
    <button
      key={e.id}
      type="button"
      aria-label={`${label}: ${e.name}`}
      onClick={() => open(e.id)}
      className={cn(ROW, 'flex items-baseline py-1.5 leading-5')}
    >
      <span className="w-13 shrink-0 text-xs text-muted-foreground">
        {i === 0 && label}
      </span>
      <span className={cn(OPENS, 'min-w-0 flex-1 font-medium text-balance')}>{e.name}</span>
      <ChevronRight className="size-3.5 shrink-0 self-center text-muted-foreground" />
    </button>
  ))
}

/** Where it was, opening the place if the map has it that year. */
function Place({ event: e, year }: { event: EventEntry; year: number }) {
  const map = useExplorer((s) => s.map)
  const goToPlace = useExplorer((s) => s.goToPlace)
  const { name, place } = e.where ?? {}
  if (!name || !place || !map?.shows({ kind: 'place', id: place }, year)) return whereIs(e)
  return (
    <>
      {WHERE[spotOf(e)!]}
      <button type="button" onClick={() => goToPlace(place, year)} className={NAME}>
        {name}
      </button>
    </>
  )
}

/** A state, opening on the map if it held ground that year. */
function PolityName(props: { polity: { id: string; name: string }; year: number }) {
  const map = useExplorer((s) => s.map)
  const goToPolity = useExplorer((s) => s.goToPolity)
  const { polity, year } = props
  if (!map?.shows({ kind: 'polity', id: polity.id }, year)) return polity.name
  return (
    <button type="button" onClick={() => goToPolity(polity.id, year)} className={NAME}>
      {polity.name}
    </button>
  )
}

/**
 * The sides, facing each other: the winners on the left and the losers on the right, each
 * with whoever shared their end. Those who neither won nor lost stand below, or in the
 * columns themselves where nobody did.
 */
function Sides({ event, year }: { event: EventEntry; year: number }) {
  const all = sides(event)
  if (!all.length) return null
  const won = all.filter((s) => s.outcome === 'won')
  const lost = all.filter((s) => s.outcome === 'lost')
  const facing = won.length > 0 && lost.length > 0
  const rest = facing ? all.filter((s) => !won.includes(s) && !lost.includes(s)) : all
  return (
    <>
      {facing && (
        <div className="grid grid-cols-2 border-t border-rule">
          <SideColumn sides={won} year={year} className="py-2.5 pr-3" />
          <SideColumn sides={lost} year={year} className="border-l py-2.5 pl-3" />
        </div>
      )}
      {rest.length > 0 && (
        <div
          className={cn(
            'grid gap-x-6 gap-y-3 border-t border-rule py-2.5',
            rest.length > 1 && 'grid-cols-2',
          )}
        >
          {rest.map((s, i) => (
            <SideColumn key={i} sides={[s]} year={year} />
          ))}
        </div>
      )}
    </>
  )
}

/** Those who met one end, said once at the head. */
function SideColumn(props: { sides: Side[]; year: number; className?: string }) {
  const { sides, year, className } = props
  const outcome = sides[0].outcome
  return (
    <div className={cn('min-w-0', className)}>
      {outcome && (
        <p
          className={cn(
            'flex items-center gap-1.5 text-xs',
            outcome === 'won' ? 'text-primary' : 'text-muted-foreground',
          )}
        >
          {outcome === 'won' && <span className="size-1.5 rotate-45 bg-gold" aria-hidden />}
          {cap(outcome)}
        </p>
      )}
      <div className="space-y-2">
        {sides.map((s, i) => (
          <div key={i}>
            {(s.name || s.polity) && (
              <h3 className="text-xs font-semibold tracking-[0.05em]">
                {s.name ?? <PolityName polity={s.polity!} year={year} />}
              </h3>
            )}
            {s.name && s.polity && (
              <Under>
                <PolityName polity={s.polity} year={year} />
              </Under>
            )}
            <ul className="mt-0.5">
              {s.who.map((w, j) => (
                <Person key={j} who={w} year={year} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Someone who took part, over the state they acted for; or a state, for itself. */
function Person({ who, year }: { who: Participant; year: number }) {
  const alone = who.polity?.name === who.name
  return (
    <li className="py-[3px] leading-tight">
      {alone ? (
        <PolityName polity={who.polity!} year={year} />
      ) : who.id ? (
        <PersonLink id={who.id} uncertain={who.uncertain}>
          {who.name}
        </PersonLink>
      ) : (
        who.name
      )}
      {who.uncertain && (alone || !who.id) && (
        <span className="text-muted-foreground">?</span>
      )}
      {who.polity && !alone && (
        <Under>
          <PolityName polity={who.polity} year={year} />
        </Under>
      )}
    </li>
  )
}

/** The fewest events whose spread over the years is worth drawing. */
const SPREAD = 9

/** Everything a war was made of, under the years it began in. */
function Course({ parts }: { parts: EventEntry[] }) {
  const byYear = new Map<number, EventEntry[]>()
  for (const e of parts) byYear.set(e.from.year, [...(byYear.get(e.from.year) ?? []), e])
  const years = [...byYear.keys()].sort((a, b) => a - b)
  return (
    <section aria-label="Its course" className="border-t border-rule">
      {years.length > 1 && parts.length >= SPREAD && (
        <Spread first={years[0]} last={years.at(-1)!} byYear={byYear} />
      )}
      {years.map((y, i) => (
        <div key={y} className={cn('flex py-1.5', i > 0 && 'border-t')}>
          <h3 className="figures w-9 shrink-0 py-0.5 leading-5 font-semibold tracking-normal text-primary">
            {1 - y}
          </h3>
          <ol className="min-w-0 flex-1">
            {byYear.get(y)!.map((e) => (
              <EventRow key={e.id} event={e} year={y} compact />
            ))}
          </ol>
        </div>
      ))}
    </section>
  )
}

/** The tallest bar of a war's spread, px, and the most years that are all numbered. */
const BAR_MAX = 40
const NUMBERED = 9

/** How a war's events fell over its years: a bar for each, with its number. */
function Spread(props: { first: number; last: number; byYear: Map<number, EventEntry[]> }) {
  const { first, last, byYear } = props
  const years = Array.from({ length: last - first + 1 }, (_, i) => first + i)
  const most = Math.max(...[...byYear.values()].map((l) => l.length))
  const said = (y: number) =>
    years.length <= NUMBERED || y === first || y === last || (1 - y) % 5 === 0
  return (
    // The list under it says the same in words.
    <div
      className="figures flex items-end gap-[3px] border-b pt-3 pb-2 text-xs"
      aria-hidden
    >
      {years.map((y) => {
        const n = byYear.get(y)?.length ?? 0
        return (
          <span key={y} className="min-w-0 flex-1 text-center leading-none">
            <span className="mb-1 block text-muted-foreground">{n || ''}</span>
            <span
              className="block border-b border-foreground/70 bg-primary/80 bg-clip-content pb-[3px]"
              style={{ height: (BAR_MAX * n) / most + 4 }}
            />
            <span className="mt-1.5 flex h-3 justify-center">{said(y) && 1 - y}</span>
          </span>
        )
      })}
    </div>
  )
}

/** The page behind an event: its passages, by what each was read for. */
function Proof({ event: e, onBack }: { event: EventEntry; onBack: () => void }) {
  return (
    <>
      <TopRow onBack={onBack}>{e.name}</TopRow>
      <header className="pt-0.5 pb-3">
        <Title>How we know</Title>
        <p className="figures mt-0.5 text-muted-foreground">
          <span className="capitalize">
            <Certainty level={e.confidence} />
          </span>
          {restsOn(e).slice(e.confidence.length)}
        </p>
      </header>
      {evidence(e).map((x) => (
        <EvidenceSection key={x.title} evidence={x} />
      ))}
    </>
  )
}

/** The most passages a section sets out before the reader asks for the rest. */
const PASSAGES = 2

function EvidenceSection({ evidence: x }: { evidence: Evidence }) {
  const [all, setAll] = useState(false)
  const shown = all ? x.sources : x.sources.slice(0, PASSAGES)
  const more = x.sources.length - shown.length
  return (
    <section className="border-t border-rule pt-2.5 pb-3">
      <h3 className="flex items-baseline text-xs font-semibold tracking-[0.05em]">
        {x.title}
        {x.sources.length > 0 && (
          <span className="figures ml-auto font-sans font-normal tracking-normal text-muted-foreground">
            {count(x.sources.length, 'passage')}
          </span>
        )}
      </h3>
      {x.notes.map((n) => (
        <p key={n} className="mt-1.5 text-pretty">
          {n}
        </p>
      ))}
      <ol className="mt-2 space-y-2.5">
        {shown.map((s, i) => (
          <Passage key={i} s={s} />
        ))}
      </ol>
      {more > 0 && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className={cn(ROW, 'mt-2 flex items-center gap-1 text-xs text-primary')}
        >
          <span className={cn(OPENS, 'figures')}>{count(more, 'more passage')}</span>
          <ChevronDown className="size-3" />
        </button>
      )}
    </section>
  )
}

/** A passage's words, then where they are from and whom they name. */
function Passage({ s }: { s: EventSource }) {
  const who = naming(s)
  return (
    <li className="leading-snug">
      {s.quote && <p className="text-pretty">“{s.quote}”</p>}
      <p className="text-xs text-pretty text-muted-foreground">
        <Cite s={s} />
        {who && `, ${who}`}
      </p>
    </li>
  )
}
