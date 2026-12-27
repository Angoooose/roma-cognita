import * as THREE from 'three/webgpu'
import { Frame } from './architecture.ts'
import { type Builder, C, type Pt, SKIN } from './builder.ts'
import { cart, jars, sacks, timbers } from './harbour.ts'
import { mulberry32 } from './random.ts'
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

export interface Gateway {
  /** The middle of its foot, at the wall's face, and along the wall. */
  at: Pt
  along: Pt
  base: number
  years: [number, number]
}

/** How far a plot's ground is laid over the terrain, metres, so that neither shows through the other. */
const OVER = 0.14
const LEAVES = [
  new THREE.Color('#71803F'),
  new THREE.Color('#7E8A4A'),
  new THREE.Color('#66763C'),
]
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
  b.look = SKIN.beds * 10 + (p.use - USE.beds)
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
    // Rows of vines on low stakes, as they are found at Pompeii, each vine a tangle of shoots
    // leaning its own way.
    for (let v = 1.2; v < D - 0.6; v += 2.4)
      for (let u = 0.8 + rand() * 0.4; u < W - 0.8; u += 1.05 + rand() * 0.3) {
        if (rand() < 0.07) continue
        box(at(u, v), at(u + 0.07, v), 0.07, 0, 1.45, WOOD[0])
        for (let k = 0; k < 3; k++) {
          const lean = (rand() - 0.5) * 1.5
          const long = 0.26 + rand() * 0.24
          const [cu, cv] = [u + (rand() - 0.5) * 0.6, v + (rand() - 0.5) * 0.3]
          const [du, dv] = [Math.cos(lean) * long, Math.sin(lean) * long]
          const low = 0.3 + k * 0.28 + rand() * 0.12
          box(
            at(cu - du, cv - dv),
            at(cu + du, cv + dv),
            0.24 + rand() * 0.26,
            low,
            low + 0.28 + rand() * 0.25,
            pick(LEAVES),
          )
        }
      }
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
