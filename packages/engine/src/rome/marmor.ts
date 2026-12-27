/**
 * Augustus's marble temples going up, year by year: Mars the Avenger, Castor, Concord,
 * Jupiter the Thunderer, and Diana and Minerva on the Aventine; the Great Mother's on her
 * old podium after the fire of 3 CE; and Ceres's begun again over its ruin. Each finished
 * temple is `temple` (architecture.ts); what is drawn here stands on its very lines.
 *
 * Known of how they were built: Castor's podium, "a concrete core enclosed in tufa walls,
 * from which projected short spur walls", with travertine under the columns, and all of it
 * "covered with marble" (Platner and Ashby, p. 104); Mars's cella of peperino lined with
 * marble (p. 222); Concord's podium keeping the concrete of the temple before it (p. 140);
 * the Thunderer's walls of solid marble blocks (Pliny, Natural History 36.50).
 *
 * Guessed: how much stood in each year, the order of the work (the cella first, then the
 * columns from the back forwards, the entablature, the roof, and the podium's facing and the
 * steps last), and the cranes, scaffolds and yards.
 */
import * as THREE from 'three/webgpu'
import { ENTABLATURE, Frame, type Temple } from './architecture.ts'
import { C, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import {
  corners,
  type Crown,
  HIGH,
  type Raised,
  raiseCella,
  raiseCrown,
} from './raising.ts'
import { drumDown, shaft } from './sosianus.ts'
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
  clutter,
  COL,
  dirt,
  during,
  flat,
  heap,
  pit,
  planks,
  rising,
  shed,
  type Site,
  stack,
} from './worksite.ts'

/** Courses in a podium's height. */
const LOW = 9

/** How far each part has got. */
interface Stage {
  /** Years it stands so. */
  years: number
  /** What is left of the temple before it, by share. */
  old?: number
  /** The podium's courses, of LOW; how much of its length is faced, from the back; its steps. */
  base: number
  faced?: number
  steps?: boolean
  /** Courses of HIGH: the cella's walls, the front columns, those inside the porch, the flanks'. */
  cella?: number
  front?: number
  inner?: number
  flank?: number
  /** What lies on the porch and its ring; and on a crosswise cella. */
  crown?: Crown
  over?: Crown
  /** How far the roof is tiled, by share from the back. */
  tiled?: number
}

interface Program {
  stages: Stage[]
  /** The podium's stone, and the cella's before it is faced. */
  stone: THREE.Color
  wall?: THREE.Color
  /** Its yard before the front: how far out it may reach, and its sides' room for cranes. */
  yard: number
  beside: number
  /** The older temple's own remains. */
  old?: (F: Site, L: Lines, share: number) => void
}

interface Lines {
  w: number
  /** The podium: its back, its front at the head of the steps, and the steps' foot. */
  back: number
  brow: number
  front: number
  half: number
  /** Half its width before a crosswise cella, and where that ends along it. */
  porch: number
  across: number | null
  P: number
  /** A platform before it: how deep, how high. */
  platform: number
  low: number
  corners: boolean
  marble: THREE.Color
  R: Raised
  /** Its columns: where, and in which group. */
  columns: { u: number; v: number; at: 'front' | 'inner' | 'flank'; far: number }[]
  apse: number
}

