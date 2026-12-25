/**
 * A temple of squared stone going up on its podium, for those whose works are drawn year by
 * year (saturni.ts, divus.ts): the cella's walls racked back course by course, the columns
 * drum by drum, then what lies on them, on the very lines of the finished temple
 * (architecture.ts `temple`).
 */
import type * as THREE from 'three/webgpu'
import { Frame, type Order, PART } from './architecture.ts'
import { C, type Pt } from './builder.ts'
import { covering, shaft } from './sosianus.ts'
import { beam, lag, rafters, type Rect, SITE_COLOURS as SITE } from './works.ts'
import { ashlar, block, rising, type Site } from './worksite.ts'

/** Courses in the height of a column (sosianus.ts `shaft`). */
export const HIGH = 24
const PITCH = 2 / 9

export interface Raised {
  P: number
  H: number
  D: number
  order: Order
  /** The columns' lines across the front, and the porch's rows, the front one first. */
  U: number[]
  rows: number[]
  /** The cella: the outer faces of its sides, its door's wall and its back, how thick, its door. */
  side: number
  door: number
  rear: number
  thick: number
  doorW: number
  doorH: number
  /** Half-columns along its sides, at these v; and whether they stand along its back. */
  flanks: number[]
  behind: boolean
  /** How far its side walls run on past its door, as antae. */
  antae: number
  /** The walls' stone, the columns', and what lies on them. */
  wall: THREE.Color
  column: THREE.Color
  top: THREE.Color
  /** The entablature: its outer faces, and how high. */
  eu: number
  eb: number
  ef: number
  E: number
}

/** The cella's walls `n` courses high, with their half-columns. */
export function raiseCella(F: Site, R: Raised, n: number, seed = 0) {
  if (n <= 0) return
  const { P, H, D, side, door, rear, thick, doorH, antae, wall } = R
  const c = H / HIGH
  const g = R.doorW / 2
  const done = n >= HIGH
  const less = (x: number) => (done ? n : n - x)
  const walls: [Rect, number][] = [
    [[-side, side, rear, rear + thick], done ? n : n + 1],
    [[-side, -side + thick, rear + thick, door + antae], n],
    [[side - thick, side, rear + thick, door + antae], less(1.2)],
    [[-side + thick, -g, door - thick, door], less(1.6)],
    [[g, side - thick, door - thick, door], less(2)],
  ]
  for (const [k, [r, m]] of walls.entries()) rising(F, r, P, m, HIGH, c, wall, seed + k * 7)
  if (done) {
    ashlar(F, [-g, g, door - thick, door], P + doorH, P + H, c, wall)
    F.door(0, door, R.doorW, P, doorH, R.top)
  } else if (n * c > doorH * 0.5)
    // Props for the lintel to come.
    for (const e of [-1, 1])
      beam(
        F,
        [e * g, door - thick / 2, P],
        [e * g * 0.2, door - thick / 2, P + doorH + 0.6],
        0.2,
        SITE.timber,
      )
  const each = (S: Frame, u: number, v: number, whole: boolean, k: number) => {
    if (done) S.column(u, v, D, P, H, R.order, R.column, !whole)
    else
      shaft(
        S,
        u,
        v,
        P,
        H,
        Math.min(HIGH - 1, Math.max(1, Math.round(n - 1 + lag(k) * 1.6))),
        R.column,
        !whole,
        D,
      )
  }
  for (const e of [-1, 1]) {
    const S = F.sub(e * side, 0, (-e * Math.PI) / 2)
    for (const [j, v] of R.flanks.entries()) each(S, e * v, 0, false, j * 3 + e + 1)
  }
  if (R.behind)
    for (const [k, u] of R.U.slice(1, -1).entries()) each(F, u, rear, false, k * 5)
}

/** The porch's columns, each row its own number of courses, some ahead of others. */
export function raisePorch(F: Site, R: Raised, rows: number[]) {
  for (const [j, n] of rows.entries())
    for (const [k, u] of R.U.entries()) {
      if (j && k && k < R.U.length - 1) continue
      const v = R.rows[j]
      if (n >= HIGH) F.column(u, v, R.D, R.P, R.H, R.order, R.column)
      else {
        const m = n ? n + Math.round((lag(j * 7 + k) - 0.5) * 7) : 0
        shaft(F, u, v, R.P, R.H, Math.max(0, m), R.column, false, R.D)
      }
    }
}

/**
 * What lies on the columns: `beams`, the architrave set block by block from the back; `ring`,
 * the whole entablature and the gables begun; `timbers`, the gables and the rafters, boarded
 * from the back; `tiles`, tiled as far as v = `to`.
 */
export type Crown = 'beams' | 'ring' | 'timbers' | 'tiles'

