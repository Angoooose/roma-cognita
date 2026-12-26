/**
 * The Forum of Caesar: a long square with double porticoes down its sides and across its
 * front, shops cut into the hill behind the right-hand one, and at its back a temple (its
 * own record) standing half out of it between two blocks, each hollowed by a niche at a
 * portico's head. It is built here part by part, so that its works (iulium.ts) can put up
 * the same ones in turn. Distances are metres on its own axes, `v` from the middle of its
 * site.
 */
import * as THREE from 'three/webgpu'
import {
  type Frame,
  Frame as Frames,
  type Order,
  PART,
  porticoEaves,
} from './architecture.ts'
import { C, type Pt, SKIN } from './builder.ts'
import type { Build, Design } from './monuments.ts'
import { rider } from './statues.ts'

export interface Forum {
  /** Column height and order; the porticoes' depth, from their outer wall to their colonnade. */
  h: number
  /** The height of the columns of a second storey over the first. */
  upper: number
  order: Order
  /** The order of the row of columns inside the porticoes. */
  inner: Order
  depth: number
  /** Between columns along the colonnades; along the row inside them, twice as far. */
  spacing: number
  /** The blocks either side of the temple: how deep, how far apart, and their niches' radius. */
  heads: { depth: number; apart: number; niche: number }
  /**
   * The front portico: where its colonnade, its middle row and its outer line stand
   * along `v`; its outer line a wall with a doorway this wide near each end, or open, a
   * row of piers over steps. `next` are the lines of the one replacing it, while neither
   * stands whole.
   */
  front: { rows: Rows; doors?: number; next?: Rows }
  /**
   * The shops: how deep, on which sides (front, right, back, left), and where along `v`
   * they start and end; `unfinished`, not yet
   * standing behind their front wall.
   */
  shops: {
    depth: number
    sides: boolean[]
    from: number
    to: number
    unfinished?: boolean
  }
  /** Where along `v` the founder's equestrian statue stands. */
  statue: number
}

type Rows = [number, number, number]

/** How steeply its lean-to roofs rise, metres in each metre. */
const PITCH = 0.18

/**
 * How high the shops behind it stand on the hill's side, metres: about its enclosure
 * wall's "12 metres" (Platner & Ashby, Forum Iulium, p. 227).
 */
export const SHOPS_TOP = 12

/** How thick its outer walls are, and how deep each of the porticoes' three steps. */
export const T = 0.9
const TREAD = 0.45
/** The levels of the square and of the porticoes' floors, 1 m over it (Zampieri 2017, p. 275). */
export const [COURT, FLOOR] = [0.25, 1.25]

/** Its walls: travertine, but peperino before the shops and round the niches. */
export const PEPERINO = PART.tufaGrey
export const wallOf = (s: number) => (s > 0 ? PEPERINO : C.travertine)

/** Its lines, as its design lays them out. */
export function forumLines(d: Forum, w: number, l: number, rows = d.front.rows) {
  const D = Frames.diameter(d.h, d.order)
  const E = porticoEaves(d.h)
  const Du = Frames.diameter(d.upper, 'tuscan')
  const Eu = porticoEaves(d.upper)
  const storey = FLOOR + d.h + E
  const eave = storey + d.upper + Eu
  const lip = D * 0.9
  const top = (c: number) => eave + (c + lip) * PITCH
  const back = -l / 2
  const open = d.front.doors === undefined || rows !== d.front.rows
  const [row0, row1, row2] = rows
  const end = row2 + (open ? lip : T)
  const bay = d.spacing * 2
  return {
    d,
    w,
    D,
    E,
    Du,
    Eu,
    /** The lower storey's top, and the eaves over the second. */
    storey,
    eave,
    lip,
    /** The roofs' height `c` in from the colonnade, and at the outer wall. */
    top,
    H: top(d.depth),
    /** The walls stop just under the tiles that lie over them. */
    Hw: top(d.depth - T),
    back,
    heads: back + d.heads.depth,
    near: d.heads.apart / 2,
    row0,
    row1,
    row2,
    open,
    /** The front portico's outer edge, and the ridge of its roof where it stands open. */
    end,
    ridge: (row0 - lip + end) / 2,
    /** Across: the colonnade's line, and the row's inside it. */
    U: w / 2 - d.depth,
    M: w / 2 - d.depth * 0.52,
    bay,
    shops: Math.floor((d.shops.to - d.shops.from) / bay),
  }
}

export type ForumLines = ReturnType<typeof forumLines>

