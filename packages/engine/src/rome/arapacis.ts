/**
 * The Ara Pacis, and its works from 13 to 10 BCE.
 *
 * Its screen of Luna marble measured 11.625 m from east to west by 10.55, and stood about 6 m
 * high (Platner & Ashby, Ara Pacis), with a door 'flanked with pilasters' in the middle of its
 * east and west sides and a pilaster at each corner. It stood at the edge of a terrace: nine
 * steps climbed to its west door, and the east one was level with the Via Flaminia (Digital
 * Augustan Rome, Pax Augusta, Ara), with a paved way between (Frischer 2017, 1:24). Outside,
 * scrolls of acanthus run below and figures above, a meander between them: a procession on
 * each long side, two scenes on each of the others. Inside are garlands on ox-skulls over
 * panels like a fence of boards. The altar stood under the open sky on four steps, four more
 * climbing its front, its table between two side walls that end in scrolls and winged lions
 * (Museo dell'Ara Pacis, External and Altar).
 *
 * The reliefs are shapes in their places, not copies. Guessed: the heights within the 6 m,
 * the doors' width, the steps' sizes, the cornice (the one there now is restored), the
 * terrace's height and outline, and every one of its works.
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { type Pt, RAW, SKIN, STONE } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { hoist, lag, ringFaces, scaffold } from './works.ts'
import {
  ashlar,
  block,
  clutter,
  COL,
  coursed,
  heap,
  moulded,
  pit,
  rising,
  shed,
  type Site,
  stack,
  trodden,
  yearly,
} from './worksite.ts'

export interface AraPacis {
  /** How high the terrace is over the plain, and its steps. */
  raised: number
  steps: number
  /** The screen's height, its walls' thickness and its doors' width, metres. */
  h: number
  wall: number
  door: number
}

const MARBLE = STONE.marble.face
const SHADE = new THREE.Color('#DDD8CD')
const RELIEF = new THREE.Color('#F3EFE6')
const TRAVERTINE = STONE.travertine.face
const YEARS = 4
/** The screen from its foot up: its base, the scrolls, the meander, the figures, the beam over them. */
const BAND = { base: 0.4, scrolls: 2.3, meander: 2.62, figures: 4.35, beam: 5.15 }
/** The terrace: how far its top runs past the screen to the sides and the back, and its slopes. */
const TERRACE = { side: 11, back: 16, fall: 11 }

/** A face of the screen, in its own frame: +v out of the wall, u along it. */
interface Face {
  F: Frame
  half: number
  /** Whether a door is in its middle. */
  door: boolean
}

function faces(F: Frame, w: number, l: number): Face[] {
  return [
    { F: F.sub(0, l / 2), half: w / 2, door: true },
    { F: F.sub(w / 2, 0, Math.PI / 2), half: l / 2, door: false },
    { F: F.sub(0, -l / 2, Math.PI), half: w / 2, door: true },
    { F: F.sub(-w / 2, 0, -Math.PI / 2), half: l / 2, door: false },
  ]
}

export function araPacis(F: Frame, d: AraPacis, w: number, l: number) {
  terrace(F, d, w, l, 1, 0)
  way(F, d, l)
  flight(F, d, l)
  const S = F.sub(0, 0)
  platform(S, d, w, l)
  screen(S, d, w, l)
  crown(S, d, w, l)
  for (const [k, f] of faces(S, w, l).entries()) {
    carved(f, d, k)
    lined(f, d)
  }
  altar(S, d)
}

