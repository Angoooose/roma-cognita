/**
 * What the ground that is not built on was used for (DESIGN.md §7.7): the plots left between
 * the houses on the loosely built hills, the holdings on the east of the Caelian and in the
 * suburbs (shared out in holdings.ts), and the yards of the river port. No source says what stood open in any of them, so which use a plot
 * has is generated; the uses are ones attested for Roman towns.
 *
 * - Pompeii, the town whose open ground has been dug, gave just under a tenth of its area to
 *   gardens grown for food and about a twentieth to pleasure gardens (Jashemski's estimate, in
 *   Venner 2022), and grew vines, vegetables and fruit inside its walls.
 * - Beds laid out round paths belong to the great houses (Mau 1902), so only a plot beside one
 *   may have them.
 */
import { type Poly, squaresOf } from './holdings.ts'
import { mulberry32 } from './random.ts'

type Pt = [number, number]

/**
 * What a plot or a yard is used for, in a lot's roof column where it has no roof (engine
 * plots.ts has the same): past `ROOF`'s numbers, so that plain ones keep `ROOF.flat`.
 */
export const USE = {
  /** Beds round paths. */
  beds: 10,
  vegetables: 11,
  vines: 12,
  orchard: 13,
  /** A household's or a craftsman's yard: a shed, a woodpile, a heap. */
  work: 14,
  /** Rough grass, grazed or let go. */
  rough: 15,
  /** Sand dug for building, its spoil in heaps. */
  pit: 17,
  /** A warehouse's court, and its yards for timber, stone and jars. */
  court: 20,
  timber: 21,
  stone: 22,
  jars: 23,
} as const

/** The share of plots with each use, between houses and on the open Caelian: guesses. */
const BETWEEN_HOUSES: [number, number][] = [
  [USE.vegetables, 0.34],
  [USE.work, 0.26],
  [USE.orchard, 0.16],
  [USE.vines, 0.12],
  [USE.rough, 0.12],
]
const OPEN_HILL: [number, number][] = [
  [USE.vegetables, 0.32],
  [USE.vines, 0.26],
  [USE.rough, 0.24],
  [USE.orchard, 0.18],
]
/** On the port's plots, before their warehouses. Yards first: "inter lignarios" (Livy 35.41.10). */
const IN_PORT: [number, number][] = [
  [USE.rough, 0.3],
  [USE.work, 0.3],
  [USE.vegetables, 0.25],
  [USE.orchard, 0.15],
]
/** The use a draw from 0 to 1 gives a plot in the port that no warehouse stands on yet: a guess. */
export function portUse(draw: number) {
  let left = draw
  for (const [use, share] of IN_PORT) if ((left -= share) < 0) return use
  return USE.orchard
}

/** The use a draw from 0 to 1 gives, on the open hill or between houses. */
export function useOf(draw: number, open: boolean) {
  let left = draw
  const shares = open ? OPEN_HILL : BETWEEN_HOUSES
  for (const [use, share] of shares) if ((left -= share) < 0) return use
  return shares[shares.length - 1][0]
}

/** A plot, over its own ground: `across` by `deep` cells, row by row from its front left. */
export interface Plot {
  use: number
  years: [number, number]
  tone: number
  /** How many points to a row, and x, y and the ground's height at each. */
  across: number
  pts: number[]
}

/** A plot of the holdings that share out a suburb's ground (holdings.ts), of any shape. */
export interface Field {
  use: number
  years: [number, number]
  tone: number
  /** The way its rows run, radians. */
  angle: number
  /** Where its other points are measured from. */
  from: Pt
  /** Its outline, x and y. */
  ring: number[]
  /** Its ground, piece by piece: x, y and the height at each corner. */
  ground: number[][]
}

/** The share of a holding's plots that grow what most of it does: a guess. */
const FARM_SHARE = 0.62

/** What each plot of some holdings is used for; `pits` is the share of holdings dug for sand. */
export function usesOf(holding: number, plot: number, seed: number, pits = 0) {
  const draw = (k: number) => mulberry32(seed * 101 + holding * 7919 + k * 31)()
  if (draw(-3) < pits) return draw(plot) < 0.5 ? USE.pit : USE.rough
  return useOf(draw(plot) < FARM_SHARE ? draw(-1) : draw(1000 + plot), true)
}

/** Lays a plot of a holding over the ground `at` each point. */
export function layField(
  poly: Poly,
  whole: Pt[],
  angle: number,
  of: { use: number; years: [number, number]; tone: number },
  at: (x: number, y: number) => number,
): Field {
  const from = whole[0].map(Math.round) as Pt
  const near = (v: number, k: number) => Math.round((v - from[k]) * 10) / 10
  return {
    ...of,
    tone: Math.round(of.tone * 1000) / 1000,
    angle: Math.round(angle * 1e4) / 1e4,
    from,
    ring: poly[0].flatMap((p) => p.map(near)),
    ground: squaresOf(poly, angle, whole, FIELD_CELL_M).map((r) =>
      r.flatMap(([x, y]) => [near(x, 0), near(y, 1), Math.round(at(x, y) * 100) / 100]),
    ),
  }
}

/** The same for the larger plots of the holdings, metres. */
const FIELD_CELL_M = 6
/** How far apart a plot's points are at most, metres: the ground under it is a texel of 4 m. */
const CELL_M = 4

/** A plot on the four corners of `ring`, laid over the ground `at` each point. */
export function layPlot(
  ring: Pt[],
  use: number,
  years: [number, number],
  tone: number,
  at: (x: number, y: number) => number,
): Plot {
  const [a, b, c, d] = ring
  const long = (p: Pt, q: Pt) => Math.hypot(q[0] - p[0], q[1] - p[1])
  const n = Math.max(1, Math.ceil(Math.max(long(a, b), long(d, c)) / CELL_M))
  const m = Math.max(1, Math.ceil(Math.max(long(a, d), long(b, c)) / CELL_M))
  const pts: number[] = []
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const [s, t] = [i / n, j / m]
      const [x, y] = [0, 1].map(
        (k) => (a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t,
      )
      pts.push(...[x, y, at(x, y)].map((v) => Math.round(v * 100) / 100))
    }
  return { use, years, tone: Math.round(tone * 1000) / 1000, across: n + 1, pts }
}

/** The vines of a vineyard on `ring`, a stake to each (engine plots.ts `VINES`). */
export const vineRows = (ring: Pt[]) => orchardRows(ring, 1.7, 1.3, 2.6)

/** The trees of an orchard on `ring`: `step` metres apart in rows `apart`, `inset` from its edge. */
export function orchardRows(ring: Pt[], step = 5, inset = 2, apart = step): Pt[] {
  const [a, b, c, d] = ring
  const long = (p: Pt, q: Pt) => Math.hypot(q[0] - p[0], q[1] - p[1])
  const [w, l] = [
    Math.min(long(a, b), long(d, c)) - 2 * inset,
    Math.min(long(a, d), long(b, c)) - 2 * inset,
  ]
  if (w < 0 || l < 0) return []
  const [n, m] = [Math.floor(w / step), Math.floor(l / apart)]
  const out: Pt[] = []
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      const s = (inset + (n ? (w * i) / n : w / 2)) / (w + 2 * inset)
      const t = (inset + (m ? (l * j) / m : l / 2)) / (l + 2 * inset)
      out.push(
        [0, 1].map(
          (k) => (a[k] * (1 - s) + b[k] * s) * (1 - t) + (d[k] * (1 - s) + c[k] * s) * t,
        ) as Pt,
      )
    }
  return out
}
