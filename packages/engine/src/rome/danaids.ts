/**
 * The precinct of Apollo's temple on the Palatine: the terrace built for it over part of
 * Octavian's house, the portico of the Danaids round it, and the Greek and Latin library that
 * opened on it; and how the terrace and the portico went up with the temple, from 35 to 29 BCE.
 *
 * Known:
 * - The portico took in the temple, its foundations running on along the temple's flanks, and
 *   the great walls before the temple held the new fill in (Pensabene and Gallocchio 2022,
 *   §§ 2, 18, 19). Its square lay 47.7 m above the sea (their fig. 17), some 7.5 m over the
 *   ground drawn for the house.
 * - Its columns were fluted, Ionic, of yellow Numidian marble (§ 19).
 * - Statues of the daughters of Danaus stood between them, "signa … alterna columnis" (Ovid,
 *   Tristia 3.1.61; Propertius 2.31.4). Three women in black marble were found by the temple,
 *   and pieces of others in red (Digital Augustan Rome, Porticus: Apollo).
 * - Myron's four oxen stood round the altar (Propertius 2.31.7–8).
 * - Augustus' house opened on it: on a carved base from Sorrento its door, with the oak crown the
 *   senate voted him in 27 BCE, stands within an Ionic portico (§§ 4, 20). A laurel grew before
 *   that door (Ovid, Tristia 3.1.39–48).
 * - The library stood on its south-east side, two buildings already under Augustus (§ 2 and
 *   n. 1; others hold there was one).
 *
 * Guessed: how far the portico ran towards the Circus, drawn to the outer of the great walls,
 * and that it closed there; its height, depth and bays; which bays the statues stood in, their
 * size and pose; that its gate was at the back, towards the way up from the Sacra Via, and the
 * gate's porch and steps; where in the back wall Augustus' door was, its size, and the passage
 * behind it; the piers on the outer walls; the libraries' height,
 * roofs and windows; and how much stood in each year.
 */
import * as THREE from 'three/webgpu'
import { Frame, hall, type Order, PART } from './architecture.ts'
import { C, RAW } from './builder.ts'
import { timbers } from './harbour.ts'
import { drumDown } from './sosianus.ts'
import { draped, standingBull } from './statues.ts'
import { colonnade, raiseWalk, type Walk, WALL_COURSES } from './walk.ts'
import { lag, type Rect, scaffold, SITE_COLOURS as SITE } from './works.ts'
import {
  ashlar,
  clutter,
  COL,
  flat,
  heap,
  rising,
  Site,
  stack,
  trodden,
  yearly,
} from './worksite.ts'

export interface Danaids {
  /** How far its square stands over the ground the terrace was built on, metres. */
  rise: number
  depth: number
  h: number
  order: Order
  colour: string
  wall: string
  /** The open middle of its back, where the temple stands: half as wide, and how far it runs out behind. */
  temple: { half: number; back: number }
  /** The gate in the left run of its back: how wide, how deep its porch, how far its steps go down. */
  gate: { w: number; porch: number; fall: number }
  /** Augustus' door in the right run of its back: how wide, and how far to his house behind. */
  house: { w: number; back: number }
  /** The library's doors in its left side, by how far along it from its middle, towards the front. */
  doors: number[]
  /** The altar the oxen stand round, along its middle. */
  altar: number
  /** The street behind the gate, at the foot of its steps: across from and to, how far back, how far down. */
  street: { from: number; to: number; back: number; fall: number }
}

/** The years its works and the temple's take, and how high the fill of the terrace is in each. */
export const APOLLO_YEARS = 7
export const FILL_AT = [0, 0.5, 1, 1, 1, 1, 1]

const FILL = new THREE.Color('#B59C72')
const TUFA = SITE.tufa
const COURSE = 0.59
/** How far the terrace's wall stands out past the portico's. */
const OUT = 1.6
const BAY = 9
const BLACK = new THREE.Color('#4A4744')
const LEAF = new THREE.Color('#5F6E3E')
const RED = new THREE.Color('#74463D')