/** The square's paving from v0 to v1. */
export function court(F: Frame, L: ForumLines, v0: number, v1: number) {
  F.paved(-L.U, L.U, v0, v1, COURT, C.travertine)
}

/** The floor of a side's portico from v0 to v1, three steps over the square. */
export function sideFloor(
  F: Frame,
  L: ForumLines,
  s: number,
  v0: number,
  v1: number,
  face: THREE.Color,
) {
  for (let k = 0; k < 3; k++) {
    const z = FLOOR - ((FLOOR - COURT) * k) / 3
    const [a, b] = [s * (L.U - L.lip - TREAD * k), s * (L.w / 2 - T / 2)]
    F.box(Math.min(a, b), Math.max(a, b), v0, v1, k ? COURT : -F.deep, z, face)
  }
}

/** The front portico's floor, and where it stands open its steps to the street. */
export function frontFloor(F: Frame, L: ForumLines, face: THREE.Color) {
  const { U, lip, row0, row2, end, w } = L
  for (let k = 0; k < 3; k++) {
    const z = FLOOR - ((FLOOR - COURT) * k) / 3
    F.box(-U + lip, U - lip, row0 - lip - TREAD * k, end, k ? COURT : -F.deep, z, face)
    if (L.open) F.box(-w / 2, w / 2, row2, end + TREAD * k, -F.deep, z, face)
  }
}

/**
 * A side's outer wall from v0 to v1, up to `z`: before the shops an arch to each of them,
 * its imposts of travertine, and a window over it.
 */
export function sideWall(
  F: Frame,
  L: ForumLines,
  s: number,
  v0: number,
  v1: number,
  z = L.Hw,
) {
  const [a, b] = [s * (L.w / 2 - T), (s * L.w) / 2].sort((x, y) => x - y)
  F.box(a, b, v0, v1, -F.deep, z, wallOf(s))
}

export function shopFronts(F: Frame, L: ForumLines) {
  const inner = F.sub(L.w / 2 - T, 0, -Math.PI / 2)
  const { bay } = L
  for (let k = 0; k < L.shops; k++) {
    // In the wall's own frame: across is along the portico, forward is into it.
    const u = L.d.shops.from + bay * (k + 0.5)
    const [r, spring] = [bay * 0.31, FLOOR + 3.2]
    const arch: number[][] = [
      [u + r, 0.04, FLOOR],
      ...Array.from({ length: 9 }, (_, i) => {
        const a = (Math.PI * i) / 8
        return [u + Math.cos(a) * r, 0.04, spring + Math.sin(a) * r]
      }),
      [u - r, 0.04, FLOOR],
    ]
    for (let i = 1; i + 1 < arch.length; i++)
      inner.tri(arch[0], arch[i], arch[i + 1], PART.dark)
    for (const s of [-1, 1])
      inner.box(
        u + s * r - 0.45 + s * 0.4,
        u + s * r + 0.45 + s * 0.4,
        0,
        0.12,
        spring - 0.35,
        spring,
        C.travertine,
      )
    const [z0, z1] = [spring + r + 1, spring + r + 2.2]
    inner.quad(
      [u - 0.6, 0.04, z0],
      [u + 0.6, 0.04, z0],
      [u + 0.6, 0.04, z1],
      [u - 0.6, 0.04, z1],
      PART.dark,
    )
  }
}

/** A niche's curve at a portico's head. */
export const nicheOf = (L: ForumLines, s: number) => {
  const mid = s * (L.w / 2 - L.d.depth / 2)
  const R = L.d.heads.niche
  return Array.from({ length: 13 }, (_, i): Pt => {
    const t = (Math.PI * i) / 12
    return [mid + Math.cos(t) * R, L.heads - Math.sin(t) * R]
  })
}

/** The block at a portico's head up to `top`, hollowed by its niche, and the wall from it to the temple. */
export function head(F: Frame, L: ForumLines, s: number, face: THREE.Color, top = L.eave) {
  const { heads, back, near, w, d, D } = L
  const mid = s * (w / 2 - d.depth / 2)
  const [a, b] = [s * near, s * (w / 2 - T)].sort((x, y) => x - y)
  const crown = FLOOR + d.h * 0.86
  const round = nicheOf(L, s)
  F.prism(
    [[b, heads], [b, back], [a, back], [a, heads], ...round.slice().reverse()],
    -F.deep,
    Math.min(crown, top),
    PEPERINO,
  )
  if (top > crown) F.box(a, b, back, heads, crown, top, PEPERINO, PEPERINO, true)
  const [c, e] = [s * near * 0.6, s * near].sort((x, y) => x - y)
  F.box(c, e, back, back + T, -F.deep, top, PEPERINO)
  if (top < L.eave) return
  F.prism(round, COURT, FLOOR, face)
  for (const o of [-1, 1])
    F.box(
      mid + o * 2 - D * 0.45,
      mid + o * 2 + D * 0.45,
      heads - D * 0.45,
      heads + D * 0.45,
      FLOOR,
      crown,
      face,
    )
}

