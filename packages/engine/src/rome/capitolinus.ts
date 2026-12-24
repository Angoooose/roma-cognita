/**
 * Catulus's temple of Jupiter on the Capitol going up over the ruin of the one burnt in
 * 83 BCE, year by year from 81 to 70 BCE, and the work still on it from its dedication in 69
 * to 62. The finished temple is architecture.ts's `temple`, whose lines these follow.
 *
 * What is known of it, or argued from what is left:
 * - It went up on the old platform (Tacitus, Hist. 3.72; Dionysius 4.61.4): walls of tufa
 *   lengthwise and across like a honeycomb, "i cui spazi erano colmati da argilla e blocchi
 *   di cappellaccio" (Musei Capitolini, Il Muro Romano), laid out here as on Arata's plan
 *   (2010, fig. 12), its eleven lowest courses even and those over them not.
 * - Of the concrete in the platform two patches are of Sulla's time, by their chemistry,
 *   both under the right-hand side of the porch; the layer over the tufa is Domitian's
 *   (Kaderka and Tucci 2021, p. 175, after Danti and Marra 2014). The five uneven upper
 *   courses may be Sulla's too, the platform raised (Il Muro Romano): others doubt it.
 *   Here the first years relay those courses and cast those patches.
 * - Its columns stood too wide apart for stone to span, so that beams of timber lay on them
 *   (Vitruvius 3.3.5, naming this temple), in pairs with air between (4.7.4).
 * - Three rooms side by side with party walls between, and a wall closing the back
 *   (Dionysius 4.61.4).
 * - Its roof was "framed with a prop-and-lintel roof", posts on beams, not trusses (Ulrich
 *   2007, quoted by Kaderka and Tucci, p. 166; others give it trusses).
 * - It had tiles of bronze, which Catulus gilded (Pliny, NH 33.57).
 * - Sulla brought columns from the temple of Zeus at Athens for the Capitol's temples
 *   (Pliny, NH 36.45); the coins show plainer ones, so here some lie in the yard, unused.
 *
 * Guessed: how much stood in each year, and the order of it; the stone of its columns and
 * walls; the roof's framing; the cranes, scaffolds and yard, and what was left to finish.
 */
import * as THREE from 'three/webgpu'
import { Frame, PART, pediment } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { covering, drumDown } from './sosianus.ts'
import {
  beam,
  hoist,
  lag,
  rafters,
  type Rect,
  ringFaces,
  scaffold,
  SITE_COLOURS as SITE,
} from './works.ts'
import {
  ashlar,
  clutter,
  COL,
  flat,
  heap,
  pit,
  planks,
  rising,
  shed,
  type Site,
  stack,
  trodden,
  yearly,
} from './worksite.ts'

export interface Capitolinus {
  podium: number
  column: number
  /** How far apart the porch's rows stand. */
  porchGap: number
}

/** The years drawn, 81 BCE the first, and the last before the dedication. */
const YEARS = 12

/** The old platform's grey-brown tufa, and what the fire left of its walls. */
const CAPPELLACCIO = new THREE.Color('#A39782')
/** Broken roof tiles, sooty. */
const TILES = new THREE.Color('#A87E68')
const SCORCHED = new THREE.Color('#857A6C')
const TUFA = SITE.tufa
const BRONZE = new THREE.Color('#8C6E4C')
const MARBLE = new THREE.Color('#E9E4D8')

/** The platform's walls (Arata 2010, fig. 12): the outer ones, and the hollows between the inner. */
const HOLLOWS_U: Pt[] = [
  [-20.1, -16.4],
  [-12.5, -8],
  [-4, 4],
  [8, 12.5],
  [16.4, 20.1],
]
const HOLLOWS_V: Pt[] = [
  [-24.1, -11.8],
  [-7.9, 6.1],
  [10.5, 21.5],
]
/**
 * The two patches of concrete of Sulla's time, under the right of the porch as one faces it
 * (Kaderka and Tucci 2021, fig. 3, S1 and S2); their size is a guess.
 */
const PATCHES: Rect[] = [
  [-16.9, -12.1, 3, 7.4],
  [-16.9, -12.1, 11.4, 15.6],
]
/** The old platform stripped of its burnt floor, as a share of the new one's height. */
const STRIPPED = 0.8

/** Courses in the height of a column or wall. */
const HIGH = 24
const WALL = 1.3
const PITCH = 2 / 9

