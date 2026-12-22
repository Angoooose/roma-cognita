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
}

/** A square's side, metres. */
const CELL_M = 2
const cellOf = (x: number, y: number) =>
  Math.floor(x / CELL_M) * 2 ** 24 + Math.floor(y / CELL_M)

/** The footprints of buildings, each a run of `tops` (Builder `tops`), start to end. */
export function footprints(
  buildings: { id: string; start: number; end: number }[],
  tops: ArrayLike<number>,
): Footprints {
  const cells: number[] = []
  const whose: number[] = []
  const years: number[] = []
  buildings.forEach(({ start, end }, k) => {
    // The squares taken already, by the years they are taken for.
    const taken = new Map<string, Set<number>>()
    for (let i = start; i < end; i += 11) {
      const [ax, ay, bx, by, cx, cy] = [0, 1, 3, 4, 6, 7].map((n) => tops[i + n])
      const [from, to] = [tops[i + 9], tops[i + 10]]
      const span = `${from},${to}`
      if (!taken.has(span)) taken.set(span, new Set())
      const mine = taken.get(span)!
      const take = (x: number, y: number) => {
        const cell = cellOf(x, y)
        if (mine.has(cell)) return
        mine.add(cell)
        cells.push(cell)
        whose.push(k)
        years.push(from, to)
      }
      take((ax + bx + cx) / 3, (ay + by + cy) / 3)
      const D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
      if (Math.abs(D) < 1e-6) continue
      const mid = (v: number) => (Math.floor(v / CELL_M) + 0.5) * CELL_M
      for (let x = mid(Math.min(ax, bx, cx)); x <= Math.max(ax, bx, cx); x += CELL_M)
        for (let y = mid(Math.min(ay, by, cy)); y <= Math.max(ay, by, cy); y += CELL_M) {
          const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / D
          const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / D
          if (u >= 0 && v >= 0 && u + v <= 1) take(x, y)
        }
    }
  })
  return {
    ids: buildings.map((b) => b.id),
    cells: Float64Array.from(cells),
    whose: Uint16Array.from(whose),
    years: Int32Array.from(years),
  }
}

/** Finds the buildings by where they stand. */
export function finder({ ids, cells, whose, years }: Footprints) {
  const squares = new Map<number, number[]>()
  const size = ids.map(() => 0)
  cells.forEach((cell, i) => {
    if (!squares.has(cell)) squares.set(cell, [])
    squares.get(cell)!.push(i)
    size[whose[i]]++
  })
  const standing = (x: number, y: number, year: number) =>
    (squares.get(cellOf(x, y)) ?? [])
      .filter((i) => years[i * 2] <= year && year <= years[i * 2 + 1])
      .map((i) => whose[i])
  /**
   * The building standing at a plane point in a year, the smallest where several do; at
   * the very edge of one, where its square may not be taken, in the squares beside.
   */
  const at = (x: number, y: number, year: number): string | null => {
    let found = standing(x, y, year)
    if (!found.length)
      found = [-CELL_M, 0, CELL_M].flatMap((dx) =>
        [-CELL_M, 0, CELL_M].flatMap((dy) => standing(x + dx, y + dy, year)),
      )
    if (!found.length) return null
    return ids[found.reduce((a, b) => (size[b] < size[a] ? b : a))]
  }
  return {
    at,
    /** Whether a building stands at a point, whatever else does; undefined for one not drawn. */
    covers: (id: string, x: number, y: number, year: number) => {
      const k = ids.indexOf(id)
      return k < 0 || !size[k] ? undefined : standing(x, y, year).includes(k)
    },
  }
}
