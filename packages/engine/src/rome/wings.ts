/**
 * Plain walled buildings going up: a wing's four walls racked up course by course, then the
 * timbers of its roof, then its tiles; and Maecenas's sunken hall and the villa by the Tiber,
 * which are made of such wings.
 */
import * as THREE from 'three/webgpu'
import { Frame, type Order, PART } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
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
  as,
  clutter,
  COL,
  cubes,
  dirt,
  heap,
  pit,
  rising,
  shed,
  type Site,
  stack,
  yearly,
} from './worksite.ts'

/** How far a building has got: its walls by share of their height, its columns, its roofs. */
export interface Raised {
  walls: number
  columns: number
  timbers: boolean
  tiled: number
  /** Its plaster, and its garden. */
  done: boolean
  seed: number
}
const DONE: Raised = { walls: 1, columns: 1, timbers: true, tiled: 1, done: true, seed: 1 }
const RUBBLE = new THREE.Color('#B8A78C')

/** A walled, roofed wing over `r`, `h` to its eaves, its ridge along `along`. */
function wing(
  F: Frame,
  r: Rect,
  h: number,
  g: Raised,
  face: THREE.Color,
  opts: { along: 'u' | 'v'; pitch?: number; windows?: number; order?: number },
) {
  const [u0, u1, v0, v1] = r
  const pitch = opts.pitch ?? 0.34
  const span = opts.along === 'u' ? v1 - v0 : u1 - u0
  if (g.walls <= 0) return
  const up =
    g.walls < 1
      ? Math.max(0.12, g.walls * (0.75 + lag((opts.order ?? 0) + g.seed) * 0.4))
      : 1
  const tiled = g.walls >= 1 && (opts.order ?? 0) / 10 < g.tiled
  if (!tiled) {
    const c = 0.5
    const full = Math.round(h / c)
    const n = Math.min(full, Math.round(full * up))
    const t = 0.6
    const cz = h / full
    for (const [k, q] of (
      [
        [u0, u1, v0, v0 + t],
        [u0, u1, v1 - t, v1],
        [u0, u0 + t, v0 + t, v1 - t],
        [u1 - t, u1, v0 + t, v1 - t],
      ] as Rect[]
    ).entries())
      rising(F, q, 0, n, full, cz, RUBBLE, g.seed * 7 + (opts.order ?? 0) * 5 + k, -F.deep)
    if (g.timbers && g.walls >= 1)
      rafters(F, u0, u1, v0, v1, h, h + (span / 2) * pitch, opts.along)
    return
  }
  F.box(u0, u1, v0, v1, -F.deep, h, g.done ? face : RUBBLE, null)
  if (g.done) F.box(u0 - 0.03, u1 + 0.03, v0 - 0.03, v1 + 0.03, 0, 0.9, PART.tufa, null)
  F.roof(u0 - 0.4, u1 + 0.4, v0 - 0.4, v1 + 0.4, h, {
    along: opts.along,
    tiles: C.roofTemple,
    gable: null,
    pitch,
    acroteria: false,
    seed: 0.2 + lag(opts.order ?? 0) * 0.6,
  })
  const every = opts.windows
  if (!every) return
  const put = (S: Frame, len: number) => {
    const n = Math.floor(len / every)
    for (let k = 0; k < n; k++) {
      const u = (k - (n - 1) / 2) * every
      S.quad(
        [u - 0.35, 0.03, h - 1.5],
        [u + 0.35, 0.03, h - 1.5],
        [u + 0.35, 0.03, h - 0.55],
        [u - 0.35, 0.03, h - 0.55],
        PART.dark,
      )
    }
  }
  const [um, vm] = [(u0 + u1) / 2, (v0 + v1) / 2]
  put(F.sub(um, v1), u1 - u0)
  put(F.sub(um, v0, Math.PI), u1 - u0)
  put(F.sub(u1, vm, Math.PI / 2), v1 - v0)
  put(F.sub(u0, vm, -Math.PI / 2), v1 - v0)
}

// --- Maecenas's hall -------------------------------------------------------------------------

export interface Sunken {
  /** Its walls over the ground, and how far the covered head of its ramp comes out. */
  h: number
  head: { l: number; w: number }
}

/**
 * The hall called the Auditorium of Maecenas. Its floor lay 7 m under the ground and its walls
 * of reticulate reached 6 m over it, 24.10 by 10.60 m with a half-round end to the west; it was
 * entered down a slope (Platner and Ashby, Auditorium Maecenatis, pp. 60–61). Guessed: its tiled
 * roof, its windows, the covered way in at its east end and all of its works.
 */