/** Where Caesar's front wall opens: its two doorways, plain, one at each end. */
const doorways = (L: ForumLines) => {
  const g = (L.d.front.doors ?? 0) / 2
  const at = L.w / 2 - L.d.depth / 2
  return [-at, at].map((u): Pt => [u - g, u + g])
}

/** The front's outer wall up to `z`, set back in its middle on the street's side. */
export function frontWall(F: Frame, L: ForumLines, z = L.Hw) {
  const { row2, w } = L
  const [[a, b], [c, e]] = doorways(L)
  const lintel = 4.4
  const wall = C.travertine
  const deep = -F.deep
  F.box(-w / 2, a, row2, row2 + T, deep, z, wall)
  F.box(e, w / 2, row2, row2 + T, deep, z, wall)
  // The recess in its middle, about as wide as the temple before it.
  const r = 12
  F.box(b, -r, row2, row2 + T, deep, z, wall)
  F.box(r, c, row2, row2 + T, deep, z, wall)
  F.box(-r, r, row2, row2 + T * 0.5, deep, z, wall)
  for (const [p, q] of [
    [a, b],
    [c, e],
  ]) {
    F.box(p, q, row2, row2 + T + 0.6, deep, COURT, wall)
    if (z > lintel) F.box(p, q, row2, row2 + T, lintel, z, wall, wall, true)
  }
}

/** Puts something at each place along a line, about `gap` apart. */
export const rowOf = (
  p: Pt,
  q: Pt,
  gap: number,
  put: (u: number, v: number, k: number) => void,
) => {
  const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / gap))
  for (let k = 0; k <= n; k++)
    put(p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n, k)
}

export type Put = (u: number, v: number, k: number) => void

/** Where a side's columns stand from v1 back to v0: its colonnade's, and its inner row's. */
export function sideRows(L: ForumLines, s: number, v0: number, v1: number, a: Put, b: Put) {
  const { U, M, bay, D, d, heads, row0, row1 } = L
  const whole = v0 <= heads
  rowOf([s * U, v1], [s * U, whole ? heads + D : v0], d.spacing, a)
  const far = whole ? heads + bay : v0
  // The middle row runs on to the front's, unless the front has been taken away.
  const cut = d.front.next && row0 === d.front.rows[0]
  rowOf([s * M, v1 === row0 && !cut ? row1 : v1], [s * M, far], bay, b)
}

/** Where the front's columns stand between the sides', and its outer piers where it is open. */
export function frontRows(L: ForumLines, a: Put, b: Put, c: Put) {
  const { U, M, bay, w, row0, row1, row2 } = L
  const gap = L.d.spacing
  rowOf([-U + gap, row0], [U - gap, row0], gap, a)
  rowOf([-M + bay, row1], [M - bay, row1], bay, b)
  if (L.open) rowOf([-w / 2 + 1, row2], [w / 2 - 1, row2], gap * 1.13, c)
}

/** The columns of the lower storey: `side` -1 or 1, or 0 for the front. */
export function lowerColumns(
  F: Frame,
  L: ForumLines,
  side: number,
  face: THREE.Color,
  v0 = L.heads,
  v1 = L.row0,
) {
  const { D, d } = L
  const outer = (u: number, v: number) => F.column(u, v, D, FLOOR, d.h, d.order, face)
  const inner = (u: number, v: number) => F.column(u, v, D, FLOOR, d.h, d.inner, face)
  if (side) return sideRows(L, side, v0, v1, outer, inner)
  const e = D * 0.45
  frontRows(L, outer, inner, (u, v) =>
    F.box(u - e, u + e, v - e, v + e, FLOOR, FLOOR + d.h, face),
  )
}