const eased = (t: number) => {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

/** The made ground behind its west front, `done` of its height, trodden where `bare`; and the wall along its edge. */
function terrace(F: Frame, d: AraPacis, w: number, l: number, done: number, bare: number) {
  const H = d.raised * done
  const edge = l / 2 - 0.35
  const { side, back, fall } = TERRACE
  // How far past its level top a point is, its corners rounded.
  const past = (u: number, v: number) =>
    Math.hypot(Math.max(0, Math.abs(u) - w / 2 - side), Math.max(0, -v - l / 2 - back))
  const height = (u: number, v: number) => -1.6 + (H + 1.6) * (1 - eased(past(u, v) / fall))
  const U = w / 2 + side + fall
  const V = l / 2 + back + fall
  const [n, m] = [40, 28]
  const us = Array.from({ length: n + 1 }, (_, i) => -U + (2 * U * i) / n)
  const sheet = (up: number, at: (u: number, v: number) => number[]) =>
    Array.from({ length: m + 1 }, (_, j) => {
      const v = edge - ((edge + V) * j) / m
      return us.map((u) => [u, v, height(u, v) + up, ...at(u, v)])
    })
  turfed(
    F,
    sheet(0, (u, v) => [0, u + v * 0.6, 0]),
  )
  // Worn at the altar's foot; in its works, wherever they have been.
  const worn = (u: number, v: number) => {
    const near = Math.hypot(
      Math.max(0, Math.abs(u) - w / 2),
      Math.max(0, Math.abs(v) - l / 2),
    )
    return bare ? bare * (1 - eased((near - 5) / 17)) : 0.7 * (1 - eased(near / 3))
  }
  moulded(
    F,
    sheet(0.05, (u, v) => [u, v, worn(u, v)]),
    RAW.ground,
    COL.white,
  )
  for (const e of [-1, 1])
    for (let i = 0; i < n; i++) {
      const [a, c] = [us[i], us[i + 1]]
      if (Math.sign(a + c) !== e || Math.min(Math.abs(a), Math.abs(c)) < w / 2 - 1.2)
        continue
      const [p, q] = [height(a, edge), height(c, edge)]
      if (Math.max(p, q) < 0.05) continue
      const at = [
        [a, edge + 0.3],
        [c, edge + 0.3],
      ] as Pt[]
      const up: Pt = [p + 0.1, q + 0.1]
      coursed(F, at, -1.4, up, 0.5, TRAVERTINE)
      F.quad(
        [a, edge - 0.15, p + 0.1],
        [c, edge - 0.15, q + 0.1],
        [c, edge + 0.3, q + 0.1],
        [a, edge + 0.3, p + 0.1],
        TRAVERTINE,
      )
    }
}

/** A sheet of grown turf, a grid of corners (worksite.ts `moulded`). */
function turfed(F: Frame, rows: number[][][]) {
  const { look } = F.b
  const nz = (j: number, i: number) => {
    const get = (a: number, b: number) =>
      rows[Math.max(0, Math.min(rows.length - 1, a))][
        Math.max(0, Math.min(rows[0].length - 1, b))
      ]
    const [a, c, d, e] = [get(j - 1, i), get(j + 1, i), get(j, i - 1), get(j, i + 1)]
    const du = (e[2] - d[2]) / Math.max(1e-6, e[0] - d[0])
    const dv = (a[2] - c[2]) / Math.max(1e-6, a[1] - c[1])
    const q = Math.hypot(du, dv, 1)
    const [x, y] = [-du / q, -dv / q]
    return [F.r[0] * x + F.f[0] * y, F.r[1] * x + F.f[1] * y, 1 / q]
  }
  F.b.look = SKIN.crag * 10
  for (let j = 0; j + 1 < rows.length; j++)
    for (let i = 0; i + 1 < rows[0].length; i++) {
      const [p, q, r, s] = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]
      const [a, b, c, d] = [nz(j, i), nz(j, i + 1), nz(j + 1, i + 1), nz(j + 1, i)]
      F.tri(p, r, q, COL.white, [a, c, b])
      F.tri(p, s, r, COL.white, [a, d, c])
    }
  F.b.look = look
}

/** The paved way from its east door over the terrace towards the road. */
function way(F: Frame, d: AraPacis, l: number) {
  const half = d.door / 2
  const { back, fall } = TERRACE
  const n = 12
  const V = l / 2 + back + fall * 0.8
  const z = (v: number) =>
    -1.6 + (d.raised + 1.6) * (1 - eased((-v - l / 2 - back) / fall)) + 0.1
  for (let k = 0; k < n; k++) {
    const [a, c] = [k, k + 1].map((e) => -l / 2 - ((V - l / 2) * e) / n)
    F.b.look = 80
    F.skinQuad(
      [-half, a, z(a), a, -half, 0],
      [half, a, z(a), a, half, 0],
      [half, c, z(c), c, half, 0],
      [-half, c, z(c), c, -half, 0],
      TRAVERTINE,
    )
    F.b.look = 0
  }
}

/** The nine steps up to its west door, between low walls. */
function flight(F: Frame, d: AraPacis, l: number) {
  const run = d.steps * 0.36
  const half = d.door / 2 + 0.35
  F.steps(-half, half, l / 2, l / 2 + run, 0, d.raised, '+v', MARBLE, d.steps)
}

