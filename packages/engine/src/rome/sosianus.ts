/**
 * Gaius Sosius's temple of Apollo going up, year by year from 34 BCE: probably begun after
 * his victory in Judea and finished after the model's last year (Digital Augustan Rome).
 *
 * What it was built of, and how, is read from what is left of it:
 * - A "high, opus quadratum tufa masonry podium with an opus caementicium tufa core" (DAR),
 *   built over the temple before it: "a vari livelli di profondità sono inglobati gli avanzi
 *   delle fasi precedenti", under the rubble bed of the cella's floor (Soprintendenza
 *   Speciale di Roma, project 34). So the old platform is cut down and swallowed.
 * - "the foundations of the columnar front were carried out as individual spot foundations in
 *   ashlar masonry while the spaces in between were filled with concrete" (Zink 2012, n. 1,
 *   after Colini). They show in its south face, over the pit of Caesar's theatre.
 * - Marble "only in the pronaos for bases, shafts and capitals, while in the frieze, a marble
 *   revetment was attached to a travertine core"; tufa for the cella's walls; travertine for
 *   the half-columns on them, carved "in full detail"; and at the end "a homogenous plaster
 *   coating of the non-marble sections" (Grawehr 2022, p. 168).
 *
 * Guessed: how much stood in each year, the order of the work, and all of the yard, the
 * scaffold and the cranes; how much of the old temple was still up in the first year; that
 * the footings were travertine.
 */
import * as THREE from 'three/webgpu'
import { type Frame, pediment } from './architecture.ts'
import { ALWAYS, C, LIFT, type Pt, RAW, SKIN } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { beam, hoist, lag, rafters, scaffold, SITE_COLOURS as SITE } from './works.ts'
import { as, block, COL, flat, heap, pit, planks, shed, Site, stack } from './worksite.ts'

export interface Sosianus {
  podium: number
  column: number
  /** The platform before the porch, metres deep. */
  platform: number
}

type Rect = [number, number, number, number]

const YEARS = 8
/**
 * Its columns: how thick (the Palatine temple's "lower columnar diameter of 152 ± 2 cm", and
 * "identical" here: Zink 2012), how far in from the podium's edge, and how many across and
 * along; the last a guess, the porch's spacing carried on down the cella.
 */
const D = 1.52
const MARGIN = 1.29
const [ACROSS, ALONG] = [6, 10]
/** Rows of the porch, and the row its door wall stands on. */
const PORCH = 3
/** Courses in the height of the podium, and in that of a column. */
const [LOW, HIGH] = [9, 24]
/** The podium's outer walls, thick enough to carry the columns and the cella on them. */
const THICK = 2.65
const WALL = 1.25
const ENTABLATURE = 0.24
const PITCH = 2 / 9

/** The dark brown tufa the old temple's platform was faced in (Vitti 2010, §8), and its core. */
const OLD = new THREE.Color('#9A8468')
const OLD_CORE = new THREE.Color('#A79A80')
const TUFA = SITE.tufa
const TRAVERTINE = C.travertine
const STUCCO = new THREE.Color('#EFEAE0')

/** What stands in each year, 34 BCE the first: courses or shares of a part's height. */
const YEAR = {
  /** Courses of the podium's walls, on average, and lifts of concrete between them. */
  podium: [0, 5, 9, 9, 9, 9, 9, 9],
  fill: [0, 3, 8, 9, 9, 9, 9, 9],
  /** Courses of the cella's walls, and of the porch's columns from the back row forwards. */
  cella: [0, 0, 1, 8, 16, 24, 24, 24],
  porch: [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [9, 3, 0],
    [24, 15, 6],
    [24, 24, 24],
    [24, 24, 24],
    [24, 24, 24],
  ],
}

/** How high the ground lies round it, metres, on the Capitol's side and the river's. */
const ground = (u: number, v: number) => {
  const west = -0.3 * Math.min(1, Math.max(0, (u - 11) / 9))
  const north = -0.25 * Math.min(1, Math.max(0, (-20 - v) / 8))
  const east = 0.7 * Math.min(1, Math.max(0, (-13 - u) / 8))
  return u > 11 ? west : u < -13 ? east : north
}

/** Courses of `c` metres as the shader's measure has them (`RAW.ashlar`): under ground, stretched. */
const up = (z: number, c: number) => 2.5 + ((z < 0 ? z * 1.5 : z) / c + 60) * LIFT
const run = (a: number, c: number) => ((a + 60) * LIFT) / c

