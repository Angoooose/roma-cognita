/**
 * The temple of Portunus by the river going up on the platform of an older one, year by year
 * from 80 BCE.
 *
 * How it was built is read from the building, which still stands (J.-P. Adam, Le temple de
 * Portunus au Forum Boarium, 1994; E. Fiechter, Römische Mitteilungen 21, 1906):
 * - What showed of the old platform, of ten courses of Grotta Oscura tufa, was cut down to
 *   carry the new one, and the gaps filled with broken tufa rammed down (Adam, pp. 45, 102).
 * - On a course of Anio tufa and a levelling course of travertine stand the podium's
 *   travertine blocks, held to one another by clamps, with a wall of Anio tufa behind them
 *   and rammed earth within, then concrete about a metre thick under the cella's floor
 *   (pp. 45–49).
 * - Travertine was kept for what bears: the porch's columns, those at the corners, every base
 *   and capital, the entablature and the gables; the cella's walls and the half-columns bonded
 *   into them are of tufa (Fiechter, p. 245). Its shafts were left rough for their stucco
 *   (p. 236).
 * - White stucco covered all of it from the stylobate up (Adam, p. 6).
 *
 * Guessed: the years (it is dated only to within a few decades), so what stood in each; the
 * order its parts went up in, taken from what bears on what; its roof's timbers; and the
 * yard, its crane and scaffolds.
 */
