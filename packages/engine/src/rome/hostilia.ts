/**
 * The old senate house after its fire. In January 52 BCE the crowd burnt Clodius's body in it
 * on a pyre of its own "benches, platforms, tables and record books" (Asconius, In Milonianam
 * 33 C) and the hall went up with it, still smouldering at the funeral feast (Dio 40.49.3).
 * The Senate gave the rebuilding to Faustus Sulla, its builder's son (Dio 40.50.2). What
 * stood was pulled down again before 44 (Dio 44.5.1), and whether it was ever finished is
 * not certain.
 *
 * No source says when it was finished. Cicero, thanking Caesar in the Senate in 46, speaks of
 * "the walls of this curia" (Pro Marcello 10), taken here as this one: so it is drawn finished
 * from that year. Faustus sided with Pompey, and was killed in Africa in 46 (Bellum Africum
 * 95); the works are drawn idle in 48, a guess.
 *
 * Nothing of the building has been found for certain. Guessed: how much of the shell stood,
 * what of it was built on again, its walls of squared tufa under plaster, how much stood in
 * each year, and the yard, its crane and scaffolds. It rises on the lines of the finished
 * model (monuments.ts `curia`), itself a hypothesis.
 */
import * as THREE from 'three/webgpu'
import { Frame } from './architecture.ts'
import { C, RAW } from './builder.ts'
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

export interface Hostilia {
  h: number
  podium: number
}

const YEARS = 5
/** The years as they are drawn, 51 BCE the first: the third is the idle one's too, without its men. */
const [CLEARING, RISING, WALLED, IDLE, ROOFED] = [0, 1, 2, 3, 4]
/** Courses in the height of its walls, what the fire left that is built on, and what stands. */
const HIGH = 30
const KEPT = 5
const WALLS = [7, 19, HIGH, HIGH, HIGH]
const T = 1.4
const TUFA = SITE.tufa
/** Its stone where the fire has been at it, less and more, and its plaster smoked. */
const SCORCHED = new THREE.Color('#8E7F66')
export const SOOT = new THREE.Color('#5B5146')
export const SMOKED = new THREE.Color('#A99D8A')
/** Reused for each piece's own stain. */
const shade = new THREE.Color()
export const ASH = new THREE.Color('#77706A')
/** The door and the three windows, as the finished hall has them. */
const [DOOR, DOOR_H] = [1.6, 7]
const LIGHT = 1.1

interface Lines {
  half: number
  back: number
  front: number
  P: number
  H: number
  /** The windows' middles, sills and heads. */
  lights: number[]
  z0: number
  z1: number
}

const linesOf = (d: Hostilia, w: number, l: number): Lines => ({
  half: w / 2,
  back: -l / 2,
  front: l / 2 - Frame.flight(d.podium),
  P: d.podium,
  H: d.h,
  lights: [-w * 0.26, 0, w * 0.26],
  z0: d.podium + d.h * 0.62,
  z1: d.podium + d.h * 0.9,
})

/** What of the front wall stands between its door and windows: pieces across, and from and to. */
function pieces(L: Lines): [number, number, number, number][] {
  const { half, P, H, lights, z0, z1 } = L
  const top = P + H
  const cuts = [-half, ...lights.flatMap((u) => [u - LIGHT, u + LIGHT]), half]
  const out: [number, number, number, number][] = [
    [-half, -DOOR, P, z0],
    [DOOR, half, P, z0],
    [-DOOR, DOOR, P + DOOR_H, z0],
    [-half, half, z1, top],
  ]
  for (let k = 0; k < cuts.length; k += 2) out.push([cuts[k], cuts[k + 1], z0, z1])
  return out
}

// --- the fire -----------------------------------------------------------------------------

/**
 * A piece of a burnt wall from z to `top`: plaster smoked below, bare scorched stone, then
 * soot. The whole wall stood `H` high on `P`, in `courses`; `s` varies where its stains change.
 */
export function burntWall(
  F: Frame,
  r: Rect,
  P: number,
  H: number,
  courses: number,
  z: number,
  top: number,
  s: number,
) {
  const c = H / courses
  const n = 7
  for (let k = 0; k < n && z < top; k++) {
    const [lo, hi] = [k, k + 1].map((x) => P + Math.round((x * courses) / n) * c)
    if (hi <= z) continue
    const e = Math.min(top, hi)
    const t = Math.min(1, Math.max(0, (k + lag(s * 3 + k * 5) * 1.3 - 0.8) / (n - 2.4)))
    const col = shade
      .copy(t < 0.5 ? SMOKED : SCORCHED)
      .lerp(t < 0.5 ? SCORCHED : SOOT, t < 0.5 ? t * 2 : t * 2 - 1)
    ashlar(F, r, Math.max(z, lo), e, c, col, e >= top - 0.01)
  }
}

