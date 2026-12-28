/**
 * The Porticus Octaviae, which Augustus had built in his sister's name over Metellus' portico,
 * and how it went up from 27 to 24 BCE. It kept the old one's level and lines, but reached
 * further back and nearer the Circus (Ciancio Rossetto 2022, § 6).
 *
 * Known: its front 114 m long (§ 17), two rows of free columns on it (§ 7), long platforms
 * before its base (§ 26), and in its middle an entrance building on a base of 18.80 by
 * 13.60 m (n. 36), whose five standing columns are the Augustan ones, 9 m high and 1.05 m
 * thick, of Luna marble (§ 20, nn. 40, 41). Its flanks had walls of tufa with travertine at
 * the end, and two rows of columns (§ 37). Behind the temples a large hall in the middle,
 * likelier the curia than an apse (§ 49), and rooms beside it, one pair the library.
 *
 * Guessed: the order and height of the other columns, the rooms' sizes and heights, the
 * paving, the entrance building's gables, and how much of it stood in each year.
 */
import type * as THREE from 'three/webgpu'
import { Frame, hall, type Order, PART, porticoEaves, porticoWall } from './architecture.ts'
import { C, type Pt, RAW, STONE } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { drumDown } from './sosianus.ts'
import { besideNotch, type Notch, raiseWalk, WALL_COURSES } from './walk.ts'
import { beam, hoist, lag, type Rect, scaffold, SITE_COLOURS as SITE } from './works.ts'
import {
  ashlar,
  clutter,
  COL,
  cubes,
  flat,
  heap,
  pit,
  rising,
  Site,
  stack,
  trodden,
  yearly,
} from './worksite.ts'

export interface Octaviae {
  /** How deep its flanks are, and their columns' height and order. */
  depth: number
  h: number
  order: Order
  /**
   * Where its left side steps in round the corner of Apollo's temple: its middle back from the
   * front, how wide, and how far in.
   */
  notch?: { at: number; w: number; deep: number }
  /** Its front: how deep, and how far it stands over the Circus. */
  front: { depth: number; fall: number }
  /** The entrance building: across, along, its columns' height and thickness. */
  gate: { w: number; l: number; h: number; d: number }
  /** The rooms along its back: how deep that strip is, and each one's middle and size. */
  back: { depth: number; rooms: { at: number; size: Pt; h: number }[] }
}

const TUFA = PART.tufa
const FLOOR = 0.4

/** How much of it stands: shares of its flanks' walls, columns, beams and roofs, and of the rest. */
interface Stage {
  wall: number
  courses: number
  columns: number
  beams: number
  roof: number
  /** Its front's base, then its columns, then their roof. */
  base: number
  front: number
  ridge: number
  /** The entrance building: its base; its columns; its beams; its gables and tiles. */
  gate: 0 | 1 | 2 | 3 | 4
  /** The rooms' walls, by share of their height, and their roofs. */
  rooms: number
  tiled: boolean
  seed: number
}
const DONE: Stage = {
  wall: 1,
  courses: WALL_COURSES,
  columns: 1,
  beams: 1,
  roof: 1,
  base: 1,
  front: 1,
  ridge: 1,
  gate: 4,
  rooms: 1,
  tiled: true,
  seed: 1,
}