/** The marble base it stands on, level with the terrace, its faces moulded; and its floor. */
function platform(F: Frame, d: AraPacis, w: number, l: number) {
  const H = d.raised
  F.box(-w / 2 - 0.12, w / 2 + 0.12, -l / 2 - 0.12, l / 2 + 0.12, -F.deep, H - 0.18, MARBLE)
  F.box(-w / 2 - 0.26, w / 2 + 0.26, -l / 2 - 0.26, l / 2 + 0.26, -0.3, 0.3, MARBLE)
  const o = 0.24
  F.box(
    -w / 2 - o,
    w / 2 + o,
    -l / 2 - o,
    l / 2 + o,
    H - 0.18,
    H + 0.05,
    MARBLE,
    null,
    true,
  )
  F.paved(-w / 2 - o, w / 2 + o, -l / 2 - o, l / 2 + o, H + 0.051, MARBLE)
}

/** The rectangles of the screen's walls in plan: four sides, two of them broken by doors. */
function walls(d: AraPacis, w: number, l: number): [number, number, number, number][] {
  const [t, g] = [d.wall, d.door / 2]
  const [U, V] = [w / 2, l / 2]
  return [
    [g, U, V - t, V],
    [-U, -g, V - t, V],
    [g, U, -V, -V + t],
    [-U, -g, -V, -V + t],
    [U - t, U, -V + t, V - t],
    [-U, -U + t, -V + t, V - t],
  ]
}

/** Its walls to the beam, with their base, their pilasters and the pilasters' capitals. */
function screen(F: Frame, d: AraPacis, w: number, l: number) {
  const H = d.raised + 0.05
  for (const [a, b, c, e] of walls(d, w, l)) F.box(a, b, c, e, H, H + BAND.figures, MARBLE)
  for (const f of faces(F, w, l)) {
    const from = f.door ? d.door / 2 : -f.half
    const spans: Pt[] = f.door
      ? [
          [from, f.half + 0.1],
          [-f.half - 0.1, -from],
        ]
      : [[-f.half, f.half]]
    for (const [a, b] of spans) {
      f.F.box(a, b, 0, 0.14, H, H + BAND.base - 0.14, MARBLE)
      f.F.box(a, b, 0, 0.08, H + BAND.base - 0.14, H + BAND.base, MARBLE)
    }
    const at = [f.half - 0.32, -f.half + 0.32]
    if (f.door) at.push(d.door / 2 + 0.3, -d.door / 2 - 0.3)
    for (const u of at) {
      const top = H + BAND.figures
      f.F.box(u - 0.3, u + 0.3, 0, 0.1, H + BAND.base, top - 0.55, MARBLE)
      // Scrolls up the pilaster, and its capital of leaves.
      for (let k = 0; k < 6; k++)
        spiral(f.F, u, H + BAND.base + 0.35 + k * 0.52, 0.2, k % 2 ? 1 : -1, 0.1, 9)
      f.F.box(u - 0.24, u + 0.24, 0, 0.13, top - 0.55, top - 0.1, SHADE)
      f.F.box(u - 0.38, u + 0.38, 0, 0.2, top - 0.1, top, MARBLE, MARBLE, true)
      for (const e of [-1, 0, 1]) leaf(f.F, u + e * 0.2, top - 0.52, 0.14, 0.4, 0.14)
    }
  }
}

/** The beam over its walls and doors, and the cornice. */
function crown(F: Frame, d: AraPacis, w: number, l: number) {
  const z = d.raised + 0.05
  const [U, V, t] = [w / 2, l / 2, d.wall]
  const ring = (out: number, z0: number, z1: number, under = false) => {
    const [a, b] = [U + out, V + out]
    const [p, q] = [U - t - out * 0.4, V - t - out * 0.4]
    F.box(-a, a, q, b, z0, z1, MARBLE, MARBLE, under)
    F.box(-a, a, -b, -q, z0, z1, MARBLE, MARBLE, under)
    F.box(p, a, -q, q, z0, z1, MARBLE, MARBLE, under)
    F.box(-a, -p, -q, q, z0, z1, MARBLE, MARBLE, under)
  }
  const { figures, beam } = BAND
  ring(0.06, z + figures, z + figures + 0.26, true)
  ring(0.1, z + figures + 0.26, z + figures + 0.54)
  ring(0.15, z + figures + 0.54, z + beam)
  ring(0.24, z + beam, z + beam + 0.2, true)
  ring(0.46, z + beam + 0.2, z + beam + 0.42, true)
  ring(0.3, z + beam + 0.42, z + d.h - 0.05)
}

// --- its carving ---------------------------------------------------------------------------

/** A leaf standing out of a wall at (u, z), `w` wide and `h` high. */
function leaf(F: Frame, u: number, z: number, w: number, h: number, out: number) {
  F.tri([u - w / 2, 0.02, z], [u, out + 0.06, z + h * 0.45], [u, out, z + h], RELIEF)
  F.tri([u + w / 2, 0.02, z], [u, out, z + h], [u, out + 0.06, z + h * 0.45], RELIEF)
}