function hallOf(F: Frame, d: Sunken, w: number, l: number, g: Raised) {
  const r = w / 2
  const vb = -l / 2 + r
  const body: Rect = [-r, r, vb, l / 2]
  const col = PART.tufa
  const up = g.walls < 1 ? g.walls : 1
  const z = d.h * up
  const tiled = g.tiled > 0
  if (up <= 0) return
  if (g.done || tiled) {
    as(F, RAW.reticulate, () => {
      const line = (a: Pt, b: Pt) => {
        const len = Math.hypot(b[0] - a[0], b[1] - a[1])
        F.skinQuad(
          [...a, -F.deep, 0, 0, 0],
          [...b, -F.deep, len, 0, 0],
          [...b, z, len, z, 0],
          [...a, z, 0, z, 0],
          col,
        )
      }
      line([-r, vb], [-r, l / 2])
      line([r, vb], [r, l / 2])
      line([-r, l / 2], [r, l / 2])
      for (let k = 0; k < 14; k++) {
        const p = (j: number): Pt => {
          const a = Math.PI + (j / 14) * Math.PI
          return [Math.cos(a) * r, vb + Math.sin(a) * r]
        }
        line(p(k), p(k + 1))
      }
    })
    // A course of tufa blocks at the corners and a plain cornice.
    F.box(
      -r - 0.18,
      r + 0.18,
      vb,
      l / 2 + 0.18,
      z - 0.35,
      z,
      C.travertine,
      C.travertine,
      true,
    )
    F.ring(
      0,
      vb,
      r - 0.4,
      r + 0.18,
      z - 0.35,
      z,
      14,
      C.travertine,
      C.travertine,
      Math.PI,
      Math.PI * 2,
    )
    F.roof(-r - 0.4, r + 0.4, vb, l / 2 + 0.4, z, {
      along: 'v',
      tiles: C.roofTemple,
      gable: col,
      pitch: 0.4,
      acroteria: false,
    })
    const apex = z + (r + 0.4) * 0.4
    for (let k = 0; k < 14; k++) {
      const p = (j: number) => {
        const a = Math.PI + (j / 14) * Math.PI
        return [Math.cos(a) * (r + 0.4), vb + Math.sin(a) * (r + 0.4), z]
      }
      F.tri(p(k), p(k + 1), [0, vb, apex], C.roofTemple)
    }
    for (const s of [-1, 1])
      for (let k = 0; k < 6; k++) {
        const v = vb + 1.8 + k * ((l / 2 - vb - 3.6) / 5)
        const u = s * (r + 0.03)
        F.quad(
          [u, v - 0.4, z - 2],
          [u, v + 0.4, z - 2],
          [u, v + 0.4, z - 0.8],
          [u, v - 0.4, z - 0.8],
          PART.dark,
        )
      }
  } else {
    const full = Math.round(d.h / 0.5)
    const n = Math.max(1, Math.round(full * up))
    const t = 0.8
    for (const [k, q] of (
      [
        [body[0], body[0] + t, vb, l / 2],
        [body[1] - t, body[1], vb, l / 2],
        [body[0] + t, body[1] - t, l / 2 - t, l / 2],
      ] as Rect[]
    ).entries())
      rising(F, q, 0, n, full, 0.5, col, k + g.seed, -F.deep)
    F.ring(0, vb, r - t, r, -F.deep, n * 0.5, 14, col, col, Math.PI, Math.PI * 2)
    // The floor far below, and the steps of its apse.
    F.box(-r + t, r - t, vb, l / 2 - t, -F.deep, 0.06, COL.pit)
    if (g.timbers) rafters(F, -r, r, vb, l / 2, d.h, d.h + r * 0.4, 'v')
  }
  const { l: rl, w: rw } = d.head
  if (up >= 0.6)
    wing(
      F,
      [-rw / 2, rw / 2, l / 2, l / 2 + rl],
      3.1,
      { ...g, tiled: tiled ? 1 : 0 },
      col,
      {
        along: 'v',
      },
    )
  if (g.done)
    F.quad(
      [-1, l / 2 + rl + 0.03, 0],
      [1, l / 2 + rl + 0.03, 0],
      [1, l / 2 + rl + 0.03, 2.4],
      [-1, l / 2 + rl + 0.03, 2.4],
      PART.dark,
    )
}

export function sunken(F: Frame, d: Sunken, w: number, l: number) {
  hallOf(F, d, w, l, DONE)
}

