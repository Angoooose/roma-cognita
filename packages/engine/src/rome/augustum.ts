/**
 * The Forum of Augustus, and how it went up between his return from the East and 5 BCE. The
 * temple of Mars at its head is drawn apart (marmor.ts).
 *
 * Known: its plan, with a portico down each long side and two half-round halls behind each
 * (Ungaro 2025, fig. 1); the porticoes' order of yellow marble, 8.62 m high at 3.68 m from
 * column to column, the attic of caryatids and shields over it, and their gabled roof, whose
 * beams left their holes in the end wall (Dal Monte 2021, pp. 239-242, 265); the wall of
 * squared stone behind it all, standing to 33 m, with two string courses round its outside
 * (Platner & Ashby, p. 222; they show in photographs of it from the Via Tor de' Conti); the
 * travertine cornice and gutter along the top of the side walls, at 25.1 m (Dal Monte, p. 253).
 *
 * Worked out from what stands: the halls' second order, and their roofs, of one slope that
 * falls to the gutter over their fronts, from a wall raised round behind to 29.7 m (Dal Monte,
 * pp. 253-261, his first proposal, after Bauer). Ungaro's falls the other way.
 *
 * Guessed: whether the front pair of halls matched the pair that stands, the roof of the room
 * beside the temple, the height of the front wall, the doorways through it, the chariot's
 * place in the square, and how much stood in each year: the ground, the walls and the footings first, to
 * about 20 BCE, and the marble after (Dal Monte 2021, pp. 401-405).
 */
import type * as THREE from 'three/webgpu'
import { Frame, type Order, PART } from './architecture.ts'
import { C, type Pt, RAW, SKIN, STONE } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { covering, drumDown, shaft } from './sosianus.ts'
import { quadriga, togatus } from './statues.ts'
import { mouth } from './raising.ts'
import {
  arcFaces,
  beam,
  hoist,
  lag,
  rafters,
  scaffold,
  SITE_COLOURS as SITE,
} from './works.ts'
import {
  as,
  block,
  clutter,
  COL,
  coursed,
  cubes,
  during,
  flat,
  heap,
  pit,
  shed,
  Site,
  stack,
  trodden,
} from './worksite.ts'

export interface Augustum {
  /** The temple's front columns' line, from the middle of the site along its depth. */
  axis: number
  /** The porticoes' columns: how high, how thick, how far apart, and their order. */
  h: number
  diameter: number
  spacing: number
  order: Order
  /** Heights: of the wall behind the temple, the sides', the halves' round, and the front's. */
  walls: { back: number; side: number; round: number; front: number }
  /** The shafts' marble. */
  yellow: string
}

/** Half across the square to the columns' line, and to the wall behind them. */
const ROW = 27.35
const WALL = 42.2
const THICK = 1.6
/** The porticoes' ends, along from the temple's columns: at its side, and at Caesar's forum. */
const [BACK, FRONT] = [-29.5, 84]
/** The half-round halls: their middles along, and their radius inside. */
const HALLS: [v: number, r: number][] = [
  [0, 20.7],
  [62, 18.9],
]
const HALL_U = 40
/** The room at the head of the left-hand portico. */
const ROOM = { u: [27.5, 43.6], v: [-42.2, BACK], h: 17 }
const FLOOR = 0.45
const COURSE = 0.56
const GREY = C.peperino
const DIM = PART.dark

/** How far each part has got, by its share. */
interface Stage {
  /** The great walls, by share of their height; those of the pair of halls by the front. */
  wall: number
  late: number
  /** By share of the porticoes' length, from the temple's end: steps, columns, beams, attic, tiles. */
  steps: number
  columns: number
  beams: number
  attic: number
  roof: number
  /** The halls' roofs, each pair's; and the room's. */
  domes: number
  /** The square's paving, from the temple down, and the statues. */
  paved: number
  statues: number
  seed: number
}
const DONE: Stage = {
  wall: 1,
  late: 1,
  steps: 1,
  columns: 1,
  beams: 1,
  attic: 1,
  roof: 1,
  domes: 2,
  paved: 1,
  statues: 1,
  seed: 1,
}

/** A wall of squared stone between two lines of points, `z` high over each stretch. */
function between(
  S: Frame,
  inner: Pt[],
  outer: Pt[],
  z0: number,
  z: (k: number) => number,
  col: THREE.Color,
) {
  const n = inner.length - 1
  for (let k = 0; k < n; k++) {
    const top = z(k)
    if (top <= z0) continue
    coursed(S, [outer[k], outer[k + 1]], z0, top, COURSE, col)
    coursed(S, [inner[k], inner[k + 1]], Math.max(z0, -0.2), top, COURSE, col)
    flat(S, [inner[k], inner[k + 1], outer[k + 1], outer[k]], top, RAW.ashlar, col)
    // Its ends, where the next stretch is lower or there is none.
    for (const [j, m] of [
      [k, k - 1],
      [k + 1, k + 1],
    ]) {
      const next = m >= 0 && m < n ? z(m) : z0
      if (next < top - 0.01)
        coursed(S, [inner[j], outer[j]], Math.max(z0, next), top, COURSE, col)
    }
  }
}

