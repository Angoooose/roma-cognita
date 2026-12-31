import { create } from 'zustand'
import { useEvents } from '@/eventsStore.ts'
import type { Snap } from '@/lib/sheet.ts'
import { usePeople } from '@/peopleStore.ts'
import { type Selection, useExplorer } from '@/store.ts'

/**
 * What the phone's one sheet shows. The full layout sets a person beside a place or an
 * event; a phone has room for one of them, so the sheet shows the last opened and keeps
 * the way back to the other. What each is open on stays in its own store: this follows
 * them, and holds only their order and how high the sheet stands.
 */
export type SheetKind = 'inspector' | 'events' | 'person' | 'legend'

interface SheetState {
  /** What is open, the one shown last. */
  stack: SheetKind[]
  snap: Snap
  setSnap(snap: Snap): void
  /** Puts away what is shown, for what is under it. */
  back(): void
  closeAll(): void
  openLegend(): void
}

/**
 * How high the sheet stands for what is newly opened. A `tap` on the map asks about the
 * ground there: the heading answers, and the map stays in view to be tapped again. What
 * the map flies to is shown `beside` it. Anything else is to be `read`.
 */
type Opening = 'tap' | 'beside' | 'read'

function heightFor(opening: Opening, { stack, snap }: SheetState): Snap {
  if (opening === 'beside') return 'half'
  if (!stack.length) return opening === 'tap' ? 'peek' : 'half'
  return opening === 'read' && snap === 'peek' ? 'half' : snap
}

const CLOSE: Record<SheetKind, () => void> = {
  inspector: () => useExplorer.getState().closeInspector(),
  events: () => useEvents.getState().close(),
  person: () => usePeople.getState().close(),
  legend: () => drop('legend'),
}

export const useSheet = create<SheetState>()((set, get) => ({
  // An address may have opened someone already; what else it opens comes once it has loaded.
  stack: usePeople.getState().person ? ['person'] : [],
  snap: 'half',

  setSnap: (snap) => set({ snap }),
  back() {
    const top = get().stack.at(-1)
    if (top) CLOSE[top]()
  },
  closeAll() {
    for (const kind of get().stack) CLOSE[kind]()
  },
  openLegend: () => raise('legend', 'beside'),
}))

/**
 * Someone the address opened, until the place or event it also names has loaded: that goes
 * under them, as a person is read on the way from a place.
 */
let linked = usePeople.getState().person !== null

function raise(kind: SheetKind, opening: Opening) {
  const under = linked && kind !== 'person' && kind !== 'legend'
  linked = false
  if (under) {
    useSheet.setState({ stack: [kind, 'person'] })
    return
  }
  useSheet.setState((s) => ({
    // The legend is only ever on top: it keys the map, and is no step on the way to anything.
    stack: [...s.stack.filter((k) => k !== kind && k !== 'legend'), kind],
    snap: heightFor(opening, s),
  }))
}

function drop(kind: SheetKind) {
  const { stack } = useSheet.getState()
  if (stack.includes(kind)) useSheet.setState({ stack: stack.filter((k) => k !== kind) })
}

/** Whether the inspector was only read again, for another year, and not opened afresh. */
function reread(a: Selection | null, b: Selection | null) {
  if (a?.by === 'point' && b?.by === 'point') return a.x === b.x && a.y === b.y
  return a?.by === 'ref' && b?.by === 'ref' && a.ref === b.ref
}

useExplorer.subscribe((s, prev) => {
  if (s.inspected === prev.inspected && s.selection === prev.selection) return
  if (!s.inspected) drop('inspector')
  else if (!prev.inspected || !reread(prev.selection, s.selection))
    raise('inspector', s.selection?.by === 'point' ? 'tap' : 'beside')
})

usePeople.subscribe((s, prev) => {
  if (s.person === prev.person) return
  if (s.person) raise('person', 'read')
  else drop('person')
})

useEvents.subscribe((s, prev) => {
  if (s.event === prev.event && s.listOpen === prev.listOpen) return
  if (s.event || s.listOpen) raise('events', 'read')
  else drop('events')
})