const HALL: Raised[] = [
  { ...DONE, walls: 0.34, timbers: false, tiled: 0, done: false, seed: 3 },
  { ...DONE, walls: 1, timbers: true, tiled: 0, done: false, seed: 5 },
]

export function sunkenWorks(F: Frame, d: Sunken, w: number, l: number) {
  yearly(F, HALL.length, (S: Site, i) => {
    dirt(S, [-w / 2 - 5, w / 2 + 7, -l / 2 - 4, l / 2 + 9], 2)
    hallOf(S, d, w, l, HALL[i])
    clutter(S, () => {
      if (i)
        scaffold(
          S,
          ringFaces([-w / 2, w / 2, -l / 2, l / 2], 1.3, [true, true, false, false]),
          0,
          d.h + 1,
        )
      hoist(
        S,
        { foot: [w / 2 + 4, 2], spread: [0, 1], head: [w / 2 - 2, 1, d.h + 5] },
        PART.tufa,
        0,
        3,
        0.4,
      )
      for (let k = 0; k < 4 - i; k++)
        heap(S.sub(-w / 2 - 3.4, -6 + k * 4.6), 2, 1.7 - i * 0.5, COL.earth, k)
      cubes(S.sub(w / 2 + 4, -5, 0.2), 4)
      pit(S.sub(w / 2 + 4.5, 8, 0.1))
      cart(S.sub(-2, l / 2 + 7.5, 1.3), !i, 3)
    })
  })
}

// --- the villa by the Tiber ------------------------------------------------------------------

export interface Farnesina {
  /** The bow's rings, outermost first, and its half-columns. */
  bow: [number, number, number]
  /** Its rooms' walls to the eaves, and its colonnades' columns. */
  h: number
  column: number
  order: Order
  /** How far each half runs from the middle, and the terrace before it. */
  half: number
  garden: number
}

/**
 * The villa found under the garden of the Farnesina, a half-round bow towards the river between
 * two courts, with a long half-buried gallery and a row of small rooms behind. Its southern half
 * is drawn as Lanciani planned it (Forma Urbis, sheet 20); the river had taken the other, which
 * mirrors it since the house "was symmetrically planned" (Digital Augustan Rome, Villa
 * Farnesina). Guessed: every height, the roofs, the garden, and the works.
 */