/** A stem that curls in on itself round (u, z), `way` round it, with a flower at its heart. */
function spiral(
  F: Frame,
  u: number,
  z: number,
  r: number,
  way: 1 | -1,
  on = 0,
  n = 18,
  start = -Math.PI / 2,
) {
  const p = (k: number, e: number, out: number) => {
    const t = k / n
    const a = start + way * t * Math.PI * 3
    const q = r * (1 - t * 0.68) + e * r * 0.1
    return [u + Math.cos(a) * q, on + out, z + Math.sin(a) * q]
  }
  for (let k = 0; k < n; k++) {
    F.quad(p(k, -1, 0.01), p(k + 1, -1, 0.01), p(k + 1, 0, 0.07), p(k, 0, 0.07), RELIEF)
    F.quad(p(k, 0, 0.07), p(k + 1, 0, 0.07), p(k + 1, 1, 0.01), p(k, 1, 0.01), RELIEF)
  }
  for (let k = 0; k < 6; k++) {
    const [a, b] = [k, k + 1].map((e) => (e / 6) * Math.PI * 2)
    const q = r * 0.2
    F.tri(
      [u, on + 0.1, z],
      [u + Math.cos(a) * q, on + 0.02, z + Math.sin(a) * q],
      [u + Math.cos(b) * q, on + 0.02, z + Math.sin(b) * q],
      RELIEF,
    )
  }
}

/** Two rows of scrolls branching from an acanthus in the middle of a panel. */
function scrolls(F: Frame, u0: number, u1: number, z0: number, z1: number) {
  const mid = (u0 + u1) / 2
  const H = z1 - z0
  const r = H * 0.23
  const n = Math.max(1, Math.floor(((u1 - u0) / 2 - 0.25) / (r * 2.25)))
  const step = ((u1 - u0) / 2 - 0.2) / n
  for (const k of [-2, -1, 0, 1, 2]) leaf(F, mid + k * 0.17, z0 + 0.03, 0.26, H * 0.42 - Math.abs(k) * 0.09, 0.1) // prettier-ignore
  F.box(mid - 0.035, mid + 0.035, 0, 0.07, z0 + H * 0.3, z1 - 0.1, RELIEF)
  leaf(F, mid, z1 - 0.36, 0.22, 0.3, 0.08)
  for (const e of [-1, 1] as const)
    for (let k = 0; k < n; k++) {
      const u = mid + e * (step * (k + 0.5) + 0.1)
      spiral(F, u, z0 + H * 0.27, r, k % 2 ? e : (-e as 1 | -1))
      spiral(F, u, z0 + H * 0.75, r * 0.92, k % 2 ? (-e as 1 | -1) : e, 0, 18, Math.PI / 2)
      leaf(F, u + step / 2, z0 + H * 0.42, 0.18, 0.34, 0.07)
    }
}

/** A band of meander: a key turning one way and back, raised a finger's breadth. */
function meander(F: Frame, u0: number, u1: number, z0: number, z1: number) {
  const n = Math.max(1, Math.round((u1 - u0) / 0.46))
  const s = (u1 - u0) / n
  const h = z1 - z0
  const bar = (a: number, c: number, p: number, q: number) =>
    F.quad([a, 0.03, p], [c, 0.03, p], [c, 0.03, q], [a, 0.03, q], SHADE)
  const t = h * 0.13
  bar(u0, u1, z0, z0 + t * 0.7)
  bar(u0, u1, z1 - t * 0.7, z1)
  for (let k = 0; k < n; k++) {
    const u = u0 + k * s
    const [p, q] = [z0 + h * 0.22, z1 - h * 0.22]
    bar(u + s * 0.08, u + s * 0.08 + t, p, q)
    bar(u + s * 0.08, u + s * 0.7, q - t, q)
    bar(u + s * 0.7 - t, u + s * 0.7, p + h * 0.18, q)
    bar(u + s * 0.34, u + s * 0.7, p + h * 0.18, p + h * 0.18 + t)
    bar(u + s * 0.7, u + s * 1.08, p, p + t)
  }
}

