/**
 * The worked ground of the suburbs and of the open Caelian, shared out between the lanes
 * (DESIGN.md §7.7): all of it, edge to edge, as land by a great city would be, with no gaps
 * but the paths. A block between lanes is halved again and again, across the lane it lies
 * by or along it, into holdings and then the plots of each, so that a plot runs back from
 * its lane and shares its sides with its neighbours.
 *
 * That gardens lay here, and how fields were bounded, is recorded; no plot, size or line of
 * these is:
 *
 * - Near a city it pays to grow gardens on a large scale (Varro, _On Agriculture_ 1.16.3).
 * - Fields were bounded by a live hedge, a fence of posts and rails, a bank and ditch, usual
 *   along public roads and streams, or a wall (Varro 1.14); or by trees alone: pines,
 *   cypresses or elms (1.15). Cato has elms along the roads and the fences (6.3).
 */
import polygonClipping from 'polygon-clipping'
import { mulberry32 } from './random.ts'

export type Pt = [number, number]
/** An outline and the holes in it, none closed. */
export type Poly = Pt[][]

/** What stands on a boundary; the engine's plots.ts has the same. */
export const BOUND = { hedge: 0, bank: 1, wall: 2, fence: 3 } as const

/** Nothing but a margin of grass, or trees along it. */
const OPEN = -1

/**
 * The share of boundaries of each kind, along the lanes and between two holdings. Guesses:
 * Varro lists the kinds as choices, and has land with none of them marked by trees alone
 * (1.15), so more than half are left open.
 */
const ALONG_LANES: [number, number][] = [
  [OPEN, 0.5],
  [BOUND.hedge, 0.24],
  [BOUND.bank, 0.1],
  [BOUND.wall, 0.08],
  [BOUND.fence, 0.08],
]
const BETWEEN: [number, number][] = [
  [OPEN, 0.68],
  [BOUND.hedge, 0.17],
  [BOUND.fence, 0.08],
  [BOUND.bank, 0.04],
  [BOUND.wall, 0.03],
]

/**
 * How the ground is shared out: the size of a plot and of a holding, m²; the ground past
 * which a path divides it rather than a boundary, if it is `broad` enough, metres; how deep a plot runs back from its lane
 * at most, and how much deeper than wide, metres; the width left between two plots of a
 * holding, two holdings, and either side of a path; how far a plot begins from the middle
 * of its boundary; and the least worth working, m² and metres across. All guesses.
 */
const SHARE = {
  plot: [280, 950],
  holding: [1700, 4800],
  path: 9500,
  broad: 70,
  deep: 62,
  longer: 2.4,
  between: { plot: 0.8, holding: 1.3, path: 4.4 },
  inset: 0.65,
  least: 45,
  narrow: 3.5,
}
/** A gate, metres wide, and how far a boundary keeps from a house. */
const GATE = 3
const HOUSE_CLEAR = 1.3
/** The share of boundaries with trees along them, the `open` ones and the rest, and how far apart those are, metres. */
const TREES = { open: 0.32, share: 0.2, apart: [9, 30] }

export interface Worked {
  /** The outline of the plot. */
  poly: Poly
  /** Which holding it is part of. */
  holding: number
  /** The way its lane runs, radians. */
  angle: number
}

type Rank = 'edge' | 'path' | 'holding' | 'plot'
interface Line {
  a: Pt
  b: Pt
  rank: Rank
}

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

export function areaOf(ring: Pt[]) {
  let t = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++)
    t += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]
  return t / 2
}
export const sizeOf = (poly: Poly) =>
  poly.reduce((t, r, i) => t + (i ? -1 : 1) * Math.abs(areaOf(r)), 0)

export function inPoly(p: Pt, poly: Poly) {
  let c = false
  for (const r of poly)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [[xi, yi], [xj, yj]] = [r[i], r[j]]
      if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)
        c = !c
    }
  return c
}

