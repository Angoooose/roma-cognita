import type { RomeMap } from '@roma-cognita/engine'
import { ArrowUpRight, Menu } from 'lucide-react'
import { Popover as PopoverPrimitive } from 'radix-ui'
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { AboutPlate } from '@/components/About.tsx'
import { Compass } from '@/components/Compass.tsx'
import { EventsColumn } from '@/components/EventsColumn.tsx'
import {
  AboutIcon,
  EventsIcon,
  LegendIcon,
  SearchIcon,
  SourcesIcon,
} from '@/components/icons/menu.tsx'
import { Inspector } from '@/components/Inspector.tsx'
import { LegendPanel } from '@/components/Legend.tsx'
import { PersonPanel } from '@/components/PersonPanel.tsx'
import { Search } from '@/components/Search.tsx'
import { Sheet } from '@/components/Sheet.tsx'
import { useYearKeys } from '@/components/Timeline.tsx'
import { Dialog } from '@/components/ui/dialog'
import { YearDial } from '@/components/YearDial.tsx'
import { useEvents } from '@/eventsStore.ts'
import { knownName } from '@/lib/people.ts'
import type { Phone } from '@/lib/phone.ts'
import { cn } from '@/lib/utils'
import { formatYear } from '@/lib/year.ts'
import { usePeople } from '@/peopleStore.ts'
import { type SheetKind, useSheet } from '@/sheetStore.ts'
import { type Inspected, useExplorer } from '@/store.ts'

/**
 * The interface on a phone (DESIGN.md §8.3): the full layout's panels, set for a hand.
 * One plate at the foot, under the thumb, holds the years and the way to the index, the
 * events and the rest; whatever is opened shares one sheet that rises from behind it. On
 * its side, the sheet is a column at the right, and the plate keeps to the map's side.
 */
export function PhoneShell({ form }: { form: NonNullable<Phone> }) {
  const map = useExplorer((s) => s.map)
  return (
    // `--sheet`, how far the sheet has risen, is written here for all that moves with it.
    <div data-phone-shell className="contents">
      <Search
        head={(years, onSearch) => <Dock form={form} years={years} onSearch={onSearch} />}
      />
      {map && <TurnedCompass map={map} />}
      <PhoneSheet key={form} form={form} />
    </div>
  )
}

/** A button of the plate: its mark and its word, or on a phone's side the mark alone. */
const TAB =
  'flex h-full min-w-11 flex-1 items-center justify-center gap-2 rounded-sm text-base outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset active:text-primary [&_svg]:size-[1.125rem] [&_svg]:shrink-0 [&_svg]:text-muted-foreground'
const WORD = 'phone-wide:sr-only'

/** The year's events: how many, and a tap to list them and mark them on the map. */
function EventsButton() {
  const events = useEvents((s) => s.events)
  const year = useExplorer((s) => s.year)
  const shown = useSheet((s) => s.stack.at(-1) === 'events')
  const closeAll = useSheet((s) => s.closeAll)
  const toList = useEvents((s) => s.toggleList)
  const n = useMemo(() => events?.inYear(year).events.length ?? 0, [events, year])
  if (!events) return null
  const toggle = () => {
    if (shown) return closeAll()
    // Under a person it is open already: the sheet has only to come back to it.
    usePeople.getState().close()
    if (!useEvents.getState().listOpen) toList()
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={shown}
      aria-label={`Events, ${n || 'none'} in ${formatYear(year)}`}
      className={cn(TAB, shown && 'text-primary [&_svg]:text-primary')}
    >
      <EventsIcon />
      <span className={WORD}>
        Events <span className="figures text-muted-foreground">{n}</span>
      </span>
    </button>
  )
}

const MENU_ROW =
  'flex h-12 w-full items-center gap-3 rounded-sm px-4 text-left text-base outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset active:text-primary [&>svg:first-child]:size-5 [&>svg]:text-muted-foreground'

