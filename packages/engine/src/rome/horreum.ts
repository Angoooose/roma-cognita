/**
 * Agrippa's warehouses under the Palatine, and their works.
 *
 * Known: a court "surrounded with rectangular chambers of opus quadratum … decorated with
 * engaged columns of the Corinthian order of Augustan date" (Platner and Ashby, p. 260), of
 * tufa, with a portico of travertine before them (Stanford, Pictorial Dictionary fig. 588);
 * a rough square, with about thirty shops (University of Tübingen); more than one storey
 * (Digital Augustan Rome). The court's sides and the shops' width are measured on the walls
 * as OpenStreetMap maps them.
 *
 * Guessed: how deep the shops and the portico were, every height, the upper storey's walls and
 * windows, the roof, the way in, and the years of the works and what each had reached.
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { C, type Pt, RAW, SKIN } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { beam, hoist, lag, scaffold, SITE_COLOURS as SITE } from './works.ts'
import {
  clutter,
  COL,
  cubes,
  flat,
  heap,
  pit,
  rising,
  shed,
  type Site,
  stack,
  trodden,
  yearly,
} from './worksite.ts'

export interface Horreum {
  /** The court to the shops' fronts, across and along. */
  court: Pt
  /** How deep the portico before the shops is, and how many shops (its `rooms`) stand on a side. */
  portico: number
  rooms: number
  /** The two storeys' heights. */
  storeys: Pt
}

const THICK = 0.6
const COURSE = 0.6
const TUFA = SITE.tufa
const FLOOR = new THREE.Color('#BD9C82')

/** How far it has got, each part by share. */
interface Stage {
  walls: number
  arches: number
  upper: number
  floor: boolean
  roof: number
}
const DONE: Stage = { walls: 1, arches: 1, upper: 1, floor: true, roof: 1 }

/** One of its four sides, seen from the court: u along it, v out from the court's edge. */
interface Side {
  S: Frame
  /** The shops' front line's length, and how deep all of it is from the portico's face. */
  len: number
  gate: boolean
  k: number
}

function sides(F: Frame, d: Horreum): Side[] {
  const [cu, cv] = d.court
  return [0, 1, 2, 3].map((k) => ({
    S: F.sub(0, 0, (k * Math.PI) / 2).sub(0, (k % 2 ? cu : cv) / 2),
    len: k % 2 ? cv : cu,
    gate: k === 0,
    k,
  }))
}

const depth = (d: Horreum, w: number) => (w - d.court[0]) / 2

export function horreum(F: Frame, d: Horreum, w: number, _l: number, face: THREE.Color) {
  whole(F, d, w, face, DONE)
  const [a, b] = [d.court[0] / 2 - d.portico, d.court[1] / 2 - d.portico]
  // Small bricks on edge, in a herringbone too fine to draw.
  F.box(-a, a, -b, b, -1, 0.12, FLOOR, null)
  goods(F, d)
}

function whole(F: Frame, d: Horreum, w: number, face: THREE.Color, g: Stage) {
  for (const s of sides(F, d)) side(s, d, depth(d, w), face, g)
}