export function toSegment(p: Pt, a: Pt, b: Pt) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)
  const s = Math.max(0, Math.min(1, t))
  return Math.hypot(p[0] - a[0] - dx * s, p[1] - a[1] - dy * s)
}
const toRim = (p: Pt, poly: Poly) =>
  Math.min(...poly.flatMap((r) => r.map((a, i) => toSegment(p, a, r[(i + 1) % r.length]))))

const boxOf = (pts: Pt[]) => [
  Math.min(...pts.map((p) => p[0])),
  Math.min(...pts.map((p) => p[1])),
  Math.max(...pts.map((p) => p[0])),
  Math.max(...pts.map((p) => p[1])),
]

/** The same line with fewer points, none of those left out more than `off` metres from it. */
function simpler(ring: Pt[], off: number): Pt[] {
  const thin = (l: Pt[]): Pt[] => {
    let [far, at] = [off, -1]
    for (let i = 1; i < l.length - 1; i++) {
      const d = toSegment(l[i], l[0], l[l.length - 1])
      if (d > far) [far, at] = [d, i]
    }
    if (at < 0) return [l[0], l[l.length - 1]]
    return [...thin(l.slice(0, at + 1)).slice(0, -1), ...thin(l.slice(at))]
  }
  const half = ring.reduce(
    (m, p, i) => (dist(p, ring[0]) > dist(ring[m], ring[0]) ? i : m),
    0,
  )
  return [
    ...thin(ring.slice(0, half + 1)).slice(0, -1),
    ...thin([...ring.slice(half), ring[0]]).slice(0, -1),
  ]
}

/** The ground where `clear`, how far a point is from anything in the way, is over `least`. */
export function openGround(
  clear: (p: Pt) => number,
  [x0, y0, x1, y1]: number[],
  least: number[],
  cell = 2.5,
): Poly[][] {
  const [nx, ny] = [Math.ceil((x1 - x0) / cell) + 1, Math.ceil((y1 - y0) / cell) + 1]
  const raw = new Float64Array(nx * ny)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      raw[j * nx + i] =
        i && j && i < nx - 1 && j < ny - 1 ? clear([x0 + i * cell, y0 + j * cell]) : -1
  return least.map((level) => {
    const at = (i: number, j: number) => raw[j * nx + i] - level || 1e-9
    // Each square's stretch of the line, the open ground on its left, by the side it starts on.
    const next = new Map<string, { to: string; p: Pt }>()
    const cross = (
      ai: number,
      aj: number,
      bi: number,
      bj: number,
    ): { k: string; p: Pt } => {
      const [a, b] = [at(ai, aj), at(bi, bj)]
      const t = a / (a - b)
      const k = ai + aj < bi + bj ? `${ai},${aj},${bi},${bj}` : `${bi},${bj},${ai},${aj}`
      return { k, p: [x0 + (ai + (bi - ai) * t) * cell, y0 + (aj + (bj - aj) * t) * cell] }
    }
    for (let j = 0; j + 1 < ny; j++)
      for (let i = 0; i + 1 < nx; i++) {
        const c = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ]
        const v = c.map(([a, b]) => at(a, b) > 0)
        // Round the square, where the ground closes and where it opens again.
        const [outs, ins]: { k: string; p: Pt }[][] = [[], []]
        for (let s = 0; s < 4; s++) {
          const e = (s + 1) % 4
          if (v[s] === v[e]) continue
          ;(v[s] ? outs : ins).push(cross(c[s][0], c[s][1], c[e][0], c[e][1]))
        }
        // At a saddle the two are kept apart: each corner's line turns round that corner.
        if (outs.length === 2 && v[0]) ins.reverse()
        outs.forEach((o, s) => next.set(o.k, { to: ins[s].k, p: o.p }))
      }
    const rings: Pt[][] = []
    while (next.size) {
      const ring: Pt[] = []
      let k = next.keys().next().value!
      for (let n = next.get(k); n; n = next.get(k)) {
        ring.push(n.p)
        next.delete(k)
        k = n.to
      }
      if (ring.length > 3) rings.push(simpler(ring, 0.7))
    }
    const big = rings.filter((r) => r.length > 2 && Math.abs(areaOf(r)) > 12)
    const outer = big.filter((r) => areaOf(r) > 0 && areaOf(r) > SHARE.least * 2)
    const polys: Poly[] = outer.map((r) => [r])
    for (const hole of big.filter((r) => areaOf(r) < 0)) {
      const within = polys
        .filter((q) => inPoly(hole[0], [q[0]]))
        .sort((a, b) => areaOf(a[0]) - areaOf(b[0]))[0]
      within?.push(hole)
    }
    return polys
  })
}