const mix = (a: Pt, b: Pt, t: number): Pt => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
]
/** A straight line of `n` stretches. */
const line = (a: Pt, b: Pt, n: number): Pt[] =>
  Array.from({ length: n + 1 }, (_, k) => mix(a, b, k / n))

/** One of a half-round hall's arcs, from its back end to its front, on side `e`. */
const arc = (e: number, v: number, r: number, inside: number, n: number): Pt[] => {
  // Where the arc of the inner face meets the straight wall's own inner face.
  const a = Math.acos((WALL - HALL_U) / inside)
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = -a + (2 * a * k) / n
    return [e * (HALL_U + Math.cos(t) * r), v + Math.sin(t) * r]
  })
}

/** How high a stretch `k` of a wall has got: racked, each a little ahead of the next. */
const racked = (share: number, full: number, k: number, seed: number) => {
  if (share >= 1) return full
  if (share <= 0) return 0
  const c = Math.round((full * share + (lag(k * 3 + seed) - 0.5) * 3) / COURSE)
  return Math.min(full, Math.max(1, c) * COURSE)
}

/** The two string courses of travertine round the wall's outside, dividing it in three. */
const STRINGS = [FLOOR + 15.2, FLOOR + 24.45]

/** The walls of squared stone: behind the temple, down the sides, round the halls, along the front. */
function walls(S: Site, d: Augustum, g: Stage) {
  const H = d.walls
  const deep = -S.deep
  const back = (k: number) => racked(g.wall, H.back, k, g.seed)
  // Behind the temple, standing out round its apse; then in again to the right-hand portico.
  const out: Pt[] = [
    ...line([16, -45.6], [-4.8, -45.6], 4),
    ...line([-4.8, -45.6], [-22.2, -42.4], 3).slice(1),
    ...line([-22.2, -42.4], [-27, -31.1], 2).slice(1),
    ...line([-27, -31.1], [-WALL - THICK, -31.1], 3).slice(1),
  ]
  const inn: Pt[] = [
    ...line([16, -44], [-5.3, -44], 4),
    ...line([-5.3, -44], [-21.3, -41], 3).slice(1),
    ...line([-21.3, -41], [-26.6, BACK], 2).slice(1),
    ...line([-26.6, BACK], [-WALL, BACK], 3).slice(1),
  ]
  between(S, inn, out, deep, back, GREY)
  // From the wall behind it to the room beside the left-hand portico.
  const round: Pt[] = [
    ...line([16, -45.6], [17.6, -37.4], 1),
    ...line([17.6, -37.4], [27.5, -31.4], 3).slice(1),
  ]
  between(
    S,
    [...line([14.4, -44], [16, -36.6], 1), ...line([16, -36.6], [27.5, BACK], 3).slice(1)],
    round,
    deep,
    (k) => back(k + 20),
    GREY,
  )
  for (const e of [-1, 1]) {
    // The straight stretches of its sides.
    const at = (v: number, u: number): Pt => [e * u, v]
    const reach = (r: number) => Math.sqrt(r * r - (WALL - HALL_U) ** 2)
    const cuts = HALLS.flatMap(([v, r]) => [v - reach(r), v + reach(r)])
    const ends = [BACK, ...cuts, FRONT]
    for (let k = 0; k < ends.length; k += 2) {
      const [a, b] = [ends[k], ends[k + 1]]
      const n = Math.max(1, Math.round((b - a) / 5))
      const share = k > 2 ? g.late : k === 2 ? Math.min(g.wall, g.late + 0.25) : g.wall
      between(
        S,
        line(at(a, WALL), at(b, WALL), n),
        line(at(a, WALL + THICK), at(b, WALL + THICK), n),
        deep,
        (j) => racked(share, H.side, j + k * 5, g.seed + e),
        GREY,
      )
      rail(S, at(a, WALL + THICK), at(b, WALL + THICK), STRINGS[0], share)
      if (share >= 1) cornice(S, e, a, b, H.side)
    }
    for (const [i, [v, r]] of HALLS.entries()) {
      const n = 18
      const share = i ? g.late : g.wall
      const high = (k: number) =>
        racked(share, H.round, Math.floor(k / 2), g.seed + i * 9 + e)
      between(S, arc(e, v, r, r, n), arc(e, v, r + THICK, r, n), deep, high, GREY)
      strings(S, e, v, r + THICK, r, n, high)
    }
  }
  // Behind the temple, its string courses.
  for (const z of STRINGS)
    for (const [p, from] of [
      [out, 0],
      [round, 20],
    ] as [Pt[], number][])
      for (let k = 0; k + 1 < p.length; k++)
        if (back(k + from) > z + 0.6) rail(S, p[k], p[k + 1], z)
  // The front, against the back of Caesar's: with a doorway to each portico and to the square.
  const t = racked(g.late, H.front, 3, g.seed)
  if (t > 0) {
    const gaps: Pt[] = [
      [-36.5, -32.5],
      [-2.2, 2.2],
      [32.5, 36.5],
    ]
    let u = -WALL - THICK
    for (const [a, b] of [...gaps, [WALL + THICK, 0] as Pt]) {
      const n = Math.max(1, Math.round((a - u) / 6))
      between(
        S,
        line([u, FRONT], [a, FRONT], n),
        line([u, FRONT + THICK], [a, FRONT + THICK], n),
        deep,
        (k) => racked(g.late, H.front, k + Math.round(u), g.seed),
        GREY,
      )
      if (b && t > 7) {
        block(S, C.travertine, a - 0.3, b + 0.3, FRONT - 0.1, FRONT + THICK + 0.1, 6, 6.8)
        S.box(a, b, FRONT + 0.6, FRONT + 1, 0, 6, DIM)
        S.box(a, b, FRONT, FRONT + THICK, 6.8, t, GREY)
      }
      u = b
    }
  }
}