/** The finished temple's own lines (architecture.ts `temple`). */
function lines(
  t: Temple,
  w: number,
  l: number,
  marble: THREE.Color,
  wall: THREE.Color,
): Lines {
  const [P, H] = [t.podium, t.column]
  const D = Math.min(t.diameter ?? Frame.diameter(H, t.order), w / (t.front * 1.9))
  const margin = t.margin ?? D * 0.85
  const [back, front] = [-l / 2, l / 2]
  const platform = t.platform ?? 0
  const flight = t.stairs === 'front' ? (t.flight ?? Math.min(l * 0.3, Frame.flight(P))) : 0
  const colFront = front - flight - platform - (t.brow ?? margin)
  const iw = (t.porchWidth ?? w) - 2 * margin
  const s = iw / (t.front - 1)
  const U = Array.from({ length: t.front }, (_, i) => -iw / 2 + s * i)
  const ring = t.plan === 'peripteral' || t.plan === 'sine-postico'
  const known = t.cellaDepth ? back + 0.3 + t.cellaDepth : null
  const across =
    t.cellaDepth && t.porchWidth && (t.cellaWidth ?? 0) > t.porchWidth
      ? back + 0.6 + t.cellaDepth
      : null
  const columns: Lines['columns'] = U.map((u) => ({
    u,
    v: colFront,
    at: 'front' as const,
    far: 0,
  }))
  const colBack = back + margin
  let door: number
  let rear = back + 0.3
  let side: number
  let antae = 0
  if (ring) {
    const n = t.flank! + (t.plan === 'sine-postico' ? 1 : 0)
    const sl = (colFront - colBack) / (n - 1)
    for (let j = 1; j < t.flank!; j++)
      for (const u of [U[0], U[t.front - 1]])
        columns.push({ u, v: colFront - sl * j, at: 'flank', far: j / (t.flank! - 1) })
    if (t.plan === 'peripteral') {
      for (const u of U.slice(1, -1)) columns.push({ u, v: colBack, at: 'flank', far: 1 })
      rear = colBack + s
    }
    for (let j = 1; j <= (t.inner ?? 0); j++)
      for (const u of [U[1], U[t.front - 2]])
        columns.push({ u, v: colFront - s * j, at: 'inner', far: 0 })
    door = colFront - s * ((t.inner ?? 0) + 2)
    side = (iw - 2 * s) / 2
    antae = s
    if (!t.inner) {
      // Its cella free within its ring, or within two of them.
      const two = t.dipteral ? 1 : 0
      if (two) {
        const at = (u: number, j: number) =>
          columns.push({ u, v: colFront - sl * j, at: 'inner', far: j / (n - 1) })
        for (let j = 1; j < n - 1; j++) for (const u of [U[1], U[t.front - 2]]) at(u, j)
        for (const j of [1, n - 2]) for (const u of U.slice(2, -2)) at(u, j)
      }
      rear = colBack + s * (two + 0.55)
      side = (iw - s * (two * 2 + 1.1)) / 2
      door = known !== null ? known + colBack - back + s * 0.55 : colFront - sl * (2 + two)
      antae = 0
    }
  } else {
    const rows = t.porch ?? 2
    const gap =
      t.porchGap ??
      (known !== null && rows > 1 ? (colFront - D * 0.9 - known) / (rows - 1) : s)
    for (let j = 1; j < rows; j++)
      for (const u of [U[0], U[t.front - 1]])
        columns.push({ u, v: colFront - gap * j, at: 'inner', far: 0 })
    door =
      known ??
      (t.porchGap ? colFront - gap * rows : colFront - s * (rows - 1) - D * 0.9) -
        (t.antae ?? 0)
    side = (t.cellaWidth ?? iw + D) / 2
    antae = t.antae ?? 0
  }
  const ext = D * 0.65
  const doorW = Math.min(side * 2 * 0.35, H * 0.34)
  return {
    w,
    back,
    brow: front - flight - platform,
    front,
    half: w / 2,
    porch: (across === null ? w : t.porchWidth!) / 2,
    across,
    P,
    platform,
    low: Math.min(P, t.platformH ?? P),
    corners: t.stairs === 'corners',
    marble,
    columns,
    apse: t.apse ? side * 0.56 : 0,
    R: {
      P,
      H,
      D,
      order: t.order,
      U,
      rows: [colFront, colFront - s],
      side,
      door,
      rear,
      thick: Math.min(1.3, side * 0.12),
      doorW,
      doorH: H * 0.7,
      flanks: [],
      behind: false,
      antae,
      wall,
      column: marble,
      top: marble,
      eu: across === null ? Math.max(iw / 2 + ext, side + 0.3) : iw / 2 + ext,
      eb: t.plan === 'peripteral' ? colBack - ext : across === null ? rear : door - 1,
      ef: colFront + ext,
      E: t.entablature ?? Math.max(1, H * ENTABLATURE),
    },
  }
}

