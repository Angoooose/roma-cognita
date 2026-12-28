/**
 * One side of a portico going up from one of its ends, for those whose works are drawn year
 * by year (saepta.ts): its back wall racked back course by course, its columns set one after
 * another, the beam laid over them, the rafters of its lean-to and the tiles after them. All
 * of it lies on the lines of the finished portico (architecture.ts `quadriporticus`).
 */
import type * as THREE from 'three/webgpu'
import { Frame, type Order, porticoEaves, porticoWall } from './architecture.ts'
import { C, type Pt, SKIN } from './builder.ts'
import { beam, lag, SITE_COLOURS as SITE } from './works.ts'
import { rising, type Site } from './worksite.ts'

/** Courses in the height of its back wall. */
export const WALL_COURSES = 18

export interface Notch {
  from: number
  to: number
  deep: number
}

/** A stretch along the back wall in the pieces a notch leaves of it, `past` its sides. */
export const besideNotch = ([a, b]: Pt, notch?: Notch, past = 0): Pt[] =>
  (notch
    ? ([
        [a, Math.min(b, notch.from - past)],
        [Math.max(a, notch.to + past), b],
      ] as Pt[])
    : [[a, b] as Pt]
  ).filter(([x, y]) => y > x + 0.1)

export interface Walk {
  /** How long it is, and which end the work starts from: 1 its last (+u), -1 its first. */
  len: number
  from: 1 | -1
  /** Whether it meets another portico at its first end, and at its last. */
  inA: boolean
  inB: boolean
  depth: number
  h: number
  order: Order
  /** A second row of columns down its middle. */
  double: boolean
  /** How wide a gateway opens through its middle, metres. */
  gate?: number
  face: THREE.Color
  /**
   * Where its back wall steps in round the corner of a building behind it: from and to along
   * it, and how far in. The roof and the floor stop at the wall there.
   */
  notch?: Notch
  /** The stone of its back wall; and whether it is plastered over, once it is whole. */
  stone: THREE.Color
  plaster?: boolean
  /** The stone of its floor, where that is not its columns'. */
  floor?: THREE.Color
  /** How far along each part has got, by share of its length; the wall's courses there. */
  wall: number
  courses: number
  columns: number
  beams: number
  roof: number
  /** A stretch still open between its rafters, from and to along it. */
  open?: Pt
  seed: number
}

/** Where its front row of columns stands: along it, how far out, and how thick they are. */
export function colonnade(
  g: Pick<Walk, 'len' | 'inA' | 'inB' | 'depth' | 'h' | 'order' | 'gate'>,
) {
  const D = Frame.diameter(g.h, g.order)
  const ua = -g.len / 2 + (g.inA ? g.depth - D : D)
  const ub = g.len / 2 - (g.inB ? g.depth - D : D)
  let n = Math.max(2, Math.round((ub - ua - 2 * D) / Math.max(3, D * 4.5)))
  if (g.gate && n % 2 === 0) n++
  const us = Array.from({ length: n + 1 }, (_, k) => ua + ((ub - ua) * k) / n)
  return { us, v: g.depth - D, D }
}

