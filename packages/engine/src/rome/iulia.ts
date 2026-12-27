/**
 * The basilica on the south of the Forum going up: Caesar's, year by year from 54 to 47 BCE,
 * and Augustus's after the fire (`iuliaAugusti`), on the same lines. Caesar's was
 * dedicated "in an unfinished state" in 46 (Platner and Ashby, p. 79).
 *
 * What little is known of it was dug up by Fabbrini in 1960–64 and is published by Galli and
 * Ismaelli (Basilica Iulia I, 2022, pp. 260–268). It is all under the floor:
 * - It stood where the Basilica Sempronia had. Its footings were poured against the older
 *   building's walls of squared tufa (pp. 261, 268).
 * - They were strips of grey concrete 1.85 m wide, poured in open trenches, the stones set by
 *   hand against the trench's side (p. 260), and in places behind boards (p. 261).
 * - A drain floored and walled with slabs of dark tufa was built beside the northern one while
 *   the site was open, then buried (pp. 261–262). The builders worked off a floor of old roof
 *   tiles (p. 262).
 *
 * Guessed: everything over the floor, for "non ci sono elementi utili ad una concreta
 * proposta" (p. 268). It is drawn on the lines of the later building, as the finished model
 * is, its piers of travertine outside and tufa inside till they are plastered. Guessed too:
 * what stood in each year, when the Old Shops before it went (the excavators think they were
 * never pulled down: pp. 267–268), and the yard, its cranes, scaffolds and boards.
 *
 * The map's ground cannot be dug, so the trenches are cut in the old basilica's platform, and
 * the footings show only their tops.
 */
import * as THREE from 'three/webgpu'
import { Frame, PART, type Storey } from './architecture.ts'
import { type Basilica, hall, hallLines, staging, tabernae } from './basilica.ts'
import { tileStacks, wreck } from './basilicae.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { SOOT } from './hostilia.ts'
import { covering, drumDown } from './sosianus.ts'
import {
  BASILICA_WORKS,
  beam,
  centering,
  hoist,
  lag,
  rafters,
  type Rect,
  ringFaces,
  scaffold,
  SITE_COLOURS as SITE,
} from './works.ts'
import {
  as,
  ashlar,
  clutter,
  COL,
  dirt,
  cubes,
  during,
  flat,
  heap,
  pit,
  planks,
  rising,
  shed,
  type Site,
  stack,
  yearly,
} from './worksite.ts'

const YEARS = 8

const TUFA = SITE.tufa
const MARBLE = new THREE.Color('#F1EEE6')
const STONE = C.travertine
/** Its footings' grey concrete. */
const GREY = new THREE.Color('#A9A498')
/** The drain's slabs of cappellaccio. */
const DARK_TUFA = new THREE.Color('#8E8472')

/** The old basilica and the shops before it, as the design of the Sempronia has them. */
const OLD = {
  w: 90,
  l: 40,
  P: 0.6,
  depth: 5,
  storeys: [{ h: 6, order: 'tuscan', open: true, lintel: true }] as Storey[],
  row: { n: 18, depth: 9, passages: [9], top: 'maeniana' as const },
  /** Its nave: how far from the hall's middle its columns stood, half its length, and their height. */
  hv: 2.8,
  hu: 36,
  column: 6.4,
}

/** Courses in a pier of the lower and the upper storey, and in the wall over the nave. */
const [LOW, HIGH, OVER] = [13, 12, 11]

/** What stands in each year, 54 BCE the first. */
const YEAR = {
  /** Courses of the inner piers, of the outer ones at the back and sides, and of the front's. */
  inner: [0, 0, 0, 6, LOW, LOW, LOW, LOW],
  back: [0, 0, 0, 3, LOW, LOW, LOW, LOW],
  front: [0, 0, 0, 0, 7, LOW, LOW, LOW],
  /** Shares of their arches closed. */
  innerArches: [0, 0, 0, 0, 0.55, 1, 1, 1],
  backArches: [0, 0, 0, 0, 0.35, 1, 1, 1],
  frontArches: [0, 0, 0, 0, 0, 0.6, 1, 1],
  /** The floor over the aisles, cast so far along. */
  floor: [0, 0, 0, 0, 0, 0.6, 1, 1],
  /** The upper storey, in the same order. */
  innerHigh: [0, 0, 0, 0, 0, 4, HIGH, HIGH],
  backHigh: [0, 0, 0, 0, 0, 5, HIGH, HIGH],
  frontHigh: [0, 0, 0, 0, 0, 0, 9, HIGH],
  innerHighArches: [0, 0, 0, 0, 0, 0, 0.7, 1],
  backHighArches: [0, 0, 0, 0, 0, 0, 0.5, 1],
  frontHighArches: [0, 0, 0, 0, 0, 0, 0, 0.72],
  /** The terrace over the aisles, and courses of the wall over the nave. */
  terrace: [0, 0, 0, 0, 0, 0, 0.25, 1],
  over: [0, 0, 0, 0, 0, 0, 0, OVER],
}

/** What a row of `YEAR` says part way from one of its years to the next. */
const at = (row: number[], i: number) => {
  const a = Math.floor(i)
  return row[a] + ((row[a + 1] ?? row[a]) - row[a]) * (i - a)
}
/** The last of them, when the walls are up, the roof goes on and the front is faced. */
const CLOSING = 6.9

/** Rows of piers inside: along each long side, and how far apart they stand. */
const [BAYS, INNER] = [14, 1.6]
/** How deep the outer piers are. */
const DEEP = 2

interface Lines {
  w: number
  l: number
  P: number
  /** The nave: half its length and width; and the aisles' piers, half way to the front. */
  hu: number
  hv: number
  mid: number
  low: Storey
  high: Storey
  floor: number
  top: number
  eaves: number
  bay: number
  flight: number
  /** What its inner piers are of. */
  stone: THREE.Color
}

const corners = ([u0, u1, v0, v1]: Rect): Pt[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
]
const entablature = (s: Storey) => Math.min(1.6, s.h * 0.13)
const board = (seed: number) => COL.plank[Math.floor(lag(seed) * 3)]