function works(F: Frame, t: Temple, w: number, l: number, marble: THREE.Color, p: Program) {
  const L = lines(t, w, l, marble, p.wall ?? marble)
  const years = p.stages.reduce((n, s) => n + s.years, 0)
  let from = 0
  for (const [i, s] of p.stages.entries()) {
    during(F, years, from, from + s.years - 1, (S) => {
      if (s.old && p.old) p.old(S, L, s.old)
      base(S, L, s, p)
      cella(S, L, s, i)
      columns(S, L, s)
      crown(S, L, s)
      clutter(S, () => {
        men(S, L, s, p)
        yard(S, L, s, p, i)
      })
    })
    from += s.years
  }
}

/** The podium: walls of squared stone under the walls and columns, concrete between, then marble. */
function base(F: Site, L: Lines, s: Stage, p: Program) {
  const { P, half, porch, back, brow, front, across, marble } = L
  const c = P / LOW
  const deep = -F.deep
  const T = Math.min(2.2, half * 0.14)
  if (!s.base) {
    // The trench dug for it, boarded along its sides.
    flat(F, corners([-half, half, back, brow]), 0.06, RAW.earth, COL.earth)
    return
  }
  const cut = across ?? brow
  const blocks: Rect[] = [[-half, half, back, cut]]
  if (across !== null) blocks.push([-porch, porch, across, brow])
  const full = s.base >= LOW
  if (full)
    for (const r of blocks) {
      ashlar(F, r, deep, P, c, p.stone, false)
      flat(F, corners(r), P, RAW.concrete, COL.concrete)
    }
  else
    for (const [k, [u0, u1, v0, v1]] of blocks.entries()) {
      const n = Math.max(1, s.base - k * 2)
      const walls: [Rect, number][] = [
        [[u0, u1, v0, v0 + T], n + 0.6],
        [[u0, u0 + T, v0 + T, v1 - T], n],
        [[u1 - T, u1, v0 + T, v1 - T], n - 0.4],
        [[u0, u1, v1 - T, v1], n - 1],
      ]
      for (const [j, [r, m]] of walls.entries())
        if (m > 0) rising(F, r, 0, m, LOW, c, p.stone, 3 + j * 9 + k * 5, deep)
      // The walls that are to carry the cella, and the concrete poured round them in lifts.
      const { side, door } = L.R
      if (!k)
        for (const e of [-1, 1]) {
          const [a, b] = [e * (side - 1.9), e * (side + 0.3)].sort((x, y) => x - y)
          if (b < u1 - T - 0.5)
            ashlar(F, [a, b, v0 + T, Math.min(door, v1 - T)], 0, n * c, c, p.stone)
        }
      const lifts = 3
      for (let j = 0; j < lifts; j++) {
        const [a, b] = [j, j + 1].map((x) => v0 + T + ((v1 - v0 - 2 * T) * x) / lifts)
        const z = Math.max(0.15, (n - 1 - j * 0.9) * c)
        F.box(u0 + T, u1 - T, a, b, 0, z - 0.02, COL.concrete)
        flat(F, corners([u0 + T, u1 - T, a, b]), z, RAW.concrete, COL.concrete)
        if (j < lifts - 1)
          planks(
            F,
            [
              [u0 + T, b + 0.06],
              [u1 - T, b + 0.06],
            ],
            Math.max(0, z - c),
            z + 0.2,
            j + k,
          )
      }
    }
  // Its marble: a foot, slabs and a crown, hung from the back forwards.
  if (s.faced) {
    const to = back + (brow - back) * s.faced
    const hang = (m: number, v0: number, v1: number) => {
      const course = (out: number, z0: number, z1: number) =>
        F.box(-m - out, m + out, v0 - out, v1, z0, z1, marble, marble, true)
      course(0.24, deep, 0.42)
      course(0.12, 0.42, 0.62)
      course(0.05, 0.62, P - 0.5)
      course(0.12, P - 0.5, P - 0.32)
      course(0.25, P - 0.32, P + 0.02)
    }
    hang(half, back, Math.min(to, cut))
    if (across !== null && to > across) hang(porch, across, to)
  }
  if (full) stairs(F, L, s, p)
  else if (front - brow > 1)
    flat(F, corners([-porch, porch, brow, front]), 0.05, RAW.earth, COL.earth)
}

