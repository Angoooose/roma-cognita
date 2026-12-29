/**
 * The portico behind the stage of Balbus' theatre, called his crypta by the 4th century, and
 * how it went up with the theatre from 18 to 14 BCE.
 *
 * Known (Facchin 2011, p. 41, n. 95; Stanford, fr. 30abc): three sides round a court open to
 * the theatre, 93.60 m long in all. Its north wall was of thirteen courses, eleven of yellow
 * Grotta Oscura tufa, one of travertine and one of red tufa, some 7.70 m high, with a wall
 * faced in brick, probably plastered, over it; along its middle rectangular niches turned
 * out and in by turns, and flat piers standing out beyond them. Its walks were arcaded. In
 * its east side a half-round exedra with six columns in it, and in the middle of the court
 * an oblong building nobody has dug.
 *
 * Guessed: the other walls after the north one, the arches' width, the roofs, everything of
 * the building in the court but its place, the court's walks and planting, and how much stood
 * in each year.
 */
import * as THREE from 'three/webgpu'
import { Frame, PART } from './architecture.ts'
import { C, type Pt, RAW, SKIN } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { drumDown } from './sosianus.ts'
import { beam, hoist, scaffold, SITE_COLOURS as SITE } from './works.ts'
import { type Plot, plot, plotRing } from './horti.ts'
import {
  ashlar,
  clutter,
  COL,
  cords,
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

export interface Crypta {
  /** How deep its walks are, and how wide a bay of their arches is. */
  depth: number
  bay: number
  /** Its exedra: how wide its half-round is, and how many columns stand in it. */
  exedra: { r: number; columns: number }
  /** The building in its court: across, along, high. */
  middle: [number, number, number]
}

const GRAVEL = new THREE.Color('#CDC09D')
const YELLOW = new THREE.Color('#CDBD98')
const RED = new THREE.Color('#A9795F')
const COURSES = 13
const COURSE = 7.7 / COURSES
const HIGH = 7.7
/** The plastered wall over the courses, and the eaves on the court's side. */
const TOP = 9.8
const EAVES = 8.1
const THICK = 1.1

interface Stage {
  /** Courses of its walls, the plastered wall over them, and how far along they have got. */
  courses: number
  over: boolean
  /** Shares of its arches, of the vault behind them, of its tiles. */
  arches: number
  vault: number
  roof: number
}
const DONE: Stage = { courses: COURSES, over: true, arches: 1, vault: 1, roof: 1 }

/** One side, seen from the court: its wall at v = 0, running from u0 to u1. */
interface Side {
  S: Site
  len: number
  /** Whether another side meets it at its first end, and its last. */
  inA: boolean
  inB: boolean
  /** Half the width of an opening through its wall, into the exedra. */
  gap: number
  niched: boolean
  seed: number
}

const sidesOf = (F: Site, d: Crypta, w: number, l: number): Side[] => [
  // North, east, south; its front, open, looks west to the theatre.
  {
    S: F.sub(w / 2, 0, -Math.PI / 2),
    len: l,
    inA: true,
    inB: false,
    gap: 0,
    niched: true,
    seed: 3,
  },
  {
    S: F.sub(0, -l / 2, 0),
    len: w,
    inA: true,
    inB: true,
    gap: d.exedra.r,
    niched: false,
    seed: 17,
  },
  {
    S: F.sub(-w / 2, 0, Math.PI / 2),
    len: l,
    inA: false,
    inB: true,
    gap: 0,
    niched: false,
    seed: 29,
  },
]

/** A wall of its three stones from u0 to u1, `n` courses of it laid. */
function wall(
  S: Site,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  n: number,
  seed: number,
) {
  if (n < COURSES)
    rising(S, [u0, u1, v0, v1], 0, Math.min(n, 11), 11, COURSE, YELLOW, seed, -S.deep)
  else {
    ashlar(S, [u0, u1, v0, v1], -S.deep, 11 * COURSE, COURSE, YELLOW, false)
    ashlar(S, [u0, u1, v0, v1], 11 * COURSE, 12 * COURSE, COURSE, C.travertine, false)
    ashlar(S, [u0, u1, v0, v1], 12 * COURSE, HIGH, COURSE, RED)
  }
}

function side(q: Side, d: Crypta, g: Stage, face: THREE.Color, shade: THREE.Color) {
  const { S, len, inA, inB, gap, niched, seed } = q
  const [a, b] = [-len / 2, len / 2]
  const [w0, w1] = [a - (inA ? THICK : 0), b + (inB ? THICK : 0)]
  const runs: Pt[] = gap
    ? [
        [w0, -gap],
        [gap, w1],
      ]
    : [[w0, w1]]
  for (const [k, [p, r]] of runs.entries()) {
    wall(S, p, r, -THICK, 0, g.courses, seed + k)
    if (g.over) S.box(p, r, -THICK + 0.1, -0.05, HIGH, TOP, shade)
  }
  if (g.courses >= COURSES) {
    // Outside: niches along the north side's middle, flat piers everywhere else.
    const O = S.sub(0, -THICK, Math.PI)
    const mid = niched ? 13.5 : 0
    if (niched)
      for (let k = 0; k < 5; k++) {
        const u = (k - 2) * 6
        wall(O, u - 1.2, u + 1.2, 0, 1.5, COURSES, 1)
        O.box(u - 1.3, u + 1.3, 0, 1.6, HIGH, HIGH + 0.25, face)
      }
    const n = Math.round(len / 5.2)
    for (let k = 0; k <= n; k++) {
      const u = a + 0.6 + ((len - 1.2) * k) / n
      if (Math.abs(u) < mid + 1 || (gap && Math.abs(u) < gap + 1)) continue
      wall(O, u - 0.55, u + 0.55, 0, 0.45, COURSES, 1)
      O.box(u - 0.65, u + 0.65, 0, 0.55, HIGH, HIGH + 0.25, face)
    }
  }
  if (g.arches <= 0) return
  // Its arches to the court, and the piers down its middle that carry the two vaults.
  const from = a + (inA ? d.depth : 0)
  const to = b - (inB ? d.depth : 0)
  const n = Math.max(1, Math.round(((to - from) / d.bay) * g.arches))
  const bay = (to - from) / Math.max(1, Math.round((to - from) / d.bay))
  const Q = S.sub(0, d.depth, Math.PI)
  S.box(from, to, 0, d.depth, -0.2, 0.3, C.travertine)
  // In the turned frame the first end is at the other hand.
  Q.arcade(
    -from - n * bay,
    -from,
    0,
    0.9,
    0.3,
    [{ h: EAVES - 0.3, order: null, open: true, pier: 1.1 }],
    bay,
    face,
    undefined,
    undefined,
    0,
    face,
    false,
  )
  const m = d.depth * 0.5
  for (let k = 0; k <= n; k++) {
    const u = from + k * bay
    S.box(u - 0.45, u + 0.45, m - 0.45, m + 0.45, 0.3, 5.2, YELLOW)
    S.box(u - 0.6, u + 0.6, m - 0.6, m + 0.6, 5.2, 5.6, C.travertine)
  }
  if (g.vault <= 0) return
  const end = from + (to - from) * g.vault
  S.box(from, end, 0, d.depth - 0.9, 7.2, HIGH, shade, COL.concrete, true)
  S.box(from, end, m - 0.4, m + 0.4, 5.6, 7.2, shade)
  if (g.roof <= 0) {
    for (let u = from + 1; u < end; u += 3)
      beam(S, [u, 0, 6.9], [u, d.depth - 0.9, 6.9], 0.2, SITE.timber)
    return
  }
  // Its tiles, sloping to the court, mitred where two sides meet.
  const down = d.depth + 0.8
  const z = (v: number) => TOP - 0.3 + ((EAVES + 0.1 - TOP + 0.3) * v) / down
  const reach = a + (b - a) * g.roof
  const look = S.b.look
  S.b.look = SKIN.roof * 10 + 0.4
  const e0 = inA ? a + down : a
  const e1 = g.roof >= 1 ? (inB ? b - down : b) : reach
  const top1 = g.roof >= 1 ? b : reach
  S.skinQuad(
    [a, 0, z(0), 0, 0, down],
    [top1, 0, z(0), top1 - a, 0, down],
    [e1, down, z(down), e1 - a, down, down],
    [e0, down, z(down), e0 - a, down, down],
    C.roofTemple,
  )
  S.b.look = look
}

/** The half-round behind the east walk, its columns and its roof. */
function exedra(
  S: Site,
  d: Crypta,
  l: number,
  g: Stage,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const { r, columns } = d.exedra
  const Q = S.sub(0, -l / 2)
  const [a0, a1] = [Math.PI, Math.PI * 2]
  const h = Math.min(HIGH, g.courses * COURSE)
  if (h <= 0) return
  Q.ring(0, 0, r, r + THICK, -Q.deep, h, 28, YELLOW, YELLOW, a0, a1)
  if (g.over) Q.ring(0, 0, r, r + THICK - 0.1, HIGH, TOP, 28, shade, shade, a0, a1)
  if (g.arches <= 0) return
  Q.drum(0, 0, r, r, -0.2, 0.3, 28, C.travertine, C.travertine, a0, a1)
  for (let k = 0; k < columns; k++) {
    const a = a0 + (Math.PI * (k + 0.5)) / columns
    Q.column(
      Math.cos(a) * (r - 2.8),
      Math.sin(a) * (r - 2.8),
      0.75,
      0.3,
      6.4,
      'corinthian',
      face,
    )
  }
  if (g.vault <= 0) return
  Q.ring(0, 0, r - 3.3, r - 2.3, 6.7, HIGH, 28, face, face, a0, a1)
  if (g.roof <= 0) return
  // Drawn tiled over the walk behind its columns, its middle open to the sky.
  for (let k = 0; k < 28; k++) {
    const p = (q: number, m: number, z: number) => {
      const a = a0 + (Math.PI * m) / 28
      return [Math.cos(a) * q, Math.sin(a) * q, z]
    }
    Q.quad(
      p(r - 3.6, k, HIGH + 0.2),
      p(r - 3.6, k + 1, HIGH + 0.2),
      p(r + 0.2, k + 1, TOP - 0.3),
      p(r + 0.2, k, TOP - 0.3),
      C.roofTemple,
    )
  }
}

/** The building in the court, a plain hall with a porch, since only its place is known. */
function middle(S: Site, d: Crypta, face: THREE.Color, done: number) {
  const [w, l, h] = d.middle
  const porch = 4
  const [front, wall] = [l / 2, l / 2 - porch]
  S.box(-w / 2 - 0.8, w / 2 + 0.8, -l / 2 - 0.8, l / 2 + 0.8, -S.deep, 0.75, C.travertine)
  S.box(-w / 2 - 0.6, w / 2 + 0.6, -l / 2 - 0.6, l / 2 + 0.6, 0.75, 1, face)
  if (done <= 0.4) return
  const top = 1 + h * done
  S.box(-w / 2, w / 2, -l / 2, wall, 1, top, face, face)
  if (done < 1) return
  S.steps(-w * 0.3, w * 0.3, front + 0.8, front + 2.4, 0, 1, '+v', C.travertine)
  S.quad(
    [-1.4, wall + 0.04, 1],
    [1.4, wall + 0.04, 1],
    [1.4, wall + 0.04, 4.9],
    [-1.4, wall + 0.04, 4.9],
    PART.door,
  )
  // Four columns across the porch, and the beam they carry back to the walls.
  const D = Frame.diameter(h - 0.9, 'ionic')
  for (let k = 0; k < 4; k++)
    S.column(-w / 2 + D + ((w - 2 * D) * k) / 3, front - D, D, 1, h - 0.9, 'ionic', face)
  const sill = 1 + h - 0.9
  S.box(
    -w / 2,
    w / 2,
    front - 1.5 * D,
    front - 0.5 * D + 0.1,
    sill,
    1 + h,
    face,
    face,
    true,
  )
  for (const s of [-1, 1]) {
    const [a, b] = [s * (w / 2 - D * 1.5), s * (w / 2)].sort((x, y) => x - y)
    S.box(a, b, wall, front - 1.4 * D, sill, 1 + h, face, face, true)
  }
  S.roof(-w / 2 - 0.4, w / 2 + 0.4, -l / 2 - 0.4, l / 2 + 0.4, 1 + h, {
    along: 'v',
    tiles: C.roofTemple,
    gable: face,
    acroteria: false,
  })
}

/** How far in from its porticoes the court's planting begins, and half its cross walks' width. */
const WALK = { round: 4.5, cross: 2.5, middle: 5 }

/**
 * The court's ground: walks of gravel under its porticoes, across it and round the building
 * in the middle, a gutter of travertine for what falls from the eaves, and plots of low
 * planting between them, along `share` of it. Vitruvius would have the space between the
 * porticoes behind a stage "ornamented with verdure", its walks drained and strewn with
 * gravel (5.9.5–7); nothing is known of this one, so all of it is a guess.
 */
function court(S: Site, d: Crypta, w: number, l: number, share = 1) {
  const [u1, v0, v1] = [w / 2 - d.depth, -l / 2 + d.depth, l / 2]
  S.box(-u1, u1, v0, v1, -S.deep, 0.08, C.sand, null)
  flat(S, plotRing(-u1, u1, v0, v1), 0.12, RAW.earth, GRAVEL)
  const t = 0.7
  for (const [a, b, e, f] of [
    [-u1, -u1 + t, v0, v1],
    [u1 - t, u1, v0, v1],
    [-u1 + t, u1 - t, v0, v0 + t],
  ])
    S.box(a, b, e, f, 0, 0.2, C.travertine)
  const near = d.middle[0] / 2 + WALK.middle
  const far = u1 - WALK.round
  const half = (far - near - WALK.cross) / 2
  const [first, last] = [v0 + WALK.round, v1 - WALK.round]
  const rows = 3
  const deep = (last - first - (rows - 1) * WALK.cross) / rows
  const kinds: Plot['kind'][] = ['laurels', 'beds', 'turf', 'beds', 'laurels', 'beds']
  for (const s of [-1, 1])
    for (let k = 0; k < rows; k++)
      for (const j of [0, 1]) {
        if ((k * 2 + j) / (rows * 2) >= share) continue
        const v = first + k * (deep + WALK.cross)
        const u = near + j * (half + WALK.cross)
        const [a, b] = [s * u, s * (u + half)].sort((x, y) => x - y)
        const ring = plotRing(a, b, v, v + deep)
        plot(S, { ring, kind: kinds[k * 2 + j] }, k * 7 + j * 3 + s, 1)
      }
}

export function crypta(
  F: Frame,
  d: Crypta,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const S = new Site(F)
  court(S, d, w, l)
  for (const q of sidesOf(S, d, w, l)) side(q, d, DONE, face, shade)
  exedra(S, d, l, DONE, face, shade)
  middle(S, d, face, 1)
}

// --- its works -------------------------------------------------------------------------------

/** What stands in each year from 18 to 14 BCE, of the north side; the east and south follow it. */
const YEAR: Stage[] = [
  { courses: 0, over: false, arches: 0, vault: 0, roof: 0 },
  { courses: 6, over: false, arches: 0, vault: 0, roof: 0 },
  { courses: 13, over: false, arches: 0.4, vault: 0, roof: 0 },
  { courses: 13, over: true, arches: 1, vault: 0.6, roof: 0 },
  { courses: 13, over: true, arches: 1, vault: 1, roof: 0.65 },
]
const LAG = [0, 1, 2]

export function cryptaWorks(
  F: Frame,
  d: Crypta,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  yearly(F, YEAR.length, (S, i) => {
    trodden(S, [-w / 2 - 5, w / 2 + 5, -l / 2 - 14, l / 2 + 1], 6, (u, v) =>
      Math.max(Math.abs(u) - w / 2, Math.abs(v) - l / 2),
    )
    for (const [k, q] of sidesOf(S, d, w, l).entries()) {
      const late = YEAR[i]
      const early = YEAR[Math.max(0, i - 1)]
      const t = LAG[k] / 2
      const mix = (x: number, y: number) => x + (y - x) * t
      const g: Stage = {
        courses: Math.round(mix(late.courses, early.courses)),
        over: k === 2 ? early.over : late.over,
        arches: mix(late.arches, early.arches),
        vault: mix(late.vault, early.vault),
        roof: k ? early.roof : late.roof,
      }
      if (g.courses > 0) side(q, d, g, face, shade)
      if (!i) lines(q, d)
    }
    if (i) exedra(S, d, l, YEAR[i - 1], face, shade)
    if (i > 1) middle(S, d, face, [0, 0, 0.1, 0.6, 1][i])
    // Its court laid out last, planted from the east.
    if (i === 4) court(S, d, w, l, 0.5)
    clutter(S, () => yard(S, d, w, l, face, i))
  })
}

/** The first year: its walls' lines dug, the north one's cast. */
function lines({ S, len, gap, niched }: Side, d: Crypta) {
  const box = (a: number, b: number, v0: number, v1: number): Pt[] => [
    [a, v0],
    [b, v0],
    [b, v1],
    [a, v1],
  ]
  const [a, b] = [-len / 2, len / 2]
  for (const [v0, v1] of [
    [-THICK - 0.5, 0.4],
    [d.depth - 1.4, d.depth + 0.3],
  ] as Pt[])
    for (const [p, q] of gap && v0 < 0
      ? [
          [a, -gap],
          [gap, b],
        ]
      : [[a, b]]) {
      const cast = niched && v0 < 0
      flat(
        S,
        box(p, q, v0, v1),
        cast ? 0.3 : 0.14,
        cast ? RAW.concrete : RAW.earth,
        cast ? COL.concrete : COL.pit,
      )
      clutter(S, () => {
        if (!cast) cords(S, [p, v1 + 0.4], [q, v1 + 0.4])
      })
    }
}

function yard(S: Site, d: Crypta, w: number, l: number, face: THREE.Color, i: number) {
  const [U, V] = [w / 2 - d.depth - 4, l / 2 - d.depth - 4]
  for (let k = 0; k < [6, 9, 7, 4, 1][i]; k++)
    stack(
      S.sub(-U + (k % 3) * 6, -V + 4 + Math.floor(k / 3) * 5, 0.1 * k),
      k % 4 === 3 ? C.travertine : YELLOW,
      3,
      2,
      k + i,
    )
  // What was left of the houses that stood here.
  if (i < 2)
    for (let k = 0; k < 7 - i * 4; k++)
      heap(
        S.sub(4 + (k % 3) * 9, V - 4 - Math.floor(k / 3) * 8),
        2.8,
        1.3,
        COL.rubble,
        k + 9,
      )
  for (let k = 0; k < [1, 3, 3, 3, 1][i]; k++) pit(S.sub(U - 3 - k * 6, -V + 6, 0.05))
  for (let k = 0; k < [1, 3, 4, 3, 1][i]; k++)
    heap(S.sub(U - 3 - k * 5, -V + 12), 2.2, 1.2, k % 2 ? COL.rubble : COL.pozzolana, k)
  if (i > 1 && i < 4)
    for (let k = 0; k < 5; k++)
      drumDown(S.sub(-8 + k * 3, -V + 2, 0.3 * k), 0.38, 1.6, face)
  cubes(S.sub(U - 8, -V + 18, 0.2), i)
  timbers(S.sub(-U + 4, V - 12, 0.1), 7, i)
  if (i < 4) cart(S.sub(-U + 14, V - 6, 1.2), i % 2 > 0, i)
  if (!i) return
  const N = S.sub(w / 2, 0, -Math.PI / 2)
  if (i < 4) {
    const u = [0, -12, 10, 26][i]
    hoist(
      N,
      { foot: [u, d.depth + 5], spread: [1, 0], head: [u, 0, 14] },
      YELLOW,
      0,
      3,
      0.4,
    )
  }
  if (i === 1 || i === 2)
    scaffold(
      N,
      [{ a: [-l / 2 + 14, 1.3], b: [l / 2 - 4, 1.3], inward: [0, -1], reach: 1.1 }],
      0,
      i === 1 ? 4.5 : 9,
    )
  if (i === 3)
    scaffold(
      S.sub(-w / 2, 0, Math.PI / 2),
      [
        {
          a: [-l / 2 + 4, -THICK - 1.6],
          b: [l / 2 - 14, -THICK - 1.6],
          inward: [0, 1],
          reach: 1,
        },
      ],
      0,
      TOP,
    )
}