/** The beams over the lower storey's colonnades. */
export function lowerBeams(
  F: Frame,
  L: ForumLines,
  side: number,
  face: THREE.Color,
  v0 = L.heads,
  v1 = L.row0,
) {
  const { D, U, E, d, w, row0, row2 } = L
  const half = D * 0.6
  const z = FLOOR + d.h
  if (side) {
    F.entablature(
      side * U - half,
      side * U + half,
      v0 - 0.2,
      v1 + (v1 === row0 ? half : 0),
      z,
      E,
      face,
      0.2,
    )
    return
  }
  F.entablature(-U - half, U + half, row0 - half, row0 + half, z, E, face, 0.2)
  if (L.open) F.entablature(-w / 2, w / 2, row2 - half, row2 + half, z, E, face, 0.2)
}

/** The second storey's floor. */
export function upperFloor(
  F: Frame,
  L: ForumLines,
  side: number,
  v0 = L.heads,
  v1?: number,
) {
  const { D, U, w, storey, row0, row2 } = L
  const half = D * 0.6
  const out = L.open ? row2 + half : row2
  const put = (a: number, b: number, c: number, e: number) =>
    F.box(a, b, c, e, storey - 0.3, storey, PEPERINO, PEPERINO, true)
  if (!side) return put(-U, U, row0 - half, out)
  const [a, b] = [side * (U - half), side * (w / 2 - T)].sort((x, y) => x - y)
  put(a, b, v0 - 0.2, v1 ?? out)
}

/** The second storey: a low parapet, and plain columns of peperino over those below. */
export function upper(F: Frame, L: ForumLines, side: number, v0 = L.heads, v1 = L.row0) {
  const { Du, Eu, storey, eave, U, w, d, row0, row2, D } = L
  const small = (u: number, v: number) =>
    F.column(u, v, Du, storey, d.upper, 'tuscan', PEPERINO)
  const e = Du * 0.55
  const over = (u0: number, u1: number, a: number, b: number) => {
    F.box(u0 + 0.15, u1 - 0.15, a, b, storey, storey + 0.95, PEPERINO)
    F.entablature(u0, u1, a, b, eave - Eu, Eu, PEPERINO, 0.15)
  }
  if (side) {
    const u = side * U
    rowOf([u, v1], [u, v0 <= L.heads ? L.heads + D : v0], d.spacing, small)
    over(u - e, u + e, v0 - 0.2, v1 + (v1 === row0 ? e : 0))
    return
  }
  rowOf([-U + d.spacing, row0], [U - d.spacing, row0], d.spacing, small)
  over(-U - e, U + e, row0 - e, row0 + e)
  if (!L.open) return
  rowOf([-w / 2 + 1, row2], [w / 2 - 1, row2], d.spacing * 1.13, small)
  over(-w / 2, w / 2, row2 - e, row2 + e)
}

/** Lays tiles as its roofs have them. */
function tiled(F: Frame, build: () => void) {
  const look = F.b.look
  F.b.look = SKIN.roof * 10 + 0.7 * 0.9
  build()
  F.b.look = look
}

/** A lean-to from an outer wall down to its colonnade; `at` places it, `a` along and `c` out. */
function lean(
  F: Frame,
  L: ForumLines,
  at: (a: number, c: number) => Pt,
  a0: number,
  a1: number,
  c1: number,
) {
  const out = -L.lip - 0.3
  const pt = (a: number, c: number) => [
    ...at(a, c),
    L.top(c) + 0.12,
    a - a0,
    c1 - c,
    c1 - out,
  ]
  tiled(F, () => F.skinQuad(pt(a0, c1), pt(a1, c1), pt(a1, out), pt(a0, out), C.roofTemple))
}

/** The roof down a side, from v0 to v1. */
export function sideRoof(F: Frame, L: ForumLines, s: number, v0: number, v1: number) {
  const { U, d, back, lip, eave, H } = L
  const side = (a: number, c: number): Pt => [s * (U + c), a]
  lean(F, L, side, v0, v1, d.depth + 0.3)
  if (v0 > back) return
  // The end over the block at its head, closed under the roof.
  F.tri(
    [...side(back, -lip), eave],
    [...side(back, d.depth), eave],
    [...side(back, d.depth), H],
    PEPERINO,
  )
}