/** The cornice along the top of a side wall, on brackets, over the porticoes' roofs. */
function cornice(S: Site, e: number, a: number, b: number, top: number) {
  const out = (d: number): Pt => [e * (WALL - d), e * WALL].sort((x, y) => x - y) as Pt
  const n = Math.max(2, Math.round((b - a) / 1.2))
  for (let k = 0; k < n; k++) {
    const v = a + ((k + 0.5) * (b - a)) / n
    S.box(...out(0.5), v - 0.22, v + 0.22, top - 1.9, top - 1.25, C.travertine, null, true)
  }
  S.box(...out(0.8), a, b, top - 1.25, top - 0.65, C.travertine, C.travertine, true)
  S.box(...out(0.3), a, b, top - 0.65, top, C.travertine, C.travertine)
}

/** A band of travertine standing out of a wall's outer face from a to b, once that is up. */
function rail(S: Site, a: Pt, b: Pt, z: number, share = 1, from: Pt = [0, 19]) {
  if (share < 1) return
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const n: Pt = [(-(b[1] - a[1]) / L) * 0.14, ((b[0] - a[0]) / L) * 0.14]
  // Out of the wall is away from the middle of what it goes round.
  const s = n[0] * (a[0] - from[0]) + n[1] * (a[1] - from[1]) > 0 ? 1 : -1
  const o = (p: Pt, zz: number) => [p[0] + s * n[0], p[1] + s * n[1], zz]
  const i = (p: Pt, zz: number) => [p[0], p[1], zz]
  S.quad(o(a, z), o(b, z), o(b, z + 0.5), o(a, z + 0.5), C.travertine)
  S.quad(i(a, z + 0.5), i(b, z + 0.5), o(b, z + 0.5), o(a, z + 0.5), C.travertine)
  S.quad(i(a, z), i(b, z), o(b, z), o(a, z), C.travertine)
}

function strings(
  S: Site,
  e: number,
  v: number,
  r: number,
  inside: number,
  n: number,
  high: (k: number) => number,
) {
  const p = arc(e, v, r, inside, n)
  for (const z of STRINGS)
    for (let k = 0; k < n; k++)
      if (high(k) > z + 0.6) rail(S, p[k], p[k + 1], z, 1, [e * HALL_U, v])
}

/** One portico, on side `e`, as far along from the temple's end as each of its parts has got. */
function portico(
  S: Site,
  d: Augustum,
  g: Stage,
  e: number,
  face: THREE.Color,
  yellow: THREE.Color,
) {
  const L = FRONT - BACK
  const to = (share: number) => BACK + L * Math.min(1, share)
  const { h, diameter: D, spacing } = d
  const E = 1.96
  /** A box set by how far it is from the wall behind, 0 at it. */
  const box = (
    a: number,
    b: number,
    v0: number,
    v1: number,
    z0: number,
    z1: number,
    col: THREE.Color,
    under = false,
  ) => {
    const [p, q] = [e * (WALL - a), e * (WALL - b)].sort((x, y) => x - y)
    S.box(p, q, v0, v1, z0, z1, col, col, under)
  }
  const row = WALL - ROW
  if (g.steps > 0) {
    // The floor of the walk, and three steps down to the square.
    const v1 = to(g.steps)
    for (let k = 0; k < 3; k++)
      box(0, row + 0.75 + k * 0.4, BACK, v1, -0.4, FLOOR - k * 0.15, face)
    flat(
      S,
      [
        [e * WALL, BACK],
        [e * (ROW + 0.7), BACK],
        [e * (ROW + 0.7), v1],
        [e * WALL, v1],
      ],
      FLOOR + 0.01,
      RAW.ashlar,
      TINT,
    )
  }
  const n = Math.floor((FRONT - 3 - (BACK + 1.7)) / spacing)
  const rows = Array.from({ length: n + 1 }, (_, k) => BACK + 1.7 + k * spacing)
  for (const [k, v] of rows.entries()) {
    const t = (v - BACK) / L
    if (t > g.columns) continue
    // The last ones set are still rough, and going up.
    if (g.columns < 1 && t > g.columns - 0.13 && t > g.beams)
      shaft(
        S,
        e * ROW,
        v,
        FLOOR,
        h,
        5 + Math.round(lag(k * 5 + g.seed) * 17),
        yellow,
        false,
        D,
      )
    else S.column(e * ROW, v, D, FLOOR, h, d.order, yellow, false, face)
  }
  const z = FLOOR + h
  const wide = D * 1.05
  if (g.beams > 0) {
    const v1 = Math.min(to(g.beams), rows[n] + D)
    const [u0, u1] = [e * ROW - wide / 2, e * ROW + wide / 2]
    S.entablature(u0, u1, BACK, v1, z, E, face, 0.55, false, {
      order: d.order,
      u: [0, spacing],
      v: [rows[0], spacing],
    })
  }
  if (g.attic > 0) attic(S, e, z + E, rows, to(g.attic), face)
  // Its roof: a gable's two slopes from the attic to the wall behind.
  const top = z + E + 3.1
  const mid = S.sub(e * (WALL - row / 2 - 0.25), 0)
  const run = row / 2 + 0.55
  const rise = run * Math.tan((21 * Math.PI) / 180)
  if (g.attic > 0.1 && g.roof < 1) {
    const [a, b] = [to(g.roof) - (g.roof ? 1 : 0), to(g.attic) - 1.5]
    if (b > a + 3) rafters(mid, -run, run, a, b, top, top + rise)
  }
  if (g.roof > 0) {
    covering(mid, run, BACK, to(g.roof), top + 0.06, rise, C.roofTemple)
    if (g.roof < 1)
      covering(mid, run, to(g.roof), Math.min(to(g.attic), to(g.roof) + 9), top, rise, null)
  }
}
/** The walks' floors, laid in yellow and violet-veined marbles, seen from far off. */
const TINT = STONE.marble.face.clone().lerp(PART.gilt, 0.3)

