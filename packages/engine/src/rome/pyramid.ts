/**
 * The pyramid of Gaius Cestius, and the works of raising it in 330 days.
 *
 * It is a core of concrete faced in brick under slabs of Luna marble, 29.50 m square and
 * 36.40 m high (Soprintendenza Speciale di Roma), on a foundation of travertine (Platner and
 * Ashby, p. 478). Halfway up its east and west faces are Cestius's name and offices, and lower
 * on the east how it was built; two bases for his statues were found before the west side. A
 * wall of tufa blocks ran round it, with a column at each of its corners (Turismo Roma).
 *
 * Guessed: the wall's line and height, the columns' size and order, the statues' look, and all
 * of its works: that brick, concrete and marble went up together, the marble a little behind.
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { togatus } from './statues.ts'
import { hoist, lag, SITE_COLOURS as SITE } from './works.ts'
import {
  block,
  clutter,
  COL,
  cubes,
  flat,
  heap,
  pit,
  shed,
  type Site,
  stack,
  trodden,
  yearly,
} from './worksite.ts'

export interface Pyramid {
  /** Its side at the foot and its height, metres. */
  side: number
  h: number
  /** How far out the wall round it stands, and how high. */
  wall: { out: number; h: number }
}

const BRICK = new THREE.Color('#B08A72')
const CUT = new THREE.Color('#A9A498')
const COURSES = 48
const FOOT = 0.7
/** How much thicker the marble makes it than its core. */
const SKIN = 0.5

/** A level of it: half its side at height `z` over its foot, `inset` within its marble. */
const half = (d: Pyramid, z: number, inset = 0) => (d.side / 2) * (1 - z / d.h) - inset

export function pyramid(F: Frame, d: Pyramid, face: THREE.Color) {
  footing(F, d)
  casing(F, d, COURSES, face)
  letters(F, d)
  round(F, d, face)
}

function footing(F: Frame, d: Pyramid) {
  const q = d.side / 2
  F.box(-q - 1.1, q + 1.1, -q - 1.1, q + 1.1, -F.deep, FOOT / 2, C.travertine)
  F.box(-q - 0.5, q + 0.5, -q - 0.5, q + 0.5, FOOT / 2, FOOT, C.travertine)
}

/** Its marble to the course `n`, each course a shade of its own, and its top if it is cut short. */
function casing(F: Frame, d: Pyramid, n: number, face: THREE.Color) {
  const c = d.h / COURSES
  for (let k = 0; k < n; k++) {
    const [z0, z1] = [k * c, (k + 1) * c]
    const [a, b] = [half(d, z0), half(d, z1)]
    for (let e = 0; e < 4; e++) {
      const S = F.sub(0, 0, (e * Math.PI) / 2)
      const col = face.clone().offsetHSL(0, 0, (lag(k * 7 + e * 3) - 0.6) * 0.035)
      const p = (u: number, v: number, z: number) => [u, v, z + FOOT]
      if (k === COURSES - 1) S.tri(p(-a, a, z0), p(a, a, z0), p(0, 0, d.h), col)
      else S.quad(p(-a, a, z0), p(a, a, z0), p(b, b, z1), p(-b, b, z1), col)
    }
  }
}

/** His name in large letters on the east and west faces, and the smaller lines under it. */
function letters(F: Frame, d: Pyramid) {
  const lean = d.side / 2 / d.h
  const line = (S: Frame, z: number, tall: number, wide: number, seed: number) => {
    const n = Math.round(wide / (tall * 0.62))
    for (let j = 0; j < n; j++) {
      if (lag(seed + j * 5) < 0.12) continue
      const u = -wide / 2 + ((j + 0.5) * wide) / n
      const m = tall * (0.12 + lag(seed + j) * 0.1)
      const v = (y: number) => d.side / 2 - y * lean + 0.03
      S.quad(
        [u - m, v(z), z + FOOT],
        [u + m, v(z), z + FOOT],
        [u + m, v(z + tall), z + tall + FOOT],
        [u - m, v(z + tall), z + tall + FOOT],
        CUT,
      )
    }
  }
  for (const e of [0, 1]) {
    const S = F.sub(0, 0, e * Math.PI)
    line(S, 16.6, 0.85, 11.4, 3 + e)
    line(S, 14.9, 0.6, 9.6, 71 + e)
    // How it was built, on the east only.
    if (e) for (let k = 0; k < 3; k++) line(S, 9.6 - k * 0.6, 0.34, 6.2, 131 + k * 17)
  }
}

