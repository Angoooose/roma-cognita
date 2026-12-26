/**
 * Caesar's forum and its temple of Venus going up, year by year: his works from 54 to 47
 * BCE, what was still being finished when he dedicated them in 46, and the wider front
 * Octavian gave the square from 42. The finished forum is forum.ts's, and the temple
 * architecture.ts's `temple`, whose lines these follow.
 *
 * What is known of it, or argued from what is left:
 * - In 54 his friends were still buying the land (Cicero, Att. 4.16.8 in most editions), where
 *   houses and streets had stood. The Capitol's slope was dug away to make it level: "a
 *   difference in height of three to four metres over fifty metres in the northern end"
 *   (Jacobsen et al. 2021, p. 71).
 * - The core of the temple's platform is "a spared part of the hill slope cut to obtain the
 *   space for the forum, covered then by concrete", faced with tufa and marble (Zampieri 2017,
 *   p. 275, after Amici and Delfino). So something was to stand there from the first, though
 *   the temple was vowed only in 48 (Appian, BC 2.68).
 * - Two drains ran under the square's long edges, 0.6 m wide and 1 m high (p. 275).
 * - The porticoes' back walls were of travertine, but of peperino before the shops, whose
 *   rooms were divided by walls faced in small squared tufa (p. 275).
 * - At the dedication "the tabernae were not yet completed" (p. 275), nor was the temple
 *   (p. 139), nor its statue (Pliny, NH 35.156). Early in 44 Caesar was letting contracts for
 *   the forum when the Senate came to him (Nicolaus of Damascus, Life of Augustus 78).
 * - Octavian's front is of a second phase, "between 42 and 29 BC" (Zampieri, p. 138, after
 *   Delfino). He says that his father had begun the forum and almost finished it (Res Gestae 20).
 *
 * Guessed: how much stood in any year, and the order of it: the walls, then each storey, the
 * Argiletum's side leading and the front last; what the houses looked like; that the shops
 * were done by 43 and Octavian's front begun by pulling Caesar's down; how the temple stood in
 * its two years; the cranes, scaffolds and yard.
 */
import * as THREE from 'three/webgpu'
import { Frame, PART } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import {
  court,
  COURT,
  FLOOR,
  type Forum,
  type ForumLines,
  forumLines,
  frontFloor,
  frontRoof,
  frontRows,
  frontWall,
  head,
  lowerBeams,
  lowerColumns,
  nicheOf,
  PEPERINO,
  shopFronts,
  SHOPS_TOP,
  sideFloor,
  sideRoof,
  sideRows,
  sideWall,
  T,
  upper,
  upperFloor,
  wallOf,
} from './forum.ts'
import { cart, timbers } from './harbour.ts'
import { drumDown } from './sosianus.ts'
import {
  beam,
  hoist,
  lag,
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
  cubes,
  during,
  flat,
  heap,
  moulded,
  pit,
  planks,
  rising,
  shed,
  type Site,
  stack,
  yearly,
} from './worksite.ts'

/** The years of Caesar's works, 54 BCE the first; and those of finishing it, 46 the first. */
const YEARS = 8
const LATER = 17

/** What a side or the front has standing: the year each part of it is whole, 0 for 54 BCE. */
interface Part {
  /** -1 the Argiletum's side, 1 the Capitol's, 0 the front. */
  side: number
  wall: number
  floor: number
  lower: number
  upper: number
  roof: number
}
const PARTS: Part[] = [
  { side: -1, wall: 4, floor: 4, lower: 5, upper: 6, roof: 7 },
  { side: 1, wall: 4, floor: 5, lower: 6, upper: 7, roof: 8 },
  { side: 0, wall: 5, floor: 5, lower: 6, upper: 7, roof: 8 },
]
/** Courses in the height of an outer wall, and in a column's. */
const WALL = 28
const SHAFT = 12

/** Painted plaster on what is left of the houses' rooms. */
const PAINT = ['#B98570', '#CDB58A', '#DED3BE', '#97A29A'].map((c) => new THREE.Color(c))
/** Dug earth, dry, about the colour of the ground round it; and freshly cut. */
const EARTH = new THREE.Color('#C3B091')
const CUT = new THREE.Color('#A9946F')
const TILES = new THREE.Color('#B5694C')

const corners = ([u0, u1, v0, v1]: Rect): Pt[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
]

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function iulium(F: Frame, d: Forum, w: number, l: number, face: THREE.Color) {
  const L = forumLines(d, w, l)
  if (F.b.works?.finishing) return finishing(F, d, L, w, l, face)
  whole(F, L, face)
  yearly(F, YEARS, (S, i) => {
    ground(S, L, i)
    if (i < 2) houses(S, i)
    if (i > 1) {
      footings(S, L, i)
      walls(S, L, i)
      for (const p of PARTS) going(S, L, p, i, face)
      shopsRising(S, L, [0, 0, 0, 2, 4, 5, 6, 7][i])
    }
    clutter(S, () => yard(S, L, i, face))
  })
}

/** The parts already whole, each built once for the years it stands in. */
function whole(F: Frame, L: ForumLines, face: THREE.Color) {
  const { back, heads, row0, end, eave } = L
  const last = YEARS - 1
  for (const p of PARTS) {
    const s = p.side
    during(F, YEARS, p.wall, last, (S) => {
      if (!s) return frontWall(S, L)
      sideWall(S, L, s, back, end)
      head(S, L, s, face, eave)
      if (s > 0) shopFronts(S, L)
    })
    during(F, YEARS, p.floor, last, (S) =>
      s ? sideFloor(S, L, s, heads, end, face) : frontFloor(S, L, face),
    )
    during(F, YEARS, p.lower, last, (S) => {
      lowerColumns(S, L, s, face)
      lowerBeams(S, L, s, face)
      upperFloor(S, L, s)
    })
    during(F, YEARS, p.upper, last, (S) => upper(S, L, s))
    if (p.roof <= last)
      during(F, YEARS, p.roof, last, (S) => sideRoof(S, L, s, back - 0.2, row0))
  }
}

// --- the ground ----------------------------------------------------------------------------

/** How high the slope stood over the square before it was dug away: most by the Capitol. */
const slope = (u: number, v: number) =>
  4.2 * Math.min(1, smooth(22, -52, v) * (0.8 + u / 130) + smooth(10, 60, u) * 0.12)

/** The temple's core: the piece of the hill left standing, its foot and its top. */
const CORE = { u: 13.4, v0: -90, v1: -57.2, h: 4.1 }