/** What is seldom wanted, in a small plate that rises over this one. */
function More({ form, years }: { form: NonNullable<Phone>; years: string }) {
  const [open, setOpen] = useState(false)
  const [about, setAbout] = useState(false)
  const openLegend = useSheet((s) => s.openLegend)
  const pick = (act: () => void) => () => {
    setOpen(false)
    act()
  }
  return (
    <>
      <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
        <PopoverPrimitive.Trigger
          className={cn(TAB, open && 'text-primary [&_svg]:text-primary')}
        >
          <Menu />
          <span className={WORD}>More</span>
        </PopoverPrimitive.Trigger>
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            side="top"
            align="end"
            // Clear of the whole plate, whose years stay in view, and in line with its edge.
            sideOffset={form === 'tall' ? 74 : 22}
            alignOffset={form === 'tall' ? -16 : -4}
            collisionPadding={8}
            // Nor back to its button: what was picked is where the reader is.
            onCloseAutoFocus={(e) => e.preventDefault()}
            className="z-40 w-56 touch-manipulation rule-double rounded-lg bg-card p-1.5 text-card-foreground outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0"
          >
            <button type="button" onClick={pick(openLegend)} className={MENU_ROW}>
              <LegendIcon />
              Legend
            </button>
            <a href="/sources" target="_blank" rel="noopener" className={MENU_ROW}>
              <SourcesIcon />
              Sources
              <ArrowUpRight className="ml-auto size-4" />
            </a>
            <button type="button" onClick={pick(() => setAbout(true))} className={MENU_ROW}>
              <AboutIcon />
              About
            </button>
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
      <Dialog open={about} onOpenChange={setAbout}>
        <AboutPlate years={years} />
      </Dialog>
    </>
  )
}

/** The compass, only while the map is turned: with north up it has nothing to say. */
function TurnedCompass({ map }: { map: RomeMap }) {
  const [turned, setTurned] = useState(false)
  useEffect(() => {
    const read = () => setTurned(Math.abs(map.view.heading) > 0.5)
    read()
    return map.watchCamera(read)
  }, [map])
  if (!turned) return null
  return (
    <div className="fixed top-[calc(env(safe-area-inset-top)+12px)] left-[max(8px,env(safe-area-inset-left))] z-10">
      <Compass map={map} />
    </div>
  )
}

/**
 * The plate at the foot. At rest it lies on the map as every plate does; under an open
 * sheet it is the sheet's own foot, one paper with it. Between the two the paper widens to
 * the edges and its frame fades, by the sheet's own `--sheet`, while what is set on it only
 * sinks a little and never changes size.
 */