/** A polygon from one or more that polygon-clipping gives, its rings not closed. */
const opened = (m: ReturnType<typeof polygonClipping.union>): Poly[] =>
  m.map((poly) => poly.map((r) => r.slice(0, -1) as Pt[]))

/** What is left of a plot when houses take their ground from it. */
export function without(poly: Poly, sites: Pt[][]): Poly[] {
  if (!sites.length) return [poly]
  const [ox, oy] = poly[0][0]
  const near = (r: Pt[]) => r.map(([x, y]): Pt => [x - ox, y - oy])
  return opened(
    polygonClipping.difference(poly.map(near), ...sites.map((s): [Pt[]] => [near(s)])),
  ).map((q) => q.map((r) => r.map(([x, y]): Pt => [x + ox, y + oy])))
}

/** The stretches of the line through `o` along `u` that lie in `poly`, metres from `o`. */
function chords(poly: Poly, o: Pt, u: Pt): [number, number][] {
  const n: Pt = [-u[1], u[0]]
  const hits: number[] = []
  for (const r of poly)
    for (let i = 0; i < r.length; i++) {
      const [a, b] = [r[i], r[(i + 1) % r.length]]
      const [da, db] = [a, b].map((p) => (p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1])
      if (da > 0 === db > 0) continue
      const t = da / (da - db)
      hits.push(
        (a[0] + (b[0] - a[0]) * t - o[0]) * u[0] + (a[1] + (b[1] - a[1]) * t - o[1]) * u[1],
      )
    }
  hits.sort((a, b) => a - b)
  return Array.from({ length: hits.length >> 1 }, (_, k) => [hits[k * 2], hits[k * 2 + 1]])
}

/** How far a polygon reaches along `u` and square to it. */
export function spanOf(ring: Pt[], angle: number) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  const us = ring.map(([x, y]) => x * c + y * s)
  const vs = ring.map(([x, y]) => -x * s + y * c)
  return {
    u: [Math.min(...us), Math.max(...us)],
    v: [Math.min(...vs), Math.max(...vs)],
    from: (u: number, v: number): Pt => [u * c - v * s, u * s + v * c],
  }
}

/**
 * Shares the ground out. `lanes` are what it is reached by; `houses` are all that ever stand
 * on it, which a boundary goes round where it can; `angle` is the way it lies where no lane
 * is near.
 */