/** The hill as it stands in year `i` of the digging, cut back in two benches from the front. */
const dug = (i: number) => (u: number, v: number) => {
  const ragged = Math.sin(u * 0.23 + i) * 1.6 + Math.sin(u * 0.61) * 0.7
  const at = (i ? -40 : -4) + ragged + (u / 38) * 5
  const left = v < at - 7 ? 9 : v < at ? 2 : 0
  const face =
    v < at - 7 ? Math.min(9, 2 + (at - 7 - v) * 1.7) : Math.min(left, (at - v) * 1.7)
  return Math.min(slope(u, v), Math.max(0, face))
}

function ground(F: Site, L: ForumLines, i: number) {
  const { w, back, row0, end, U, d } = L
  // Bare earth over the whole of it, until the porticoes' floors and the paving cover it.
  const site: Rect = [-w / 2, w / 2, back, end]
  flat(F, corners(site), 0.05, RAW.earth, EARTH)
  if (i < 2) {
    const h = dug(i)
    const step = 2
    const [n, m] = [Math.ceil(w / step), Math.ceil((30 - back) / step)]
    moulded(
      F,
      Array.from({ length: m + 1 }, (_, j) =>
        Array.from({ length: n + 1 }, (_, k) => {
          const [u, v] = [-w / 2 + (w * k) / n, back + ((30 - back) * j) / m]
          return [u, v, h(u, v), u, v, 0]
        }),
      ),
      RAW.earth,
      EARTH,
    )
    // Its sides, where it was cut along the site's edges.
    for (const s of [-1, 1])
      as(F, RAW.earth, () => {
        for (let j = 0; j < m; j++) {
          const [a, b] = [j, j + 1].map((k) => back + ((30 - back) * k) / m)
          const u = (s * w) / 2
          F.skinQuad(
            [u, a, 0, a, 0, 0],
            [u, b, 0, b, 0, 0],
            [u, b, h(u, b), b, h(u, b), 0],
            [u, a, h(u, a), a, h(u, a), 0],
            CUT,
          )
        }
      })
  }
  // What the temple's builders found standing: from 48 it is inside the temple's own works.
  if (i < 6) core(F)
  if (i < 2) return
  // The drains under the square's long edges, open and then slabbed over.
  if (i < 5)
    for (const s of [-1, 1]) {
      const u = s * (U - 3)
      const v1 = i === 2 ? (s > 0 ? 2 : back) : row0 - 4
      if (v1 <= d.heads.depth + back) continue
      const v0 = back + d.heads.depth
      const covered = i === 4 ? row0 - 12 : i === 3 ? -20 : v0
      for (const e of [-1, 1])
        ashlar(F, [u + e * 0.5 - 0.2, u + e * 0.5 + 0.2, v0, v1], 0, 0.34, 0.34, SITE.tufa)
      F.box(u - 0.3, u + 0.3, v0, v1, 0.05, 0.1, PART.dark)
      if (covered > v0)
        ashlar(F, [u - 0.62, u + 0.62, v0, covered], 0.34, 0.5, 0.5, C.travertine)
      if (i === 2)
        for (let k = 0; k < 4; k++)
          heap(F.on(u - 3, v0 + 8 + k * 10, 0), 1.6, 0.8, EARTH, k)
    }
  // The paving comes on from the temple's end, last of all.
  if (i > 5) court(F, L, back, i === 6 ? -34 : 4)
  if (i > 5) {
    const v = i === 6 ? -34 : 4
    flat(F, corners([-U + 2, U - 2, v, v + 5]), 0.16, RAW.concrete, COL.rubble)
  }
}

/** The piece of the hill spared for the temple: steep ragged sides, an uneven top, steps up. */
function core(F: Site) {
  const { u: half, v0, v1, h } = CORE
  const foot = 2.4
  const step = 1.2
  const [n, m] = [
    Math.round((2 * (half + foot)) / step),
    Math.round((v1 + foot - v0) / step),
  ]
  const at = (u: number, v: number) => {
    const ragged = Math.sin(u * 0.8 + v * 0.3) * 0.45 + Math.sin(v * 0.9 - u * 0.4) * 0.35
    const inside = Math.min(half - Math.abs(u), v1 - v) + ragged
    const top = h + Math.sin(u * 0.33 + 1) * 0.14 + Math.sin(v * 0.41) * 0.16
    return Math.max(0, Math.min(top, (inside + 1.5) * 1.9))
  }
  moulded(
    F,
    Array.from({ length: m + 1 }, (_, j) =>
      Array.from({ length: n + 1 }, (_, k) => {
        const [u, v] = [
          -half - foot + (2 * (half + foot) * k) / n,
          v0 + ((v1 + foot - v0) * j) / m,
        ]
        return [u, v, at(u, v), u, v, 0]
      }),
    ),
    RAW.earth,
    EARTH,
  )
  F.steps(half - 4, half - 1.8, v1 - 1, v1 + 5.4, 0, h, '+v', COL.rubble)
}

/** The houses bought for the ground, being pulled down: walls in stumps, painted within. */
function houses(F: Site, i: number) {
  const h = i ? dug(1) : dug(0)
  // Along two streets, which cross: from u to u, v to v, and how much of each still stands.
  const plots: [...Rect, number][] = [
    [-37, -21, 24, 46, 0.3],
    [-20.5, -9, 27, 46, 0.2],
    [-5, 11, 29, 46, 0.3],
    [11.5, 22, 23, 46, 0.15],
    [23, 37, 26, 46, 0.45],
    [-37, -24, -2, 20, 0.5],
    [-23.5, -9, 3, 21, 0.3],
    [-5, 7, 5, 24, 0.4],
    [8, 24, 0, 18, 0.55],
    [24.5, 37, 2, 21, 0.75],
    [-37, -19, -24, -8, 0.7],
    [-18, -9, -22, -9, 0.55],
    [-5, 13, -26, -9, 0.8],
    [14, 37, -23, -9, 0.75],
    [-37, -23, -46, -29, 0.95],
    [-22, -9, -44, -28, 0.8],
    [-5, 9, -45, -30, 0.95],
    [19, 37, -47, -28, 1],
    [-37, -20, -68, -51, 1],
    [21, 37, -69, -52, 0.95],
  ]
  for (const [k, [u0, u1, v0, v1, up]] of plots.entries()) {
    const stands = i ? up - 0.62 : up
    const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2]
    const z = h(u, v)
    if (i && v > -20) {
      // Its floors and the lowest course, the rest carted away.
      if (k % 3 === 1) house(F.on(u, v, 0.05), 0.12, k, (u1 - u0) / 2, (v1 - v0) / 2)
      continue
    }
    // On the hill only where it has not been dug from under them.
    if (stands <= 0 || (v < 0 && z < slope(u, v) - 0.6)) continue
    house(F.on(u, v, Math.max(0.05, z)), stands, k, (u1 - u0) / 2, (v1 - v0) / 2)
  }
}

