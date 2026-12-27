/**
 * The Porticus Liviae on the Oppian, which Augustus built where Vedius Pollio's house had
 * stood, and how it went up from 15 to 8 BCE.
 *
 * Known from three pieces of the Marble Plan, carved some two hundred years later: a walk of two
 * rows of columns inside an outer wall; along each side of it three niches, the middle one
 * square and the others half-round; a half-round apse at the south end between small recesses;
 * a stair 20 m wide down to the Clivus Suburanus; and something in the middle of the court,
 * a fountain or Livia's shrine of Concord (Platner and Ashby, Porticus Liviae, p. 423). Its
 * proportions are measured on Lanciani's drawing of those pieces (Forma Urbis, sheet 23), with
 * the four small basins by the corners of the court. One vine shaded its open walks (Pliny,
 * Natural History 14.2.3).
 *
 * Guessed: its order and every height, the roofs over the niches, the shrine's walls and altar,
 * where the vine ran, the planting, and what stood in each year.
 */
import * as THREE from 'three/webgpu'
import { Frame, type Order, PART, porticoWall } from './architecture.ts'
import { C, type Pt, STONE } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { raiseWalk, WALL_COURSES } from './walk.ts'
import { beam, hoist, lag, ringFaces, scaffold, SITE_COLOURS as SITE } from './works.ts'
import {
  clutter,
  COL,
  cubes,
  dirt,
  heap,
  pit,
  rising,
  shed,
  Site,
  stack,
  yearly,
} from './worksite.ts'

/** A niche in its outer wall: its middle along the side, how wide and deep, the columns in its mouth. */
interface Niche {
  at: number
  w: number
  deep: number
  columns: number
  round?: boolean
}

export interface Livia {
  depth: number
  h: number
  order: Order
  /** The niches of each long side; of the south end; of the north, beside the stair. */
  flanks: Niche[]
  south: Niche[]
  north: Niche[]
  /** The stair down to the street: how wide, how long, how far down. */
  descent: { w: number; l: number; fall: number }
  /** What stood in the middle: its wall, the base within it, and the round thing on that. */
  shrine: { size: Pt; base: Pt; r: number }
  /** The small basins: how far from the court's sides and ends, and how wide. */
  basins: { in: Pt; w: number }
}

interface Stage {
  /** Its outer wall, by share of each side's length, and its courses there. */
  wall: number
  courses: number
  columns: number
  beams: number
  roof: number
  stair: boolean
  shrine: 0 | 1 | 2
  court: boolean
  green: number
  seed: number
}
const DONE: Stage = {
  wall: 1,
  courses: WALL_COURSES,
  columns: 1,
  beams: 1,
  roof: 1,
  stair: true,
  shrine: 2,
  court: true,
  green: 1,
  seed: 1,
}
const NONE = {
  ...DONE,
  columns: 0,
  beams: 0,
  roof: 0,
  stair: false,
  shrine: 0,
  court: false,
  green: 0,
} as const
const STAGES: Stage[] = [
  { ...NONE, wall: 0, courses: 0 },
  { ...NONE, wall: 0.55, courses: 5 },
  { ...NONE, wall: 1, courses: 10, stair: true },
  { ...NONE, wall: 1, courses: WALL_COURSES, stair: true, columns: 0.3 },
  { ...NONE, wall: 1, courses: WALL_COURSES, stair: true, columns: 0.75, beams: 0.35 },
  {
    ...NONE,
    wall: 1,
    courses: WALL_COURSES,
    stair: true,
    columns: 1,
    beams: 0.9,
    roof: 0.4,
    shrine: 1,
  },
  { ...DONE, roof: 0.85, shrine: 1, court: false, green: 0 },
  { ...DONE, green: 0.35 },
]

const T = 0.9
const FLOOR = 0.4
const LEAF = ['#56682F', '#64753A', '#4B5B2C'].map((c) => new THREE.Color(c))
const GRAVEL = new THREE.Color('#CDC09D')
const EARTH = COL.earth
const BED = new THREE.Color('#7F8650')