/** What stands in each year, 81 BCE the first. */
const YEAR = {
  /** How far forward the platform's upper courses are relaid, from its back: bays. */
  laid: [0, 1, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3],
  /** Courses of the rooms' walls, on average. */
  walls: [0, 0, 0, 3, 9, 16, 24, 24, 24, 24, 24, 24],
}
/** The year in which the first column is begun, and how many years each row waits for the one behind. */
const [FIRST_COLUMN, WAIT] = [3.2, 0.62]
/** How long a column takes, years. */
const EACH = 1.3

interface Lines {
  P: number
  H: number
  E: number
  D: number
  half: number
  back: number
  front: number
  /** The head of the steps. */
  brow: number
  /** The columns' lines across, and along from the front. */
  U: number[]
  V: number[]
  /** The rooms: their outer faces, and their front. */
  side: number
  door: number
  rear: number
  /** The walls between the rooms, and each door's middle and width. */
  party: number
  doors: Pt
  /** The entablature's outer faces, and the roof's run and rise. */
  eu: number
  eb: number
  ef: number
  run: number
  rise: number
}

export function capitolinus(F0: Frame, d: Capitolinus, w: number, l: number) {
  const [P, H] = [d.podium, d.column]
  // The finished temple's own lines (architecture.ts `temple`).
  const D = Frame.diameter(H, 'tuscan')
  const margin = D * 0.85
  const brow = l / 2 - Frame.flight(P)
  const iw = w - 2 * margin
  const s = iw / 5
  const colFront = brow - margin
  const gap = (colFront + l / 2 - margin) / 6
  const side = (iw - s * 0.9) / 2
  const E = H * 0.24
  const eu = iw / 2 + D * 0.65
  const L: Lines = {
    P,
    H,
    E,
    D,
    half: w / 2,
    back: -l / 2,
    front: l / 2,
    brow,
    U: Array.from({ length: 6 }, (_, i) => -iw / 2 + s * i),
    V: Array.from({ length: 6 }, (_, j) => colFront - gap * j),
    side,
    door: colFront - Math.max(2 * gap, s * 2 + D * 1.2),
    rear: -l / 2 + 0.3,
    party: side / 3,
    doors: [(side * 2) / 3, Math.min(side * 2 * 0.35, H * 0.7 * 0.48)],
    eu,
    eb: -l / 2 + 0.3,
    ef: colFront + D * 0.65,
    run: eu + 0.45,
    rise: (eu + 0.45) * PITCH,
  }
  const { face } = F0.b
  if (F0.b.works?.finishing)
    return yearly(F0, 7, (S, i) => clutter(S, () => finishing(S, L, i)))
  yearly(F0, YEARS, (S, i) => {
    platform(S, L, i, face)
    if (i) {
      rooms(S, L, i, face)
      columns(S, L, i, face)
      beams(S, L, i, face)
      roof(S, L, i, face)
    } else ruin(S, L)
    altar(S, L, face)
    clutter(S, () => {
      yard(S, L, i)
      hoists(S, L, i)
    })
  })
}

const corners = ([u0, u1, v0, v1]: Rect): Pt[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
]

/** The great altar before the steps, in use all through (Platner & Ashby, p. 298). */
function altar(F: Site, L: Lines, face: THREE.Color) {
  const v = L.front + 12
  F.box(-4.3, 4.3, v - 1.8, v + 1.8, -F.deep, 0.4, face)
  F.box(-4, 4, v - 1.5, v + 1.5, 0.4, 1.5, face)
  F.box(-4.15, 4.15, v - 1.65, v + 1.65, 1.3, 1.6, face)
}

// --- the platform --------------------------------------------------------------------------

/** The bays the platform is relaid in, from the back forwards: over a row of hollows each. */
const baysOf = (L: Lines) => [L.back, -9.85, 8.3, L.brow]

