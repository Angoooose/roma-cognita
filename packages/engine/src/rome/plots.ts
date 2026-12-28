import * as THREE from 'three/webgpu'
import { Frame } from './architecture.ts'
import { type Builder, C, IN_FIELD, ON_EARTH, type Pt, SKIN } from './builder.ts'
import { cart, jars, sacks, timbers } from './harbour.ts'
import { mulberry32 } from './random.ts'
import { IN_EARTH, TREE } from './trees.ts'
import { ON_GROUND, type StreetBuilder } from './street.ts'
import { stack } from './stuffs.ts'

/**
 * The open ground of the generated city (pipeline plots.ts, where the evidence is): the
 * plots between the houses of the looser hills, planted or worked, the yards and courts of
 * the river port with what was landed there, and the warehouses' gateways. What stands in
 * each is generated.
 */
export const USE = {
  beds: 10,
  vegetables: 11,
  vines: 12,
  orchard: 13,
  work: 14,
  rough: 15,
  pit: 17,
  court: 20,
  timber: 21,
  stone: 22,
  jars: 23,
}

export interface Plot {
  use: number
  years: [number, number]
  tone: number
  /** How many points to a row, and x, y and the ground at each, from its front left. */
  across: number
  pts: number[]
}

/** A plot of the holdings that share out a suburb's ground (pipeline holdings.ts), of any shape. */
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

/** What bounds the holdings (pipeline holdings.ts `BOUND`), till the year `to`: x, y and the ground's height, along it. */
export interface Boundary {
  kind: number
  to: number
  pts: number[]
}
export const BOUND = { hedge: 0, bank: 1, wall: 2, fence: 3 }

export interface Gateway {
  /** The middle of its foot, at the wall's face, and along the wall. */
  at: Pt
  along: Pt
  base: number
  years: [number, number]
}

/** How far a plot's ground is laid over the terrain, metres, so that neither shows through the other. */
const OVER = 0.14
/** A vineyard's rows, how far in from its edge the first stands and from one to the next, metres. */
const VINES = { inset: 1.3, stakes: 2.6 }
const WALL = [new THREE.Color('#BFAE8D'), new THREE.Color('#B3A184')]
const WOOD = [new THREE.Color('#8A7152'), new THREE.Color('#9A8260')]
const HEAP = new THREE.Color('#7F6B4C')
const TILES = new THREE.Color('#B08570')

