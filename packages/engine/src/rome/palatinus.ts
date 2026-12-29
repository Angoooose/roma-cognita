/**
 * Octavian's temple of Apollo on the Palatine going up, year by year from 35 to 29 BCE. It
 * was begun after his victory of September 36 and dedicated on 9 October 28; the year 36 is
 * left to the house it displaced.
 *
 * What it was built of, and how, is read from its ruin (Zink, JRA 25, 2012, pp. 388–402):
 * - "massive ashlar walls supported all load-bearing parts (columns and walls), while the
 *   spaces in between were filled with opus caementicium" (p. 389). So the walls go up first,
 *   a pier under each column of the front, and the concrete is cast between them in lifts.
 * - Three vaulted tunnels lie in the podium under the cella (pp. 395–397, figs. 6–7), drawn
 *   where his plan has them, on the centering they were turned over.
 * - The columns' lines and spacing, how thick they are, and where the cella's walls stand are
 *   his (fig. 6); "constructed of solid blocks of white Luna marble" (Platner and Ashby,
 *   p. 17), so half-columns and walls are coursed up together.
 * Its square, filled in behind great walls while it went up, and the portico round it are
 * danaids.ts's.
 *
 * Guessed: how much stood in each year, and in what order; the plan of the buried house's
 * rooms; that the portico went up beside the temple, from one corner round; and the yard, its
 * scaffolds, cranes and ramps. The map's ground cannot be dug, so the foundations, almost ten
 * metres deep, are drawn only from its level up.
 */
import * as THREE from 'three/webgpu'
import { Frame, PART, pediment } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { APOLLO_YEARS, FILL_AT } from './danaids.ts'
import { covering, drumDown, shaft } from './sosianus.ts'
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
  block,
  clutter,
  COL,
  cubes,
  flat,
  heap,
  moulded,
  pit,
  planks,
  rising,
  shed,
  Site,
  stack,
  yearly,
} from './worksite.ts'

export interface Palatinus {
  podium: number
  column: number
  diameter: number
  front: number
  margin: number
  brow: number
  middle: number
  porch: number
  porchGap: number
  flight: number
  stairWidth: number
  /** How far its square stands over the ground its foundations were laid on, metres. */
  rise: number
}

/** How deep the yard before it is, metres. */
const YARD = 30
/** Courses in the height of a column, and of the podium. */
const [HIGH, LOW] = [24, 6]
/** Rows of columns along its flanks, porch and cella together. */
const ALONG = 10
const WALL = 1
const THICK = 2.4
const PITCH = 2 / 9
const TUFA = SITE.tufa
const TRAVERTINE = C.travertine
/** The concrete of its vaults, its stones chunks of yellow tufa (Zink, p. 392). */
const YELLOW = new THREE.Color('#CDB37E')
/** What stands in each year, 35 BCE the first: courses, or shares of a length. */
const YEAR = {
  /** Courses of the podium's walls, and the height of the concrete between them. */
  podium: [1, 4.5, 6, 6, 6, 6, 6],
  fill: [0, 1.7, 3.5, 3.5, 3.5, 3.5, 3.5],
  cella: [0, 0, 2, 11, 20, 24, 24],
  /** Courses of the porch's columns, its front row first. */
  porch: [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 3, 7],
    [11, 19, 24],
    [24, 24, 24],
    [24, 24, 24],
  ],
}

interface Lines {
  P: number
  H: number
  D: number
  half: number
  back: number
  front: number
  /** The podium's front edge, at the head of the steps. */
  brow: number
  /** Half the width of the steps between their cheeks. */
  stair: number
  U: number[]
  V: number[]
  side: number
  door: number
  rear: number
  marble: THREE.Color
}

const corners = ([u0, u1, v0, v1]: Rect): Pt[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
]

