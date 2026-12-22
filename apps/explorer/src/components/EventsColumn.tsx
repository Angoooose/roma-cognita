import type { ClaimRecord } from '@roma-cognita/engine'
import type { EventEntry } from '@roma-cognita/schema'
import { ChevronDown, ChevronLeft } from 'lucide-react'
import { Fragment, type ReactNode, useEffect, useMemo } from 'react'
import { SpotMark } from '@/components/EventPoint.tsx'
import { Certainty, Fold, Section } from '@/components/Marks.tsx'
import { Cite, Header } from '@/components/Panel.tsx'
import { PersonLink } from '@/components/PersonLink.tsx'
import { Card, CardContent } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useEvents } from '@/eventsStore.ts'
import {
  backing,
  covers,
  type Events,
  type Participant,
  sides,
  spotOf,
  whatWhere,
  whenFull,
  whenIn,
} from '@/lib/events.ts'
import { cn } from '@/lib/utils'
import { formatSpan, formatYear } from '@/lib/year.ts'
import { useExplorer } from '@/store.ts'

/**
 * The events, at the head of the right-hand column (DESIGN.md §8.3). At rest they are
 * one slim bar saying how many the year has, and the map shows none of them. The bar
 * unfolds into the year's list, which marks them on the map (EventMarks.tsx); a name in
 * the list or on the map opens the event in the list's place.
 */