/** Its flanks and the walk before the rooms, each facing the court. */
function walks(S: Site, d: Octaviae, w: number, l: number, face: THREE.Color, g: Stage) {
  const [v0, v1] = [-l / 2, l / 2 - d.front.depth]
  const top = porticoWall(d.h, d.depth)
  for (const s of [-1, 1] as const) {
    const Q = S.sub((s * w) / 2, (v0 + v1) / 2, (-s * Math.PI) / 2)
    const len = v1 - v0
    const from = s as 1 | -1
    // Its left side's frame runs from the front to the back.
    const n = s < 0 ? d.notch : undefined
    const mid = n && n.at - l / 2 + (v0 + v1) / 2
    const notch: Notch | undefined =
      n && mid !== undefined
        ? { from: mid - n.w / 2, to: mid + n.w / 2, deep: n.deep }
        : undefined
    raiseWalk(Q, {
      len,
      from,
      inA: false,
      inB: false,
      depth: d.depth,
      h: d.h,
      order: d.order,
      double: true,
      notch,
      face,
      stone: TUFA,
      wall: g.wall,
      courses: g.courses,
      columns: g.columns,
      beams: g.beams,
      roof: g.roof,
      seed: g.seed + s,
    })
    if (g.courses < WALL_COURSES) continue
    // Travertine where its wall ends at the front, and niches along its outside.
    const end = from > 0 ? -len / 2 : len / 2
    Q.box(
      Math.min(end, end - s * -1.6),
      Math.max(end, end - s * -1.6),
      -1.05,
      0.12,
      0,
      top,
      C.travertine,
    )
    if (g.wall < 1) continue
    if (g.roof >= 1)
      for (const [a, b] of besideNotch([-len / 2, len / 2], notch, 0.9))
        Q.box(a, b, -0.1, 0.04, FLOOR, top - 0.2, STONE.travertine.shade)
    const O = Q.sub(0, -0.9, Math.PI)
    // Seen from outside, the other way along.
    const gap = notch && { ...notch, from: -notch.to, to: -notch.from }
    const runs = besideNotch([-len / 2, len / 2], gap)
    const piers = Math.round(len / 7)
    for (const [a, b] of runs) {
      O.box(a, b, 0, 0.35, -O.deep, 1.4, TUFA)
      O.box(a, b, 0, 0.35, top * 0.62, top - 0.2, TUFA)
    }
    for (let k = 0; k <= piers; k++) {
      const u = -len / 2 + 1 + ((len - 2) * k) / piers
      if (!runs.some(([a, b]) => u - 1 > a - 0.1 && u + 1 < b + 0.1)) continue
      O.box(u - 1, u + 1, 0, 0.35, 1.4, top * 0.62, TUFA)
    }
  }
  // Along the front of the rooms, one row of the same columns.
  const inner = w - 2 * d.depth
  if (g.columns > 0)
    raiseWalk(S.sub(0, v0 + d.back.depth), {
      len: inner,
      from: 1,
      inA: false,
      inB: false,
      depth: 5.6,
      h: d.h,
      order: d.order,
      double: false,
      face,
      stone: TUFA,
      wall: 0,
      courses: 0,
      columns: g.columns,
      beams: g.beams,
      roof: g.roof,
      seed: g.seed + 7,
    })
}