type Got = Pick<Walk, 'wall' | 'courses' | 'columns' | 'beams' | 'roof'>
const WHOLE: Got = { wall: 1, courses: WALL_COURSES, columns: 1, beams: 1, roof: 1 }

interface Run {
  S: Site
  len: number
  inA: boolean
  inB: boolean
  from: 1 | -1
  gate?: number
  /** Whether its back wall stands over the terrace's edge. */
  outer: boolean
}

/** Its sides, each facing the court: front, right, left, and the two runs of its back. */
function runsOf(F: Site, d: Danaids, w: number, l: number): Run[] {
  const back = w / 2 - d.temple.half
  const mid = d.temple.half + back / 2
  return [
    { S: F.sub(0, l / 2, Math.PI), len: w, inA: true, inB: true, from: 1, outer: true },
    {
      S: F.sub(w / 2, 0, -Math.PI / 2),
      len: l,
      inA: true,
      inB: true,
      from: -1,
      outer: true,
    },
    {
      S: F.sub(-w / 2, 0, Math.PI / 2),
      len: l,
      inA: true,
      inB: true,
      from: 1,
      outer: true,
    },
    { S: F.sub(mid, -l / 2), len: back, inA: false, inB: true, from: 1, outer: false },
    {
      S: F.sub(-mid, -l / 2),
      len: back,
      inA: true,
      inB: false,
      from: -1,
      gate: d.gate.w,
      outer: false,
    },
  ]
}

const walkOf = (d: Danaids, r: Run, stone: THREE.Color, got: Got, seed: number): Walk => ({
  len: r.len,
  from: r.from,
  inA: r.inA,
  inB: r.inB,
  depth: d.depth,
  h: d.h,
  order: d.order,
  double: false,
  gate: r.gate,
  face: new THREE.Color(d.colour),
  stone,
  // Plastered as it is roofed.
  plaster: got.roof >= 0.5,
  floor: C.travertine,
  seed,
  ...got,
})

/** The portico, as far as each part of it has `got`. */
function portico(F: Site, d: Danaids, w: number, l: number, stone: THREE.Color, got: Got) {
  const b = F.b
  for (const [k, r] of runsOf(F, d, w, l).entries()) {
    b.fluted = got.roof >= 0.5
    raiseWalk(r.S, walkOf(d, r, stone, got, k * 7 + 3))
    b.fluted = false
  }
}

/** The Danaids: in every other bay, fifty of them at most, black and red by turns. */
function danaids(F: Site, d: Danaids, w: number, l: number, share = 1) {
  const spots: [Site, number, number][] = []
  for (const r of runsOf(F, d, w, l)) {
    const { us, v } = colonnade(walkOf(d, r, TUFA, WHOLE, 0))
    for (let k = 0; k + 1 < us.length; k += 2) spots.push([r.S, (us[k] + us[k + 1]) / 2, v])
  }
  const n = Math.min(50, spots.length)
  for (let k = 0; k < Math.round(n * share); k++) {
    const [S, u, v] = spots[Math.floor((k * spots.length) / n)]
    const col = k % 2 ? RED : BLACK
    S.box(u - 0.42, u + 0.42, v - 0.42, v + 0.42, 0.4, 1.15, PART.statue)
    S.box(u - 0.48, u + 0.48, v - 0.48, v + 0.48, 1.07, 1.2, PART.statue)
    draped(S, u, v, 1.2, 1.9, col, 'plain')
  }
}