/** A draped figure in relief against a wall, `h` high, turned a little `way`; `low` for one behind. */
function figure(
  F: Frame,
  u: number,
  z: number,
  h: number,
  seed: number,
  way: number,
  low = 0,
) {
  const deep = low ? 0.6 : 1
  const f = 0.94 + lag(seed) * 0.12
  const sway = (lag(seed + 5) - 0.5) * 0.05 * h
  const rows: [number, number, number][] = low
    ? [
        [0.66, 0.115, 0.05],
        [0.8, 0.11, 0.055],
        [0.845, 0.04, 0.03],
      ]
    : [
        [0, 0.135, 0.06],
        [0.3, 0.125, 0.075],
        [0.55, 0.13, 0.085],
        [0.74, 0.13, 0.08],
        [0.815, 0.09, 0.06],
        [0.85, 0.035, 0.04],
      ]
  const n = 5
  const p = (j: number, k: number) => {
    const [q, half, out] = rows[j]
    const a = Math.PI * (k / n)
    const fold = !low && j < 4 ? (k % 2 ? 1.12 : 0.86) : 1
    return [
      u + sway * (1 - q) - Math.cos(a) * half * h * f,
      Math.sin(a) * out * h * fold * deep,
      z + q * h * f,
    ]
  }
  for (let j = 0; j + 1 < rows.length; j++)
    for (let k = 0; k < n; k++)
      F.quad(p(j, k), p(j, k + 1), p(j + 1, k + 1), p(j + 1, k), RELIEF)
  // The head, looking along the wall.
  const [hz, r] = [z + 0.915 * h * f, 0.062 * h]
  const c = (a: number, b: number) => [
    u + way * r * 0.25 + Math.cos(b) * Math.cos(a) * r * 0.95,
    (0.045 * h + Math.cos(b) * Math.sin(a) * r) * deep,
    hz + Math.sin(b) * r * 1.2,
  ]
  for (let k = 0; k < 4; k++)
    for (let j = -2; j < 2; j++) {
      const [a0, a1] = [k, k + 1].map((e) => (e / 4) * Math.PI)
      const [b0, b1] = [j, j + 1].map((e) => (e / 2) * (Math.PI / 2))
      F.quad(c(a0, b0), c(a1, b0), c(a1, b1), c(a0, b1), RELIEF)
    }
  // An arm across, or a fold of the toga over it.
  if (low) return
  const e = lag(seed + 9) < 0.5 ? 1 : -1
  const [q0, q1] = [z + 0.7 * h * f, z + (0.5 + lag(seed + 3) * 0.12) * h * f]
  F.quad(
    [u + e * 0.12 * h, 0.05 * h, q0],
    [u + e * 0.08 * h, 0.09 * h, q0 + 0.03 * h],
    [u - e * 0.05 * h, 0.11 * h, q1 + 0.05 * h],
    [u - e * 0.03 * h, 0.1 * h, q1],
    RELIEF,
  )
}

/** The outside of a face carved: its scrolls, its meander and its figures. */
function carved(f: Face, d: AraPacis, k: number, share = 1) {
  const z = d.raised + 0.05
  const { base, scrolls: s1, meander: m1, figures: f1 } = BAND
  const panels: Pt[] = f.door
    ? [
        [d.door / 2 + 0.62, f.half - 0.64],
        [-f.half + 0.64, -d.door / 2 - 0.62],
      ]
    : [[-f.half + 0.64, f.half - 0.64]]
  for (const [i, [a, b]] of panels.entries()) {
    scrolls(f.F, a, b, z + base + 0.06, z + s1 - 0.04)
    meander(f.F, a, b, z + s1, z + m1)
    if (share < 1) continue
    const h = f1 - m1 - 0.16
    const foot = z + m1 + 0.05
    if (f.door) scene(f.F, a, b, foot, h, k * 2 + i)
    else {
      // The procession, moving towards the west door.
      const way = k === 1 ? 1 : -1
      const n = 25
      for (let j = 0; j < n; j++) {
        const u = a + ((b - a) * (j + 0.5 + (lag(j + k * 50) - 0.5) * 0.3)) / n
        // A child here and there, among the family at the back.
        const child = way * (j - n / 2) < 0 && lag(j * 3 + k) < 0.2
        figure(f.F, u, foot, h * (child ? 0.58 : 0.96), j + k * 100, way)
        if (j % 2 === 0 || child) figure(f.F, u + 0.2, foot + h * 0.03, h * 0.97, j + 500 + k * 100, way, 1) // prettier-ignore
      }
    }
  }
}