function house(F: Site, stands: number, seed: number, a: number, b: number) {
  const t = 0.45
  const c = 0.5
  const x = -a + 2 * a * (0.35 + lag(seed + 5) * 0.2)
  const y = -b + 2 * b * (0.4 + lag(seed + 7) * 0.2)
  F.quad([-a, -b, 0.06], [a, -b, 0.06], [a, b, 0.06], [-a, b, 0.06], COL.rubble)
  const lines: Rect[] = [
    [-a, a, -b, -b + t],
    [-a, a, b - t, b],
    [-a, -a + t, -b + t, b - t],
    [a - t, a, -b + t, b - t],
    [x, x + t, -b + t, b - t],
    [-a + t, x, y, y + t],
    [x + t, a - t, y + 2, y + 2 + t],
  ]
  for (const [k, r] of lines.entries()) {
    const n = stands * 13 * (0.35 + lag(seed * 5 + k) * 0.75)
    if (n < 0.8) continue
    rising(F, r, 0, n, 13, c, (seed + k) % 5 ? SITE.tufa : PAINT[2], seed * 9 + k, -1.2)
    // The plaster still on a wall, on the side of the room.
    if (k > 3 && n > 3) {
      const col = PAINT[(seed + k) % 4]
      const z = Math.max(0.8, (n - 3.2) * c)
      if (r[1] - r[0] > 1) F.box(r[0], r[1], r[3], r[3] + 0.05, 0.06, z, col)
      else F.box(r[1], r[1] + 0.05, r[2], r[3], 0.06, z, col)
    }
  }
  clutter(F, () => {
    // Tiles stripped and stacked, rubble, and beams laid by.
    for (let k = 0; k < 3; k++) {
      const [u, v] = [
        (lag(seed + k * 3) - 0.5) * a * 1.5,
        (lag(seed + k * 5) - 0.5) * b * 1.5,
      ]
      heap(
        F.on(u, v, 0),
        1.6,
        0.7 + lag(k + seed) * 0.5,
        k % 2 ? TILES : COL.rubble,
        seed + k,
      )
    }
    for (let k = 0; k < 4; k++) {
      const u = -a + 2 + k * 0.5
      beam(
        F,
        [u, b + 1, 0.25],
        [u + 0.3, b - 5, 0.3 + lag(k + seed) * 0.8],
        0.26,
        SITE.timber,
      )
    }
  })
}

// --- the walls and porticoes ----------------------------------------------------------------

/** The beds for the walls and the colonnades: trenches, and the squared stone brought up in them. */
function footings(F: Site, L: ForumLines, i: number) {
  const { w, U, M, row0, row1, heads, end } = L
  for (const p of PARTS) {
    if (i >= p.floor) continue
    const s = p.side
    const beds: Rect[] = s
      ? [
          [s * U - 1.1, s * U + 1.1, heads, row0 + 1.1],
          [s * M - 1.1, s * M + 1.1, heads, row1 + 1.1],
        ]
      : [
          [-U + 1.1, U - 1.1, row0 - 1.1, row0 + 1.1],
          [-M + 1.1, M - 1.1, row1 - 1.1, row1 + 1.1],
        ]
    for (const [k, r] of beds.entries()) {
      flat(F, corners(r), 0.07, RAW.earth, CUT)
      const long = s ? r[3] - r[2] : r[1] - r[0]
      const done = i < 3 ? (s < 0 ? 0.45 : 0.15) : i === 3 ? (s < 0 ? 1 : 0.6) : 1
      const part: Rect = s
        ? [r[0] + 0.25, r[1] - 0.25, r[2], r[2] + long * done]
        : [r[0], r[0] + long * done, r[2] + 0.25, r[3] - 0.25]
      if (done > 0.2 || !k) ashlar(F, part, 0, i < 3 ? 0.3 : 0.62, 0.31, SITE.tufa)
    }
    // The floors' rubble packed between, before the slabs.
    if (i === p.floor - 1) {
      const r: Rect = s
        ? [s > 0 ? U + 1.1 : -w / 2 + T, s > 0 ? w / 2 - T : -U - 1.1, heads, end - T]
        : [-U + 1.1, U - 1.1, row0 + 1.1, end - T]
      flat(F, corners(r), 0.5, RAW.concrete, COL.rubble)
    }
  }
}

/** The outer walls going up in courses, their corners leading, and the blocks by the temple. */
function walls(F: Site, L: ForumLines, i: number) {
  const { w, back, heads, end, row2, near, eave, Hw } = L
  const c = Hw / WALL
  for (const p of PARTS) {
    if (i >= p.wall) continue
    const s = p.side
    const n = [3, 14, 24][i - 2] - (s ? 0 : 8) - (s > 0 ? 2 : 0)
    const from = i === 2 && s > 0 ? -10 : end
    if (n <= 0) {
      ashlar(F, [-w / 2, w / 2, row2, row2 + T], 0, c, c, C.travertine)
      continue
    }
    if (!s) {
      const g = L.U + L.d.depth / 2
      for (const [k, [a, b]] of [
        [-w / 2, -g - 1.6],
        [-g + 1.6, g - 1.6],
        [g + 1.6, w / 2],
      ].entries())
        rising(F, [a, b, row2, row2 + T], 0, n, WALL, c, C.travertine, 60 + k, -F.deep)
      continue
    }
    const [a, b] = [s * (w / 2 - T), (s * w) / 2].sort((x, y) => x - y)
    // In stretches, so that it climbs away from the blocks at its head.
    const parts = 5
    for (let k = 0; k < parts; k++) {
      const [v0, v1] = [k, k + 1].map((q) => back + ((from - back) * q) / parts)
      const m = Math.max(1, n + (1.5 - k) * (i === 2 ? 0.8 : 2.4))
      rising(F, [a, b, v0, v1], 0, m, WALL, c, wallOf(s), k * 7 + s, -F.deep)
    }
    // The block round its niche.
    const top = Math.min(eave, [1.2, 5, eave][i - 2])
    const mid = s * (w / 2 - L.d.depth / 2)
    head(F, L, s, C.travertine, Math.min(top, eave - 0.01))
    if (i < 3) flat(F, nicheOf(L, s), 0.12, RAW.concrete, COL.rubble)
    clutter(F, () => {
      const faces = ringFaces([mid - 6, mid + 6, back, heads], 1.1, [
        false,
        false,
        true,
        false,
      ])
      if (i === 3) scaffold(F, faces, 0, top + 1.8)
    })
    if (i === 2) {
      const [e, g] = [s * near * 0.6, s * near].sort((x, y) => x - y)
      planks(
        F,
        [
          [e, back + T + 0.1],
          [g, back + T + 0.1],
        ],
        0,
        1.9,
        s + 4,
      )
    }
  }
}