/** The wall round it, its four columns, and Cestius's two statues before its west side. */
function round(F: Frame, d: Pyramid, face: THREE.Color) {
  const q = d.side / 2 + d.wall.out
  const { h } = d.wall
  const T = 0.6
  for (let e = 0; e < 4; e++) {
    const S = F.sub(0, 0, (e * Math.PI) / 2)
    // Its way in, towards the road.
    for (const [a, b] of (e
      ? [[-q, q - T]]
      : [
          [-q, -2.2],
          [2.2, q - T],
        ]) as Pt[]) {
      S.box(a, b, q - T, q, -S.deep, h, PART.tufa)
      S.box(a - 0.06, b + 0.06, q - T - 0.08, q + 0.08, h, h + 0.18, C.travertine)
    }
    const at = d.side / 2 + 2
    S.box(at - 0.75, at + 0.75, at - 0.75, at + 0.75, -S.deep, 0.8, C.travertine)
    S.column(at, at, 0.75, 0.8, 5.6, 'tuscan', face)
  }
  for (const e of [-1, 1]) {
    const [u, v] = [e * 4.6, d.side / 2 + 2.4]
    F.box(u - 0.62, u + 0.62, v - 0.55, v + 0.55, -F.deep, 0.24, face)
    F.box(u - 0.5, u + 0.5, v - 0.43, v + 0.43, 0.24, 1.5, face)
    F.box(u - 0.6, u + 0.6, v - 0.53, v + 0.53, 1.5, 1.68, face)
    togatus(F, u, v, 1.68, 2.1, PART.bronze)
  }
}

// --- its works -----------------------------------------------------------------------------

export function pyramidWorks(F: Frame, d: Pyramid, face: THREE.Color) {
  yearly(F, 2, (S, i) => {
    const q = d.side / 2
    trodden(
      S,
      [-q - 18, q + 18, -q - 18, q + 18],
      5,
      (u, v) => Math.max(Math.abs(u), Math.abs(v)) - q - 9,
    )
    footing(S, d)
    const marble = [5, 33][i]
    const core = [13, 43][i]
    casing(S, d, marble, face)
    kernel(S, d, marble, core)
    clutter(S, () => yard(S, d, core, face, i))
  })
}

/** Its core over its marble: brick outside, concrete within, stepped to stand on. */
function kernel(S: Site, d: Pyramid, from: number, to: number) {
  const c = d.h / COURSES
  for (let k = from - 1; k < to; k++) {
    const [z0, z1] = [k * c, (k + 1) * c]
    const m = half(d, z1, SKIN)
    if (m <= 0) return
    S.box(-m, m, -m, m, z0 + FOOT, z1 + FOOT, BRICK)
  }
  const z = to * c
  const m = half(d, z, SKIN + 0.55)
  if (m > 0.5)
    flat(
      S,
      [
        [-m, -m],
        [m, -m],
        [m, m],
        [-m, m],
      ],
      z + FOOT + 0.02,
      RAW.concrete,
      COL.concrete,
    )
}

function yard(S: Site, d: Pyramid, core: number, face: THREE.Color, i: number) {
  const q = d.side / 2
  const c = d.h / COURSES
  const top = core * c + FOOT
  const m = half(d, core * c, SKIN)
  // The crane that lifts to the top stands on its steps, higher as it rises.
  if (!i) {
    for (const e of [0, 2]) {
      const T = S.sub(0, 0, (e * Math.PI) / 2)
      hoist(
        T,
        { foot: [-3, q + 4.5], spread: [1, 0], head: [-3, m - 0.6, top + 7] },
        C.travertine,
        0,
        4,
        0.5,
      )
    }
  } else {
    const at = half(d, 32 * c)
    const T = S.sub(0, 0, 0)
    // A bank of timber stages up its north side, a landing at every lift.
    for (let k = 0; k < 9; k++) {
      const z = 2.6 + k * 2.9
      if (z > 33 * c) break
      const h = half(d, z)
      T.box(-2.4, 2.4, -h - 2.1, -h, z + FOOT - 0.16, z + FOOT, SITE.timber)
      for (const u of [-2.3, 2.3])
        T.box(u - 0.1, u + 0.1, -h - 2.05, -h - 1.85, 0, z + FOOT - 0.1, SITE.pole)
    }
    T.box(-2.6, 2.6, at - 0.1, at + 1.9, 32 * c + FOOT - 0.16, 32 * c + FOOT, SITE.timber)
    hoist(
      S,
      { foot: [2, q + 4], spread: [1, 0], head: [2, at + 1.2, 31.5] },
      face,
      0,
      5,
      0.4,
    )
  }
  for (let k = 0; k < [5, 7][i]; k++)
    stack(
      S.sub(q + 5 + (k % 2) * 4, -q + 3 + Math.floor(k / 2) * 4.4, 0.1 * k),
      face,
      3,
      2 - (k % 2),
      k + i,
    )
  for (let k = 0; k < 5 - i * 2; k++)
    block(S.sub(-q + 4 + k * 3.4, q + 6.5, lag(k)), face, -0.8, 0.8, -0.45, 0.45, 0.1, 0.7)
  pit(S.sub(-q - 6, -4, 0.1))
  heap(S.sub(-q - 7, 3), 2.6, 1.4, COL.pozzolana, 3)
  heap(S.sub(-q - 6.5, 9), 2.8, 1.5, COL.rubble, 5)
  cubes(S.sub(-q - 6, -10, 0.2), 2)
  // Bricks for its facing.
  for (let k = 0; k < 4 - i * 2; k++)
    S.sub(-q - 6 - (k % 2) * 2.6, -15 + Math.floor(k / 2) * 2, 0.08 * k).box(
      -1,
      1,
      -0.6,
      0.6,
      0,
      0.9 + lag(k) * 0.4,
      BRICK,
    )
  shed(S.sub(q + 8, q + 3, 0.3))
  timbers(S.sub(4, -q - 8, 1.4), 8, 3)
  cart(S.sub(-q + 2, q + 10, 1.4), !i, 5)
}
