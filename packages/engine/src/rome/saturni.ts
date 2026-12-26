/**
 * Plancus's temple of Saturn going up in place of the old one, year by year from 42 BCE.
 *
 * What it was built of is read from its podium, which still stands:
 * - "walls of travertine and peperino, with concrete filling", then "covered with marble
 *   facing" (Platner and Ashby, p. 464); the outer blocks are "massive, irregularly sized
 *   travertine", and inside is "a series of closed spaces, probably originally barrel- or
 *   groin-vaulted" (Gorski and Packer, pp. 232–233).
 * - Blocks of the old temple's platform, of cappellaccio tufa, were found inside it
 *   (Digitales Forum Romanum), so the new walls go up round what was left of it.
 * - The work lay idle for long, it is thought, while Plancus followed Antony, and was
 *   finished after he came over to Octavian in 32 (ibid.). The middle years stand still.
 *
 * Guessed: how much stood when the work stopped and in each year after; how many vaults
 * and where; the cella's stone; and the yard, its cranes and scaffolds.
 */
import type * as THREE from 'three/webgpu'
import { Frame, type Order } from './architecture.ts'
import { C, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import {
  corners,
  HIGH,
  mouth,
  type Raised,
  raiseCella,
  raiseCrown,
  raisePorch,
  ribs,
} from './raising.ts'
import { drumDown } from './sosianus.ts'
import {
  hoist,
  lag,
  type Rect,
  ringFaces,
  scaffold,
  SITE_COLOURS as SITE,
} from './works.ts'
import {
  ashlar,
  clutter,
  COL,
  dirt,
  during,
  flat,
  heap,
  pit,
  planks,
  rising,
  shed,
  type Site,
  stack,
} from './worksite.ts'

export interface Saturni {
  podium: number
  column: number
  order: Order
  front: number
  stairWidth: number
}

const YEARS = 13
/** The years as they are drawn: 42, 41, 40, the seven idle ones to 33, 32, 31, 30 BCE. */
const PHASES: [number, number][] = [
  [0, 0],
  [1, 1],
  [2, 2],
  [3, 9],
  [10, 10],
  [11, 11],
  [12, 12],
]
/** Courses in the podium's height, and how many stand in each phase, with the core's. */
const LOW = 13
const WALLS = [0, 4, 7, 7, 13, 13, 13]
const CORE = [0, 2.6, 5.4, 5.4, 13, 13, 13]
const THICK = 1.9
const TRAVERTINE = C.travertine
const TUFA = SITE.tufa
/** The cappellaccio of the old temple, and its plastered walls. */
const OLD = SITE.core

export function saturni(F: Frame, d: Saturni, w: number, l: number, marble: THREE.Color) {
  const P = d.podium
  const H = d.column
  const D = Frame.diameter(H, d.order)
  const [half, back, front] = [w / 2, -l / 2, l / 2]
  const flight = Math.min(l * 0.3, Frame.flight(P))
  const brow = front - flight
  // The finished temple's own lines (architecture.ts `temple`).
  const margin = D * 0.85
  const iw = w - 2 * margin
  const s = iw / (d.front - 1)
  const U = Array.from({ length: d.front }, (_, i) => -iw / 2 + s * i)
  const v0 = brow - margin
  const door = v0 - s * 2 - D * 0.9
  const side = (iw + D) / 2
  const rear = back + 0.3
  const n = Math.round((door - rear) / s)
  const R: Raised = {
    P,
    H,
    D,
    order: d.order,
    U,
    rows: [v0, v0 - s, v0 - 2 * s],
    side,
    door,
    rear,
    thick: 1.1,
    doorW: 4.4,
    doorH: H * 0.7,
    flanks: Array.from({ length: n }, (_, j) => door - ((door - rear) * (j + 1)) / n),
    behind: false,
    antae: 0,
    wall: TRAVERTINE,
    column: marble,
    top: marble,
    eu: side + 0.3,
    eb: rear,
    ef: v0 + D * 0.65,
    E: H * 0.24,
  }
  const L = {
    P,
    half,
    back,
    front,
    brow,
    marble,
    door,
    w,
    l,
    stair: (w * d.stairWidth) / 2,
  }
  for (const [i, [a, z]] of PHASES.entries())
    during(F, YEARS, a, z, (S) => {
      if (i < 3) old(S, L, i)
      base(S, L, i)
      if (i === 4) raiseCella(S, R, 5, 3)
      if (i > 4) raiseCella(S, R, i === 5 ? 19 : HIGH, 3)
      if (i > 4) raisePorch(S, R, i === 5 ? [5, 12, 19] : [HIGH, HIGH, HIGH])
      if (i === 6) raiseCrown(S, R, 'tiles', -4)
      clutter(S, () => {
        men(S, L, R, i)
        yard(S, L, i)
      })
    })
}

interface Lines {
  P: number
  half: number
  back: number
  front: number
  /** The podium's front, at the head of its stairs, and half their width. */
  brow: number
  stair: number
  marble: THREE.Color
  door: number
  w: number
  l: number
}

/** The old temple taken down from its front, and then what of its platform was left inside. */
function old(F: Site, L: Lines, i: number) {
  const { half, back, front } = L
  const c = 0.6
  const [a, b] = [-half + 2.2, half - 2.2]
  if (i) {
    for (const [k, [r, h]] of (
      [
        [[a, a + 4.6, back + 2.6, back + 10], 6],
        [[a + 4.6, 2, back + 2.6, back + 6], 5],
        [[4, b, -4, 3.5], 5],
        [[a, -3, 2, 8], 4],
      ] as [Rect, number][]
    ).entries())
      if (i === 1 || k < 2) ashlar(F, r, 0, (h + (i > 1 ? 3 : 0)) * c, c, OLD)
    return
  }
  // Its platform whole at the back, going in steps at the front; its three rooms half down.
  const top = 10 * c
  const [nu, nv] = [6, 9]
  for (let j = 0; j < nv; j++)
    for (let k = 0; k < nu; k++) {
      const t = (j + 0.5) / nv
      const h = t < 0.62 ? 10 : Math.round(10 - (t - 0.62) * 24 - lag(j * 5 + k) * 1.8)
      if (h <= 0) continue
      const at = (x: number, m: number, p: number, q: number) => p + ((q - p) * x) / m
      ashlar(
        F,
        [
          at(k, nu, -half, half),
          at(k + 1, nu, -half, half),
          at(j, nv, back, front),
          at(j + 1, nv, back, front),
        ],
        -F.deep,
        h * c,
        c,
        OLD,
      )
    }
  const S = F.on(0, 0, top)
  const [r0, r1] = [back + 1, back + 14]
  rising(S, [-half + 1, half - 1, r0, r0 + 0.8], 0, 9, 14, c, TUFA, 5)
  for (const [k, u] of [-half + 1, -half / 3 - 0.4, half / 3 - 0.4, half - 1.8].entries())
    rising(S, [u, u + 0.8, r0 + 0.8, r1], 0, 7 - k, 14, c, TUFA, 9 + k)
  // Two of its columns not yet down, and the drums of the rest.
  for (const [u, h] of [
    [-half + 2, 6.4],
    [-half + 8, 3.2],
  ])
    S.drum(u, back + 18, 0.64, 0.58, 0, h, 12, TUFA, TUFA)
  for (let k = 0; k < 4; k++)
    drumDown(
      F.on(half - 9 + k * 1.9, back + 18 + (k % 2) * 1.7, top, 0.2 * k),
      0.62,
      1.4,
      TUFA,
    )
}

/** The podium: its walls of travertine, the vaults inside, and the concrete round them. */
function base(F: Site, L: Lines, i: number) {
  if (!i) return
  const { P, half, back, front, brow, stair, marble, door } = L
  const c = P / LOW
  const deep = -F.deep
  const inner = half - THICK
  const n = WALLS[i]
  const level = CORE[i] * c
  const full = n >= LOW
  const walls: [Rect, number][] = [
    [[-half, half, back, back + THICK], n + 1],
    [[-half, -inner, back + THICK, brow - THICK], n],
    [[inner, half, back + THICK, brow - THICK], n + 0.4],
    [[-half, half, brow - THICK, brow], n - 1],
  ]
  if (full) {
    ashlar(F, [-half, half, back, brow], deep, P, c, TRAVERTINE, false)
    flat(F, corners([-half, half, back, brow]), P, RAW.concrete, COL.concrete)
    if (i > 4) F.paved(-half + 0.4, half - 0.4, back + 0.4, door, P + 0.02, TRAVERTINE)
  } else {
    for (const [k, [r, m]] of walls.entries())
      rising(F, r, 0, m, LOW, c, TRAVERTINE, k * 9 + (i > 1 ? 2 : 0), deep)
    // The wall that is to carry the cella's front, of peperino.
    ashlar(F, [-inner, inner, door - 1.2, door + 0.6], 0, (n - 0.5) * c, c, OLD)
    // Concrete between them in lifts, and the rooms left open in it for vaulting.
    const rooms: Rect[] = [
      [-5.6, -1.4, back + 6, door - 1.2],
      [1.4, 5.6, back + 6, door - 1.2],
    ]
    const cast: [Rect, number][] = [
      [[-inner, inner, back + THICK, back + 6], level + 0.5],
      [[-inner, -5.6, back + 6, door - 1.2], level],
      [[-1.4, 1.4, back + 6, door - 1.2], level],
      [[5.6, inner, back + 6, door - 1.2], level - 0.3],
      [[-inner, inner, door + 0.6, brow - THICK], level - 0.7],
    ]
    for (const [k, [r, z]] of cast.entries()) {
      F.box(r[0], r[1], r[2], r[3], 0, z - 0.02, COL.concrete)
      flat(F, corners(r), z, RAW.concrete, COL.concrete)
      if (k === 0)
        planks(
          F,
          [
            [-inner, r[3]],
            [inner, r[3]],
          ],
          z - 0.7,
          z + 0.25,
          i,
        )
    }
    for (const [k, r] of rooms.entries()) {
      flat(F, corners(r), 0.1, RAW.earth, COL.earth)
      if (i > 1)
        ribs(F, [r[0], r[1], r[2] + (k ? 5 : 0), r[3]], level - 1.4, i > 1 ? 1.9 : 1)
    }
    return
  }
  // Its stairs: concrete on a vault, then stone between their cheeks.
  const cheek = Math.min(1.6, L.w * 0.07)
  const cheeks = (z: number, col: THREE.Color) => {
    ashlar(F, [-half, -stair + cheek, brow, front], deep, z, c, col)
    ashlar(F, [stair - cheek, half, brow, front], deep, z, c, col)
  }
  const run = front - brow
  if (i < 6) {
    cheeks(i === 4 ? 6 * c : P - 0.45, TRAVERTINE)
    for (let k = 0; k < 4; k++)
      F.box(
        -stair + cheek,
        stair - cheek,
        brow,
        brow + (run * (4 - k)) / 4 - 0.3,
        k ? (P * k) / 4 - 0.4 : deep,
        (P * (k + 1)) / 4 - 0.4,
        SITE.core,
      )
    if (i === 4) for (const e of [-1, 1]) mouth(F, e * 7.4, front + 0.03, 2.4, 0, 2.4)
  } else {
    cheeks(P - 0.45, TRAVERTINE)
    F.steps(-stair + cheek, stair - cheek, brow, front, 0, P, '+v', TRAVERTINE)
    // Marble hung on it from the back forwards, with its foot and its crown.
    const course = (out: number, z0: number, z1: number) =>
      F.box(-half - out, half + out, back - out, -3, z0, z1, marble, marble, true)
    course(0.26, deep, 0.42)
    course(0.13, 0.42, 0.62)
    course(0.05, 0.62, P - 0.5)
    course(0.13, P - 0.5, P - 0.32)
    course(0.27, P - 0.32, P - 0.02)
  }
}

/** Its cranes and scaffolds; none while the work lay idle. */
function men(F: Site, L: Lines, R: Raised, i: number) {
  const { P, half, back, front, brow } = L
  if (i === 0) {
    hoist(
      F,
      { foot: [half + 6, -4], spread: [0, 1], head: [half - 4, -4, 17] },
      TUFA,
      0,
      5,
      0.3,
    )
    scaffold(F, ringFaces([-half, half, back, 0], 1.2, [false, true, false, false]), 0, 12)
  }
  if (i === 1 || i === 2) {
    hoist(
      F,
      { foot: [half + 5.6, 2], spread: [0, 1], head: [half - 0.8, 2, 10 + i * 2] },
      TRAVERTINE,
      0,
      3.6,
      0.3,
    )
    if (i === 2)
      scaffold(
        F,
        ringFaces([-half, half, back, brow], 1.2, [false, true, false, true]),
        0,
        5.6,
      )
  }
  if (i === 3) {
    // A few poles nobody took down.
    scaffold(
      F,
      ringFaces([-half, half, back, -8], 1.2, [false, true, false, false]),
      0,
      5.6,
    )
  }
  if (i === 4 || i === 5) {
    const top = P + (i === 4 ? 4 : R.H)
    scaffold(
      F,
      ringFaces([-half, half, back, R.door], 1.3, [true, true, false, true]),
      0,
      top,
    )
    hoist(
      F,
      {
        foot: [-3, front + 5 + (i - 4) * 3],
        spread: [1, 0],
        head: [-3, brow - 1.6, P + 9 + (i - 4) * 5],
      },
      L.marble,
      0,
      5,
      0.18,
    )
    if (i === 5)
      hoist(
        F,
        { foot: [2, -8], spread: [0, 1], head: [9.6, -8, P + R.H + 3] },
        TRAVERTINE,
        P,
        5,
        0.2,
      )
  }
  if (i === 6) {
    scaffold(
      F,
      ringFaces([-half, half, -3, brow], 1.3, [true, true, false, false]),
      0,
      P + 0.8,
    )
    scaffold(
      F,
      [{ a: [-half, brow + 1.4], b: [half, brow + 1.4], inward: [0, -1], reach: 1.2 }],
      P - 0.4,
      P + R.H + R.E,
    )
    hoist(
      F,
      {
        foot: [half + 6, brow - 4],
        spread: [0, 1],
        head: [half - 1.6, brow - 4, P + R.H + R.E + 4],
      },
      C.roofTemple,
      0,
      5,
      0.2,
    )
  }
}

/** Its yard before the front, at the corner of the Forum. */
function yard(F: Site, L: Lines, i: number) {
  const { front, half } = L
  const at = (u: number, v: number, turn = 0) => F.sub(u, front + v, turn)
  if (i === 0) return void heap(at(-half + 4, 3), 2.4, 1.2, COL.rubble, 3)
  dirt(F, [-half - 1, half + 1, front - (i < 4 ? 10 : 0), front + 8], 4)
  if (i === 3) {
    // Blocks waiting for the work to be taken up again, and the heaps washed low.
    for (let k = 0; k < 4; k++)
      stack(at(-8 + k * 5.4, 2 + (k % 2) * 3, lag(k) * 0.2), TRAVERTINE, 3, 1 + (k % 2), k)
    heap(at(-6, -5), 2.6, 0.7, COL.rubble, 4)
    heap(at(2, -5.6), 2.3, 0.6, COL.pozzolana, 7)
    return
  }
  if (i < 5) {
    heap(at(-9, 2.6), 1.9, 1.2, COL.pozzolana, i)
    heap(at(-5, 3), 1.7, 1.1, COL.rubble, i + 4)
    pit(at(6, 5.4))
  }
  if (i < 3) {
    shed(at(-7, -5.4))
    for (let k = 0; k < 3; k++)
      stack(at(1 + k * 4.4, -4.6 + (k % 2) * 1.8, lag(k) * 0.2), TRAVERTINE, 3, 2, k + i)
    return
  }
  const col = i === 4 ? TRAVERTINE : L.marble
  for (let k = 0; k < 3; k++)
    stack(
      at(-9 + k * 4.4, i === 4 ? 6 : 2.6 + (k % 2) * 2.6, lag(k + i) * 0.2),
      col,
      2,
      2,
      k,
    )
  if (i === 5)
    for (let k = 0; k < 4; k++) drumDown(at(6 + (k % 2) * 2, 1.6 + k * 1.4), 0.6, 1.4, col)
  timbers(at(9.5, 5, 0.1), 7, i)
  cart(at(3.6, 6.4, 0.5), true, i)
  if (i === 6) heap(at(6.6, 2.4), 1.5, 0.8, COL.chips, 9)
}