/** One side's outer wall with its niches, facing the court along +v. */
function outerWall(
  S: Site,
  d: Livia,
  len: number,
  niches: Niche[],
  gate: number,
  g: Stage,
  from: 1 | -1,
  seed: number,
) {
  if (g.wall <= 0 || g.courses <= 0) return
  const top = porticoWall(d.h, d.depth)
  const c = (top - 0.14) / WALL_COURSES
  const stone = PART.tufa
  const done = g.courses >= WALL_COURSES
  const high = c * g.courses
  const reach = (u: number) =>
    (from > 0 ? len / 2 - u : u + len / 2) / len <= g.wall + 0.001
  // Between its ways and niches.
  const gaps = [
    ...niches.map((n) => [n.at - n.w / 2, n.at + n.w / 2] as Pt),
    ...(gate ? [[-gate / 2, gate / 2] as Pt] : []),
  ].sort((a, b) => a[0] - b[0])
  let u = -len / 2 - T
  for (const [k, [a, b]] of [...gaps, [len / 2 + T, 0] as Pt].entries()) {
    if (a > u + 0.2 && reach((u + a) / 2))
      rising(S, [u, a, -T, 0], 0, g.courses, WALL_COURSES, c, stone, seed + k * 11, -S.deep)
    u = b
  }
  if (gate && done) mouth(S, d, 0, gate, 6, top, stone)
  for (const [k, n] of niches.entries()) {
    if (!reach(n.at)) continue
    const lid = top - 1.5
    const z = Math.min(lid, high)
    const [p, q] = [n.at - n.w / 2, n.at + n.w / 2]
    if (n.round) {
      // A bow drawn through its mouth's ends and its depth.
      const r = ((n.w / 2) ** 2 + n.deep ** 2) / (2 * n.deep)
      const half = Math.asin(Math.min(1, n.w / 2 / r))
      const vc = r - n.deep
      const sides = 12
      S.ring(
        n.at,
        vc,
        r,
        r + T,
        -S.deep,
        z,
        sides,
        stone,
        stone,
        -Math.PI / 2 - half,
        -Math.PI / 2 + half,
      )
      if (g.roof >= 0.4)
        for (let j = 0; j < sides; j++) {
          const on = (i: number) => {
            const a = -Math.PI / 2 - half + (2 * half * i) / sides
            return [
              n.at + Math.cos(a) * (r + T + 0.3),
              Math.min(-T, vc + Math.sin(a) * (r + T + 0.3)),
              lid,
            ]
          }
          S.tri(on(j), on(j + 1), [n.at, -T, top], C.roofTemple)
        }
    } else {
      const back = -n.deep - T
      const n0 = Math.min(g.courses, Math.floor(lid / c))
      const full = Math.floor(lid / c)
      rising(
        S,
        [p - T, q + T, back, back + T],
        0,
        n0,
        full,
        c,
        stone,
        seed + k * 7,
        -S.deep,
      )
      for (const [a, b] of [
        [p - T, p],
        [q, q + T],
      ])
        rising(S, [a, b, back + T, -T], 0, n0, full, c, stone, seed + k * 5 + a, -S.deep)
      if (g.roof >= 0.4) {
        S.quad(
          [p - T - 0.3, -T, top],
          [q + T + 0.3, -T, top],
          [q + T + 0.3, back - 0.4, lid],
          [p - T - 0.3, back - 0.4, lid],
          C.roofTemple,
        )
        for (const a of [p - T, q + T])
          S.tri([a, -T, lid], [a, back, lid], [a, -T, top], stone)
      }
    }
    // Its floor, and its mouth: columns under a beam that carries the wall over.
    S.box(p, q, -n.deep, 0, -0.3, FLOOR, C.travertine)
    if (done) mouth(S, d, n.at, n.w, n.columns, top, stone)
  }
}

/** Columns across an opening in the outer wall, and the wall carried on over them. */
function mouth(
  S: Frame,
  d: Livia,
  u: number,
  w: number,
  n: number,
  top: number,
  stone: THREE.Color,
) {
  const h = d.h * 0.92
  const D = Frame.diameter(h, d.order)
  for (let k = 0; k < n; k++)
    S.column(
      u + w * ((k + 1) / (n + 1) - 0.5),
      -T / 2,
      D,
      FLOOR,
      h,
      d.order,
      STONE.travertine.face,
    )
  S.box(u - w / 2, u + w / 2, -T, 0, FLOOR + h, top - 0.14, stone, stone, true)
}