/** A piece of a wall of squared stone, in courses of `c`. */
function ashlar(
  F: Frame,
  [u0, u1, v0, v1]: Rect,
  z0: number,
  z1: number,
  c: number,
  col: THREE.Color,
  top = true,
) {
  if (z1 <= z0 + 1e-6) return
  // The scale changes at the ground.
  if (z0 < 0 && z1 > 0) {
    ashlar(F, [u0, u1, v0, v1], z0, 0, c, col, false)
    ashlar(F, [u0, u1, v0, v1], 0, z1, c, col, top)
    return
  }
  as(F, RAW.ashlar, () => {
    const face = (p: Pt, q: Pt, a: number, b: number) =>
      F.skinQuad(
        [...p, z0, run(a, c), up(z0, c), 0],
        [...q, z0, run(b, c), up(z0, c), 0],
        [...q, z1, run(b, c), up(z1, c), 0],
        [...p, z1, run(a, c), up(z1, c), 0],
        col,
      )
    face([u0, v1], [u1, v1], u0, u1)
    face([u0, v0], [u1, v0], u0, u1)
    face([u0, v0], [u0, v1], v0, v1)
    face([u1, v0], [u1, v1], v0, v1)
    if (!top) return
    const long = v1 - v0 > u1 - u0
    const at = (u: number, v: number) => {
      const [a, b] = long ? [v, u - u0] : [u, v - v0]
      return [u, v, z1, run(a, c), 2.5 + (b / 0.62) * LIFT, 0]
    }
    F.skinQuad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), col)
  })
}

/**
 * A wall going up along v (or u), its courses `n` on average, racked back to its ends as
 * walls are raised; `full` courses at most.
 */
function rising(
  F: Frame,
  [u0, u1, v0, v1]: Rect,
  z0: number,
  n: number,
  full: number,
  c: number,
  col: THREE.Color,
  seed: number,
  deep = z0,
) {
  if (n <= 0) return
  if (n >= full) return ashlar(F, [u0, u1, v0, v1], deep, z0 + full * c, c, col)
  const long = v1 - v0 > u1 - u0
  const [a0, a1] = long ? [v0, v1] : [u0, u1]
  const k = Math.max(1, Math.round((a1 - a0) / 2.4))
  for (let i = 0; i < k; i++) {
    const [a, b] = [a0 + ((a1 - a0) * i) / k, a0 + ((a1 - a0) * (i + 1)) / k]
    // Highest at its corners, which are laid first and lead the rest.
    const t = Math.abs((i + 0.5) / k - 0.5) * 2
    const m = Math.round(n - 1.5 + t * 2.4 + (lag(seed + i) - 0.5) * 1.2)
    const h = Math.min(full, Math.max(1, m))
    ashlar(F, long ? [u0, u1, a, b] : [a, b, v0, v1], deep, z0 + h * c, c, col)
  }
}

export function sosianus(
  F0: Frame,
  d: Sosianus,
  w: number,
  l: number,
  marble: THREE.Color,
) {
  const W = F0.b.works
  const b = F0.b
  const first = W?.from ?? 0
  /** Builds what stands from stage i to stage j, within the years being built now. */
  const during = (i: number, j: number, build: () => void) => {
    const [a, z] = [
      Math.max(first + i, W?.first ?? first),
      Math.min(first + j, W?.last ?? first),
    ]
    if (a > z) return
    b.dates = [a, z, 1, 0]
    b.rise = null
    build()
  }
  const works = b.works
  b.works = null
  const F = new Site(F0)
  const P = d.podium
  const H = d.column
  const [half, back, front] = [w / 2, -l / 2, l / 2]
  const s = (w - 2 * MARGIN) / (ACROSS - 1)
  const U = Array.from({ length: ACROSS }, (_, i) => -w / 2 + MARGIN + s * i)
  const V = Array.from({ length: ALONG }, (_, j) => front - d.platform - MARGIN - s * j)
  const site: Lines = {
    P,
    H,
    half,
    back,
    front,
    s,
    U,
    V,
    door: V[PORCH],
    rear: V[ALONG - 1],
    side: U[ACROSS - 1],
    marble,
    platform: d.platform,
  }
  for (let i = 0; i < YEARS; i++)
    during(i, i, () => {
      base(F, site, i)
      cella(F, site, i)
      porch(F, site, i)
      crown(F, site, i)
      b.occludes = false
      about(F, site, i)
      b.occludes = true
    })
  b.works = works
  b.fluted = false
  b.dates = ALWAYS
}

interface Lines {
  P: number
  H: number
  half: number
  back: number
  front: number
  /** How far apart its columns stand; their lines across and along. */
  s: number
  U: number[]
  V: number[]
  /** The outer faces of the cella: its door's wall, its back wall, and its sides. */
  door: number
  rear: number
  side: number
  marble: THREE.Color
  platform: number
}

