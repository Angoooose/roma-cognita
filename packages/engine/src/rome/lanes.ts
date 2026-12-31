/**
 * The lanes of the generated city (pipeline city.ts), as a field of how far a point of
 * the ground lies from the middle of the nearest: the trodden earth between the houses
 * is worn along them (shading.ts). The paved streets are the plate's.
 */
import { FIRST, LAST } from './tiles.ts'

export interface LaneField {
  /**
   * Four bytes a texel; rows run north. Metres to the middle of the nearest lane worn in
   * every year of the map, and of the nearest worn in some of them, each 0–255 over
   * 0–`LANE_CLAMP_M`; and that second one's first and last years, from `FIRST`. So the
   * field is made once, and the shader picks the lanes of the year shown.
   */
  data: Uint8Array
  /** Its south-west corner, plane metres, and its size in texels. */
  x0: number
  y0: number
  nx: number
  ny: number
}

/** A texel's side, metres: the narrowest lane is 3 m wide. */
export const LANE_TEXEL_M = 2
export const LANE_CLAMP_M = 12
/** How alike two pieces' distances are, of 255 over the clamp, to be one lane's: a metre. */
const SAME_LANE = Math.round(255 / LANE_CLAMP_M)

/** How near its middle a lane's houses stand, about, metres: the side of the squares they are counted in. */
const BESIDE_M = 4
/** The longest gap between the houses along a lane it is still worn across, metres. */
const GAP_M = 24
/** The shortest stretch of a lane worn on its own, metres: less leads from nowhere to nowhere. */
const SHORTEST_M = 24
/** How far apart it is looked for whether a lane has houses, metres. */
const STEP_M = 3

type Years = readonly [from: number, to: number]

/** A stretch of a lane, and the first and last of the map's years it is worn in. */
export interface LanePiece {
  pts: number[][]
  years: Years
  /** How much broader than most it is trodden, metres a side: narrower, if less than none. */
  wide?: number
}

const ALWAYS: Years = [FIRST, LAST]
const inYears = (year: number, spans: readonly Years[]) =>
  spans.some(([from, to]) => from <= year && year <= to)

/**
 * The stretches of the lanes with houses beside them, in the years those houses stand:
 * none are worn across a market or another open ground, where the city's plan has lanes
 * but nothing is built on them, nor over the ground of a known building while it stands.
 * `houses` are their walls, each side from one corner to the next, plane metres, and
 * their years, all of the map's where none are given; `grounds` the known buildings'.
 */
export function builtLanes(
  lanes: number[][][],
  houses: Iterable<[a: number[], b: number[], years?: Years]>,
  grounds: { ring: number[][]; years: Years }[] = [],
): LanePiece[] {
  const cell = (v: number) => Math.floor(v / BESIDE_M)
  const key = (x: number, y: number) => x * 2 ** 24 + y
  /** Only the map's years, so what stands in all of them is one span, `ALWAYS`. */
  const onMap = ([from, to]: Years): Years =>
    from <= FIRST && to >= LAST ? ALWAYS : [Math.max(FIRST, from), Math.min(LAST, to)]
  const built = new Map<number, Years[]>()
  const everyYear = [ALWAYS]
  for (const [a, b, dates = ALWAYS] of houses) {
    const years = onMap(dates)
    if (years[0] > years[1]) continue
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / BESIDE_M))
    for (let s = 0; s <= n; s++) {
      const [x, y] = [0, 1].map((c) => cell(a[c] + ((b[c] - a[c]) * s) / n))
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const k = key(x + i, y + j)
          const had = built.get(k)
          if (had === everyYear) continue
          if (years === ALWAYS) built.set(k, everyYear)
          else if (!had) built.set(k, [years])
          else if (!had.some(([from, to]) => from <= years[0] && years[1] <= to))
            had.push(years)
        }
    }
  }
  const sites = grounds.map(({ ring, years }) => {
    const [xs, ys] = [0, 1].map((c) => ring.map((p) => p[c]))
    return {
      ring,
      years: onMap(years),
      box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    }
  })
  const out: LanePiece[] = []
  for (const l of lanes) {
    // Points along it, how far along each is, and the years houses stand by it and
    // known buildings on it.
    const pts: number[][] = []
    const along: number[] = []
    for (let k = 0; k + 1 < l.length; k++) {
      const [a, b] = [l[k], l[k + 1]]
      const L = Math.hypot(b[0] - a[0], b[1] - a[1])
      const n = Math.max(1, Math.ceil(L / STEP_M))
      for (let s = k ? 1 : 0; s <= n; s++) {
        pts.push([a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n])
        along.push(along.length ? along[along.length - 1] + L / n : 0)
      }
    }
    const beside = pts.map(([x, y]) => built.get(key(cell(x), cell(y))) ?? [])
    const under = pts.map(([x, y]) =>
      sites
        .filter(
          ({ ring, box }) =>
            x >= box[0] && y >= box[1] && x <= box[2] && y <= box[3] && inRing(x, y, ring),
        )
        .map((site) => site.years),
    )
    // The years between two of these changes are all alike, so one of each will do.
    const starts = [
      ...new Set([...beside, ...under].flat().flatMap(([from, to]) => [from, to + 1])),
    ].filter((year) => year > FIRST && year <= LAST)
    starts.push(FIRST)
    starts.sort((a, b) => a - b)
    /** The years each step, from the point before to this, is worn in. */
    const worn: [number, number][][] = pts.map(() => [])
    starts.forEach((from, i) => {
      const to = (starts[i + 1] ?? LAST + 1) - 1
      // The last point with a house by it that the lane can be carried on from.
      let last = -1
      // The stretch being worn, from its first point to its last.
      let run: [number, number] | null = null
      const lay = () => {
        if (run && along[run[1]] - along[run[0]] >= SHORTEST_M)
          for (let s = run[0] + 1; s <= run[1]; s++) {
            const before = worn[s][worn[s].length - 1]
            if (before?.[1] === from - 1) before[1] = to
            else worn[s].push([from, to])
          }
        run = null
      }
      for (let k = 0; k < pts.length; k++) {
        if (inYears(from, under[k])) {
          lay()
          last = -1
        } else if (inYears(from, beside[k])) {
          if (last >= 0 && along[k] - along[last] <= GAP_M) {
            if (run) run[1] = k
            else run = [last, k]
          } else lay()
          last = k
        }
      }
      lay()
    })
    // Steps on end worn in the same years are one piece.
    let going: LanePiece[] = []
    for (let k = 1; k < pts.length; k++) {
      going = worn[k].map((years) => {
        const on = going.find((p) => p.years[0] === years[0] && p.years[1] === years[1])
        if (on) {
          on.pts.push(pts[k])
          return on
        }
        const piece = { pts: [pts[k - 1], pts[k]], years }
        out.push(piece)
        return piece
      })
    }
  }
  return out
}