/** The attic: a caryatid over each column, and between them shields with a god's head. */
function attic(
  S: Site,
  e: number,
  z: number,
  rows: number[],
  end: number,
  face: THREE.Color,
) {
  const last = Math.min(end, rows[rows.length - 1] + 0.6)
  const [f, b] = [e * (ROW - 0.35), e * (ROW + 0.45)].sort((x, y) => x - y)
  S.box(f, b, BACK, last, z, z + 2.85, face)
  const out = (a: number, c: number): Pt =>
    [e * (ROW - a), e * (ROW - c)].sort((x, y) => x - y) as Pt
  S.box(...out(-0.4, 0.6), BACK, last, z, z + 0.34, face)
  S.box(...out(-0.4, 0.62), BACK, last, z + 2.8, z + 3.1, face, face, true)
  const Q = (v: number) => S.sub(e * ROW, v, (-e * Math.PI) / 2)
  for (const [k, v] of rows.entries()) {
    if (v > last) break
    const C1 = Q(v)
    // A maiden with her hands at her sides, a cushion and a slab on her head.
    C1.box(-0.38, 0.38, 0.3, 0.98, z + 0.34, z + 0.43, face)
    C1.drum(0, 0.64, 0.25, 0.2, z + 0.43, z + 1.35, 8, face, null, 0, Math.PI * 2, true)
    C1.drum(0, 0.64, 0.2, 0.27, z + 1.35, z + 1.9, 8, face, face, 0, Math.PI * 2, true)
    for (const s of [-1, 1])
      C1.box(s * 0.29 - 0.06, s * 0.29 + 0.06, 0.58, 0.72, z + 1.05, z + 1.88, face)
    C1.drum(0, 0.64, 0.1, 0.13, z + 1.9, z + 2.25, 7, face, face, 0, Math.PI * 2, true)
    C1.drum(0, 0.64, 0.15, 0.27, z + 2.25, z + 2.5, 8, face, face, 0, Math.PI * 2, true)
    C1.box(-0.32, 0.32, 0.3, 0.98, z + 2.5, z + 2.8, face, face, true)
    if (k + 1 < rows.length && rows[k + 1] <= last)
      shield(Q((v + rows[k + 1]) / 2), z + 1.6, face)
  }
}

/** A shield on the wall's face, a head in the middle of it. */
function shield(Q: Site, z: number, face: THREE.Color) {
  const n = 14
  const p = (k: number, r: number, v: number) => {
    const a = (k / n) * Math.PI * 2
    return [Math.cos(a) * r, v, z + Math.sin(a) * r]
  }
  const dim = face.clone().multiplyScalar(0.9)
  for (let k = 0; k < n; k++) {
    Q.quad(
      p(k, 1.02, 0.35),
      p(k + 1, 1.02, 0.35),
      p(k + 1, 0.92, 0.5),
      p(k, 0.92, 0.5),
      face,
    )
    Q.quad(p(k, 0.92, 0.5), p(k + 1, 0.92, 0.5), p(k + 1, 0.78, 0.4), p(k, 0.78, 0.4), dim)
    Q.tri([0, 0.44, z], p(k, 0.78, 0.4), p(k + 1, 0.78, 0.4), dim)
  }
  Q.drum(0, 0.52, 0.2, 0.27, z - 0.42, z - 0.02, 7, face, null, 0, Math.PI * 2, true)
  Q.drum(0, 0.52, 0.27, 0.12, z - 0.02, z + 0.36, 7, face, face, 0, Math.PI * 2, true)
}