function platform(F: Site, L: Lines, i: number, face: THREE.Color) {
  const { P, half, back, brow } = L
  const deep = -F.deep
  const old = P * STRIPPED
  // Its sides: eleven even courses, then deeper uneven ones.
  const even = 0.3 * 11
  ashlar(F, [-half, half, back, brow], deep, even, 0.3, CAPPELLACCIO, false)
  const done = i > 3
  const laid = YEAR.laid[i]
  const bays = baysOf(L)
  const top = i ? old : P
  ashlar(F, [-half, half, back, brow], even, done ? P : top, 0.4, CAPPELLACCIO, false)
  if (!done) {
    const fresh = Math.max(0, laid - 1)
    if (fresh) ashlar(F, [-half, half, back, bays[fresh]], old, P, 0.45, CAPPELLACCIO)
    honeycomb(F, L, bays[fresh], top, HOLLOWS_V.slice(fresh))
    // The bay being relaid: its blocks two courses deep, thinning out towards the front.
    if (laid) {
      const [a, b] = [bays[fresh], bays[laid]]
      const [n, m] = [18, 6]
      for (let k = 0; k < n; k++)
        for (let j = 0; j < m; j++) {
          const h = Math.round(2.7 - (j / m) * 2.6 + (lag(k * 5 + j * 3 + i) - 0.5) * 1.2)
          if (h < 1) continue
          const [u, v] = [-half + (k * 2 * half) / n, a + ((b - a) * j) / m]
          const r: Rect = [u, u + (2 * half) / n, v, v + (b - a) / m]
          if (PATCHES.some((q) => q[0] < r[1] && q[1] > r[0] && q[2] < r[3] && q[3] > r[2]))
            continue
          ashlar(
            F,
            r,
            top - 0.36,
            old + (Math.min(2, h) * (P - old)) / 2,
            0.45,
            CAPPELLACCIO,
          )
        }
    }
  }
  if (i) patches(F, P, old, i)
  // Slabs over it: the rooms' floors first, the porch's last.
  const paved = i < 8 ? back : i < 10 ? L.door : brow
  if (done) {
    if (paved > back) F.paved(-half, half, back, paved, P, C.travertine)
    if (paved < brow) ashlar(F, [-half, half, paved, brow], P - 0.01, P, 0.45, CAPPELLACCIO)
  }
  if (i > 9) {
    const course = (out: number, z0: number, z1: number) =>
      F.box(-half - out, half + out, back - out, brow, z0, z1, face, face, true)
    course(0.13, P - 0.5, P - 0.32)
    course(0.27, P - 0.32, P)
    if (i > 10) {
      course(0.26, deep, 0.42)
      course(0.13, 0.42, 0.62)
      course(0.03, 0.62, P - 0.5)
    }
  }
  steps(F, L, i, face)
}

/** The old walls' heads from v0 to the brow, and between them the clay and broken tufa. */
function honeycomb(F: Site, L: Lines, v0: number, z: number, rows: Pt[]) {
  const bed = (r: Rect) => ashlar(F, r, z - 0.01, z, 0.45, CAPPELLACCIO)
  let v = v0
  for (const [j, [a, b]] of rows.entries()) {
    bed([-L.half, L.half, v, a])
    let u = -L.half
    for (const [k, [c, e]] of HOLLOWS_U.entries()) {
      bed([u, c, a, b])
      const ring = corners([c, e, a, b])
      flat(F, ring, z - 0.35, RAW.earth, (j + k) % 3 ? COL.rubble : COL.earth)
      for (let q = 0; q < 4; q++) {
        const [x, y] = [ring[q], ring[(q + 1) % 4]]
        F.quad([...x, z - 0.35], [...y, z - 0.35], [...y, z], [...x, z], CAPPELLACCIO)
      }
      u = e
    }
    bed([u, L.half, a, b])
    v = b
  }
  bed([-L.half, L.half, v, L.brow])
}

/** The concrete of Sulla's time: dug out, cast between boards, then level with the floor. */
function patches(F: Site, P: number, old: number, i: number) {
  if (i > 9) return
  for (const [k, r] of PATCHES.entries()) {
    const ring = corners(r)
    if (i === 1) {
      flat(F, ring, old + 0.02, RAW.earth, COL.pit)
      heap(F.on(r[0] - 2.6, (r[2] + r[3]) / 2, old), 1.7, 0.8, CAPPELLACCIO, k + 3)
    } else if (i > 3) flat(F, ring, P + 0.015, RAW.concrete, COL.concrete)
    else {
      flat(F, ring, P - (i === 2 ? 0.4 - k * 0.2 : 0), RAW.concrete, COL.concrete)
      planks(F, [...ring, ring[0]], old, P + 0.12, k)
    }
  }
}

