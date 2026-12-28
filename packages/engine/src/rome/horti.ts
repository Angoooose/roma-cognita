/**
 * The Gardens of Agrippa, between his baths, the Pantheon and his lake, and their works.
 *
 * He left the people "gardens and the baths named after him" (Dio 54.29.4). Platner & Ashby
 * (Horti Agrippae) have them near the baths, and Kontokosta (2019, p. 59) sets the baths "in a
 * vast garden", with sculpture; neither their bounds nor anything of their plan is known. A
 * portico round the lake is Scaroina's reconstruction (in Kontokosta, p. 57): here it runs down
 * the garden's side of it alone, open both ways, with the Hecatostylum already on the south.
 *
 * All the rest is a guess: the straight walks, squares of turf, planes and laurels inside low
 * clipped hedges, the round pool where the two paved walks cross, the statues and the benches.
 * What grows there is what the poets put in gardens of the time (pipeline fields.ts), and
 * clipping came in with Gaius Matius, "a friend of his late Majesty Augustus" (Pliny, NH 12.13).
 */
import * as THREE from 'three/webgpu'
import { Frame, type Order, PART, porticoEaves } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart } from './harbour.ts'
import { athlete, draped, god, matron } from './statues.ts'
import { lag, rafters } from './works.ts'
import {
  clutter,
  COL,
  cords,
  flat,
  heap,
  shed,
  type Site,
  stack,
  yearly,
} from './worksite.ts'

export interface Horti {
  /** Its outline (pipeline designs.ts `Placing.shape`). */
  shape: Pt[]
  /**
   * The portico by the lake: its middle; how far it is turned, degrees; along each of its
   * lengths, from and to; how deep; and its columns.
   */
  portico: { at: Pt; turn: number; runs: Pt[]; depth: number; h: number; order: Order }
  /** Where the two paved walks cross, how far the long one runs, how wide they are, and the pool's radius. */
  cross: { at: Pt; to: number; walk: number; pool: number }
  /** How far its trees have grown, 0 to 1. */
  grown: number
}

const TRAVERTINE = new THREE.Color('#E3D6B8')
const [GRAVEL, SOIL, HEDGE] = ['#CDC09D', '#8F7556', '#5F7043'].map(
  (c) => new THREE.Color(c),
)
/** Beds' rows: myrtle, violets, box and roses. */
const ROWS = ['#66794A', '#7C7292', '#768A55', '#A97C74'].map((c) => new THREE.Color(c))
const TAU = Math.PI * 2
/** The gravel's height, the turf's and the paving's, metres. */
const Z = { gravel: 0.1, turf: 0.24, paved: 0.18 }
/** The paved round about the pool, and the gravel past it, metres out from the pool's wall. */
const ROUND = { paved: 6.4, gravel: 7.6 }

export interface Plot {
  ring: Pt[]
  kind: 'planes' | 'laurels' | 'beds' | 'turf'
}

/** A rectangle, the corner nearest the crossing cut back to an arc round it. */
function plotBy([cu, cv]: Pt, r: number, [u0, u1, v0, v1]: number[]): Pt[] {
  const near = [u0 + u1 < 2 * cu ? u1 : u0, v0 + v1 < 2 * cv ? v1 : v0]
  return (
    [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ] as Pt[]
  ).flatMap((p): Pt[] => {
    if (p[0] !== near[0] || p[1] !== near[1]) return [p]
    const [du, dv] = [p[0] - cu, p[1] - cv]
    // Where the arc meets its two sides.
    const onV = Math.atan2(Math.sign(dv) * Math.sqrt(r * r - du * du), du)
    const onU = Math.atan2(dv, Math.sign(du) * Math.sqrt(r * r - dv * dv))
    const [a, b] = du * dv > 0 ? [onV, onU] : [onU, onV]
    // Taken the way the ring runs, counter-clockwise, so from its first side to its next.
    let turn = b - a
    if (turn > Math.PI) turn -= TAU
    if (turn < -Math.PI) turn += TAU
    return Array.from({ length: 9 }, (_, k): Pt => {
      const t = a + (turn * k) / 8
      return [cu + Math.cos(t) * r, cv + Math.sin(t) * r]
    })
  })
}