/** One of the four scenes beside the doors: a figure seated or bending, one or two standing, a tree. */
function scene(F: Frame, a: number, b: number, z: number, h: number, seed: number) {
  const m = (a + b) / 2
  const w = b - a
  // The rock or seat, and who is on it.
  F.box(m - w * 0.16, m + w * 0.16, 0, 0.12, z, z + h * 0.3, RELIEF)
  figure(F, m, z + h * 0.12, h * 0.84, seed * 7 + 1, seed % 2 ? 1 : -1)
  for (const e of [-1, 1]) figure(F, m + e * w * 0.32, z, h * 0.82, seed * 7 + 2 + e, -e)
  const t = m + (seed % 2 ? 1 : -1) * w * 0.17
  F.box(t - 0.03, t + 0.03, 0, 0.05, z + h * 0.3, z + h * 0.78, RELIEF)
  for (let k = 0; k < 5; k++)
    leaf(
      F,
      t + (k - 2) * 0.09,
      z + h * (0.74 - Math.abs(k - 2) * 0.03),
      0.14,
      h * 0.2,
      0.05,
    )
}

/** The inside of a face: its panels like boards, the band over them, and garlands on ox-skulls. */
function lined(f: Face, d: AraPacis) {
  const z = d.raised + 0.05
  const G = f.F.sub(0, -d.wall, Math.PI)
  const half = f.half - (f.door ? d.wall : d.wall) - 0.02
  const { scrolls: s1, meander: m1, figures: f1 } = BAND
  const spans: Pt[] = f.door
    ? [
        [d.door / 2 + 0.1, half],
        [-half, -d.door / 2 - 0.1],
      ]
    : [[-half, half]]
  for (const [a, b] of spans) {
    const n = Math.round((b - a) / 0.2)
    for (let k = 0; k < n; k += 2) {
      const [p, q] = [a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n]
      G.box(p, q, 0, 0.05, z + 0.2, z + s1 - 0.1, SHADE)
    }
    G.box(a, b, 0, 0.07, z + s1 - 0.02, z + s1 + 0.1, MARBLE)
    G.box(a, b, 0, 0.07, z + m1 - 0.1, z + m1, MARBLE)
    const bays = Math.max(1, Math.round((b - a) / 1.75))
    const s = (b - a) / bays
    for (let k = 0; k <= bays; k++) skull(G, a + k * s, z + f1 - 0.42)
    for (let k = 0; k < bays; k++) garland(G, a + k * s, a + (k + 1) * s, z + f1 - 0.4)
  }
}

/** An ox-skull, its brow at z. */
function skull(F: Frame, u: number, z: number) {
  const [w, h] = [0.13, 0.4]
  F.tri([u - w, 0.03, z], [u + w, 0.03, z], [u, 0.13, z - h * 0.4], RELIEF)
  F.quad(
    [u - w, 0.03, z],
    [u, 0.13, z - h * 0.4],
    [u, 0.08, z - h],
    [u - w * 0.45, 0.03, z - h],
    RELIEF,
  )
  F.quad(
    [u + w, 0.03, z],
    [u + w * 0.45, 0.03, z - h],
    [u, 0.08, z - h],
    [u, 0.13, z - h * 0.4],
    RELIEF,
  )
  for (const e of [-1, 1])
    F.tri([u + e * w * 0.8, 0.04, z], [u + e * w * 2, 0.05, z + 0.17], [u + e * w * 0.5, 0.06, z + 0.05], RELIEF) // prettier-ignore
}

/** A garland hung from one skull to the next, and the dish over it. */
function garland(F: Frame, a: number, b: number, z: number) {
  const n = 9
  const p = (k: number, e: number) => {
    const t = k / n
    const thick = 0.05 + 0.11 * Math.sin(Math.PI * t)
    const sag = 4 * t * (1 - t) * 0.72
    return [a + (b - a) * t, e ? 0.015 : 0.03 + thick, z - sag + e * thick]
  }
  for (let k = 0; k < n; k++)
    for (const [e, g] of [
      [-1, 0],
      [0, 1],
    ])
      F.quad(p(k, e), p(k + 1, e), p(k + 1, g), p(k, g), RELIEF)
  const [u, r] = [(a + b) / 2, 0.15]
  for (let k = 0; k < 8; k++) {
    const [s, t] = [k, k + 1].map((e) => (e / 8) * Math.PI * 2)
    F.tri(
      [u, 0.07, z - 0.12],
      [u + Math.cos(s) * r, 0.03, z - 0.12 + Math.sin(s) * r],
      [u + Math.cos(t) * r, 0.03, z - 0.12 + Math.sin(t) * r],
      RELIEF,
    )
  }
}

// --- the altar -----------------------------------------------------------------------------

