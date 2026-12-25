/**
 * The Curia Julia going up, year by year from 44 BCE, on the lines of the finished hall
 * (monuments.ts `curia`).
 *
 * What is known of its building is mostly when: Caesar was given the work in 44 (Dio 44.5),
 * "noch nicht weit fortgeschritten" when he was killed that March (Digitales Forum Romanum,
 * Curia); the triumvirs took it up in 42 (Dio 47.19.1) and Octavian dedicated it in 29 (Dio
 * 51.22.1). Of its fabric only foundations are left, under the later hall. So its first year is
 * trenches and footings, its second stands idle, and the walls go up slowly after that.
 *
 * Guessed: how high it stood in each year; that its walls were squared tufa, plastered at the
 * end, as those of the shops of Caesar's forum behind it are of tufa; its roof's timbers; and the
 * yard, the cranes and the scaffolds.
 */
import type * as THREE from 'three/webgpu'
import { Frame, type Order } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { corners } from './raising.ts'
import { covering } from './sosianus.ts'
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
  cubes,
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

export interface CuriaIulia {
  h: number
  podium: number
  porch: { columns: number; order: Order; depth: number; over: number }
}

const YEARS = 15
/** The years as they are drawn: 44; 43; 42–41; 40–39; 38–37; 36–35; 34; 33; 32; 31; 30 BCE. */
const PHASES: [number, number][] = [
  [0, 0],
  [1, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [8, 9],
  [10, 10],
  [11, 11],
  [12, 12],
  [13, 13],
  [14, 14],
]
/** Courses in the height of its walls, and how many stand in each phase. */
const HIGH = 36
const WALLS = [0, 0, 2, 8, 17, 27, HIGH, HIGH, HIGH, HIGH]
const T = 1.4
const TUFA = SITE.tufa
/** The door, and the three windows over it (monuments.ts `curia`, its `coin`). */
const [DOOR, DOOR_H] = [1.8, 5.8]
const LIGHTS = [-3.1, 0, 3.1]
const LIGHT = 1.1

interface Lines {
  d: CuriaIulia
  half: number
  back: number
  /** The hall's front wall, and the edge of its porch. */
  front: number
  edge: number
  l: number
  face: THREE.Color
}

/** `finished` builds the hall as it was dedicated. */
export function curiaIulia(
  F: Frame,
  d: CuriaIulia,
  w: number,
  l: number,
  face: THREE.Color,
  finished: (S: Frame) => void,
) {
  const edge = l / 2 - Frame.flight(d.podium)
  const L: Lines = {
    d,
    half: w / 2,
    back: -l / 2,
    front: edge - d.porch.depth,
    edge,
    l,
    face,
  }
  for (const [i, [a, z]] of PHASES.entries())
    during(F, YEARS, a, z, (S) => {
      if (i === 10) finished(S)
      else if (i < 2) footings(S, L)
      else {
        floor(S, L, i)
        walls(S, L, i)
        roof(S, L, i)
        if (i === 9) porch(S, L)
      }
      clutter(S, () => {
        men(S, L, i)
        yard(S, L, i)
      })
    })
}

/** The trenches, and as much of the footings as Caesar's men had laid. */
function footings(F: Site, L: Lines) {
  const { half, back, front, edge } = L
  const deep = -F.deep
  flat(F, corners([-half - 1, half + 1, back - 1, edge + 1]), 0.06, RAW.earth, COL.earth)
  const trench: Rect[] = [
    [-half - 0.6, half + 0.6, back - 0.6, back + 2],
    [-half - 0.6, -half + 2, back + 2, front - 2],
    [half - 2, half + 0.6, back + 2, front - 2],
    [-half - 0.6, half + 0.6, front - 2, front + 0.6],
  ]
  for (const r of trench) flat(F, corners(r), 0.1, RAW.earth, COL.pit)
  // Laid along the back and the right side first; concrete still in its boards on the left.
  rising(F, [-half, half, back, back + T + 0.3], 0, 2, 3, 0.5, TUFA, 3, deep)
  rising(F, [half - T - 0.3, half, back + T + 0.3, front], 0, 1.5, 3, 0.5, TUFA, 6, deep)
  const to = back + 11
  F.box(-half, -half + T + 0.3, back + T + 0.3, to, deep, 0.35, COL.concrete)
  const box: Pt[] = [
    [-half + T + 0.36, back + T + 0.3],
    [-half + T + 0.36, to + 0.05],
    [-half - 0.06, to + 0.05],
  ]
  planks(F, box, 0, 0.6, 4)
  // Lines strung for what is not begun.
  for (const [p, q] of [
    [
      [-half, to + 1],
      [-half, front],
    ],
    [
      [-half, front],
      [half, front],
    ],
  ]) {
    for (const [u, v] of [p, q]) beam(F, [u, v, 0], [u, v, 0.9], 0.1, SITE.pole)
    beam(F, [...p, 0.75], [...q, 0.75], 0.05, SITE.rope)
  }
}

/** Its podium, and inside it the ground made up and at the end its floor. */
function floor(F: Site, L: Lines, i: number) {
  const { d, half, back, front, edge, face } = L
  const P = d.podium
  const c = P / 3
  const pw = half + d.porch.over
  const deep = -F.deep
  ashlar(F, [-half, half, back, front], deep, P, c, C.travertine, false)
  if (i === 2) {
    // Rubble and earth tipped in between the walls.
    flat(F, corners([-half, half, back, front]), P - 0.5, RAW.earth, COL.earth)
  } else
    flat(
      F,
      corners([-half, half, back, front]),
      P,
      i > 6 ? RAW.concrete : RAW.earth,
      i > 6 ? COL.concrete : COL.earth,
    )
  if (i < 6) {
    F.box(-pw + 1, pw - 1, front, front + 1.4, deep, 0.5, COL.rubble)
    return
  }
  ashlar(F, [-pw, pw, front, edge], deep, P, c, C.travertine)
  if (i > 7) F.steps(-half * 0.6, half * 0.6, edge, L.l / 2, 0, P, '+v', face)
}

/** Its walls, racked back to their corners, with the door and the windows left in the front. */
function walls(F: Site, L: Lines, i: number) {
  const { d, half, back, front, face } = L
  const P = d.podium
  const c = d.h / HIGH
  const n = WALLS[i]
  const done = n >= HIGH
  const plastered = i === 9
  const col = plastered ? face : TUFA
  const put = (r: Rect, m: number, k: number) => {
    if (plastered) F.box(r[0], r[1], r[2], r[3], P, P + d.h, col)
    else rising(F, r, P - (i === 2 ? 0.5 : 0), m, HIGH, c, col, k)
  }
  put([-half, half, back, back + T], done ? n : n + 1.4, 1)
  put([-half, -half + T, back + T, front - T], n, 8)
  put([half - T, half, back + T, front - T], done ? n : n + 0.5, 15)
  // The front in pieces round its openings, up to where it stands.
  const top = P + n * c
  const [z0, z1] = [P + d.h * 0.52, P + d.h * 0.8]
  const piece = (u0: number, u1: number, a: number, b: number) => {
    const step = done ? 0 : Math.round(lag(u0 * 3 + i) * 2.4) * c
    const e = Math.min(b, top - step)
    if (e <= a) return
    if (plastered) F.box(u0, u1, front - T, front, a, e, col)
    else ashlar(F, [u0, u1, front - T, front], a, e, c, col)
  }
  const m = 3
  for (const e of [-1, 1])
    for (let k = 0; k < m; k++) {
      const [a, b] = [k, k + 1].map((x) => 4.2 + ((half - 4.2) * x) / m)
      piece(Math.min(e * a, e * b), Math.max(e * a, e * b), P, P + d.h)
    }
  for (const e of [-1, 1])
    piece(Math.min(e * DOOR, e * 4.2), Math.max(e * DOOR, e * 4.2), P, P + DOOR_H)
  piece(-4.2, 4.2, P + DOOR_H, z0)
  for (const [a, b] of [
    [-2, -1.1],
    [1.1, 2],
  ])
    piece(a, b, z0, z1)
  piece(-4.2, 4.2, z1, P + d.h)
  // Props in the openings while the wall over them is green.
  if (i > 3 && i < 8) {
    for (const u of [-DOOR + 0.3, DOOR - 0.3])
      beam(F, [u, front - T / 2, P], [u, front - T / 2, P + DOOR_H], 0.2, SITE.timber)
    if (i > 4)
      for (const u of LIGHTS)
        for (const e of [-1, 1])
          beam(
            F,
            [u + e * (LIGHT - 0.15), front - T / 2, z0],
            [u + e * (LIGHT - 0.15), front - T / 2, Math.min(z1, top)],
            0.16,
            SITE.timber,
          )
  }
  if (i > 7) {
    F.door(0, front, DOOR * 2, P, DOOR_H, face)
    // A cornice of stone round the head of the walls.
    F.box(
      -half - 0.6,
      half + 0.6,
      front - T,
      front + 0.6,
      P + d.h - 0.4,
      P + d.h,
      face,
      face,
      true,
    )
    for (const e of [-1, 1])
      F.box(
        e < 0 ? -half - 0.6 : half - T,
        e < 0 ? -half + T : half + 0.6,
        back,
        front - T,
        P + d.h - 0.4,
        P + d.h,
        face,
        face,
        true,
      )
  }
}

/** Its trusses across a span no column breaks, boarded and tiled from the back. */
function roof(F: Site, L: Lines, i: number) {
  if (i < 7) return
  const { d, half, back, front } = L
  const z = d.podium + d.h
  const run = half + 0.6
  const rise = run * (2 / 9)
  const last = i === 7 ? (back + front) / 2 : front + 0.4
  rafters(F, -run, run, back - 0.4, last, z, z + rise)
  // King posts and struts under the ridge.
  for (let v = back + 1.5; v < last - 1; v += 3) {
    beam(F, [0, v, z], [0, v, z + rise - 0.4], 0.24, SITE.timber)
    for (const e of [-1, 1])
      beam(F, [0, v, z + 0.3], [e * run * 0.45, v, z + rise * 0.5], 0.18, SITE.timber)
  }
  const gable = (v: number) => {
    for (const e of [0, -T * 0.6])
      F.tri(
        [-half, v + e, z],
        [half, v + e, z],
        [0, v + e, z + half * (2 / 9)],
        i > 8 ? L.face : TUFA,
      )
  }
  gable(back + T * 0.6)
  if (i === 7) return
  gable(front)
  const to = i === 8 ? back + 9 : front + 0.4
  covering(F, run, back - 0.4, to, z + 0.02, rise, C.roof)
  if (i === 8) covering(F, run, to + 2.6, front - 3, z - 0.02, rise, null)
}

/** The porch in its last year but one: its columns up, the beams over two of its bays. */
function porch(F: Site, L: Lines) {
  const { d, half, front, edge, face } = L
  const { columns: n, order, depth, over } = d.porch
  const pw = half + over
  const h = d.h * 0.37
  const D = Frame.diameter(h, order)
  const at = (k: number) => -pw + D + ((pw - D) * 2 * k) / (n - 1)
  const v = front + depth - D
  for (let k = 0; k < n; k++)
    if (k < n - 1) F.column(at(k), v, D, d.podium, h, order, face)
    else F.drum(at(k), v, D / 2, D * 0.46, d.podium, d.podium + h * 0.4, 12, face)
  const z = d.podium + h
  F.box(at(0) - D * 0.6, at(1), v - D * 0.6, v + D * 0.6, z, z + 0.7, face, face, true)
  F.box(at(0) - D * 0.6, at(0) + D * 0.6, front, v - D * 0.6, z, z + 0.7, face, face, true)
  F.box(at(1) + 0.05, at(2), v - D * 0.6, v + D * 0.6, z, z + 0.7, face, face, true)
  void edge
}

/** Its cranes and scaffolds; none in the year nobody built. */
function men(F: Site, L: Lines, i: number) {
  const { d, half, back, front, edge } = L
  const P = d.podium
  if (i === 1) return
  const n = i < 10 ? WALLS[i] : HIGH
  const top = P + (n / HIGH) * d.h
  if (i === 0) {
    hoist(F, { foot: [3, -4], spread: [0, 1], head: [half - 1.4, -4, 8] }, TUFA, 0, 4, 0.3)
    return
  }
  const ring: Rect = [-half, half, back, front]
  if (i > 2 && i < 9)
    scaffold(F, ringFaces(ring, 1.3, [true, true, true, true]), 0, top + 1.4)
  if (i === 9) {
    scaffold(F, ringFaces(ring, 1.3, [true, true, false, false]), 0, P + d.h * 0.7)
  }
  if (i > 3 && i < 8) {
    // Poles inside as well, up both sides.
    const inside: Rect = [-half + T + 1.3, half - T - 1.3, back + T, front - T]
    scaffold(
      F,
      ringFaces(inside, 0, [true, true, false, false]).map((f) => ({
        ...f,
        inward: [-f.inward[0], 0] as Pt,
        reach: 1.2,
      })),
      P,
      Math.min(top, P + d.h) - 0.5,
    )
  }
  if (i < 9)
    hoist(
      F,
      {
        foot: [half + 6, 5],
        spread: [0, 1],
        head: [half - 0.7, 5, top + (i > 6 ? 8 : 5)],
      },
      i > 6 ? SITE.timber : TUFA,
      0,
      4,
      0.12,
    )
  if (i === 9)
    hoist(
      F,
      { foot: [9, edge + 6], spread: [1, 0], head: [10, edge - 1, 14] },
      L.face,
      0,
      3.6,
      0.2,
    )
  if (i === 10)
    scaffold(
      F,
      [{ a: [-half, front + 1.2], b: [-4.6, front + 1.2], inward: [0, -1], reach: 1 }],
      P + d.h * 0.37 + 1.7,
      P + d.h + 0.6,
    )
}

/** Its yard, before its front. */
function yard(F: Site, L: Lines, i: number) {
  const { l, half } = L
  const at = (u: number, v: number, turn = 0) => F.sub(u, l / 2 + v, turn)
  if (i > 9) {
    stack(at(-9, 2.4, 0.1), L.face, 2, 1, 4)
    timbers(at(-4, 3, Math.PI / 2), 6, 2)
    return
  }
  dirt(F, [-half - 1, half + 1, l / 2 - 2, l / 2 + 7.4], 13)
  for (let k = 0; k < 3; k++)
    stack(
      at(-10 + k * 4.8, 2.4 + (k % 2) * 2, lag(k + i) * 0.2),
      i > 6 ? (k ? L.face : TUFA) : TUFA,
      2 + (k % 2),
      1 + ((k + i) % 2),
      k + i,
    )
  if (i === 1) {
    heap(at(7, 3), 2.2, 0.8, COL.earth, 3)
    return
  }
  heap(at(4.8, 2.4), 1.7, 1.1, i < 2 ? COL.earth : COL.pozzolana, i)
  if (i < 8) {
    pit(at(8.8, 5))
    cubes(at(0.6, 5.8), i)
  }
  if (i > 5) timbers(at(-7, 6, Math.PI / 2), 9, i)
  if (i > 1 && i < 9) shed(at(-half + 3, 5.6, Math.PI))
  cart(at(3.4, 5.4, 0.5), true, i)
}