import type * as THREE from 'three/webgpu'
import { Frame, type Order } from './architecture.ts'
import { C, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import {
  corners,
  HIGH,
  type Raised,
  raiseCella,
  raiseCrown,
  raisePorch,
} from './raising.ts'
import { drumDown } from './sosianus.ts'
import {
  hoist,
  lag,
  type Rect,
  ringFaces,
  scaffold,
  SITE_COLOURS as SITE,
} from './works.ts'
import {
  ashlar,
  block,
  clutter,
  COL,
  dirt,
  during,
  flat,
  heap,
  pit,
  shed,
  type Site,
  stack,
} from './worksite.ts'

export interface Portuni {
  podium: number
  column: number
  order: Order
  front: number
  margin: number
  porchGap: number
}

const YEARS = 5
const TRAVERTINE = C.travertine
/** The Anio tufa of the new walls, and the Grotta Oscura of the old platform. */
const ANIO = SITE.peperino
const OLD = SITE.tufa
/** The podium's courses: its foot, its upright slabs, its cornice and the stylobate, as shares. */
const COURSES = [0.14, 0.7, 0.86, 1]

export function portuni(
  F: Frame,
  d: Portuni,
  w: number,
  l: number,
  white: THREE.Color,
  finished: (S: Frame) => void,
) {
  const P = d.podium
  const H = d.column
  const D = Frame.diameter(H, d.order)
  const [half, back, front] = [w / 2, -l / 2, l / 2]
  const brow = front - Math.min(l * 0.3, Frame.flight(P))
  // The finished temple's own lines (architecture.ts `temple`): two columns down each side of
  // its porch and five half-columns along each side of the cella, all as far apart.
  const margin = d.margin
  const g = d.porchGap
  const iw = w - 2 * margin
  const s = iw / (d.front - 1)
  const U = Array.from({ length: d.front }, (_, i) => -iw / 2 + s * i)
  const v0 = brow - margin
  const door = v0 - g * 2
  const side = iw / 2
  const rear = back + margin
  const R: Raised = {
    P,
    H,
    D,
    order: d.order,
    U,
    rows: [v0, v0 - g],
    side,
    door,
    rear,
    thick: 1.1,
    doorW: 3.4,
    doorH: H * 0.7,
    flanks: Array.from({ length: 5 }, (_, j) => door - ((door - rear) * j) / 4),
    behind: true,
    antae: 0,
    wall: ANIO,
    column: TRAVERTINE,
    top: TRAVERTINE,
    eu: side + D * 0.65,
    eb: rear - D * 0.65,
    ef: v0 + D * 0.65,
    E: H * 0.24,
  }
  const L: Lines = { P, half, back, front, brow, door, white }
  for (let i = 0; i < YEARS; i++)
    during(F, YEARS, i, i, (S) => {
      if (i === 4) finished(S)
      else {
        base(S, L, i)
        if (i === 2) {
          raiseCella(S, { ...R, column: ANIO }, 6, 3)
          raisePorch(S, R, [3, 5])
        }
        if (i === 3) {
          raiseCella(S, { ...R, column: ANIO }, HIGH, 3)
          raisePorch(S, R, [HIGH, HIGH])
          raiseCrown(S, R, 'timbers')
        }
      }
      clutter(S, () => {
        men(S, L, R, i)
        yard(S, L, i)
      })
    })
}

interface Lines {
  P: number
  half: number
  back: number
  front: number
  /** The podium's front, at the head of its stairs. */
  brow: number
  door: number
  white: THREE.Color
}

/** The old platform cut down, and the podium of travertine set round it. */
function base(F: Site, L: Lines, i: number) {
  const { P, half, back, front, brow } = L
  const deep = -F.deep
  if (i === 0) {
    // Its blocks being lifted off, course by course from the front.
    const c = 0.5
    const [nu, nv] = [6, 9]
    for (let j = 0; j < nv; j++)
      for (let k = 0; k < nu; k++) {
        const t = (j + 0.5) / nv
        const h = Math.max(1, Math.round(4.4 - t * 4.4 + (lag(j * 5 + k) - 0.5) * 1.6))
        const at = (x: number, m: number, p: number, q: number) => p + ((q - p) * x) / m
        const r: Rect = [
          at(k, nu, -half + 0.3, half - 0.3),
          at(k + 1, nu, -half + 0.3, half - 0.3),
          at(j, nv, back + 0.3, brow),
          at(j + 1, nv, back + 0.3, brow),
        ]
        ashlar(F, r, deep, h * c, c, OLD)
        // Broken tufa rammed into the hollows.
        if (h === 1 && lag(j + k * 7) > 0.45)
          flat(F, corners(r), h * c + 0.03, RAW.concrete, COL.rubble)
      }
    return
  }
  const T = 0.7
  const whole = i > 1
  const z = COURSES.map((x) => x * P)
  // The course they all stand on.
  ashlar(F, [-half - 0.2, half + 0.2, back - 0.2, brow + 0.2], deep, 0.12, 0.6, TRAVERTINE)
  const inner = half - T
  if (whole) {
    ashlar(F, [-half, half, back, brow], 0.12, P, P, TRAVERTINE, false)
    F.box(-half - 0.16, half + 0.16, back - 0.16, brow + 0.1, 0.12, z[0], TRAVERTINE)
    F.box(
      -half - 0.18,
      half + 0.18,
      back - 0.18,
      brow + 0.1,
      z[1],
      z[2],
      TRAVERTINE,
      TRAVERTINE,
      true,
    )
    flat(
      F,
      corners([-half, half, back, brow]),
      P,
      i > 2 ? RAW.ashlar : RAW.concrete,
      i > 2 ? TRAVERTINE : COL.concrete,
    )
  } else {
    // Block by block: the upright slabs from the back round, some of the cornice on them.
    const run = (a: number, b: number, put: (p: number, q: number, k: number) => void) => {
      const n = Math.max(1, Math.round((b - a) / 1.7))
      for (let k = 0; k < n; k++)
        put(a + ((b - a) * k) / n + 0.01, a + ((b - a) * (k + 1)) / n - 0.01, k)
    }
    const high = (t: number, k: number) =>
      t < 0.45 ? z[2] : t < 0.78 ? z[1] : lag(k * 3) > 0.4 ? z[0] : 0
    const lay = (r: Rect, h: number) => {
      if (h <= 0) return
      const [u0, u1, v0, v1] = r
      block(F, TRAVERTINE, u0, u1, v0, v1, 0.12, z[0])
      if (h > z[0]) block(F, TRAVERTINE, u0, u1, v0, v1, z[0], z[1])
      if (h > z[1]) block(F, TRAVERTINE, u0, u1, v0, v1, z[1], z[2])
    }
    run(-half, half, (p, q, k) => lay([p, q, back, back + T], k < 5 ? z[2] : z[1]))
    for (const e of [-1, 1])
      run(back + T, brow, (p, q, k) => {
        const t = (p - back) / (brow - back) + (e > 0 ? 0.12 : 0)
        const [u0, u1] = e < 0 ? [-half, -inner] : [inner, half]
        lay([u0, u1, p, q], high(t, k + e))
      })
    // The tufa behind them, and the earth rammed inside it, higher towards the back.
    const [m, t] = [inner - 1.7, back + T + 1.7]
    ashlar(F, [-inner, inner, back + T, t], 0.12, z[1], 0.6, ANIO)
    ashlar(F, [-inner, -m, t, brow - 4], 0.12, z[1] - 0.6, 0.6, ANIO)
    ashlar(F, [m, inner, t, brow - 7], 0.12, z[1] - 0.6, 0.6, ANIO)
    const mid = (back + brow) / 2
    const [y0, y1] = [z[1] - 0.8, 0.3]
    const earth = (v: number) => y0 + ((y1 - y0) * (v - t)) / (brow - t)
    flat(F, corners([-m, m, t, mid]), (p) => earth(p[1]), RAW.earth, COL.earth)
    flat(F, corners([-m, m, mid, brow - 0.4]), (p) => earth(p[1]), RAW.earth, COL.earth)
  }
  // Its stair's footings, then the steps.
  if (i < 3) F.box(-half, half, brow + 0.2, front, deep, 0.3, ANIO)
  else {
    for (let k = 0; k < 3; k++)
      ashlar(
        F,
        [-half, half, brow, brow + ((front - brow) * (3 - k)) / 3 - 0.2],
        k ? (P * k) / 3 - 0.2 : deep,
        (P * (k + 1)) / 3 - 0.2,
        P / 3,
        ANIO,
      )
  }
}

/** Its scaffolds and its crane. */
function men(F: Site, L: Lines, R: Raised, i: number) {
  const { P, half, back, brow } = L
  const top = P + R.H + R.E
  const crane = (v: number, high: number, load: THREE.Color, turn = 1) =>
    hoist(
      F,
      {
        foot: [turn * (half + 5.4), v],
        spread: [0, 1],
        head: [turn * (half - 0.8), v, high],
      },
      load,
      0,
      3.4,
      0.22,
    )
  if (i === 0) return crane(2, 9, OLD)
  if (i === 1) return crane(3, 8, TRAVERTINE)
  if (i === 2) {
    scaffold(
      F,
      ringFaces([-half, half, back, L.door], 1.2, [false, true, false, true]),
      0,
      P + 3.6,
    )
    return crane(4.5, P + 8, TRAVERTINE)
  }
  if (i === 3) {
    scaffold(
      F,
      ringFaces([-half, half, back, brow], 1.2, [false, true, true, true]),
      0,
      top,
    )
    return crane(-2, top + 4, SITE.timber)
  }
  // The plasterers' poles, still along one side and across its front.
  scaffold(
    F,
    ringFaces([-half, half, back, brow], 1.2, [false, false, false, true]),
    0,
    top,
  )
}

/** Its yard, before its front and by its side. */
function yard(F: Site, L: Lines, i: number) {
  const { half, front } = L
  const at = (u: number, v: number, turn = 0) => F.sub(u, front + v, turn)
  if (i === 4) {
    pit(at(-half + 2, 3.4))
    heap(at(-half + 6, 2.6), 1.5, 0.9, COL.lime, 3)
    return
  }
  dirt(F, [-half - 1, half + 1, front - 1, front + 7.4], 8)
  if (i === 0) {
    // The old blocks set aside, and the rubble to be rammed into the gaps.
    for (let k = 0; k < 3; k++)
      stack(at(-4.4 + k * 4.6, 2 + (k % 2) * 2.4, lag(k) * 0.2), OLD, 2, 1 + (k % 2), k)
    heap(at(4.6, 5.2), 1.9, 1.1, COL.rubble, 6)
    cart(at(-3.6, 5.8, 0.4), true, 1)
    return
  }
  const stone = i === 1 ? TRAVERTINE : ANIO
  stack(at(-4.4, 1.8, 0.1), TRAVERTINE, 2, 2, i)
  stack(at(-0.2, 2, -0.08), stone, 2, i === 3 ? 1 : 2, i + 4)
  heap(at(4.4, 2.4), 1.7, 1, i === 1 ? COL.earth : COL.pozzolana, i)
  if (i === 1) heap(at(4.8, 5.6), 1.8, 1, COL.earth, 9)
  if (i > 1) {
    pit(at(4.2, 5.4))
    shed(at(-3, 5.6, Math.PI))
  }
  if (i === 2)
    for (let k = 0; k < 3; k++)
      drumDown(at(0.2 + k * 1.3, 4.6 + (k % 2) * 1.3), 0.5, 1, TRAVERTINE)
  if (i === 3) timbers(at(0.4, 4.4, Math.PI / 2), 6, 2)
}