export function palatinus(
  F: Frame,
  d: Palatinus,
  w: number,
  l: number,
  marble: THREE.Color,
) {
  const [half, back, front] = [w / 2, -l / 2, l / 2]
  const side = half - d.margin
  const brow = front - d.flight
  const bay = (2 * side - d.middle) / (d.front - 2)
  const U = Array.from({ length: d.front }, (_, i) =>
    i < d.front / 2 ? -side + bay * i : side - bay * (d.front - 1 - i),
  )
  const v0 = brow - d.brow
  const rear = back + d.margin
  const door = v0 - d.porchGap * d.porch
  const V = Array.from({ length: ALONG }, (_, j) =>
    j <= d.porch
      ? v0 - d.porchGap * j
      : door - ((door - rear) * (j - d.porch)) / (ALONG - 1 - d.porch),
  )
  const cheek = Math.min(1.6, w * 0.07)
  const L: Lines = {
    P: d.podium,
    H: d.column,
    D: d.diameter,
    half,
    back,
    front,
    brow,
    stair: (w * d.stairWidth) / 2 - cheek,
    U,
    V,
    side,
    door,
    rear,
    marble,
  }
  yearly(F, APOLLO_YEARS, (S0, i) => {
    // It rises with the fill of the terrace round it (danaids.ts).
    const down = d.rise * (1 - FILL_AT[i])
    const S = down ? new Site(S0, S0.up - down) : S0
    if (down) S.deep = S0.deep - down
    base(S, L, i)
    cella(S, L, i)
    porch(S, L, i)
    crown(S, L, i)
    const Q = S.sub(0, front + YARD / 2)
    clutter(S, () => yard(S, Q, L, i))
    S.b.fluted = false
  })
}

/** A barrel vault cast over a tunnel, seen from above, its ends walled. */
function tunnel(F: Site, [u0, u1, v0, v1]: Rect, foot: number, crown: number) {
  const across = u1 - u0 < v1 - v0
  const [c0, c1, a0, a1] = across ? [u0, u1, v0, v1] : [v0, v1, u0, u1]
  const [m, r] = [(c0 + c1) / 2, (c1 - c0) / 2]
  const K = 9
  const n = Math.max(2, Math.round((a1 - a0) / 1.1))
  const at = (k: number, a: number) => {
    const t = Math.PI * (1 - k / K)
    const [c, z] = [m + Math.cos(t) * r, foot + Math.sin(t) * (crown - foot)]
    return across ? [c, a, z] : [a, c, z]
  }
  const rows = Array.from({ length: n + 1 }, (_, j) =>
    Array.from({ length: K + 1 }, (_, k) => {
      const p = at(k, a0 + ((a1 - a0) * j) / n)
      return [...p, p[0], p[1], 0]
    }),
  )
  moulded(F, rows, RAW.concrete, YELLOW)
  for (const a of [a0, a1]) {
    const mid = across ? [m, a, foot] : [a, m, foot]
    for (let k = 0; k < K; k++) F.tri(mid, at(k, a), at(k + 1, a), PART.dark)
  }
}