function whole(S: Site, d: Livia, w: number, l: number, face: THREE.Color, g: Stage) {
  const [U, V] = [w / 2, l / 2]
  for (const [k, u, v, turn, len, niches, gate] of [
    [0, -U, 0, Math.PI / 2, l, d.flanks, 0],
    [1, U, 0, -Math.PI / 2, l, d.flanks, 0],
    [2, 0, -V, 0, w, d.south, 0],
    [3, 0, V, Math.PI, w, d.north, d.descent.w],
  ] as [number, number, number, number, number, Niche[], number][]) {
    const Q = S.sub(u, v, turn)
    const from = k % 2 ? 1 : -1
    // The sides run a little ahead of the ends.
    const lead = (x: number) =>
      x <= 0 || x >= 1 ? x : Math.min(1, x + (k < 2 ? 0.1 : -0.1))
    outerWall(Q, d, len, niches, gate, g, from, g.seed + k * 50)
    raiseWalk(Q, {
      len,
      from,
      inA: true,
      inB: true,
      depth: d.depth,
      h: d.h,
      order: d.order,
      double: true,
      face,
      stone: PART.tufa,
      wall: 0,
      courses: 0,
      columns: lead(g.columns),
      beams: lead(g.beams),
      roof: lead(g.roof),
      seed: g.seed + k,
    })
  }
  if (g.stair) {
    const { w: sw, l: sl, fall } = d.descent
    S.steps(-sw / 2, sw / 2, V, V + sl, -fall, FLOOR, '+v', face)
    for (const s of [-1, 1])
      S.box(
        s > 0 ? sw / 2 : -sw / 2 - 1,
        s > 0 ? sw / 2 + 1 : -sw / 2,
        V,
        V + sl,
        -S.deep,
        1.1,
        PART.tufa,
        face,
      )
  }
  court(S, d, w, l, face, g)
}

/** The one vine over its trellises, down both long walks of the court: a mat of leaves with gaps. */
function vine(S: Site, U: number, V: number, green: number) {
  const step = 3.4
  const n = Math.floor((2 * V - 12) / step)
  const start = (-n * step) / 2
  for (const s of [-1, 1]) {
    const [a, b] = [
      Math.min(s * (U - 6.4), s * (U - 2)),
      Math.max(s * (U - 6.4), s * (U - 2)),
    ]
    for (let k = 0; k <= n; k++) {
      const v = start + k * step
      for (const u of [a, b]) beam(S, [u, v, 0.1], [u, v, 2.8], 0.14, SITE.timber)
      beam(S, [a - 0.3, v, 2.8], [b + 0.3, v, 2.8], 0.12, SITE.timber)
    }
    for (let j = 0; j < 4; j++) {
      const u = a + ((b - a) * j) / 3
      beam(S, [u, start, 2.88], [u, -start, 2.88], 0.09, SITE.timber)
    }
    // Leaves in clumps of uneven size and height, denser near where it was planted.
    const m = Math.round((n * step) / 1.15)
    for (let k = 0; k < m; k++)
      for (let j = 0; j < 4; j++) {
        const t = lag(k * 5 + j * 17 + s * 3)
        if (t > 0.86 * green + 0.02 || (green < 1 && k / m > green)) continue
        const r = 0.6 + lag(k + j * 9) * 0.45
        const [u, v] = [
          a + ((b - a) * (j + 0.5)) / 4 + (t - 0.4) * 0.7,
          start + (k + 0.5) * 1.15,
        ]
        S.drum(
          u,
          v,
          r,
          r * 0.35,
          2.82,
          3.05 + t * 0.35,
          6,
          LEAF[(k + j) % 3],
          LEAF[(k * 3 + j) % 3],
          t * 6,
          t * 6 + Math.PI * 2,
        )
      }
  }
}