/** Its steps, or the platform before it: rough concrete, then marble. */
function stairs(F: Site, L: Lines, s: Stage, p: Program) {
  const { P, porch: m, brow, front, platform, low, marble } = L
  const deep = -F.deep
  const c = P / LOW
  if (platform) {
    const col = s.steps ? marble : p.stone
    if (s.steps) F.box(-m, m, brow, front - (L.corners ? 3 : 0), deep, low, col)
    else ashlar(F, [-m, m, brow, front - (L.corners ? 3 : 0)], deep, low, c, col)
    const run = Math.min(platform * 0.6, Frame.flight(P - low))
    if (s.steps) F.steps(-m * 0.76, m * 0.76, brow, brow + run, low, P, '+v', marble)
    else F.box(-m * 0.76, m * 0.76, brow, brow + run * 0.5, low, (low + P) / 2, SITE.core)
    if (L.corners) {
      const wide = 4
      F.box(-m + wide, m - wide, front - 3, front, deep, low, col)
      if (s.steps)
        for (const e of [-1, 1])
          F.steps(
            e < 0 ? -m : m - wide,
            e < 0 ? -m + wide : m,
            front - 3,
            front,
            0,
            low,
            e < 0 ? '-u' : '+u',
            marble,
          )
    }
    return
  }
  const run = front - brow
  if (s.steps) return void F.steps(-m, m, brow, front, 0, P, '+v', marble)
  const n = 4
  for (let k = 0; k < n; k++)
    F.box(
      -m,
      m,
      brow,
      brow + (run * (n - k)) / n - 0.3,
      k ? (P * k) / n - 0.4 : deep,
      (P * (k + 1)) / n - 0.4,
      SITE.core,
    )
}

function cella(F: Site, L: Lines, s: Stage, i: number) {
  const n = s.cella ?? 0
  if (!n) return
  // The marble goes on inside and out once the roof keeps the weather off it.
  const R = s.crown === 'tiles' ? { ...L.R, wall: L.marble } : L.R
  raiseCella(F, R, n, 3 + i * 0)
  if (L.apse) {
    const z = L.P + (L.R.H * Math.min(n, HIGH)) / HIGH
    F.drum(
      0,
      L.R.rear,
      L.apse,
      L.apse,
      -F.deep,
      z,
      12,
      R.wall,
      R.wall,
      Math.PI,
      Math.PI * 2,
    )
  }
}

/** Every column to its own height: the farthest back are ahead, and no two alike. */
function columns(F: Site, L: Lines, s: Stage) {
  const { R } = L
  F.b.fluted = true
  for (const [k, { u, v, at, far }] of L.columns.entries()) {
    const n = s[at] ?? 0
    if (!n) continue
    if (n >= HIGH) F.column(u, v, R.D, R.P, R.H, R.order, R.column)
    else {
      const m = Math.round(n + far * 6 - 3 + (lag(k * 7) - 0.5) * 7)
      shaft(F, u, v, R.P, R.H, Math.max(1, Math.min(HIGH - 1, m)), R.column, false, R.D)
    }
  }
  F.b.fluted = false
}

function crown(F: Site, L: Lines, s: Stage) {
  const { R } = L
  const to = R.eb + (R.ef - R.eb) * (s.tiled ?? 0.5)
  if (s.crown) raiseCrown(F, R, s.crown, to)
  if (!s.over || L.across === null) return
  // The crosswise cella's own, in a frame turned to look along it.
  const [a, b] = [R.rear - 0.3, R.door + 0.3]
  const S = F.sub(0, (a + b) / 2, Math.PI / 2) as Site
  const half = (b - a) / 2
  raiseCrown(
    S,
    {
      ...R,
      U: [-half, -half / 3, half / 3, half],
      rows: [R.side],
      eu: half,
      eb: -R.side - 0.3,
      ef: R.side + 0.3,
      rear: -R.side,
      door: R.side,
      order: 'tuscan',
    },
    s.over,
    R.side * (2 * (s.tiled ?? 0.5) - 1),
  )
}