function linesOf(d: Basilica, w: number, l: number, stone: THREE.Color): Lines {
  const P = d.platform ?? 1
  const [low, high] = d.storeys
  return {
    w,
    l,
    P,
    hu: d.nave[1] / 2,
    hv: d.nave[0] / 2,
    mid: d.nave[0],
    low,
    high,
    floor: P + low.h,
    top: P + low.h + high.h,
    eaves: P + d.naveH,
    bay: d.bay,
    flight: Frame.flight(P),
    stone,
  }
}

export function iulia(
  F: Frame,
  d: Basilica,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const L = linesOf(d, w, l, TUFA)
  // Dedicated but not finished: the men still at work on it.
  if (F.b.works?.finishing) return finishing(F, L)
  yearly(F, YEARS, (S, i) => {
    if (i < 2) {
      pulledDown(S, L, i)
      shops(S, face, shade)
    } else if (i === 2) trenches(S, L)
    else {
      ground(S, L, i, face)
      inside(S, L, i)
      outside(S, L, i, face, shade)
      floors(S, L, i)
      if (i > CLOSING) nave(S, L, face, shade)
    }
    clutter(S, () => {
      men(S, L, i)
      yard(S, L, i)
    })
  })
}

// --- Augustus's rebuilding ----------------------------------------------------------------------

/**
 * The years of the rebuilding "on an enlarged site" (Res Gestae 20) up to its dedication in
 * 12 CE, each as a year of `YEAR`, or part way between two. Known of it: piers, inside and
 * out, "of large-scale travertine blocks", faced with marble (Gorski and Packer 2015,
 * p. 250). Guessed: when it began, and what stood in each year.
 */
const AUGUSTAN = [2, 3, 3.5, 4, 4.3, 4.6, 5, 5.3, 5.6, 6, 6.25, 6.5, 6.75, 7]
/** Before those, years spent clearing what had burnt; after them, years facing it. */
const [CLEARING, FACING] = [2, 5]

export function iuliaAugusti(
  F: Frame,
  d: Basilica,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const L = linesOf(d, w, l, STONE)
  const years = CLEARING + AUGUSTAN.length + FACING
  for (let y = 0; y < years; y++)
    during(F, years, y, y, (S) => {
      if (y < CLEARING) {
        wreck(S, d, w, l, face, y ? 0.2 : 0.55)
        return clutter(S, () => cleared(S, L, y))
      }
      const i = AUGUSTAN[y - CLEARING]
      if (i === undefined) return faced(S, d, L, face, shade, y - (years - FACING))
      if (i < 3) trenches(S, L)
      else {
        ground(S, L, i, face)
        inside(S, L, i)
        outside(S, L, i, face, shade)
        floors(S, L, i)
        if (i > CLOSING) nave(S, L, face, shade)
      }
      clutter(S, () => {
        men(S, L, Math.ceil(i))
        yard(S, L, Math.floor(i))
      })
    })
}

/** The burnt stone let down and carted off. */
function cleared(F: Site, L: Lines, y: number) {
  const v0 = L.l / 2 + L.flight + 3.6
  hoist(
    F,
    { foot: [y ? 16 : -20, 2], spread: [0, 1], head: [y ? 24 : -12, 6.8, 14] },
    STONE,
    L.P,
    5,
    0.35,
  )
  if (!y)
    scaffold(
      F,
      ringFaces([-L.w / 2, -4, -L.l / 2, 0], 1.3, [true, false, false, true]),
      0,
      9,
    )
  for (let k = 0; k < 8; k++)
    stack(
      F.sub(-40 + k * 11, v0 + (k % 2) * 2.4, lag(k) * 0.2),
      k % 3 ? STONE : SOOT,
      3,
      1 + (k % 2),
      k,
    )
  for (let k = 0; k < 4; k++)
    drumDown(F.on(-31 + k * 19, v0 + 5, 0, lag(k) * 0.2), 0.45, 3 + lag(k + 2) * 2, STONE)
  cart(F.sub(26 - y * 40, v0 + 5.4, 0.4), true, y + 2)
}

/** Built and roofed: its marble, its floors and statues' feet, till the poles come down. */
function faced(
  F: Site,
  d: Basilica,
  L: Lines,
  face: THREE.Color,
  shade: THREE.Color,
  y: number,
) {
  const { w, l, P } = L
  const [U, V] = [w / 2, l / 2]
  F.box(-U, U, -V, V, -F.deep, P, face)
  F.steps(-U, U, V, V + L.flight, 0, P, '+v', face)
  hall(F, d, w, l, face, shade, staging(F, BASILICA_WORKS))
  // The marble goes on from the Capitol's end, the back last.
  const share = [0.2, 0.45, 0.7, 0.9, 1][y]
  const sides: [Site, number, number][] = [
    [F.sub(0, V, Math.PI), w, 0.15],
    [F.sub(U, 0, -Math.PI / 2), l, -0.2],
    [F.sub(0, -V, 0), w, -0.3],
    [F.sub(-U, 0, Math.PI / 2), l, 0.3],
  ]
  for (const [S, len, lead] of sides) {
    const n = Math.round(len / d.bay)
    const m = share >= 1 ? n : Math.round(n * Math.max(0, Math.min(1, share + lead)))
    const run = (a: number, b: number, col: THREE.Color) =>
      b > a &&
      S.arcade(
        -len / 2 + (a * len) / n,
        -len / 2 + (b * len) / n,
        0,
        d.depth ?? 5,
        P,
        d.storeys,
        len / n,
        col,
        undefined,
        undefined,
        0,
        col,
        true,
        true,
      )
    run(0, m, face)
    run(m, n, STONE)
  }
  clutter(F, () => {
    const a = [-U + 14, -U + 38, -U + 60, -U + 84][y]
    if (a !== undefined) front(F, L, a, Math.min(U, a + 26), L.top + 1)
    if (y < 3)
      scaffold(
        F,
        ringFaces([-U, U, -V, V], 1.3, [false, y > 0, false, y === 0]),
        0,
        L.top + 1,
      )
    const v0 = V + L.flight + 3.4
    for (let k = 0; k < 5 - y; k++)
      stack(
        F.sub(-36 + k * 9, v0 + (k % 2) * 2, 0.1 * (k % 3)),
        MARBLE,
        3,
        1 + (k % 2),
        k + y,
      )
    heap(F.sub(40 - y * 6, v0 + 1), 1.7, 0.9, COL.chips, 7 + y)
    if (y < 4) shed(F.sub(43.5, v0 + 1.6, Math.PI))
    if (y < 4) cart(F.sub(12 - y * 9, v0 + 5, 0.3), y % 2 === 0, y)
  })
}