/** A shaft going up from its base in drums, `n` of `SHAFT`. */
function shaft(
  F: Site,
  u: number,
  v: number,
  D: number,
  h: number,
  n: number,
  col: THREE.Color,
) {
  const r = D / 2
  F.box(u - r * 1.3, u + r * 1.3, v - r * 1.3, v + r * 1.3, FLOOR, FLOOR + r * 0.45, col)
  if (n <= 0) return
  const k = Math.min(n, SHAFT - 1.4)
  const z = FLOOR + r * 0.45
  F.drum(
    u,
    v,
    r * 1.04,
    r * (1.04 - 0.16 * (k / SHAFT)),
    z,
    z + ((h - r) * k) / SHAFT,
    10,
    col,
    col,
    0,
    Math.PI * 2,
    true,
  )
}

/** A part of the porticoes in the year before each of its storeys is whole. */
function going(F: Site, L: ForumLines, p: Part, i: number, face: THREE.Color) {
  const s = p.side
  const { D, Du, d, storey } = L
  if (i >= p.floor && i < p.lower) {
    const put = (u: number, v: number, k: number) => {
      // From the temple's end, or for the front from the Argiletum's corner.
      const t = s ? (L.row0 - v) / (L.row0 - L.heads) : 0.5 - u / (2 * L.U)
      shaft(F, u, v, D, d.h, Math.round(t * 17 - 4 + lag(k * 3 + s) * 3), face)
    }
    if (s) sideRows(L, s, L.heads, L.row0, put, put)
    else frontRows(L, put, put, put)
  }
  if (i >= p.lower && i < p.upper) {
    // The upper columns, the first of them up, and blocks laid out for the rest.
    const put = (u: number, v: number, k: number) => {
      const t = s ? (L.row0 - v) / (L.row0 - L.heads) : 0.5 - u / (2 * L.U)
      const n = Math.round(t * 16 - 6 + lag(k * 5 + s) * 3)
      if (n <= 0) return
      const top = storey + (d.upper * Math.min(n, 10.4)) / 11
      F.drum(
        u,
        v,
        Du / 2,
        Du * 0.44,
        storey,
        top,
        8,
        PEPERINO,
        PEPERINO,
        0,
        Math.PI * 2,
        true,
      )
    }
    const none = () => {}
    if (s) sideRows(L, s, L.heads, L.row0, put, none)
    else frontRows(L, put, none, none)
  }
  if (i >= p.upper && i < p.roof) roofFrame(F, L, s, L.back, L.row0)
}

/** The rafters of a lean-to, from its outer wall down to its colonnade, and boards on some. */
function roofFrame(F: Site, L: ForumLines, s: number, v0: number, v1: number) {
  const { U, d, top, row0, w, lip } = L
  const c1 = d.depth - T / 2
  const at = (a: number, c: number): Pt => (s ? [s * (U + c), a] : [a, row0 + c])
  const [a0, a1] = s ? [v0 + 0.4, v1] : [-w / 2 + 1, w / 2 - 1]
  const n = Math.round((a1 - a0) / 2.2)
  const p = (a: number, c: number, dz: number) => [...at(a, c), top(c) + dz]
  for (let k = 0; k <= n; k++) {
    const a = a0 + ((a1 - a0) * k) / n
    beam(F, p(a, c1, -0.16), p(a, -lip, -0.16), 0.24, SITE.timber)
  }
  for (const c of [2.4, 5, 7.6, 10.2])
    beam(F, p(a0, c, -0.02), p(a1, c, -0.02), 0.16, SITE.timber)
  // Posts down the middle, and the first of the boards laid.
  for (let k = 0; k <= n; k += 2) {
    const a = a0 + ((a1 - a0) * k) / n
    const q = at(a, d.depth * 0.48)
    beam(F, [...q, L.storey], [...q, top(d.depth * 0.48) - 0.2], 0.24, SITE.timber)
  }
  const m = Math.round((a1 - a0) * 0.32)
  for (let k = 0; k < m; k++) {
    const [a, b] = [a0 + k, a0 + k + 0.94]
    F.quad(
      p(a, c1, 0.06),
      p(b, c1, 0.06),
      p(b, -lip, 0.06),
      p(a, -lip, 0.06),
      COL.plank[Math.floor(lag(k + s * 7) * 3)],
    )
  }
}

/**
 * The shops behind their front wall, `n` of ten parts built: the hill cut back behind them,
 * the walls between them faced in small squared tufa, then vaults of concrete.
 */
function shopsRising(F: Site, L: ForumLines, n: number) {
  const { w, d, bay } = L
  const { from, to, depth } = d.shops
  const x = w / 2 + depth
  const edge: Rect = [w / 2, x, from, to]
  flat(F, corners(edge), 0.3, RAW.earth, CUT)
  if (!n) return
  const wall = (r: Rect, h: number) => {
    if (h <= 0.2) return
    F.box(r[0], r[1], r[2], r[3], -1, h, SITE.core, SITE.core)
    as(F, RAW.reticulate, () => {
      for (const v of [r[2] - 0.02, r[3] + 0.02])
        F.skinQuad(
          [r[0], v, 0, r[0], 0, 0],
          [r[1], v, 0, r[1], 0, 0],
          [r[1], v, h, r[1], h, 0],
          [r[0], v, h, r[0], h, 0],
          PART.tufa,
        )
    })
  }
  for (let k = 0; k <= L.shops; k++) {
    const v = Math.min(from + bay * k, to - 0.3)
    // The far end, by the temple, leads.
    const h = Math.min(SHOPS_TOP, (n / 10) * SHOPS_TOP * (1.35 - (0.7 * k) / L.shops))
    wall([w / 2, x, v - 0.3, v + 0.3], h)
    // The wall behind, holding up the hill, a course ahead of them.
    if (k < L.shops)
      F.box(
        x - 0.7,
        x,
        v + 0.3,
        v + bay - 0.3,
        -F.deep,
        Math.min(SHOPS_TOP, h + 1),
        SITE.core,
        SITE.core,
      )
    // The lower rooms closed over at half their height, on boards at first.
    const mid = 6.4
    if (k < L.shops && h > mid) {
      const laid = h > mid + 1.6
      const [a, b] = [v + 0.3, v + bay - 0.3]
      F.box(w / 2, x - 0.7, a, b, mid - 0.4, mid, laid ? COL.concrete : COL.plank[k % 3])
    }
  }
}

// --- the men at work ------------------------------------------------------------------------