/** What the fire left: the shell, its roof fallen in, for the rest of the year. */
export function hostiliaBurnt(
  F: Frame,
  d: Hostilia,
  w: number,
  l: number,
  face: THREE.Color,
) {
  const L = linesOf(d, w, l)
  const { half, back, front, P, H } = L
  F.box(-half, half, back, front, -F.deep, P, face)
  F.steps(-w * 0.3, w * 0.3, front, l / 2, 0, P, '+v', face)
  flat(F, corners([-half, half, back, front]), P + 0.03, RAW.earth, ASH)
  /** How high the shell stands `s` metres round it: the front and the corners best. */
  const stands = (s: number, best: number) => {
    const n = 0.5 + 0.5 * Math.sin(s * 0.42 + 1.1) * Math.sin(s * 0.17 + 0.4)
    return P + H * Math.min(1, best - 0.36 * n)
  }
  const piece = (r: Rect, z: number, top: number, s: number) =>
    burntWall(F, r, P, H, HIGH, z, top, s)
  const run = (
    from: number,
    to: number,
    of: (a: number, b: number) => Rect,
    best: number,
    s0: number,
  ) => {
    const n = Math.round((to - from) / 0.9)
    for (let k = 0; k < n; k++) {
      const [a, b] = [k, k + 1].map((x) => from + ((to - from) * x) / n)
      // Its corners stand higher than its middle.
      const end = Math.abs((k + 0.5) / n - 0.5) * 0.36
      piece(of(a, b), P, stands(s0 + a, best + end), s0 + k)
    }
  }
  run(-half, half, (a, b) => [a, b, back, back + T], 0.86, 3)
  run(back + T, front - T, (a, b) => [-half, -half + T, a, b], 0.88, 40)
  run(back + T, front - T, (a, b) => [half - T, half, a, b], 0.74, 80)
  for (const [k, [u0, u1, a, b]] of pieces(L).entries()) {
    const n = Math.max(1, Math.round((u1 - u0) / 1.2))
    for (let j = 0; j < n; j++) {
      const [p, q] = [j, j + 1].map((x) => u0 + ((u1 - u0) * x) / n)
      const s = p + half + 120
      piece([p, q, front - T, front], a, Math.min(b, stands(s, 1.14)), k * 7 + j)
    }
  }
  clutter(F, () => {
    fallen(F, L)
    // Charred beams dragged out before its door, and what was thrown from it.
    heap(F.sub(-half * 0.55, l / 2 + 1.6), 1.6, 0.5, ASH, 4)
    heap(F.sub(half * 0.62, l / 2 + 1.4), 2, 0.7, COL.rubble, 9)
    for (let k = 0; k < 4; k++) {
      const [u, v] = [-3.4 + k * 1.5, l / 2 + 1.1 + (k % 2) * 0.8]
      beam(F, [u - 1.5, v, 0.15], [u + 1.7, v + lag(k) * 1.6, 0.25], 0.26, SITE.charred)
    }
    heap(F.sub(-half - 2.2, back + 6), 2.3, 0.9, SITE.rubble, 12)
    heap(F.sub(half + 1.9, 2), 2.6, 1.1, SITE.rubble, 15)
  })
}

/** Inside it: the roof's timbers lying as they fell, tiles and ash. */
function fallen(F: Frame, { half, back, front, P, H }: Lines) {
  const [u, v0, v1] = [half - T, back + T, front - T]
  for (let k = 0; k < 7; k++) {
    const at = [(lag(k + 3) - 0.5) * u * 1.3, v0 + 2 + ((v1 - v0 - 4) * k) / 6]
    const S = F.sub(at[0], at[1], lag(k) * 3)
    const r = 2 + lag(k + 8) * 1.4
    const col = [ASH, SITE.rubble, new THREE.Color('#8A5B47')][k % 3]
    raisedHeap(S, r, 0.8 + lag(k + 2), col, k, P)
  }
  for (let k = 0; k < 15; k++) {
    const a = lag(k + 11) * Math.PI
    const c = [(lag(k + 21) - 0.5) * u * 1.2, v0 + 2 + lag(k + 31) * (v1 - v0 - 4)]
    const len = 3 + lag(k + 41) * 5
    const p = (e: number) => [
      Math.max(-u, Math.min(u, c[0] + e * Math.cos(a) * len * 0.5)),
      Math.max(v0, Math.min(v1, c[1] + e * Math.sin(a) * len * 0.5)),
      P + (e < 0 ? 0.3 : 0.5 + lag(k + 51) * 2.2),
    ]
    beam(F, p(-1), p(1), 0.3, SITE.charred)
  }
  // Two of its trusses' beams still caught on the walls, one end down.
  for (const [v, e] of [
    [v0 + 6.4, 1],
    [v0 + 15, -1],
  ])
    beam(
      F,
      [e * (u + 0.5), v, P + H * 0.52],
      [-e * u * 0.5, v + 1.4, P + 0.4],
      0.42,
      SITE.charred,
    )
}