/** The podium: its walls of tufa, the footings of the columns, and the concrete between. */
function base(F: Site, L: Lines, i: number) {
  const { P, half, back, front, U, V, door } = L
  const c = P / LOW
  const deep = -F.deep
  const n = YEAR.podium[i]
  const inner = half - THICK
  if (i < 2) old(F, L, i)
  // The south face under ground, bare over the theatre's pit: a pier of squared stone under
  // each column and concrete between them, brought up first of all.
  const foot = i ? 0 : c
  for (const [k, u] of U.entries()) {
    const r = k === 0 || k === U.length - 1 ? MARGIN : 1.05
    ashlar(F, [u - r, u + r, front - 5.4, front], deep, foot, c, TRAVERTINE)
    if (k) {
      const g = U[k - 1] + (k === 1 ? MARGIN : 1.05)
      const z = foot - (i ? 0 : 0.1 + lag(k) * 0.14)
      as(F, RAW.concrete, () =>
        F.skinQuad(
          [g, front - 0.22, deep, g, deep, 0],
          [u - r, front - 0.22, deep, u - r, deep, 0],
          [u - r, front - 0.22, z, u - r, z, 0],
          [g, front - 0.22, z, g, z, 0],
          SITE.core,
        ),
      )
      flat(F, corners([g, u - r, front - 5.4, front - 0.22]), z, RAW.concrete, SITE.core)
    }
  }
  if (!i) {
    // Behind them the ground opened for the rest, and the first of the west wall.
    flat(F, corners([-half, half, 12.6, front - 5.4]), 0.05, RAW.earth, COL.earth)
    rising(F, [half - THICK, half, -4, front - 5.4], 0, 2, LOW, c, TUFA, 3, deep)
    return
  }
  // The walls: back, flanks and front, the back leading.
  const walls: [Rect, number][] = [
    [[-half, half, back, back + THICK], n + 1.5],
    [[-half, -inner, back + THICK, front - 1.5], n],
    [[inner, half, back + THICK, front - 1.5], n + 0.6],
    [[-half, half, front - 1.5, front], n - 1.5],
  ]
  // Under ground they run to the footings of the front.
  ashlar(F, [-half, half, back, front - 5.4], deep, 0, c, TUFA, false)
  if (n >= LOW) {
    for (const [r] of walls) ashlar(F, r, 0, P, c, TUFA, false)
    if (i > 5) dressed(F, L, i)
  } else for (const [k, [r, m]] of walls.entries()) rising(F, r, 0, m, LOW, c, TUFA, k * 9)
  if (i === 7) flights(F, L)
  const full = YEAR.fill[i] >= LOW
  const level = (YEAR.fill[i] / LOW) * P
  // The footings of the porch's columns, and the wall under the cella's front.
  if (!full) {
    const top = Math.min(LOW, n + 1) * c
    for (const v of V.slice(0, PORCH))
      for (const [k, u] of U.entries())
        if (k && k < U.length - 1)
          ashlar(
            F,
            [u - 1.05, u + 1.05, v - 1.05, v + 1.05],
            level - 0.5,
            top,
            c,
            TRAVERTINE,
          )
    ashlar(F, [-inner, inner, door - 1.9, door + 0.7], level - 0.5, top, c, TRAVERTINE)
    // Lifts of concrete between them: the bays by the back cast highest.
    const rows = [back + THICK, -9, -2, door - 1.9, V[1] - 1, front - 1.5]
    for (let k = 0; k + 1 < rows.length; k++) {
      if (k === 3) continue
      const z = level + (k < 3 ? (2 - k) * 0.34 : -0.3 - (k - 4) * 0.3)
      flat(F, corners([-inner, inner, rows[k], rows[k + 1]]), z, RAW.concrete, COL.concrete)
      // Its edge toward the next bay, held by boards.
      if (k < 2)
        planks(
          F,
          [
            [-inner, rows[k + 1]],
            [inner, rows[k + 1]],
          ],
          z - 0.36,
          z + 0.1,
          k,
        )
    }
    flat(
      F,
      corners([-inner, inner, door + 0.7, V[1] - 1]),
      level - 0.2,
      RAW.concrete,
      COL.concrete,
    )
    if (n >= LOW) for (const [r] of walls) flatTop(F, r, P, c)
    return
  }
  // The floor: the rubble bed, then slabs over it, the porch paved last.
  const slabs = i < 5 ? door - 2 : i < 7 ? V[1] : front
  const from = i === 3 ? 0 : back
  if (from > back) flat(F, corners([-half, half, back, from]), P, RAW.concrete, COL.rubble)
  F.paved(-half, half, from, slabs, P, i > 5 ? L.marble : TRAVERTINE)
  if (slabs < front)
    flat(F, corners([-half, half, slabs, front]), P, RAW.concrete, COL.rubble)
}

const corners = ([u0, u1, v0, v1]: Rect): Pt[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
]

/** The top bed of a finished stretch of wall. */
const flatTop = (F: Frame, r: Rect, z: number, c: number) =>
  ashlar(F, r, z - 0.02, z, c, TUFA)

/** The mouldings at the podium's foot and head, the head's all round, the foot's last. */
function dressed(F: Site, L: Lines, i: number) {
  const { P, half, back, front } = L
  const course = (out: number, z0: number, z1: number) =>
    F.box(-half - out, half + out, back - out, front + out, z0, z1, TUFA, TUFA, true)
  course(0.13, P - 0.5, P - 0.32)
  course(0.27, P - 0.32, P - 0.05)
  if (i < 7) return
  course(0.26, 0, 0.42)
  course(0.13, 0.42, 0.62)
}

/** The two small flights, one on each side of the podium, up to the platform. */
function flights(F: Site, L: Lines) {
  const { P, half, front } = L
  const wide = 2
  const long = (Math.round(P / 0.3) * 0.36 * 2) / 3
  for (const e of [-1, 1]) {
    const u0 = e < 0 ? -half - wide : half
    F.steps(u0, u0 + wide, front - long, front, 0, P, '+v', TRAVERTINE)
  }
}