/** The rooms along its back. */
function rooms(S: Site, d: Octaviae, l: number, face: THREE.Color, g: Stage) {
  if (g.rooms <= 0) return
  const v1 = -l / 2 + d.back.depth
  for (const [k, r] of d.back.rooms.entries()) {
    const [w, deep] = r.size
    const Q = S.sub(r.at, v1 - deep / 2)
    const c = 0.6
    const full = Math.round(r.h / c)
    if (g.rooms < 1 || !g.tiled) {
      const n = Math.round(full * Math.min(1, g.rooms + (k ? -0.12 : 0)))
      const T = 1.1
      const door = Math.min(5, w * 0.32) / 2
      const walls: Rect[] = [
        [-w / 2, w / 2, -deep / 2, -deep / 2 + T],
        [-w / 2, -w / 2 + T, -deep / 2 + T, deep / 2],
        [w / 2 - T, w / 2, -deep / 2 + T, deep / 2],
        [-w / 2 + T, -door, deep / 2 - T, deep / 2],
        [door, w / 2 - T, deep / 2 - T, deep / 2],
      ]
      for (const [j, q] of walls.entries())
        rising(Q, q, 0, n, full, c, TUFA, g.seed * 9 + k * 5 + j, -Q.deep)
      if (g.rooms >= 1)
        for (let v = -deep / 2 + 1; v < deep / 2; v += 2.2) {
          const z = r.h + (w / 2) * 0.3
          for (const s of [-1, 1])
            beam(Q, [(s * w) / 2, v, r.h], [0, v, z], 0.26, SITE.timber)
          beam(Q, [-w / 2, v, r.h], [w / 2, v, r.h], 0.26, SITE.timber)
        }
      continue
    }
    hall(Q, -w / 2, w / 2, -deep / 2, deep / 2, 0, r.h, face, {
      roof: 'gable',
      along: 'v',
      pitch: 0.3,
      windows: k ? 3 : 5,
    })
    // The way in: a broad doorway, and for the great hall two columns in it.
    const [dw, dh] = [w * (k ? 0.24 : 0.36), d.h * 0.86]
    Q.box(
      -dw / 2 - 0.4,
      dw / 2 + 0.4,
      deep / 2,
      deep / 2 + 0.14,
      FLOOR,
      dh + 0.5,
      STONE.marble.face,
    )
    Q.quad(
      [-dw / 2, deep / 2 + 0.18, FLOOR],
      [dw / 2, deep / 2 + 0.18, FLOOR],
      [dw / 2, deep / 2 + 0.18, dh],
      [-dw / 2, deep / 2 + 0.18, dh],
      k ? PART.door : PART.dark,
    )
    if (!k)
      for (const s of [-1, 1])
        Q.column(
          (s * dw) / 6,
          deep / 2 + 0.6,
          0.8,
          FLOOR,
          dh - FLOOR,
          'corinthian',
          STONE.marble.face,
        )
  }
}

/** Its front: two rows of free columns on a base that stands over the Circus. */
function frontOf(S: Site, d: Octaviae, w: number, l: number, face: THREE.Color, g: Stage) {
  const [v1, half] = [l / 2, w / 2 + 0.9]
  const v0 = v1 - d.front.depth
  const { fall } = d.front
  const gate = d.gate.w / 2
  const T = PART.tufa
  if (g.base <= 0) return
  const E = porticoEaves(d.h)
  const D = Frame.diameter(d.h, d.order)
  for (const s of [-1, 1]) {
    const run = (a: number, b: number): Pt => (s > 0 ? [a, b] : [-b, -a])
    const [u0, u1] = run(gate, gate + (half - gate) * g.base)
    S.box(u0, u1, v0, v1 + 0.3, -S.deep, -fall + 0.45, T)
    ashlar(S, [u0, u1, v0, v1], -fall + 0.45, FLOOR - 0.35, 0.6, T)
    if (g.base < 1) continue
    S.box(u0, u1, v0, v1 + 0.25, FLOOR - 0.35, FLOOR, face)
    // The long platform before it, a step lower.
    const [p, q] = run(gate + 4, gate + 37)
    S.box(p, q, v1, v1 + 3, -S.deep, -fall * 0.42, T)
    S.box(p - 0.15, q + 0.15, v1, v1 + 3.15, -fall * 0.42, -fall * 0.42 + 0.3, face)
    if (g.front <= 0) continue
    const n = Math.round((half - gate - 2) / 3.5)
    const at = (k: number) => s * (gate + 1.4 + ((half - gate - 2.4) * k) / n)
    const up = Math.floor(n * g.front)
    for (const [r, v] of [v0 + D, v1 - D].entries())
      for (let k = 0; k <= up; k++) {
        if (g.front < 1 && k === up && r)
          S.drum(
            at(k),
            v,
            D / 2,
            D * 0.46,
            FLOOR,
            FLOOR + d.h * (0.3 + lag(k + s) * 0.4),
            12,
            face,
          )
        else S.column(at(k), v, D, FLOOR, d.h, d.order, face)
      }
    const z = FLOOR + d.h
    if (g.front < 1) continue
    const [a, b] = run(gate, half)
    for (const v of [v0 + D, v1 - D])
      S.entablature(a, b, v - D * 0.6, v + D * 0.6, z, E, face, 0.2)
    const top = z + E
    if (g.ridge < 1)
      for (let u = a + 0.6; u < b; u += 1.7) {
        const m = (v0 + v1) / 2
        beam(S, [u, v0, top], [u, m, top + 1.5], 0.22, SITE.timber)
        beam(S, [u, v1, top], [u, m, top + 1.5], 0.22, SITE.timber)
      }
    if (g.ridge > 0) {
      const [c, e] = run(gate, gate + (half - gate) * g.ridge)
      S.roof(c, e, v0 - 0.4, v1 + 0.4, top, {
        along: 'u',
        tiles: C.roofTemple,
        gable: face,
        pitch: 0.32,
        acroteria: false,
        seed: 0.3,
      })
    }
  }
}