/** A half-round hall: the row of piers it opens through, the second order over them, its roof. */
function hall(
  S: Site,
  d: Augustum,
  e: number,
  [v, r]: Pt,
  g: { piers: number; upper: boolean; roof: 0 | 1 | 2; lined: number },
  face: THREE.Color,
  seed: number,
) {
  const reach = Math.sqrt(r * r - (WALL - HALL_U) ** 2)
  const n = Math.round((2 * reach) / 3.68)
  const at = (k: number) => v - reach + (2 * reach * k) / n
  const z1 = FLOOR + d.h
  const [p, q] = [e * WALL, e * (WALL + 1.2)].sort((x, y) => x - y)
  const floor = arc(e, v, r, r, 14)
  if (g.piers > 0 || g.lined > 0)
    flat(S, floor, FLOOR, RAW.ashlar, g.lined > 0.6 ? TINT : C.travertine)
  // Half-columns of green-veined marble on its wall, and the niches for statues between them.
  if (g.lined > 0 && g.roof < 2) {
    const m = 17
    const a = Math.acos((WALL - HALL_U) / r)
    for (let k = 0; k <= m; k++) {
      if (k / m > g.lined) break
      const t = (e > 0 ? 0 : Math.PI) + e * (-a + (2 * a * k) / m)
      const [cu, cv] = [e * HALL_U + Math.cos(t) * r, v + Math.sin(t) * r]
      // Facing the middle of the half-round.
      const Q = S.sub(cu, cv, Math.atan2(-Math.cos(t), -Math.sin(t)))
      if (k / m > g.lined - 0.25)
        shaft(
          Q,
          0,
          0,
          FLOOR,
          8.55,
          6 + Math.round(lag(k + seed) * 14),
          CIPOLLINO,
          true,
          0.95,
        )
      else {
        Q.column(0, 0, 0.95, FLOOR, 8.55, d.order, CIPOLLINO, true, face)
        if (k < m) Q.box(0.9, 2.5, -0.05, 0.12, 2.6, 6.2, DIM)
      }
    }
  }
  for (let k = 0; k <= n; k++) {
    if (k / n > g.piers) break
    const c = at(k)
    const high = g.piers < 1 && k / n > g.piers - 0.3 ? 2 + lag(k + seed) * 5 : z1
    S.box(p, q, c - 0.62, c + 0.62, 0, high, face)
  }
  if (g.piers < 1) return
  S.box(p - 0.06, q + 0.06, v - reach, v + reach, z1, z1 + 1.96, face, face, true)
  if (!g.upper) return
  // The order over them, of dark red-veined marble, let into a wall for two thirds of its
  // height, and the light between its columns over that.
  const z2 = z1 + 1.96 + 1.9
  const z3 = z2 + 7.65
  S.box(p, q, v - reach, v + reach, z1 + 1.96, z2, face)
  for (let k = 0; k <= n; k++)
    S.column((p + q) / 2, at(k), 0.85, z2, 7.65, d.order, AFRICANO, false, face)
  const m = (p + q) / 2 + e * 0.3
  S.box(m - 0.12, m + 0.12, v - reach, v + reach, z2, z2 + 5.1, face, face)
  S.box(m - 0.08, m + 0.08, v - reach, v + reach, z2 + 5.1, z3, DIM)
  S.box(p, q, v - reach, v + reach, z3, z3 + 1.2, face)
  S.box(p - 0.3, q + 0.3, v - reach, v + reach, z3 + 1.2, z3 + 1.6, face, face, true)
  // The wall over its cornice, set back from its face, that takes the beams and the gutter.
  const eave = d.walls.side
  const [f0, f1] = [e * (WALL + 0.55), e * (WALL + 1.2)].sort((x, y) => x - y)
  S.box(f0, f1, v - reach, v + reach, z3 + 1.6, eave - 0.65, GREY)
  S.box(
    f0 - 0.15,
    f1 + 0.15,
    v - reach,
    v + reach,
    eave - 0.65,
    eave,
    C.travertine,
    C.travertine,
    true,
  )
  if (!g.roof) return
  // One slope, from the curved wall behind down to that gutter.
  const m2 = 14
  const rim = arc(e, v, r - 0.02, r, m2)
  const front = WALL + 0.6
  const back = HALL_U + r
  const rise = d.walls.round - 0.6 - eave
  const long = Math.hypot(back - front, rise)
  /** A point of the slope, with how far it is along the eave and down from the top. */
  const on = (u: number, w: number) => {
    const t = Math.max(0, (Math.abs(u) - front) / (back - front))
    return [u, w, eave + 0.1 + rise * t, w - v + r, long * (1 - t), long]
  }
  if (g.roof === 1) {
    const N = 12
    for (let k = 1; k < N; k++) {
      const w = v - reach + (2 * reach * k) / N
      const u = e * (HALL_U + Math.sqrt(Math.max(4, r * r - (w - v) ** 2)))
      beam(S, on(u, w).slice(0, 3), on(e * front, w).slice(0, 3), 0.28, SITE.timber)
    }
    return
  }
  const look = S.b.look
  S.b.look = SKIN.roof * 10 + 0.45
  for (let k = 0; k < m2; k++) {
    const [a, b] = [rim[k], rim[k + 1]]
    S.skinQuad(on(e * front, a[1]), on(e * front, b[1]), on(...b), on(...a), C.roofTemple)
  }
  S.b.look = look
}
const CIPOLLINO = STONE.marble.face.clone().lerp(C.garden, 0.4)
const AFRICANO = PART.dark.clone().lerp(PART.terracotta, 0.35)

