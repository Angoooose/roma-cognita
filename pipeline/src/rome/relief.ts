/**
 * The city's ground worked by hand, as Roman builders worked it (DESIGN.md §7.7, "The
 * ground between the buildings"): earth banks no steeper than earth lies, streets cut
 * level across the slope they climb, and retaining walls run whole round a site's cut
 * sides. Every function works on heights over a grid of cells, in metres, and changes
 * nothing a caller holds still.
 */

export type Pt = [number, number]

/** A grid of cells: its north-west corner, a cell's side, metres, and its size in cells. */
export interface Cells {
  x0: number
  y1: number
  texel: number
  width: number
  height: number
}

/** How the ground at a cell may be moved (`slide`). */
export const HOLD = {
  /** As earth is. */
  free: 0,
  /** Held at its height, and earth is banked up against it or cut back from it. */
  soil: 1,
  /** Held at its height under a building, whose own walls meet lower ground: earth is only cut back from it. */
  built: 2,
}

/**
 * How steep a bank of earth lies, rise over run, before the map draws its heights out:
 * about 27°, 37° as drawn. Steeper, the terrain's cells show as teeth along its foot.
 */
export const TALUS = 0.5

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Whether the segments `a`–`b` and `c`–`d` cross. */
function cross(a: Pt, b: Pt, c: Pt, d: Pt) {
  const side = (p: Pt, q: Pt, r: Pt) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
  return side(a, b, c) > 0 !== side(a, b, d) > 0 && side(c, d, a) > 0 !== side(c, d, b) > 0
}

/** The cells within `box` (x0, y0, x1, y1), first and last column and row. */
function span(g: Cells, [x0, y0, x1, y1]: number[]) {
  return [
    Math.max(0, Math.floor((x0 - g.x0) / g.texel)),
    Math.min(g.width - 1, Math.floor((x1 - g.x0) / g.texel)),
    Math.max(0, Math.floor((g.y1 - y1) / g.texel)),
    Math.min(g.height - 1, Math.floor((g.y1 - y0) / g.texel)),
  ]
}

const middle = (g: Cells, c: number, r: number): Pt => [
  g.x0 + (c + 0.5) * g.texel,
  g.y1 - (r + 0.5) * g.texel,
]

/**
 * Lets the ground within `box` slide until no slope is steeper than `TALUS`: from the
 * higher cell to the lower where both are earth, and cut back or banked up where one is
 * held (`HOLD`). It does not slide through a retaining wall (`walls`).
 */
export function slide(
  ground: Float32Array,
  g: Cells,
  hold: Uint8Array,
  walls: Pt[][],
  box: number[],
  rounds = 400,
) {
  const [c0, c1, r0, r1] = span(g, box)
  const steps = [
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
  ]
  // The pairs of neighbours a wall stands between.
  const walled = new Set<number>()
  for (const w of walls)
    for (let i = 0; i + 1 < w.length; i++) {
      const [a, b] = [w[i], w[i + 1]]
      const [p0, p1, q0, q1] = span(g, [
        Math.min(a[0], b[0]) - 2 * g.texel,
        Math.min(a[1], b[1]) - 2 * g.texel,
        Math.max(a[0], b[0]) + 2 * g.texel,
        Math.max(a[1], b[1]) + 2 * g.texel,
      ])
      for (let r = q0; r <= q1; r++)
        for (let c = p0; c <= p1; c++)
          for (const [s, [dc, dr]] of steps.entries())
            if (cross(middle(g, c, r), middle(g, c + dc, r + dr), a, b))
              walled.add((r * g.width + c) * 4 + s)
    }
  for (let n = 0; n < rounds; n++) {
    let moved = 0
    for (const [s, [dc, dr, far]] of steps.entries()) {
      const most = TALUS * g.texel * far
      for (
        let r = Math.max(r0, -dr);
        r <= Math.min(r1, g.height - 1 - Math.max(0, dr));
        r++
      )
        for (let c = c0; c <= Math.min(c1, g.width - 1 - dc); c++) {
          const i = r * g.width + c
          const j = i + dr * g.width + dc
          const d = ground[i] - ground[j]
          const over = Math.abs(d) - most
          if (over < 0.01 || (hold[i] && hold[j]) || walled.has(i * 4 + s)) continue
          const [hi, lo] = d > 0 ? [i, j] : [j, i]
          if (hold[lo]) ground[hi] -= over
          else if (hold[hi] === HOLD.soil) ground[lo] += over
          else if (hold[hi] === HOLD.built) continue
          else {
            ground[hi] -= over / 2
            ground[lo] += over / 2
          }
          moved = Math.max(moved, over)
        }
    }
    if (moved < 0.05) return n
  }
  return rounds
}

/** A street's shelf (`bench`), metres: how far it is level past its edge, how far it takes to meet the slope, and the run its rise is evened over. */
export const SHELF = { edge: 1, ease: 6, even: 12, step: 2 }

/**
 * Cuts each street level across, on a shelf in the slope: earth taken from the uphill
 * side and laid on the downhill, its rise along its length evened out. Where streets
 * meet, their shelves are averaged. Cells held still are left.
 */