export function shareOut(
  ground: Poly[],
  lanes: Pt[][],
  houses: Pt[][],
  angle: number,
): { plots: Worked[]; lines: Line[] } {
  const segs = lanes.flatMap((l) => l.slice(1).map((b, i) => [l[i], b] as [Pt, Pt]))
  const plots: Worked[] = []
  const lines: Line[] = []
  let holdings = 0
  /** The way the lanes near `p` run, the nearest counting most. */
  const layAt = (p: Pt, was: number) => {
    let [x, y] = [0, 0]
    for (const [a, b] of segs) {
      const d = toSegment(p, a, b)
      if (d > 90) continue
      const w = dist(a, b) / (d + 6) ** 2
      const t = 2 * Math.atan2(b[1] - a[1], b[0] - a[0])
      x += w * Math.cos(t)
      y += w * Math.sin(t)
    }
    return Math.hypot(x, y) < 1e-4 ? was : Math.atan2(y, x) / 2
  }
  const halve = (poly: Poly, was: number, holding: number, own: number) => {
    const size = sizeOf(poly)
    if (size < SHARE.least) return
    const c = poly[0].reduce(
      (t, p) => [t[0] + p[0] / poly[0].length, t[1] + p[1] / poly[0].length],
      [0, 0],
    ) as Pt
    const rand = mulberry32(Math.round(c[0] * 7) * 31 + Math.round(c[1] * 7) * 17)
    const draw = ([a, b]: number[]) => a + (b - a) * rand() ** 1.4
    // A holding is worked one way all over.
    const lay = holding < 0 ? layAt(c, was) : was
    const { u, v } = spanOf(poly[0], lay)
    const [wide, deep] = [u[1] - u[0], v[1] - v[0]]
    if (
      Math.min(wide, deep) < SHARE.narrow ||
      size / Math.max(wide, deep) < SHARE.narrow * 0.7
    )
      return
    // A holding's own size is drawn as soon as a block is no longer several.
    if (holding < 0 && size < draw(SHARE.holding)) [holding, own] = [holdings++, 0]
    if (holding >= 0 && !own) own = draw(SHARE.plot)
    if (holding >= 0 && size < own * 1.45 && deep < SHARE.deep) {
      plots.push({ poly, holding, angle: lay })
      return
    }
    const across = deep > SHARE.deep || deep > wide * SHARE.longer
    const rank: Rank =
      size > SHARE.path && Math.min(wide, deep) > SHARE.broad
        ? 'path'
        : holding < 0
          ? 'holding'
          : 'plot'
    const turn = lay + (rand() - 0.5) * 0.07 + (across ? 0 : Math.PI / 2)
    const dir: Pt = [Math.cos(turn), Math.sin(turn)]
    const n: Pt = [-dir[1], dir[0]]
    const [n0, n1] = spanOf(poly[0], turn).v
    const [x0, y0, x1, y1] = boxOf(poly[0])
    const near = houses.filter((h) =>
      h.some((p) => p[0] > x0 - 2 && p[0] < x1 + 2 && p[1] > y0 - 2 && p[1] < y1 + 2),
    )
    let [best, least] = [0.5, Infinity]
    for (const t of [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7]) {
      const at = n0 + (n1 - n0) * t
      const cut = near.filter((h) => {
        const ds = h.map((p) => p[0] * n[0] + p[1] * n[1] - at)
        return Math.min(...ds) < -0.5 && Math.max(...ds) > 0.5
      }).length
      const cost = cut + Math.abs(t - 0.5) + rand() * 0.16
      if (cost < least) [best, least] = [t, cost]
    }
    const at = n0 + (n1 - n0) * best
    const o: Pt = [n[0] * at, n[1] * at]
    const half = SHARE.between[rank] / 2
    for (const side of rank === 'path' ? [-1, 1] : [0]) {
      const off = side * (half - SHARE.inset + 0.1)
      const from: Pt = [o[0] + n[0] * off, o[1] + n[1] * off]
      for (const [s, e] of chords(poly, from, dir))
        lines.push({
          a: [from[0] + dir[0] * (s - 0.4), from[1] + dir[1] * (s - 0.4)],
          b: [from[0] + dir[0] * (e + 0.4), from[1] + dir[1] * (e + 0.4)],
          rank,
        })
    }
    // Either side of the line, as far as the ground reaches.
    const mid = (c[0] - o[0]) * dir[0] + (c[1] - o[1]) * dir[1]
    const far = 4 * (wide + deep)
    const local = (p: Pt): Pt => [p[0] - c[0], p[1] - c[1]]
    for (const side of [-1, 1]) {
      const corner = (s: number, d: number) =>
        local([
          o[0] + dir[0] * (mid + s) + n[0] * side * d,
          o[1] + dir[1] * (mid + s) + n[1] * side * d,
        ])
      const beyond = [
        corner(-far, half),
        corner(far, half),
        corner(far, far),
        corner(-far, far),
      ]
      for (const part of opened(
        polygonClipping.intersection(
          poly.map((r) => r.map(local)),
          [beyond],
        ),
      ))
        halve(
          part.map((r) => r.map(([x, y]): Pt => [x + c[0], y + c[1]])),
          lay,
          holding,
          own,
        )
    }
  }
  for (const g of ground) halve(g, angle, -1, 0)
  return { plots, lines }
}