/** `S` faces the court, the back wall at v = 0. */
export function raiseWalk(S: Site, g: Walk) {
  const { len, from, inA, inB, depth, h, face } = g
  const [a, b] = [-len / 2, len / 2]
  const [w0, w1] = [a - (inA ? 0.9 : 0), b + (inB ? 0.9 : 0)]
  const at = (s: number) => from * (len / 2 - s * len)
  /** The stretch from the end it starts at to share `s`, run on to the corners it reaches. */
  const span = (s: number): Pt => {
    const [p, q] = [at(0), at(s)]
    const [x, y] = [Math.min(p, q), Math.max(p, q)]
    return [x <= a + 0.01 ? w0 : x, y >= b - 0.01 ? w1 : y]
  }
  const top = porticoWall(h, depth)
  const c = (top - 0.14) / WALL_COURSES
  if (g.wall > 0) {
    const [p, q] = span(g.wall)
    const half = (g.gate ?? 0) / 2
    const runs: Pt[] = half
      ? [
          [p, Math.min(q, -half)],
          [Math.max(p, half), q],
        ]
      : besideNotch([p, q], g.notch)
    for (const [k, [u0, u1]] of runs.entries())
      if (u1 <= u0 + 0.1) continue
      else if (g.plaster && g.courses >= WALL_COURSES)
        S.box(u0, u1, -0.9, 0, -S.deep, top - 0.14, g.stone)
      else
        rising(
          S,
          [u0, u1, -0.9, 0],
          0,
          g.courses,
          WALL_COURSES,
          c,
          g.stone,
          g.seed + k * 40,
          -S.deep,
        )
    if (g.notch && q > g.notch.to && p < g.notch.from) {
      // Round the corner: in at either side of it and along between them, under the roof's slope.
      const { from: n0, to: n1, deep } = g.notch
      const high = (v: number) => Math.min(g.courses * c, top - 0.14 - 0.18 * (v + 0.9))
      S.box(n0 - 0.9, n0, 0, deep + 0.9, -S.deep, high(deep + 0.9), g.stone)
      S.box(n1, n1 + 0.9, 0, deep + 0.9, -S.deep, high(deep + 0.9), g.stone)
      S.box(n0, n1, deep, deep + 0.9, -S.deep, high(deep + 0.9), g.stone)
    }
    if (half && g.courses >= WALL_COURSES && p < -half && q > half)
      S.box(-half, half, -0.9, 0, h * 0.92, top - 0.14, g.stone, g.stone, true)
  }
  if (g.columns <= 0) return
  const [fa, fb] = span(Math.min(1, g.columns + 0.05))
  const floor: Pt = [Math.max(a, fa), Math.min(b, fb)]
  for (const [x, y] of besideNotch(floor, g.notch))
    S.box(x, y, 0, depth, -0.2, 0.4, g.floor ?? face)
  if (g.notch) {
    const [x, y] = [Math.max(floor[0], g.notch.from), Math.min(floor[1], g.notch.to)]
    if (y > x) S.box(x, y, g.notch.deep, depth, -0.2, 0.4, g.floor ?? face)
  }
  const { us, D } = colonnade(g)
  const [ua, ub] = [us[0], us[us.length - 1]]
  const along = (u: number) => Math.abs(u - at(0)) / len
  for (const [r, v] of (g.double ? [depth * 0.45, depth - D] : [depth - D]).entries())
    for (const [k, u] of us.entries()) {
      const t = along(u)
      if (t > g.columns + 0.01) continue
      // The last ones set are still going up, drum by drum.
      if (g.columns < 1 && t > g.beams + 0.03 && t > g.columns - 0.1) {
        const up = 0.4 + h * (0.25 + lag(g.seed + k + r * 5) * 0.5)
        S.drum(u, v, D / 2, D * 0.46, 0.4, up, 12, face, face, 0, Math.PI * 2, true)
      } else S.column(u, v, D, 0.4, h, g.order, face)
    }
  const E = porticoEaves(h)
  if (g.beams > 0) {
    const [p, q] = span(g.beams)
    const [x, y] = [Math.max(ua - D * 0.2, p), Math.min(ub + D * 0.2, q)]
    if (y > x) S.entablature(x, y, depth - D * 1.6, depth - D * 0.4, h + 0.4, E, face, 0.2)
  }
  // The lean-to, mitred where it meets the next.
  const [z0, z1] = [h + 0.4 + E, top + 0.1]
  const down = depth + 1.4
  const put = (u: number, v: number): number[] => {
    const t = (v + 1.1) / down
    const lo = a - (inA ? 1.1 - t * down : 0.2)
    const hi = b + (inB ? 1.1 - t * down : 0.2)
    return [Math.min(hi, Math.max(lo, u)), v, z1 + (z0 - z1) * t]
  }
  if (g.beams > 0) {
    const [p, q] = span(g.beams)
    for (let u = p + 0.5; u < q; u += 1.6) {
      const bare = g.open && u > g.open[0] && u < g.open[1]
      if ((g.roof >= 1 || along(u) < g.roof - 0.02) && !bare) continue
      if (u < a + (inA ? depth : 0) || u > b - (inB ? depth : 0)) continue
      const inNotch = g.notch && u > g.notch.from - 0.2 && u < g.notch.to + 0.2
      const v = inNotch ? g.notch!.deep + 0.3 : -0.6
      beam(S, [u, v, put(u, v)[2] - 0.16], [u, depth + 0.2, z0 - 0.02], 0.2, SITE.timber)
    }
    // The purlin half way down, on the middle row.
    const m = depth * 0.45
    beam(S, [p, m, put(p, m)[2] - 0.35], [q, m, put(q, m)[2] - 0.35], 0.24, SITE.timber)
  }
  if (g.roof <= 0) return
  const [p, q] = span(g.roof)
  const [r0, r1] = [p <= w0 + 0.01 ? p - 2 : p, q >= w1 - 0.01 ? q + 2 : q]
  const look = S.b.look
  S.b.look = SKIN.roof * 10 + 0.36
  const tiled: Pt[] = g.open
    ? [
        [r0, Math.min(r1, g.open[0])],
        [Math.max(r0, g.open[1]), r1],
      ]
    : besideNotch([r0, r1], g.notch, -0.2)
  const lay = ([x, y]: Pt, back: number) => {
    if (y <= x) return
    const skin = (u: number, v: number) => {
      const e = put(u, v)
      return [...e, e[0] - r0, v + 1.1, down]
    }
    S.skinQuad(
      skin(x, back),
      skin(y, back),
      skin(y, depth + 0.3),
      skin(x, depth + 0.3),
      C.roofTemple,
    )
  }
  for (const run of tiled) lay(run, -1.1)
  if (g.notch) {
    const [x, y] = [g.notch.from + 0.2, g.notch.to - 0.2]
    lay([Math.max(r0, x), Math.min(r1, y)], g.notch.deep - 0.2)
  }
  S.b.look = look
}