/** The plots: four about the crossing, and two lines of planes down the walk by the lake. */
function plotsOf(d: Horti): Plot[] {
  const [cu, cv] = d.cross.at
  const r = d.cross.pool + ROUND.gravel
  const rect = (u0: number, u1: number, v0: number, v1: number): Pt[] => [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ]
  const out: Plot[] = [
    { ring: plotBy([cu, cv], r, [-9, cu - 5.5, 5, cv - 5]), kind: 'beds' },
    { ring: plotBy([cu, cv], r, [cu + 5.5, 71, 5, cv - 5]), kind: 'laurels' },
    { ring: plotBy([cu, cv], r, [cu + 5.5, 71, cv + 5, 86]), kind: 'planes' },
    { ring: plotBy([cu, cv], r, [-9, cu - 5.5, cv + 5, 86]), kind: 'laurels' },
    { ring: rect(-9, 9, 94, 118), kind: 'planes' },
  ]
  for (const [k, [v0, v1]] of (
    [
      [-117, -64],
      [-58, -5],
      [5, cv - 5],
      [cv + 5, 86],
      [94, 118],
    ] as Pt[]
  ).entries()) {
    out.push({ ring: rect(-49, -39, v0, v1), kind: k === 2 ? 'beds' : 'planes' })
    out.push({ ring: rect(-29, -17, v0, v1), kind: k === 2 ? 'beds' : 'planes' })
  }
  return out
}

/** How far inside a ring a point is, metres: negative outside. */
function inside([x, y]: Pt, ring: Pt[]) {
  let [d, odd] = [Infinity, false]
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, ay], [bx, by]] = [ring[j], ring[i]]
    const [dx, dy] = [bx - ax, by - ay]
    const t = Math.min(
      1,
      Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)),
    )
    d = Math.min(d, Math.hypot(ax + dx * t - x, ay + dy * t - y))
    if (by > y !== ay > y && x < ((ax - bx) * (y - by)) / (ay - by) + bx) odd = !odd
  }
  return odd ? d : -d
}

const boxOf = (ring: Pt[]) =>
  [0, 1].flatMap((k) => {
    const of = ring.map((q) => q[k])
    return [Math.min(...of), Math.max(...of)]
  })

/** A hedge clipped square along a ring. */
function hedge(F: Frame, ring: Pt[], h: number) {
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length]
    const [du, dv] = [b[0] - a[0], b[1] - a[1]]
    const L = Math.hypot(du, dv)
    if (L < 0.1) return
    F.obox(
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      Math.atan2(du, dv),
      0.7,
      L + 0.3,
      0,
      Z.turf + h,
      HEDGE,
    )
  })
}

/** A rectangle's corners, round from its first. */
export const plotRing = (u0: number, u1: number, v0: number, v1: number): Pt[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
]

/** One plot, planted along `share` of it: turf or dug earth, its hedge, and what grows in it. */
export function plot(
  F: Frame,
  { ring, kind }: Plot,
  seed: number,
  grown: number,
  share = 1,
) {
  const [u0, u1, v0, v1] = boxOf(ring)
  const planted = (v: number) => v <= v0 + (v1 - v0) * share
  const dug = kind === 'beds' || kind === 'laurels'
  if (dug || share < 0.3) flat(F, ring, Z.turf, RAW.earth, SOIL)
  else flat(F, ring, Z.turf, RAW.ground, COL.white)
  if (share >= 1) hedge(F, ring, 0.25 + 0.3 * grown)
  if (kind === 'beds') {
    // Rows of low plants, a walk's width left bare between every four.
    for (let v = v0 + 1.6, k = 0; v < v1 - 1.4; v += k % 4 === 3 ? 2.7 : 1.5, k++) {
      if (!planted(v)) break
      // As much of the row as lies inside.
      const on: number[] = []
      for (let u = u0 + 0.5; u <= u1; u += 0.5) if (inside([u, v], ring) > 1.1) on.push(u)
      if (on.length > 3)
        F.box(
          on[0],
          on[on.length - 1],
          v - 0.4,
          v + 0.4,
          Z.turf - 0.1,
          Z.turf + 0.22 + 0.16 * lag(seed + k),
          ROWS[(k + seed) % ROWS.length],
        )
    }
    return
  }
  const step = kind === 'laurels' ? 4 : 8
  const [n, m] = [u1 - u0, v1 - v0].map((x) => Math.max(1, Math.round((x - 4) / step)))
  for (let j = 0; j <= m; j++)
    for (let i = 0; i <= n; i++) {
      // In fives, as on a die, where there is room for it.
      const off = n > 1 && j % 2 ? 0.5 : 0
      if (i + off > n) continue
      const q = lag(seed * 41 + i * 7 + j * 3)
      const p: Pt = [
        u0 + 2 + ((u1 - u0 - 4) * (i + off)) / n + (q - 0.5) * 0.4,
        v0 + 2 + ((v1 - v0 - 4) * j) / m,
      ]
      if (!planted(p[1]) || inside(p, ring) < 1.4) continue
      const r = kind === 'laurels' ? 0.9 + q * 0.4 : 2.3 + q * 0.7
      F.tree(p[0], p[1], r * (0.45 + 0.55 * grown), 'plane', Z.turf)
    }
}