/** The foundations, the podium's walls, the vaults in it, and the concrete between them. */
function base(F: Site, L: Lines, i: number) {
  const { P, half, back, front, brow, stair, U, V, door, rear, side, marble } = L
  const c = P / LOW
  const inner = half - THICK
  const n = YEAR.podium[i]
  const level = YEAR.fill[i]
  /** The walls that carry the cella and the columns, and the four piers of the front. */
  const walls: [Rect, number][] = [
    [[-half, half, back, back + THICK + 0.6], n + 0.6],
    [[-half, -inner, back + THICK + 0.6, brow], n + 0.2],
    [[inner, half, back + THICK + 0.6, brow], n],
    [[-inner, inner, door - 1.9, door + 0.6], n],
  ]
  const [f0, f1] = [V[0] - 1.35, V[0] + 1.35]
  const piers: Rect[] = [
    [-inner, U[1] + 1.4, f0, f1],
    [U[2] - 1.4, U[2] + 1.4, f0, f1],
    [U[3] - 1.4, U[3] + 1.4, f0, f1],
    [U[4] - 1.4, inner, f0, f1],
  ]
  /** The tunnels, A along the cella from its door and B and C across the back of it. */
  const [b0, c0] = [rear + 3.9, rear + 0.9]
  const vaults: Rect[] = [
    [-2.7, 1.8, b0 + 3.8, door - 1.9],
    [-side + 1.2, side - 0.6, b0, b0 + 3.4],
    [-5.6, 5.6, c0, c0 + 2.4],
  ]
  if (i === 0) {
    // The hole dug, the first courses at the bottom of it, and walls older than it left in.
    flat(F, corners([-half - 1.6, half + 1.6, back - 1.6, front]), 0.06, RAW.earth, COL.pit)
    for (const [k, [r, m]] of walls.entries())
      rising(F, r, -0.15, m + 0.4, LOW, c, TUFA, k * 5 + 1, -F.deep)
    for (const r of piers) ashlar(F, r, -F.deep, 0.32, c, TRAVERTINE)
    F.paved(-7.5, 7.2, b0 - 0.6, b0 + 3.2, 0.12, C.travertine)
    ashlar(F, [-7.9, 7.6, b0 + 3.3, b0 + 3.9], 0, 0.9, 0.45, SITE.core)
    ashlar(F, [5.4, 6, door + 2, f0 - 1.5], 0, 0.7, 0.35, SITE.core)
    ashlar(F, [-9, -1.6, door + 4.6, door + 5.2], 0, 0.55, 0.35, SITE.core)
    // Boards holding the sides of the hole.
    const lip: Pt[] = [
      [-half - 1.6, front - 4],
      [-half - 1.6, back - 1.6],
      [half + 1.6, back - 1.6],
      [half + 1.6, front - 4],
    ]
    planks(F, lip, -0.1, 0.95, 3)
    bank(F, lip, 3.4, 1.05)
    return
  }
  if (i === 1) {
    for (const [k, [r, m]] of walls.entries())
      rising(F, r, 0, m, LOW, c, TUFA, k * 7 + 2, -F.deep)
    for (const [k, r] of piers.entries())
      ashlar(F, r, -F.deep, c * (4 + (k % 2)), c, TRAVERTINE)
    // Lifts of concrete between, each held by boards till it sets, the tunnels left open.
    const lifts: [number, number, number][] = [
      [back + THICK + 0.6, b0 + 3.6, level + 0.5],
      [b0 + 3.6, door - 1.9, level],
      [door + 0.6, f0, level - 0.5],
    ]
    for (const [k, [a, b, z]] of lifts.entries()) {
      flat(F, corners([-inner, inner, a, b]), z, RAW.concrete, COL.concrete)
      if (k < 2) planks(F, [[-inner, b] as Pt, [inner, b] as Pt], z - 0.55, z + 0.2, k)
    }
    F.box(-inner, inner, f1, brow, -F.deep, 0.6, COL.rubble)
    // The back tunnels turned, the long one still ribs and boards for half its length.
    tunnel(F, vaults[2], level - 0.2, 3.05)
    tunnel(F, vaults[1], level - 0.2, 3.05)
    const [u0, u1, a0, a1] = vaults[0]
    tunnel(F, [u0, u1, a0, a0 + 5], level - 0.6, 3)
    for (let v = a0 + 5.6; v < a1; v += 1.2) {
      const [m, r] = [(u0 + u1) / 2, (u1 - u0) / 2]
      const p = (k: number) => {
        const t = Math.PI * (1 - k / 6)
        return [m + Math.cos(t) * r, v, level - 0.4 + Math.sin(t) * 1.6]
      }
      for (let k = 0; k < 6; k++) beam(F, p(k), p(k + 1), 0.18, SITE.timber)
      beam(F, p(0), p(6), 0.16, SITE.timber)
    }
    return
  }
  // Cast to the top, then faced in marble from the back forwards, moulded and stepped last.
  ashlar(F, [-half, half, back, brow], -F.deep, P, c, TUFA, false)
  const faced = [0, 0, 0, 0.35, 0.7, 1, 1][i]
  const to = back + (brow - back) * faced
  const course = (out: number, z0: number, z1: number) =>
    F.box(-half - out, half + out, back - out, to, z0, z1, marble, marble, true)
  if (faced) {
    course(0.26, -F.deep, 0.42)
    course(0.13, 0.42, 0.62)
    course(0.05, 0.62, P - 0.5)
    course(0.13, P - 0.5, P - 0.32)
    course(0.27, P - 0.32, P - 0.02)
  }
  flat(F, corners([-half, half, back, brow]), P, RAW.concrete, COL.concrete)
  if (i === 2) {
    // The last of the vaults' backs and the walls' tops still show in it.
    for (const [r] of walls) ashlar(F, r, P - 0.1, P + 0.02, c, TUFA)
    for (const r of piers) ashlar(F, r, P - 0.1, P + 0.03, c, TRAVERTINE)
  } else {
    F.paved(-side, side, rear, door, P + 0.02, i < 5 ? TRAVERTINE : marble)
    if (i > 4) F.paved(-half, half, door, brow, P + 0.02, marble)
  }
  // The steps between their cheeks: a core of concrete, then marble.
  const cheeks = (col: THREE.Color, z: number) => {
    F.box(-half, -stair, brow, front, -F.deep, z, col)
    F.box(stair, half, brow, front, -F.deep, z, col)
  }
  if (i < 5) {
    cheeks(TUFA, P - (i < 4 ? 1.8 : 0.9))
    for (let k = 0; k < 4; k++)
      F.box(
        -stair,
        stair,
        brow,
        brow + ((front - brow) * (4 - k)) / 4 - 0.2,
        (P * k) / 4 - 0.2,
        (P * (k + 1)) / 4 - 0.35,
        SITE.core,
      )
    return
  }
  cheeks(marble, P - 0.45)
  F.steps(-stair, stair, brow, front, 0, P, '+v', i < 6 ? TRAVERTINE : marble)
}