/** The temple before it, being pulled down from its front; then its core inside the new walls. */
function old(F: Site, L: Lines, i: number) {
  const { half } = L
  const [v0, v1] = [-12.5, 12.5]
  const c = 0.6
  if (i) {
    // What is left of its core, in the bays not yet cast.
    for (const [k, r] of (
      [
        [-6.4, -1.2, -8, -3.4],
        [-1.2, 4.6, -7, -2.6],
        [-5, 2.2, -1.4, 1.6],
      ] as Rect[]
    ).entries())
      ashlar(F, r, 0, 3.5 - k * 0.42, c, OLD_CORE)
    return
  }
  // In steps, the way the men take it down: whole at the back, gone at the front.
  const [nu, nv] = [6, 7]
  for (let j = 0; j < nv; j++)
    for (let k = 0; k < nu; k++) {
      const t = j / (nv - 1)
      const m = 11.8 - t * t * 11 - (k / nu) * 2.6 - (lag(j * 7 + k) - 0.5) * 2.4
      const h = Math.round(Math.max(0, Math.min(11.8, m))) * c
      if (h < 0.3) continue
      const [a, b] = [-half + (k * 2 * half) / nu, -half + ((k + 1) * 2 * half) / nu]
      const [e, g] = [v0 + (j * (v1 - v0)) / nv, v0 + ((j + 1) * (v1 - v0)) / nv]
      const edge = k === 0 || k === nu - 1 || j === 0
      ashlar(F, [a, b, e, g], 0, h, c, edge ? OLD : OLD_CORE)
    }
  // The back of its room still up, plastered within, its wall broken down in steps.
  const top = 7.1
  const S = F.on(0, 0, top)
  for (const [u0, u1, h] of [
    [-9.6, -7.4, 4.8],
    [-7.4, -5, 4.2],
    [-5, -2.6, 2.4],
    [-2.6, 0.2, 1.2],
  ])
    ashlar(S, [u0, u1, v0 + 0.6, v0 + 1.4], 0, h, c, OLD)
  for (const [a, b, h] of [
    [v0 + 1.4, -8.6, 4.2],
    [-8.6, -6.6, 3],
    [-6.6, -5.2, 1.2],
  ])
    ashlar(S, [-9.6, -8.8, a, b], 0, h, c, OLD)
  // Its column drums, let down and rolled aside, and stone thrown down at the foot.
  for (let k = 0; k < 5; k++) {
    const G = F.on(-4 + k * 2.6, 13.8 + (k % 2) * 0.5, 0, 0.3 + lag(k) * 0.8)
    drumDown(G, 0.72, 1.3, OLD)
  }
  heap(F.on(3.4, 8.4, 0.1), 2.6, 1, COL.rubble, 3)
  heap(F.on(-5.6, 10.6, 0.1), 2.2, 0.8, COL.rubble, 8)
}

/** A drum of a column lying on its side, its axis along u. */
function drumDown(F: Frame, r: number, long: number, col: THREE.Color) {
  const n = 12
  const p = (k: number, u: number) => {
    const a = (k / n) * Math.PI * 2
    return [u, Math.cos(a) * r, r + Math.sin(a) * r]
  }
  for (let k = 0; k < n; k++) {
    F.quad(p(k, -long / 2), p(k + 1, -long / 2), p(k + 1, long / 2), p(k, long / 2), col)
    for (const e of [-1, 1])
      F.tri([(e * long) / 2, 0, r], p(k, (e * long) / 2), p(k + 1, (e * long) / 2), col)
  }
}

/** How thick a shaft is at t of its height. */
const taper = (t: number) => (D / 2) * (1 - 0.16 * t)

/** A shaft standing `n` courses high, in drums as rough from the quarry; `half` on a wall. */
function shaft(
  F: Frame,
  u: number,
  v: number,
  P: number,
  H: number,
  n: number,
  col: THREE.Color,
  engaged: boolean,
) {
  const c = H / HIGH
  const [a0, a1, sides] = engaged
    ? [Math.PI - 0.25, Math.PI * 2 + 0.25, 7]
    : [0, Math.PI * 2, 12]
  const r = D / 2
  F.box(u - r * 1.3, u + r * 1.3, v - r * 1.3, v + r * 1.3, P, P + r * 0.4, col)
  if (n <= 0) return
  const each = engaged ? 2 : 3
  F.drum(u, v, r * 1.18, r * 1.06, P + r * 0.4, P + r * 0.9, sides, col, col, a0, a1, true)
  for (let k = 0; k < n; k += each) {
    const [z0, z1] = [k * c, Math.min(n, k + each) * c]
    // Each drum a finger narrower at its bed than its face, which is left to be worked.
    const [g, h] = [taper(z0 / H), taper(z1 / H)]
    const lo = P + Math.max(z0, r * 0.9)
    F.drum(u, v, g * 1.03, h * 1.03, lo, P + z1 - 0.05, sides, col, null, a0, a1, true)
    F.drum(
      u,
      v,
      h * 0.97,
      h * 0.97,
      P + z1 - 0.05,
      P + z1,
      sides,
      col,
      k + each >= n ? col : null,
      a0,
      a1,
      true,
    )
  }
}