/** The old steps, a ramp of timber up them for the stone, and the new steps laid at the end. */
function steps(F: Site, L: Lines, i: number, face: THREE.Color) {
  const { P, half, brow, front } = L
  const old = i ? P * STRIPPED : P
  const deep = -F.deep
  const fresh = i > 9 ? half : i === 9 ? 0 : -half
  if (fresh > -half) {
    F.box(-half, -half + 1.6, brow, front, deep, P - 0.45, face)
    if (i > 9) F.box(half - 1.6, half, brow, front, deep, P - 0.45, face)
    F.steps(-half + 1.6, i > 9 ? half - 1.6 : fresh, brow, front, 0, P, '+v', face)
  }
  if (i > 9) return
  F.steps(fresh, half, brow, brow + Frame.flight(old), 0, old, '+v', CAPPELLACCIO)
  if (!i) return
  // The ramp: boards on beams, from the yard up to the floor.
  const [a, b] = [9, 13.5]
  const far = front + 7
  const n = 22
  for (let k = 0; k < n; k++) {
    const at = (t: number) => [
      brow - 0.6 + (far - brow + 0.6) * t,
      (P + 0.12) * (1 - t) + 0.1,
    ]
    const [[v0, z0], [v1, z1]] = [at(k / n), at((k + 0.96) / n)]
    F.quad([a, v0, z0], [b, v0, z0], [b, v1, z1], [a, v1, z1], COL.plank[k % 3])
  }
  for (const u of [a, b]) {
    beam(F, [u, brow - 0.6, P], [u, far, 0], 0.26, SITE.timber)
    for (const t of [0.3, 0.55, 0.78]) {
      const v = brow + (far - brow) * t
      beam(F, [u, v, 0], [u, v, P * (1 - t)], 0.2, SITE.pole)
    }
  }
}

/** What the fire left: stumps of the rooms' walls and of columns, charred beams and tiles. */
function ruin(F: Site, L: Lines) {
  const { P, side, party, rear, door, D, U, V } = L
  const walls: [Rect, number][] = [
    [[-side, side, rear, rear + WALL], 7],
    [[-side, -side + WALL, rear + WALL, door], 5],
    [[side - WALL, side, rear + WALL, door], 3],
    [[-party - 0.6, -party + 0.6, rear + WALL, door], 4],
    [[party - 0.6, party + 0.6, rear + WALL, -8], 3],
    [[-side + WALL, -side + 5, door - WALL, door], 3],
    [[-party - 3, -party + 3, door - WALL, door], 4],
  ]
  for (const [k, [r, n]] of walls.entries())
    rising(F, r, P, n, HIGH, 0.5, SCORCHED, k * 13 + 4)
  for (const [j, v] of V.entries())
    for (const [k, u] of U.entries()) {
      if (j > 2 && k && k < 5) continue
      const h = lag(j * 11 + k * 3)
      if (h < 0.45) continue
      F.drum(u, v, D * 0.45, D * 0.43, P, P + h * 2.2, 10, SCORCHED, CAPPELLACCIO)
    }
  clutter(F, () => {
    // Beams fallen across the rooms, and the roof's tiles raked into heaps.
    for (let k = 0; k < 16; k++) {
      const [u, v] = [(lag(k * 3 + 1) - 0.5) * 38, -28 + lag(k * 7) * 48]
      const a = lag(k * 5 + 2) * Math.PI
      const r = 2 + lag(k) * 3
      const [x, y] = [Math.cos(a) * r, Math.sin(a) * r]
      beam(
        F,
        [u - x, v - y, P + 0.2],
        [u + x, v + y, P + 0.3 + lag(k * 9) * 1.4],
        0.42,
        SITE.charred,
      )
    }
    for (const [k, [u, v, r]] of [
      [-13, -20, 4.2],
      [1, -14, 5],
      [13.5, -21, 3.6],
      [-14, -5, 3.4],
      [12, -4, 4],
      [-6, 12, 3.4],
      [17, 14, 3],
    ].entries())
      heap(F.on(u, v, P), r, r * 0.36, k % 2 ? SITE.rubble : TILES, k + 2)
  })
}

// --- the walls and columns ------------------------------------------------------------------