function Dock(props: { form: NonNullable<Phone>; years: string; onSearch: () => void }) {
  const { form, years, onSearch } = props
  const map = useExplorer((s) => s.map)
  const year = useExplorer((s) => s.year)
  const goToYear = useExplorer((s) => s.goToYear)
  const events = useEvents((s) => s.events)
  const counts = useMemo(() => events?.counts(), [events])
  const reading = useEvents((s) => s.listOpen || s.event !== null)
  const span = map?.politics.window
  const tall = form === 'tall'
  const foot = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLDivElement>(null)
  useYearKeys()

  // The paper at rest against the whole foot, as the ratios that a transform takes.
  useLayoutEffect(() => {
    const [outer, inner] = [foot.current, paper.current]
    const shell = outer?.closest<HTMLElement>('[data-phone-shell]')
    if (!tall || !outer || !inner || !shell) return
    const measure = () => {
      shell.style.setProperty('--narrow', String(inner.offsetWidth / outer.offsetWidth))
      shell.style.setProperty('--low', String(inner.offsetHeight / outer.offsetHeight))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(outer)
    return () => watch.disconnect()
  }, [tall, !!span])

  if (!span) return null
  return (
    <div
      ref={foot}
      data-over-map={tall ? undefined : ''}
      // Over the sheet, which rises from behind it.
      className={cn(
        'fixed z-30 touch-manipulation text-card-foreground select-none',
        tall
          ? 'pointer-events-none inset-x-0 bottom-0 h-(--dock)'
          : 'right-[calc(var(--column)+max(8px,env(safe-area-inset-right))+8px)] bottom-[max(8px,env(safe-area-inset-bottom))] left-[max(8px,env(safe-area-inset-left))] flex h-[70px] rule-double rounded-lg bg-card p-1',
      )}
    >
      {tall && (
        <div
          ref={paper}
          data-over-map
          // A hair short of opaque: Chromium leaves undrawn what an opaque strip hides of the
          // canvas, but takes it from the wrong end, and the map would lose as much along its
          // top.
          className="pointer-events-auto glides absolute inset-x-3 bottom-(--dock-gap) h-[112px] origin-bottom rounded-[calc(var(--radius-lg)*(1-var(--sheet,0)))] bg-card/[0.996] will-change-transform"
          style={{
            transform:
              'translateY(calc(var(--sheet, 0) * var(--dock-gap))) scale(calc(1 + (1 / var(--narrow, 1) - 1) * var(--sheet, 0)), calc(1 + (1 / var(--low, 1) - 1) * var(--sheet, 0)))',
          }}
        >
          <div
            className="glides absolute inset-0 rule-double rounded-lg"
            style={{ opacity: 'calc(1 - var(--sheet, 0))' }}
          />
        </div>
      )}
      <div
        className={
          tall
            ? 'pointer-events-auto glides absolute inset-x-3 bottom-(--dock-gap) flex h-[112px] flex-col p-[5px]'
            : 'contents'
        }
        style={
          tall
            ? {
                transform:
                  'translateY(calc(var(--sheet, 0) * (var(--dock-gap) + 112px - var(--dock))))',
              }
            : undefined
        }
      >
        {tall && (
          // The edge of the page above, once there is one.
          <div
            className="glides absolute -inset-x-3 top-0 h-px bg-rule"
            style={{ opacity: 'var(--sheet, 0)' }}
          />
        )}
        <h1 className="sr-only">Roma Cognita</h1>
        <div className={form === 'tall' ? 'h-[60px] shrink-0' : 'min-w-0 flex-1'}>
          <YearDial
            year={year}
            span={span}
            onYear={goToYear}
            counts={counts}
            showCounts={reading}
          />
        </div>
        <div
          className={cn(
            'flex border-rule',
            form === 'tall' ? 'mx-3 min-h-0 flex-1 border-t' : 'my-2 shrink-0 border-l',
          )}
        >
          <button type="button" onClick={onSearch} className={TAB}>
            <SearchIcon />
            <span className={WORD}>Search</span>
          </button>
          <EventsButton />
          <More form={form} years={years} />
        </div>
      </div>
    </div>
  )
}

const PANEL: Record<SheetKind, { label: string; panel: ReactNode }> = {
  inspector: { label: 'What is here', panel: <Inspector /> },
  events: { label: 'Events', panel: <EventsColumn /> },
  person: { label: 'Person', panel: <PersonPanel /> },
  legend: { label: 'Legend', panel: <LegendPanel /> },
}

function PhoneSheet({ form }: { form: NonNullable<Phone> }) {
  const stack = useSheet((s) => s.stack)
  const inspected = useExplorer((s) => s.inspected)
  const year = useExplorer((s) => s.year)
  const { events, event } = useEvents()
  const { people, person, trail } = usePeople()
  const top = stack.at(-1)
  const under = stack.at(-2)

  const names: Record<SheetKind, string | undefined> = {
    inspector: inspected ? nameOf(inspected) : undefined,
    events: (event && events?.get(event)?.name) || `Events of ${formatYear(year)}`,
    person: (person && people?.person(person) && knownName(people.person(person)!)) || '',
    legend: undefined,
  }
  const keys: Record<SheetKind, string> = {
    inspector: names.inspector ?? '',
    events: event ?? 'list',
    person: person ?? '',
    legend: '',
  }
  // From person to person, the panel has its own way back; past the first, it is the sheet's.
  const back = under && !(top === 'person' && trail.length) ? names[under] : undefined

  return (
    <Sheet
      form={form}
      open={top !== undefined}
      label={top ? PANEL[top].label : ''}
      contentKey={top ? `${top}:${keys[top]}` : ''}
      back={back}
    >
      {top && PANEL[top].panel}
    </Sheet>
  )
}

function nameOf(inspected: Inspected) {
  if (inspected.kind === 'place') return inspected.hit.place.name
  if (inspected.kind === 'territory') return inspected.hit.polity?.name
  return 'Rome'
}
