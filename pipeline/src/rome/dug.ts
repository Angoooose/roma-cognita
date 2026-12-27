/**
 * Ground that changes inside the map's years: a basin dug, a valley filled. ground.png is
 * the ground of every other year, and everything of the model is placed on it. A change is
 * a patch of new heights laid over it for its own years (engine rome/dug.ts), so it can
 * only go where nothing placed on the old ground still stands: what stands beside it
 * keeps its own level and the walk round it.
 */
import type { Pt } from './crag.ts'

/** A patch of the ground's grid as it is from the first of `years` to the last. */
export interface GroundChange {
  id: string
  years: [number, number]
  /** Its north-west texel on the plate's grid, and its texels. */
  col: number
  row: number
  width: number
  height: number
  /** Heights over the sea, centimetres, row by row from the north; 0 where it is as it was. */
  cm: number[]
}

/**
 * A basin (designs.ts `basin`), its water at `level`. Its floor runs on under its wall as
 * far as the terrain's cells may carry the ground's slope back in, and the slope comes up
 * under its quay; past the quay the ground eases to what it was.
 */
export interface Basin {
  /** The floor under the water, and the quay over it, metres. */
  depth: number
  quay: number
  /** How wide the quay is round it. */
  walk: number
  /**
   * The slope of its banks, metres up a metre along: past the quay they climb, or fall, at
   * this until they meet the ground as it was. Without it the ground eases back over `EASE_M`.
   */
  bank?: number
}
/** The most its banks may spread, metres. */
const BANK_M = 60

/** The ground `out` metres outside a basin's wall, where it `was`; undefined where it is as it was. */
export function basinBank(
  { quay, walk, bank }: Basin,
  level: number,
  out: number,
  was: number,
) {
  const foot = level + quay - CLEAR_M
  if (out <= walk) return foot
  const [d, over] = [out - walk, was - foot]
  if (bank === undefined) {
    if (d > EASE_M) return undefined
    const t = d / EASE_M
    return foot + over * t * t * (3 - 2 * t)
  }
  // At one slope, rounded off where it meets the old ground at its brow.
  const run = (Math.abs(over) / bank) * 1.35
  if (d >= Math.min(run, BANK_M)) return undefined
  const t = d / Math.min(run, BANK_M)
  return foot + over * (1 - (1 - t) ** 1.7)
}
/** How far past the wall its floor runs, and how far the ground takes to ease back, metres. */
const UNDER_M = 6.5
const EASE_M = 20
/** How far under the quay's paving the ground lies, or it would come through. */
const CLEAR_M = 0.25

/**
 * Ground raised round a building with a curved back (designs.ts `fill`), from the year
 * `from`, to `level`, metres over the sea: out to `reach` past it, easing over `ease` to
 * what it was. The curve is a half-round of radius `r` behind the line `v` along its site.
 */
export interface Fill {
  from: number
  level: number
  r: number
  v: number
  reach: number
  ease: number
}

interface Grid {
  x0: number
  y1: number
  width: number
  height: number
  texel: number
}

export function digBasin(
  g: Grid,
  ground: ArrayLike<number>,
  site: {
    id: string
    years: [number, number]
    centre: Pt
    size: Pt
    axis: Pt
    level: number
    basin: Basin
  },
  /** Whether the ground at a point is another building's, or its walk. */
  kept: (p: Pt) => boolean,
): GroundChange {
  const { centre, size, axis, level, basin } = site
  const reach =
    Math.hypot(size[0], size[1]) / 2 + basin.walk + (basin.bank ? BANK_M : EASE_M) + g.texel
  const col = Math.max(0, Math.floor((centre[0] - reach - g.x0) / g.texel))
  const row = Math.max(0, Math.floor((g.y1 - centre[1] - reach) / g.texel))
  const width = Math.min(g.width - col, Math.ceil((2 * reach) / g.texel) + 1)
  const height = Math.min(g.height - row, Math.ceil((2 * reach) / g.texel) + 1)
  const cm = new Array<number>(width * height).fill(0)
  for (let r = 0; r < height; r++)
    for (let c = 0; c < width; c++) {
      const p: Pt = [g.x0 + (col + c + 0.5) * g.texel, g.y1 - (row + r + 0.5) * g.texel]
      const out = outside(p, centre, size, axis)
      const was = ground[(row + r) * g.width + col + c]
      const z = out <= UNDER_M ? level - basin.depth : basinBank(basin, level, out, was)
      if (z === undefined || kept(p)) continue
      cm[r * width + c] = Math.round(z * 100)
    }
  return { id: site.id, years: site.years, col, row, width, height, cm }
}