/** The three rooms: the wall that closes the back from side to side, two party walls, three doors. */
function rooms(F: Site, L: Lines, i: number, face: THREE.Color) {
  const n = YEAR.walls[i]
  if (!n) return
  const { P, H, side, party, rear, door, U, D } = L
  const c = H / HIGH
  const done = n >= HIGH
  const far = U[5] + D / 2
  const doorH = H * 0.7
  const [mid, wide] = L.doors
  const walls: [Rect, number][] = [
    [[-far, far, rear, rear + WALL], n + 2],
    [[-side, -side + WALL, rear + WALL, door], n + 0.5],
    [[side - WALL, side, rear + WALL, door], n - (done ? 0 : 1)],
    [[-party - 0.6, -party + 0.6, rear + WALL, door - WALL], n],
    [[party - 0.6, party + 0.6, rear + WALL, door - WALL], n - (done ? 0 : 1.4)],
  ]
  // The front, between its doors.
  const gaps = [-mid, 0, mid].map((u) => [u - wide / 2, u + wide / 2])
  const edges = [-side + WALL, ...gaps.flat(), side - WALL]
  for (let k = 0; k < edges.length; k += 2)
    walls.push([[edges[k], edges[k + 1], door - WALL, door], n - (done ? 0 : 1.8)])
  for (const [k, [r, m]] of walls.entries())
    rising(F, r, P, done ? HIGH : m, HIGH, c, TUFA, k * 11 + 5)
  if (!done) {
    // Each door's lintel, propped until the wall is over it.
    if (n * c > doorH - 1.5)
      for (const [a, b] of gaps)
        for (const u of [a + 0.3, b - 0.3])
          beam(
            F,
            [u, door - WALL / 2, P],
            [u, door - WALL / 2, P + doorH],
            0.24,
            SITE.timber,
          )
    return
  }
  for (const [a, b] of gaps) ashlar(F, [a, b, door - WALL, door], P + doorH, P + H, c, TUFA)
  // Plastered at the end, from the back forwards.
  const white = i < 9 ? null : i === 9 ? -20 : i === 10 ? -6 : door
  if (white === null) return
  const t = 0.05
  F.box(-far - t, far + t, rear - t, rear + WALL + t, P, P + H, face, null)
  for (const e of [-1, 1]) {
    const [a, b] = e < 0 ? [-side - t, -side] : [side, side + t]
    F.box(a, b, rear + WALL, white, P, P + H, face, null)
  }
  if (i < 11) return
  F.box(-side - t, side + t, door, door + t, P + doorH, P + H, face, null)
  for (let k = 0; k < edges.length; k += 2)
    F.box(
      k ? edges[k] : -side - t,
      k === edges.length - 2 ? side + t : edges[k + 1],
      door,
      door + t,
      P,
      P + doorH,
      face,
      null,
    )
  for (const u of [-mid, 0, mid]) F.door(u, door + t, wide, P, doorH, face)
}

/** The columns, from the back forwards, drum on drum; fluted and stuccoed once they stand. */
function columns(F: Site, L: Lines, i: number, face: THREE.Color) {
  const { P, H, D, U, V } = L
  const c = H / HIGH
  for (const [j, v] of V.entries())
    for (const [k, u] of U.entries()) {
      if (j > 2 && k && k < 5) continue
      const begun = FIRST_COLUMN + (5 - j) * WAIT + (lag(j * 7 + k) - 0.5) * 0.5
      const n = Math.min(HIGH, Math.floor(((i - begun) / EACH) * HIGH))
      // Its plinth, laid the year before.
      if (i < 4 || i < begun - 1) continue
      if (n >= HIGH) {
        F.b.fluted = i > 9 || (i === 9 && j > 2)
        F.column(u, v, D, P, H, 'tuscan', i > 8 ? face : C.travertine)
        F.b.fluted = false
        continue
      }
      const r = D / 2
      F.box(
        u - r * 1.25,
        u + r * 1.25,
        v - r * 1.25,
        v + r * 1.25,
        P,
        P + r * 0.5,
        C.travertine,
      )
      if (n <= 0) continue
      const lo = r * 0.5
      const each = 3
      for (let q = 0; q < n; q += each) {
        const [z0, z1] = [Math.max(lo, q * c), Math.max(lo, Math.min(HIGH, q + each) * c)]
        const at = (z: number) => r * (1 - 0.16 * (z / H))
        const last = q + each >= n
        // Each drum's bed drawn in a finger from its face.
        F.drum(
          u,
          v,
          at(z0) * 1.03,
          at(z1) * 1.03,
          P + z0,
          P + z1 - 0.06,
          14,
          C.travertine,
          C.travertine,
          0,
          Math.PI * 2,
          true,
        )
        if (!last)
          F.drum(
            u,
            v,
            at(z1) * 0.95,
            at(z1) * 0.95,
            P + z1 - 0.06,
            P + z1,
            14,
            C.travertine,
            null,
            0,
            Math.PI * 2,
            true,
          )
      }
    }
}