/** Earth thrown up along a line round a hole: `wide` across, `high` at its ridge. */
function bank(F: Site, line: Pt[], wide: number, high: number) {
  const rows: number[][][] = [[], [], [], []]
  let k = 0
  for (let i = 0; i + 1 < line.length; i++) {
    const [p, q] = [line[i], line[i + 1]]
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    const n = Math.round(len / 2)
    for (let j = i ? 1 : 0; j <= n; j++, k++) {
      const t = j / n
      const [u, v] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
      // Out from the hole, square to the line, slantwise at its corners.
      const out = (e: number): Pt => [
        u + e * (Math.abs(u) > Math.abs(line[0][0]) - 0.1 ? Math.sign(u) : 0),
        v - e * (Math.abs(v - line[1][1]) < 0.1 ? 1 : 0),
      ]
      const h = high * (0.7 + lag(k) * 0.6)
      const reach = wide * (0.8 + lag(k * 3 + 1) * 0.5)
      for (const [m, [e, z]] of [
        [0.1, h * 0.85],
        [reach * 0.35, h],
        [reach * 0.7, h * 0.45],
        [reach, 0],
      ].entries()) {
        const [a, b] = out(e)
        rows[m].push([a, b, z, a, b, 0])
      }
    }
  }
  moulded(F, rows, RAW.earth, COL.earth)
}

/** The cella's walls with their half-columns, solid marble, coursed up together. */
function cella(F: Site, L: Lines, i: number) {
  const n = YEAR.cella[i]
  if (!n) return
  const { P, H, D, side, rear, door, U, V, marble } = L
  const c = H / HIGH
  const done = n >= HIGH
  const [gap, lintel] = [2.15, H * 0.66]
  const behind = (x: number) => (done ? n : n - x)
  const walls: [Rect, number][] = [
    [[-side, side, rear, rear + WALL], n + 0.6],
    [[-side, -side + WALL, rear + WALL, door], n],
    [[side - WALL, side, rear + WALL, door], behind(1)],
    [[-side + WALL, -gap, door - 1.6, door], behind(1.4)],
    [[gap, side - WALL, door - 1.6, door], behind(1.8)],
  ]
  for (const [k, [r, m]] of walls.entries()) rising(F, r, P, m, HIGH, c, marble, k * 7 + 3)
  if (done) {
    F.box(-gap, gap, door - 1.6, door, P + lintel, P + H, marble, marble, true)
    F.door(0, door, gap * 2, P, lintel, marble)
  } else if (n > 14)
    for (const e of [-1, 1])
      beam(
        F,
        [e * gap, door - 0.8, P],
        [e * gap * 0.2, door - 0.8, P + 9],
        0.2,
        SITE.timber,
      )
  // The base for the three statues, and the footings of the columns inside.
  F.box(-5.2, 5.2, rear + WALL + 1.2, rear + WALL + 3.2, P, P + (i < 5 ? 0.6 : 1.1), marble)
  for (const e of [-1, 1])
    F.box(
      e < 0 ? -side + WALL : side - WALL - 1.5,
      e < 0 ? -side + WALL + 1.5 : side - WALL,
      rear + WALL,
      door - 1.6,
      P,
      P + 0.45,
      TRAVERTINE,
    )
  const each = (R: Site, u: number, v: number, whole: boolean, seed: number) => {
    if (done) {
      F.b.fluted = i > 5 || seed % 3 === 0
      R.column(u, v, D, P, H, 'corinthian', marble, !whole)
      F.b.fluted = false
      return
    }
    const m = Math.min(HIGH - 1, Math.max(1, Math.round(n - 1 + lag(seed) * 1.6)))
    shaft(R, u, v, P, H, m, marble, !whole)
  }
  const J = V.findIndex((v) => Math.abs(v - door) < 0.01)
  for (const e of [-1, 1]) {
    const R = F.sub(e * side, 0, (-e * Math.PI) / 2)
    for (let j = J; j < V.length; j++) {
      const seed = j * 3 + e + 1
      if (j === J || j === V.length - 1) each(F, e * side, V[j], true, seed)
      else each(R, e * V[j], 0, false, seed)
    }
  }
  for (let k = 1; k < U.length - 1; k++) each(F, U[k], rear, false, k * 5)
}

