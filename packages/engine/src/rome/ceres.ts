/**
 * The temple of Ceres, Liber and Libera after the fire of 31 BCE, which "consumed a
 * considerable portion of the Circus itself, along with the temple of Ceres" (Dio 50.10.3).
 * Augustus restored it and Tiberius dedicated it in 17 CE (Tacitus, Annals 2.49), so it is a
 * ruin to the end of the map.
 *
 * No source describes the ruin. Guessed: how much of its walls and columns stood, what lay
 * where, and that nobody had cleared it. What fell is what the sources give the temple: a
 * roof on wooden beams, which burn and bring the tiles down with them, over widely spaced
 * Tuscan columns, and figures of terracotta from its gable (Vitruvius 3.3.5). It stands on
 * the lines of the whole temple (architecture.ts `temple`).
 */
import * as THREE from 'three/webgpu'
import { Frame, PART } from './architecture.ts'
import { C, RAW } from './builder.ts'
import { ASH, burntWall, SMOKED } from './hostilia.ts'
import { corners } from './raising.ts'
import { draped } from './statues.ts'
import { beam, lag, type Rect, SITE_COLOURS as SITE } from './works.ts'
import { clutter, flat, heap } from './worksite.ts'

export interface Ceres {
  podium: number
  column: number
  front: number
  cellae: number
}

/** Its walls' thickness, a guess, and the courses in their height. */
const T = 0.8
const COURSES = 16
/** The temple's roof tiles, broken and smoked. */
const TILES = [
  C.roofTemple.clone().multiplyScalar(0.92),
  C.roofTemple.clone().lerp(ASH, 0.35),
  C.roofTemple.clone().lerp(SITE.charred, 0.4),
]

/** How much of each column of the porch's two rows stands, left to right, front row first. */
const STANDING = [
  [1, 0.46, 0.13, 0.8],
  [1, 0.66, 0.24, 1],
]

interface Lines {
  P: number
  H: number
  /** A column's lower diameter. */
  D: number
  /** Half the cella's width, its back and its front. */
  half: number
  back: number
  front: number
  /** The platform's front, over the steps. */
  edge: number
  us: number[]
  rows: number[]
  /** The rooms' middles, and half a door's width. */
  rooms: number[]
  door: number
}

function linesOf(d: Ceres, w: number, l: number): Lines {
  const [P, H] = [d.podium, d.column]
  const D = Frame.diameter(H, 'tuscan')
  const margin = D * 0.85
  const iw = w - 2 * margin
  const s = iw / (d.front - 1)
  const edge = l / 2 - Frame.flight(P)
  const rows = [edge - margin, edge - margin - s]
  const half = (iw + D) / 2
  const du = (half * 2) / d.cellae
  return {
    P,
    H,
    D,
    half,
    back: -l / 2 + 0.3,
    front: rows[1] - D * 0.9,
    edge,
    us: Array.from({ length: d.front }, (_, i) => -iw / 2 + s * i),
    rows,
    rooms: Array.from({ length: d.cellae }, (_, k) => -half + du * (k + 0.5)),
    door: Math.min(du * 0.35, H * 0.7 * 0.48) / 2,
  }
}

/** What the fire left, from its year to the end of the map. */
export function ceresBurnt(F: Frame, d: Ceres, w: number, l: number, face: THREE.Color) {
  const L = linesOf(d, w, l)
  platform(F, L, w, l, face.clone().lerp(SMOKED, 0.45))
  walls(F, L)
  columns(F, L, face.clone().lerp(SMOKED, 0.55))
  clutter(F, () => fallen(F, L))
}

function platform(F: Frame, L: Lines, w: number, l: number, col: THREE.Color) {
  const { P, half, back, front, edge } = L
  const course = (out: number, z0: number, z1: number) =>
    F.box(-w / 2 - out, w / 2 + out, -l / 2 - out, edge, z0, z1, col)
  course(0.26, -F.deep, 0.42)
  course(0, 0.42, P - 0.32)
  course(0.2, P - 0.32, P)
  const cheek = Math.min(1.6, w * 0.07)
  F.steps(-w / 2 + cheek, w / 2 - cheek, edge, l / 2, 0, P, '+v', col)
  for (const e of [-1, 1]) {
    const [a, b] = [e * (w / 2 - cheek), (e * w) / 2]
    F.box(Math.min(a, b), Math.max(a, b), edge, l / 2, -F.deep, P - 0.45, col)
  }
  // Ash and earth over the rooms' floors, and blown out over the porch's.
  flat(F, corners([-half, half, back, front]), P + 0.03, RAW.earth, ASH)
  const [mid, deep] = [(front + edge) / 2, (edge - front) / 2 - 0.3]
  const drift = Array.from({ length: 28 }, (_, i): [number, number] => {
    const a = (i / 28) * Math.PI * 2
    const r = 0.86 + 0.14 * Math.sin(3 * a + 1)
    return [Math.cos(a) * (half - 0.4) * r, mid + Math.sin(a) * deep * r]
  })
  flat(F, drift, P + 0.03, RAW.earth, ASH.clone().lerp(col, 0.45))
}