// --- the old basilica -------------------------------------------------------------------------

/** The Old Shops and their balconies, trading on while the hall behind them comes down. */
function shops(F: Site, face: THREE.Color, shade: THREE.Color) {
  const { w, l, P, depth, storeys, row } = OLD
  const as: Basilica = { storeys, bay: 4.7, nave: [12, 74], naveH: 14.8, tabernae: row }
  const { front } = hallLines({ ...as, depth }, l)
  F.box(-w / 2, w / 2, front, l / 2, -F.deep, P, face)
  F.steps(-w / 2, w / 2, l / 2, l / 2 + Frame.flight(P), 0, P, '+v', face)
  tabernae(F, as, row, w, l, P, depth, front, face, shade, NOW)
}

/** The shops drawn as they stand, no part of them dated by itself. */
const NOW = { storey: () => {}, roof: () => {}, finish: () => {} }

/** The lines of the new footings: along at v, or across at u, from and to. */
const strips = (L: Lines): { r: Rect; seed: number }[] => {
  const t = 1.85 / 2
  const [U, V] = [L.w / 2 - 1, L.l / 2 - 1]
  const along = (v: number, u: number, seed: number) => ({
    r: [-u, u, v - t, v + t] as Rect,
    seed,
  })
  const across = (u: number, v: number, seed: number) => ({
    r: [u - t, u + t, -v, v] as Rect,
    seed,
  })
  return [
    along(-V, U + t, 1),
    along(-L.mid, L.hu + t, 2),
    along(-L.hv, L.hu + t, 3),
    along(L.hv, L.hu + t, 4),
    along(L.mid, L.hu + t, 5),
    along(V, U + t, 6),
    across(-U, V - t, 7),
    across(U, V - t, 8),
    across(-L.hu, L.mid - t, 9),
    across(L.hu, L.mid - t, 10),
  ]
}

/** 54 and 53 BCE: the hall stripped of its roof and its columns let down; then only its floor. */
function pulledDown(F: Site, L: Lines, i: number) {
  const { w, l, P, depth, row, hv, hu, column } = OLD
  const [back, front] = [-l / 2, l / 2 - depth - row.depth]
  const mid = (back + front) / 2
  const c = 0.6
  // The wall the shops lean on stays as long as they do.
  ashlar(F, [-w / 2, w / 2, front - 1, front], -F.deep, 8.4, c, TUFA)
  if (i === 0) {
    F.box(-w / 2, w / 2, back, front - 1, -F.deep, P - 0.02, TUFA)
    F.paved(-w / 2, w / 2, back, front - 1, P, STONE)
    rising(F, [-w / 2, w / 2, back, back + 1], P, 7, 15, c, TUFA, 5)
    rising(F, [-w / 2, -w / 2 + 1, back + 1, front - 1], P, 9, 15, c, TUFA, 61)
    rising(F, [w / 2 - 1, w / 2, back + 1, front - 1], P, 4, 15, c, TUFA, 83)
    // Its columns come down from one end: gone, cut to a stump, or still under their beam.
    const n = 14
    for (const e of [-1, 1])
      for (let k = 0; k <= n; k++) {
        const u = hu - (2 * hu * k) / n
        const v = mid + e * hv
        const done = k + (e > 0 ? 2 : 0)
        F.box(u - 0.7, u + 0.7, v - 0.7, v + 0.7, P, P + 0.16, STONE)
        if (done > 6) F.column(u, v, 0.8, P + 0.16, column, 'tuscan', STONE)
        else if (done > 4)
          F.drum(
            u,
            v,
            0.4,
            0.38,
            P + 0.16,
            P + 1.4 + lag(k) * 2,
            12,
            STONE,
            STONE,
            0,
            Math.PI * 2,
            true,
          )
      }
    for (const e of [-1, 1]) {
      const v = mid + e * hv
      const u1 = hu - (2 * hu * (e > 0 ? 5 : 7)) / n
      F.box(
        -hu - 0.5,
        u1 + 0.5,
        v - 0.4,
        v + 0.4,
        P + 0.16 + column,
        P + 1 + column,
        TUFA,
        TUFA,
        true,
      )
    }
    // The nave's last trusses, over the columns left.
    const z = P + 1 + column
    rafters(F, -hu - 0.4, 0, mid - hv - 0.6, mid + hv + 0.6, z, z + 1.1, 'u')
    return
  }
  // Down to its floor, and the first trenches cut in it along the back.
  dug(F, L, [-L.w / 2, L.w / 2, -L.l / 2, front - 1], i)
}

/**
 * The old platform cut through by the new trenches: the pit's floor, what is left standing
 * between, paved where the old floor still lies, and what fills the trenches so far.
 */