/** The porch's columns: six across the front, and two more down either side. */
function porch(F: Site, L: Lines, i: number) {
  if (i < 3) return
  const { P, H, D, U, V, marble } = L
  for (const [j, n] of YEAR.porch[i].entries())
    for (const [k, u] of U.entries()) {
      if (j && k && k < U.length - 1) continue
      if (n >= HIGH) {
        F.b.fluted = i > 5 && (j > 0 || k < 4)
        F.column(u, V[j], D, P, H, 'corinthian', marble)
        F.b.fluted = false
        continue
      }
      shaft(
        F,
        u,
        V[j],
        P,
        H,
        n ? n + Math.round((lag(j * 7 + k) - 0.5) * 5) : 0,
        marble,
        false,
      )
    }
}

/** What lies on the columns: the entablature, the gables, the roof and what stood on it. */
function crown(F: Site, L: Lines, i: number) {
  if (i < 5) return
  const { P, H, D, U, V, side, rear, marble } = L
  const E = H * 0.24
  const [z, ext, over] = [P + H, D * 0.65, E * 0.35]
  const [eu, eb, ef] = [side + ext, rear - ext, V[0] + ext]
  // Its courses with their own thickness, open over the cella till the roof closes it.
  const ring = (out: number, z0: number, z1: number, under: boolean) => {
    const T = 2 * ext + out
    for (const [a, b, c, e] of [
      [-eu - out, eu + out, ef + out - T, ef + out],
      [-eu - out, eu + out, eb - out, eb - out + T],
      [-eu - out, -eu - out + T, eb - out + T, ef + out - T],
      [eu + out - T, eu + out, eb - out + T, ef + out - T],
    ])
      F.box(a, b, c, e, z0, z1, marble, marble, under)
  }
  if (i > 5)
    F.entablature(-eu, eu, eb, ef, z, E, marble, over, true, {
      order: 'corinthian',
      u: [U[0], (2 * side) / (U.length - 1)],
      v: [V[0], V[0] - V[1]],
    })
  else {
    ring(0, z, z + E * 0.4, true)
    ring(0.08, z + E * 0.4 - 0.12, z + E * 0.4, true)
    ring(-0.04, z + E * 0.4, z + E * 0.73, false)
    ring(over * 0.4, z + E * 0.73, z + E * 0.82, true)
    ring(over, z + E * 0.82, z + E, true)
  }
  const top = z + E
  const run = eu + 0.45
  const apex = top + run * PITCH
  const rise = apex - top
  /** A gable's wall at v, its blocks still in steps on one side when `whole` is false. */
  const gable = (v: number, whole: boolean) => {
    const n = 5
    for (let k = 0; k < n; k++) {
      const [a, b] = [k / n, (k + 1) / n]
      const u = run * (1 - (whole ? a : b)) - 0.3
      if (whole) {
        const q = Math.max(0, run * (1 - b) - 0.3)
        for (const e of [-0.4, 0.4])
          F.quad(
            [-u, v + e, top + rise * a],
            [u, v + e, top + rise * a],
            [q, v + e, top + rise * b],
            [-q, v + e, top + rise * b],
            marble,
          )
      } else if (k < 3)
        block(
          F,
          marble,
          -u,
          k === 2 ? 1.6 : u,
          v - 0.4,
          v + 0.4,
          top + rise * a,
          top + rise * b,
        )
    }
  }
  if (i === 5) {
    gable(eb + 0.5, true)
    gable(ef - 0.5, false)
    rafters(F, -run, run, eb + 0.6, 6, top, apex)
    return
  }
  rafters(F, -run, run, eb + 0.6, ef - 0.6, top, apex)
  gable(eb + 0.5, true)
  gable(ef - 0.5, true)
  const tiled = -1
  covering(F, run, eb - 0.4, tiled, top + 0.02, rise, C.roofTemple)
  covering(F, run, tiled + 0.4, ef - 0.6, top - 0.02, rise, null)
  // The slopes of the front gable, and the first of the old Greek statues on its corner.
  for (const e of [-1, 1])
    beam(F, [e * run, ef + 0.1, top + 0.1], [0, ef + 0.1, apex + 0.1], 0.55, marble)
  pediment(F, 'angles', {
    eu,
    ef,
    z: top,
    apex,
    us: U,
    colFront: V[0],
    D,
    top: z,
    H,
    face: marble,
  })
}