/** The ground between the plots: gravel, open where a plot or paving lies. */
function ground(F: Frame, d: Horti, plots: Plot[]) {
  const [cu, cv] = d.cross.at
  const r = d.cross.pool + ROUND.paved
  const round = Array.from({ length: 40 }, (_, k): Pt => [
    cu + Math.cos((TAU * k) / 40) * r,
    cv + Math.sin((TAU * k) / 40) * r,
  ])
  flat(F, d.shape, Z.gravel, RAW.earth, GRAVEL, [...plots.map((p) => p.ring), round])
}

/** The two paved walks and the round where they cross. */
function paving(F: Frame, d: Horti) {
  const [cu, cv] = d.cross.at
  const [w, r] = [d.cross.walk / 2, d.cross.pool + ROUND.paved]
  const strip = (at: (a: number, b: number) => number[], from: number, to: number) => {
    const n = Math.ceil((to - from) / 6)
    for (let k = 0; k < n; k++) {
      const [a, b] = [k, k + 1].map((i) => from + ((to - from) * i) / n)
      const [u0, u1, v0, v1] = at(a, b)
      F.box(u0, u1, v0, v1, -0.2, Z.paved - 0.01, TRAVERTINE, null)
      const shade = TRAVERTINE.clone().multiplyScalar(0.95 + lag(k * 3 + from) * 0.06)
      F.paved(u0, u1, v0, v1, Z.paved, shade)
    }
  }
  const down = (a: number, b: number) => [cu - w, cu + w, a, b]
  const across = (a: number, b: number) => [a, b, cv - w, cv + w]
  strip(down, -8.4, cv - r + 0.4)
  strip(down, cv + r - 0.4, d.cross.to)
  // From the portico's gap to the wall of the Saepta.
  const lake = d.portico.at[0] - cv * Math.tan((-d.portico.turn * Math.PI) / 180)
  strip(across, lake - d.portico.depth / 2, cu - r + 0.4)
  strip(across, cu + r - 0.4, Math.max(...d.shape.map((p) => p[0])))
  F.ring(cu, cv, d.cross.pool, r, -0.2, Z.paved + 0.02, 48, TRAVERTINE)
}

/** The round pool, water spilling from a bowl in its middle. */
function pool(F: Frame, d: Horti, face: THREE.Color) {
  const [u, v] = d.cross.at
  const r = d.cross.pool
  F.ring(u, v, r - 0.5, r, -0.2, 0.62, 40, face)
  F.ring(u, v, r - 0.6, r + 0.1, 0.56, 0.7, 40, face)
  F.drum(u, v, r - 0.5, r - 0.5, -0.2, 0.44, 40, PART.water, PART.water)
  F.drum(u, v, 0.55, 0.38, 0.3, 1.7, 16, face)
  F.drum(u, v, 0.4, 1.5, 1.7, 2.15, 24, face, face)
  F.drum(u, v, 1.3, 1.3, 2.1, 2.17, 24, PART.water, PART.water)
}

/** Statues on bases down the paved walk and about the pool, and benches between them. */
function works(F: Frame, d: Horti, face: THREE.Color, share = 1) {
  const [cu, cv] = d.cross.at
  const spots: [number, number, number][] = []
  for (const v of [12, 24, 60, 72, 84])
    for (const s of [-1, 1]) spots.push([cu + s * (d.cross.walk / 2 + 1), v, -s])
  for (const a of [0, 1, 2, 3]) {
    const t = Math.PI / 4 + (a * Math.PI) / 2
    const r = d.cross.pool + ROUND.paved - 1.2
    spots.push([cu + Math.cos(t) * r, cv + Math.sin(t) * r, 10 + t])
  }
  spots.slice(0, Math.round(spots.length * share)).forEach(([u, v, way], k) => {
    // Facing the walk, or the pool.
    const turn = way >= 10 ? -Math.PI / 2 - (way - 10) : (way * Math.PI) / 2
    const S = F.sub(u, v, turn)
    S.box(-0.55, 0.55, -0.55, 0.55, 0, 1.3, face)
    S.box(-0.65, 0.65, -0.65, 0.65, 1.2, 1.38, face)
    const col = k % 3 === 1 ? PART.bronze : PART.statue
    if (k % 4 === 0) athlete(S, 0, 0, 1.38, 2, col, k)
    else if (k % 4 === 1) draped(S, 0, 0, 1.38, 2, col, 'plain')
    else if (k % 4 === 2) god(S, 0, 0, 1.38, 2.1, col, k % 8 === 2 ? 'apollo' : 'hercules')
    else matron(S, 0, 0, 1.38, 1.9, col)
  })
  if (share < 1) return
  for (const v of [18, 66, 78])
    for (const s of [-1, 1]) {
      const u = cu + s * (d.cross.walk / 2 + 1.3)
      F.box(u - 0.28, u + 0.28, v - 1.1, v + 1.1, 0.36, 0.48, face, face, true)
      for (const e of [-0.85, 0.85])
        F.box(u - 0.22, u + 0.22, v + e - 0.12, v + e + 0.12, 0, 0.36, face)
    }
}

