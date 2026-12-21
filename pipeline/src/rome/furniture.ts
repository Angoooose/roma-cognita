/**
 * What stands in the generated streets of the model of Rome (DESIGN.md §7.7): the
 * raised walks along the main streets, and the basins of running water at their
 * corners. The streets inside the walls were paved from 174 BCE (Livy 41.27);
 * raised walks and corner basins are Pompeii's (Mau 1902), whose paving was down
 * before 44 BCE. Basins stood in Rome's streets by 184 BCE, when the censors had
 * them paved in stone (Livy 39.44), and Agrippa added 700 in 33 BCE (Pliny, Natural
 * History 36.121): so a few stand throughout and the rest from that year. Where each
 * stands is generated.
 */
type Pt = [number, number]

/** A walk's width, and how long each piece of it is, so that it follows the ground, metres. */
const WALK_M = 1.1
const PIECE_M = 5
/** How near the middle of a crossing street a walk stops, metres. */
const CROSSING_M = 2.6
/** The shortest run of walk laid, in pieces: less is a stub between two crossings. */
const RUN_PIECES = 3
/** How far behind a walk the building it runs before may stand, metres. */
const FRONT_M = 2.5
/** The closest two basins stand, metres. */
const BASIN_APART_M = 70
/** The share of basins older than Agrippa's: the texts give no number. */
const OLD_BASINS = 0.25
/** 33 BCE, Agrippa's aedileship, astronomical. */
const AGRIPPA = -32

export interface StreetFurniture {
  /** Each piece of walk: its two ends on its middle line, x and y, and its width, flat. */
  walks: number[]
  /** Each basin: x, y, the angle of its long side, and its first year or null for throughout. */
  basins: [number, number, number, number | null][]
}

/**
 * Lays both along `mains`, each a line and its half-width. `crossing` are the lines a
 * walk breaks for; `clear` says whether a point is open street, `built` whether it is in
 * a building. A walk was its frontagers' to lay (Mau 1902), so there is one only
 * before a building.
 */
export function layFurniture(
  mains: { pts: Pt[]; half: number }[],
  crossing: Pt[][],
  clear: (p: Pt) => boolean,
  built: (p: Pt) => boolean,
  rand: () => number,
): StreetFurniture {
  const cell = 20
  const grid = new Map<string, [Pt, Pt, number][]>()
  const lines = [...mains.map((m) => m.pts), ...crossing]
  lines.forEach((l, n) => {
    for (let i = 0; i + 1 < l.length; i++) {
      const [a, b] = [l[i], l[i + 1]]
      for (
        let x = Math.floor((Math.min(a[0], b[0]) - 5) / cell);
        x <= Math.floor((Math.max(a[0], b[0]) + 5) / cell);
        x++
      )
        for (
          let y = Math.floor((Math.min(a[1], b[1]) - 5) / cell);
          y <= Math.floor((Math.max(a[1], b[1]) + 5) / cell);
          y++
        ) {
          const k = `${x},${y}`
          if (!grid.has(k)) grid.set(k, [])
          grid.get(k)!.push([a, b, n])
        }
    }
  })
  /** Whether a point is clear of every street but its own. */
  const offOthers = (p: Pt, own: number) => {
    for (const [a, b, n] of grid.get(
      `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)}`,
    ) ?? [])
      if (n !== own && toSegment(p, a, b) < (mains[n]?.half ?? CROSSING_M)) return false
    return true
  }

  const walks: number[] = []
  let run: number[] = []
  const endRun = () => {
    if (run.length >= RUN_PIECES * 5) walks.push(...run)
    run = []
  }
  const round = (v: number) => Math.round(v * 100) / 100
  mains.forEach(({ pts, half }, n) => {
    for (const side of [-1, 1]) {
      for (let i = 0; i + 1 < pts.length; i++) {
        const [a, b] = [pts[i], pts[i + 1]]
        const L = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (L < 1) continue
        const u: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
        const off = side * (half - WALK_M / 2)
        const count = Math.ceil(L / PIECE_M)
        const at = (t: number): Pt => [
          a[0] + u[0] * t - u[1] * off,
          a[1] + u[1] * t + u[0] * off,
        ]
        for (let k = 0; k < count; k++) {
          const [p, q] = [at((k * L) / count), at(((k + 1) * L) / count)]
          const mid = at(((k + 0.5) * L) / count)
          const out = (Math.sign(off) * WALK_M) / 2 + Math.sign(off) * FRONT_M
          const behind: Pt = [mid[0] - u[1] * out, mid[1] + u[0] * out]
          if ([p, mid, q].every((c) => clear(c) && offOthers(c, n)) && built(behind))
            run.push(round(p[0]), round(p[1]), round(q[0]), round(q[1]), WALK_M)
          else endRun()
        }
      }
      endRun()
    }
  })

  // A basin where a lane comes into a main street, by the walk, a few metres past the corner.
  const basins: StreetFurniture['basins'] = []
  for (const lane of crossing)
    for (const end of [lane[0], lane[lane.length - 1]])
      for (const { pts, half } of mains) {
        const i = pts.findIndex(
          (a, k) => k + 1 < pts.length && toSegment(end, a, pts[k + 1]) < half + 2,
        )
        if (i < 0) continue
        const [a, b] = [pts[i], pts[i + 1]]
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        const u: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
        const t = (end[0] - a[0]) * u[0] + (end[1] - a[1]) * u[1] + (rand() < 0.5 ? -5 : 5)
        const off = (rand() < 0.5 ? -1 : 1) * (half - WALK_M - 0.7)
        const p: Pt = [a[0] + u[0] * t - u[1] * off, a[1] + u[1] * t + u[0] * off]
        if (!clear(p) || t < 0 || t > L) continue
        if (basins.some((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) < BASIN_APART_M))
          continue
        const angle = Math.atan2(u[1], u[0]) + (off < 0 ? Math.PI : 0)
        basins.push([
          round(p[0]),
          round(p[1]),
          Math.round(angle * 1000) / 1000,
          rand() < OLD_BASINS ? null : AGRIPPA,
        ])
        break
      }
  return { walks, basins }
}

function toSegment(p: Pt, a: Pt, b: Pt) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
  )
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1])
}