/** The rooms' walls, highest where two meet, broken down between. */
function walls(F: Frame, L: Lines) {
  const { P, H, half, back, front, rooms, door } = L
  /** A wall from `a` to `b` whose ends stand to `ends` of its height and its middle to `mid`. */
  const run = (
    a: number,
    b: number,
    of: (p: number, q: number) => Rect,
    [from, mid, to]: [number, number, number],
    seed: number,
  ) => {
    const n = Math.max(2, Math.round((b - a) / 0.75))
    for (let k = 0; k < n; k++) {
      const [p, q] = [k, k + 1].map((x) => a + ((b - a) * x) / n)
      const t = (k + 0.5) / n
      const end = t < 0.5 ? from : to
      const sag = mid + (end - mid) * Math.abs(2 * t - 1) ** 1.4
      const share = sag + (lag(seed + k) - 0.5) * 0.13
      // It breaks along its courses.
      const top = P + (Math.max(1, Math.round(share * COURSES)) / COURSES) * H
      burntWall(F, of(p, q), P, H, COURSES, P, Math.min(P + H, top), seed + k)
    }
  }
  const along =
    (u: number) =>
    (p: number, q: number): Rect => [u, u + T, p, q]
  const across =
    (v: number) =>
    (p: number, q: number): Rect => [p, q, v, v + T]
  run(-half, half, across(back), [0.98, 0.5, 0.8], 3)
  const [v0, v1] = [back + T, front - T]
  run(v0, v1, along(-half), [0.96, 0.62, 0.92], 40)
  run(v0, v1, along(half - T), [0.74, 0.24, 0.6], 80)
  // The walls between the rooms.
  const du = (half * 2) / rooms.length
  for (let k = 1; k < rooms.length; k++)
    run(
      v0,
      v1,
      along(-half + du * k - T / 2),
      k % 2 ? [0.6, 0.4, 0.84] : [0.5, 0.12, 0.44],
      110 + k * 30,
    )
  // The front, between its doors; over the first the wall still holds, on its lintel.
  const [head, sill] = [P + H * 0.7, front - T]
  const cuts = [-half, ...rooms.flatMap((u) => [u - door, u + door]), half]
  const tops: [number, number, number][] = [
    [0.92, 0.9, 0.86],
    [0.86, 0.84, 0.66],
    [0.4, 0.3, 0.26],
    [0.34, 0.4, 0.62],
  ]
  for (let k = 0; k < cuts.length; k += 2)
    run(cuts[k], cuts[k + 1], across(sill), tops[(k / 2) % tops.length], 200 + k * 9)
  const u = rooms[0]
  F.box(
    u - door - 0.3,
    u + door + 0.3,
    sill - 0.04,
    front + 0.04,
    head,
    head + 0.4,
    SMOKED,
    SMOKED,
    true,
  )
  burntWall(
    F,
    [u - door, u + door, sill, front],
    P,
    H,
    COURSES,
    head + 0.4,
    P + H * 0.875,
    260,
  )
}

function columns(F: Frame, L: Lines, col: THREE.Color) {
  const { P, H, D, us, rows } = L
  const sooty = col.clone().lerp(SITE.charred, 0.3)
  rows.forEach((v, j) =>
    us.forEach((u, i) => {
      const share = STANDING[j][i % STANDING[j].length]
      if (share === 1) {
        F.column(u, v, D, P, H, 'tuscan', col)
        return
      }
      const r = D / 2
      const foot = P + r * 0.4
      F.box(u - r * 1.3, u + r * 1.3, v - r * 1.3, v + r * 1.3, P, foot, col)
      F.drum(
        u,
        v,
        r * 1.18,
        r * 1.05,
        foot,
        P + r * 0.9,
        12,
        col,
        null,
        0,
        Math.PI * 2,
        true,
      )
      // Snapped across, a splinter of it higher on one side.
      const top = P + H * share
      const at = (z: number) => r * (1 - 0.16 * ((z - P) / H))
      F.drum(u, v, r, at(top), P + r * 0.9, top, 12, col, sooty, 0, Math.PI * 2, true)
      const a = lag(i + j * 7) * 6
      F.drum(
        u,
        v,
        at(top) * 0.98,
        at(top) * 0.8,
        top,
        top + 0.35,
        5,
        col,
        sooty,
        a,
        a + 2.6,
      )
    }),
  )
}