/** The terrace's walls, to `high` over the ground they were begun on, and the piers on them. */
function walls(G: Site, d: Danaids, w: number, l: number, high: number, done: boolean) {
  const n = Math.round((G.deep + high) / COURSE)
  for (const [k, r] of runsOf(G, d, w, l).entries()) {
    const [a, b] = [-r.len / 2 - (r.inA ? OUT : 0), r.len / 2 + (r.inB ? OUT : 0)]
    if (done) {
      ashlar(r.S, [a, b, -OUT, 0], -r.S.deep, high - 0.35, COURSE, TUFA)
      r.S.box(a - 0.2, b + 0.2, -OUT - 0.2, 0, high - 0.35, high + 0.05, C.travertine)
    } else rising(r.S, [a, b, -OUT, 0], -r.S.deep, n, n + 6, COURSE, TUFA, k * 11 + 2)
    if (!r.outer) continue
    const m = Math.round((b - a) / BAY)
    for (let i = 0; i <= m; i++) {
      const u = a + 0.8 + ((b - a - 1.6) * i) / m
      ashlar(
        r.S,
        [u - 0.8, u + 0.8, -OUT - 0.75, -OUT],
        -r.S.deep,
        high - (done ? 1.2 : 1.8),
        COURSE,
        TUFA,
      )
    }
  }
}

/** The ground filled in behind the walls to z, and the street's behind it. */
function fill(F: Site, d: Danaids, w: number, l: number, col: THREE.Color, z: number) {
  const { half, back } = d.temple
  F.box(-w / 2, w / 2, -l / 2, l / 2, -F.deep, z, FILL, col)
  F.box(-half, half, -l / 2 - back, -l / 2, -F.deep, z, FILL, col)
}

/** The paved ground behind it, clear of the strip the temple's back stands on. */
function street(F: Site, d: Danaids, l: number) {
  const { from, to, back, fall } = d.street
  const { half, back: strip } = d.temple
  const v0 = -l / 2 - back
  for (const [u0, u1, v1] of [
    [from, -half, -l / 2 - OUT],
    [-half, to, -l / 2 - strip],
  ]) {
    F.box(u0, u1, v0, v1, -F.deep, -fall, TUFA)
    // A step down all along it, to the lane and the hill's own ground.
    F.box(
      u0 - (u0 < -half ? 0.5 : 0),
      u1,
      v0 - 0.5,
      v1,
      -F.deep,
      -fall - 0.22,
      TUFA,
      C.travertine,
    )
    F.paved(u0, u1, v0, v1, 0.06 - fall, SITE.tufa)
  }
}

/**
 * The gate: a porch of four columns under a gable, its floor the terrace's, and the steps from
 * it down to the street between their cheeks. `built` 0 is its floor and steps only.
 */
function gateway(F: Site, d: Danaids, w: number, l: number, built = 1) {
  const S = F.sub(-(d.temple.half + w / 2) / 2, -l / 2, Math.PI)
  const { w: gw, porch, fall } = d.gate
  const col = new THREE.Color(d.colour)
  const M = PART.statue
  const half = gw / 2 + 2.6
  const front = OUT + porch
  const run = fall * 1.9
  S.box(-half, half, OUT, front, -S.deep, 0.3, TUFA, C.travertine)
  S.box(-half - 0.1, half + 0.1, OUT, front + 0.1, 0.05, 0.3, C.travertine)
  S.steps(-half + 0.9, half - 0.9, front, front + run, -fall, 0.3, '+v', C.travertine)
  for (const [a, b] of [
    [-half, -half + 0.9],
    [half - 0.9, half],
  ])
    S.box(a, b, front, front + run * 0.55, -S.deep, 0.3, TUFA, C.travertine)
  if (!built) return
  // The doorway's frame, and its leaves standing open.
  for (const e of [-1, 1]) {
    const x = (e * gw) / 2
    S.box(
      Math.min(x, x + e * 0.45),
      Math.max(x, x + e * 0.45),
      0.9,
      1.15,
      0.3,
      d.h * 0.92,
      M,
    )
    S.box(x - 0.09, x + 0.09, -gw / 2, 0, 0.4, d.h * 0.9, PART.door)
  }
  S.box(-gw / 2 - 0.7, gw / 2 + 0.7, 0.9, 1.25, d.h * 0.92, d.h * 0.92 + 0.6, M, M, true)
  const h = d.h - 0.5
  const D = Frame.diameter(h, d.order)
  const b = F.b
  b.fluted = true
  for (const u of [-half + D, -gw / 2 - 0.1, gw / 2 + 0.1, half - D])
    S.column(u, front - D, D, 0.3, h, d.order, col)
  b.fluted = false
  const E = Math.max(0.8, h * 0.18)
  S.entablature(-half + D * 0.4, half - D * 0.4, 0.9, front - D * 0.4, h + 0.3, E, col, 0.2)
  S.roof(-half - 0.1, half + 0.1, 0.8, front + 0.2, h + 0.3 + E, {
    along: 'v',
    tiles: C.roofTemple,
    gable: M,
  })
}