/** The room at the head of the left-hand portico, where a colossus later stood. */
function room(
  S: Site,
  d: Augustum,
  share: number,
  roofed: boolean,
  seed: number,
  yellow: THREE.Color,
  face: THREE.Color,
) {
  const [u0, u1] = ROOM.u
  const [v0, v1] = ROOM.v
  const high = (k: number) => racked(share, ROOM.h, k, seed)
  const T = 1.4
  const deep = -S.deep
  between(
    S,
    [
      [u0 + T, v1],
      [u0 + T, v0 + T],
      ...line([u0 + T, v0 + T], [u1 - T, v0 + T], 3).slice(1),
      [u1 - T, v1],
    ],
    [[u0, v1], [u0, v0], ...line([u0, v0], [u1, v0], 3).slice(1), [u1, v1]],
    deep,
    high,
    GREY,
  )
  if (share < 1) return
  flat(
    S,
    [
      [u0 + T, v0 + T],
      [u1 - T, v0 + T],
      [u1 - T, v1],
      [u0 + T, v1],
    ],
    FLOOR,
    RAW.ashlar,
    TINT,
  )
  // It opens to the walk between two columns.
  for (const u of [32.9, 38.1])
    S.column(u, v1 + 0.1, d.diameter, FLOOR, d.h, d.order, yellow, false, face)
  S.box(u0, u1, v1 - 0.6, v1 + 0.6, FLOOR + d.h, ROOM.h, face, face, true)
  if (roofed)
    S.roof(u0 - 0.4, u1 + 0.4, v0 - 0.4, v1 + 0.6, ROOM.h, {
      tiles: C.roofTemple,
      along: 'u',
    })
}

/** The ways in either side of the temple: an arch in the wall, and steps down from the street. */
function ways(S: Site, share: number) {
  if (share < 0.5) return
  for (const [a, b, w] of [
    [[27.5, BACK], [16, -36.6], 4.6],
    [[-26.6, BACK], [-5.3, -44], 4.6],
  ] as [Pt, Pt, number][]) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    const m = mix(a, b, a[0] > 0 ? 0.42 : 0.24)
    // Its face looks into the forum.
    const s = a[0] > 0 ? 1 : -1
    const n: Pt = [(s * (b[1] - a[1])) / L, (-s * (b[0] - a[0])) / L]
    const Q = S.sub(m[0], m[1], Math.atan2(n[0], n[1]))
    mouth(Q, 0, 0.05, w, 0, 9)
    Q.steps(-w / 2 - 0.3, w / 2 + 0.3, 0.02, 3.2, 0, 1.6, '+v', C.travertine)
    // Its voussoirs, of travertine.
    for (let k = 0; k < 11; k++) {
      const t0 = Math.PI * (k / 11)
      const t1 = Math.PI * ((k + 0.86) / 11)
      const q = (t: number, r: number) => [
        Math.cos(t) * r,
        0.1,
        9 - w / 2 + Math.sin(t) * r,
      ]
      Q.quad(q(t0, w / 2), q(t0, w / 2 + 1), q(t1, w / 2 + 1), q(t1, w / 2), C.travertine)
    }
  }
}

function whole(S: Site, d: Augustum, face: THREE.Color, g: Stage) {
  const yellow = STONE.marble.face
    .clone()
    .lerp(new (face.constructor as typeof THREE.Color)(d.yellow), 0.8)
  walls(S, d, g)
  ways(S, g.wall)
  room(S, d, Math.min(1, g.wall * 1.05), g.domes > 0, g.seed, yellow, face)
  for (const e of [-1, 1]) {
    portico(S, d, g, e, face, yellow)
    for (const [i, h] of HALLS.entries()) {
      const t = i ? g.columns - 0.45 : g.columns + 0.1
      hall(
        S,
        d,
        e,
        h,
        {
          piers: g.columns >= 1 ? 1 : Math.min(1, Math.max(0, t * 2)),
          upper: g.beams > (i ? 0.75 : 0.35),
          roof: g.domes > i + 1 || g.domes === 2 ? 2 : g.domes > i ? 1 : 0,
          lined: g.wall < 1 ? 0 : Math.min(1, Math.max(0, t * 1.4)),
        },
        face,
        g.seed + i * 7,
      )
    }
  }
  if (g.paved > 0) S.paved(-26.4, 26.4, BACK, BACK + (FRONT - BACK) * g.paved, 0.06, face)
  if (g.statues > 0) {
    // Augustus' chariot, on its base in the middle of the square.
    const Q = S.sub(0, 43)
    Q.box(-2.6, 2.6, -3.4, 3.4, 0, 0.5, face)
    Q.box(-2.2, 2.2, -3, 3, 0.5, 2.6, face)
    Q.box(-2.4, 2.4, -3.2, 3.2, 2.6, 2.95, face, face, true)
    if (g.statues >= 1) quadriga(Q, 2.95, 1.9, PART.bronze)
  }
}