function side(
  { S, len, gate, k }: Side,
  d: Horreum,
  deep: number,
  face: THREE.Color,
  g: Stage,
) {
  const [h1, h2] = d.storeys
  const n = d.rooms
  const bay = len / n
  const [a, b] = [-len / 2, len / 2]
  const mid = (n - 1) / 2
  const isGate = (j: number) => gate && j === mid
  const full = Math.round(h1 / COURSE)
  const c = h1 / full
  const lay = Math.round(full * g.walls)
  const plinth = -S.deep
  const wall = (r: [number, number, number, number], seed: number) =>
    rising(S as Site, r, 0, lay, full, c, TUFA, seed + k * 13, plinth)
  if (lay > 0) {
    // The outer wall, whole from corner to corner, broken only by the way in.
    const out: Pt[] = gate
      ? [
          [a - deep, -bay / 2 + 0.6],
          [bay / 2 - 0.6, b + deep - THICK],
        ]
      : [[a - deep, b + deep - THICK]]
    out.forEach(([p, q], i) => wall([p, q, deep - THICK, deep], 3 + i))
    // The walls between shops, and their fronts either side of wide doors.
    for (let j = 0; j <= n; j++) {
      const u = a + bay * j
      wall([u - THICK / 2, u + THICK / 2, 0, deep - THICK], 20 + j)
      if (j === n || isGate(j)) continue
      wall([u + THICK / 2, u + bay * 0.2, 0, THICK], 40 + j)
      wall([u + bay * 0.8, u + bay - THICK / 2, 0, THICK], 60 + j)
    }
  }
  if (g.walls >= 1)
    for (let j = 0; j < n; j++) {
      const [p, q] = [a + bay * (j + 0.2), a + bay * (j + 0.8)]
      if (isGate(j)) {
        S.box(p - bay * 0.2, q + bay * 0.2, 0, deep, h1 - 1.1, h1, TUFA, TUFA, true)
        continue
      }
      S.box(p, q, 0, THICK, 3.4, h1, TUFA, TUFA, true)
      S.box(p, q, 0.12, THICK - 0.1, 3.1, 3.4, C.travertine, null, true)
      if (g.roof >= 1 && lag(j * 5 + k * 3) < 0.55) {
        // Its shutters closed: planks in a groove.
        S.box(p, q, 0.3, 0.38, 0, 3.1, PART.door)
      } else S.box(p, q, deep - THICK - 0.1, deep - THICK - 0.05, 0, 3.4, PART.dark, null)
    }
  // The portico: arches of travertine, a half-column on each pier.
  const P = d.portico
  if (g.arches > 0) {
    const m = Math.max(1, Math.round(n * g.arches))
    const half = len / 2 - P
    const step = (2 * half) / n
    S.arcade(
      -half,
      -half + step * m,
      -P,
      0.9,
      0,
      [{ h: h1, order: 'corinthian', open: true, pier: 1.25 }],
      step,
      C.travertine,
      PART.dark,
      undefined,
      0,
      C.travertine,
      false,
      true,
    )
  }
  if (g.floor) {
    const half = len / 2
    S.quad(
      [-half + P, -P + 0.9, h1 - 0.1],
      [half - P, -P + 0.9, h1 - 0.1],
      [half, 0, h1 - 0.1],
      [-half, 0, h1 - 0.1],
      SITE.timber,
    )
    if (g.upper <= 0)
      flat(
        S,
        [
          [-half + P, -P],
          [half - P, -P],
          [half + deep, deep],
          [-half - deep, deep],
        ],
        h1 + 0.05,
        RAW.concrete,
        COL.concrete,
      )
  } else if (g.arches > 0)
    for (let u = a + 0.8; u < b; u += 1.6)
      beam(S, [u, -P + 0.5, h1 - 0.2], [u, 0.3, h1 - 0.2], 0.2, SITE.timber)
  if (g.upper > 0) {
    const top = h1 + h2 * g.upper
    const [i, o] = [-P + 0.15, deep]
    S.box(a + P - 0.1, b - P + 0.1, i, i + 0.5, h1, top, face)
    S.box(a - o, b + o - THICK, o - 0.5, o, h1, top, face)
    if (g.upper >= 1)
      for (let j = 0; j < n; j++) {
        const step = (len - 2 * P) / n
        const u = a + P + step * (j + 0.5)
        S.box(u - 0.5, u + 0.5, i - 0.02, i + 0.1, h1 + 1.3, h1 + 2.8, PART.dark)
        S.box(u - 0.62, u + 0.62, i - 0.08, i + 0.08, h1 + 1.12, h1 + 1.3, C.travertine)
        const x = a + bay * (j + 0.5)
        S.box(x - 0.3, x + 0.3, o - 0.1, o + 0.02, h1 + 1.7, h1 + 2.6, PART.dark)
        if (!isGate(j)) S.box(x - 0.2, x + 0.2, o - 0.1, o + 0.02, 3.6, 4.4, PART.dark)
      }
  }
  if (gate && g.walls >= 1) {
    // The way in from the street, framed in travertine.
    for (const e of [-1, 1])
      S.box(
        Math.min(e * (bay / 2 - 0.7), e * (bay / 2 + 0.1)),
        Math.max(e * (bay / 2 - 0.7), e * (bay / 2 + 0.1)),
        deep - 0.5,
        deep + 0.25,
        plinth,
        h1 - 1.1,
        C.travertine,
      )
    S.box(
      -bay / 2 - 0.2,
      bay / 2 + 0.2,
      deep - 0.5,
      deep + 0.35,
      h1 - 1.1,
      h1 - 0.5,
      C.travertine,
    )
  }
  roof({ S, len, gate, k }, d, deep, g)
}

