import type {
  MapEntry,
  MapRef,
  MarksShown,
  PlaceHit,
  PoliticalHit,
  RomeMap,
} from '@roma-cognita/engine'
import { create } from 'zustand'
import { COLUMN } from '@/components/Panel.tsx'
import { writeParams } from '@/lib/params.ts'
import { phoneCovers } from '@/lib/phone.ts'

export type Inspected =
  | { kind: 'place'; hit: PlaceHit }
  | { kind: 'territory'; hit: PoliticalHit }
  /** A building of the generated city of Rome, which is on no record. */
  | { kind: 'generated' }

/**
 * What the inspector is open on: a spot clicked on the map, read afresh for each year,
 * or a thing gone to by name, which stays that thing.
 */
export type Selection = { by: 'point'; x: number; y: number } | { by: 'ref'; ref: MapRef }

interface ExplorerState {
  /** Set once the engine has loaded; null before then and after unmount. */
  map: RomeMap | null
  /** Mirrors `map.year` (astronomical, 1 BCE = 0) so components re-render on change. */
  year: number
  /** True while the model of Rome stands, zoomed right into the city. */
  modelShown: boolean
  /** Whether the zoom in on Rome is held until the city is ready (RomeMap `onHold`). */
  approaching: boolean
  /** Which marks this zoom draws, for the legend. */
  marks: MarksShown
  /** What the inspector shows, and what it was opened on. */
  inspected: Inspected | null
  selection: Selection | null

  attach(map: RomeMap | null): void
  /** Moves to a year within the data's window, cross-fading, and re-reads the inspector. */
  goToYear(year: number): void
  inspect(x: number, y: number): Promise<void>
  /** Flies to a search result, in the first year it is on the map if not this one, and inspects it. */
  goTo(entry: MapEntry): void
  /** Shows a polity as it was in a year: moves the timeline there, flies to it, and inspects it. */
  goToPolity(id: string, year: number): void
  /** Shows a settlement in a year, as `goToPolity` shows a polity. */
  goToPlace(id: string, year: number): void
  /** Opens the inspector on a thing in the year shown, flying to it if `fly`. */
  open(ref: MapRef, opts: { fly: boolean }): void
  closeInspector(): void
}

// Picks are async; only the latest one may land.
let pickSeq = 0

export const useExplorer = create<ExplorerState>()((set, get) => ({
  map: null,
  year: 0,
  modelShown: false,
  approaching: false,
  marks: { seats: false, roads: false },
  inspected: null,
  selection: null,

  attach(map) {
    set({
      map,
      year: map?.year ?? 0,
      modelShown: false,
      approaching: false,
      inspected: null,
      selection: null,
    })
    if (!map) return
    set({ marks: map.marks })
    map.onModel = (modelShown) => set({ modelShown })
    map.onHold = (approaching) => set({ approaching })
    map.onMarks = (marks) => set({ marks })
  },

  goToYear(year) {
    const { map, selection } = get()
    const span = map?.politics.window
    if (!map || !span) return
    year = Math.max(span[0], Math.min(span[1], Math.round(year)))
    if (year === map.year) return
    map.setYear(year, { animate: true })
    set({ year: map.year })
    // The panel follows the timeline: the same spot, or the same thing, read for the new year.
    if (selection?.by === 'point') get().inspect(selection.x, selection.y)
    else if (selection?.by === 'ref') inspectRef(selection.ref)
  },

  async inspect(x, y) {
    const { map } = get()
    if (!map) return
    const seq = ++pickSeq
    const hit = await map.pick(x, y)
    if (seq !== pickSeq) return
    show(hit, { by: 'point', x, y })
  },

  goTo(entry) {
    const { map } = get()
    if (!map) return
    const onMap = entry.years.some(([a, b]) => a <= map.year && map.year <= b)
    if (!onMap) {
      set({ selection: null })
      get().goToYear(entry.years[0][0])
    }
    flyAndInspect(entry.ref)
  },

  goToPolity(id, year) {
    const { map } = get()
    if (!map) return
    if (year !== map.year) {
      set({ selection: null })
      get().goToYear(year)
    }
    flyAndInspect({ kind: 'polity', id })
  },

  goToPlace(id, year) {
    const { map } = get()
    if (!map) return
    if (year !== map.year) {
      set({ selection: null })
      get().goToYear(year)
    }
    flyAndInspect({ kind: 'place', id })
  },

  open(ref, { fly }) {
    if (fly) flyAndInspect(ref)
    else inspectRef(ref)
  },

  closeInspector() {
    pickSeq++
    get().map?.setFocus(null)
    set({ inspected: null, selection: null })
  },
}))

function flyAndInspect(ref: MapRef) {
  const { map } = useExplorer.getState()
  if (!map) return
  // Beside the inspector, or over the phone's sheet.
  const inset = phoneCovers() ?? { right: COLUMN.width + COLUMN.gap }
  map.flyTo(ref, { inset })
  inspectRef(ref)
}

function inspectRef(ref: MapRef) {
  const { map } = useExplorer.getState()
  if (!map) return
  pickSeq++
  show(map.inspectRef(ref), { by: 'ref', ref })
}

function show(hit: Awaited<ReturnType<RomeMap['pick']>>, selection: Selection) {
  // The territory inspected is brought forward on the map; a settlement is not.
  const focus =
    hit && 'territory' in hit && hit.territory.claim ? hit.territory.polity?.id : undefined
  useExplorer.getState().map?.setFocus(focus ?? null)
  if (hit && 'generated' in hit) {
    useExplorer.setState({ inspected: { kind: 'generated' }, selection })
  } else if (hit && 'place' in hit) {
    useExplorer.setState({ inspected: { kind: 'place', hit: hit.place }, selection })
  } else if (hit?.territory.claim && hit.territory.polity) {
    useExplorer.setState({
      inspected: { kind: 'territory', hit: hit.territory },
      selection,
    })
  } else {
    useExplorer.setState({ inspected: null, selection: null })
  }
}

// The year and the thing inspected are mirrored to the address (lib/params.ts). A spot
// clicked on the map is written as what was found there, since its screen position
// means nothing on another screen.
useExplorer.subscribe((s, prev) => {
  if (!s.map) return
  if (s.year !== prev.year) writeParams({ year: s.year })
  if (s.inspected !== prev.inspected) {
    writeParams({ show: refOf(s.inspected) })
    s.map.select(s.inspected?.kind === 'place' ? s.inspected.hit.place.id : null)
  }
})

function refOf(inspected: Inspected | null): MapRef | null {
  if (inspected?.kind === 'place') return { kind: 'place', id: inspected.hit.place.id }
  if (inspected?.kind !== 'territory') return null
  const { polity } = inspected.hit
  return polity ? { kind: 'polity', id: polity.id } : null
}