function yard(F: Site, L: ForumLines, i: number, face: THREE.Color) {
  const { U, D, w, row0, row2, end, back, Hw, storey, H } = L
  // The digging: carts at its foot, and the spoil waiting for them.
  if (i < 2) {
    const v = i ? -34 : 3
    for (let k = 0; k < (i ? 9 : 4); k++) {
      cart(
        F.sub(-32 + k * (i ? 7.6 : 13), v + 3 + lag(k) * 5, (lag(k * 3) - 0.5) * 1.2),
        k % 3 !== 0,
        k,
      )
      heap(F.sub(-34 + k * (i ? 7.6 : 13), v + 1 + lag(k + 9) * 2), 2.2, 1.1, EARTH, k + 1)
    }
    if (i) {
      heap(F.sub(-22, 8), 4, 2, COL.rubble, 4)
      heap(F.sub(-13, 14), 3.4, 1.7, TILES, 5)
      heap(F.sub(28, 28), 3.8, 1.8, COL.rubble, 9)
      heap(F.sub(25, -2), 4.6, 2.2, EARTH, 10)
      heap(F.sub(-4, -8), 4.2, 2, EARTH, 11)
      stack(F.sub(-6, 36), C.travertine, 4, 2, 2)
      stack(F.sub(2, 36), SITE.tufa, 4, 3, 5)
      for (let k = 0; k < 7; k++)
        cart(
          F.sub(9 + Math.sin(k * 1.3) * 2.5, -22 + k * 9, 0.15 - (k % 2) * 3),
          k % 2 > 0,
          k + 20,
        )
      heap(F.sub(18, 20), 4.4, 2.1, COL.rubble, 6)
      timbers(F.sub(4, 18, 0.2), 7, 3)
      timbers(F.sub(8, 12, 0.1), 7, 4)
      shed(F.sub(-24, 30))
    }
    return
  }
  // Lime, sand and rubble for the concrete; the masons' sheds.
  const busy = i < 7
  if (busy) {
    pit(F.sub(-12, 24))
    heap(F.sub(-1, 24), 2.6, 1.4, COL.pozzolana, 7)
    heap(F.sub(6, 25), 2.6, 1.3, COL.rubble, 8)
    shed(F.sub(16, 26))
    if (i > 2) cubes(F.sub(20, 6), 5)
  } else heap(F.sub(15, 24), 2, 1, COL.chips, 7)
  shed(F.sub(-17, 13, Math.PI / 2))
  // Squared stone for the walls, marble for the columns, from the front in to the middle.
  const rows: [number, number, THREE.Color, number][] =
    i < 5
      ? [
          [-14, -4, C.travertine, 4],
          [-14, -9, C.travertine, 4],
          [14, -5, PEPERINO, 4],
          [14, -10, PEPERINO, 3],
          [-13, -26, C.travertine, 3],
          [13, -24, PEPERINO, 3],
        ]
      : [
          [-14, 6, face, 3],
          [14, 10, PEPERINO, 3],
          [14, 15, face, 3],
        ]
  for (const [k, [u, v, col, n]] of rows.entries())
    stack(
      F.sub(u, v, (lag(k) - 0.5) * 0.08),
      col,
      n,
      1 + Math.floor(lag(k * 3 + i) * 3),
      k + i,
    )
  if (i > 2 && i < 7) {
    const v = i > 5 ? 10 : -14
    // Drums on the ground, stood up to be dressed, and capitals roughed out.
    for (let k = 0; k < 12; k++) {
      const G = F.sub(-7 + (k % 4) * 2.3, v + Math.floor(k / 4) * 3)
      if (k % 5 === 1) drumDown(G, D * 0.52, 1.9, face)
      else if (k % 3 === 0) G.box(-D * 0.6, D * 0.6, -D * 0.6, D * 0.6, 0, D * 1.1, face)
      else G.drum(0, 0, D * 0.52, D * 0.52, 0, 1.3, 12, face, face, 0, Math.PI * 2, true)
    }
    heap(F.sub(5, v + 3), 1.6, 0.5, COL.chips, 3)
  }
  if (i > 4) {
    timbers(F.sub(-6, 18, 1.5), 9, i)
    timbers(F.sub(6, 18.4, 1.6), 9, i + 2)
  }
  if (i === 7)
    // Slabs for the square.
    for (let k = 0; k < 6; k++)
      F.box(-11 + k * 4, -8.6 + k * 4, 11, 12.6, 0, 0.35 + (k % 3) * 0.2, C.travertine)
  cart(F.sub(-3, 29, 0.6), true, i)
  cart(F.sub(11, -16, -0.9), i % 2 > 0, i + 4)
  // Poles outside the walls while they go up; before the colonnades after.
  if (i > 2 && i < 6)
    scaffold(
      F,
      ringFaces([-w / 2, w / 2, back, end], 1.2, [false, i < 5, true, false]),
      0,
      i === 3 ? Hw * 0.62 : H + 1,
    )
  const before = (s: number, v0: number, v1: number, top: number) => {
    const u = s * (U - 2.3)
    scaffold(F, [{ a: [u, v0], b: [u, v1], inward: [s, 0], reach: 1.2 }], COURT, top)
  }
  const across = (u0: number, u1: number, top: number) =>
    scaffold(
      F,
      [{ a: [u0, row0 - 2.3], b: [u1, row0 - 2.3], inward: [0, 1], reach: 1.2 }],
      COURT,
      top,
    )
  if (i === 4) before(-1, -56, -16, storey + 0.5)
  if (i === 5) {
    before(-1, -58, -10, H - 1)
    before(1, -56, -20, storey + 0.5)
  }
  if (i === 6) {
    before(1, -56, 0, H - 1)
    across(-U + 3, 4, H - 1)
  }
  if (i === 7) across(-4, U - 3, H + 0.6)
  // The cranes.
  const crane = (
    u: number,
    v: number,
    to: Pt,
    top: number,
    col: THREE.Color,
    hang: number,
  ) =>
    hoist(
      F,
      {
        foot: [u, v],
        spread: Math.abs(to[0] - u) > Math.abs(to[1] - v) ? [0, 1] : [1, 0],
        head: [to[0], to[1], top],
      },
      col,
      0,
      hang,
      0.4,
    )
  const g = w / 2 - 1
  if (i === 2) {
    crane(-28, -40, [-g + 2, -40], 9, C.travertine, 4)
    crane(26, -46, [g - 2, -48], 9, PEPERINO, 4)
  }
  if (i === 3) {
    crane(-24, -28, [-g + 1, -30], Hw + 1, C.travertine, 5)
    crane(24, -30, [g - 1, -32], Hw, PEPERINO, 6)
    crane(8, row2 - 9, [10, row2], 11, C.travertine, 5)
  }
  if (i === 4) {
    crane(-14, 4, [-U + 0.5, 3], storey + 3.5, face, 4)
    crane(24, 6, [g - 1, 4], Hw + 3, PEPERINO, 6)
    crane(-12, row2 - 10, [-14, row2], Hw + 1, C.travertine, 4)
  }
  if (i === 5) {
    crane(-13, 0, [-U + 0.5, -2], H + 2, PEPERINO, 6)
    crane(13, -12, [U - 0.5, -13], storey + 3.5, face, 5)
  }
  if (i === 6) {
    crane(13, 2, [U - 0.5, 1], H + 2, PEPERINO, 5)
    crane(0, row0 - 11, [-2, row0 - 0.5], H + 1, PEPERINO, 5)
  }
  if (i === 7) crane(9, row0 - 11, [10, row0 - 0.4], H + 3, SITE.timber, 4)
}