/** Its cranes and scaffolds, for what is being done. */
function men(F: Site, L: Lines, s: Stage, p: Program) {
  const { P, half, porch, back, brow, front, R, marble } = L
  const top = P + R.H
  const out = half + p.beside
  const at = (v: number, z: number, stone: THREE.Color, e = 1, inn = 1.6) =>
    hoist(
      F,
      { foot: [e * out, v], spread: [0, 1], head: [e * (half - inn), v, z] },
      stone,
      0,
      4,
      0.25,
    )
  if (s.base < LOW) {
    at(back * 0.4, P + 7, p.stone, 1, 0.9)
    if (s.base > 3) at(brow * 0.5, P + 6, p.stone, -1, 0.9)
    return
  }
  const n = s.cella ?? 0
  if (n && !s.crown) {
    const h = P + (R.H * Math.min(HIGH, n + 2)) / HIGH
    scaffold(
      F,
      ringFaces([-R.side, R.side, R.rear, R.door], 1.25, [true, true, true, false]),
      P,
      h,
    )
    at((R.rear + R.door) / 2, h + 5, p.wall ?? marble, 1, half - R.side)
  }
  if (s.front || s.flank) {
    const mid = (R.door + brow) / 2
    if (!s.crown || s.crown === 'beams') at(mid, top + 5, marble, -1, 1.9)
  }
  if (s.crown && s.crown !== 'tiles') {
    at(back * 0.5, top + R.E + 4, marble, 1, 1.4)
    scaffold(
      F,
      [
        {
          a: [-porch, brow + 1.3],
          b: [porch, brow + 1.3],
          inward: [0, -1],
          reach: 1.2,
        },
      ],
      front - brow > 2 ? P - 1.6 : 0,
      top + R.E * 0.8,
    )
  }
  if (s.crown === 'tiles') {
    at(0, top + R.E + 4, C.roofTemple, 1, 1.2)
    if ((s.faced ?? 0) < 1) {
      const v = back + (brow - back) * (s.faced ?? 0)
      scaffold(
        F,
        ringFaces([-half, half, v, Math.min(brow, v + 14)], 1.2, [
          true,
          true,
          false,
          false,
        ]),
        0,
        P + 0.8,
      )
    }
  }
}

/** Its yard before the front: lime and stone while the walls go up, then marble and drums. */
function yard(F: Site, L: Lines, s: Stage, p: Program, i: number) {
  const { front, half, R, marble } = L
  const deep = p.yard
  const at = (u: number, v: number, turn = 0): Pt3 => F.sub(u * half, front + v, turn)
  dirt(F, [-half, half, front - 0.5, front + deep], 4 + i)
  const low = s.base < LOW
  if (low) {
    heap(at(-0.62, deep * 0.4), 2, 1.3, COL.pozzolana, i)
    heap(at(-0.28, deep * 0.46), 1.8, 1.1, COL.rubble, i + 4)
    pit(at(0.55, deep * 0.55))
    shed(at(0.05, deep * 0.72))
    stack(at(0.82, deep * 0.3), p.stone, 3, 2, i)
    return
  }
  const stone = s.crown === 'tiles' ? marble : i % 2 ? marble : (p.wall ?? marble)
  for (let k = 0; k < 3; k++)
    stack(
      at(-0.72 + k * 0.34, deep * (0.3 + (k % 2) * 0.32), lag(k + i) * 0.2),
      stone,
      2,
      2,
      k,
    )
  if (!s.crown || s.crown === 'beams')
    for (let k = 0; k < 5; k++)
      drumDown(
        at(0.4 + (k % 3) * 0.2, deep * (0.25 + 0.3 * Math.floor(k / 3))),
        R.D / 2,
        R.D * 1.1,
        marble,
      )
  else timbers(at(0.5, deep * 0.4, 0.1), Math.min(9, half), i)
  cart(at(0.1, deep * 0.8, 0.5), true, i)
  if (s.faced) heap(at(0.85, deep * 0.6), 1.4, 0.7, COL.chips, 9)
}

type Pt3 = Frame
type Works = (
  F: Frame,
  t: Temple,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) => void