/** A slab standing along v, from u0 to u1: a profile of (v, z) points. */
function slab(F: Frame, profile: Pt[], u0: number, u1: number, col: THREE.Color) {
  const pts = profile.map(([x, y]) => new THREE.Vector2(x, y))
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(pts, []))
    for (const u of [u0, u1])
      F.tri([u, ...profile[i]], [u, ...profile[j]], [u, ...profile[k]], col)
  profile.forEach((p, i) => {
    const q = profile[(i + 1) % profile.length]
    F.quad([u0, ...p], [u1, ...p], [u1, ...q], [u0, ...q], col)
  })
}

/** The altar: four steps all round, four more up its front, the table and its two side walls. */
function altar(F: Frame, d: AraPacis, upto: 1 | 2 = 2) {
  const z = d.raised + 0.05
  const rise = 0.21
  const [U, B, A] = [3.55, -3.3, 3.5]
  for (let k = 0; k < 4; k++) {
    const o = k * 0.29
    F.box(-U + o, U - o, B + o, A - o, z + k * rise, z + (k + 1) * rise, MARBLE)
  }
  const p = z + 4 * rise
  const [u, b, a] = [U - 1.15, B + 1.15, A - 1.1]
  const back = b + 1.55
  // The base, cut away before the table for the steps up to it.
  F.box(-u, u, b, back + 0.55, p, p + 4 * rise, MARBLE)
  F.steps(-u + 0.5, u - 0.5, back + 0.5, a, p, p + 4 * rise, '+v', MARBLE, 4)
  for (const e of [-1, 1]) {
    const s = [e * u, e * (u - 0.5)].sort((x, y) => x - y)
    F.box(s[0], s[1], back + 0.5, a, p, p + 4 * rise, MARBLE)
  }
  if (upto === 1) return
  const t = p + 4 * rise
  F.box(-u - 0.08, u + 0.08, b - 0.08, a - 0.4, t, t + 0.12, MARBLE)
  F.box(-u + 0.45, u - 0.45, b + 0.1, back - 0.1, t + 0.12, t + 1, MARBLE)
  F.box(-u + 0.45, u - 0.45, b, back, t + 1, t + 1.16, MARBLE, MARBLE, true)
  // The side walls, with a small procession on them, rolled over at each end.
  for (const e of [-1, 1]) {
    const [o, i] = [e * (u + 0.04), e * (u - 0.46)]
    const [v0, v1] = [b, a - 0.75]
    const top = t + 1.42
    F.box(Math.min(o, i), Math.max(o, i), v0, v1, t + 0.12, top, MARBLE)
    const roll = (v: number, w: number): Pt[] =>
      Array.from({ length: 11 }, (_, k) => {
        const q = (k / 10) * Math.PI * 1.5
        return [
          v + w * Math.cos(q) * 0.3,
          top + 0.3 + Math.sin(q - Math.PI / 2 + 0.6) * 0.3,
        ]
      })
    slab(F, roll(v1 - 0.28, 1), o, i, MARBLE)
    slab(F, roll(v0 + 0.28, -1), o, i, MARBLE)
    slab(F, [[v0 + 0.2, top], [v1 - 0.2, top], [v1 - 0.9, top + 0.14], [v0 + 0.9, top + 0.14]], o, i, MARBLE) // prettier-ignore
    const S = F.sub(o, (v0 + v1) / 2, (e * Math.PI) / 2)
    const half = (v1 - v0) / 2 - 0.15
    for (let k = 0; k < 13; k++)
      figure(S, -half + (2 * half * (k + 0.5)) / 13, top - 0.5, 0.42, k + e * 40, 1)
    lion(F.sub((o + i) / 2, v1), t + 0.12)
  }
}

/** A winged lion's forepart under the scroll at a side wall's end. */
function lion(F: Frame, z: number) {
  slab(F, [[0, z], [0.3, z], [0.24, z + 0.5], [0.36, z + 0.72], [0.3, z + 1], [0.08, z + 1.08], [0, z + 0.9]], -0.13, 0.13, RELIEF) // prettier-ignore
  for (const e of [-1, 1]) {
    const u = e * 0.2
    F.tri([u, 0.02, z + 0.4], [u, 0.2, z + 0.62], [u, 0.02, z + 1.2], RELIEF)
  }
}

// --- its works -----------------------------------------------------------------------------