// --- after the dedication -------------------------------------------------------------------

/** The shops finished, then Caesar's front taken down and Octavian's put up, 46 BCE the first. */
function finishing(
  F: Frame,
  d: Forum,
  L: ForumLines,
  w: number,
  l: number,
  face: THREE.Color,
) {
  const N = forumLines(d, w, l, d.front.next ?? d.front.rows)
  yearly(F, LATER, (S, i) => {
    if (i < 3) {
      shopsRising(S, L, [8, 9, 10][i])
      clutter(S, () => shopYard(S, L, i))
    } else if (i > 3 && d.front.next) front(S, L, N, i - 4, face)
  })
  if (!d.front.next) return
  // What of Octavian's front is whole, `a` years after the shops were done.
  const from = (a: number, build: (S: Site) => void) =>
    during(F, LATER, a + 4, LATER - 1, build)
  const { row0: old, D } = L
  const v0 = old + D
  from(1, (S) => {
    court(S, L, old - 1, old + D)
    S.box(
      -w / 2 + 0.1,
      w / 2 - 0.1,
      L.row0 + D - 0.2,
      N.end - 0.1,
      -S.deep,
      0.03,
      PEPERINO,
      EARTH,
    )
  })
  from(5, (S) => {
    for (const s of [-1, 1]) {
      sideWall(S, N, s, v0, N.ridge)
      sideWall(S, N, s, N.ridge, N.end, N.eave)
      sideFloor(S, N, s, v0, N.end, face)
    }
  })
  from(6, (S) => frontFloor(S, N, face))
  from(8, (S) => {
    for (const side of [-1, 1]) {
      lowerColumns(S, N, side, face, old + d.spacing, N.row0)
      lowerBeams(S, N, side, face, v0, N.row0)
      upperFloor(S, N, side, v0)
    }
    lowerColumns(S, N, 0, face)
    lowerBeams(S, N, 0, face)
    upperFloor(S, N, 0)
  })
  from(10, (S) => {
    for (const side of [-1, 1]) upper(S, N, side, old + d.spacing, N.row0)
    upper(S, N, 0)
  })
  from(11, (S) => {
    for (const s of [-1, 1]) sideRoof(S, N, s, v0, N.ridge)
  })
  from(12, (S) => {
    frontRoof(S, N)
    court(S, N, v0, N.row0)
  })
}

/** Behind the shops, on the street over them, and at the foot of the portico: the last stone. */
function shopYard(F: Site, L: ForumLines, i: number) {
  const { w, d } = L
  const x = w / 2 + d.shops.depth
  const v = [-30, 0, 26][i]
  scaffold(
    F,
    [{ a: [x + 1, v - 14], b: [x + 1, v + 14], inward: [-1, 0], reach: 0.9 }],
    0,
    SHOPS_TOP + 1.2,
  )
  // Marble, sheds and carts left in the square.
  const n = 3 - i
  for (let k = 0; k < n; k++)
    stack(F.sub(18, 14 - k * 5, 0.05), PEPERINO, 3, 2 - (k % 2), k + i)
  shed(F.sub(18, 22, -Math.PI / 2))
  heap(F.sub(13, 22), 1.8, 0.9, COL.pozzolana, i)
  cart(F.sub(14, 9, 0.7), i < 2, i)
}