const raisedHeap = (
  F: Frame,
  r: number,
  h: number,
  col: THREE.Color,
  seed: number,
  z: number,
) => heap(F, r, h, col, seed, z, RAW.concrete)

// --- the rebuilding -----------------------------------------------------------------------

export function hostilia(F: Frame, d: Hostilia, w: number, l: number, face: THREE.Color) {
  const L = linesOf(d, w, l)
  for (let i = 0; i < YEARS; i++)
    during(F, YEARS, i, i, (S) => {
      body(S, L, w, l, face, i)
      clutter(S, () => {
        men(S, L, i)
        yard(S, L, l, i, face)
      })
    })
}

function body(F: Site, L: Lines, w: number, l: number, face: THREE.Color, i: number) {
  const { half, back, front, P, H } = L
  const c = H / HIGH
  const old = i === ROOFED ? face : SMOKED
  F.box(-half, half, back, front, -F.deep, P, old)
  F.steps(-w * 0.3, w * 0.3, front, l / 2, 0, P, '+v', old)
  flat(
    F,
    corners([-half + T, half - T, back + T, front - T]),
    P + 0.03,
    i ? RAW.concrete : RAW.earth,
    i ? COL.concrete : ASH,
  )
  const n = WALLS[i]
  const done = n >= HIGH
  // What the fire left sound, cut back to a level bed, under the new courses.
  const z = P + KEPT * c
  const ring: Rect[] = [
    [-half, half, back, back + T],
    [-half, -half + T, back + T, front - T],
    [half - T, half, back + T, front - T],
  ]
  const plaster = (r: Rect) => {
    const [a, b] = [P, P + H]
    F.box(r[0], r[1], r[2], r[3], a, b, face)
  }
  for (const [k, r] of ring.entries()) {
    if (i === ROOFED && k) {
      plaster(r)
      continue
    }
    ashlar(F, r, P, z, c, SCORCHED, n <= KEPT)
    const lead = done ? 0 : i === CLEARING ? [1, 0.4, -2][k] : [2, 0.6, -0.8][k]
    rising(F, r, z, n - KEPT + lead, HIGH - KEPT, c, TUFA, k * 9 + i)
  }
  for (const [u0, u1, a, b] of pieces(L)) {
    if (i === ROOFED) {
      F.box(u0, u1, front - T, front, a, b, face)
      continue
    }
    const m = Math.max(1, Math.round((u1 - u0) / 2.6))
    for (let k = 0; k < m; k++) {
      const [p, q] = [k, k + 1].map((x) => u0 + ((u1 - u0) * x) / m)
      const top = done ? b : P + (n - Math.round(lag(p * 3 + i) * 2.6)) * c
      const e = Math.min(b, top)
      const r: Rect = [p, q, front - T, front]
      if (a < z) ashlar(F, r, a, Math.min(z, e), c, SCORCHED, e <= z)
      if (e > Math.max(a, z)) ashlar(F, r, Math.max(a, z), e, c, TUFA)
    }
  }
  if (i > CLEARING && i < ROOFED) {
    // Props in the openings while the wall over them is green.
    for (const u of [-DOOR + 0.2, DOOR - 0.2])
      beam(F, [u, front - T / 2, P], [u, front - T / 2, P + DOOR_H], 0.2, SITE.timber)
    if (done)
      for (const m of L.lights)
        for (const e of [-1, 1])
          beam(
            F,
            [m + e * (LIGHT - 0.15), front - T / 2, L.z0],
            [m + e * (LIGHT - 0.15), front - T / 2, L.z1],
            0.16,
            SITE.timber,
          )
  }
  if (!done) return
  const [top, run] = [P + H, half + 0.4]
  const rise = run * (2 / 9)
  const gable = (v: number, col: THREE.Color) => {
    for (const e of [0, -T * 0.6])
      F.tri([-half, v + e, top], [half, v + e, top], [0, v + e, top + half * (2 / 9)], col)
  }
  // The trusses reach half way when the work stops.
  const last = i === ROOFED ? front + 0.4 : back + (front - back) * 0.45
  rafters(F, -run, run, back - 0.4, last, top, top + rise)
  for (let v = back + 1.5; v < last - 1; v += 3) {
    beam(F, [0, v, top], [0, v, top + rise - 0.3], 0.24, SITE.timber)
    beam(F, [-half, v, top + 0.1], [half, v, top + 0.1], 0.3, SITE.timber)
  }
  gable(back + T * 0.6, TUFA)
  if (i !== ROOFED) return
  gable(front, face)
  F.door(0, front, DOOR * 2, P, DOOR_H, face)
  const to = back + (front - back) * 0.62
  covering(F, run, back - 0.4, to, top + 0.02, rise, C.roofTemple)
  covering(F, run, to + 2.4, front - 2, top - 0.02, rise, null)
}

