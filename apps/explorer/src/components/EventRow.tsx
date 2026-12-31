import type { EventEntry } from '@roma-cognita/schema'
import type { ReactNode } from 'react'
import { SpotMark } from '@/components/EventPoint.tsx'
import { useEvents } from '@/eventsStore.ts'
import { spotOf, whenIn, whenWhere } from '@/lib/events.ts'
import { cn } from '@/lib/utils'

/** A name that opens something, in a row of its own: marked as a link when pointed at. */
export const OPENS =
  'decoration-dotted underline-offset-[3px] transition-colors group-hover:text-primary group-hover:underline'

/** What every row of the panels is, as a button: the ring stands clear of the words. */
export const ROW =
  'group w-full rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-card'

/**
 * An event in a list: its mark on the map, its name, and under it the day and place where
 * they are known. `compact` sets it on one line, for a long list: the day at the right and
 * the larger events in bold. Pointing at it lights its mark on the map, and the other way
 * round.
 */
export function EventRow(props: { event: EventEntry; year: number; compact?: boolean }) {
  const { event: e, year, compact } = props
  const lit = useEvents((s) => s.hovered === e.id)
  const hover = useEvents((s) => s.hover)
  const open = useEvents((s) => s.open)
  const under = compact ? '' : whenWhere(e, year)
  const day = compact ? whenIn(e, year, true) : ''
  const name = cn(OPENS, 'text-balance', lit && 'text-primary underline')
  return (
    <li>
      <button
        type="button"
        onClick={() => open(e.id)}
        onPointerEnter={(p) => p.pointerType === 'mouse' && hover(e.id)}
        onPointerLeave={() => hover(null)}
        className={cn(
          ROW,
          'flex items-start leading-5',
          compact ? 'gap-2 py-0.5 phone:py-2.5' : 'gap-2.5 py-1.5 phone:py-2.5',
        )}
      >
        <span className="grid h-5 w-5 shrink-0 place-items-center">
          <SpotMark spot={spotOf(e)} />
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'block',
              name,
              !compact ? 'font-medium' : e.prominence <= 2 && 'font-semibold',
            )}
          >
            {e.name}
          </span>
          {under && <Under>{under}</Under>}
        </span>
        {day && (
          <span className="figures shrink-0 text-xs leading-5 whitespace-nowrap text-muted-foreground">
            {day}
          </span>
        )}
      </button>
    </li>
  )
}

/** The small line under a name. */
export function Under({ children }: { children: ReactNode }) {
  return (
    <span className="figures block text-xs leading-snug text-muted-foreground">
      {children}
    </span>
  )
}