/** The cella's walls with their half-columns, coursed up together. */
function cella(F: Site, L: Lines, i: number) {
  const n = YEAR.cella[i]
  if (!n) return
  const { P, H, door, rear, side, U, V, s } = L
  const c = H / HIGH
  const doorW = 5
  const doorH = H * 0.7
  const done = n >= HIGH
  const sides: [Rect, number][] = [
    [[-side, side, rear, rear + WALL], n + 0.8],
    [[-side, -side + WALL, rear + WALL, door], n],
    [[side - WALL, side, rear + WALL, door], n - (done ? 0 : 1.2)],
    [[-side + WALL, -doorW / 2, door - WALL, door], n - (done ? 0 : 1)],
    [[doorW / 2, side - WALL, door - WALL, door], n - (done ? 0 : 1)],
  ]
  for (const [k, [r, m]] of sides.entries())
    rising(F, r, P, done ? HIGH : m, HIGH, c, TUFA, k * 11 + 2)
  if (done) ashlar(F, [-doorW / 2, doorW / 2, door - WALL, door], P + doorH, P + H, c, TUFA)
  if (i === 7) {
    F.door(0, door, doorW, P, doorH, L.marble)
  }
  // Up to this line from the back it is plastered, in the last year.
  const white = i === 7 ? V[7] : -Infinity
  if (i === 7) {
    const t = 0.05
    F.box(-side - t, side + t, rear - t, rear, P, P + H, STUCCO, null)
    for (const e of [-1, 1]) {
      const [a, b] = e < 0 ? [-side - t, -side] : [side, side + t]
      F.box(a, b, rear, white, P, P + H, STUCCO, null)
      // From the top down.
      F.box(a, b, white, white + s, P + H * 0.45, P + H, STUCCO, null)
    }
  }
  // The half-columns of travertine: down each side, and across the back.
  const each = (
    R: Frame,
    u: number,
    v: number,
    whole: boolean,
    seed: number,
    white: boolean,
  ) => {
    const m = Math.min(HIGH, Math.max(1, Math.round(n - 1 + lag(seed) * 1.6)))
    const col = white ? STUCCO : TRAVERTINE
    if (!done || i < 5) return shaft(R, u, v, P, H, m, TRAVERTINE, !whole)
    F.b.fluted = i > 5
    R.column(u, v, D, P, H, 'corinthian', col, !whole)
    F.b.fluted = false
  }
  for (const e of [-1, 1]) {
    const R = F.sub(e * side, 0, (-e * Math.PI) / 2)
    for (let j = PORCH; j < ALONG; j++) {
      const v = V[j]
      if (j === PORCH || j === ALONG - 1) each(F, e * side, v, true, j + e, v < white + 0.1)
      else each(R, e * v, 0, false, j * 3 + e, v < white + 0.1)
    }
  }
  for (let k = 1; k < ACROSS - 1; k++) each(F, U[k], rear, false, k * 5, i === 7)
}

/** The porch's columns of marble, the back row first. */
function porch(F: Site, L: Lines, i: number) {
  const { P, H, U, V, marble } = L
  for (let j = 0; j < PORCH; j++) {
    const n = YEAR.porch[i][PORCH - 1 - j]
    if (i < 3) continue
    for (const [k, u] of U.entries()) {
      if (n >= HIGH) {
        // Its flutes are cut once it stands.
        F.b.fluted = i > 5
        F.column(u, V[j], D, P, H, 'corinthian', marble)
        F.b.fluted = false
        continue
      }
      const m = n ? Math.max(3, n + 3 * Math.round((lag(j * 7 + k) - 0.5) * 2)) : 0
      shaft(F, u, V[j], P, H, m, marble, false)
    }
  }
}