function dug(F: Site, L: Lines, [a0, a1, b0, b1]: Rect, i: number) {
  const { P } = OLD
  const wide = 1.35
  flat(F, corners([a0 - 0.8, a1 + 0.8, b0 - 0.8, b1]), 0.05, RAW.earth, COL.pit)
  // What is left between the trenches.
  const U = [-L.w / 2 + 1, -L.hu, L.hu, L.w / 2 - 1]
  const V = [-L.l / 2 + 1, -L.mid, -L.hv, L.hv, L.mid, L.l / 2 - 1].filter(
    (v) => v < b1 + 1,
  )
  if (V[V.length - 1] < b1 - 2) V.push(b1 + wide)
  for (let j = 0; j + 1 < U.length; j++)
    for (let k = 0; k + 1 < V.length; k++) {
      const [u0, u1] = [U[j] + wide, U[j + 1] - wide]
      const [v0, v1] = [V[k] + wide, Math.min(b1, V[k + 1] - wide)]
      if (v1 - v0 < 0.4) continue
      const old = j === 1 && v1 < 7 && v0 > -21
      const h = old ? P : P - 0.12
      as(F, RAW.earth, () => F.box(u0, u1, v0, v1, 0, h - 0.01, COL.earth))
      if (old && i === 1) {
        // The floor lifted from one end.
        const m = 4 + k * 9
        F.paved(u0, m, v0, v1, h + 0.01, STONE)
        flat(F, corners([m, u1, v0, v1]), h, RAW.earth, COL.earth)
      } else flat(F, corners([u0, u1, v0, v1]), h, RAW.earth, COL.earth)
    }
  // The older building's own footings of squared tufa, left in to pour against.
  for (const e of [-1, 1]) {
    const v = -7 + e * OLD.hv
    ashlar(F, [-38, 38, v - 0.9, v + 0.9], -F.deep, i === 1 ? P : P + 0.12, 0.6, TUFA)
  }
}

/** The new footings: grey concrete in the trenches, some of them still being filled. */
function trenches(F: Site, L: Lines) {
  const [w, l] = [L.w / 2, L.l / 2]
  dug(F, L, [-w, w, -l, l], 2)
  for (const { r, seed } of strips(L)) {
    const [u0, u1, v0, v1] = r
    const long = u1 - u0 > v1 - v0
    const [a, b] = long ? [u0, u1] : [v0, v1]
    // Poured in lengths from the back of the site to the Forum: whole, half full, or empty.
    const n = Math.max(3, Math.round((b - a) / 11))
    const late = [0, 0, 0.1, 0.25, 0.5, 0.72, 1, 0.45, 0.6, 0.3, 0.4][seed]
    for (let k = 0; k < n; k++) {
      const [p, q] = [a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n]
      const t = late + (long ? (k / n) * 0.35 : 0) + (lag(seed * 9 + k) - 0.5) * 0.12
      const piece: Rect = long ? [p, q, v0, v1] : [u0, u1, p, q]
      if (t > 0.98) {
        // A bed of stones set by hand, waiting for its mortar.
        for (let j = 0; j < 14; j++) {
          const s = p + ((q - p) * (j + 0.5)) / 14
          const side = (j % 2 ? 1 : -1) * 0.55
          const [x, y] = long ? [s, (v0 + v1) / 2 + side] : [(u0 + u1) / 2 + side, s]
          const g = 0.2 + lag(j * 3 + k) * 0.16
          F.box(x - g, x + g, y - g, y + g, 0, 0.18 + g * 0.6, SITE.core)
        }
        continue
      }
      const h = t > 0.8 ? 0.32 : t > 0.55 ? 0.62 : 1.02
      const [x0, x1, y0, y1] = piece
      as(F, RAW.concrete, () => F.box(x0, x1, y0, y1, -F.deep, h, GREY))
      if (h > 0.4 && h < 1) {
        // Boards hold the length being poured.
        const line = (o: number): Pt[] =>
          long
            ? [
                [p, o > 0 ? v1 + 0.06 : v0 - 0.06],
                [q, o > 0 ? v1 + 0.06 : v0 - 0.06],
              ]
            : [
                [o > 0 ? u1 + 0.06 : u0 - 0.06, p],
                [o > 0 ? u1 + 0.06 : u0 - 0.06, q],
              ]
        for (const o of [-1, 1]) planks(F, line(o), 0, 1.05, seed + k)
      }
    }
  }
  drain(F, L)
}

/** The drain beside the nave's northern footing, down to the street's end: its slabs, and its lid begun. */
function drain(F: Site, L: Lines) {
  const [v0, v1] = [L.hv + 1.5, L.hv + 3.1]
  const [a, b] = [-L.hu + 4, L.w / 2 - 3]
  flat(F, corners([a, b, v0 - 0.3, v1 + 0.3]), 0.62, RAW.earth, COL.pit)
  for (let u = a; u < b - 1; u += 1.3) {
    const j = (lag(u) - 0.5) * 0.08
    F.box(u, u + 1.24, v0, v1, 0.5, 0.68 + j * 0.3, DARK_TUFA)
    // Its walls go up after its floor, and the lid last.
    if (u > 30) continue
    for (const v of [v0, v1 - 0.32])
      F.box(u, u + 1.24, v, v + 0.32, 0.68, u < 14 ? 1.36 : 1.02 + j, DARK_TUFA)
    if (u < -14) F.box(u, u + 1.24, v0 - 0.05, v1 + 0.05, 1.36, 1.52 + j, DARK_TUFA)
  }
}

// --- the new one --------------------------------------------------------------------------------

/** Its platform filled up to the floor, the front's last, and the steps before it. */
function ground(F: Site, L: Lines, i: number, face: THREE.Color) {
  const { w, l, P, flight, hv } = L
  const edge = i > 3 ? l / 2 : hv + 3
  F.box(-w / 2, w / 2, -l / 2, edge, -F.deep, P - 0.02, i > CLOSING ? face : STONE)
  flat(F, corners([-w / 2, w / 2, -l / 2, edge]), P - 0.01, RAW.concrete, COL.concrete)
  if (i === 3) {
    // The front still a trench, its footing up to the floor from one end.
    flat(F, corners([-w / 2 - 1, w / 2 + 1, edge, l / 2 + 0.8]), 0.06, RAW.earth, COL.earth)
    as(F, RAW.concrete, () => {
      F.box(-L.hu, L.hu, L.mid - 0.95, L.mid + 0.95, 0, P - 0.1, GREY)
      F.box(-w / 2, w / 2, l / 2 - 2, l / 2, 0, 1.05, GREY)
    })
    planks(F, [[-w / 2, edge + 0.08] as Pt, [w / 2, edge + 0.08] as Pt], 0, P + 0.1, 4)
    ashlar(F, [-w / 2, -8, l / 2 - 1.9, l / 2 - 0.1], 1.05, P, 0.38, STONE)
    return
  }
  if (i > CLOSING) {
    // Its floor laid in marble from the nave outwards.
    F.paved(-L.hu, L.hu, -hv, hv, P + 0.02, MARBLE)
    F.paved(-L.hu, 12, hv, L.mid, P + 0.02, MARBLE)
  }
  const steps = i > CLOSING ? 1 : i > 5 ? 0.45 : 0
  if (steps) F.steps(-w / 2, -w / 2 + w * steps, l / 2, l / 2 + flight, 0, P, '+v', face)
}