function villaOf(F: Frame, d: Farnesina, face: THREE.Color, g: Raised) {
  const [R, r1, r2] = d.bow
  const H = d.half
  const h = d.h
  const M = C.travertine
  // The main rooms across the back of the bow, the long gallery behind, and the small rooms.
  const mid = 21
  wing(F, [-mid, mid, -16, -6], h, g, face, { along: 'u', windows: 3.4, order: 1 })
  for (const s of [-1, 1]) {
    const side = (a: number, b: number): Pt => (s > 0 ? [a, b] : [-b, -a])
    wing(F, [...side(mid, H), -16, -6], h - 1.2, g, face, {
      along: 'u',
      windows: 3.4,
      order: 4 + s,
    })
    // The block of rooms that stands into the court.
    wing(F, [...side(20, 32), -6, 6], h - 0.9, g, face, {
      along: 'v',
      windows: 3,
      order: 6 + s,
    })
    const [a, b] = side(32, H)
    const [ca, cb] = side(20, H)
    // The court's colonnade, on three sides of it, against the rooms and its outer wall.
    if (g.columns > 0) {
      const z = 0.3
      const D = Frame.diameter(d.column, d.order)
      const E = 0.75
      const run = (S: Frame, len: number, deep: number, k0: number) => {
        S.box(-len / 2, len / 2, 0, deep, -S.deep, z, C.travertine)
        const n = Math.max(2, Math.round(len / 2.5))
        const upTo = Math.ceil(n * g.columns)
        for (let k = 0; k <= upTo && k <= n; k++)
          S.column(
            -len / 2 + D + ((len - 2 * D) * k) / n,
            deep - D * 0.7,
            D,
            z,
            d.column,
            d.order,
            M,
          )
        if (g.columns < 1) return
        S.box(
          -len / 2,
          len / 2,
          deep - D * 1.2,
          deep - D * 0.2,
          z + d.column,
          z + d.column + E,
          face,
          face,
          true,
        )
        const [hi, lo] = [z + d.column + E + deep * 0.3, z + d.column + E]
        if (g.tiled * 10 > k0) {
          S.quad(
            [-len / 2, 0, hi],
            [len / 2, 0, hi],
            [len / 2, deep + 0.3, lo],
            [-len / 2, deep + 0.3, lo],
            C.roofTemple,
          )
        } else if (g.timbers)
          for (let u = -len / 2 + 0.6; u < len / 2; u += 1.5)
            beam(S, [u, 0, hi], [u, deep, lo], 0.16, SITE.timber)
      }
      const len = b - a
      run(F.sub((a + b) / 2, -6), len, 2.6, 3)
      run(F.sub(s * H, 2.5, (-s * Math.PI) / 2), 17, 2.6, 5)
      run(F.sub(s * 32, 1.7, (s * Math.PI) / 2), 8.6, 2.6, 6)
    }
    if (g.walls > 0.3) {
      const top = 4.6 * Math.min(1, g.walls)
      const [p, q] = side(H, H + 0.6)
      F.box(p, q, -28, 11, -F.deep, top, g.done ? face : RUBBLE)
      F.box(ca, cb, 10.5, 11, -F.deep, top, g.done ? face : RUBBLE)
    }
    // The gallery on piers that looks over the terrace to the river.
    const [ga, gb] = side(16.5, H + 0.6)
    F.box(ga, gb, 11, 16, -F.deep, 0.3, C.travertine)
    if (g.walls >= 0.6) {
      const n = Math.round((gb - ga) / 3.4)
      for (let k = 0; k <= n; k++) {
        const u = ga + 0.4 + ((gb - ga - 0.8) * k) / n
        F.box(u - 0.4, u + 0.4, 15.2, 16, 0.3, 3.6, g.done ? face : RUBBLE)
      }
      if (g.columns >= 1) {
        F.box(ga, gb, 15.2, 16, 3.6, 4.2, face, face, true)
        if (g.tiled > 0.6)
          F.quad(
            [ga, 11, 5.3],
            [gb, 11, 5.3],
            [gb, 16.4, 4.2],
            [ga, 16.4, 4.2],
            C.roofTemple,
          )
      }
    }
    if (g.done) {
      for (let k = 0; k < 4; k++)
        F.tree(s * (34.5 + k * 2.1), 1.4 + (k % 2) * 3.4, 0.9, k % 2 ? 'oak' : 'cypress')
      const beds = side(34.6, H - 3.4)
      F.b.beds(
        [
          [beds[0], -2.6],
          [beds[1], -2.6],
          [beds[1], 9.6],
          [beds[0], 9.6],
        ].map(([u, v]) => F.p(u, v)),
        0.12,
        F.base,
      )
    }
  }
  const HB = H + 0.6
  // The gallery behind, half in the ground, on a row of pillars, and the small rooms.
  wing(F, [-HB, HB, -23.6, -16], 4.2, g, face, { along: 'u', windows: 3.9, order: 7 })
  wing(F, [-HB, HB, -28, -23.6], 3, g, face, {
    along: 'u',
    windows: 3.9,
    order: 8,
    pitch: 0.3,
  })
  bowOf(F, d, R, r1, r2, face, M, g)
  terraces(F, d, face, g)
}

/** The half-round: two curved galleries, one inside the other, round a small court. */
function bowOf(
  F: Frame,
  d: Farnesina,
  R: number,
  r1: number,
  r2: number,
  face: THREE.Color,
  M: THREE.Color,
  g: Raised,
) {
  if (g.walls <= 0) return
  const N = 28
  const wall = g.done ? face : RUBBLE
  const outer = 4.9 * Math.min(1, g.walls)
  const inner = 5.9 * Math.min(1, g.walls)
  for (const [a, b, z] of [
    [R - 0.6, R, outer],
    [r1 - 0.6, r1, inner],
    [r2 - 0.5, r2, outer * 0.95],
  ]) {
    F.ring(0, 0, a, b, -F.deep, z, N, wall, wall, 0, Math.PI)
    for (const s of [-1, 1]) F.box(s > 0 ? a : -b, s > 0 ? b : -a, -6, 0, -F.deep, z, wall)
  }
  if (g.columns >= 1) {
    // Half-columns round its outside.
    const n = 17
    const D = 0.55
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI
      F.sub(Math.cos(a) * R, Math.sin(a) * R, Math.PI / 2 - a + Math.PI).column(
        0,
        0,
        D,
        0,
        4.3,
        d.order,
        M,
        true,
      )
    }
    F.ring(0, 0, R - 0.6, R + 0.35, 4.3, 4.9, N, face, face, 0, Math.PI)
  }
  if (g.tiled < 0.5) return
  // Its roofs, falling out to the garden and in to the court from the wall between.
  const lean = (a: number, za: number, b: number, zb: number) => {
    for (let k = 0; k < N; k++) {
      const p = (j: number, r: number, z: number) => {
        const t = (j / N) * Math.PI
        return [Math.cos(t) * r, Math.sin(t) * r, z]
      }
      F.quad(p(k, a, za), p(k + 1, a, za), p(k + 1, b, zb), p(k, b, zb), C.roofTemple)
    }
    for (const s of [-1, 1])
      F.quad([s * a, 0, za], [s * a, -6, za], [s * b, -6, zb], [s * b, 0, zb], C.roofTemple)
  }
  lean(r1, 6.05, R + 0.5, 4.95)
  lean(r1 - 0.4, 6.05, r2 - 0.7, 4.75)
  if (!g.done) return
  F.drum(0, 1.5, 2.2, 2.2, -0.5, 0.5, 20, C.travertine)
  F.drum(0, 1.5, 1.85, 1.85, 0.3, 0.52, 20, COL.water)
  for (let k = 0; k < 5; k++) {
    const a = 0.35 + (k / 4) * (Math.PI - 0.7)
    F.tree(Math.cos(a) * 7.6, Math.sin(a) * 7.6, 0.8, k % 2 ? 'oak' : 'cypress')
  }
}