/** What lies on the columns: the entablature, the gables and the roof. */
function crown(F: Site, L: Lines, i: number) {
  if (i < 5) return
  const { P, H, V, rear, side, door, marble } = L
  const E = H * ENTABLATURE
  const z = P + H
  const [half, over] = [D * 0.44, E * 0.35]
  const [eu, eb, ef] = [side + half, rear - half, V[0] + half]
  const [a, f] = [E * 0.4, E * 0.33]
  const wide = 2 * half
  if (i === 5) {
    // The architrave, block by block from column to column, on the cella first.
    const beamAt = (r: Rect, col: THREE.Color) => block(F, col, ...r, z, z + a)
    for (const e of [-1, 1]) {
      for (let j = ALONG - 1; j > 1; j--) {
        if (e > 0 && j < 4) continue
        beamAt(
          [e * side - half, e * side + half, V[j] + 0.03, V[j - 1] - 0.03],
          j > PORCH ? TRAVERTINE : marble,
        )
      }
    }
    for (let k = 1; k < ACROSS; k++)
      beamAt(
        [
          L.U[k - 1] + (k === 1 ? half : 0.03),
          L.U[k] - (k === ACROSS - 1 ? half : 0.03),
          rear - half,
          rear + half,
        ],
        TRAVERTINE,
      )
    // The next course over the back.
    ashlar(F, [-eu, eu, eb, eb + wide], z + a, z + a + f, f / 2, TRAVERTINE)
    return
  }
  // Its ring, with its thickness, so that it reads as a wall from above.
  const ring = (r: number, z0: number, z1: number, col: THREE.Color) => {
    for (const [u0, u1, v0, v1] of [
      [-eu + r, eu - r, eb + r, eb + wide],
      [-eu + r, eu - r, ef - wide, ef - r],
      [-eu + r, -eu + wide, eb + wide, ef - wide],
      [eu - wide, eu - r, eb + wide, ef - wide],
    ])
      F.box(u0, u1, v0, v1, z0, z1, col)
  }
  ring(0.12, z, z + E - 0.03, TRAVERTINE)
  if (i === 6) {
    // The frieze's core of travertine, its marble facing hung as far as the cella's front.
    ring(0, z, z + a, TRAVERTINE)
    const S = E * 0.09
    for (const [u0, u1, v0, v1] of [
      [-eu - 0.03, eu + 0.03, ef - wide, ef + 0.03],
      [-eu - 0.03, -eu + 0.2, door - 4, ef - wide],
      [eu - 0.2, eu + 0.03, door + 2, ef - wide],
    ] as Rect[]) {
      F.box(u0, u1, v0, v1, z, z + a + f, marble)
      F.box(u0 - 0.12, u1 + 0.12, v0, v1 + 0.12, z + a - 0.12, z + a, marble, marble, true)
    }
    // The cornice, begun at the front.
    F.box(
      -eu - over * 0.4,
      eu + over * 0.4,
      ef - wide,
      ef + over * 0.4,
      z + a + f,
      z + a + f + S,
      marble,
    )
    F.box(
      -eu - over,
      eu + over,
      ef - wide,
      ef + over,
      z + a + f + S,
      z + E,
      marble,
      marble,
      true,
    )
    for (const e of [-1, 1])
      for (let j = 0; j < 4 - (e > 0 ? 1 : 0); j++) {
        const v = ef - wide - j * 2.6
        const [u0, u1] = e < 0 ? [-eu - over, -eu + wide] : [eu - wide, eu + over]
        F.box(u0, u1, v - 2.56, v, z + a + f + S, z + E, marble, marble, true)
      }
  } else
    F.entablature(-eu, eu, eb, ef, z, E, marble, over, true, {
      order: 'corinthian',
      u: [L.U[0], L.s],
      v: [V[0], L.s],
    })
  // The gables: the front whole, the back still in steps.
  const top = z + E
  const run = eu + over + 0.1
  const rise = run * PITCH
  const apex = top + rise
  const steps = i === 6 ? 5 : 0
  for (const [v, front] of [
    [ef - 0.7, true],
    [eb + 0.1, false],
  ] as const) {
    const [v0, v1] = [v, v + 0.6]
    const col = front ? marble.clone().multiplyScalar(i === 7 ? 0.62 : 0.94) : TRAVERTINE
    if (front || !steps) {
      const g = eu + 0.3
      const h = g * PITCH
      for (const q of [v0, v1]) F.tri([-g, q, top], [g, q, top], [0, q, top + h], col)
      for (const e of [-1, 1])
        F.quad([e * g, v0, top], [e * g, v1, top], [0, v1, top + h], [0, v0, top + h], col)
    } else
      for (let k = 0; k < 3; k++) {
        const g = eu * (1 - (k + 1.2) / steps)
        ashlar(F, [-g, g, v0, v1], top + k * 0.45, top + (k + 1) * 0.45, 0.45, TRAVERTINE)
      }
  }
  rafters(F, -run, run, eb - over * 0.8, ef - 0.8, top, apex)
  if (i < 7) {
    // Boards going down over the rafters, from the front.
    covering(F, run, 4.4, ef - 0.8, top - 0.02, rise, null)
    return
  }
  // The front's raking cornice and its figures; tiles as far as the cella's middle.
  for (const e of [-1, 1]) {
    const at = (u: number, v: number, dz: number) => [
      u,
      v,
      top + (1 - Math.abs(u) / run) * rise + dz,
    ]
    const [v0, v1] = [ef - 0.75, ef + over + 0.05]
    const [p, q] = [e * run, 0]
    F.quad(at(p, v1, -0.3), at(q, v1, -0.3), at(q, v1, 0.26), at(p, v1, 0.26), marble)
    F.quad(at(p, v0, 0), at(q, v0, 0), at(q, v0, 0.26), at(p, v0, 0.26), marble)
    F.quad(at(p, v0, 0.26), at(q, v0, 0.26), at(q, v1, 0.26), at(p, v1, 0.26), marble)
    F.quad(at(p, v0, -0.3), at(q, v0, -0.3), at(q, v1, -0.3), at(p, v1, -0.3), marble)
    F.quad(at(p, v0, -0.3), at(p, v1, -0.3), at(p, v1, 0.26), at(p, v0, 0.26), marble)
  }
  pediment(F, 'amazons', {
    eu: eu + over - 0.4,
    ef: ef - 0.1,
    z: top,
    apex,
    us: L.U,
    colFront: V[0],
    D,
    top: P + H,
    H,
    face: marble,
  })
  covering(F, run, -6, ef - 0.75, top + 0.02, rise, C.roofTemple)
  covering(F, run, -11.4, -6, top - 0.02, rise, null)
}