/** The piers of the hall in tufa, in four rows with their ends joined, and the arches on them. */
function inside(F: Site, L: Lines, i: number) {
  const { hu, hv, mid, P, floor } = L
  // Each a row along: its frame's middle, its length and bays, and how it lags the rest.
  const rows: [Site, number, number, number][] = [
    [F.sub(0, -mid), 2 * hu, BAYS, 0.12],
    [F.sub(0, -hv), 2 * hu, BAYS, 0],
    [F.sub(0, hv), 2 * hu, BAYS, -0.08],
    [F.sub(0, mid), 2 * hu, BAYS, -0.2],
    [F.sub(hu, 0, -Math.PI / 2), 2 * hv, 3, 0],
    [F.sub(-hu, 0, -Math.PI / 2), 2 * hv, 3, 0.1],
  ]
  const storey = (z: number, s: Storey, courses: number, full: number, closed: number) => {
    if (!courses) return
    for (const [r, [S, len, n, lead]] of rows.entries()) {
      const pitch = len / n
      const st: Storey = {
        h: s.h - 0.02,
        order: null,
        open: true,
        deep: INNER,
        pier: INNER,
      }
      const m =
        closed >= 1
          ? n
          : closed <= 0
            ? 0
            : Math.round(n * Math.min(1, Math.max(0, closed + lead)))
      if (m)
        S.arcade(
          -len / 2,
          -len / 2 + m * pitch,
          -INNER / 2,
          INNER,
          z,
          [st],
          pitch,
          L.stone,
          L.stone,
          undefined,
          0,
          L.stone,
          false,
        )
      for (let k = m ? m + 1 : 0; k <= n; k++) {
        if (r > 3 && (k === 0 || k === n)) continue
        const u = -len / 2 + k * pitch
        const h = (s.h - 0.4) / full
        const up =
          courses >= full
            ? full
            : Math.max(
                1,
                Math.min(full, Math.round(courses + lead * 8 + (lag(k + r * 5) - 0.5) * 2)),
              )
        const q = INNER / 2
        ashlar(S, [u - q, u + q, -q, q], z, z + up * h, h, L.stone)
      }
      // The next ones to be turned, on their centering.
      if (closed > 0 && m < n && r < 4)
        props(S, -len / 2, pitch, m, Math.min(n, m + 3), z, s, INNER, INNER)
    }
  }
  storey(P, L.low, at(YEAR.inner, i), LOW, at(YEAR.innerArches, i))
  storey(floor, L.high, at(YEAR.innerHigh, i), HIGH, at(YEAR.innerHighArches, i))
}

/** Centering set up on props in the bays from `a` to `b`. */
function props(
  S: Site,
  u0: number,
  pitch: number,
  a: number,
  b: number,
  z: number,
  s: Storey,
  pier: number,
  deep: number,
) {
  const crown = z + s.h - (s.order ? entablature(s) : 0.4) - 0.35
  const v = s.order ? 0 : -deep / 2
  for (let k = a; k < b; k++) {
    const [p, q] = [u0 + k * pitch + pier / 2, u0 + (k + 1) * pitch - pier / 2]
    const spring = crown - (q - p) / 2
    centering(S, p, q, v, deep, spring, crown)
    for (const u of [p + 0.2, q - 0.2])
      for (const o of [v + 0.3, v + deep - 0.3])
        beam(S, [u, o, z], [u, o, spring - 0.1], 0.2, SITE.timber)
  }
}

/** The outer arcades: the front's, the ends' and the back's, in travertine till they are plastered. */
function outside(F: Site, L: Lines, i: number, face: THREE.Color, shade: THREE.Color) {
  const { w, l, P, floor } = L
  type Kind = 'front' | 'back'
  const sides: [Site, number, Kind, number][] = [
    [F.sub(0, l / 2, Math.PI), w, 'front', 0],
    [F.sub(w / 2, 0, -Math.PI / 2), l, 'back', -0.12],
    [F.sub(0, -l / 2, 0), w, 'back', 0.1],
    [F.sub(-w / 2, 0, Math.PI / 2), l, 'back', 0],
  ]
  const storey = (
    z: number,
    s: Storey,
    full: number,
    of: Record<Kind, [number, number]>,
    plastered: number,
  ) => {
    for (const [r, [S, len, kind, lead]] of sides.entries()) {
      const [courses, closed] = of[kind]
      if (!courses) continue
      const n = Math.round(len / L.bay)
      const pitch = len / n
      const pier = Math.min(pitch * 0.36, 2.6)
      const st = { ...s, deep: DEEP }
      const m =
        closed >= 1
          ? n
          : closed <= 0
            ? 0
            : Math.round(n * Math.min(0.95, Math.max(0.1, closed + lead)))
      // The plaster goes on behind the masons, from the same end.
      const white = Math.min(m, Math.round(n * plastered))
      const run = (a: number, b: number, col: THREE.Color, inner: THREE.Color) => {
        if (b <= a) return
        S.arcade(
          -len / 2 + a * pitch,
          -len / 2 + b * pitch,
          0,
          DEEP,
          z,
          [st],
          pitch,
          col,
          inner,
          undefined,
          0,
          col,
          false,
        )
      }
      run(0, white, face, shade)
      run(white, m, STONE, STONE)
      const h = (s.h - entablature(s)) / full
      const D = Math.min(
        pier * 0.7,
        Frame.diameter(s.h - entablature(s), s.order ?? 'tuscan') * 1.1,
      )
      for (let k = m ? m + 1 : 0; k <= n; k++) {
        const u = -len / 2 + k * pitch
        const up =
          courses >= full
            ? full
            : Math.max(
                1,
                Math.min(
                  full,
                  Math.round(courses + lead * 8 + (lag(k * 3 + r * 7) - 0.5) * 2.4),
                ),
              )
        // Where two sides meet, the long one has the pier.
        if (r % 2 === 0 || (k > 0 && k < n))
          ashlar(S, [u - pier / 2, u + pier / 2, 0, DEEP], z, z + up * h, h, STONE)
        S.drum(
          u,
          -D * 0.1,
          D * 0.53,
          D * 0.5,
          z,
          z + up * h,
          8,
          STONE,
          STONE,
          Math.PI - 0.1,
          Math.PI * 2 + 0.1,
          true,
        )
      }
      if (courses >= full && m < n)
        props(S, -len / 2, pitch, m, Math.min(n, m + 4), z, s, pier, DEEP)
    }
  }
  storey(
    P,
    L.low,
    LOW,
    {
      front: [at(YEAR.front, i), at(YEAR.frontArches, i)],
      back: [at(YEAR.back, i), at(YEAR.backArches, i)],
    },
    i > CLOSING ? 0.8 : 0,
  )
  storey(
    floor,
    L.high,
    HIGH,
    {
      front: [at(YEAR.frontHigh, i), at(YEAR.frontHighArches, i)],
      back: [at(YEAR.backHigh, i), at(YEAR.backHighArches, i)],
    },
    i > CLOSING ? 0.5 : 0,
  )
}