/** The entrance building in the middle of its front, a gabled porch to either side. */
function gateway(S: Site, d: Octaviae, l: number, g: Stage) {
  if (!g.gate) return
  const { w, l: deep, h, d: D } = d.gate
  const M = STONE.marble.face
  const { fall } = d.front
  const G = S.sub(0, l / 2 - d.front.depth / 2 + 0.6)
  const [v0, v1] = [-deep / 2, deep / 2]
  G.box(-w / 2, w / 2, v0, v1, -G.deep, FLOOR - 0.1, PART.tufa, M)
  // Its platform runs forward 20 feet, a stair up either side of it (§ 18).
  const out = v1 + 5.9
  G.box(-w / 2 + 3, w / 2 - 3, v1, out, -G.deep, FLOOR - 0.35, PART.tufa)
  G.box(-w / 2 + 2.85, w / 2 - 2.85, v1, out + 0.15, FLOOR - 0.35, FLOOR, M)
  for (const s of [-1, 1])
    G.steps(
      s > 0 ? w / 2 - 3 : -w / 2 - 0.4,
      s > 0 ? w / 2 + 0.4 : -w / 2 + 3,
      v1,
      out,
      -fall,
      FLOOR,
      s > 0 ? '+u' : '-u',
      M,
    )
  if (g.gate < 2) return
  // Side walls ending in piers, and four columns between them at either face.
  const z = FLOOR
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [w / 2 - 1.3, w / 2] : [-w / 2, -w / 2 + 1.3]
    for (const [p, q] of [
      [v0, v0 + 3.6],
      [v1 - 3.6, v1],
    ])
      G.box(a, b, p, q, z, z + h * (g.gate > 2 ? 1 : 0.7), M)
    if (g.gate > 2) G.box(a, b, v0 + 3.6, v1 - 3.6, z + h * 0.72, z + h, M, M, true)
  }
  for (const v of [v0 + D * 0.75, v1 - D * 0.75])
    for (let k = 0; k < 4; k++) {
      const u = (k - 1.5) * ((w - 2.6) / 4.4)
      G.box(u - D * 0.8, u + D * 0.8, v - D * 0.75, v + D * 0.75, z, z + 0.9, M)
      if (g.gate > 2 || k < 2) G.column(u, v, D, z + 0.9, h - 0.9, 'corinthian', M)
    }
  if (g.gate < 3) return
  const E = 1.9
  for (const [p, q] of [
    [v0, v0 + 1.7],
    [v1 - 1.7, v1],
  ])
    G.entablature(-w / 2, w / 2, p, q, z + h, E, M, 0.4)
  for (const s of [-1, 1]) {
    const [a, b] = s > 0 ? [w / 2 - 1.3, w / 2] : [-w / 2, -w / 2 + 1.3]
    G.box(a, b, v0 + 1.7, v1 - 1.7, z + h, z + h + E, M)
  }
  if (g.gate < 4) {
    for (let v = v0 + 0.8; v < v1; v += 1.9)
      for (const s of [-1, 1])
        beam(
          G,
          [(s * w) / 2, v, z + h + E],
          [0, v, z + h + E + w * 0.24],
          0.28,
          SITE.timber,
        )
    return
  }
  G.roof(-w / 2 - 0.4, w / 2 + 0.4, v0 - 0.4, v1 + 0.4, z + h + E, {
    along: 'v',
    tiles: C.roofTemple,
    gable: M,
  })
}

