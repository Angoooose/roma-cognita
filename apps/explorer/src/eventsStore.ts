import { create } from 'zustand'
import { covers, Events } from '@/lib/events.ts'
import { readParams, writeParams } from '@/lib/params.ts'
import { useExplorer } from '@/store.ts'

/**
 * The events' state, beside the map's (store.ts): the data once loaded, and what of it
 * is open in the right-hand column. The map carries no event until a reader opens the
 * list or an event, and none once they close it. The column holds one thing at a time:
 * opening an event or the list closes the inspector, and inspecting the map folds them.
 */
interface EventsState {
  events: Events | null
  /** The year's list, unfolded from its bar. */
  listOpen: boolean
  /** The event open in its panel, by id. */
  event: string | null
  /** The event under the pointer, in the list or on the map, by id: each lights the other. */
  hovered: string | null

  load(): Promise<void>
  toggleList(): void
  /** Opens an event, in a year it ran through if the year shown is not one. */
  open(id: string): void
  /** From an event back to the list of its year. */
  backToList(): void
  /** Folds everything away, and clears the map. */
  close(): void
  hover(id: string | null): void
}

let loading: Promise<void> | null = null

export const useEvents = create<EventsState>()((set, get) => ({
  events: null,
  listOpen: false,
  event: null,
  hovered: null,

  load() {
    // An address may open the list or an event; the data has to be here first.
    loading ??= Events.load().then(
      (events) => {
        set({ events })
        const { event, eventList } = readParams()
        if (event && events.get(event)) get().open(event)
        else if (eventList) get().toggleList()
      },
      // Without its file the map is whole but for its events, and offers none.
      (err: Error) => console.warn(err.message),
    )
    return loading
  },

  toggleList() {
    const listOpen = !get().listOpen
    if (listOpen) useExplorer.getState().closeInspector()
    set({ listOpen, event: null, hovered: null })
  },

  open(id) {
    const e = get().events?.get(id)
    if (!e) return
    useExplorer.getState().closeInspector()
    set({ event: id, listOpen: false, hovered: null })
    const { year, goToYear } = useExplorer.getState()
    if (!covers(e, year)) goToYear(e.from.year)
  },

  backToList() {
    set({ event: null, listOpen: true, hovered: null })
  },

  close() {
    set({ event: null, listOpen: false, hovered: null })
  },

  hover(hovered) {
    set({ hovered })
  },
}))

useExplorer.subscribe((s, prev) => {
  const { events, event, listOpen, close, backToList } = useEvents.getState()
  // Something on the map was opened: it takes the column.
  if (s.inspected && s.inspected !== prev.inspected && (event || listOpen)) close()
  // Stepping out of an event's years leaves it for the list of the year stepped to.
  else if (s.year !== prev.year && event && !covers(events!.get(event)!, s.year))
    backToList()
})

// Mirrored to the address in the inspector's place, since one column holds them both.
useEvents.subscribe((s, prev) => {
  if (s.event === prev.event && s.listOpen === prev.listOpen) return
  if (s.event) writeParams({ show: { kind: 'event', id: s.event } })
  else if (s.listOpen) writeParams({ show: 'events' })
  else if (!useExplorer.getState().inspected) writeParams({ show: null })
})