/**
 * The portico, open on both sides, in lengths either side of the walk to the quay: its floor,
 * its columns along `got` of it, and its roof along `roofed`.
 */
function portico(F: Frame, d: Horti, face: THREE.Color, got = 1, roofed = 1) {
  const { at, turn, runs, depth, h, order } = d.portico
  const S = F.sub(at[0], at[1], (turn * Math.PI) / 180)
  const floor = 0.45
  const D = Frame.diameter(h, order)
  const E = porticoEaves(h)
  for (const [v0, v1] of runs) {
    S.box(-depth / 2, depth / 2, v0, v1, -S.deep, floor - 0.15, PART.tufa)
    S.box(-depth / 2, depth / 2, v0, v1, floor - 0.15, floor, C.travertine)
    S.box(-depth / 2 - 0.4, depth / 2 + 0.4, v0, v1, -0.3, floor / 2, C.travertine)
    const n = Math.round((v1 - v0 - 2 * D) / 3.6)
    const place = (i: number) => v0 + D + ((v1 - v0 - 2 * D) * i) / n
    const up = Math.floor(n * got)
    const covered = Math.floor(n * roofed)
    for (const s of [-1, 1]) {
      const u = s * (depth / 2 - D)
      for (let i = 0; i <= up; i++)
        S.column(u, place(i), D, floor, i === up && got < 1 ? h * 0.5 : h, order, face)
      if (up > 1)
        S.entablature(
          u - D * 0.6,
          u + D * 0.6,
          v0,
          got < 1 ? place(up - 1) : v1,
          floor + h,
          E,
          face,
          0.15,
        )
    }
    const top = floor + h + E
    if (covered > 1)
      S.roof(
        -depth / 2 - 0.5,
        depth / 2 + 0.5,
        v0 - 0.3,
        roofed < 1 ? place(covered) : v1 + 0.3,
        top,
        { along: 'v', tiles: C.roofTemple, pitch: 0.34, gable: face, acroteria: false },
      )
    if (roofed < 1 && up - 1 > covered)
      rafters(
        S,
        -depth / 2,
        depth / 2,
        place(covered),
        place(up - 1),
        top,
        top + (depth / 2) * 0.34,
      )
  }
}

export function horti(F: Frame, d: Horti, _w: number, _l: number, face: THREE.Color) {
  const plots = plotsOf(d)
  ground(F, d, plots)
  paving(F, d)
  plots.forEach((p, k) => plot(F, p, k, d.grown))
  pool(F, d, face)
  works(F, d, face)
  portico(F, d, face)
}

// --- its works -----------------------------------------------------------------------------

/** Laid out while the lake beside it is dug and the baths are finished: three years, a guess. */
const YEARS = 3

export function hortiWorks(F: Frame, d: Horti, _w: number, _l: number, face: THREE.Color) {
  const plots = plotsOf(d)
  yearly(F, YEARS, (S: Site, i) => {
    flat(S, d.shape, 0.08, RAW.earth, COL.earth, i ? plots.map((p) => p.ring) : [])
    if (!i)
      // The plots pegged out with cords.
      for (const { ring } of plots)
        ring.forEach((a, k) => cords(S, a, ring[(k + 1) % ring.length]))
    else
      // Dug over, and planted from the south on.
      plots.forEach((p, k) => {
        const share = Math.min(0.999, Math.max(0, (i === 1 ? 0.55 : 1.7) - k * 0.09))
        plot(S, p, k, 0, share)
      })
    portico(S, d, face, [0, 0.5, 0.999][i], [0, 0, 0.55][i])
    if (i === 2) {
      pool(S, d, face)
      works(S, d, face, 0.4)
    }
    clutter(S, () => {
      const [cu, cv] = d.cross.at
      for (let k = 0; k < 5 - i * 2; k++)
        heap(
          S.sub(cu - 14 + k * 7, cv - 1 + (k % 2) * 3),
          2.2,
          1.2,
          k % 2 ? SOIL : COL.lime,
          k,
        )
      for (let k = 0; k < 5; k++)
        stack(S.sub(-34 + (k % 2) * 3, -90 + k * 38, 0.1 * k), TRAVERTINE, 3, 2, k + i)
      cart(S.sub(-33, 30, 0.2), true, i)
      cart(S.sub(cu + 1, 14, 1.4), i < 2, i + 3)
      if (i < 2) shed(S.sub(cu + 14, cv, 0.1))
    })
  })
}