/** A plot: its ground, painted for its use (ModelLayer `bedsPaint`), and what stands on it. */
export function plot(b: Builder, street: StreetBuilder, p: Plot) {
  const n = p.across
  const m = p.pts.length / 3 / n
  const pt = (i: number, j: number) => p.pts.slice((j * n + i) * 3, (j * n + i) * 3 + 3)
  const far = (a: number[], c: number[]) => Math.hypot(a[0] - c[0], a[1] - c[1])
  const [W, D] = [far(pt(0, 0), pt(n - 1, 0)), far(pt(0, 0), pt(0, m - 1))]
  const size = Math.round(W * 10) + Math.min(0.999, Math.round(D * 10) / 1000)
  b.dates = [p.years[0], p.years[1], 1, 0]
  street.years = [p.years[0], p.years[1]]
  b.look = SKIN.beds * 10 + (p.use - USE.beds) + IN_FIELD
  const corner = (i: number, j: number) => {
    const [x, y] = pt(i, j)
    return [x, y, OVER, (W * i) / (n - 1), (D * j) / (m - 1), size]
  }
  for (let j = 0; j + 1 < m; j++)
    for (let i = 0; i + 1 < n; i++)
      b.quad(
        corner(i, j),
        corner(i + 1, j),
        corner(i + 1, j + 1),
        corner(i, j + 1),
        [pt(i, j)[2], pt(i + 1, j)[2], pt(i + 1, j + 1)[2], pt(i, j + 1)[2]],
        C.garden,
      )
  b.look = 0
  const rand = mulberry32(Math.floor(p.tone * 1e5) + Math.round(p.pts[0] * 10))
  const pick = <T>(from: T[]) => from[Math.floor(rand() * from.length)]
  const [a, c, d] = [pt(0, 0), pt(n - 1, 0), pt(0, m - 1)]
  const e = pt(n - 1, m - 1)
  /** A point of the plot, `u` and `v` metres from its front left. */
  const at = (u: number, v: number): Pt => {
    const [s, t] = [u / W, v / D]
    return [0, 1].map(
      (k) => (a[k] * (1 - s) + c[k] * s) * (1 - t) + (d[k] * (1 - s) + e[k] * s) * t,
    ) as Pt
  }
  const box = (from: Pt, to: Pt, w: number, z0: number, z1: number, col: THREE.Color) =>
    street.box(from, to, w, z0, z1, ON_GROUND, col)
  if (p.use === USE.vines) {
    // The stakes the vines are tied to, in rows (the vines are trees: pipeline plots.ts `vineRows`).
    for (let v = VINES.inset; v <= D - VINES.inset + 0.01; v += VINES.stakes)
      for (let u = VINES.inset; u < W - VINES.inset; u += 1.7)
        box(at(u, v), at(u + 0.06, v), 0.06, 0, 1.5, pick(WOOD))
  } else if (p.use === USE.work && W > 5 && D > 5) {
    // An open-sided shed against one side, with split wood under it, and a heap.
    const [w, l] = [2.4, Math.min(D - 1.5, 3 + rand() * 2.5)]
    const right = rand() < 0.5
    const u0 = right ? W - 0.5 - w : 0.5
    const v0 = 0.7 + rand() * Math.max(0, D - l - 1.4)
    for (const u of [u0 + 0.1, u0 + w - 0.1])
      for (const v of [v0 + 0.1, v0 + l - 0.1])
        box(at(u, v), at(u + 0.12, v), 0.12, 0, 2.1, WOOD[0])
    box(at(u0 - 0.15, v0 + l / 2), at(u0 + w + 0.15, v0 + l / 2), l + 0.3, 2.1, 2.24, TILES)
    for (let k = 0; k < 4; k++) {
      const v = v0 + 0.5 + k * 0.5
      if (v < v0 + l - 0.4)
        box(at(u0 + 0.4, v), at(u0 + w - 0.4, v), 0.42, 0, 0.6 + rand() * 0.7, pick(WOOD))
    }
    const [hu, hv] = [right ? 1.4 : W - 1.4, 1.2 + rand() * (D - 2.4)]
    for (const [r, h] of [
      [1.7, 0.3],
      [1.1, 0.55],
      [0.5, 0.75],
    ])
      box(at(hu - r / 2, hv), at(hu + r / 2, hv), r * 0.9, 0, h, HEAP)
  }
  // Along the front, a rough wall or a fence of stakes, or nothing.
  const edge = rand()
  if (p.years[1] > -27 && p.use !== USE.rough && W > 4 && edge < 0.75) {
    const gate = 1 + rand() * (W - 3)
    const stone = edge < 0.4
    const col = pick(WALL)
    const step = stone ? 2.2 : 0.7
    for (let u = 0; u < W - 0.1; u += step) {
      if (u + step > gate && u < gate + 1.3) continue
      const to = Math.min(W, u + step)
      if (stone) box(at(u, 0.2), at(to, 0.2), 0.4, -0.6, 1.25 + rand() * 0.2, col)
      else {
        box(at(u, 0.15), at(u + 0.08, 0.15), 0.08, -0.2, 1.1 + rand() * 0.2, WOOD[1])
        box(at(u, 0.15), at(to, 0.15), 0.05, 0.72, 0.8, WOOD[0])
      }
    }
  }
  b.look = 0
}

/** What a plot's sizes are given out as beyond its own, so that no path is drawn round it: its neighbours touch it. */
const NO_EDGE = 5.2
const SAND = new THREE.Color('#B5A07A')