/** What lies and stands about: scaffolds, cranes, ramps, stone and sheds. */
function yard(F: Site, Q: Site, L: Lines, i: number) {
  const { P, H, D, half, back, front, brow, side, rear, door, V, marble } = L
  const roof = P + H + H * 0.24
  if (i < 6) {
    // A ramp of boards up on to the podium, beside where the steps will be.
    const top = [0, 2.2, P, P, P, P][i]
    const [a, b, far] = [i < 2 ? -3 : 5, i < 2 ? 0.4 : 8.4, front + 9]
    const from = i === 1 ? brow - 1 : brow
    if (i)
      for (let k = 0; k < 16; k++) {
        const p = (t: number) => [from + (far - from) * t, top * (1 - t) + 0.14]
        const [[y0, z0], [y1, z1]] = [p(k / 16), p((k + 0.95) / 16)]
        F.quad([a, y0, z0], [b, y0, z0], [b, y1, z1], [a, y1, z1], COL.plank[k % 3])
      }
    if (i) for (const u of [a, b]) beam(F, [u, from, top], [u, far, 0], 0.24, SITE.timber)
  }
  if (i === 0) {
    hoist(
      F,
      { foot: [half + 6, V[0] - 1], spread: [0, 1], head: [6, V[0], 8.5] },
      TRAVERTINE,
      0,
      6,
    )
    for (const [k, [u, v]] of [
      [-28, -9],
      [-25, 1],
      [26, -8],
      [28, 4],
    ].entries())
      heap(Q.sub(u, v), 3.4, 1.8, COL.earth, k + 2)
    stack(Q.sub(-24, 9.5), TUFA, 4, 2, 1)
    stack(Q.sub(24.5, 10.5), TUFA, 4, 3, 4)
    cart(Q.sub(22.6, -2, 0.6), true, 3)
    cart(Q.sub(-22.4, -4, -2.4), true, 5)
    pit(F.sub(-half - 12, 6, Math.PI / 2))
    shed(F.sub(half + 13, -8, -Math.PI / 2))
    return
  }
  if (i === 1) {
    hoist(
      F,
      { foot: [half + 5.5, -4], spread: [0, 1], head: [6.6, -4, P + 6.5] },
      TUFA,
      0,
      3.5,
    )
    hoist(
      F,
      { foot: [-8, front + 5], spread: [1, 0], head: [-6.2, V[0], P + 6] },
      TRAVERTINE,
      0,
      3.6,
    )
    heap(Q.sub(-24, -4), 3, 1.5, COL.pozzolana, 4)
    heap(Q.sub(-17.5, -6), 2.4, 1.2, COL.rubble, 8)
    pit(Q.sub(-22, 4))
    cubes(Q.sub(14, -7), 2)
    cubes(Q.sub(17.4, -6.4), 5)
    stack(Q.sub(15, 1), TUFA, 4, 3, 2)
    stack(Q.sub(23, -2, 0.2), TRAVERTINE, 4, 2, 9)
    timbers(Q.sub(24, 6), 7, 2)
    cart(Q.sub(4, 3, 0.3), true, 6)
    shed(F.sub(half + 13, -8, -Math.PI / 2))
    return
  }
  // Marble in the yard, less of it each year, and the drums for the columns.
  const many = [0, 0, 9, 9, 6, 2, 0][i]
  for (let k = 0; k < many; k++) {
    const G = Q.sub(-14 + (k % 5) * 2.6 - (k > 4 ? 1.1 : 0), -3 + Math.floor(k / 5) * 3, 0)
    if (k % 3 === 1) drumDown(G, D / 2, 1.8, marble)
    else G.drum(0, 0, D / 2, D / 2, 0.02, 1.8, 14, marble, marble, 0, Math.PI * 2, true)
  }
  if (i < 6) {
    stack(Q.sub(14, -2), marble, 4, i < 4 ? 3 : 2, i)
    if (i < 5) stack(Q.sub(21, 2.6, 0.1), marble, 3, 2, i + 4)
    shed(F.sub(half + 13, -8, -Math.PI / 2))
    heap(F.sub(half + 9, 4), 2, 0.8, COL.chips, i)
    heap(Q.sub(6, 5), 1.6, 0.6, COL.chips, i + 3)
  }
  if (i === 2) {
    hoist(
      F,
      { foot: [half + 6, -6], spread: [0, 1], head: [side - 1, -6, P + 9] },
      marble,
      0,
      5,
    )
    cart(Q.sub(2, 2, 0.4), true, 2)
    stack(Q.sub(-24, -4), TUFA, 4, 2, 6)
    return
  }
  // Scaffolds rise with the walls, in and out; the last of them move along the flutes.
  if (i < 6) {
    const up = [0, 0, 0, P + H * 0.5, P + H * 0.92, roof + 1][i]
    scaffold(
      F,
      ringFaces([-half, half, back, i < 5 ? door + 1 : brow - 1], 1.1, [
        true,
        true,
        false,
        true,
      ]),
      0,
      up,
    )
    if (i < 5)
      scaffold(
        F,
        ringFaces([-side + WALL + 2.2, side - WALL - 2.2, rear + 5, door - 3.4], 0.05, [
          true,
          true,
          false,
          false,
        ]).map((s) => ({ ...s, reach: 2, inward: [-s.inward[0], 0] as [number, number] })),
        P,
        up - 0.5,
      )
    hoist(
      F,
      {
        foot: [half + 7.5, i < 5 ? -7 : 3],
        spread: [0, 1],
        head: [side - 1, i < 5 ? -7 : 3, i < 4 ? P + H * 0.85 : roof + 4],
      },
      marble,
      0,
      i < 5 ? 4 : 3,
    )
    hoist(
      F,
      {
        foot: [-6.4, front + 6],
        spread: [1, 0],
        head: [-6.2, V[i < 4 ? 1 : 0], i < 4 ? P + H * 0.8 : roof + 4],
      },
      marble,
      0,
      i < 4 ? 6 : i < 5 ? 8 : 3.4,
    )
  } else {
    // The front, where the statues go up and the last flutes are cut.
    scaffold(
      F,
      [
        {
          a: [U4(L), V[0] + 1.7],
          b: [side + 1.4, V[0] + 1.7],
          inward: [0, -1],
          reach: 0.9,
        },
      ],
      P,
      roof - 0.6,
    )
    scaffold(
      F,
      ringFaces([-half, half, 0, brow - 1], 1.1, [true, false, false, false]),
      0,
      roof,
    )
    hoist(
      F,
      { foot: [-7.5, front + 5.5], spread: [1, 0], head: [-1.5, V[0] + 1, roof + 7.5] },
      marble,
      0.25,
      3,
    )
    // The altar's blocks, and Myron's oxen still to come.
    F.box(-3, 3, front + 6.4, front + 9.6, -0.2, 0.4, marble)
    stack(Q.sub(9, 1), marble, 3, 1, 2)
    heap(Q.sub(14, 3), 1.4, 0.5, COL.chips, 2, 0.25)
  }
}

const U4 = (L: Lines) => L.U[3] + 1
