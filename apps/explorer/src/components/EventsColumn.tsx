import { ChevronDown } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { EventPanel } from '@/components/EventPanel.tsx'
import { EventRow, OPENS, ROW, Under } from '@/components/EventRow.tsx'
import { Header, useInSheet } from '@/components/Panel.tsx'
import { Card } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useEvents } from '@/eventsStore.ts'
import { count, type Events, type WarGroup } from '@/lib/events.ts'
import { cn } from '@/lib/utils'
import { formatSpan, formatYear } from '@/lib/year.ts'
import { useExplorer } from '@/store.ts'

/**
 * The events, at the head of the right-hand column (DESIGN.md §8.3). At rest they are
 * one slim bar saying how many the year has, and the map shows none of them. The bar
 * unfolds into the year's list, which marks them on the map (EventMarks.tsx); a name in
 * the list or on the map opens the event in the list's place (EventPanel.tsx).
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

/** The most events a year sets out with the day and place under each; past it, a line each. */
const ROOMY = 12

function EventsBar({ events }: { events: Events }) {
  const year = useExplorer((s) => s.year)
  const open = useEvents((s) => s.listOpen)
  const toggle = useEvents((s) => s.toggleList)
  const groups = useMemo(() => events.yearByWar(year), [events, year])
  const listed = useMemo(() => events.inYear(year).events.length, [events, year])
  const inSheet = useInSheet()
  const list = (
    <div id="events-list" className="flex flex-col gap-4 px-4 pt-1.5 pb-3.5 phone:pb-6">
      {groups.map((g) => (
        <Group
          key={g.war?.id ?? 'none'}
          group={g}
          year={year}
          compact={listed > ROOMY}
          alone={groups.length === 1}
        />
      ))}
      {!groups.length && <NoneYet events={events} year={year} />}
    </div>
  )
  if (inSheet)
    return (
      <>
        <Header
          title="Events"
          standing={`${listed || 'None'} in ${formatYear(year)}`}
          onClose={toggle}
        />
        {list}
      </>
    )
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
          {listed || 'none'} in {formatYear(year)}
        </span>
        <ChevronDown
          className={cn('size-3.5 transition-transform', open && 'rotate-180')}
        />
      </button>
      {open && <ScrollArea>{list}</ScrollArea>}
    </Card>
  )
}

/** A war and what of it fell in the year, or what was part of no war. */
function Group(props: {
  group: WarGroup
  year: number
  compact: boolean
  /** The only group, which needs no heading if it is no war's. */
  alone: boolean
}) {
  const { group, year, compact, alone } = props
  const { war, events } = group
  const open = useEvents((s) => s.open)
  return (
    <section>
      {war ? (
        <button type="button" onClick={() => open(war.id)} className={ROW}>
          <span className="flex items-baseline gap-3">
            <span className={cn(OPENS, 'font-semibold text-balance text-primary')}>
              {war.name}
            </span>
            <span className="figures ml-auto shrink-0 text-xs text-muted-foreground">
              {compact && events.length
                ? count(events.length, 'event')
                : formatSpan([war.from.year, war.to.year])}
            </span>
          </span>
          <YearsOfWar from={war.from.year} to={war.to.year} year={year} />
        </button>
      ) : (
        <h3
          className={cn(
            'border-t border-rule',
            !alone && 'border-t-0 border-b pb-1.5 font-semibold text-muted-foreground',
          )}
        >
          {!alone && 'Other events'}
        </h3>
      )}
      {events.length > 0 && (
        <ol className="pt-1.5">
          {events.map((e) => (
            <EventRow key={e.id} event={e} year={year} compact={compact} />
          ))}
        </ol>
      )}
    </section>
  )
}

/** A war's years as a run of segments, the year shown filled. */
function YearsOfWar({ from, to, year }: { from: number; to: number; year: number }) {
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  return (
    <span className="mt-1.5 flex gap-[3px]" aria-hidden>
      {years.map((y) => (
        <span
          key={y}
          className={cn('h-[3px] flex-1', y === year ? 'bg-primary' : 'bg-foreground/18')}
        />
      ))}
    </span>
  )
}

/** A year with nothing recorded says where there is something: silence is not peace. */
function NoneYet({ events, year }: { events: Events; year: number }) {
  const goToYear = useExplorer((s) => s.goToYear)
  const counts = useMemo(() => events.counts(), [events])
  const years = [...counts.keys()]
  const before = Math.max(...years.filter((y) => y < year))
  const after = Math.min(...years.filter((y) => y > year))
  const nearest = [before, after].filter(Number.isFinite)
  return (
    <div className="space-y-3 border-t border-rule pt-3">
      <p className="text-pretty">
        {nearest.length > 1
          ? 'No event is recorded for this year. The nearest years with any:'
          : `Events are recorded only for ${formatSpan([Math.min(...years), Math.max(...years)])} so far.`}
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        {nearest.map((y) => (
          <button
            key={y}
            type="button"
            onClick={() => goToYear(y)}
            className={cn(
              ROW,
              'rounded-md border border-rule px-3 py-2 leading-5',
              y > year && 'text-right',
            )}
          >
            <span className={cn(OPENS, 'figures font-medium')}>{formatYear(y)}</span>
            <Under>{count(counts.get(y)!, 'event')}</Under>
          </button>
        ))}
      </div>
    </div>
  )
}