/** A plot of a holding: its ground, painted for its use, and what stands on it. Its trees and vines are the pipeline's. */
export function field(b: Builder, street: StreetBuilder, f: Field) {
  b.dates = [f.years[0], f.years[1], 1, 0]
  street.years = [f.years[0], f.years[1]]
  const [cos, sin] = [Math.cos(f.angle), Math.sin(f.angle)]
  // From its corner, along its rows and across them.
  const along = (x: number, y: number) => [x * cos + y * sin, -x * sin + y * cos]
  const rim: Pt[] = []
  for (let k = 0; k < f.ring.length; k += 2) rim.push([f.ring[k], f.ring[k + 1]])
  const spans = rim.map(([x, y]) => along(x, y))
  const [u0, v0, u1, v1] = [
    Math.min(...spans.map((s) => s[0])),
    Math.min(...spans.map((s) => s[1])),
    Math.max(...spans.map((s) => s[0])),
    Math.max(...spans.map((s) => s[1])),
  ]
  const size =
    Math.round((u1 - u0 + 2 * NO_EDGE) * 10) +
    Math.min(0.999, Math.round((v1 - v0 + 2 * NO_EDGE) * 10) / 1000)
  b.look = SKIN.beds * 10 + (f.use - USE.beds) + IN_FIELD
  for (const g of f.ground) {
    const pts = Array.from({ length: g.length / 3 }, (_, k) => g.slice(k * 3, k * 3 + 3))
    const corner = ([x, y]: number[]) => {
      const [u, v] = along(x, y)
      return [f.from[0] + x, f.from[1] + y, OVER, u - u0 + NO_EDGE, v - v0 + NO_EDGE, size]
    }
    const flat = pts.map(([x, y]) => new THREE.Vector2(x, y))
    if (THREE.ShapeUtils.isClockWise(flat)) (flat.reverse(), pts.reverse())
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(flat, []))
      b.tri(
        corner(pts[i]),
        corner(pts[j]),
        corner(pts[k]),
        [pts[i][2], pts[j][2], pts[k][2]],
        C.garden,
      )
  }
  b.look = 0
  const rand = mulberry32(Math.floor(f.tone * 1e5) + rim.length)
  const inside = (x: number, y: number) => {
    let c = false
    for (let i = 0, j = rim.length - 1; i < rim.length; j = i++) {
      const [[xi, yi], [xj, yj]] = [rim[i], rim[j]]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
    }
    return c
  }
  const at = (u: number, v: number): Pt => [
    (u0 + u) * cos - (v0 + v) * sin,
    (u0 + u) * sin + (v0 + v) * cos,
  ]
  const [W, D] = [u1 - u0, v1 - v0]
  if (f.use === USE.vines)
    // The stakes the vines are tied to, on the rows the pipeline plants (holdings.ts `rowsIn`).
    for (let v = VINES.stakes / 2; v < D; v += VINES.stakes)
      for (let u = 0.95; u < W; u += 1.9) {
        const [x, y] = at(u, v)
        if (!inside(x, y)) continue
        const p: Pt = [f.from[0] + x, f.from[1] + y]
        const col = WOOD[rand() < 0.5 ? 0 : 1]
        street.box(p, [p[0] + 0.06, p[1]], 0.06, 0, 1.5, ON_GROUND, col)
      }
  if (f.use === USE.pit) {
    // What was thrown out of the diggings.
    b.look = ON_EARTH
    for (let k = 0; k < 14; k++) {
      const [x, y] = at(W * (0.1 + 0.8 * rand()), D * (0.1 + 0.8 * rand()))
      const r = 1.6 + rand() * 2.4
      if (![0, 1, 2, 3].every((q) => inside(x + [r, 0, -r, 0][q], y + [0, r, 0, -r][q])))
        continue
      const base = f.ground.reduce(
        (best, g) => {
          const d = Math.hypot(g[0] - x, g[1] - y)
          return d < best[0] ? [d, g[2]] : best
        },
        [Infinity, 0],
      )[1]
      const shade = SAND.clone().multiplyScalar(0.92 + rand() * 0.14)
      b.mound(f.from[0] + x, f.from[1] + y, base, r, r * (0.3 + rand() * 0.2), shade)
    }
  }
  b.look = 0
}

/** How far apart a hedge's bushes grow, and how big they are, metres. Guesses. */
const BUSHES = { apart: [0.55, 1.05], size: [0.6, 1.12], tall: 1.45 }

/**
 * What stands round a holding: a hedge, a row of bushes of uneven size, thin in places; a low
 * grassed bank with a bush here and there; a wall of rough stone; or posts and rails. Varro
 * has these four (_On Agriculture_ 1.14), and how high or thick no source says. The ditch he
 * puts beside a bank is not drawn: the ground is not cut for it.
 */