/** The timbers on the columns: pairs of beams side by side with air between (Vitruvius 4.7.4). */
function beams(F: Site, L: Lines, i: number, face: THREE.Color) {
  if (i < 7) return
  const { P, H, E, U, V, eu, ef, eb, side, party, rear, door, D } = L
  const z = P + H
  if (i > 9) {
    // Boarded over and faced, as the finished temple's.
    F.entablature(-eu, eu, eb, ef, z, E, face, E * 0.35, false)
    return
  }
  const deep = E * 0.42
  const pair = (p: Pt, q: Pt, z0: number, seed: number) => {
    const across = Math.abs(p[1] - q[1]) < 0.01
    for (const e of [-1, 1]) {
      const col = COL.plank[Math.floor(lag(seed + e) * 3)]
      const [a, b] = [e * 0.42 - 0.36, e * 0.42 + 0.36]
      if (across)
        F.box(p[0] + 0.02, q[0] - 0.02, p[1] + a, p[1] + b, z0, z0 + deep, col, col, true)
      else
        F.box(p[0] + a, p[0] + b, p[1] + 0.02, q[1] - 0.02, z0, z0 + deep, col, col, true)
    }
  }
  // Down the flanks, and in to the back wall; in the first year only from the back.
  const rows = i === 7 ? 3 : 0
  for (const e of [0, 5]) {
    pair([U[e], rear], [U[e], V[5]], z, e)
    for (let j = 5; j > (e ? rows : Math.max(0, rows - 1)); j--)
      pair([U[e], V[j]], [U[e], V[j - 1]], z, j * 5 + e)
  }
  // Plates on the rooms' walls.
  for (const u of [-side + WALL / 2, -party, party, side - WALL / 2])
    pair([u, rear], [u, door], z, u)
  pair([-side, door - WALL / 2], [side, door - WALL / 2], z, 3)
  pair([-eu, rear + WALL / 2], [eu, rear + WALL / 2], z, 9)
  if (i < 8) return
  // Across the porch's rows, and on from the rooms' walls out over them.
  for (let j = 0; j < 3; j++)
    for (let k = 0; k < 5; k++) pair([U[k], V[j]], [U[k + 1], V[j]], z, j * 7 + k)
  // The next course: beams crossing from wall to wall, their ends out over the flanks.
  const n = 19
  for (let k = 0; k <= n; k++) {
    const v = eb + 0.4 + ((ef - eb - 0.8) * k) / n
    if (i === 8 && k > 14) continue
    F.box(
      -eu,
      eu,
      v - 0.2,
      v + 0.2,
      z + deep,
      z + deep + 0.55,
      SITE.timber,
      SITE.timber,
      true,
    )
  }
  for (const u of [-eu + D * 0.4, eu - D * 0.4])
    F.box(u - 0.3, u + 0.3, eb, i === 8 ? 10 : ef, z + deep + 0.55, z + E, SITE.timber)
}

/** The roof: its frame on posts over the walls and columns, boards, bronze tiles, the gilding. */
function roof(F: Site, L: Lines, i: number, face: THREE.Color) {
  if (i < 8) return
  const { P, H, E, D, U, V, eb, ef, eu, run, rise, party, side } = L
  const z = P + H + E
  const [v0, v1] = [eb - 0.45, ef + 0.45]
  const apex = z + rise
  // Its frame, hidden once it is tiled.
  if (i < 10) {
    const framed = i === 8 ? 2 : v1
    rafters(F, -run, run, v0, framed, z, apex)
    // Purlins along it over the walls and the columns' lines, on posts.
    for (const e of [-1, 1])
      for (const u of [party, (party + side) / 2, side]) {
        const h = rise * (1 - u / run) - 0.45
        beam(F, [e * u, v0 + 0.3, z + h], [e * u, framed - 0.3, z + h], 0.3, SITE.timber)
        for (let v = v0 + 1; v < framed; v += 5.6)
          beam(F, [e * u, v, z], [e * u, v, z + h], 0.26, SITE.timber)
      }
    // The gables' framing, which may be the old wooden "eagles" that held them up (Tacitus 3.71).
    for (const v of i === 8 ? [v0 + 0.5] : [v0 + 0.5, v1 - 0.8])
      for (let k = -6; k <= 6; k++) {
        const u = (k / 7) * run
        beam(
          F,
          [u, v, z],
          [u, v, z + rise * (1 - Math.abs(u) / run) - 0.2],
          0.24,
          SITE.timber,
        )
      }
    if (i === 9) {
      covering(F, run, -14, v1, z - 0.02, rise, null)
      covering(F, run, v0, -14, z + 0.02, rise, BRONZE)
    }
    return
  }
  // Tiled whole; the gilding comes on from the front.
  const gilt = i === 10 ? 11 : -9
  covering(F, run, gilt, v1, z, rise, PART.gilt)
  covering(F, run, v0, gilt, z, rise, BRONZE)
  for (const [v, out] of [
    [v0, -1],
    [v1, 1],
  ]) {
    const w = v - out * 0.35
    F.tri([-run + 0.3, w, z], [run - 0.3, w, z], [0, w, apex - 0.25], face)
    for (const e of [-1, 1]) {
      const at = (u: number, dv: number, dz: number) => [
        e * u,
        v - out * dv,
        z + rise * (1 - u / run) + dz,
      ]
      F.quad(at(run, 0, -0.35), at(0, 0, -0.35), at(0, 0, 0.26), at(run, 0, 0.26), face)
      F.quad(at(run, 0.4, 0), at(0, 0.4, 0), at(0, 0.4, 0.26), at(run, 0.4, 0.26), face)
      F.quad(at(run, 0, 0.26), at(0, 0, 0.26), at(0, 0.4, 0.26), at(run, 0.4, 0.26), face)
    }
  }
  if (i > 10)
    pediment(F, 'jupiter', {
      eu,
      ef,
      z,
      apex,
      us: U,
      colFront: V[0],
      D,
      top: P + H,
      H,
      face,
    })
}