/** Octavian's front, `i` years after 42: what is only begun, and the men at it. */
function front(F: Site, L: ForumLines, N: ForumLines, i: number, face: THREE.Color) {
  const { w, U, D, d, row0, row1, row2 } = L
  const c = N.Hw / WALL
  if (!i) {
    // Caesar's front coming down: its wall in steps, some columns still up, the rest lying.
    const wall: Rect = [-w / 2, w / 2, row2, row2 + T]
    rising(F, wall, 0, 12, WALL, c, C.travertine, 5, -F.deep)
    for (const s of [-1, 1]) sideWall(F, L, s, row0 + D, row2, N.Hw * 0.55)
    F.box(-w / 2 + T, w / 2 - T, row0 - 0.9, row2, 0, FLOOR, face)
    frontRows(
      L,
      (u, v, k) => shaft(F, u, v, D, d.h, Math.round((u / U) * 9 + 4 + lag(k) * 3), face),
      (u, v, k) =>
        shaft(F, u, v, D, d.h, Math.round((u / U) * 9 + 3 + lag(k * 3) * 3), face),
      () => {},
    )
    clutter(F, () => {
      for (let k = 0; k < 9; k++)
        drumDown(
          F.sub(-20 + k * 3.4, row0 - 5 - (k % 3) * 2, lag(k) * 0.6),
          D * 0.5,
          2,
          face,
        )
      stack(F.sub(12, row0 - 9), C.travertine, 4, 2, 3)
      stack(F.sub(-12, row1 - 18), PEPERINO, 4, 2, 4)
      cart(F.sub(4, row0 - 14, 1), true, 2)
      hoist(
        F,
        { foot: [6, row0 - 9], spread: [1, 0], head: [6, row0 - 0.3, L.storey + 3] },
        face,
        0,
        4,
      )
    })
    return
  }
  const v0 = row0 + D
  if (i < 5) {
    // The square's new end levelled; beds for the walls and columns, then the walls.
    const beds: Rect[] = [
      [-U, U, N.row0 - 1.1, N.row0 + 1.1],
      [-N.M, N.M, N.row1 - 1.1, N.row1 + 1.1],
      [-w / 2, w / 2, N.row2 - 1.1, N.end],
    ]
    for (const [k, r] of beds.entries()) {
      flat(F, corners(r), 0.06, RAW.earth, CUT)
      const share = Math.min(1, (i - 0.4 - k * 0.3) / 2.6)
      if (share > 0)
        ashlar(
          F,
          [r[0], r[0] + (r[1] - r[0]) * share, r[2] + 0.2, r[3] - 0.2],
          0,
          i > 3 ? 0.6 : 0.32,
          0.32,
          SITE.tufa,
        )
    }
    const n = [0, 2, 10, 20, 26][i]
    for (const s of [-1, 1]) {
      const [a, b] = [s * (w / 2 - T), (s * w) / 2].sort((x, y) => x - y)
      rising(
        F,
        [a, b, v0, N.end],
        0,
        n + (s < 0 ? 2 : 0),
        WALL,
        c,
        wallOf(s),
        i + s,
        -F.deep,
      )
    }
  }
  if (i > 5 && i < 8)
    for (const side of [-1, 1, 0]) {
      const put = (u: number, v: number, k: number) =>
        shaft(
          F,
          u,
          v,
          D,
          d.h,
          (i - 6) * 6 + Math.round((0.5 - u / w) * 6 + lag(k) * 3),
          face,
        )
      if (side) sideRows(N, side, row0 + d.spacing, N.row0, put, put)
      else frontRows(N, put, put, put)
    }
  if (i > 9 && i < 12) {
    for (const s of [-1, 1]) if (i === 10) roofFrame(F, N, s, v0, N.ridge)
    const n = 26
    for (let k = 0; k <= n; k++) {
      const u = -w / 2 + 1 + ((w - 2) * k) / n
      for (const v of [N.row0 - N.lip, N.end])
        beam(F, [u, N.ridge, N.H - 0.2], [u, v, N.eave], 0.22, SITE.timber)
      beam(F, [u, N.ridge, N.storey], [u, N.ridge, N.H - 0.3], 0.22, SITE.timber)
    }
    beam(F, [-w / 2, N.ridge, N.H - 0.2], [w / 2, N.ridge, N.H - 0.2], 0.28, SITE.timber)
  }
  clutter(F, () => {
    const v = row0 + 5
    if (i < 12) {
      stack(F.sub(-13, v), i < 6 ? C.travertine : face, 4, 2, i)
      stack(F.sub(-13, v + 5), i < 5 ? PEPERINO : face, 3, 1 + (i % 2), i + 3)
      shed(F.sub(15, v + 1, -Math.PI / 2))
      heap(F.sub(8, v), 2, 1, i < 6 ? COL.pozzolana : COL.chips, i)
      cart(F.sub(2, v + 7, 0.8), i % 2 > 0, i)
      if (i > 4 && i < 9)
        for (let k = 0; k < 5; k++)
          drumDown(F.sub(-4 + k * 1.5, v + 1.5, 1.5), D * 0.5, 2, face)
      if (i > 7) timbers(F.sub(-3, v + 2, 1.5), 9, i)
      const tall = i < 5 ? 6 + i * 2.4 : i < 9 ? N.storey + 3 : N.H + 3
      const at = i < 5 ? [-w / 2 + 6, N.row1] : [((i * 11) % 34) - 17, N.row0]
      hoist(
        F,
        {
          foot: [at[0] - (i < 5 ? -9 : 1), at[1] - (i < 5 ? 0 : 9)],
          spread: i < 5 ? [0, 1] : [1, 0],
          head: [at[0] + (i < 5 ? -4.6 : 0), at[1] - 0.4, tall],
        },
        i < 5 ? C.travertine : face,
        0,
        4,
      )
    }
    if (i > 2 && i < 12)
      scaffold(
        F,
        ringFaces([-w / 2, w / 2, v0, N.end], 1.2, [false, true, i > 5, false]),
        0,
        i < 5 ? 2 + (N.Hw * [0, 2, 10, 20, 26][i]) / WALL : i < 9 ? N.storey + 1 : N.H + 1,
      )
  })
}

// --- the temple -----------------------------------------------------------------------------

export interface Genetrix {
  podium: number
  column: number
  front: number
  flank: number
  platform: number
  platformH: number
}

/** The columns' rows back from the front, and what of each is up in 47, in courses of `HIGH`. */
const HIGH = 24
const UP = [7, 14, 20, 24, 24, 24, 24, 24]