/** The aisles, four strips round the nave: what is cast over them, on boards at its edge. */
function floors(F: Site, L: Lines, i: number) {
  const { w, l, hu, hv, floor, top } = L
  const [U, V] = [w / 2 - DEEP + 0.3, l / 2 - DEEP + 0.3]
  const strips: Rect[] = [
    [-U, U, -V, -hv - 0.6],
    [-U, U, hv + 0.6, V],
    [-U, -hu - 0.6, -hv - 0.6, hv + 0.6],
    [hu + 0.6, U, -hv - 0.6, hv + 0.6],
  ]
  const cast = (z: number, share: number, col: THREE.Color, thick: number) => {
    if (!share) return
    for (const [k, [u0, u1, v0, v1]] of strips.entries()) {
      // Cast from the Capitol's end, the front strip behind the back one.
      const to = share >= 1 ? u1 : Math.min(u1, -w / 2 + w * (share - (k === 1 ? 0.18 : 0)))
      if (to > u0 + 1) {
        F.box(u0, to, v0, v1, z - thick, z - 0.02, col, null, true)
        flat(F, corners([u0, to, v0, v1]), z, RAW.concrete, col)
      }
      if (share >= 1 || k > 1) continue
      // The boards for the next length, on their props.
      const m = Math.max(u0, to)
      const end = Math.min(u1, m + 13)
      for (let u = m; u < end - 0.5; u += 1.5) {
        const [a, b] = [v0 + lag(u) * 0.8, v1 - lag(u * 3) * 0.8]
        F.box(u, u + 1.42, a, b, z - thick - 0.1, z - thick, board(u + k), undefined, true)
      }
      for (let u = m + 1; u < end; u += 3)
        for (let v = v0 + 1.4; v < v1; v += 4)
          beam(F, [u, v, z - L.low.h], [u, v, z - thick - 0.1], 0.18, SITE.timber)
    }
  }
  cast(floor, at(YEAR.floor, i), COL.concrete, 0.5)
  cast(top, at(YEAR.terrace, i), i > CLOSING ? C.terrace : COL.concrete, 0.5)
}

/** The wall over the nave with its windows, and its roof: tiled, boarded, and bare timbers. */
function nave(F: Site, L: Lines, face: THREE.Color, shade: THREE.Color) {
  const { hu, hv, top, eaves } = L
  const t = 0.5
  const c = (eaves - top) / OVER
  const plastered = -10
  for (const e of [-1, 1]) {
    const [a, b] = [e * hv - t, e * hv + t]
    F.box(-hu - t, plastered, a, b, top, eaves, shade)
    ashlar(F, [plastered, hu + t, a, b], top, eaves, c, TUFA)
    const u = e * hu
    if (e < 0) F.box(u - t, u + t, -hv + t, hv - t, top, eaves, shade)
    else ashlar(F, [u - t, u + t, -hv + t, hv - t], top, eaves, c, TUFA)
    F.box(
      -hu - t - 0.15,
      hu + t + 0.15,
      a - 0.15,
      b + 0.15,
      eaves - 0.45,
      eaves,
      STONE,
      STONE,
      true,
    )
  }
  const n = Math.round((2 * hu) / 5)
  const pitch = (2 * hu) / n
  for (const e of [-1, 1])
    for (let k = 0; k < n; k++)
      for (const x of [-0.95, 0.95]) {
        const u = -hu + (k + 0.5) * pitch + x
        for (const o of [-t - 0.02, t + 0.02]) {
          const v = e * hv + o
          F.quad(
            [u - 0.65, v, eaves - 3.2],
            [u + 0.65, v, eaves - 3.2],
            [u + 0.65, v, eaves - 1.1],
            [u - 0.65, v, eaves - 1.1],
            PART.dark,
          )
        }
      }
  const run = hv + 0.5
  const rise = run * 0.2
  // Its frame along v, so that +v of it is the building's -u end.
  const N = F.sub(0, 0, -Math.PI / 2)
  rafters(F, -hu - 0.4, hu + 0.4, -run, run, eaves, eaves + rise, 'u')
  covering(N, run, -2, 14, eaves - 0.02, rise, null)
  covering(N, run, 14, hu + 0.5, eaves, rise, C.roofTemple)
  F.tri([-hu, -hv, eaves], [-hu, hv, eaves], [-hu, 0, eaves + rise], face)
}

// --- the men at work ------------------------------------------------------------------------------