/** Statues at the foot of the steps before the columns: every other one, for the drawing. */
function men(S: Site, d: Augustum, share: number, face: THREE.Color) {
  const n = Math.floor((FRONT - 3 - (BACK + 1.7)) / d.spacing)
  for (let k = 9; k <= n * share; k += 2)
    for (const e of [-1, 1]) {
      const v = BACK + 1.7 + k * d.spacing
      const Q = S.sub(e * (ROW - 2.1), v, (-e * Math.PI) / 2)
      Q.box(-0.45, 0.45, -0.42, 0.42, 0, 1.1, face)
      togatus(Q, 0, 0, 1.1, 2.1, PART.statue)
    }
}

const local = (F: Frame, d: Augustum) => new Site(F).sub(0, d.axis)

export function augustum(F: Frame, d: Augustum, _w: number, _l: number, face: THREE.Color) {
  const S = local(F, d)
  whole(S, d, face, DONE)
  men(S, d, 1, face)
}

// --- its works -------------------------------------------------------------------------------

const YEARS = 20
/** What stood from 25 to 6 BCE: which years of the twenty, and how far each part had got. */
const YEAR: [a: number, z: number, g: Stage][] = (
  [
    [0, 0, { wall: 0, late: 0 }],
    [1, 1, { wall: 0.07, late: 0 }],
    [2, 2, { wall: 0.3, late: 0.05 }],
    [3, 3, { wall: 0.55, late: 0.2 }],
    [4, 4, { wall: 0.8, late: 0.45 }],
    [5, 6, { wall: 1, late: 0.75, steps: 0.4 }],
    [7, 8, { wall: 1, late: 1, steps: 0.8, columns: 0.35, beams: 0.1 }],
    [9, 10, { wall: 1, late: 1, steps: 1, columns: 0.65, beams: 0.38, attic: 0.15 }],
    [
      11,
      12,
      { wall: 1, late: 1, steps: 1, columns: 0.9, beams: 0.6, attic: 0.35, domes: 0.6 },
    ],
    [
      13,
      14,
      {
        wall: 1,
        late: 1,
        steps: 1,
        columns: 1,
        beams: 0.85,
        attic: 0.6,
        roof: 0.3,
        domes: 1.1,
      },
    ],
    [
      15,
      16,
      {
        wall: 1,
        late: 1,
        steps: 1,
        columns: 1,
        beams: 1,
        attic: 1,
        roof: 0.65,
        domes: 1.45,
        paved: 0.2,
      },
    ],
    [
      17,
      18,
      {
        wall: 1,
        late: 1,
        steps: 1,
        columns: 1,
        beams: 1,
        attic: 1,
        roof: 0.95,
        domes: 1.8,
        paved: 0.6,
        statues: 0.25,
      },
    ],
    [
      19,
      19,
      {
        wall: 1,
        late: 1,
        steps: 1,
        columns: 1,
        beams: 1,
        attic: 1,
        roof: 1,
        domes: 2,
        paved: 0.85,
        statues: 0.6,
      },
    ],
  ] as [number, number, Partial<Stage>][]
).map(([a, z, g], i) => [
  a,
  z,
  {
    wall: 0,
    late: 0,
    steps: 0,
    columns: 0,
    beams: 0,
    attic: 0,
    roof: 0,
    domes: 0,
    paved: 0,
    statues: 0,
    seed: 3 + i * 4,
    ...g,
  },
])

export function augustumWorks(
  F: Frame,
  d: Augustum,
  _w: number,
  _l: number,
  face: THREE.Color,
) {
  for (const [i, [a, z, g]] of YEAR.entries())
    during(F, YEARS, a, z, (S0) => {
      const S = local(S0, d) as Site
      trodden(S, [-64, 64, -48, 88], 8, (u, v) => {
        const x = Math.abs(u)
        const round = HALLS.map(([c, r]) => Math.hypot(x - HALL_U, v - c) - r - 1)
        return Math.min(Math.max(x - WALL - 2, BACK - 12 - v, v - FRONT), ...round)
      })
      whole(S, d, face, g)
      if (i < 2) ground(S, i)
      clutter(S, () => yard(S, d, face, g, i))
    })
}