export function EventsColumn() {
  const events = useEvents((s) => s.events)
  const id = useEvents((s) => s.event)
  const listOpen = useEvents((s) => s.listOpen)
  const close = useEvents((s) => s.close)

  useEffect(() => {
    if (!id && !listOpen) return
    const onKey = (e: KeyboardEvent) => {
      // A dialog over the map takes its own Escape first.
      if (e.key === 'Escape' && !e.defaultPrevented) close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [id, listOpen, close])

  if (!events) return null
  const event = id ? events.get(id) : undefined
  return event ? (
    <EventPanel key={event.id} event={event} events={events} />
  ) : (
    <EventsBar events={events} />
  )
}

function EventsBar({ events }: { events: Events }) {
  const year = useExplorer((s) => s.year)
  const open = useEvents((s) => s.listOpen)
  const toggle = useEvents((s) => s.toggleList)
  const { events: list, background } = useMemo(() => events.inYear(year), [events, year])
  return (
    <Card
      data-over-map
      className={cn(
        'pointer-events-auto min-h-0 w-full gap-0 py-0',
        // Folded, it keeps its height over whatever was inspected below it.
        !open && 'shrink-0',
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="events-list"
        className="flex h-[46px] shrink-0 items-center gap-2.5 px-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset"
      >
        <span className="font-heading text-base font-semibold tracking-[0.08em]">
          Events
        </span>
        <span className="figures ml-auto text-muted-foreground">
          {list.length || 'none'} in {formatYear(year)}
        </span>
        <ChevronDown
          className={cn('size-3.5 transition-transform', open && 'rotate-180')}
        />
      </button>
      {open && (
        <ScrollArea>
          <div
            id="events-list"
            className="mx-4 flex flex-col gap-3.5 border-t border-rule pt-2.5 pb-3.5"
          >
            {list.length > 0 && <EventList events={list} year={year} />}
            {background.length > 0 && (
              <Section title="Throughout the year">
                <EventList events={background} year={year} />
              </Section>
            )}
            {!list.length && !background.length && <NoneYet events={events} year={year} />}
          </div>
        </ScrollArea>
      )}
    </Card>
  )
}

/** A year with nothing recorded says where there is something: silence is not peace. */
function NoneYet({ events, year }: { events: Events; year: number }) {
  const goToYear = useExplorer((s) => s.goToYear)
  const first = Math.min(...events.all.map((e) => e.from.year))
  const last = Math.max(...events.all.map((e) => e.to.year))
  const before = Math.max(...events.all.map((e) => e.to.year).filter((y) => y < year))
  const after = Math.min(...events.all.map((e) => e.from.year).filter((y) => y > year))
  const nearest = [before, after].filter(Number.isFinite)
  return (
    <p className="text-pretty">
      {nearest.length > 1
        ? 'No event is recorded for this year.'
        : `Events are recorded only for ${formatSpan([first, last])} so far.`}{' '}
      Go to{' '}
      {nearest.map((y, i) => (
        <Fragment key={y}>
          {i > 0 && ' or '}
          <button type="button" onClick={() => goToYear(y)} className={LINK}>
            {formatYear(y)}
          </button>
        </Fragment>
      ))}
      .
    </p>
  )
}

const LINK =
  'cursor-pointer text-left underline decoration-foreground/25 decoration-dotted underline-offset-[3px] transition-colors hover:text-primary hover:decoration-primary/60'

function EventList(props: {
  events: EventEntry[]
  /** The year the list is of, which its dates leave out. */
  year: number
  /** What to say at the right in place of the date. */
  says?: (e: EventEntry) => ReactNode
}) {
  return (
    <ol>
      {props.events.map((e) => (
        <EventRow key={e.id} event={e}>
          {props.says ? props.says(e) : whenIn(e, props.year)}
        </EventRow>
      ))}
    </ol>
  )
}

/**
 * An event as the index sets a line: the mark the map gives it, its name, a leader, and
 * when it was. Pointing at it lights its mark on the map, and the other way round.
 */
function EventRow({ event: e, children }: { event: EventEntry; children: ReactNode }) {
  const lit = useEvents((s) => s.hovered === e.id)
  const hover = useEvents((s) => s.hover)
  const open = useEvents((s) => s.open)
  return (
    <li>
      <button
        type="button"
        onClick={() => open(e.id)}
        onPointerEnter={() => hover(e.id)}
        onPointerLeave={() => hover(null)}
        className={cn(
          '-mx-1.5 flex w-[calc(100%+0.75rem)] items-center gap-2.5 rounded-sm px-1.5 py-[3px] text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
          lit && 'bg-accent/50',
        )}
      >
        <span className="grid w-5 shrink-0 place-items-center">
          <SpotMark spot={spotOf(e)} />
        </span>
        <span className="min-w-0 leading-snug underline decoration-foreground/25 decoration-dotted underline-offset-[3px]">
          {e.name}
        </span>
        {children && (
          <>
            <Leader />
            <span className="figures shrink-0 whitespace-nowrap text-muted-foreground">
              {children}
            </span>
          </>
        )}
      </button>
    </li>
  )
}

const Leader = () => (
  <span
    className="mx-0.5 min-w-4 flex-1 self-center border-b border-dotted border-foreground/30"
    aria-hidden
  />
)

/** The most events a war lists outright; past it, the lesser ones are folded away. */
const COURSE = 8

function EventPanel({ event: e, events }: { event: EventEntry; events: Events }) {
  const year = useExplorer((s) => s.year)
  const backToList = useEvents((s) => s.backToList)
  const close = useEvents((s) => s.close)
  const { what, name, place } = whatWhere(e)
  const parts = events.parts(e.id)
  const leading = parts.length > COURSE ? parts.filter((p) => p.prominence <= 2) : parts
  const parents = e.partOf.flatMap((id) => events.get(id) ?? [])
  const before = events.before(e)
  const after = events.following(e)
  const notes = [e.note, e.where?.note, ...e.parties.map((p) => p.note)].filter(Boolean)
  return (
    <Card data-over-map className="pointer-events-auto min-h-0 w-full py-0">
      <ScrollArea>
        <div className="flex flex-col gap-4 py-(--card-spacing)">
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={backToList}
              className="mx-3 flex items-center gap-1 self-start text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <ChevronLeft className="size-3.5" />
              All events of {formatYear(year)}
            </button>
            <Header
              title={e.name}
              standing={
                <>
                  {what} {name && <PlaceName name={name} place={place} year={year} />}
                  {name ? ' · ' : '· '}
                  <Certainty level={e.confidence} />
                  {e.where?.confidence === 'uncertain' && ', its place in doubt'}
                </>
              }
              onClose={close}
            />
          </div>
          <CardContent className="space-y-4 text-sm">
            <div className="space-y-1.5">
              <p className="figures text-pretty">
                {whenFull(e)}
                {e.romanCalendar && (
                  <span className="text-muted-foreground">
                    , by the Roman calendar of the time
                  </span>
                )}
              </p>
              <p className="text-pretty">{e.summary}</p>
            </div>
            {sides(e).map((s) => (
              <Section key={s.title} title={s.title}>
                <ul>
                  {s.who.map((w) => (
                    <PersonRow key={w.name} who={w} year={year} />
                  ))}
                </ul>
              </Section>
            ))}
            {leading.length > 0 && (
              <Section
                title={e.kind === 'war' ? 'Course of the war' : 'What it was made of'}
              >
                <ByYear events={leading} />
              </Section>
            )}
            {leading.length < parts.length && (
              <Fold name="event-parts" title={`All its events · ${parts.length}`}>
                <ByYear events={parts} />
              </Fold>
            )}
            {parents.length + before.length + after.length > 0 && (
              <Section title="Before and after">
                <EventList events={parents} year={year} says={() => 'part of'} />
                <EventList events={before} year={year} says={() => 'before'} />
                <EventList events={after} year={year} says={() => 'after'} />
              </Section>
            )}
            {notes.length > 0 && (
              <Fold name="event-note" title="How we know">
                <div className="space-y-2 text-pretty text-foreground/80">
                  {notes.map((n) => (
                    <p key={n}>{n}</p>
                  ))}
                </div>
              </Fold>
            )}
            <Fold name="event-sources" title={`Sources · ${e.sources.length}`}>
              <Passages event={e} />
            </Fold>
          </CardContent>
        </div>
      </ScrollArea>
    </Card>
  )
}

/** Where it was, opening the place if the map has it that year. */
function PlaceName(props: { name: string; place?: string; year: number }) {
  const map = useExplorer((s) => s.map)
  const goToPlace = useExplorer((s) => s.goToPlace)
  const { name, place, year } = props
  if (!place || !map?.shows({ kind: 'place', id: place }, year)) return name
  return (
    <button
      type="button"
      onClick={() => goToPlace(place, year)}
      className="cursor-pointer italic underline decoration-rule underline-offset-2 transition-colors hover:text-foreground hover:decoration-current"
    >
      {name}
    </button>
  )
}

/** Someone who took part, with the state they acted for; or a state, for itself. */
function PersonRow({ who, year }: { who: Participant; year: number }) {
  const alone = who.polity?.name === who.name
  return (
    <li className="flex items-baseline gap-2.5 py-[3px] leading-snug">
      <span>
        {alone ? (
          <PolityName polity={who.polity!} year={year} />
        ) : who.id ? (
          <PersonLink id={who.id} uncertain={who.uncertain}>
            {who.name}
          </PersonLink>
        ) : (
          who.name
        )}
        {who.uncertain && !who.id && <span className="text-muted-foreground">?</span>}
      </span>
      {who.polity && !alone && (
        <span className="ml-auto shrink-0 text-muted-foreground">
          <PolityName polity={who.polity} year={year} />
        </span>
      )}
    </li>
  )
}

/** A state, opening on the map if it held ground that year. */
function PolityName(props: { polity: { id: string; name: string }; year: number }) {
  const map = useExplorer((s) => s.map)
  const goToPolity = useExplorer((s) => s.goToPolity)
  const { polity, year } = props
  if (!map?.shows({ kind: 'polity', id: polity.id }, year)) return polity.name
  return (
    <button type="button" onClick={() => goToPolity(polity.id, year)} className={LINK}>
      {polity.name}
    </button>
  )
}

/** A war's events under the years they began in. */
function ByYear({ events }: { events: EventEntry[] }) {
  const years = [...new Set(events.map((e) => e.from.year))]
  return years.map((y) => (
    <div key={y} className="mt-2 first:mt-0">
      <h4 className="font-heading text-xs font-semibold tracking-[0.1em] text-primary">
        {formatYear(y)}
      </h4>
      <EventList
        events={events.filter((e) => e.from.year === y)}
        year={y}
        // The years head the list; a day nobody knows is said on the event's own panel.
        says={(e) => (whenIn(e, y) === 'no day known' ? '' : whenIn(e, y))}
      />
    </div>
  ))
}

/** Each passage with its words, and what of the event it was read for. */
function Passages({ event }: { event: EventEntry }) {
  return (
    <ol className="space-y-2.5 text-xs">
      {event.sources.map((s, i) => (
        <li key={i} className="space-y-0.5 leading-snug text-pretty">
          <p className="pl-3 -indent-3">
            <Cite s={s} />
          </p>
          {s.quote && <p className="pl-3 text-foreground/90">“{s.quote}”</p>}
          {s.backs.length > 0 && <p className="pl-3 text-muted-foreground">{backing(s)}</p>}
        </li>
      ))}
    </ol>
  )
}

/**
 * The events that began and ended a claim on the ground inspected, with what came just
 * before them and who held the ground on the other side of the change. Nothing where
 * none is recorded.
 */
export function HowItMoved({ claim, year }: { claim: ClaimRecord; year: number }) {
  const events = useEvents((s) => s.events)
  const moved = events?.moved(claim)
  if (!events || !moved) return null
  return (
    <>
      {moved.startedBy.length > 0 && (
        <Section title="How it began">
          <Turn events={events} by={moved.startedBy} year={year} />
          <Neighbour claim={claim} side="before" />
        </Section>
      )}
      {moved.endedBy.length > 0 && (
        <Section title="How it ended">
          <Turn events={events} by={moved.endedBy} year={year} />
          <Neighbour claim={claim} side="after" />
        </Section>
      )}
    </>
  )
}

function Turn(props: { events: Events; by: EventEntry[]; year: number }) {
  const open = useEvents((s) => s.open)
  return props.by.map((e) => {
    const before = props.events.before(e)
    return (
      <div
        key={e.id}
        className={cn(
          '-mx-1.5 rounded-sm px-1.5 py-[3px]',
          covers(e, props.year) && 'bg-accent/40',
        )}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => open(e.id)}
            className={cn(LINK, 'leading-snug')}
          >
            {e.name}
          </button>
          <Leader />
          <span className="figures shrink-0 text-muted-foreground">
            {formatYear(e.from.year)}
          </span>
        </div>
        {before.length > 0 && (
          <p className="text-xs text-muted-foreground">
            after the{' '}
            {before.map((b, i) => (
              <span key={b.id}>
                {i > 0 && ' and the '}
                <button type="button" onClick={() => open(b.id)} className={LINK}>
                  {b.name}
                </button>
              </span>
            ))}
          </p>
        )}
      </div>
    )
  })
}

/** Who held the ground before a claim, or after it: `Before it, the kingdom of Numidia`. */
function Neighbour({ claim, side }: { claim: ClaimRecord; side: 'before' | 'after' }) {
  const map = useExplorer((s) => s.map)
  const goToPolity = useExplorer((s) => s.goToPolity)
  const year = side === 'before' ? claim.from.year - 1 : claim.to.year + 1
  const held = map?.politics.hitAt(claim.atom, year)
  const polity = held?.claim && held.polity
  if (!polity || polity.id === claim.polity) return null
  const kind = polity.kind.replace(/-/g, ' ')
  return (
    <p className="mt-0.5 text-xs text-pretty text-muted-foreground">
      {side === 'before' ? 'Before it' : 'After it'}, the {kind}
      {kind === 'people' ? ' ' : ' of '}
      <button type="button" onClick={() => goToPolity(polity.id, year)} className={LINK}>
        {polity.name}
      </button>
    </p>
  )
}