/** The court: paths and beds, the vine over them, the corner basins and the shrine. */
function court(S: Site, d: Livia, w: number, l: number, face: THREE.Color, g: Stage) {
  const [U, V] = [w / 2 - d.depth, l / 2 - d.depth]
  if (g.court) {
    S.box(-U, U, -V, V, -S.deep, 0.12, C.travertine, BED)
    for (const [bu, bv] of d.basins.in[0] ? [d.basins.in] : [])
      for (const s of [-1, 1])
        for (const e of [-1, 1]) {
          const [u, v] = [s * (w / 2 - bu), e * (l / 2 - bv)]
          const r = d.basins.w / 4
          for (const [a, b] of [
            [r, 0],
            [-r, 0],
            [0, r],
            [0, -r],
          ]) {
            S.drum(u + a, v + b, r, r, 0, 0.62, 10, face)
            S.drum(u + a, v + b, r - 0.22, r - 0.22, 0.4, 0.635, 10, COL.water)
          }
        }
    // Gravelled walks round the court and across it, and beds with small trees between.
    for (const [u0, u1, v0, v1] of [
      [-U, U, -V, -V + 5],
      [-U, U, V - 5, V],
      [-U, -U + 7.4, -V + 5, V - 5],
      [U - 7.4, U, -V + 5, V - 5],
      [-U + 7.4, U - 7.4, -14, -10.5],
      [-U + 7.4, U - 7.4, 10.5, 14],
      [-2.4, 2.4, 14, V - 5],
      [-2.4, 2.4, -V + 5, -14],
      [-10, -8, -10.5, 10.5],
      [8, 10, -10.5, 10.5],
    ])
      S.box(u0, u1, v0, v1, 0, 0.16, GRAVEL)
    if (g.green > 0.6)
      for (const s of [-1, 1])
        for (const e of [-1, 1]) {
          for (let k = 0; k < 4; k++)
            S.tree(s * 14.6, e * (18 + k * 7), 1.5 + lag(k + s + 3 * e) * 0.5, 'plane')
          for (let k = 0; k < 6; k++)
            S.tree(s * 6.4, e * (16.6 + k * 4.4), 0.7, k % 2 ? 'cypress' : 'oak')
          // Clipped edging.
          for (const [a0, a1, b0, b1] of [
            [2.8, 16.2, 14.6, 15.2],
            [2.8, 16.2, V - 6.2, V - 5.6],
            [2.8, 3.4, 15.2, V - 6.2],
          ])
            S.box(
              s > 0 ? a0 : -a1,
              s > 0 ? a1 : -a0,
              e > 0 ? b0 : -b1,
              e > 0 ? b1 : -b0,
              0,
              0.5,
              LEAF[1],
            )
        }
    vine(S, U, V, g.green)
  }
  if (!g.shrine) return
  const [sw, sl] = d.shrine.size
  const [bw, bl] = d.shrine.base
  const M = STONE.marble.face
  const [p, q] = [sw / 2, sl / 2]
  S.box(-p - 0.6, p + 0.6, -q - 0.6, q + 0.6, -S.deep, 0.45, face)
  const h = g.shrine > 1 ? 3.6 : 1.8
  const door = 1.7
  for (const [a, b, c, e] of [
    [-p, p, -q, -q + 0.6],
    [-p, -p + 0.6, -q + 0.6, q],
    [p - 0.6, p, -q + 0.6, q],
    [-p + 0.6, -door, q - 0.6, q],
    [door, p - 0.6, q - 0.6, q],
  ]) {
    S.box(a, b, c, e, 0.45, h, M)
    if (g.shrine > 1) S.box(a - 0.14, b + 0.14, c - 0.14, e + 0.14, h, h + 0.4, M, M, true)
  }
  S.box(-bw / 2 - 0.35, bw / 2 + 0.35, -bl / 2 - 0.35, bl / 2 + 0.35, 0.45, 0.75, M)
  S.box(-bw / 2, bw / 2, -bl / 2, bl / 2, 0.75, 1.1, M)
  if (g.shrine < 2) return
  const { r } = d.shrine
  S.drum(0, 0, r + 0.15, r + 0.15, 1.1, 1.3, 18, M)
  S.drum(0, 0, r - 0.1, r - 0.1, 1.3, 2.2, 18, M, null, 0, Math.PI * 2, true)
  S.drum(0, 0, r + 0.12, r + 0.12, 2.2, 2.42, 18, M)
}