/** The roof's two slopes over v0–v1: tiled, or the boards the tiles are laid on. */
function covering(
  F: Frame,
  run: number,
  v0: number,
  v1: number,
  z: number,
  rise: number,
  tiles: THREE.Color | null,
) {
  const long = Math.hypot(run, rise)
  const look = F.b.look
  if (tiles) F.b.look = SKIN.roof * 10 + 0.45
  for (const e of [-1, 1]) {
    // The boards run along it, each row to its own length.
    const n = tiles ? 1 : 12
    for (let k = 0; k < n; k++) {
      const at = (t: number, v: number) => [
        e * run * (1 - t),
        v,
        z + rise * t,
        v - v0,
        long * (1 - t),
        long,
      ]
      const from = tiles ? v0 : v0 - (lag(k * 3 + e) - 0.2) * 2.6
      F.skinQuad(
        at(k / n, from),
        at(k / n, v1),
        at((k + 1) / n, v1),
        at((k + 1) / n, from),
        tiles ?? COL.plank[(k * 2 + (e > 0 ? 1 : 0)) % 3],
      )
    }
  }
  F.b.look = look
  if (tiles)
    F.box(
      -0.26,
      0.26,
      v0,
      v1,
      z + rise - 0.1,
      z + rise + 0.14,
      tiles.clone().multiplyScalar(0.94),
    )
}

/** The ground trodden bare round it and in its yards, as far as the walls of its neighbours. */
function trodden(F: Site, L: Lines) {
  const yards: Rect[] = [
    [-L.half, L.half, L.back, 13],
    [11, 18, -4, 11],
    [-17, -11, -13, 11],
    [-10, 5, -31, -20],
  ]
  const p = (u: number, v: number) => {
    const d = Math.min(
      ...yards.map(([a, b, e, g]) =>
        Math.hypot(Math.max(a - u, 0, u - b), Math.max(e - v, 0, v - g)),
      ),
    )
    // The Portico of Metellus's wall, and Bellona's.
    const walled = u > 10.4 + (v + 20) * 0.6 || u < -18.6
    return [u, v, ground(u, v) + 0.09, u, v, walled ? 0 : Math.max(0, 1 - d / 5)]
  }
  const step = 2.5
  const level = [0, 0, 1]
  as(F, RAW.ground, () => {
    for (let u = -20; u < 25; u += step)
      for (let v = -36; v < 16; v += step) {
        const q = [p(u, v), p(u + step, v), p(u + step, v + step), p(u, v + step)]
        if (q.every((e) => e[5] === 0)) continue
        F.tri(q[0], q[1], q[2], COL.white, [level, level, level])
        F.tri(q[0], q[2], q[3], COL.white, [level, level, level])
      }
  })
}