// --- the men at work -------------------------------------------------------------------------

/** The cranes and scaffolds. */
function hoists(F: Site, L: Lines, i: number) {
  const { P, H, E, half, side, door, rear, V, eu } = L
  const top = P + H + E
  // One on the ground by the west flank, moved forwards with the work.
  if (i > 2 && i < 11) {
    const v = [0, 0, 0, -20, -16, -10, -4, 2, 6, 10, 14][i]
    hoist(
      F,
      {
        foot: [half + 5.5, v],
        spread: [0, 1],
        head: [i < 8 ? side - 1 : L.run + 1.6, v, top + 4],
      },
      TUFA,
      0,
      5 + (i % 3) * 2,
      0.5,
    )
  }
  // One on the platform itself, in the porch, for its inner rows.
  if (i > 3 && i < 8) {
    const v = [0, 0, 0, 0, 20.5, 20.5, 21, 21][i]
    hoist(
      F,
      { foot: [0, v], spread: [1, 0], head: [0, v - (i < 6 ? 14 : 9.5), top + 1] },
      C.travertine,
      P,
      5,
      0.24,
    )
  }
  // Poles round the rooms' walls on the platform, and later before the porch's front.
  const poles = Math.min(P + H + 1, P + (YEAR.walls[i] / HIGH) * H + 2.6)
  if (i > 3 && i < 9)
    scaffold(
      F,
      ringFaces([-side, side, rear + WALL, door], 1.6, [true, true, i > 5, false]),
      P,
      poles,
    )
  if (i === 9 || i === 10)
    scaffold(
      F,
      [{ a: [-eu, V[0] + 1.75], b: [eu, V[0] + 1.75], inward: [0, -1], reach: 0.9 }],
      P,
      top + 1.4,
    )
}