/** Its scaffolds and cranes. */
function men(F: Site, L: Lines, i: number) {
  const { w, l, P, hu, hv, floor, top, eaves } = L
  const [U, V] = [w / 2, l / 2]
  const crane = (
    foot: Pt,
    spread: Pt,
    head: number[],
    stone: THREE.Color,
    z0 = 0,
    hang = 3.6,
    stay = 0.35,
  ) => hoist(F, { foot, spread, head }, stone, z0, hang, stay)
  if (i === 0) {
    // Letting the old columns down, and poles along the wall being taken apart.
    crane([12, -7], [0, 1], [4, -8.5, 14], STONE, OLD.P, 5)
    scaffold(F, ringFaces([-45, 45, -20, 6], 1.2, [true, false, false, true]), 0, 6.5)
  }
  if (i === 1) crane([26, -5], [0, 1], [33, -9, 12], TUFA, OLD.P, 5)
  if (i === 2) {
    crane([-20, 3], [0, 1], [-28, 9.4, 10.5], DARK_TUFA, 0.5, 4)
    gangway(F, [-6, V + 3.4, 0.05], [-6, 12, 0.6], 1.6)
    gangway(F, [22, 0, 0.6], [22, 16, 0.95], 1.1)
  }
  if (i === 3) {
    crane([-14, 0], [0, 1], [-20, -7.5, 14], TUFA, P)
    crane([18, -12], [1, 0], [17.6, -22.8, 13], STONE, P)
    gangway(F, [8, V + 4.5, 0.05], [8, hv + 3, P], 1.8)
  }
  if (i === 4) {
    crane([4, 0], [0, 1], [-3, 7.8, 17], TUFA, P)
    crane([20, V + 6.5], [1, 0], [20, V - 0.9, 15], STONE)
    crane([-28, 12], [1, 0], [-28, 15.8, 17], TUFA, P)
    scaffold(
      F,
      [{ a: [6, -V - 1.3], b: [U, -V - 1.3], inward: [0, 1], reach: 1.2 }],
      0,
      floor,
    )
    gangway(F, [-4, V + 5, 0.05], [-4, V, P], 1.8)
  }
  if (i === 5) {
    crane([-12, V + 6.5], [1, 0], [-12, V - 0.9, floor + 5], STONE)
    crane([24, -2], [0, 1], [24, 7.8, floor + 5], TUFA, P)
    front(F, L, -U + 2, 12, floor + 0.8)
    scaffold(
      F,
      [{ a: [-U, -V - 1.3], b: [U, -V - 1.3], inward: [0, 1], reach: 1.2 }],
      0,
      floor + 3,
    )
    gangway(F, [30, V + 5, 0.05], [30, V, P], 1.8)
  }
  if (i === 6) {
    crane([10, V + 6.5], [1, 0], [10, V - 0.9, top + 4], STONE)
    crane([-26, V + 6.5], [1, 0], [-26, V - 0.9, top + 3], STONE, 0, 7)
    crane([0, 0], [0, 1], [6, -7.8, top + 6], TUFA, P, 5, 0.25)
    front(F, L, -U + 1, U - 1, top - 2)
    scaffold(F, ringFaces([-U, U, -V, V], 1.3, [true, true, false, true]), 0, top + 1)
    gangway(F, [38, V + 5, 0.05], [38, V, P], 1.8)
  }
  if (i === 7) {
    crane([-30, V + 6.8], [1, 0], [-30, V - 0.9, top + 4], STONE)
    crane([20, 0], [0, 1], [27, 0, eaves + 6], SITE.timber, P, 6, 0.25)
    front(F, L, -U + 1, -14, top + 1)
    scaffold(F, ringFaces([-U, U, -V, V], 1.3, [false, true, false, false]), 0, top + 1)
    scaffold(
      F,
      [
        { a: [-6, hv + 1.4], b: [hu, hv + 1.4], inward: [0, -1], reach: 0.9 },
        { a: [hu + 1.4, -hv], b: [hu + 1.4, hv], inward: [-1, 0], reach: 0.9 },
      ],
      top,
      eaves + 0.8,
    )
  }
}

/** Poles along the front from u = a to b. */
const front = (F: Site, L: Lines, a: number, b: number, z: number) =>
  scaffold(
    F,
    [{ a: [a, L.l / 2 + 1.5], b: [b, L.l / 2 + 1.5], inward: [0, -1], reach: 1.1 }],
    0,
    z,
  )

/** A way of boards from one point up to another, `wide` across, on its bearers. */
function gangway(F: Site, a: number[], b: number[], wide: number) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n = Math.max(3, Math.round(len / 0.7))
  const [du, dv] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
  const p = (t: number, s: number) => [
    a[0] + (b[0] - a[0]) * t - dv * s,
    a[1] + (b[1] - a[1]) * t + du * s,
    a[2] + (b[2] - a[2]) * t + 0.12,
  ]
  const h = wide / 2
  for (let k = 0; k < n; k++) {
    const [s, e] = [k / n, (k + 0.95) / n]
    F.quad(p(s, -h), p(s, h), p(e, h), p(e, -h), board(k + a[0]))
  }
  for (const s of [-h * 0.8, h * 0.8]) {
    const [q, r] = [p(0, s), p(1, s)]
    beam(F, [q[0], q[1], q[2] - 0.12], [r[0], r[1], r[2] - 0.12], 0.2, SITE.timber)
  }
}

