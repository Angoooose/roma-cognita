import type { ClaimRecord } from '@roma-cognita/engine'
import type { EventEntry } from '@roma-cognita/schema'
import type { ReactNode } from 'react'
import { OPENS, ROW, Under } from '@/components/EventRow.tsx'
import { Section } from '@/components/Marks.tsx'
import { useEvents } from '@/eventsStore.ts'
import { cap, whenIn } from '@/lib/events.ts'
import { cn } from '@/lib/utils'
import { formatSpan, formatYear } from '@/lib/year.ts'
import { useExplorer } from '@/store.ts'

interface Stop {
  key: string
  /** A state that held the ground, by the colour the map gives it; else an event. */
  fill?: string
  name: string
  under?: string
  when: string
  /** The holding inspected. */
  here?: boolean
  onOpen?: () => void
}

/**
 * How the ground inspected changed hands: who held it, the events that moved it with what
 * came just before them, and who held it next, down one line. Nothing where no event is
 * recorded.
 */
export function HowItMoved({ claim }: { claim: ClaimRecord }) {
  const events = useEvents((s) => s.events)
  const open = useEvents((s) => s.open)
  const map = useExplorer((s) => s.map)
  const goToPolity = useExplorer((s) => s.goToPolity)
  const moved = events?.moved(claim)
  if (!map || !events || !moved) return null
  const { startedBy, endedBy } = moved
  if (!startedBy.length && !endedBy.length) return null

  const holder = (year: number, when: string, here = false): Stop[] => {
    const hit = map.politics.hitAt(claim.atom, year)
    if (!hit?.claim || !hit.polity) return []
    const { id, name, kind } = hit.polity
    if (!here && id === claim.polity) return []
    return [
      {
        key: `${id}-${year}`,
        fill: `#${map.politics.colourOf(id, year).getHexString()}`,
        name,
        under: cap(kind.replace(/-/g, ' ')),
        when,
        here,
        onOpen: here ? undefined : () => goToPolity(id, year),
      },
    ]
  }
  const event = (e: EventEntry, under?: string): Stop => ({
    key: e.id,
    name: e.name,
    under,
    when: dated(e),
    onOpen: () => open(e.id),
  })
  /** The events of one change, each after what led to it. */
  const turn = (by: EventEntry[]) => [
    ...new Map(
      by
        .flatMap((e) => [...events.before(e).map((b) => event(b)), event(e, e.summary)])
        .map((s) => [s.key, s]),
    ).values(),
  ]

  const { from, to } = claim
  const stops = [
    ...(startedBy.length
      ? [...holder(from.year - 1, `to ${formatYear(from.year - 1)}`), ...turn(startedBy)]
      : []),
    ...holder(from.year, years(claim), true),
    ...(endedBy.length
      ? [...turn(endedBy), ...holder(to.year + 1, `from ${formatYear(to.year + 1)}`)]
      : []),
  ]
  return (
    <Section title="How it changed hands">
      <ol>
        {stops.map((s, i) => (
          <StopRow key={s.key} stop={s} first={i === 0} last={i === stops.length - 1} />
        ))}
      </ol>
    </Section>
  )
}

/** `6 Apr 46 BCE`, `46 BCE`, `49–45 BCE`. */
function dated(e: EventEntry) {
  const { year } = e.from
  if (year !== e.to.year) return formatSpan([year, e.to.year])
  return `${whenIn(e, year, true)} ${formatYear(year)}`.trim()
}

/** The holding's years, open at an end the sources leave open. */
function years({ from, to }: ClaimRecord) {
  const [since, until] = [from.text.startsWith('before'), to.text.startsWith('after')]
  if (since && until) return ''
  if (since) return `to ${formatYear(to.year)}`
  return until ? `from ${formatYear(from.year)}` : formatSpan([from.year, to.year])
}

function StopRow({ stop: s, first, last }: { stop: Stop; first: boolean; last: boolean }) {
  const body: ReactNode = (
    <>
      <span className="min-w-0 flex-1 py-1.5">
        <span
          className={cn(
            'block text-balance',
            s.here ? 'font-semibold' : 'font-medium',
            s.onOpen && OPENS,
          )}
        >
          {s.name}
        </span>
        {s.under && <Under>{s.under}</Under>}
      </span>
      <span className="figures shrink-0 py-1.5 text-xs leading-5 whitespace-nowrap text-muted-foreground">
        {s.when}
      </span>
    </>
  )
  return (
    <li className="flex gap-2.5 leading-5">
      <span className="relative w-5 shrink-0" aria-hidden>
        <span
          className={cn(
            'absolute left-1/2 w-px -translate-x-1/2 bg-rule',
            first ? 'top-4' : 'top-0',
            last ? 'h-4' : 'bottom-0',
          )}
        />
        <span className="absolute inset-x-0 top-1.5 grid h-5 place-items-center">
          {s.fill ? (
            <span
              className="size-3.5 rounded-[1px] ring-1 ring-foreground/25"
              style={{ background: s.fill }}
            />
          ) : (
            <span className="size-1.5 rounded-full bg-foreground ring-3 ring-card" />
          )}
        </span>
      </span>
      {s.onOpen ? (
        <button
          type="button"
          onClick={s.onOpen}
          className={cn(ROW, 'flex min-w-0 gap-2.5')}
        >
          {body}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 gap-2.5">{body}</div>
      )}
    </li>
  )
}
