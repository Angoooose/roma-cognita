import type { RomeMap } from '@roma-cognita/engine'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { Popover as PopoverPrimitive } from 'radix-ui'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { AboutPlate } from '@/components/About.tsx'
import { Compass } from '@/components/Compass.tsx'
import { EventsColumn } from '@/components/EventsColumn.tsx'
import { AboutIcon, LegendIcon, SearchIcon, SourcesIcon } from '@/components/icons/menu.tsx'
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
 * The interface on a phone (DESIGN.md §8.3): the full layout's panels, set for a hand. A
 * bar along the top names the map and opens the index, the events and the rest; the
 * years run along the foot, under the thumb; and whatever is opened shares one sheet that
 * rises between them. On its side, the sheet is a column at the right, and the bar and
 * the years keep to the map's side of it.
 */
export function PhoneShell({ form }: { form: NonNullable<Phone> }) {
  const map = useExplorer((s) => s.map)
  return (
    <>
      <Search
        head={(years, onSearch) => <TopBar form={form} years={years} onSearch={onSearch} />}
      />
      {map && <TurnedCompass map={map} />}
      <PhoneSheet key={form} form={form} />
      <Dock form={form} />
    </>
  )
}

const BAR_BUTTON =
  'grid h-11 min-w-11 place-items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset active:text-primary'

function TopBar(props: { form: NonNullable<Phone>; years: string; onSearch: () => void }) {
  const { form, years, onSearch } = props
  return (
    <header
      data-over-map
      className={cn(
        'fixed z-10 flex touch-manipulation items-center border-rule bg-background text-foreground select-none',
        form === 'tall'
          ? 'inset-x-0 top-0 border-b pt-[env(safe-area-inset-top)] pr-1 pl-4'
          : 'top-2 left-[max(8px,env(safe-area-inset-left))] rounded-lg border pl-4 shadow-plate',
      )}
    >
      <h1 className="mr-auto truncate pr-2 font-heading text-[0.95rem] leading-none font-semibold tracking-[0.1em]">
        Roma Cognita
      </h1>
      <EventsButton />
      <button type="button" aria-label="Search" onClick={onSearch} className={BAR_BUTTON}>
        <SearchIcon className="size-5" />
      </button>
      <MainMenu years={years} />
    </header>
  )
}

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
      className={cn(BAR_BUTTON, 'flex items-center gap-1.5 px-2', shown && 'text-primary')}
    >
      <span className="text-base">Events</span>
      <span className="figures min-w-[2ch] text-left text-muted-foreground">{n}</span>
    </button>
  )
}

const MENU_ROW =
  'flex h-12 w-full items-center gap-3 rounded-sm px-4 text-left text-base outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset active:text-primary [&>svg:first-child]:size-5 [&>svg]:text-muted-foreground'

function MainMenu({ years }: { years: string }) {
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
        <PopoverPrimitive.Trigger aria-label="Menu" className={BAR_BUTTON}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </PopoverPrimitive.Trigger>
        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content
            align="end"
            sideOffset={6}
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
    <div className="fixed top-[calc(env(safe-area-inset-top)+56px)] left-[max(8px,env(safe-area-inset-left))] z-10">
      <Compass map={map} />
    </div>
  )
}

function Dock({ form }: { form: NonNullable<Phone> }) {
  const map = useExplorer((s) => s.map)
  const year = useExplorer((s) => s.year)
  const goToYear = useExplorer((s) => s.goToYear)
  const events = useEvents((s) => s.events)
  const counts = useMemo(() => events?.counts(), [events])
  const reading = useEvents((s) => s.listOpen || s.event !== null)
  const span = map?.politics.window
  useYearKeys()
  if (!span) return null
  return (
    <div
      data-over-map
      // Over the sheet, which rises from behind it. A hair short of opaque: Chromium leaves
      // undrawn what an opaque strip hides of the canvas, but takes it from the wrong end,
      // and the map would lose as much along its top.
      className={cn(
        'fixed z-30 touch-manipulation border-rule bg-background/[0.996] text-foreground',
        form === 'tall'
          ? 'inset-x-0 bottom-0 h-(--dock) border-t pb-[env(safe-area-inset-bottom)]'
          : 'right-[calc(var(--column)+max(8px,env(safe-area-inset-right))+8px)] bottom-[max(8px,env(safe-area-inset-bottom))] left-[max(8px,env(safe-area-inset-left))] h-16 overflow-hidden rounded-lg border shadow-plate',
      )}
    >
      <YearDial
        year={year}
        span={span}
        onYear={goToYear}
        counts={counts}
        showCounts={reading}
      />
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