export function inRing(x: number, y: number, ring: number[][]) {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [ring[i], ring[j]]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

/** Lanes whose years are settled already (pipeline network.ts), in the map's own years. */
export const wornLanes = (lanes: LanePiece[]): LanePiece[] =>
  lanes.flatMap(({ pts, years: [from, to], wide }) => {
    const years: Years = [Math.max(FIRST, from), Math.min(LAST, to)]
    return years[0] <= years[1] ? [{ pts, years, wide }] : []
  })

export function laneField(lanes: LanePiece[]): LaneField {
  const [T, R] = [LANE_TEXEL_M, LANE_CLAMP_M]
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const { pts } of lanes)
    for (const [x, y] of pts) {
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    }
  if (x0 > x1) return { data: new Uint8Array([255, 255, 0, 0]), x0: 0, y0: 0, nx: 1, ny: 1 }
  // Its edge is out of every lane's reach, so it can be held on past it.
  x0 -= R + T
  y0 -= R + T
  const nx = Math.ceil((x1 + R + T - x0) / T)
  const ny = Math.ceil((y1 + R + T - y0) / T)
  const data = new Uint8Array(nx * ny * 4)
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = 255
  for (const { pts: l, years, wide = 0 } of lanes) {
    const passes = years[0] > FIRST || years[1] < LAST
    for (let k = 0; k + 1 < l.length; k++) {
      const [[ax, ay], [bx, by]] = [l[k], l[k + 1]]
      const [dx, dy] = [bx - ax, by - ay]
      const L2 = dx * dx + dy * dy || 1
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - x0) / T))
      const i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + R - x0) / T))
      const j0 = Math.max(0, Math.floor((Math.min(ay, by) - R - y0) / T))
      const j1 = Math.min(ny - 1, Math.ceil((Math.max(ay, by) + R - y0) / T))
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const [px, py] = [x0 + (i + 0.5) * T - ax, y0 + (j + 0.5) * T - ay]
          const t = Math.max(0, Math.min(1, (px * dx + py * dy) / L2))
          const d = Math.hypot(px - dx * t, py - dy * t)
          const v = Math.round((Math.min(R, Math.max(0, d - wide)) / R) * 255)
          const at = (j * nx + i) * 4
          if (!passes) data[at] = Math.min(data[at], v)
          else {
            const [from, to] = [years[0] - FIRST, years[1] - FIRST]
            const [had, first, last] = data.subarray(at + 1, at + 4)
            // One lane is several pieces where its years change along it. Where they run
            // on from each other, the ground by both is worn in the years of either.
            const joins =
              Math.abs(v - had) <= SAME_LANE && from <= last + 1 && first <= to + 1
            if (joins) {
              data[at + 1] = Math.min(had, v)
              data[at + 2] = Math.min(first, from)
              data[at + 3] = Math.max(last, to)
            } else if (v < had) {
              data[at + 1] = v
              data[at + 2] = from
              data[at + 3] = to
            }
          }
        }
    }
  }
  return { data, x0, y0, nx, ny }
}