/** Its roof over shops and portico together, a ridge along each side, mitred at the corners. */
function roof({ S, len }: Side, d: Horreum, deep: number, g: Stage) {
  const top = d.storeys[0] + d.storeys[1]
  const [i, o] = [-d.portico - 0.5, deep + 0.5]
  const m = (i + o) / 2
  const rise = (o - i) * 0.17
  const at = (v: number) => len / 2 + v
  if (g.upper < 1) return
  if (g.roof < 1) {
    for (let u = -at(m); u <= at(m); u += 2.4) {
      beam(S, [u, i + 0.3, top], [u, m, top + rise - 0.2], 0.2, SITE.timber)
      beam(S, [u, o - 0.3, top], [u, m, top + rise - 0.2], 0.2, SITE.timber)
    }
    beam(S, [-at(m), m, top + rise - 0.2], [at(m), m, top + rise - 0.2], 0.24, SITE.timber)
  }
  if (g.roof <= 0) return
  const e = -1 + 2 * g.roof
  const look = S.b.look
  S.b.look = SKIN.roof * 10 + 0.4
  for (const [v, z] of [
    [i, 0],
    [o, 0],
  ] as Pt[]) {
    const run = Math.abs(m - v)
    const [p, q] = [at(v), at(m)]
    const [r, t] = [g.roof >= 1 ? p : p * e, g.roof >= 1 ? q : q * e]
    S.skinQuad(
      [-q, m, top + rise, p - q, 0, run],
      [t, m, top + rise, p + t, 0, run],
      [r, v, top + z, p + r, run, run],
      [-p, v, top + z, 0, run, run],
      C.roofTemple,
    )
  }
  S.b.look = look
}

/** Bales and jars set down in the court, and a cart unloading. */
function goods(F: Frame, d: Horreum) {
  const [a, b] = [d.court[0] / 2 - d.portico - 2.5, d.court[1] / 2 - d.portico - 2.5]
  clutter(F, () => {
    for (let k = 0; k < 14; k++) {
      const S = F.sub(-a + (k % 4) * 1.5, -b + Math.floor(k / 4) * 1.4, lag(k) * 0.5)
      S.box(
        -0.55,
        0.55,
        -0.4,
        0.4,
        0.14,
        0.75 + lag(k + 3) * 0.2,
        k % 3 ? SITE.rope : C.sand,
      )
    }
    cart(F.sub(a - 5, b - 6, 0.4), true, 2)
    cart(F.sub(a - 8, -b + 4, 2.1), false, 4)
  })
}

// --- its works -----------------------------------------------------------------------------

const YEAR: Stage[] = [
  { walls: 0.35, arches: 0, upper: 0, floor: false, roof: 0 },
  { walls: 1, arches: 0.6, upper: 0, floor: false, roof: 0 },
  { walls: 1, arches: 1, upper: 0.55, floor: true, roof: 0 },
  { walls: 1, arches: 1, upper: 1, floor: true, roof: 0.6 },
]

export function horreumWorks(
  F: Frame,
  d: Horreum,
  w: number,
  l: number,
  face: THREE.Color,
) {
  yearly(F, YEAR.length, (S, i) => {
    trodden(S, [-w / 2 - 6, w / 2 + 6, -l / 2 - 6, l / 2 + 8], 5, (u, v) =>
      Math.max(Math.abs(u) - w / 2, Math.abs(v) - l / 2),
    )
    whole(S, d, w, face, YEAR[i])
    clutter(S, () => yard(S, d, w, l, i))
  })
}

function yard(S: Site, d: Horreum, w: number, l: number, i: number) {
  const [a, b] = [d.court[0] / 2 - d.portico - 3, d.court[1] / 2 - d.portico - 3]
  for (let k = 0; k < [9, 8, 5, 2][i]; k++)
    stack(
      S.sub(-a + 2 + (k % 3) * 5, -b + 3 + Math.floor(k / 3) * 4.6, 0.1 * k),
      i > 0 && k % 2 ? C.travertine : TUFA,
      3,
      2,
      k + i * 3,
    )
  for (let k = 0; k < [2, 3, 2, 1][i]; k++)
    heap(S.sub(a - 2, -b + 3 + k * 6), 2.3, 1.2, k % 2 ? COL.rubble : COL.pozzolana, k)
  pit(S.sub(a - 8, -b + 4, 0.1))
  cubes(S.sub(a - 9, -b + 11, 0.3), i)
  timbers(S.sub(-2, b - 3, 1.5), 8, i)
  shed(S.sub(a - 4, b - 3, 0.2))
  cart(S.sub(-a + 3, b - 4, 0.8), i % 2 === 0, i)
  const H = d.storeys[0] + d.storeys[1]
  const [u, v] = [
    [a - 1, 0],
    [-a, 4],
    [2, -b],
    [6, b],
  ][i]
  const q = d.court[0] / 2
  const head: [number, number, number] = [
    i === 2 || i === 3 ? u : Math.sign(u) * q,
    i === 2 || i === 3 ? Math.sign(v) * (d.court[1] / 2) : v,
    [9, 11, 14, H + 6][i],
  ]
  hoist(S, { foot: [u, v], spread: i > 1 ? [1, 0] : [0, 1], head }, i ? C.travertine : TUFA)
  if (i > 0)
    scaffold(
      S,
      [
        {
          a: [-w / 2 - 1.4, -l / 2 + 3],
          b: [-w / 2 - 1.4, l / 2 - 3],
          inward: [1, 0],
          reach: 1.3,
        },
      ],
      0,
      [0, d.storeys[0], H - 1, H][i],
    )
}