/** Its scaffolds and its crane; in the idle year nothing but the poles left standing. */
function men(F: Site, L: Lines, i: number) {
  const { half, back, front, P, H } = L
  const c = H / HIGH
  const top = P + WALLS[i] * c
  const ring: Rect = [-half, half, back, front]
  if (i === RISING || i === WALLED)
    scaffold(F, ringFaces(ring, 1.2, [true, true, true, true]), 0, top + 1.2)
  if (i === IDLE) scaffold(F, ringFaces(ring, 1.2, [true, false, false, true]), 0, top)
  if (i === ROOFED)
    scaffold(F, ringFaces(ring, 1.2, [false, false, false, true]), 0, P + H + 1)
  if (i === IDLE) return
  hoist(
    F,
    {
      foot: [-half - 6, 1],
      spread: [0, 1],
      head: [-half + 0.7, 1, top + (i > RISING ? 7 : 5)],
    },
    i === CLEARING
      ? SCORCHED
      : i === RISING
        ? TUFA
        : i === ROOFED
          ? C.roofTemple
          : SITE.timber,
    0,
    3.6,
    0.2,
  )
}

/** Its yard, on the open ground by its east side and before its steps. */
function yard(F: Site, L: Lines, l: number, i: number, face: THREE.Color) {
  const { half, back } = L
  const at = (u: number, v: number, turn = 0) => F.sub(-half + u, v, turn)
  dirt(F, [-half - 11.4, -half - 1.4, back + 1, l / 2 + 2], 21)
  if (i === CLEARING) {
    // What the fire spoiled, carted off: rubble, burnt beams, and blocks fit to use again.
    heap(at(-4, 9.6), 2.4, 1.3, SITE.rubble, 2)
    heap(at(-8.4, 7), 2.6, 1.4, ASH, 5)
    for (let k = 0; k < 6; k++) {
      const z = 0.2 + (k > 3 ? 0.34 : 0)
      const u = -9.6 + (k % 4) * 0.42 + (k > 3 ? 0.2 : 0)
      const [S, m] = [at(0, -8), 5 + lag(k) * 1.4]
      beam(S, [u, -m / 2, z], [u, m / 2, z], 0.32, SITE.charred)
    }
    stack(at(-6.6, -3.4, 0.1), SCORCHED, 3, 2, 4)
    stack(at(-6.2, -5.8, -0.08), SCORCHED, 2, 2, 7)
    cart(at(-4.4, l / 2 + 3.4, 1.4), true, 2)
    return
  }
  for (let k = 0; k < [0, 4, 2, 2, 1][i]; k++)
    stack(
      at(-7.4, 9 - k * 3.4 - (i === RISING ? 0 : 3), 0.08 * k),
      TUFA,
      3,
      2 - (k % 2),
      k + i,
    )
  if (i === RISING) {
    pit(at(-6.6, back + 6))
    heap(at(-4.4, back + 10), 1.8, 1, COL.pozzolana, 6)
  }
  if (i !== IDLE) {
    shed(at(-7.6, back + 3.6, -Math.PI / 2))
    cart(at(-4.2, l / 2 + 3.2, 1.5), true, i)
  }
  if (i > RISING) timbers(at(-8.6, -4, 0.05), 8, i)
  if (i === ROOFED) {
    for (let k = 0; k < 4; k++)
      at(-6 + (k % 2) * 2.8, 4 + Math.floor(k / 2) * 1.6).box(
        -1.1,
        1.1,
        -0.5,
        0.5,
        0,
        0.8,
        C.roof,
      )
    stack(at(-7, 11), face, 2, 1, 3)
  }
}