/** From 25 to 3 BCE, slowly: Augustus is said to have joked about it (Dal Monte 2021, p. 405). */
export const marsWorks: Works = (F, t, w, l, face) =>
  works(F, t, w, l, face, {
    stone: C.travertine,
    wall: C.peperino,
    yard: 13,
    beside: 3.4,
    stages: [
      { years: 1, base: 0 },
      { years: 2, base: 3 },
      { years: 2, base: 6 },
      { years: 2, base: 9, cella: 4 },
      { years: 2, base: 9, cella: 10, flank: 4 },
      { years: 2, base: 9, cella: 17, flank: 11 },
      { years: 2, base: 9, cella: 24, flank: 18, inner: 6 },
      { years: 2, base: 9, cella: 24, flank: 24, inner: 24, front: 10 },
      { years: 2, base: 9, cella: 24, flank: 24, inner: 24, front: 24, crown: 'beams' },
      { years: 2, base: 9, cella: 24, flank: 24, inner: 24, front: 24, crown: 'ring' },
      { years: 2, base: 9, cella: 24, flank: 24, inner: 24, front: 24, crown: 'timbers' },
      {
        years: 1,
        base: 9,
        faced: 0.45,
        cella: 24,
        flank: 24,
        inner: 24,
        front: 24,
        crown: 'tiles',
        tiled: 0.55,
      },
      {
        years: 1,
        base: 9,
        faced: 1,
        steps: true,
        cella: 24,
        flank: 24,
        inner: 24,
        front: 24,
        crown: 'tiles',
        tiled: 0.85,
      },
    ],
  })

const COLS = { flank: HIGH, inner: HIGH, front: HIGH, cella: HIGH }

/** From 7 BCE to 5 CE, round the core of Metellus's podium. */
export const castorWorks: Works = (F, t, w, l, face) =>
  works(F, t, w, l, face, {
    stone: SITE.tufa,
    wall: C.travertine,
    yard: 8,
    beside: 3,
    old: remains,
    stages: [
      { years: 1, old: 1, base: 0 },
      { years: 1, old: 0.55, base: 2 },
      { years: 1, old: 0.3, base: 5 },
      { years: 1, base: 9, cella: 4 },
      { years: 1, base: 9, cella: 12, flank: 5 },
      { years: 1, base: 9, cella: 20, flank: 13, inner: 4 },
      { years: 1, base: 9, cella: 24, flank: 20, inner: 14, front: 8 },
      { years: 1, base: 9, ...COLS, crown: 'beams' },
      { years: 1, base: 9, ...COLS, crown: 'ring' },
      { years: 1, base: 9, ...COLS, crown: 'timbers' },
      { years: 1, base: 9, faced: 0.5, ...COLS, crown: 'tiles', tiled: 0.5 },
      { years: 1, base: 9, faced: 1, steps: true, ...COLS, crown: 'tiles', tiled: 0.85 },
    ],
  })

/** From 7 BCE to 9 CE, on what Opimius's podium left. */
export const concordWorks: Works = (F, t, w, l, face) =>
  works(F, t, w, l, face, {
    stone: SITE.tufa,
    wall: C.travertine,
    yard: 7,
    beside: 3,
    old: remains,
    stages: [
      { years: 1, old: 1, base: 0 },
      { years: 2, old: 0.6, base: 2 },
      { years: 2, old: 0.35, base: 5 },
      { years: 2, base: 9, cella: 6 },
      { years: 2, base: 9, cella: 14, inner: 3 },
      { years: 1, base: 9, cella: 21, inner: 13, front: 6 },
      { years: 1, base: 9, ...COLS, front: 16, over: 'ring' },
      { years: 1, base: 9, ...COLS, crown: 'beams', over: 'ring' },
      { years: 1, base: 9, ...COLS, crown: 'ring', over: 'timbers' },
      { years: 1, base: 9, faced: 0.3, ...COLS, crown: 'timbers', over: 'tiles' },
      {
        years: 2,
        base: 9,
        faced: 0.7,
        ...COLS,
        crown: 'tiles',
        over: 'tiles',
        tiled: 0.6,
      },
      {
        years: 1,
        base: 9,
        faced: 1,
        steps: true,
        ...COLS,
        crown: 'tiles',
        over: 'tiles',
        tiled: 0.9,
      },
    ],
  })

/** From 26 to 23 BCE, its walls of marble right through. */
export const tonansWorks: Works = (F, t, w, l, face) =>
  works(F, t, w, l, face, {
    stone: SITE.tufa,
    yard: 6,
    beside: 2.4,
    stages: [
      { years: 1, base: 4 },
      { years: 1, base: 9, cella: 11, inner: 3, front: 2 },
      { years: 1, base: 9, ...COLS, crown: 'ring' },
      { years: 1, base: 9, faced: 0.6, ...COLS, crown: 'tiles', tiled: 0.6 },
    ],
  })