export function boundary(b: Builder, street: StreetBuilder, line: Boundary) {
  const pts = Array.from({ length: line.pts.length / 3 }, (_, k) =>
    line.pts.slice(k * 3, k * 3 + 3),
  )
  b.dates = [-100000, line.to, 1, 0]
  street.years = [-100000, line.to]
  const rand = mulberry32(Math.round(pts[0][0] * 10) * 3 + Math.round(pts[0][1] * 10))
  // A point each `step` metres, and square to the line there.
  const step = line.kind === BOUND.fence ? 2.3 : 3
  const on: { p: Pt; z: number; n: Pt; s: number }[] = []
  let gone = 0
  for (let i = 1; i < pts.length; i++) {
    const [a, c] = [pts[i - 1], pts[i]]
    const L = Math.hypot(c[0] - a[0], c[1] - a[1])
    if (L < 0.05) continue
    const n: Pt = [-(c[1] - a[1]) / L, (c[0] - a[0]) / L]
    const parts = Math.max(1, Math.round(L / step))
    for (let k = on.length ? 1 : 0; k <= parts; k++) {
      const t = k / parts
      const p: Pt = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]
      on.push({ p, z: a[2] + (c[2] - a[2]) * t, n, s: gone + L * t })
    }
    gone += L
  }
  if (on.length < 2) return
  /** The face between two lines run along it, each how far to its side and how high at each point. */
  const run = (
    from: (k: number) => [number, number],
    to: (k: number) => [number, number],
    col: THREE.Color,
  ) => {
    for (let k = 0; k + 1 < on.length; k++) {
      const corner = (j: number, [d, z]: [number, number]) => [
        on[j].p[0] + on[j].n[0] * d,
        on[j].p[1] + on[j].n[1] * d,
        z,
        on[j].s,
        z,
        1,
      ]
      b.quad(
        corner(k, from(k)),
        corner(k + 1, from(k + 1)),
        corner(k + 1, to(k + 1)),
        corner(k, to(k)),
        [on[k].z, on[k + 1].z, on[k + 1].z, on[k].z],
        col,
      )
    }
  }
  /** The faces round a section, its points each a side and a height, over the whole length. */
  const faces = (section: ((k: number) => [number, number])[], col: THREE.Color) => {
    for (let i = 0; i + 1 < section.length; i++) run(section[i + 1], section[i], col)
    // Its two ends.
    for (const k of [0, on.length - 1]) {
      const ring = section.map((q) => {
        const [d, z] = q(k)
        const { p, n } = on[k]
        return [p[0] + n[0] * d, p[1] + n[1] * d, z, on[k].s, z, 1]
      })
      for (let i = 1; i + 1 < ring.length; i++)
        b.tri(ring[0], ring[i], ring[i + 1], on[k].z, col)
    }
  }
  const uneven = on.map(() => [rand(), rand(), rand(), rand()])
  if (line.kind === BOUND.hedge) {
    const between = (r: [number, number] | number[], t: number) => r[0] + (r[1] - r[0]) * t
    // Kept lower by some holders than by others.
    const kept = 0.85 + rand() * 0.3
    let next = 0.3
    for (let k = 0; k + 1 < on.length; k++) {
      const [a, c] = [on[k], on[k + 1]]
      const L = c.s - a.s
      for (; next < c.s; next += between(BUSHES.apart, rand())) {
        const t = (next - a.s) / L
        const [size, off, chance] = [rand(), (rand() - 0.5) * 0.75, rand()]
        // Dead in places, and grown out into a taller bush in others.
        if (chance < 0.09) continue
        const r = between(BUSHES.size, size) * kept * (chance > 0.95 ? BUSHES.tall : 1)
        b.tree(
          TREE.shrub,
          a.p[0] + (c.p[0] - a.p[0]) * t + a.n[0] * off,
          a.p[1] + (c.p[1] - a.p[1]) * t + a.n[1] * off,
          r,
          a.z + (c.z - a.z) * t,
          IN_EARTH,
        )
      }
    }
  } else if (line.kind === BOUND.bank) {
    b.look = ON_EARTH
    // Rounded, uneven, and down to the ground where it ends.
    const high = (k: number) =>
      k === 0 || k === on.length - 1 ? 0.05 : 0.4 + uneven[k][0] * 0.16
    const wide = (k: number) => 1.15 + uneven[k][1] * 0.3
    faces(
      [
        (k) => [-wide(k), -0.12],
        (k) => [-wide(k) * 0.55, high(k) * 0.72],
        (k) => [(uneven[k][2] - 0.5) * 0.2, high(k)],
        (k) => [wide(k) * 0.55, high(k) * 0.72],
        (k) => [wide(k), -0.12],
      ],
      C.bank,
    )
    for (const [k, { p, z }] of on.entries())
      if (uneven[k][3] < 0.22)
        b.tree(TREE.shrub, p[0], p[1], 0.5 + uneven[k][0] * 0.4, z + 0.3, IN_EARTH)
  } else if (line.kind === BOUND.wall) {
    b.look = ON_EARTH
    const high = (k: number) => 1.15 + uneven[k][0] * 0.22
    faces(
      [
        () => [-0.24, -0.3],
        (k) => [-0.2, high(k)],
        (k) => [0.2, high(k)],
        () => [0.24, -0.3],
      ],
      WALL[rand() < 0.5 ? 0 : 1],
    )
  } else {
    const box = (p: Pt, q: Pt, w: number, z0: number, z1: number, col: THREE.Color) =>
      street.box(p, q, w, z0, z1, ON_GROUND, col)
    on.forEach(({ p }, k) => {
      box(p, [p[0] + 0.12, p[1]], 0.12, -0.2, 1.15 + uneven[k][0] * 0.12, WOOD[1])
      if (k)
        for (const z of [0.45, 0.88])
          box(on[k - 1].p, p, 0.06, z, z + 0.1, WOOD[uneven[k][1] < 0.5 ? 0 : 1])
    })
  }
  b.look = 0
}