export function livia(F: Frame, d: Livia, w: number, l: number, face: THREE.Color) {
  whole(new Site(F), d, w, l, face, DONE)
}

export function liviaWorks(F: Frame, d: Livia, w: number, l: number, face: THREE.Color) {
  const [U, V] = [w / 2, l / 2]
  yearly(F, STAGES.length, (S, i) => {
    dirt(S, [-U - 1, U + 1, -V - 1, V + 1], i)
    const g = { ...STAGES[i], seed: i * 13 + 3 }
    whole(S, d, w, l, face, g)
    clutter(S, () => {
      if (i === 0) {
        // Pollio's house broken up: stumps of its walls, its rubble, and the first trenches.
        for (let k = 0; k < 22; k++) {
          const [a, b] = [(lag(k) - 0.5) * (w - 16), (lag(k + 40) - 0.5) * (l - 16)]
          const T1 = S.sub(a, b, k % 2 ? 0 : Math.PI / 2)
          if (k % 3)
            rising(
              T1,
              [-4 - lag(k) * 5, 4, -0.3, 0.3],
              0,
              1 + (k % 4),
              5,
              0.6,
              PART.tufa,
              k,
            )
          else heap(T1, 2.6 + lag(k + 7) * 2, 1.7, COL.rubble, k)
        }
        for (const s of [-1, 1]) S.box(s * U - 0.8, s * U + 0.8, -V, V, 0.05, 0.12, COL.pit)
        for (const s of [-1, 1]) S.box(-U, U, s * V - 0.8, s * V + 0.8, 0.05, 0.12, COL.pit)
      }
      const top = porticoWall(d.h, d.depth)
      if (i > 0 && i < 4) {
        const high = [0, 5, 10, 18][i] * (top / WALL_COURSES) + 1.4
        scaffold(S, ringFaces([-U, U, -V, V], -1.6, [true, true, false, true]), 0, high)
      }
      // Columns lying ready, blocks and mortar, fewer as the court fills.
      const crowd = [3, 8, 9, 10, 8, 5, 2, 0][i]
      for (let k = 0; k < crowd; k++) {
        const [a, b] = [
          (lag(k + i * 3) - 0.5) * (w - 44),
          (lag(k + 20 + i) - 0.5) * (l - 44),
        ]
        const Q = S.sub(a, b, lag(k + i) * 3)
        if (Math.abs(a) < 13 && Math.abs(b) < 14) continue
        if (k % 3 === 0) stack(Q, face, 4, 2, k + i)
        else if (k % 3 === 1)
          for (let j = 0; j < 3; j++) {
            const D = Frame.diameter(d.h, d.order)
            beam(
              Q,
              [j * D * 1.2, -d.h * 0.42, D / 2],
              [j * D * 1.2, d.h * 0.42, D / 2],
              D * 0.9,
              face,
            )
          }
        else cubes(Q, k)
      }
      if (i > 0 && i < 6) {
        pit(S.sub(-14, 30, 0.3))
        shed(S.sub(16, -31, 0.2))
        for (const [s, e] of [
          [-1, 0.4],
          [1, -0.5],
        ])
          hoist(
            S,
            {
              foot: [s * (U - d.depth - 4), e * V],
              spread: [0, 1],
              head: [s * (U - d.depth + 1.5), e * V, top + 4],
            },
            face,
            0,
            3.4,
            0.4,
          )
      }
      if (i < 6) {
        cart(S.sub(4, V - d.depth - 6, 2.8), i % 2 === 0, i)
        timbers(S.sub(-9, -26, 0.7), 7, i)
        heap(S.sub(18, 24), 3.4, 1.5, i % 2 ? EARTH : COL.chips, i)
      } else if (i === 6) heap(S.sub(12, 25), 3, 1.2, EARTH, i)
    })
  })
}