/** Its yard: on the site itself while the shops stand, then on the edge of the Forum. */
function yard(F: Site, L: Lines, i: number) {
  const { l, w, P, flight } = L
  const v0 = l / 2 + flight + 0.6
  const at = (u: number, v: number, turn = 0) => F.sub(u, v0 + v, turn)
  const on = (u: number, v: number, z: number, turn = 0) => F.on(u, v, z, turn)
  if (i > 1) dirt(F, [-w / 2 - 1.5, w / 2 + 1.5, l / 2 - 1, v0 + 6.6], 3)
  if (i === 0) {
    // Columns let down and beams laid by in what was the hall; tiles stacked to be sold.
    for (let k = 0; k < 5; k++) {
      const [u, v] = [20 + (k % 2) * 7.4, -16.6 + Math.floor(k / 2) * 1.3]
      drumDown(on(u, v, OLD.P, (lag(k) - 0.5) * 0.06), 0.4, 5.9, STONE)
    }
    timbers(on(34, 1.6, OLD.P, Math.PI / 2), 9, 3)
    timbers(on(24, 2.4, OLD.P, Math.PI / 2), 8, 7)
    tileStacks(on(6, 2.6, OLD.P), 7)
    tileStacks(on(14, 3.6, OLD.P), 5)
    for (const [k, u] of [-34, -20, 38].entries())
      stack(on(u, -16.4, OLD.P, 0.04), TUFA, 3, 2 + (k % 2), k + 4)
    heap(on(29, -7, OLD.P), 1.7, 0.9, COL.rubble, 5)
    return
  }
  if (i === 1) {
    for (let k = 0; k < 6; k++)
      stack(
        on(-33 + k * 9.4, k % 2 ? -4.4 : 2.4, OLD.P, (lag(k) - 0.5) * 0.14),
        k % 3 === 1 ? STONE : TUFA,
        3 + (k % 2),
        2 + (k % 2),
        k + 2,
      )
    heap(on(24, -13, 0.5), 2.2, 1.3, COL.earth, 3)
    heap(on(33, -12.6, 0.5), 1.8, 1, COL.rubble, 8)
    heap(on(-46, -14, 0.5), 1.7, 1.2, COL.earth, 6)
    heap(on(-46, -8.4, 0.5), 1.6, 1, COL.earth, 11)
    // The first length of footing, laid by the back.
    as(F, RAW.concrete, () => F.box(-20, 6, -24.4, -22.6, 0, 0.6, GREY))
    planks(
      F,
      [
        [6, -22.5],
        [-20, -22.5],
      ],
      0,
      1,
      9,
    )
    cart(on(8, -13, 0.5, 1.2), true, 4)
    return
  }
  // The stuffs for its concrete, while there is any to pour.
  if (i < 7) {
    pit(at(-41, 4.6))
    heap(at(-31.5, 4.8), 2.1, 1.3, COL.pozzolana, i)
    heap(at(-26.6, 5), 1.9, 1.1, COL.rubble, i + 3)
    cubes(at(-22.4, 4.6), i)
    shed(at(43.5, 4.6, Math.PI))
  }
  if (i === 2) {
    // The slabs for the drain, and earth out of the trenches.
    for (let k = 0; k < 5; k++)
      stack(
        at(6 + k * 6.6, 4.4 + (k % 2) * 1.4, (lag(k) - 0.5) * 0.2),
        k % 2 ? DARK_TUFA : TUFA,
        3,
        1 + (k % 2),
        k,
      )
    heap(at(-13, 4.6), 2.3, 1.5, COL.earth, 12)
    heap(on(0, -2, 0.5), 2, 1.2, COL.earth, 14)
    heap(on(-46, 0, 0.5), 1.7, 1.1, COL.earth, 15)
    heap(on(46, -6, 0.5), 1.7, 1.2, COL.earth, 16)
    // A floor of old roof tiles, laid to work from.
    for (let a = 0; a < 9; a++)
      for (let b = 0; b < 4; b++)
        F.box(
          4 + a * 0.62,
          4.56 + a * 0.62,
          1 + b * 0.5,
          1.44 + b * 0.5,
          0.5,
          0.53,
          C.roofTemple,
        )
    cart(at(38, 5, 0.4), true, 2)
    return
  }
  const many = [0, 0, 0, 9, 8, 7, 5, 2][i]
  for (let k = 0; k < many; k++) {
    const u = 36 - k * 6.6 + (lag(k * 3 + i) - 0.5) * 1.6
    if (u < -18) continue
    stack(
      at(u, 3.4 + (k % 2) * 3.2, (lag(k + 9) - 0.5) * 0.24),
      k % 3 === 2 ? TUFA : STONE,
      3 + (k % 2),
      1 + Math.floor(lag(k * 5 + i) * 2.6),
      k + i,
    )
  }
  // Inside, by the piers going up.
  if (i < 5)
    for (let k = 0; k < 6; k++)
      stack(
        on(-34 + k * 13, (k % 2) * 5 - 3.4, P, (lag(k + 5) - 0.5) * 0.2),
        TUFA,
        3,
        1 + (k % 2),
        k * 2 + i,
      )
  if (i > 4) {
    timbers(at(-10, 7, Math.PI / 2), 10, i)
    timbers(at(1, 7.2, Math.PI / 2), 9, i + 4)
  }
  if (i > 5) {
    tileStacks(at(-19, 3.4), 6)
    tileStacks(at(-12.6, 3.2), 4)
  }
  if (i === 7) {
    // Marble for its floor, and what has been sawn off it.
    for (let k = 0; k < 4; k++)
      stack(at(14 + k * 6, 3.6, 0.1 * (k % 2)), MARBLE, 3, 1, k + 20)
    heap(at(39, 4.6), 1.7, 0.9, COL.chips, 7)
    pit(at(-41, 4.6))
  }
  cart(at([0, 0, 0, 22, -14, 6, 26, 6][i], 8, 0.3 + (i % 3)), i % 2 === 0, i)
}

/** What a dedication left to do: poles still at its Capitol end, a crane on its terrace, and stone lying by. */
function finishing(F: Frame, L: Lines) {
  yearly(F, YEARS, (S) => {
    const [U, V] = [L.w / 2, L.l / 2]
    clutter(S, () => {
      scaffold(S, ringFaces([-U, U, -V, V], 1.3, [false, false, false, true]), 0, L.top + 1)
      front(S, L, -U + 1, -U + 24, L.top + 1)
      const v0 = V + L.flight + 3.4
      stack(S.sub(-34, v0, 0.08), STONE, 4, 2, 3)
      stack(S.sub(-26, v0 + 1, -0.1), MARBLE, 3, 1, 8)
      timbers(S.sub(-43, v0 + 0.6, Math.PI / 2), 8, 4)
    })
  })
}