export function raiseCrown(F: Site, R: Raised, stage: Crown, to = 0) {
  const { P, H, D, U, rows, side, door, eu, eb, ef, E, top: col } = R
  const z = P + H
  const wide = D * 1.1
  if (stage === 'beams') {
    const h = E * 0.4
    // Lengths along each side, the right one behind, and across the back.
    for (const e of [-1, 1]) {
      const from = e < 0 ? door - 2 : (rear(R) + door) / 2
      const n = Math.max(2, Math.round((from - eb) / 2.6))
      for (let k = 0; k < n; k++) {
        const [a, b] = [k, k + 1].map((x) => eb + ((from - eb) * x) / n)
        const [u0, u1] = e < 0 ? [-eu, -eu + wide] : [eu - wide, eu]
        block(F, col, u0, u1, a + 0.02, b - 0.02, z, z + h)
      }
    }
    for (let k = 0; k < 6; k++) {
      const [a, b] = [k, k + 1].map((x) => -eu + wide + ((2 * eu - 2 * wide) * x) / 6)
      block(F, col, a + 0.02, b - 0.02, eb, eb + wide, z, z + h)
    }
    return
  }
  const over = E * 0.35
  const T = wide
  const ring = (out: number, z0: number, z1: number, under: boolean) => {
    for (const [a, b, c, e] of [
      [-eu - out, eu + out, ef - T, ef + out],
      [-eu - out, eu + out, eb - out, eb + T],
      [-eu - out, -eu + T, eb + T, ef - T],
      [eu - T, eu + out, eb + T, ef - T],
    ])
      F.box(a, b, c, e, z0, z1, col, col, under)
  }
  if (stage === 'ring') {
    ring(0, z, z + E * 0.4, true)
    ring(0.08, z + E * 0.4 - 0.12, z + E * 0.4, true)
    ring(-0.04, z + E * 0.4, z + E * 0.73, false)
    ring(over * 0.4, z + E * 0.73, z + E * 0.82, true)
    ring(over, z + E * 0.82, z + E, true)
  } else
    F.entablature(-eu, eu, eb, ef, z, E, col, over, true, {
      order: R.order,
      u: [U[0], (U[U.length - 1] - U[0]) / (U.length - 1)],
      v: [rows[0], rows.length > 1 ? rows[0] - rows[1] : D * 3],
    })
  const top = z + E
  const run = eu + 0.45
  const rise = run * PITCH
  /** A gable's wall, in steps to its peak or as far as it has got. */
  const gable = (v: number, whole: boolean) => {
    const n = 5
    for (let k = 0; k < n; k++) {
      const [a, b] = [k / n, (k + 1) / n]
      const u = run * (1 - (whole ? a : b)) - 0.3
      const q = Math.max(0, run * (1 - b) - 0.3)
      if (whole)
        for (const e of [-0.4, 0.4])
          F.quad(
            [-u, v + e, top + rise * a],
            [u, v + e, top + rise * a],
            [q, v + e, top + rise * b],
            [-q, v + e, top + rise * b],
            col,
          )
      else if (k < 3)
        block(
          F,
          col,
          -u,
          k === 2 ? u * 0.2 : u,
          v - 0.4,
          v + 0.4,
          top + rise * a,
          top + rise * b,
        )
    }
  }
  gable(eb + 0.5, stage !== 'ring')
  gable(ef - 0.5, stage === 'tiles')
  if (stage === 'ring') return
  rafters(F, -run, run, eb - 0.3, ef + 0.3, top, top + rise)
  if (stage === 'timbers') {
    covering(F, run, eb - 0.4, (eb + door) / 2, top - 0.02, rise, null)
    return
  }
  covering(F, run, eb - 0.45, to, top + 0.02, rise, C.roofTemple)
  covering(F, run, to + 3, ef - 1.2, top - 0.02, rise, null)
  for (const e of [-1, 1])
    beam(
      F,
      [e * run, ef + 0.1, top + 0.1],
      [0, ef + 0.1, top + rise + 0.1],
      Math.min(0.55, side * 0.06),
      col,
    )
}

const rear = (R: Raised) => R.rear

/** The corners of a rectangle, in order. */
export const corners = ([u0, u1, v0, v1]: Rect): Pt[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
]

/** Ribs and boards for a vault along v over u0–u1, sprung at `foot`, `high` to its crown. */
export function ribs(F: Site, [u0, u1, v0, v1]: Rect, foot: number, high: number) {
  const [m, r] = [(u0 + u1) / 2, (u1 - u0) / 2]
  const K = 6
  const p = (k: number, v: number) => {
    const t = Math.PI * (1 - k / K)
    return [m + Math.cos(t) * r, v, foot + Math.sin(t) * high]
  }
  const n = Math.max(1, Math.round((v1 - v0) / 1.3))
  for (let j = 0; j <= n; j++) {
    const v = v0 + ((v1 - v0) * j) / n
    for (let k = 0; k < K; k++) beam(F, p(k, v), p(k + 1, v), 0.18, SITE.timber)
    beam(F, p(0, v), p(K, v), 0.16, SITE.timber)
  }
  // Boards over them, as far as they have been laid.
  const to = v0 + (v1 - v0) * 0.6
  for (let k = 0; k < K; k++)
    F.quad(p(k, v0), p(k + 1, v0), p(k + 1, to), p(k, to), k % 2 ? SITE.pole : SITE.timber)
}

/** The mouth of a vaulted room seen in a wall whose face is v: dark, `w` across and `h` high. */
export function mouth(F: Site, u: number, v: number, w: number, z: number, h: number) {
  const n = 8
  const r = w / 2
  const at = (k: number) => {
    const t = Math.PI * (1 - k / n)
    return [u + Math.cos(t) * r, v, z + h - r + Math.sin(t) * r]
  }
  for (let k = 0; k < n; k++) {
    const [a, b] = [at(k), at(k + 1)]
    F.quad([a[0], v, z], [b[0], v, z], b, a, PART.dark)
  }
}
