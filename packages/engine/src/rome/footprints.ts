/**
 * The ground each known building of the model stands on, year by year, as it is drawn:
 * a surveyed outline is often of one part of it, or of a later form, and a click on the
 * rest must find the building too (RomeMap `pick`).
 */
export interface Footprints {
  ids: string[]
  /** For each square of ground a building covers for a while: the square, and whose it is. */
  cells: Float64Array
  whose: Uint16Array
  /** The first and last year it covers it, two for each. */
  years: Int32Array
  /** The level each building is raised from, metres; NaN for one whose heights are the ground's. */
  bases: Float64Array
}

/** A square's side, metres. */
const CELL_M = 2
const cellOf = (x: number, y: number) =>
  Math.floor(x / CELL_M) * 2 ** 24 + Math.floor(y / CELL_M)

/** The middle of the square a number is in, across or along. */
const middleOf = (v: number) => (Math.floor(v / CELL_M) + 0.5) * CELL_M

/** The footprints of several parts of the city as one, a part's buildings after another's. */
export function joinedFootprints(parts: Footprints[]): Footprints {
  const all: Footprints = {
    ids: parts.flatMap((p) => p.ids),
    cells: new Float64Array(parts.reduce((n, p) => n + p.cells.length, 0)),
    whose: new Uint16Array(parts.reduce((n, p) => n + p.whose.length, 0)),
    years: new Int32Array(parts.reduce((n, p) => n + p.years.length, 0)),
    bases: new Float64Array(parts.reduce((n, p) => n + p.ids.length, 0)),
  }
  let [at, before] = [0, 0]
  for (const p of parts) {
    all.cells.set(p.cells, at)
    all.years.set(p.years, at * 2)
    for (let i = 0; i < p.whose.length; i++) all.whose[at + i] = p.whose[i] + before
    all.bases.set(p.bases, before)
    at += p.cells.length
    before += p.ids.length
  }
  return all
}

/** Takes the footprints of buildings, one after another, each a run of `tops` (Builder `tops`), start to end. */
export function footprinter() {
  const cells: number[] = []
  const whose: number[] = []
  const years: number[] = []
  const buildings: { id: string; base?: number }[] = []
  const add = (
    building: { id: string; start: number; end: number; base?: number },
    tops: ArrayLike<number>,
  ) => {
    const { start, end } = building
    const k = buildings.push(building) - 1
    // The squares taken already, by the years they are taken for.
    const taken = new Map<number, Map<number, Set<number>>>()
    let mine = new Set<number>()
    let from = NaN
    let to = NaN
    const take = (x: number, y: number) => {
      const cell = cellOf(x, y)
      if (mine.has(cell)) return
      mine.add(cell)
      cells.push(cell)
      whose.push(k)
      years.push(from, to)
    }
    // Run for every triangle of the known city: it makes no arrays.
    for (let i = start; i < end; i += 11) {
      const ax = tops[i]
      const ay = tops[i + 1]
      const bx = tops[i + 3]
      const by = tops[i + 4]
      const cx = tops[i + 6]
      const cy = tops[i + 7]
      if (tops[i + 9] !== from || tops[i + 10] !== to) {
        from = tops[i + 9]
        to = tops[i + 10]
        if (!taken.has(from)) taken.set(from, new Map())
        const since = taken.get(from)!
        if (!since.has(to)) since.set(to, new Set())
        mine = since.get(to)!
      }
      take((ax + bx + cx) / 3, (ay + by + cy) / 3)
      const D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
      if (Math.abs(D) < 1e-6) continue
      const x0 = middleOf(Math.min(ax, bx, cx))
      const y0 = middleOf(Math.min(ay, by, cy))
      const x1 = Math.max(ax, bx, cx)
      const y1 = Math.max(ay, by, cy)
      for (let x = x0; x <= x1; x += CELL_M)
        for (let y = y0; y <= y1; y += CELL_M) {
          const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / D
          const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / D
          if (u >= 0 && v >= 0 && u + v <= 1) take(x, y)
        }
    }
  }
  const done = (): Footprints => ({
    ids: buildings.map((b) => b.id),
    cells: Float64Array.from(cells),
    whose: Uint16Array.from(whose),
    years: Int32Array.from(years),
    bases: Float64Array.from(buildings, (b) => b.base ?? NaN),
  })
  return { add, done }
}