/** What lies in a yard or a court, on the lot `q` at the level `ground`, its gate in the middle of its front. */
export function goods(b: Builder, q: Pt[], ground: number, use: number, seed: number) {
  if (use < USE.court) return
  const [f0, f1, , b0] = q
  const [w, l] = [
    Math.hypot(f1[0] - f0[0], f1[1] - f0[1]),
    Math.hypot(b0[0] - f0[0], b0[1] - f0[1]),
  ]
  const F = new Frame(
    b,
    (q[0][0] + q[2][0]) / 2,
    (q[0][1] + q[2][1]) / 2,
    Math.atan2(-(f1[1] - f0[1]), f1[0] - f0[0]),
    ground + 0.04,
  )
  const rand = mulberry32(seed)
  // Clear of the porticoes and storeroom doors round a court.
  const court = use === USE.court
  const clear = court ? 3.6 : 1.6
  const [nu, nv] = [w - 2 * clear, l - 2 * clear].map((v) => Math.floor(v / 4.4))
  if (nu < 1 || nv < 1) return
  let had = 0
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const draw = rand()
      const [du, dv, k, turn] = [rand() - 0.5, rand() - 0.5, rand(), rand()]
      // Heaped along the walls, the middle kept clear for carts to turn.
      const walled = i === 0 || i === nu - 1 || j === nv - 1
      if (draw > (court ? 0.4 : walled ? 0.82 : 0.2) || (court && had > 4)) continue
      const u = -w / 2 + clear + ((i + 0.5) * (w - 2 * clear)) / nu + du * 1.6
      const v = -l / 2 + clear + ((j + 0.5) * (l - 2 * clear)) / nv + dv * 1.6
      // The way in from the gate is left open.
      if (Math.abs(u) < 2.4 && v < 0) continue
      had++
      const own = Math.floor(k * 1000)
      const S = F.sub(
        u,
        v,
        (i === 0 || i === nu - 1 ? Math.PI / 2 : 0) + (turn - 0.5) * 0.4,
      )
      if (k > 0.88) cart(F.sub(u, v, turn * 6), k > 0.94, own)
      else if (use === USE.timber) timbers(S, 3.6 + turn * 1.2, own)
      else if (use === USE.stone)
        stack(S, k < 0.4 ? C.travertine : C.tufa, 2, 1 + (own % 3), own)
      else if (k < 0.5) jars(S, 2.2, 1.2, 0, own, true)
      else sacks(S, 3, 2, 2, own)
    }
}

/** A warehouse's gateway: two leaves of oak between jambs of travertine, a relieving arch's lintel and a low gable over them. */
export function gateway(b: Builder, g: Gateway) {
  b.dates = [g.years[0], g.years[1], 1, 0]
  const F = new Frame(b, g.at[0], g.at[1], Math.atan2(g.along[1], -g.along[0]), g.base)
  const [half, high] = [1.5, 3.1]
  const stone = C.travertine
  for (const s of [-1, 1]) {
    const [u0, u1] = s < 0 ? [-half - 0.55, -half] : [half, half + 0.55]
    F.box(u0, u1, -0.1, 0.28, -3, high, stone)
    F.box(s < 0 ? -half : 0.03, s < 0 ? -0.03 : half, -0.1, 0.08, 0, high, C.timber)
  }
  F.box(-half - 0.75, half + 0.75, -0.1, 0.36, high, high + 0.5, stone)
  const top = high + 0.5
  F.tri([half + 0.75, 0.36, top], [-half - 0.75, 0.36, top], [0, 0.36, top + 0.7], stone)
  F.quad(
    [-half - 0.85, 0.42, top - 0.02],
    [-half - 0.85, -0.1, top - 0.02],
    [0, -0.1, top + 0.8],
    [0, 0.42, top + 0.8],
    TILES,
  )
  F.quad(
    [half + 0.85, -0.1, top - 0.02],
    [half + 0.85, 0.42, top - 0.02],
    [0, 0.42, top + 0.8],
    [0, -0.1, top + 0.8],
    TILES,
  )
  // A ramp of stone down to the street, for carts and handbarrows.
  F.box(-half - 0.3, half + 0.3, 0.05, 0.9, -3, 0.04, C.tufa)
}
