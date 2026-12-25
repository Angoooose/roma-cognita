/**
 * Octavian's house on the Palatine going up, and the doubling of it that was never finished.
 *
 * - It was built "in a right-angled cut in the slopes of the Palatine", perhaps where older
 *   houses had stood (Pensabene and Gallocchio 2022, § 13), of squared tufa blocks together
 *   with concrete faced in tufa (Digital Augustan Rome, Domus: Augustus), round a court with
 *   columns.
 * - After the victory of September 36 BCE he began a second like it to the east. The first
 *   court's columns were being replaced in travertine to match, a covered gallery was to join
 *   them on the side towards the Circus, and most of the rooms behind were left unfinished
 *   (P. Gros 2009, § 6): without floors, some never emptied of the hill's own earth
 *   (P. Pensabene, interview, letture.org).
 *
 * What is left of the new wing when Apollo's terrace covers it is drawn by palatinus.ts.
 *
 * Guessed: how much stood in each year, how far the new wing had got and how high, its
 * rooms' lines, the roofs' form, and the yard and its scaffolds.
 */
import type * as THREE from 'three/webgpu'
import type { Frame } from './architecture.ts'
import { C, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { corners } from './raising.ts'
import { covering, drumDown } from './sosianus.ts'
import { beam, lag, rafters, type Rect, scaffold, SITE_COLOURS as SITE } from './works.ts'
import {
  ashlar,
  block,
  clutter,
  COL,
  cords,
  cubes,
  dirt,
  during,
  flat,
  heap,
  pit,
  rising,
  shed,
  type Site,
  stack,
} from './worksite.ts'

export interface Octavian {
  h: number
  courts: [number, number, number, number, boolean][]
  walk: number
}

const TUFA = SITE.tufa
const TRAVERTINE = C.travertine
/** Courses in the height of its walls. */
const HIGH = 14
const T = 0.7
/** Its first building; the doubling has one year. */
const YEARS = 3

/** `finished` builds the house as it stood when he lived in it. */
export function octavian(
  F: Frame,
  d: Octavian,
  w: number,
  l: number,
  face: THREE.Color,
  finished: (S: Frame) => void,
) {
  const to = F.b.works?.to ?? 0
  const from = F.b.works?.from ?? 0
  if (to === from) {
    during(F, 1, 0, 0, (S) => {
      finished(S)
      wing(S, d, w)
      clutter(S, () => refit(S, d))
    })
    return
  }
  for (let i = 0; i < YEARS; i++)
    during(F, YEARS, i, i, (S) => {
      house(S, d, w, l, face, i)
      clutter(S, () => yard(S, d, w, l, i))
    })
}

/** The court and the walk round it, inside its columns and out. */
function court(d: Octavian): { inner: Rect; outer: Rect } {
  const [cw, cl, cu, cv] = d.courts[0]
  const k = d.walk
  const inner: Rect = [cu - cw / 2, cu + cw / 2, cv - cl / 2, cv + cl / 2]
  return { inner, outer: [inner[0] - k, inner[1] + k, inner[2] - k, inner[3] + k] }
}

/** The first house: walls, the court's columns, then its roofs. */
function house(F: Site, d: Octavian, w: number, l: number, face: THREE.Color, i: number) {
  const H = d.h
  const c = H / HIGH
  const { inner, outer } = court(d)
  const [hw, hl] = [w / 2, l / 2]
  const [, , o2, o3] = outer
  flat(F, corners([-hw - 0.5, hw + 0.5, -hl - 0.5, hl + 0.5]), 0.06, RAW.earth, COL.earth)
  const n = [3, 9, HIGH][i]
  const deep = -F.deep
  // The great rooms side by side at the back, and the smaller ones behind them.
  const m = -hl + 7
  const cross = [-10.4, -4.6, 6.6, 12.4]
  const walls: [Rect, number][] = [
    [[-hw, hw, -hl, -hl + T], 3],
    [[-hw, -hw + T, -hl + T, hl], 1],
    [[hw - T, hw, -hl + T, hl], 0],
    [[-hw + T, hw - T, m, m + T], 1],
    ...cross.map((u, k): [Rect, number] => [
      [u, u + T, k % 2 ? -hl + T : m + T, o2 - T],
      k % 2 ? 0 : -1,
    ]),
    [[-hw + T, hw - T, o3, hl], -2],
  ]
  // The wall the rooms open through on the court, a wide mouth before each.
  const mouths: [number, number][] = [
    [-15.4, -12],
    [-8.4, -5.8],
    [-1.6, 4.2],
    [8.4, 11],
    [14.2, 16],
  ]
  const cuts = [-hw + T, ...mouths.flat(), hw - T]
  for (let k = 0; k < cuts.length; k += 2)
    walls.push([[cuts[k], cuts[k + 1], o2 - T, o2], -1])
  for (const [k, [r, more]] of walls.entries())
    rising(
      F,
      r,
      0,
      Math.min(HIGH, Math.max(1, n + more)) + (i === 2 ? 2 : 0),
      HIGH,
      c,
      TUFA,
      k * 5 + i,
      deep,
    )
  if (i === 2)
    for (const [u0, u1] of mouths)
      F.box(u0, u1, o2 - T, o2, H * 0.72, H, SITE.core, SITE.core, true)
  if (i === 0) {
    // Lines strung where the court is to be.
    const ring = [...corners(inner), corners(inner)[0]]
    for (let k = 0; k < 4; k++) cords(F, ring[k], ring[k + 1])
    return
  }
  columns(F, inner, H, face, i === 1 ? 0.55 : 1)
  if (i === 1) return
  // Beams over the columns, trusses over every range, tiles on the back and one side.
  const D = 0.6
  for (const r of [
    [inner[0] - D, inner[1] + D, inner[2] - D, inner[2]],
    [inner[0] - D, inner[1] + D, inner[3], inner[3] + D],
    [inner[0] - D, inner[0], inner[2], inner[3]],
    [inner[1], inner[1] + D, inner[2], inner[3]],
  ])
    F.box(r[0], r[1], r[2], r[3], H - D, H, SITE.timber, SITE.timber, true)
  const range = (S: Site, half: number, a: number, b: number, tiled: number) => {
    const rise = half * 0.32
    rafters(S, -half, half, a, b, H, H + rise)
    if (tiled > a) {
      covering(S, half, a, tiled, H + 0.05, rise, C.roofTemple)
      covering(S, half, tiled + 1.6, Math.min(b, tiled + 6), H, rise, null)
    }
  }
  const [bv, bw] = [(-hl + inner[2]) / 2, (inner[2] + hl) / 2]
  range(F.sub(0, bv, Math.PI / 2), bw, -hw, hw, hw * 0.4)
  for (const [k, [u0, u1]] of [
    [-hw, inner[0]],
    [inner[1], hw],
  ].entries())
    range(F.sub((u0 + u1) / 2, 0), (u1 - u0) / 2, inner[2] + 0.5, hl, k ? 0 : 14)
}

/** Its colonnade, as far round as share `t`; the last ones going up drum by drum. */
function columns(F: Site, [u0, u1, v0, v1]: Rect, H: number, col: THREE.Color, t: number) {
  const at: [number, number][] = []
  const n = 7
  const e = 0.3
  for (let k = 0; k < n; k++) at.push([u0 - e, v1 + e - ((v1 - v0 + 2 * e) * k) / n])
  for (let k = 0; k < n; k++) at.push([u0 - e + ((u1 - u0 + 2 * e) * k) / n, v0 - e])
  for (let k = 0; k < n; k++) at.push([u1 + e, v0 - e + ((v1 - v0 + 2 * e) * k) / n])
  for (let k = 0; k < n; k++) at.push([u1 + e - ((u1 - u0 + 2 * e) * k) / n, v1 + e])
  for (const [k, [u, v]] of at.entries()) {
    const s = k / at.length
    if (s > t) break
    if (t < 1 && s > t - 0.25)
      F.drum(
        u,
        v,
        0.27,
        0.25,
        0,
        0.5 + lag(k) * (H - 2.5),
        12,
        col,
        col,
        0,
        Math.PI * 2,
        true,
      )
    else F.column(u, v, 0.5, 0.06, H - 0.72, 'tuscan', col)
  }
}

/** The second court to the east, as it stood when the work was stopped. */
function wing(F: Site, d: Octavian, w: number) {
  const H = d.h
  const c = H / HIGH
  const [cw, cl, cu, cv] = d.courts[0]
  const inner: Rect = [cu - 36.5 - cw / 2, cu - 36.5 + cw / 2, cv - cl / 2, cv + cl / 2]
  const k = d.walk
  const [o0, o2, o3] = [inner[0] - k, inner[2] - k, inner[3] + k]
  const east = o0 - 5.4
  const back = o2 - 6.4
  const west = -w / 2 - 1.8
  flat(F, corners([east - 1, -w / 2, back - 1, o3 + 1]), 0.05, RAW.earth, COL.earth)
  const walls: [Rect, number][] = [
    [[east, west, back, back + T], 10],
    [[east, east + T, back + T, o3], 7],
    // Its rooms towards the hill and the east, and the wall they open through.
    ...[-46.6, -40, -30.6, -24].map((u, j): [Rect, number] => [
      [u, u + T, back + T, o2 - T],
      9 - j,
    ]),
    ...[2.4, 9, 15.6].map((v, j): [Rect, number] => [
      [east + T, o0 - T, v, v + T],
      6 - j * 1.6,
    ]),
    ...(
      [
        [east + T, -48.6],
        [-46, -42],
        [-39, -36.4],
        [-33.2, -29.4],
        [-27, -22.6],
        [-20.8, west],
      ] as [number, number][]
    ).map(([a, b], j): [Rect, number] => [[a, b, o2 - T, o2], 8 - (j % 3)]),
    ...(
      [
        [o2, 1.4],
        [4, 8],
        [10.6, 14.4],
        [17, o3],
      ] as [number, number][]
    ).map(([a, b], j): [Rect, number] => [[o0 - T, o0, a, b], 6 - j]),
    // The entrance between the two courts, begun.
    [[west, west + T, o2, o3], 4],
  ]
  for (const [j, [r, n]] of walls.entries())
    rising(F, r, 0, n, HIGH, c, j % 4 === 1 ? SITE.core : TUFA, j * 7 + 50, -F.deep)
  // The gallery along the front of both, its first courses of squared stone.
  for (const [j, [a, b]] of [
    [o0, -40],
    [-39.4, -29],
    [-28.4, west],
  ].entries())
    rising(F, [a, b, o3, o3 + 1], 0, 3 - j * 0.7, HIGH, c, TUFA, j + 90, -F.deep)
  // Rooms still full of the hill's own earth.
  for (const [u, v, r, h] of [
    [-43, back + 3.4, 2.7, 2.2],
    [-27, back + 3.2, 2.5, 1.7],
    [(east + o0) / 2, 5.9, 2.1, 1.6],
    [-49.8, back + 3, 2.2, 1.9],
  ])
    heap(F.sub(u, v), r, h, COL.earth, Math.round(h * 9))
  // Its columns of travertine, up on two sides, with a length of the tufa beam on them.
  columns(F, inner, H, TRAVERTINE, 0.62)
  const z = H - 0.66
  for (let j = 0; j < 3; j++) {
    const v = inner[3] - j * 3.2
    block(F, TUFA, inner[0] - 0.6, inner[0], v - 3.1, v + 0.1, z, z + 0.62)
  }
}

/** The men at work on both: the old court's columns being changed, the new one's yard. */
function refit(F: Site, d: Octavian) {
  const H = d.h
  const [cw, cl, cu, cv] = d.courts[0]
  // Props and poles along the old court's east side, its travertine drums beneath.
  const u = cu - cw / 2
  scaffold(
    F,
    [
      {
        a: [u + 1.2, cv - cl / 2 + 1],
        b: [u + 1.2, cv + cl / 2 - 1],
        inward: [-1, 0],
        reach: 1.4,
      },
    ],
    0,
    H - 0.5,
  )
  for (let k = 0; k < 5; k++)
    drumDown(
      F.sub(u + 3.2 + (k % 2) * 1.1, cv - 6 + k * 1.7, 0.2 * k),
      0.3,
      1.3,
      TRAVERTINE,
    )
  stack(F.sub(cu + 2, cv + 5, 0.1), TRAVERTINE, 3, 2, 5)
  const N = F.sub(cu - 36.5, cv)
  scaffold(
    N,
    [{ a: [-cw / 2 - 2.4, -9], b: [-cw / 2 - 2.4, 10], inward: [1, 0], reach: 1.4 }],
    0,
    H + 0.6,
  )
  shed(N.sub(4.6, -5.4))
  pit(N.sub(-3.4, 5))
  heap(N.sub(-5.4, -4.6), 2, 1.1, COL.pozzolana, 6)
  heap(N.sub(6, 6.4), 2.4, 1.3, COL.earth, 9)
  cubes(N.sub(0.6, -1), 4)
  cubes(N.sub(3.6, 0.4, 0.2), 6)
  stack(N.sub(-4.8, 0.6, 1.5), TUFA, 3, 2, 8)
  for (let k = 0; k < 4; k++)
    drumDown(N.sub(5.6 + (k % 2), 1 + k * 1.1, 0.1 * k), 0.3, 1.3, TRAVERTINE)
  timbers(N.sub(0, 8.6, Math.PI / 2), 7, 3)
  cart(N.sub(7.4, 9, 0.5), true, 3)
}

/** The first house's yard, in its court and on the open side. */
function yard(F: Site, d: Octavian, w: number, l: number, i: number) {
  const [, , cu, cv] = d.courts[0]
  const at = (u: number, v: number, turn = 0) => F.sub(cu + u, cv + v, turn)
  const out: Rect = [-w / 2 - 9, -w / 2 - 0.6, -l / 2 + 4, l / 2 - 4]
  dirt(F, out, 31)
  if (i === 0) {
    // The hill cut back, its earth carted off, and what older houses stood there pulled down.
    heap(at(-3, -2), 3.4, 1.8, COL.earth, 2)
    heap(at(5, 5), 2.8, 1.3, COL.earth, 7)
    heap(at(5, -6), 2.4, 1, COL.rubble, 5)
    ashlar(F, [-w / 2 - 6, -w / 2 - 5.4, -8, -1], 0, 1.2, 0.4, SITE.core)
    ashlar(F, [-w / 2 - 5.4, -w / 2 - 2, -8, -7.4], 0, 0.8, 0.4, SITE.core)
    cart(at(-3.4, 6.8, 0.6), true, 1)
    stack(F.sub(-w / 2 - 5, 8, 1.5), TUFA, 3, 2, 3)
    return
  }
  pit(at(-3, 3))
  heap(at(3.4, 3.4), 2, 1.1, COL.pozzolana, i)
  cubes(at(-1, -3), i)
  cubes(at(2.4, -4, 0.2), i + 3)
  shed(F.sub(-w / 2 - 5, -8, Math.PI / 2))
  stack(F.sub(-w / 2 - 5, 2, 1.5), TUFA, 3, i === 1 ? 2 : 1, 4)
  if (i === 1) {
    scaffold(
      F,
      [{ a: [-w / 2 - 1.3, -l / 2], b: [-w / 2 - 1.3, l / 2], inward: [1, 0], reach: 1.2 }],
      0,
      d.h * 0.8,
    )
    return
  }
  timbers(F.sub(-w / 2 - 5, 9, 0.05), 8, 2)
  for (let k = 0; k < 4; k++)
    at(-5 + k * 1.9, 7.4).box(-0.7, 0.7, -0.4, 0.4, 0, 0.8, SITE.tiles)
  beam(F, [cu - 6, cv - 7, 0.2], [cu + 2, cv - 8, 0.2], 0.26, SITE.timber)
}