function whole(S: Site, d: Octaviae, w: number, l: number, face: THREE.Color, g: Stage) {
  walks(S, d, w, l, face, g)
  rooms(S, d, l, face, g)
  frontOf(S, d, w, l, face, g)
  gateway(S, d, l, g)
}

/** The court's paving, round the temples that stand in it. */
const court = (d: Octaviae, w: number, l: number): Rect => [
  -w / 2 + d.depth,
  w / 2 - d.depth,
  -l / 2 + d.back.depth,
  l / 2 - d.front.depth,
]

export function octaviae(F: Frame, d: Octaviae, w: number, l: number, face: THREE.Color) {
  const [a, b, c, e] = court(d, w, l)
  F.box(a, b, c, e, -F.deep, 0.25, C.travertine)
  whole(new Site(F), d, w, l, face, DONE)
}

// --- its works -------------------------------------------------------------------------------

/** What stands in each year from 27 to 24 BCE. */
const YEAR: Stage[] = [
  {
    ...DONE,
    wall: 0.34,
    courses: 5,
    columns: 0,
    beams: 0,
    roof: 0,
    base: 0.3,
    front: 0,
    ridge: 0,
    gate: 0,
    rooms: 0.12,
    tiled: false,
  },
  {
    ...DONE,
    wall: 0.8,
    courses: 13,
    columns: 0.3,
    beams: 0,
    roof: 0,
    base: 1,
    front: 0,
    ridge: 0,
    gate: 1,
    rooms: 0.5,
    tiled: false,
    seed: 3,
  },
  {
    ...DONE,
    columns: 0.8,
    beams: 0.5,
    roof: 0.2,
    front: 0.55,
    ridge: 0,
    gate: 2,
    tiled: false,
    seed: 5,
  },
  { ...DONE, roof: 0.7, ridge: 0.45, gate: 3, seed: 7 },
]

export function octaviaeWorks(
  F: Frame,
  d: Octaviae,
  w: number,
  l: number,
  face: THREE.Color,
) {
  yearly(F, YEAR.length, (S, i) => {
    const [a, b, c, e] = court(d, w, l)
    trodden(S, [-w / 2 - 5, w / 2 + 5, -l / 2 - 5, l / 2 + 7], 6, (u, v) =>
      Math.max(Math.abs(u) - w / 2, Math.abs(v) - l / 2),
    )
    whole(S, d, w, l, face, YEAR[i])
    // Metellus' walls and columns, coming down before the new ones.
    if (!i) old(S, d, w, l)
    // Its paving, laid from the back in the last year.
    if (i === 3)
      flat(
        S,
        [
          [a, c],
          [b, c],
          [b, c + (e - c) * 0.4],
          [a, c + (e - c) * 0.4],
        ],
        0.25,
        RAW.ashlar,
        C.travertine,
      )
    clutter(S, () => yard(S, d, w, l, face, i))
  })
}

/** The first year: what was left of the old portico, its wall down to a few courses. */
function old(S: Site, d: Octaviae, w: number, l: number) {
  const [v0, v1] = [-l / 2 + 34, l / 2 - 3]
  for (const s of [-1, 1]) {
    const u = s * (w / 2 - 2.4)
    rising(
      S,
      [u - 0.45, u + 0.45, v0 + 30, v1 - 8],
      0,
      3,
      14,
      0.59,
      COL.rubble,
      11 + s,
      -S.deep,
    )
    for (let k = 0; k < 5; k++) {
      const Q = S.sub(s * (w / 2 - d.depth - 3 - lag(k + s) * 2), v1 - 12 - k * 7, 0.4 * k)
      if (k % 2) heap(Q, 2.1, 1.1, COL.rubble, k + s * 5)
      else drumDown(Q, 0.4, 1.3, C.travertine)
    }
  }
  // The new wing's footings behind, cast; and the entrance's, dug.
  for (const r of d.back.rooms) {
    const [rw, rd] = r.size
    const v = -l / 2 + d.back.depth - rd / 2
    flat(
      S,
      [
        [r.at - rw / 2 - 0.5, v - rd / 2 - 0.5],
        [r.at + rw / 2 + 0.5, v - rd / 2 - 0.5],
        [r.at + rw / 2 + 0.5, v + rd / 2 + 0.5],
        [r.at - rw / 2 - 0.5, v + rd / 2 + 0.5],
      ],
      0.14,
      RAW.earth,
      COL.pit,
    )
  }
}