export function bench(
  ground: Float32Array,
  g: Cells,
  hold: Uint8Array,
  streets: { pts: Pt[]; half: number }[],
) {
  const at = ([x, y]: Pt) => {
    const [fx, fy] = [(x - g.x0) / g.texel - 0.5, (g.y1 - y) / g.texel - 0.5]
    const i = Math.min(g.width - 2, Math.max(0, Math.floor(fx)))
    const j = Math.min(g.height - 2, Math.max(0, Math.floor(fy)))
    const [u, v, k] = [fx - i, fy - j, j * g.width + i]
    return (
      (ground[k] * (1 - u) + ground[k + 1] * u) * (1 - v) +
      (ground[k + g.width] * (1 - u) + ground[k + g.width + 1] * u) * v
    )
  }
  const sum = new Float32Array(ground.length)
  const weight = new Float32Array(ground.length)
  const most = new Float32Array(ground.length)
  for (const { pts, half } of streets) {
    const line: Pt[] = []
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]]
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / SHELF.step))
      for (let k = i ? 1 : 0; k <= n; k++)
        line.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
    }
    const raw = line.map(at)
    const w = Math.round(SHELF.even / SHELF.step)
    const even = raw.map((_, i) => {
      // As far either way, so the ends stay at the ground they meet.
      const r = Math.min(w, i, raw.length - 1 - i)
      let s = 0
      for (let k = i - r; k <= i + r; k++) s += raw[k]
      return s / (2 * r + 1)
    })
    const flat = half + SHELF.edge
    const reach = flat + SHELF.ease
    // The nearest point of this street to each cell near it.
    const near = new Map<number, [number, number]>()
    for (const [i, p] of line.entries()) {
      const [c0, c1, r0, r1] = span(g, [
        p[0] - reach,
        p[1] - reach,
        p[0] + reach,
        p[1] + reach,
      ])
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const q = middle(g, c, r)
          const d = Math.hypot(q[0] - p[0], q[1] - p[1])
          const k = r * g.width + c
          if (d < reach && d < (near.get(k)?.[0] ?? Infinity)) near.set(k, [d, even[i]])
        }
    }
    for (const [k, [d, z]] of near) {
      const t = 1 - smooth(flat, reach, d)
      sum[k] += z * t * t
      weight[k] += t * t
      most[k] = Math.max(most[k], t)
    }
  }
  for (let k = 0; k < ground.length; k++)
    if (weight[k] > 0 && !hold[k]) ground[k] += (sum[k] / weight[k] - ground[k]) * most[k]
}

/** How far apart the points along a lane are tried, metres, when its ends are trimmed. */
const TRIM_M = 2

/**
 * A lane cut back from either end to the first place `serves` it, a street it meets or a
 * house on it; nothing, where none does. A lane that ends on an empty hillside goes no
 * further than its last house.
 */
export function trim(pts: Pt[], serves: (p: Pt) => boolean): Pt[] {
  const from = (line: Pt[]): Pt[] => {
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]]
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / TRIM_M))
      for (let k = 0; k < n; k++) {
        const p: Pt = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
        if (serves(p)) return [p, ...line.slice(i + 1)]
      }
    }
    return []
  }
  return from(from(pts).reverse()).reverse()
}

/** A point of a retaining wall's line: where it stands, how high the ground behind it is over the site, and what stands there. */
export interface Held {
  at: Pt
  /** Where the ground behind it is measured. */
  back: Pt
  high: number
}

/**
 * How a retaining wall is built, metres: the least ground it is raised to hold, the least
 * its highest point must hold and its least length, or it is left as a bank; how far its
 * coping stands over the ground; and over how many points either way its top is evened.
 */
export const WALL = { least: 1.2, peak: 2.4, run: 24, over: 0.7, even: 3 }

/**
 * The retaining walls round a site, from the points along its outline in order, closed:
 * each a line unbroken round the corners, carried on past either end to where the bank
 * runs out, its top one even line over the ground it holds.
 */
export function chain(held: Held[]): [number, number, number][][] {
  const n = held.length
  const on = held.map((h) => h.high > WALL.least)
  if (!on.includes(true)) return []
  const whole = !on.includes(false)
  const start = whole ? 0 : on.findIndex((v, i) => v && !on[(i - 1 + n) % n])
  const out: [number, number, number][][] = []
  for (let k = 0; k < n; k++) {
    if (!on[(start + k) % n]) continue
    let e = k
    while (e + 1 < n && on[(start + e + 1) % n]) e++
    const run: Held[] = []
    for (let i = whole ? k : k - 1; i <= (whole ? e + 1 : e + 1); i++)
      run.push(held[(start + i + n) % n])
    k = e
    const long = run
      .slice(1)
      .reduce(
        (s, h, i) => s + Math.hypot(h.at[0] - run[i].at[0], h.at[1] - run[i].at[1]),
        0,
      )
    if (long < WALL.run || Math.max(...run.map((h) => h.high)) < WALL.peak) continue
    // One point alone far over those beside it stands before a building's own foundations.
    const need = run.map(
      (h, i) =>
        Math.min(
          Math.max(0, h.high),
          Math.max(run[i - 1]?.high ?? 0, run[i + 1]?.high ?? 0) + 1,
        ) + WALL.over,
    )
    // The highest near each point, then the mean of those: never under what it holds.
    const over = (v: number[], i: number) =>
      v.slice(Math.max(0, i - WALL.even), i + WALL.even + 1)
    const most = need.map((_, i) => Math.max(...over(need, i)))
    const top = need.map((v, i) => {
      if (!whole && (i === 0 || i === need.length - 1)) return v
      const near = over(most, i)
      return near.reduce((s, x) => s + x, 0) / near.length
    })
    out.push(run.map((h, i) => [h.at[0], h.at[1], top[i]]))
  }
  return out
}