export function araPacisWorks(F: Frame, d: AraPacis, w: number, l: number) {
  yearly(F, YEARS, (S, i) => {
    const z = d.raised + 0.05
    trodden(
      S,
      [-w / 2 - 20, w / 2 + 20, l / 2 - 0.4, l / 2 + 28],
      2.5,
      (u, v) => Math.hypot(u / 1.25, v - l / 2) - 13,
    )
    terrace(S, d, w, l, i ? 1 : 0.45, i < 3 ? 1 : 0.6)
    if (i === 0) founding(S, d, w, l)
    else {
      platform(S, d, w, l)
      flight(S, d, l)
      if (i === 1) {
        for (const [k, r] of walls(d, w, l).entries())
          rising(S, r, z, 2.4, 7, 0.62, MARBLE, k * 13)
        altar(S, d, 1)
      } else {
        screen(S, d, w, l)
        altar(S, d)
        if (i === 2) {
          // The beam's blocks, set along the back and one side so far.
          const [U, V] = [w / 2, l / 2]
          const t = d.wall
          ashlar(S, [-U, U, -V, -V + t], z + BAND.figures, z + BAND.beam, 0.8, MARBLE)
          ashlar(S, [-U, -U + t, -V, V * 0.4], z + BAND.figures, z + BAND.beam, 0.8, MARBLE)
        } else {
          crown(S, d, w, l)
          way(S, d, l)
          // Carved in place: the panels below first, the figures done on two sides.
          for (const [k, f] of faces(S, w, l).entries()) {
            carved(f, d, k, k < 2 ? 0.5 : 1)
            lined(f, d)
          }
        }
        const on: [boolean, boolean, boolean, boolean] =
          i === 2 ? [true, true, true, true] : [false, false, true, false]
        scaffold(
          S,
          ringFaces([-w / 2, w / 2, -l / 2, l / 2], 1.3, on),
          d.raised,
          d.raised + 7,
        )
      }
      if (i < 3)
        hoist(
          S,
          {
            foot: [w / 2 + 5.5, -1.5],
            spread: [0, 1],
            head: [w / 2 - 0.4, -1, d.raised + 10.5],
          },
          MARBLE,
          d.raised,
        )
    }
    clutter(S, () => yard(S, w, l, i))
  })
}

/** Its first year: footings of travertine laid in the terrace as it is filled. */
function founding(S: Site, d: AraPacis, w: number, l: number) {
  const z = d.raised * 0.45
  for (const [k, [a, b, c, e]] of walls({ ...d, wall: 1.3, door: 0.02 }, w, l).entries())
    rising(S, [a, b, c, e], z - 0.6, 2.2, 4, 0.5, TRAVERTINE, k * 7, -1)
  rising(S, [-3, 3, -2.6, 2.6], z - 0.6, 2, 3, 0.5, TRAVERTINE, 91, -1)
  for (const [u, v, r] of [
    [-13, -4, 3.4],
    [-15, -12, 4],
    [2, -17, 4.2],
    [13, -14, 3.6],
  ])
    heap(S.sub(u, v), r, r * 0.5, COL.earth, u + v, z)
  hoist(
    S,
    { foot: [w / 2 + 5, 0], spread: [0, 1], head: [w / 2 - 1, 0, z + 8.5] },
    TRAVERTINE,
    z,
  )
}

/** The masons' yard on the plain before it: marble, lime, and the carvers' chips. */
function yard(S: Site, w: number, l: number, i: number) {
  const v = l / 2 + 7
  const stone = i ? MARBLE : TRAVERTINE
  if (i < 3) {
    stack(S.sub(-w / 2 - 3, v, 0.06), stone, 3, 2, 3 + i)
    stack(S.sub(-w / 2 - 3.5, v + 3.4, -0.05), stone, 3, i === 2 ? 1 : 2, 9 + i)
  }
  // Slabs for the screen, on edge and being worked.
  if (i > 0)
    for (let k = 0; k < 4; k++) {
      const T = S.sub(w / 2 + 1 + k * 2.6, v + (k % 2) * 2.2, (lag(k + i) - 0.5) * 0.6)
      heap(T, 1.3, 0.09, COL.chips, k + i)
      block(T, MARBLE, -0.95, 0.95, -0.3, 0.3, 0.12, k % 2 ? 0.5 : 0.75)
      T.box(-0.7, -0.5, -0.35, 0.35, 0, 0.12, PART.timber)
      T.box(0.5, 0.7, -0.35, 0.35, 0, 0.12, PART.timber)
    }
  pit(S.sub(w / 2 + 6, v + 7))
  shed(S.sub(-w / 2 - 6, v + 8))
  if (i < 3) heap(S.sub(-w / 2 + 2, v + 6.5), 1.8, 1, COL.pozzolana, 4)
  if (i === 0) timbers(S.sub(w / 2 + 3, v + 2, 0.4), 6, 5)
  cart(S.sub(0.5 + i, v + 8, 1.4 + i), i < 2, 7 + i)
}