/** From 26 to 21 BCE, Cornificius's Diana in her two rings of columns. */
export const dianaWorks: Works = (F, t, w, l, face) =>
  works(F, t, w, l, face, {
    stone: SITE.tufa,
    wall: C.travertine,
    yard: 7,
    beside: 3,
    stages: [
      { years: 1, base: 3 },
      { years: 1, base: 9, cella: 7, inner: 2 },
      { years: 1, base: 9, cella: 20, inner: 15, flank: 8, front: 3 },
      { years: 1, base: 9, ...COLS, crown: 'beams' },
      { years: 1, base: 9, faced: 0.3, ...COLS, crown: 'timbers' },
      { years: 1, base: 9, faced: 1, steps: true, ...COLS, crown: 'tiles', tiled: 0.7 },
    ],
  })

/** From 16 to 13 BCE, Minerva's. */
export const minervaWorks: Works = (F, t, w, l, face) =>
  works(F, t, w, l, face, {
    stone: SITE.tufa,
    wall: C.travertine,
    yard: 6,
    beside: 2.6,
    stages: [
      { years: 1, base: 6 },
      { years: 1, base: 9, cella: 15, flank: 10, front: 4 },
      { years: 1, base: 9, ...COLS, crown: 'ring' },
      { years: 1, base: 9, faced: 0.7, steps: true, ...COLS, crown: 'tiles', tiled: 0.6 },
    ],
  })

/** From 4 to 8 CE, on Metellus's podium, which the fire left. */
export const matrisWorks: Works = (F, t, w, l, face) =>
  works(F, t, w, l, face, {
    stone: SITE.core,
    wall: C.peperino,
    yard: 7,
    beside: 2,
    stages: [
      { years: 1, base: 9, steps: true, cella: 3 },
      { years: 1, base: 9, steps: true, cella: 13, inner: 6, front: 3 },
      { years: 1, base: 9, steps: true, ...COLS, crown: 'beams' },
      { years: 1, base: 9, steps: true, ...COLS, crown: 'timbers' },
      { years: 1, base: 9, steps: true, ...COLS, crown: 'tiles', tiled: 0.7 },
    ],
  })

/** From 8 CE and not done by 14: dedicated only in 17 (Tacitus, Annals 2.49). */
export const ceresWorks: Works = (F, t, w, l, face) =>
  works(F, t, w, l, face, {
    stone: SITE.tufa,
    wall: C.travertine,
    yard: 6,
    beside: 2.4,
    old: remains,
    stages: [
      { years: 1, old: 1, base: 0 },
      { years: 1, old: 0.45, base: 3 },
      { years: 1, base: 6 },
      { years: 1, base: 9, cella: 4 },
      { years: 1, base: 9, cella: 10, inner: 3 },
      { years: 1, base: 9, cella: 17, inner: 11, front: 5 },
      { years: 1, base: 9, cella: 24, inner: 20, front: 14 },
    ],
  })

/** The podium of the temple before, broken down from its front as the new one is begun. */
function remains(F: Site, L: Lines, share: number) {
  const { back, brow, half, P } = L
  const [nu, nv] = [5, 7]
  const m = half * 0.78
  const end = back + (brow - back) * 0.86
  const c = 0.6
  for (let j = 0; j < nv; j++)
    for (let k = 0; k < nu; k++) {
      const t = (j + 0.5) / nv
      const h = Math.round(((P * 0.9) / c) * (share * 1.25 - t * 0.6) - lag(j * 5 + k) * 2)
      if (h <= 0) continue
      const at = (x: number, n: number, a: number, b: number) => a + ((b - a) * x) / n
      const r: Rect = [
        at(k, nu, -m, m),
        at(k + 1, nu, -m, m),
        at(j, nv, back + 1.5, end),
        at(j + 1, nv, back + 1.5, end),
      ]
      ashlar(F, r, -F.deep, h * c, c, SITE.core)
    }
  if (share < 1) return
  for (let k = 0; k < 6; k++)
    drumDown(
      F.sub(-half * 0.5 + (k % 3) * 2.4, brow + 1.5 + Math.floor(k / 3) * 2),
      0.55,
      1.3,
      SITE.tufa,
    )
}