/** The year the senate voted the oak crown over his door, and the laurels before it. */
const CROWN = -26

/** Augustus' door, in the portico's back wall, and the passage from it to his house. */
function houseDoor(F: Site, d: Danaids, w: number, l: number, wall: THREE.Color) {
  const S = F.sub((d.temple.half + w / 2) / 2, -l / 2)
  const { w: dw, back } = d.house
  const M = PART.statue
  const top = 4.3
  const x = dw / 2
  // Frame, leaves with their panels, and a gable on the wall over it.
  for (const e of [-1, 1]) {
    S.box(
      Math.min(e * x, e * (x + 0.5)),
      Math.max(e * x, e * (x + 0.5)),
      0,
      0.28,
      0.4,
      top,
      M,
    )
    S.box(
      Math.min(0, e * x) + 0.03,
      Math.max(0, e * x) - 0.03,
      0,
      0.12,
      0.4,
      top,
      PART.door,
    )
    for (const [z0, z1] of [
      [0.8, 1.9],
      [2.2, 3.9],
    ])
      S.box(
        Math.min(e * 0.25, e * (x - 0.2)),
        Math.max(e * 0.25, e * (x - 0.2)),
        0.12,
        0.17,
        z0,
        z1,
        PART.panel,
      )
  }
  S.box(-x - 0.75, x + 0.75, 0, 0.42, top, top + 0.62, M, M, true)
  // The passage behind it, over the ground between.
  const [v0, v1] = [-back, -0.9]
  S.box(-x - 1.1, x + 1.1, v0, v1, -S.deep, 4.2, wall)
  S.roof(-x - 1.4, x + 1.4, v0, v1, 4.2, { along: 'v', tiles: C.roofTemple, gable: wall })
  const b = F.b
  const dates = b.dates
  if (dates[1] < CROWN) return
  b.dates = [Math.max(dates[0], CROWN), dates[1], dates[2], dates[3]]
  // The oak crown on the lintel, and a laurel in a tub at either side.
  const n = 14
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2
    const [u, z] = [Math.cos(a) * 0.42, top + 0.42 + Math.sin(a) * 0.42]
    S.box(u - 0.13, u + 0.13, 0.42, 0.58, z - 0.11, z + 0.11, k % 3 ? LEAF : PART.gilt)
  }
  for (const e of [-1, 1]) {
    const u = e * (x + 1.35)
    S.drum(u, 0.95, 0.34, 0.44, 0.4, 1, 12, M, FILL)
    S.drum(u, 0.95, 0.06, 0.05, 1, 1.7, 6, SITE.timber)
    S.drum(u, 0.95, 0.3, 0.58, 1.5, 2.1, 9, LEAF)
    S.drum(u, 0.95, 0.58, 0.44, 2.1, 2.9, 9, LEAF)
    S.drum(u, 0.95, 0.44, 0.08, 2.9, 3.7, 9, LEAF)
  }
  b.dates = dates
}