/** The first years: the houses bought and pulled down, and the trenches cut for the walls. */
function ground(S: Site, i: number) {
  const trench = (a: Pt[], b: Pt[]) =>
    flat(S, [...a, ...b.reverse()], 0.12, RAW.earth, COL.pit)
  for (const e of [-1, 1]) {
    for (const [v, r] of i ? HALLS.slice(1) : HALLS)
      trench(arc(e, v, r - 0.7, r, 16), arc(e, v, r + THICK + 0.7, r, 16))
    trench(
      [
        [e * (ROW - 1), BACK],
        [e * (ROW - 1), FRONT],
      ],
      [
        [e * (ROW + 1), BACK],
        [e * (ROW + 1), FRONT],
      ],
    )
  }
  if (!i)
    trench(
      [
        [-27, -31.6],
        [-4, -46],
      ],
      [
        [-25, BACK + 1],
        [-3, -43],
      ],
    )
  // What is left of the houses' walls, in the square and by the front.
  for (let k = 0; k < (i ? 5 : 16); k++) {
    const [u, v] = [
      -22 + (k % 4) * 13 + lag(k) * 5,
      24 + Math.floor(k / 4) * 14 + lag(k + 9) * 6,
    ]
    const Q = S.sub(u, v, lag(k + 3) * 0.5)
    const [a, h] = [3 + lag(k + 5) * 3, 0.6 + lag(k + 7) * 2.4]
    as(Q, RAW.concrete, () => {
      Q.box(-a, a, -0.25, 0.25, 0, h, COL.rubble)
      Q.box(-a, -a + 0.5, 0.25, 4, 0, h * 0.7, COL.rubble)
    })
    if (k % 3 === 0) heap(Q.sub(0, 3), 2.4, 1.2, COL.rubble, k)
  }
}

/** Its yard: stone, marble and lime in the square, cranes over the walls, poles round the halls. */
function yard(S: Site, d: Augustum, face: THREE.Color, g: Stage, i: number) {
  const free = 1 - g.paved
  // Stone in stacks down the square, grey for the walls and then white and yellow.
  const yellow = new (face.constructor as typeof THREE.Color)(d.yellow)
  const rows = Math.round(
    [4, 14, 18, 18, 16, 14, 14, 12, 10, 6, 1][i] * (free > 0.5 ? 1 : 0.8),
  )
  for (let k = 0; k < rows; k++) {
    const Q = S.sub(
      -19 + (k % 4) * 12.5 + lag(k) * 3,
      76 - Math.floor(k / 4) * 8,
      lag(k + 2) * 0.4,
    )
    if (i < 6 || k % 3 === 0) stack(Q, i < 6 && k % 3 ? GREY : face, 3 + (k % 2), 2, k + i)
    else drumDown(Q, d.diameter / 2, 7, yellow)
  }
  for (const [k, u] of [-22, 0, 21].entries()) {
    if (i > 9) break
    pit(S.sub(u, 40 + k * 3, 0.1))
    heap(S.sub(u + 5, 41 + k * 3), 2.3, 1.3, k % 2 ? COL.pozzolana : COL.lime, k + i)
  }
  if (i < 9) {
    shed(S.sub(-20, 30, 0.2))
    shed(S.sub(19, 32, -0.2))
    cart(S.sub(8, 60, 2.8), true, i)
    cart(S.sub(-6, 24, 0.4), i % 2 === 0, i + 3)
  }
  timbers(S.sub(22, 52, 0.2), 9, 4 + i, 0.02)
  cubes(S.sub(-8, 50, 0.3), i)
  if (i < 1) return
  // Cranes: at the great wall, then at the porticoes as they come down the square.
  const stone = i < 6 ? GREY : face
  const reach =
    i < 6
      ? [10, -8]
      : [g.beams + 0.05, g.columns].map((t) =>
          Math.min(FRONT - 7, BACK + (FRONT - BACK) * t),
        )
  const high = i < 6 ? Math.max(9, d.walls.round * g.wall + 5) : 19
  if (i < 10)
    for (const [k, e] of [-1, 1].entries())
      hoist(
        S,
        i < 6
          ? { foot: [e * 34, reach[k]], spread: [0, 1], head: [e * 41, reach[k], high] }
          : {
              foot: [e * 19.5, reach[k]],
              spread: [0, 1],
              head: [e * 26.4, reach[k], high],
            },
        stone,
        0,
        4,
        0.42,
      )
  if (g.wall < 1 || g.late < 1) {
    // Poles inside the halls' walls as they rise.
    for (const e of [-1, 1])
      for (const [k, [v, r]] of HALLS.entries()) {
        const share = k ? g.late : g.wall
        if (share < 0.15 || share >= 1) continue
        const a = 1.3
        scaffold(
          S,
          arcFaces(
            e * HALL_U,
            v,
            r - 1.5,
            e > 0 ? -a : Math.PI - a,
            e > 0 ? a : Math.PI + a,
            7,
            -1.2,
          ),
          0,
          d.walls.round * share + 0.5,
        )
      }
  } else if (i < 10)
    // And along the attic and the beams where they are being set.
    for (const e of [-1, 1]) {
      const [a, b] = [g.attic, g.beams].map((t) => BACK + (FRONT - BACK) * t)
      const v1 = Math.max(b, a + 8)
      const u = e * (ROW - 1.9)
      scaffold(
        S,
        [
          {
            a: [u, Math.max(BACK, a - 6)],
            b: [u, Math.min(FRONT, v1)],
            inward: [e, 0],
            reach: 1.2,
          },
        ],
        0,
        g.attic ? 14.6 : 11,
      )
    }
  beam(S, [-3, 34, 0.2], [5, 35, 0.2], 0.4, SITE.timber)
}