/** The front's roof: a lean-to from its wall, or one with a ridge where it stands open. */
export function frontRoof(F: Frame, L: ForumLines) {
  const { w, row0, end, ridge, lip, eave, H } = L
  if (!L.open) {
    lean(F, L, (a, c) => [a, row0 + c], -w / 2 - 0.2, w / 2 + 0.2, end - row0 + 0.2)
    for (const s of [-1, 1])
      F.tri(
        [(s * w) / 2, row0 - lip, eave],
        [(s * w) / 2, end, eave],
        [(s * w) / 2, end, H],
        wallOf(s),
      )
    return
  }
  const [x, z] = [w / 2 + 0.2, eave + 0.12 - 0.3 * PITCH]
  tiled(F, () => {
    for (const v of [row0 - lip - 0.3, end + 0.3]) {
      const run = Math.abs(v - ridge)
      F.skinQuad(
        [-x, ridge, H + 0.12, 0, 0, run],
        [x, ridge, H + 0.12, 2 * x, 0, run],
        [x, v, z, 2 * x, run, run],
        [-x, v, z, 0, run, run],
        C.roofTemple,
      )
    }
  })
  for (const s of [-1, 1])
    F.tri(
      [(s * w) / 2, ridge, eave],
      [(s * w) / 2, end, eave],
      [(s * w) / 2, ridge, H],
      wallOf(s),
    )
}

/**
 * The shops behind the right-hand portico, of two storeys, their upper windows over the
 * street on the hill behind them, under a roof of their own that falls to it from the
 * portico's wall.
 */
export function shops(F: Frame, L: ForumLines) {
  const { from: a, to: b, depth } = L.d.shops
  const { w, bay } = L
  const x = w / 2 + depth
  const Z = SHOPS_TOP
  const rise = depth * PITCH
  F.box(w / 2, x, a, b, -F.deep, Z, PEPERINO, null)
  for (const v of [a, b]) F.tri([w / 2, v, Z], [x, v, Z], [w / 2, v, Z + rise], PEPERINO)
  const [run, over] = [depth + 0.4, 0.4]
  tiled(F, () =>
    F.skinQuad(
      [x + over, b + 0.2, Z + 0.12 - over * PITCH, 0, run, run],
      [x + over, a - 0.2, Z + 0.12 - over * PITCH, b - a + 0.4, run, run],
      [w / 2, a - 0.2, Z + rise + 0.12, b - a + 0.4, 0, run],
      [w / 2, b + 0.2, Z + rise + 0.12, 0, 0, run],
      C.roofTemple,
    ),
  )
  for (let k = 0; k < L.shops; k++) {
    const v = a + bay * (k + 0.5)
    F.quad(
      [x + 0.04, v - 0.6, Z - 3],
      [x + 0.04, v + 0.6, Z - 3],
      [x + 0.04, v + 0.6, Z - 1.4],
      [x + 0.04, v - 0.6, Z - 1.4],
      PART.dark,
    )
  }
}

/** The founder on his horse, on its base. */
export function founder(F: Frame, L: ForumLines, face: THREE.Color) {
  const S = F.sub(0, L.d.statue)
  S.box(-1.7, 1.7, -2.9, 2.9, 0, COURT + 0.35, face)
  S.box(-1.4, 1.4, -2.6, 2.6, 0, 2.5, face)
  S.box(-1.6, 1.6, -2.8, 2.8, 2.5, 2.8, face, face, true)
  rider(S, 2.8, 1.9, PART.bronze)
}

export const forum: Build<Design & Forum> = (F, d, w, l, face) => {
  const L = forumLines(d, w, l)
  const { back, heads, row0, end, open, ridge, eave } = L
  // Between Caesar's front and Octavian's, the sides stop at the square's old edge.
  const front = !d.front.next
  const edge = front ? end : row0 + L.D
  F.box(
    -w / 2 + 0.1,
    w / 2 - 0.1,
    back + 0.1,
    edge - 0.1,
    -F.deep,
    COURT - 0.01,
    PEPERINO,
    PART.earth,
  )
  court(F, L, back, front ? row0 : row0 - 1)
  for (const s of [-1, 1]) {
    sideFloor(F, L, s, heads, edge, face)
    // Where the front stands open its roof falls outward past the ridge, and they with it.
    sideWall(F, L, s, back, open && front ? ridge : edge)
    if (open && front) sideWall(F, L, s, ridge, end, eave)
    head(F, L, s, face)
    lowerColumns(F, L, s, face)
    lowerBeams(F, L, s, face)
    upperFloor(F, L, s, heads, front ? undefined : edge)
    upper(F, L, s)
    sideRoof(F, L, s, back - 0.2, front ? (open ? ridge : end) : edge)
  }
  shopFronts(F, L)
  if (!d.shops.unfinished) shops(F, L)
  founder(F, L, face)
  if (!front) return
  frontFloor(F, L, face)
  if (!open) frontWall(F, L)
  lowerColumns(F, L, 0, face)
  lowerBeams(F, L, 0, face)
  upperFloor(F, L, 0)
  upper(F, L, 0)
  frontRoof(F, L)
}