/** The footprints of buildings, each a run of the same `tops`. */
export function footprints(
  buildings: { id: string; start: number; end: number; base?: number }[],
  tops: ArrayLike<number>,
): Footprints {
  const all = footprinter()
  for (const b of buildings) all.add(b, tops)
  return all.done()
}

/** Finds the buildings by where they stand. */
export function finder({ ids, cells, whose, years, bases }: Footprints) {
  const squares = new Map<number, number[]>()
  // footprints emits a contiguous run per building. Keep its bounds for
  // placing a name on a roof without searching the rest of the city.
  const start = new Uint32Array(ids.length).fill(cells.length)
  const size = new Uint32Array(ids.length)
  const byId = new Map<string, number>()
  ids.forEach((id, i) => {
    if (!byId.has(id)) byId.set(id, i)
  })
  cells.forEach((cell, i) => {
    if (!squares.has(cell)) squares.set(cell, [])
    squares.get(cell)!.push(i)
    const k = whose[i]
    if (!size[k]) start[k] = i
    size[k]++
  })
  const standing = (i: number, year: number) =>
    years[i * 2] <= year && year <= years[i * 2 + 1]
  const smallest = (cell: number, year: number, best = -1) => {
    const entries = squares.get(cell)
    if (entries)
      for (const i of entries) {
        const k = whose[i]
        if ((best < 0 || size[k] < size[best]) && standing(i, year)) best = k
      }
    return best
  }
  /**
   * The building standing at a plane point in a year, the smallest where several do; at
   * the very edge of one, where its square may not be taken, in the squares beside.
   */
  const at = (x: number, y: number, year: number): string | null => {
    const cell = cellOf(x, y)
    let found = smallest(cell, year)
    if (found < 0) {
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          if (i || j) found = smallest(cell + i * 2 ** 24 + j, year, found)
    }
    return found < 0 ? null : ids[found]
  }
  return {
    at,
    /**
     * The level what stands at a point is raised from, metres, the highest where several
     * do; null where it is the ground's own.
     */
    baseAt: (x: number, y: number, year: number): number | null => {
      let base: number | null = null
      for (const i of squares.get(cellOf(x, y)) ?? []) {
        if (years[i * 2] > year || year > years[i * 2 + 1]) continue
        const b = bases[whose[i]]
        if (!Number.isNaN(b) && (base === null || b > base)) base = b
      }
      return base
    },
    /** Every square a building covers in some year, by its middle, and the level it is raised from. */
    eachBase: (visit: (x: number, y: number, base: number) => void) =>
      cells.forEach((cell, i) => {
        const base = bases[whose[i]]
        if (Number.isNaN(base)) return
        const cx = Math.round(cell / 2 ** 24)
        visit((cx + 0.5) * CELL_M, (cell - cx * 2 ** 24 + 0.5) * CELL_M, base)
      }),
    /** The middles of the squares a building covers in a year, but for those a smaller one has. */
    squaresOf: (id: string, year: number) => {
      const k = byId.get(id)
      const out: [number, number][] = []
      if (k === undefined) return out
      for (let i = start[k]; i < start[k] + size[k]; i++) {
        const cell = cells[i]
        if (!standing(i, year) || ids[smallest(cell, year)] !== id) continue
        const cx = Math.round(cell / 2 ** 24)
        out.push([(cx + 0.5) * CELL_M, (cell - cx * 2 ** 24 + 0.5) * CELL_M])
      }
      return out
    },
    /** Whether a building stands at a point, whatever else does; undefined for one not drawn. */
    covers: (id: string, x: number, y: number, year: number) => {
      const k = byId.get(id)
      if (k === undefined || !size[k]) return undefined
      const entries = squares.get(cellOf(x, y))
      if (entries)
        for (const i of entries) if (whose[i] === k && standing(i, year)) return true
      return false
    },
  }
}