export function raiseGround(
  g: Grid,
  ground: ArrayLike<number>,
  site: { id: string; until: number; centre: Pt; size: Pt; axis: Pt; fill: Fill },
  /** Whether the ground at a point is another building's, or its walk. */
  kept: (p: Pt) => boolean,
): GroundChange {
  const { centre, size, axis, fill } = site
  const far = fill.r + size[1] / 2 + fill.reach + fill.ease + g.texel
  const col = Math.max(0, Math.floor((centre[0] - far - g.x0) / g.texel))
  const row = Math.max(0, Math.floor((g.y1 - centre[1] - far) / g.texel))
  const width = Math.min(g.width - col, Math.ceil((2 * far) / g.texel) + 1)
  const height = Math.min(g.height - row, Math.ceil((2 * far) / g.texel) + 1)
  const cm = new Array<number>(width * height).fill(0)
  for (let r = 0; r < height; r++)
    for (let c = 0; c < width; c++) {
      const p: Pt = [g.x0 + (col + c + 0.5) * g.texel, g.y1 - (row + r + 0.5) * g.texel]
      const [dx, dy] = [p[0] - centre[0], p[1] - centre[1]]
      const u = dx * axis[1] - dy * axis[0]
      const v = dx * axis[0] + dy * axis[1]
      const round = v < fill.v ? Math.hypot(u, v - fill.v) : Math.abs(u)
      const out = Math.max(round - fill.r, v - size[1] / 2)
      if (out > fill.reach + fill.ease || kept(p)) continue
      const was = ground[(row + r) * g.width + col + c]
      const t = Math.max(0, (out - fill.reach) / fill.ease)
      const z = fill.level + (was - fill.level) * t * t * (3 - 2 * t)
      // Raised only: what stood higher beyond it was not taken down.
      if (z > was + 0.005 || out <= 0) cm[r * width + c] = Math.round(z * 100)
    }
  return { id: site.id, years: [fill.from, site.until], col, row, width, height, cm }
}

/** How far a point is outside a rectangle on `axis`, metres; negative within it. */
export function outside(p: Pt, centre: Pt, size: Pt, axis: Pt) {
  const [dx, dy] = [p[0] - centre[0], p[1] - centre[1]]
  const u = Math.abs(dx * axis[1] - dy * axis[0]) - size[0] / 2
  const v = Math.abs(dx * axis[0] + dy * axis[1]) - size[1] / 2
  return u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v)
}

/**
 * A line of points in runs, those `within` some ground gone from the year `from`; each run
 * begins on the last one's end, so that before then they are one line.
 */
export function endedAt<P, R extends { pts: P[]; years: [number, number] }>(
  r: R,
  within: (p: P) => boolean,
  from: number,
): R[] {
  const runs: R[] = []
  let start = 0
  for (let i = 1; i <= r.pts.length; i++) {
    if (i < r.pts.length && within(r.pts[i]) === within(r.pts[start])) continue
    const years: [number, number] = within(r.pts[start])
      ? [r.years[0], Math.min(r.years[1], from - 1)]
      : r.years
    runs.push({ ...r, pts: r.pts.slice(Math.max(0, start - 1), i), years })
    start = i
  }
  return runs
}

/** The ground in the texels of `cells` as `height` has it of each and its value there, for `years`. */
export function patchGround(
  g: Grid,
  id: string,
  years: [number, number],
  cells: Map<number, number>,
  height: (k: number, value: number) => number,
): GroundChange {
  const cols = [...cells.keys()].map((k) => k % g.width)
  const rows = [...cells.keys()].map((k) => Math.floor(k / g.width))
  const [col, row] = [cols, rows].map((v) => v.reduce((a, b) => Math.min(a, b), Infinity))
  const [right, foot] = [cols, rows].map((v) => v.reduce((a, b) => Math.max(a, b), 0))
  const [width, tall] = [right - col + 1, foot - row + 1]
  const cm = new Array<number>(width * tall).fill(0)
  for (const [k, value] of cells)
    cm[(Math.floor(k / g.width) - row) * width + (k % g.width) - col] = Math.round(
      height(k, value) * 100,
    )
  return { id, years, col, row, width, height: tall, cm }
}