export function danaidPortico(F0: Frame, d: Danaids, w: number, l: number) {
  const F = F0 instanceof Site ? F0 : new Site(F0)
  const G = ground(F, d)
  const wall = new THREE.Color(d.wall)
  walls(G, d, w, l, d.rise, true)
  street(F, d, l)
  fill(F, d, w, l, C.travertine, 0.05)
  const { half, back } = d.temple
  F.paved(-w / 2, w / 2, -l / 2, l / 2, 0.25, C.travertine)
  F.paved(-half, half, -l / 2 - back, -l / 2, 0.25, C.travertine)
  // A low wall round the strip behind the temple.
  for (const [u0, u1, v0, v1] of [
    [-half, half, -l / 2 - back, -l / 2 - back + 0.6],
    [-half, -half + 0.6, -l / 2 - back, -l / 2],
    [half - 0.6, half, -l / 2 - back, -l / 2],
  ] as Rect[])
    ashlar(F, [u0, u1, v0, v1], -F.deep, 1.1, COURSE, TUFA)
  gateway(F, d, w, l)
  houseDoor(F, d, w, l, wall)
  portico(F, d, w, l, wall, WHOLE)
  dressed(F, d, w, l, wall)
  danaids(F, d, w, l)
  // Myron's oxen round the altar, facing it.
  for (const [e, f] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const S = F.sub(e * 7.2, d.altar + f * 2.3, (-e * Math.PI) / 2)
    S.box(-0.6, 0.6, -1.4, 1.4, 0, 0.75, PART.statue)
    standingBull(S, 0.75, 1.5, PART.bronze)
  }
}

/** Flat piers on the outside of its outer walls, over the terrace's; and the library's doors. */
function dressed(F: Site, d: Danaids, w: number, l: number, wall: THREE.Color) {
  const top = raiseTop(d)
  const dim = wall.clone().multiplyScalar(0.94)
  for (const r of runsOf(F, d, w, l)) {
    if (!r.outer) continue
    const [a, b] = [-r.len / 2 - 0.9, r.len / 2 + 0.9]
    const m = Math.round((b - a + 2 * (OUT - 0.9)) / BAY)
    for (let i = 0; i <= m; i++) {
      const u = a + 0.5 + ((b - a - 1) * i) / m
      r.S.box(u - 0.5, u + 0.5, -1.12, -0.9, 0, top - 0.5, dim)
    }
    r.S.box(a - 0.1, b + 0.1, -1.2, -0.9, top - 0.5, top - 0.2, dim)
  }
  const S = F.sub(-w / 2, 0, Math.PI / 2)
  for (const v of d.doors) {
    // Along the left side the front is towards -u.
    const u = -v
    S.box(u - 2.3, u + 2.3, 0, 0.18, 0.4, 5.6, PART.statue)
    S.box(u - 1.7, u + 1.7, 0.18, 0.24, 0.4, 5, PART.door)
  }
}

const raiseTop = (d: Danaids) => colonnadeTop(d.h, d.depth)
const colonnadeTop = (h: number, depth: number) =>
  h + 0.4 + Math.max(0.8, h * 0.18) + (depth + 1.4) * 0.18

/** The frame on the ground the terrace was built on, where `F` stands on its square. */
const ground = (F: Site, d: Danaids, up = 0) => {
  const G = new Site(F, F.up - d.rise + up)
  G.deep = F.deep - d.rise + up
  return G
}

/** What stands of the portico in each year, 35 BCE the first. */
const YEAR: Got[] = [
  { wall: 0, courses: 0, columns: 0, beams: 0, roof: 0 },
  { wall: 0, courses: 0, columns: 0, beams: 0, roof: 0 },
  { wall: 0.4, courses: 5, columns: 0, beams: 0, roof: 0 },
  { wall: 1, courses: 14, columns: 0.25, beams: 0, roof: 0 },
  { wall: 1, courses: WALL_COURSES, columns: 0.7, beams: 0.4, roof: 0.15 },
  { wall: 1, courses: WALL_COURSES, columns: 1, beams: 0.85, roof: 0.55 },
  { wall: 1, courses: WALL_COURSES, columns: 1, beams: 1, roof: 0.88 },
]