/** The garden stepping down to the river, and its landing. */
function terraces(F: Frame, d: Farnesina, face: THREE.Color, g: Raised) {
  const H = d.half + 0.6
  const v = d.garden
  F.box(-H, H, v - 0.8, v, -F.deep - 3, g.walls >= 0.3 ? 0.7 : -0.4, PART.tufa, face)
  if (!g.done) return
  F.steps(-3.2, 3.2, v, v + 3.6, -3.2, 0.2, '+v', face)
  for (const s of [-1, 1])
    for (let k = 0; k < 7; k++)
      F.tree(
        s * (21 + k * 3.7),
        v - 2.4 - (k % 2) * 1.6,
        0.85 + lag(k + s) * 0.4,
        k % 3 ? 'cypress' : 'plane',
      )
}

export function farnesina(F: Frame, d: Farnesina, face: THREE.Color) {
  villaOf(F, d, face, DONE)
}

const VILLA: Raised[] = [
  { ...DONE, walls: 0.3, columns: 0, timbers: false, tiled: 0, done: false, seed: 2 },
  { ...DONE, walls: 1, columns: 0.5, timbers: true, tiled: 0, done: false, seed: 4 },
  { ...DONE, walls: 1, columns: 1, timbers: true, tiled: 0.62, done: false, seed: 6 },
]

export function farnesinaWorks(F: Frame, d: Farnesina, face: THREE.Color) {
  const H = d.half
  yearly(F, VILLA.length, (S: Site, i) => {
    dirt(S, [-H - 3, H + 3, -31, d.garden], 6)
    villaOf(S, d, face, VILLA[i])
    clutter(S, () => {
      if (i === 1) {
        scaffold(
          S,
          ringFaces([-21, 21, -16, -6], 1.2, [false, false, false, true]),
          0,
          d.h + 1,
        )
        for (const s of [-1, 1])
          scaffold(
            S,
            ringFaces([Math.min(s * 20, s * 32), Math.max(s * 20, s * 32), -6, 6], 1.2, [
              s > 0,
              s < 0,
              true,
              false,
            ]),
            0,
            d.h,
          )
      }
      if (i < 2)
        for (const s of [-1, 1])
          hoist(
            S,
            { foot: [s * 36, 1], spread: [1, 0], head: [s * 31, -4, d.h + 5] },
            PART.tufa,
            0,
            3,
            0.4,
          )
      // What came by river, piled on the bank.
      const n = 9 - i * 3
      for (let k = 0; k < n; k++) {
        const Q = S.sub(-34 + k * 8.4, d.garden - 3 - (k % 2) * 2, lag(k) * 0.6)
        if (k % 3 === 0) stack(Q, C.travertine, 3, 2, k)
        else if (k % 3 === 1) cubes(Q, k)
        else heap(Q, 2, 1.3, COL.pozzolana, k)
      }
      timbers(S.sub(39, 5, 0.4), 6, 2)
      pit(S.sub(-38, 3, 0.4))
      shed(S.sub(-37, -2 + i * 8, 0.1))
      cart(S.sub(8, d.garden - 4, 1.8), i !== 1, 5)
    })
  })
}