/** What came down: the roof's timbers and tiles, lengths of column, and a figure from the gable. */
function fallen(F: Frame, L: Lines) {
  const { P, H, D, half, back, front, edge, us, rows, rooms } = L
  const stone = SMOKED.clone().lerp(C.travertine, 0.35)
  const r = D / 2
  const du = half / rooms.length - T
  // In each room the roof lies as it fell: a mound of tiles and ash, timbers over it.
  rooms.forEach((u, k) => {
    for (let j = 0; j < 3; j++) {
      const v = back + 2.6 + j * 3.4
      const [size, high] = [1.5 + lag(k * 3 + j) * 0.9, 0.5 + lag(k * 5 + j) * 0.8]
      const col = [TILES[1], ASH, SITE.rubble][(k + j) % 3]
      heap(
        F.sub(u + (lag(k + j * 4) - 0.5) * 1.4, v, j),
        size,
        high,
        col,
        k * 3 + j,
        P,
        RAW.concrete,
      )
    }
    for (let j = 0; j < 5; j++) {
      const a = lag(k * 9 + j) * Math.PI
      const v = back + 2 + lag(k * 7 + j + 3) * (front - back - 4)
      const len = 1.6 + lag(k + j * 6) * 1.6
      const end = (e: number) => [
        u + Math.max(-du, Math.min(du, e * Math.cos(a) * len)),
        Math.max(back + T, Math.min(front - T, v + e * Math.sin(a) * len)),
        P + (e < 0 ? 0.25 : 0.7 + lag(k * 4 + j) * 1.1),
      ]
      beam(F, end(-1), end(1), 0.26, SITE.charred)
    }
    shards(F, [u - du, u + du, back + T, front - T], P + 0.05, 26, k * 100)
  })
  // Two of the great beams, one end still up on the walls.
  beam(
    F,
    [-half + 0.4, back + 4, P + H * 0.66],
    [rooms[0] + 1.6, back + 6.4, P + 0.5],
    0.42,
    SITE.charred,
  )
  beam(
    F,
    [rooms[1] - 1.6, back + 0.4, P + H * 0.56],
    [rooms[1] + 0.8, back + 6.5, P + 0.6],
    0.42,
    SITE.charred,
  )
  // One from the porch, down off the column that carried it.
  const n = us.length - 1
  beam(
    F,
    [us[n], rows[1], P + H + 0.2],
    [us[n] - 5, rows[1] + 2.6, P + 0.2],
    0.44,
    SITE.charred,
  )

  // Lengths of the broken columns, on the porch and down the steps.
  shaft(
    F,
    [us[1] + 0.9, rows[0] - 1.2, P + r],
    [us[1] + 4.1, rows[0] - 2.5, P + r],
    r * 0.94,
    r * 0.86,
    stone,
  )
  shaft(
    F,
    [us[2] - 0.7, edge + 0.4, P + r * 0.8],
    [us[2] - 0.2, edge + 3.5, r + 0.3],
    r * 0.98,
    r * 0.88,
    stone,
  )
  shaft(
    F,
    [us[2] + 1.6, rows[0] - 0.7, P + r],
    [us[2] + 2.8, rows[0] - 2, P + r],
    r * 0.9,
    r * 0.86,
    stone,
  )
  shaft(
    F,
    [us[1] - 2.9, rows[1] + 1.4, P + r],
    [us[1] - 1.5, rows[1] + 2.2, P + r],
    r * 0.92,
    r * 0.88,
    stone,
  )
  // A capital's square slab, lying by them.
  F.obox(us[2] + 3.9, rows[0] - 1.1, 0.5, D * 1.1, D * 1.1, P, P + 0.3, stone)

  // The eaves' tiles, on the porch and along the foot of the platform's front.
  shards(F, [-half, half, front + 0.3, edge - 0.2], P + 0.05, 60, 400)
  heap(F.sub(us[0] + 2.7, rows[0] - 3), 1.2, 0.45, TILES[0], 5, P, RAW.concrete)
  heap(F.sub(us[2] + 2.9, rows[1] + 0.6), 1.3, 0.5, TILES[1], 8, P, RAW.concrete)

  // Of the clay figures on the gable, one lies on its back in the porch and one is in pieces.
  const S = new Lying(F.sub(us[1] + 1.4, rows[0] + 0.2, 1.9), P + 0.24)
  draped(S, 0, 0, 0, 1.75, PART.terracotta, 'plain')
  for (let k = 0; k < 5; k++) {
    const [u, v] = [us[2] + 0.6 + lag(k + 60) * 2, rows[0] + (lag(k + 70) - 0.5) * 1.2]
    F.sub(u, v, k).drum(0, 0, 0.2, 0.13, P, P + 0.2 + lag(k) * 0.25, 7, PART.terracotta)
  }
}