export function danaidWorks(F0: Frame, d: Danaids, w: number, l: number) {
  yearly(F0, APOLLO_YEARS, (F, i) => {
    const G = ground(F, d)
    const up = d.rise * FILL_AT[i]
    const Q = ground(F, d, up)
    // The hole for the temple's foundations lies open till the terrace is filled.
    if (i > 1) street(F, d, l)
    if (i < 2) walls(G, d, w, l, up + 2.4, false)
    else walls(G, d, w, l, d.rise, true)
    if (i === 0) house(G, l)
    else fill(Q, d, w, l, FILL, 0.02)
    trodden(Q, [-w / 2, w / 2, -l / 2, l / 2], 6, () => 0)
    if (i > 4) {
      const from = i > 5 ? -l / 2 : 0
      F.paved(-w / 2, w / 2, from, l / 2, 0.25, C.travertine)
    }
    if (i > 1) {
      portico(F, d, w, l, i > 4 ? new THREE.Color(d.wall) : TUFA, YEAR[i])
      if (i > 3) gateway(F, d, w, l, i > 5 ? 1 : 0)
      if (i > 5) houseDoor(F, d, w, l, new THREE.Color(d.wall))
    }
    if (i === 6) danaids(F, d, w, l, 0.5)
    clutter(F, () => yard(Q, d, l, i))
  })
}

/** The unfinished rooms of the new wing of Octavian's house (octavian.ts), being cut down and buried. */
function house(F: Site, l: number) {
  const [v0, v1] = [-l / 2 + 42, l / 2 - 16]
  const T = 0.5
  const wall = (r: Rect, h: number, seed: number) => {
    const long = r[1] - r[0] > r[3] - r[2]
    const [a, b] = long ? [r[0], r[1]] : [r[2], r[3]]
    const n = Math.max(1, Math.round((b - a) / 1.7))
    for (let k = 0; k < n; k++) {
      const [p, q] = [a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n]
      const s: Rect = long ? [p, q, r[2], r[3]] : [r[0], r[1], p, q]
      ashlar(F, s, 0, h * (0.55 + lag(seed * 5 + k) * 0.6), 0.3, SITE.core)
    }
  }
  for (const [k, u] of [-19, -14.5, -10.4, 10.4, 14.5, 19].entries())
    wall([u, u + T, v0, v1], k === 2 || k === 3 ? 1.5 : 2.5, k + 1)
  for (const [k, [a, b]] of [
    [-19, -10.4],
    [10.4, 19],
  ].entries())
    for (const [j, t] of [0, 0.26, 0.55, 0.8, 1].entries())
      wall([a, b + T, v0 + (v1 - v0) * t, v0 + (v1 - v0) * t + T], 2.4, 10 + k * 7 + j)
  wall([-10.4, 10.4, v1, v1 + T], 1.9, 31)
  wall([-10.4, 10.4, v1 - 5, v1 - 5 + T], 1.6, 37)
  for (let k = 0; k < 6; k++) {
    // The stumps of the court's columns.
    const u = -7.5 + k * 3
    F.drum(u, v0 + 2, 0.3, 0.28, 0, 0.5 + lag(k) * 1.5, 10, C.travertine, C.travertine)
    F.drum(u, v1 - 8, 0.3, 0.28, 0, 0.4 + lag(k + 9) * 1.3, 10, C.travertine, C.travertine)
  }
  // Earth tipped into the rooms, the ones by the corner full already.
  for (const [k, [u, v, r, h]] of [
    [-16.4, 3, 2, 1.7],
    [-16.6, 10, 2.1, 1.4],
    [-12, 6, 1.8, 1.5],
    [-12, 16, 1.8, 1.2],
    [13, 3, 1.8, 1.1],
    [17, 12, 1.9, 0.9],
    [-3, 8, 3.6, 1.7],
    [3.4, 10, 2.8, 1.1],
  ].entries())
    heap(F.sub(u, v0 + v), r, h, k % 3 ? COL.earth : COL.rubble, k * 3 + 1)
}