/** A stretch of boundary: what it is, its points, and the last year before a house takes it. */
export interface Boundary {
  kind: number
  pts: Pt[]
  to: number
}

const drawn = (from: [number, number][], draw: number) => {
  let left = draw
  for (const [kind, share] of from) if ((left -= share) < 0) return kind
  return from[from.length - 1][0]
}

/**
 * What the holdings are bounded by: the edge of the ground, and the lines it is shared out
 * by. Each holding has a gate to its lane or path; no boundary runs through a house, in the
 * years it stands. And the trees along them.
 */
export function boundaries(
  edges: Poly[],
  { plots, lines }: { plots: Worked[]; lines: Line[] },
  houses: { ring: Pt[]; from: number }[],
  last: number,
): { bounds: Boundary[]; trees: { at: Pt; to: number }[] } {
  const all: Line[] = [
    ...edges.flatMap((poly) =>
      poly.flatMap((r) =>
        r.flatMap((a, i) => {
          const b = r[(i + 1) % r.length]
          // Short enough that each holding along it has its own.
          const n = Math.ceil(dist(a, b) / 30)
          const on = (k: number): Pt => [
            a[0] + ((b[0] - a[0]) * k) / n,
            a[1] + ((b[1] - a[1]) * k) / n,
          ]
          return Array.from({ length: n }, (_, k): Line => ({
            a: on(k),
            b: on(k + 1),
            rank: 'edge',
          }))
        }),
      ),
    ),
    ...lines,
  ]
  // A gate where each holding comes nearest to its lane or its path.
  const byHolding = new Map<number, Worked[]>()
  for (const p of plots) byHolding.set(p.holding, [...(byHolding.get(p.holding) ?? []), p])
  const ways = all.filter((l) => l.rank === 'edge' || l.rank === 'path')
  const boxes = new Map(plots.map((p) => [p, boxOf(p.poly[0])]))
  const gates: Pt[] = []
  for (const own of byHolding.values()) {
    let [best, least]: [Pt | null, number] = [null, 4]
    for (const { a, b } of ways) {
      const L = dist(a, b)
      if (L < GATE + 1) continue
      const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const d = Math.min(
        ...own.map((p) => {
          const [x0, y0, x1, y1] = boxes.get(p)!
          if (m[0] < x0 - 4 || m[0] > x1 + 4 || m[1] < y0 - 4 || m[1] > y1 + 4)
            return Infinity
          return toRim(m, p.poly)
        }),
      )
      if (d < least) [best, least] = [m, d]
    }
    if (best) gates.push(best)
  }
  /** The holding whose ground comes nearest to `p`: what bounds it is of one kind all round. */
  const whose = (p: Pt) => {
    let [best, least] = [-1, 6]
    for (const q of plots) {
      const [x0, y0, x1, y1] = boxes.get(q)!
      if (p[0] < x0 - 6 || p[0] > x1 + 6 || p[1] < y0 - 6 || p[1] > y1 + 6) continue
      const d = toRim(p, q.poly)
      if (d < least) [best, least] = [q.holding, d]
    }
    return best
  }
  const hash = (a: number, b: number) => mulberry32(a * 7919 + b * 104729 + 11)()
  const boxed = houses.map((h) => ({ ...h, box: boxOf(h.ring) }))
  const bounds: Boundary[] = []
  const trees: { at: Pt; to: number }[] = []
  let [sinceTree, apart] = [0, 10]
  for (const { a, b, rank } of all) {
    const L = dist(a, b)
    const n = Math.max(1, Math.round(L))
    const lined = houses.length
      ? boxed.filter(
          ({ box: [x0, y0, x1, y1] }) =>
            Math.max(a[0], b[0]) > x0 - 2 &&
            Math.min(a[0], b[0]) < x1 + 2 &&
            Math.max(a[1], b[1]) > y0 - 2 &&
            Math.min(a[1], b[1]) < y1 + 2,
        )
      : []
    const own = whose([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
    // Ground too narrow to work has nothing round it, and only some plots of one holding.
    if (own < 0 || (rank === 'plot' && hash(own, 5) > 0.1)) continue
    const kind =
      rank === 'plot'
        ? BOUND.fence
        : drawn(rank === 'edge' ? ALONG_LANES : BETWEEN, hash(own, rank === 'edge' ? 1 : 2))
    const planted =
      rank !== 'plot' && hash(own, 3) < (kind === OPEN ? TREES.open : TREES.share)
    let run: Boundary | null = null
    for (let k = 0; k <= n; k++) {
      const p: Pt = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
      if (gates.some((g) => dist(g, p) < GATE / 2)) {
        run = null
        continue
      }
      let to = last
      for (const h of lined)
        if (inPoly(p, [h.ring]) || toRim(p, [h.ring]) < HOUSE_CLEAR)
          to = Math.min(to, h.from - 1)
      if (planted && (sinceTree += L / n) > apart) {
        trees.push({ at: p, to })
        const r = mulberry32(Math.round(p[0] * 3) * 7 + Math.round(p[1] * 3))()
        ;[sinceTree, apart] = [0, TREES.apart[0] + (TREES.apart[1] - TREES.apart[0]) * r]
      }
      if (kind === OPEN) continue
      if (run && run.to === to) run.pts.push(p)
      else {
        const from: Pt | undefined = (run as Boundary | null)?.pts.at(-1)
        run = { kind, to, pts: from ? [from, p] : [p] }
        bounds.push(run)
      }
    }
  }
  return { bounds: bounds.filter((r) => r.pts.length > 2), trees }
}

/** The points of a grid over a plot, `step` along its rows and `apart` between them, that stand `inset` in from its edge. */
export function rowsIn(
  { poly, angle }: Worked,
  step: number,
  apart: number,
  inset: number,
): Pt[] {
  const { u, v, from } = spanOf(poly[0], angle)
  const out: Pt[] = []
  for (let y = v[0] + apart / 2; y < v[1]; y += apart)
    for (let x = u[0] + step / 2; x < u[1]; x += step) {
      const p = from(x, y)
      if (inPoly(p, poly) && toRim(p, poly) >= inset) out.push(p)
    }
  return out
}

/** A plot's ground cut into squares of at most `cell` metres on its own lines, so that it follows the hill. */
export function squaresOf(poly: Poly, angle: number, whole: Pt[], cell: number): Pt[][] {
  const { u, v } = spanOf(whole, angle)
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  const cut = (ring: Pt[], n: Pt, at: number, keep: 1 | -1) =>
    ring.flatMap((a, i): Pt[] => {
      const b = ring[(i + 1) % ring.length]
      const [da, db] = [a, b].map((p) => keep * (p[0] * n[0] + p[1] * n[1] - at))
      const out: Pt[] = da >= 0 ? [a] : []
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db)
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      }
      return out
    })
  const out: Pt[][] = []
  const [nu, nv] = [u, v].map(([a, b]) => Math.max(1, Math.ceil((b - a) / cell)))
  for (let j = 0; j < nv; j++) {
    const [v0, v1] = [j, j + 1].map((k) => v[0] + ((v[1] - v[0]) * k) / nv)
    const strip = poly.map((r) => cut(cut(r, [-s, c], v0, 1), [-s, c], v1, -1))
    for (let i = 0; i < nu; i++) {
      const [u0, u1] = [i, i + 1].map((k) => u[0] + ((u[1] - u[0]) * k) / nu)
      const [rim, ...holes] = strip.map((r) => cut(cut(r, [c, s], u0, 1), [c, s], u1, -1))
      if (rim.length < 3 || Math.abs(areaOf(rim)) < 0.05) continue
      const cutBy = holes.filter((h) => h.length > 2 && Math.abs(areaOf(h)) > 0.05)
      out.push(...(cutBy.length ? without([rim], cutBy).map((q) => q[0]) : [rim]))
    }
  }
  return out
}