/** The scaffolds, the cranes and the yard: west of it, in the lane to the east, and behind. */
function about(F: Site, L: Lines, i: number) {
  const { P, half, back, side, marble, door } = L
  const on = (u: number, v: number, turn = 0) => F.sub(u, v, turn, ground(u, v) + 0.02)
  trodden(F, L)
  // Mortar: the lime pit, and the sand and rubble that go with it.
  if (i < 6) {
    // Clear of the stays of the crane, which reach over it in 30.
    if (i !== 4) pit(on(23.2, 10.2))
    heap(on(21, 3.2), 2.2, i < 3 ? 1.3 : 0.8, COL.pozzolana, 4)
  }
  if (i < 4) {
    heap(on(16.4, 1.6), 1.9, 1.1, COL.rubble, 8)
    heap(on(-15.2, -2.6), 2, 1.1, COL.rubble, 14)
  }
  if (i === 7) {
    // Marble dust and lime for the plaster.
    pit(on(23.2, 10.2))
    heap(on(20.4, 4.6), 1.6, 0.8, COL.white, 6)
  }
  // Tufa for the podium and the walls; what came off the old temple while it lasts.
  const tufa = [2, 5, 4, 5, 3, 0, 0, 0][i]
  for (let k = 0; k < tufa; k++)
    stack(
      on(-7.4 + (k % 3) * 5.4, -24.6 - Math.floor(k / 3) * 2.7, (lag(k + i) - 0.5) * 0.14),
      i ? TUFA : OLD,
      3,
      k < tufa - 1 ? 2 : 1,
      k * 5 + i,
    )
  if (!i)
    for (let k = 0; k < 3; k++) stack(on(-15.4, -12 + k * 4.4, Math.PI / 2), OLD, 2, 2, k)
  // Travertine and marble, set down where the west crane can reach them.
  if (i > 0 && i < 6)
    for (let k = 0; k < (i < 3 ? 1 : 2); k++)
      stack(on(15.4 + k * 0.4, -4.8 + k * 2.6, 0.5), TRAVERTINE, 2, 2, k + i * 3)
  if (i > 1 && i < 5)
    for (let k = 0; k < 6 - (i === 4 ? 2 : 0); k++) {
      const [u, v] = [12.6 + (k % 3) * 1.55, 8.4 + Math.floor(k / 3) * 2 + (k % 2) * 0.3]
      const S = on(u, v, lag(k) * 2)
      if (k === 4) drumDown(S, 0.74, 1.7, marble)
      else S.drum(0, 0, 0.75, 0.73, 0, 1.7, 14, marble, marble, 0, Math.PI * 2, true)
    }
  if (i === 3 || i === 4)
    for (let k = 0; k < 3; k++) {
      // Capitals roughed out: the bell and the block it is cut from.
      const S = on(-15 + (k % 2) * 0.5, 3.4 + k * 2.4, lag(k + 3) * 0.6)
      heap(S, 1.2, 0.08, COL.chips, k + 5)
      S.drum(0, 0, 0.6, 0.72, 0.05, 0.95, 12, marble, marble, 0, Math.PI * 2, true)
      S.box(-0.86, 0.86, -0.86, 0.86, 0.95, 1.5, marble, marble, true)
    }
  if (i === 5 || i === 6)
    for (let k = 0; k < 4 - (i - 5) * 2; k++) {
      // Blocks of the entablature on bearers, being squared.
      const S = on(
        14.6 + (k % 2) * 2.2,
        (i === 5 ? 5.4 : 10.6) + Math.floor(k / 2) * 4.4,
        0.08,
      )
      heap(S, 1.7, 0.08, COL.chips, k + 2)
      for (const e of [-1, 1]) S.box(-0.7, 0.7, e - 0.1, e + 0.1, 0, 0.2, SITE.timber)
      S.box(-0.6, 0.6, -1.8, 1.8, 0.2, 1.5, k ? marble : TRAVERTINE)
    }
  if (i > 3 && i < 7) {
    timbers(on(-5.2, -26.6, Math.PI / 2), 8, i)
    timbers(on(-5.2, -29.4, Math.PI / 2 + 0.05), 7, i + 4)
  }
  if (i > 5)
    for (let k = 0; k < (i === 6 ? 9 : 4); k++) {
      const S = on(-15.8 + (k % 3) * 1.4, -11 + Math.floor(k / 3) * 2.2, lag(k) * 0.1)
      S.box(-0.55, 0.55, -0.8, 0.8, 0, 0.9 + lag(k + 1) * 0.3, SITE.tiles)
    }
  shed(on(3.6, -27.4, Math.PI + 0.15))
  cart(on(-14.6, 9.4 - (i % 3), 0.1 + i * 0.03), i < 5, i)

  // The scaffolds: round the cella as it rises, before the columns, and last on the plaster.
  const face = (a: Pt, b: Pt, inward: Pt, reach: number) => ({ a, b, inward, reach })
  const out = half + 1.5
  if (i > 2) {
    const top = P + [0, 0, 0, 6.4, 11.6, 15.4, 18, 14.6][i]
    const [from, to] = i === 7 ? [-11, door + 1] : [back - 1.2, door + (i > 4 ? 10 : 0)]
    // The portico's wall leaves no room for poles by the north-west corner.
    const west = Math.max(from, -14)
    scaffold(
      F,
      [
        face([out, west], [out, to], [-1, 0], out - side),
        face([-out, from], [-out, to], [1, 0], out - side),
        ...(i < 7 ? [face([-out, back - 1.5], [9, back - 1.5], [0, 1], 2.9)] : []),
      ],
      0,
      top,
    )
    // Its gangways of planks.
    for (const [u0, u1, a, b] of [
      [half + 0.1, out, west, to],
      [-out, -half - 0.1, from, to],
    ])
      for (let k = 1; k < 3; k++) {
        const z = 1.5 * Math.floor((top - 1) / 1.5) - (k - 1) * 4.5
        if (z < P - 1) continue
        F.quad([u0, a, z], [u1, a, z], [u1, b, z], [u0, b, z], COL.plank[k])
      }
  }
  // Ladders, up to the podium and on.
  if (i && i < 7) {
    const h = i === 1 ? 3.6 : P + 0.8
    for (const e of [-0.28, 0.28])
      beam(F, [-half - 2.1, 13 + e, 0], [-half - 0.1, 13 + e, h], 0.09, SITE.pole)
    for (let k = 1; k < h / 0.45; k++) {
      const t = (k * 0.45) / h
      beam(
        F,
        [-half - 2.1 + 2 * t, 12.72, t * h],
        [-half - 2.1 + 2 * t, 13.28, t * h],
        0.06,
        SITE.pole,
      )
    }
  }
  // A crane in the yard; but for a year one standing in the cella, the only place that
  // reaches all the columns and what lies on them.
  if (i === 5)
    hoist(F, { foot: [0, -6.2], spread: [1, 0], head: [4.6, 5.6, P + 25] }, marble, P, 4.6)
  else if (i < 7) {
    const h = [11, 10.5, 12, 13.4, 20, 0, 30][i]
    const load = [OLD, TUFA, TRAVERTINE, marble, marble, marble, SITE.timber][i]
    const foot: Pt = i === 6 ? [16.4, 4.6] : [14.6, 4.6]
    hoist(F, { foot, spread: [0, 1], head: [9.2, 5.2, h] }, load, 0, 3, i < 4 ? 0.55 : 0.28)
  }
}