/** What lies about in its square, clear of the temple's own yard: stone, earth, and a scaffold. */
function yard(F: Site, d: Danaids, l: number, i: number) {
  const yellow = new THREE.Color(d.colour)
  if (i < 2) {
    for (let k = 0; k < 7; k++) {
      const [u, v] = [(k % 2 ? 1 : -1) * (32 + lag(k) * 10), -24 + k * 9]
      heap(F.sub(u, v), 2.6 + lag(k + 3), 1.6, COL.earth, k + 2)
    }
    for (const [k, u] of [-34, 30, 41].entries())
      stack(F.sub(u, l / 2 - 14), TUFA, 4, 2 + (k % 2), k)
    return
  }
  if (i < 6)
    for (const e of [-1, 1])
      for (let k = 0; k < 6; k++)
        drumDown(
          F.sub(e * 38 + (k % 2) * 0.4, -14 + k * 2.4, Math.PI / 2 + lag(k) * 0.2),
          0.36,
          3,
          yellow,
        )
  if (i < 5) {
    timbers(F.sub(34, l / 2 - 13), 6, 4)
    stack(F.sub(-33, l / 2 - 13), TUFA, 4, 2, i)
  }
  flat(
    F,
    [
      [28, 14],
      [35, 13],
      [36, 19],
      [29, 20],
    ],
    0.12,
    RAW.earth,
    COL.chips,
  )
  const at = [0, 0, -40, -22, 2, 22, 0][i]
  if (i < 6)
    scaffold(
      F,
      [
        {
          a: [at, l / 2 - d.depth - 1.2],
          b: [at + 14, l / 2 - d.depth - 1.2],
          inward: [0, 1],
          reach: 1,
        },
      ],
      0,
      d.h + 2.4,
    )
}

export interface Bibliotheca {
  rise: number
  h: number
  wall: string
}

/** The library: two halls side by side, their fronts on the portico, each under its own gable. */
export function bibliotheca(F: Frame, d: Bibliotheca, w: number, l: number) {
  const wall = new THREE.Color(d.wall)
  ashlar(F, [-w / 2 - 0.5, w / 2 + 0.5, -l / 2 - 0.5, l / 2], -F.deep, 0.2, COURSE, TUFA)
  for (const e of [-1, 1]) {
    const S = F.sub((e * w) / 4, 0)
    const [half, hl] = [w / 4 - 0.02, l / 2]
    hall(S, -half, half, -hl, hl, 0.2, d.h, wall, { along: 'v', pitch: 0.4 })
    S.box(
      -half - 0.18,
      half + 0.18,
      -hl - 0.18,
      hl + 0.18,
      d.h - 0.5,
      d.h + 0.2,
      C.travertine,
    )
    // Flat piers round the outside, like the portico's.
    for (let k = 0; k <= 3; k++) {
      const [u, v] = [
        -half + 0.5 + ((2 * half - 1) * k) / 3,
        -hl + 0.5 + ((2 * hl - 1) * k) / 3,
      ]
      S.box(u - 0.5, u + 0.5, -hl - 0.18, -hl, 0.2, d.h - 0.5, wall)
      const s = e * half
      S.box(
        Math.min(s, s + e * 0.18),
        Math.max(s, s + e * 0.18),
        v - 0.5,
        v + 0.5,
        0.2,
        d.h - 0.5,
        wall,
      )
    }
    // Windows high in the front, over the portico's roof, and at the back.
    for (const [v, s] of [
      [hl, 1],
      [-hl, -1],
    ])
      for (const u of [-6.4, 0, 6.4]) {
        const [a, b] = [v + s * 0.03, v + s * 0.12]
        S.box(
          u - 1.2,
          u + 1.2,
          Math.min(a, b),
          Math.max(a, b),
          d.h - 3.1,
          d.h - 0.8,
          C.travertine,
        )
        S.box(u - 0.9, u + 0.9, v - 0.16, v + 0.16, d.h - 2.9, d.h - 1, PART.dark)
      }
  }
}