/** Venus's temple: vowed in 48, dedicated in 46 "in the haste to dedicate", and unfinished. */
export function genetrix(F: Frame, d: Genetrix, w: number, l: number, face: THREE.Color) {
  const { podium: P, column: H } = d
  const D = Math.min(Frame.diameter(H, 'corinthian'), w / (d.front * 1.9))
  const margin = D * 0.85
  const [half, back, front] = [w / 2, -l / 2, l / 2]
  const brow = front - d.platform
  const v0 = brow - margin
  const iw = w - 2 * margin
  const s = iw / (d.front - 1)
  const gap = (v0 - back - margin) / d.flank
  const side = (iw - s * 0.9) / 2
  const door = v0 - Math.max(2 * gap, (v0 - back - margin) * 0.3, D * 1.2)
  const rear = back + 0.3
  const U = Array.from({ length: d.front }, (_, k) => -iw / 2 + s * k)
  const V = Array.from({ length: d.flank }, (_, j) => v0 - gap * j)
  if (F.b.works?.finishing) {
    // Whole, but for the last of the carving: a scaffold moved along it.
    yearly(F, 3, (S, i) =>
      clutter(S, () => {
        const top = P + H + 4
        const e = i === 1 ? 1 : -1
        if (!i)
          scaffold(
            S,
            [
              {
                a: [-half, brow + 0.9],
                b: [half, brow + 0.9],
                inward: [0, -1],
                reach: 0.9,
              },
            ],
            d.platformH,
            top + 1,
          )
        const [a, b] = i ? [V[4], v0] : [back + 1, V[3]]
        const u = e * (half + 0.8)
        scaffold(S, [{ a: [u, a], b: [u, b], inward: [-e, 0], reach: 0.8 }], 0, top)
        for (let k = 0; k < 3 - i; k++)
          stack(S.sub(-8 + k * 8, front + 5), face, 3, 2 - (k % 2), k + i)
        heap(S.sub(6, front + 9), 1.7, 0.6, COL.chips, i)
        shed(S.sub(-12, front + 10))
      }),
    )
    return
  }
  yearly(F, 2, (S, i) => {
    const c = P / 9
    // The spared hill, and the concrete cast over it behind walls of tufa.
    const fill = i ? P : P * 0.72
    const thick = 1.7
    const rings: [Rect, number][] = [
      [[-half, half, back, back + thick], 9],
      [[-half, -half + thick, back + thick, brow], 7.5],
      [[half - thick, half, back + thick, brow], 6.5],
      [[-half + thick, half - thick, brow - thick, brow], 5],
    ]
    if (i) {
      ashlar(S, [-half, half, back, brow], -S.deep, P, c, SITE.tufa, false)
      ashlar(S, [-half, half, brow, front], -S.deep, d.platformH, c, SITE.tufa)
      S.steps(
        -w * 0.3,
        w * 0.3,
        brow,
        brow + Frame.flight(P - d.platformH),
        d.platformH,
        P,
        '+v',
        face,
      )
      flat(S, corners([-half, half, back, brow]), P, RAW.concrete, COL.concrete)
      S.paved(-half, half, back, door, P + 0.02, C.travertine)
      // Marble on its flanks, from the back forwards.
      for (const e of [-1, 1])
        S.box(
          e > 0 ? half : -half - 0.12,
          e > 0 ? half + 0.12 : -half,
          back,
          e > 0 ? 2 : -6,
          0,
          P,
          face,
        )
    } else {
      for (const [k, [r, n]] of rings.entries())
        rising(S, r, 0, n, 9, c, SITE.tufa, k * 5 + 2, -S.deep)
      const inner = half - thick
      const cast: [number, number, number][] = [
        [back + thick, -8, fill],
        [-8, 1, fill - 0.7],
      ]
      for (const [k, [a, b, z]] of cast.entries()) {
        S.box(-inner, inner, a, b, 0, z - 0.02, COL.concrete, null)
        flat(S, corners([-inner, inner, a, b]), z, RAW.concrete, COL.concrete)
        planks(
          S,
          [
            [-inner, b],
            [inner, b],
          ],
          z - 0.9,
          z + 0.15,
          k,
        )
      }
      // Still bare earth at its front.
      S.box(-inner + 1, inner - 1, 1, brow - thick - 2, 0, 2.55, EARTH, null)
      flat(S, corners([-inner + 1, inner - 1, 1, brow - thick - 2]), 2.56, RAW.earth, EARTH)
      for (const [k, u] of [-9, 0, 9].entries())
        heap(S.on(u, 4, 2.55), 1.9, 0.8, COL.rubble, k)
      // Tufa footings for the cella, up through the concrete.
      const f: Rect[] = [
        [-side, side, rear, rear + 1.6],
        [-side, -side + 1.6, rear, 0],
        [side - 1.6, side, rear, 0],
      ]
      for (const r of f) ashlar(S, r, fill - 0.8, fill + 0.55, c, SITE.tufa)
      ashlar(S, [-half, half, brow, front], -S.deep, c, c, SITE.tufa)
    }
    if (i) {
      const wall = 1.3
      const at = H / HIGH
      const lines: [Rect, number][] = [
        [[-iw / 2 - D * 0.42, iw / 2 + D * 0.42, rear, rear + wall], 23],
        [[-side, -side + wall, rear + wall, door], 20],
        [[side - wall, side, rear + wall, door], 18.5],
        [[-side + wall, -3, door - wall, door], 16],
        [[3, side - wall, door - wall, door], 15],
      ]
      for (const [k, [r, n]] of lines.entries())
        rising(S, r, P, n, HIGH, at, face, k * 7 + 1)
      S.drum(
        0,
        rear,
        side * 0.56,
        side * 0.56,
        -S.deep,
        P + at * 21,
        12,
        face,
        face,
        Math.PI,
        Math.PI * 2,
      )
      for (const [j, v] of V.entries())
        for (const [k, u] of U.entries()) {
          if (j && k && k < U.length - 1) continue
          // The front row leads from its corners.
          const n = j
            ? UP[j] + (k ? -2 : 0)
            : UP[0] + Math.round(Math.abs(k - 3.5) * 2.4) - 4
          if (n >= HIGH - 1) {
            S.b.fluted = true
            S.column(u, v, D, P, H, 'corinthian', face)
            S.b.fluted = false
            continue
          }
          const r = D / 2
          S.box(u - r * 1.3, u + r * 1.3, v - r * 1.3, v + r * 1.3, P, P + r * 0.4, face)
          for (let q = 0; q < n; q += 3) {
            const [a, b] = [q * at, Math.min(n, q + 3) * at]
            const size = (z: number) => r * 1.03 * (1 - (0.16 * z) / H)
            S.drum(
              u,
              v,
              size(a),
              size(b),
              P + r * 0.4 + a,
              P + r * 0.4 + b - 0.05,
              14,
              face,
              face,
              0,
              Math.PI * 2,
              true,
            )
          }
        }
      // The first of the architrave, on the flanks' back columns.
      for (const e of [-1, 1])
        S.box(
          e * U[7] - D * 0.55,
          e * U[7] + D * 0.55,
          rear,
          e < 0 ? V[3] + D * 0.5 : V[4] + D * 0.5,
          P + H,
          P + H + 1.1,
          face,
          face,
          true,
        )
    }
    clutter(S, () => {
      const top = i ? P + H : P
      if (i) {
        scaffold(
          S,
          ringFaces([-side, side, rear, door], 1.2, [true, true, true, false]),
          P,
          P + H * 0.95,
        )
        scaffold(
          S,
          ringFaces([-half, half, back + 12, front - 8], 1.1, [true, true, false, false]),
          0,
          P + H + 2,
        )
      }
      // Two cranes at once, for the haste.
      hoist(
        S,
        {
          foot: [i ? half + 6 : half + 5, i ? 4 : -2],
          spread: [0, 1],
          head: [half - 2.5, i ? 3 : -2, top + 4.5],
        },
        i ? face : SITE.tufa,
        0,
        i ? 4 : 3,
      )
      hoist(
        S,
        {
          foot: [i ? -5 : -6, front + (i ? 4 : 6)],
          spread: [1, 0],
          head: [-5, v0 - (i ? 0 : 1), top + (i ? 3 : 4)],
        },
        i ? face : SITE.tufa,
        0,
        i ? 7 : 3.4,
      )
      // A ramp of boards up to the floor.
      const [a, b, far] = [7, 10.4, front + 11]
      const floor = i ? P : fill
      const from = i ? brow : 1
      for (let k = 0; k < 16; k++) {
        const p = (t: number) => [from + (far - from) * t, floor * (1 - t) + 0.12]
        const [[y0, z0], [y1, z1]] = [p(k / 16), p((k + 0.95) / 16)]
        S.quad([a, y0, z0], [b, y0, z0], [b, y1, z1], [a, y1, z1], COL.plank[k % 3])
      }
      for (const u of [a, b]) beam(S, [u, from, floor], [u, far, 0], 0.24, SITE.timber)
      for (let k = 0; k < 6; k++) {
        const G = S.sub(-13 + k * 2.4, front + 12 + (k % 2) * 2.6)
        if (k % 3 === 1) drumDown(G, D / 2, 1.7, face)
        else G.drum(0, 0, D / 2, D / 2, 0, 1.7, 14, face, face, 0, Math.PI * 2, true)
      }
      stack(S.sub(-13, front + 7), i ? face : SITE.tufa, 4, 2, i)
      stack(S.sub(13.5, front + 14), i ? face : SITE.tufa, 3, 2, i + 5)
    })
  })
}