function yard(S: Site, d: Octaviae, w: number, l: number, face: THREE.Color, i: number) {
  const back = -l / 2 + d.back.depth
  // Between the temples' backs and the rooms.
  for (let k = 0; k < [6, 8, 5, 2][i]; k++)
    stack(
      S.sub(-30 + (k % 4) * 6.4, back + 9 + Math.floor(k / 4) * 4, 0.05 * k),
      k % 3 ? TUFA : C.travertine,
      3,
      2,
      k + i * 3,
    )
  for (let k = 0; k < [3, 3, 2, 1][i]; k++) pit(S.sub(34 - k * 5, back + 10, 0.04))
  for (let k = 0; k < [3, 4, 2, 1][i]; k++)
    heap(S.sub(20 - k * 5, back + 14), 2.2, 1.2, k % 2 ? COL.rubble : COL.pozzolana, k)
  for (let k = 0; k < [0, 8, 8, 2][i]; k++)
    drumDown(
      S.sub(-w / 2 + d.depth + 3 + (k % 2) * 2, l / 2 - 20 - k * 4, 0.3 * k),
      0.45,
      1.5,
      face,
    )
  if (i < 3) cart(S.sub(w / 2 - d.depth - 6, l / 2 - 24, 2.4), true, i)
  timbers(S.sub(w / 2 - d.depth - 5, l / 2 - 34, 0.1), 7, 3 + i)
  cubes(S.sub(8, back + 17, 0.3), i)
  if (!i) return
  const room = d.back.rooms[0]
  const Q = S.sub(room.at, back - room.size[1] / 2)
  const [rw, rd] = room.size
  if (i < 3) {
    scaffold(
      Q,
      [
        {
          a: [-rw / 2 - 1.2, -rd / 2],
          b: [-rw / 2 - 1.2, rd / 2],
          inward: [1, 0],
          reach: 1.1,
        },
      ],
      0,
      room.h * (i === 1 ? 0.7 : 1.05),
    )
    hoist(
      Q,
      { foot: [0, rd / 2 + 6], spread: [1, 0], head: [0, rd / 2 - 1, room.h + 5] },
      C.travertine,
      0,
      3,
      0.4,
    )
  }
  // At the entrance: its stone, and poles round it while its gables go up.
  const G = S.sub(0, l / 2 - d.front.depth / 2 + 0.6)
  const g = d.gate
  hoist(
    G,
    {
      foot: [-g.w / 2 - 5, -g.l / 2 - 4],
      spread: [0, 1],
      head: [-g.w / 2 + 2, -g.l / 2 + 1, g.h + 7],
    },
    STONE.marble.face,
    0,
    3.4,
    0.42,
  )
  if (i === 3)
    scaffold(
      G,
      [
        {
          a: [-g.w / 2, -g.l / 2 - 1.2],
          b: [g.w / 2, -g.l / 2 - 1.2],
          inward: [0, 1],
          reach: 1.1,
        },
      ],
      0,
      g.h + 4,
    )
  for (let k = 0; k < 4 - i; k++)
    drumDown(G.sub(7 + k * 2.4, -g.l / 2 - 5, 0.2 * k), 0.52, 3, STONE.marble.face)
}