/** The ground worn, and what lies about on it: stone west, timber and metal east. */
function yard(F: Site, L: Lines, i: number) {
  const { half, back, front, D } = L
  trodden(F, [-55, 55, back - 1, front + 12], 4, (u, v) => {
    const out = Math.max(0, Math.abs(u) - (v > 12 ? 34 : 50))
    return Math.max(out, v - front - 7)
  })
  const west = half + 15
  const east = -half - 12
  // Olympian Zeus's columns, brought from Athens: fluted marble, never set up here.
  if (i > 0 && i < 9)
    for (const [k, [u, v]] of [
      [47, -24],
      [47.6, -18],
      [47, -12],
      [47.4, -6],
    ].entries()) {
      if (i < 2 && k > 1) continue
      for (const dv of [-1, 1])
        F.box(
          u - 3.4,
          u + 3.4,
          v + dv * 0.5 - 0.12,
          v + dv * 0.5 + 0.12,
          0,
          0.2,
          SITE.timber,
        )
      const G = F.on(u, v, 0.2, (lag(k) - 0.5) * 0.1)
      drumDown(G, 0.92, 6.4, MARBLE)
      if (k % 2) drumDown(F.on(u - 5.2, v + 0.4, 0, 0.3), 0.92, 1.8, MARBLE)
    }
  // The ruin carted off.
  if (i < 2) {
    for (const [k, [u, v]] of [
      [-34, -20],
      [-38, -9],
      [-33, 2],
    ].entries())
      heap(F.sub(u, v), 4.2 - i, 1.9 - i * 0.6, k === 1 ? TILES : SITE.rubble, k + 5)
    cart(F.sub(-39, 9, 0.5), true, 3)
    cart(F.sub(-44, -2, -0.6), false, 5)
    for (let k = 0; k < 6; k++)
      beam(F, [-47 + k * 0.6, -22, 0.3], [-46 + k * 0.5, -15, 0.35], 0.4, SITE.charred)
  }
  // Lime, pozzolana and broken tufa for the concrete and mortar.
  if (i > 0 && i < 8) {
    pit(F.sub(west + 6, 6, Math.PI / 2))
    heap(F.sub(west, 14), 3, i < 4 ? 1.9 : 1, COL.pozzolana, 4)
    if (i < 4) heap(F.sub(west - 6, 16), 3, 1.7, COL.rubble, 9)
    if (i < 4) heap(F.sub(-34, 10), 3.2, 1.8, COL.rubble, 12)
  }
  shed(F.sub(-49, 12, -Math.PI / 2))
  // Tufa for the walls, by the ramp and along the flank.
  if (i > 1 && i < 7)
    for (const [k, [u, v]] of [
      [west - 6, -27],
      [west - 6, -23.4],
      [east + 5, -25],
      [east + 5, -21],
      [19, front + 4.2],
    ].entries())
      if (lag(k + i) > 0.2)
        stack(F.sub(u, v), TUFA, 4, 1 + Math.floor(lag(k * 3 + i) * 3), k + i)
  // Drums for the columns, and their capitals roughed out.
  if (i > 2 && i < 8)
    for (let k = 0; k < 9 - Math.max(0, i - 4) * 2; k++) {
      const G = F.sub(-34 - (k % 3) * 3.4, -14 + Math.floor(k / 3) * 3.6)
      if (k % 4 === 3) drumDown(G, D / 2, 1.6, C.travertine)
      else
        G.drum(
          0,
          0,
          D / 2,
          D / 2,
          0,
          1.6,
          14,
          C.travertine,
          C.travertine,
          0,
          Math.PI * 2,
          true,
        )
    }
  // Great timbers seasoning for the beams and the roof.
  if (i > 3 && i < 10)
    for (const [k, [u, v]] of [
      [-46, -22],
      [-43, -22],
      [-46, -9],
      [-43, -9],
    ].entries())
      if (i < 9 || k < 2) timbers(F.sub(u, v), 10.5, k + i)
  // Bronze tiles in rows, and the founders' shed.
  if (i > 6) {
    for (let k = 0; k < (i < 9 ? 6 : 4); k++)
      F.box(
        -36 + (k % 3) * 2,
        -34.6 + (k % 3) * 2,
        1 + Math.floor(k / 3) * 2.2,
        2.6 + Math.floor(k / 3) * 2.2,
        0,
        0.9,
        i > 9 && k < 2 ? PART.gilt : BRONZE,
      )
    shed(F.sub(-34, 8, Math.PI))
  }
  if (i > 3) cart(F.sub(-38, 14, 0.7), i % 2 === 0, i)
}

/** From 68 to 62, what "many parts … but half finished" (Dio 37.44) might have been: a guess. */
function finishing(F: Site, L: Lines, i: number) {
  const { P, H, half, U, D, V } = L
  const e = i < 3 ? 1 : -1
  // Poles along one flank at a time, a few bays of it, moving forwards.
  const j = [4, 3, 2, 4, 3, 2, 1][i]
  const u = e * (U[5] + D / 2 + 0.9)
  const [a, b] = [V[Math.min(5, j + 1)] - 1.5, V[j - 1] + 1.5]
  scaffold(F, [{ a: [u, a], b: [u, b], inward: [-e, 0], reach: 0.8 }], P, P + H + 0.4)
  // The last of the stone and bronze by it.
  const m = (a + b) / 2
  stack(F.sub(e * (half + 5), m, Math.PI / 2), C.travertine, 3, i < 5 ? 2 : 1, i)
  for (let k = 0; k < 3; k++)
    F.box(
      e * (half + 8) + k * 1.7,
      e * (half + 8) + k * 1.7 + 1.3,
      m - 6,
      m - 4.6,
      0,
      0.7,
      k ? BRONZE : PART.gilt,
    )
  if (i < 6) shed(F.sub(e * (half + 11), m + 5, (e * Math.PI) / 2))
  cart(F.sub(e * (half + 6), m + 9, 0.4 * e), false, i)
}
