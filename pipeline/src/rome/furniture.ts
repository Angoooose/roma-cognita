/**
 * What stands in the generated streets of the model of Rome (DESIGN.md §7.7): basins of
 * running water at the corners of the main streets, as at Pompeii (Mau 1902). Basins
 * stood in Rome's streets by 184 BCE, when the censors had them paved in stone (Livy
 * 39.44), and Agrippa added 700 in 33 BCE (Pliny, Natural History 36.121): so a few stand
 * throughout and the rest from that year. Where each stands is generated.
 */
type Pt = [number, number]

/** How far a basin's middle stands in from the street's edge, its back against it, metres. */
const BASIN_IN_M = 0.8
/** The closest two basins stand, metres. */
const BASIN_APART_M = 70
/** The share of basins older than Agrippa's: the texts give no number. */
const OLD_BASINS = 0.25
/** 33 BCE, Agrippa's aedileship, astronomical. */
const AGRIPPA = -32

export interface StreetFurniture {
  /** Each basin: x, y, the angle of its long side, and its first year or null for throughout. */
  basins: [number, number, number, number | null][]
}

/**
 * Lays them along `mains`, each a line and its half-width, where one of `lanes` comes in, a
 * few metres past the corner; `clear` says whether a point is open street.
 */
export function layFurniture(
  mains: { pts: Pt[]; half: number }[],
  lanes: Pt[][],
  clear: (p: Pt) => boolean,
  rand: () => number,
): StreetFurniture {
  const round = (v: number) => Math.round(v * 100) / 100
  const basins: StreetFurniture['basins'] = []
  for (const lane of lanes)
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
        const off = (rand() < 0.5 ? -1 : 1) * (half - BASIN_IN_M)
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
  return { basins }
}

function toSegment(p: Pt, a: Pt, b: Pt) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
  )
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1])
}