/** Broken roof tiles strewn over `at`, each a slab tipped a little. */
export function shards(
  F: Frame,
  [u0, u1, v0, v1]: Rect,
  z: number,
  n: number,
  seed: number,
) {
  for (let k = 0; k < n; k++) {
    const S = F.sub(
      u0 + lag(seed + k * 3) * (u1 - u0),
      v0 + lag(seed + k * 3 + 1) * (v1 - v0),
      lag(seed + k * 3 + 2) * Math.PI,
    )
    const [a, b] = [0.14 + lag(seed + k) * 0.14, 0.18 + lag(seed + k + 9) * 0.2]
    const tip = lag(seed + k + 5) * 0.16
    const col = TILES[k % TILES.length]
    const c: [number, number, number][] = [
      [-a, -b, z + 0.05],
      [a, -b, z + 0.05 + tip],
      [a, b, z + 0.05 + tip],
      [-a, b, z + 0.05],
    ]
    S.quad(c[0], c[1], c[2], c[3], col)
    c.forEach((p, i) => {
      const q = c[(i + 1) % 4]
      S.quad([p[0], p[1], z - 0.05], [q[0], q[1], z - 0.05], q, p, col)
    })
  }
}

/** A length of a column lying from `a` to `b` ([u, v, z] of its middle), r0 thick to r1. */
function shaft(
  F: Frame,
  a: number[],
  b: number[],
  r0: number,
  r1: number,
  col: THREE.Color,
) {
  const d = b.map((x, i) => x - a[i])
  const len = Math.hypot(d[0], d[1], d[2])
  const [x, y, z] = d.map((c) => c / len)
  // Two axes across it, the first level.
  const level = Math.hypot(x, y)
  const e1 = [y / level, -x / level, 0]
  const e2 = [-x * (z / level), -y * (z / level), level]
  const n = 12
  const out = (k: number) => {
    const g = (k / n) * Math.PI * 2
    return e1.map((c, i) => c * Math.cos(g) + e2[i] * Math.sin(g))
  }
  const at = (p: number[], r: number, k: number) => out(k).map((c, i) => p[i] + c * r)
  const facing = (k: number) => {
    const [u, v, w] = out(k)
    return [F.r[0] * u + F.f[0] * v, F.r[1] * u + F.f[1] * v, w]
  }
  for (let k = 0; k < n; k++) {
    const [p, q, m, o] = [at(a, r0, k), at(a, r0, k + 1), at(b, r1, k + 1), at(b, r1, k)]
    const [g, h] = [facing(k), facing(k + 1)]
    F.tri(p, q, m, col, [g, h, h])
    F.tri(p, m, o, col, [g, h, g])
    F.tri(a, p, q, col)
    F.tri(b, o, m, col)
  }
}

/** A frame whose upright things lie on their backs at height `z`, their heads towards -v. */
class Lying extends Frame {
  readonly z: number
  constructor(F: Frame, z: number) {
    super(F.b, F.cx, F.cy, F.bearing, F.base)
    this.deep = F.deep
    this.z = z
  }
  override tri(
    a: number[],
    b: number[],
    c: number[],
    col: THREE.Color | THREE.Color[],
    normals?: number[][],
  ) {
    const lay = ([u, v, z, ...s]: number[]) => [u, -z, this.z + v, ...s]
    const turn = ([x, y, up]: number[]) => {
      const across = x * this.r[0] + y * this.r[1]
      const along = x * this.f[0] + y * this.f[1]
      return [
        this.r[0] * across - this.f[0] * up,
        this.r[1] * across - this.f[1] * up,
        along,
      ]
    }
    super.tri(lay(a), lay(b), lay(c), col, normals?.map(turn))
  }
}
