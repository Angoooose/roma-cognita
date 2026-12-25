/**
 * The temple of the deified Julius, on a broad low platform with a speakers' stand for its
 * front, and that temple going up year by year from 42 BCE.
 *
 * Its plan is Richter's, measured on the ruin (JdI 4, 1889, pp. 138–147, and his plan on
 * p. 140): six columns 2.95 m apart and the middle pair 3.39; the temple 58 Roman feet wide on
 * a platform of 88, terraces beside it on the level of the stand, a flight of ten feet up
 * at each front corner, and steps on to the porch, 2.36 m higher; a cella across the whole
 * width, its side walls run forward as antae; the stand's front straight either side of a
 * half-round niche, where he counts seven ships' beaks on each side, in two rows.
 *
 * Of how it was built, the ruin shows "a hollow, vaulted core of concrete" (p. 139) with
 * travertine laid against it where the columns stand, and more travertine walls out under the
 * terraces. So the walls go up first, the concrete is cast between them over vaults, and the
 * temple comes after on the filled platform. Its columns and cornices were of white marble.
 * Dio has it founded in 42 (47.18.4), the beaks voted after Actium (51.19.2) and the
 * dedication in 29 (51.22.2).
 *
 * Guessed: how much stood in each year; Richter has the temple itself finished by 34, and here
 * the work goes on evenly to the end; the vaults' number and lines; the altar's form; the
 * balustrade, which only coins of Hadrian show; and the yard, its cranes and scaffolds.
 */
import type * as THREE from 'three/webgpu'
import { type Frame, type Order, PART, type Sculpture, temple } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import {
  corners,
  HIGH,
  mouth,
  type Raised,
  raiseCella,
  raiseCrown,
  raisePorch,
  ribs,
} from './raising.ts'
import { drumDown } from './sosianus.ts'
import { beak } from './statues.ts'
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
  coursed,
  cubes,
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

export interface Divus {
  /** The height of the platform, and of the temple's floor. */
  platform: number
  podium: number
  column: number
  diameter: number
  order: Order
  /** The columns' spacing, and the middle pair's. */
  bay: number
  middle: number
  /** The niche's radius. */
  niche: number
  /** Ships' beaks on the stand's front, on each side of the niche. */
  beaks: number
  sculpture: Sculpture
}

/** The temple's front and back edges from the platform's front, and half its width. */
const [EDGE, REAR, HALF] = [7.5, 25.9, 8.55]
/** The platform's back, from its front: it does not run on behind the temple. */
const DEEP = 26.5
/** The flights at the front corners: how wide, how far in, and the cheek outside them. */
const [WIDE, IN] = [2.95, 4.6]
/** Half the width of the steps up to the porch, and of the blocks either side of them. */
const [STEP, BLOCK] = [3.8, 5.6]
const ANTAE = 2.6
const TRAVERTINE = C.travertine

interface Lines {
  d: Divus
  half: number
  front: number
  back: number
  marble: THREE.Color
}

const lines = (d: Divus, w: number, l: number, marble: THREE.Color): Lines => ({
  d,
  half: w / 2,
  front: l / 2,
  back: l / 2 - DEEP,
  marble,
})

/** The line of the platform's front from its left corner to its right, in round the flights and the niche. */
function frontLine({ d, half, front }: Lines): Pt[] {
  const n = 14
  const niche = Array.from({ length: n + 1 }, (_, k): Pt => {
    const a = Math.PI + (k / n) * Math.PI
    return [Math.cos(a) * d.niche, front + Math.sin(a) * d.niche]
  })
  const wing: Pt[] = [
    [HALF, front],
    [HALF, front - IN],
    [HALF + WIDE, front - IN],
    [HALF + WIDE, front],
    [half, front],
  ]
  return [...wing.map(([u, v]): Pt => [-u, v]).reverse(), ...niche, ...wing]
}

/** The platform, faced in marble, with its flights, its balustrade and `beaks` a side. */
function platform(F: Frame, L: Lines, beaks: number) {
  const { d, half, front, back, marble } = L
  const z = d.platform
  const line = frontLine(L)
  const ring: Pt[] = [...line, [half, back], [-half, back]]
  for (let i = 0; i < ring.length; i++) {
    const [p, q] = [ring[i], ring[(i + 1) % ring.length]]
    F.quad([...p, -F.deep], [...q, -F.deep], [...q, z], [...p, z], marble)
  }
  flat(F, ring, z, RAW.ashlar, marble)
  // Mouldings at the foot and the head of its straight faces.
  const course = (u0: number, u1: number, v0: number, v1: number) => {
    F.box(u0, u1, v0, v1, -F.deep, 0.35, marble)
    F.box(u0, u1, v0, v1, z - 0.32, z, marble, marble, true)
  }
  const o = 0.16
  for (const e of [-1, 1]) {
    const across = (a: number, b: number, v0: number, v1: number) =>
      course(Math.min(e * a, e * b), Math.max(e * a, e * b), v0, v1)
    across(d.niche, HALF, front - 0.1, front + o)
    across(HALF + WIDE, half + o, front - 0.1, front + o)
    across(half, half + o, back, front)
    const [a, b] = [e * HALF, e * (HALF + WIDE)]
    F.steps(Math.min(a, b), Math.max(a, b), front - IN, front, 0, z, '+v', marble)
  }
  // The niche's floor, a step up, and the altar.
  const floor = Array.from({ length: 13 }, (_, k): Pt => {
    const a = Math.PI + (k / 12) * Math.PI
    return [Math.cos(a) * d.niche, front + Math.sin(a) * d.niche]
  })
  flat(F, floor, 0.45, RAW.ashlar, marble)
  F.quad(
    [-d.niche, front, 0],
    [d.niche, front, 0],
    [d.niche, front, 0.45],
    [-d.niche, front, 0.45],
    marble,
  )
  const v = front - d.niche * 0.42
  F.drum(0, v, 1.05, 1.05, 0.45, 0.65, 16, marble, marble)
  F.drum(0, v, 0.85, 0.85, 0.65, 1.5, 16, marble, marble)
  F.drum(0, v, 1, 1, 1.5, 1.68, 16, marble, marble, 0, Math.PI * 2, true)
  hung(F, L, beaks)
  // The balustrade round the stand and along the terraces.
  const rail = (p: Pt, q: Pt) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    const n = Math.max(1, Math.round(len / 1.5))
    const on = (t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
    const t = 0.09
    const bar = (z0: number, z1: number) =>
      F.box(
        Math.min(p[0], q[0]) - t,
        Math.max(p[0], q[0]) + t,
        Math.min(p[1], q[1]) - t,
        Math.max(p[1], q[1]) + t,
        z0,
        z1,
        marble,
        marble,
        true,
      )
    bar(z, z + 0.14)
    bar(z + 0.82, z + 0.95)
    for (let k = 0; k <= n; k++) {
      const [u, w] = on(k / n)
      F.box(u - 0.11, u + 0.11, w - 0.11, w + 0.11, z, z + 0.95, marble)
      // Lattice between the posts.
      if (k === n) break
      const [a, b] = [on((k + 0.07) / n), on((k + 0.93) / n)]
      for (const [s, e] of [
        [0.14, 0.82],
        [0.82, 0.14],
      ])
        F.quad(
          [...a, z + s - 0.04],
          [...b, z + e - 0.04],
          [...b, z + e + 0.04],
          [...a, z + s + 0.04],
          marble,
        )
    }
  }
  for (const e of [-1, 1]) {
    rail([e * (half - 0.2), back + 0.2], [e * (half - 0.2), front - 0.2])
    rail([e * (HALF - 0.2), front - IN + 0.3], [e * (HALF - 0.2), front - 0.2])
    rail([e * (d.niche + 0.3), front - 0.2], [e * (HALF - 0.4), front - 0.2])
  }
  // The steps on to the porch, between two blocks.
  const foot = front - EDGE + 2.4
  F.steps(-STEP, STEP, front - EDGE, foot, z, d.podium, '+v', marble)
  for (const e of [-1, 1]) {
    const [a, b] = [e * STEP, e * BLOCK]
    F.box(
      Math.min(a, b),
      Math.max(a, b),
      front - EDGE,
      foot + 0.1,
      z,
      d.podium - 0.3,
      marble,
    )
  }
}

/** Ships' beaks on the stand's front, in two rows, the upper between those below. */
function hung(F: Frame, { d, front }: Lines, beaks: number) {
  const low = Math.ceil(d.beaks / 2)
  const step = (HALF - d.niche) / low
  for (const e of [-1, 1])
    for (let k = 0; k < beaks; k++) {
      const upper = k >= low
      const u = d.niche + step * (upper ? k - low + 1 : k + 0.5)
      beak(F, e * u, front, d.platform * (upper ? 0.66 : 0.3), 0.95, PART.bronze)
    }
}

/** The temple itself on its podium, its front `EDGE` behind the platform's. */
function above(F: Frame, { d, front, marble }: Lines, shade: THREE.Color) {
  const long = REAR - EDGE
  temple(
    F.sub(0, front - EDGE - long / 2),
    {
      plan: 'prostyle',
      front: 6,
      porch: 2,
      porchGap: d.bay,
      antae: ANTAE,
      order: d.order,
      column: d.column,
      diameter: d.diameter,
      margin: HALF - (d.bay * 4 + d.middle) / 2,
      brow: 1,
      middle: d.middle,
      podium: d.podium,
      stairs: 'none',
      sculpture: d.sculpture,
    },
    HALF * 2,
    long,
    marble,
    shade,
  )
}

export function divus(
  F: Frame,
  d: Divus,
  w: number,
  l: number,
  marble: THREE.Color,
  shade: THREE.Color,
) {
  const L = lines(d, w, l, marble)
  platform(F, L, d.beaks)
  above(F, L, shade)
}

// --- going up ---------------------------------------------------------------------------------

const YEARS = 13
/** The years as they are drawn: 42; 41–40; 39; 38; 37; 36–35; 34; 33; 32; 31; 30 BCE. */
const PHASES: [number, number][] = [
  [0, 0],
  [1, 2],
  [3, 3],
  [4, 4],
  [5, 5],
  [6, 7],
  [8, 8],
  [9, 9],
  [10, 10],
  [11, 11],
  [12, 12],
]
/** Courses of the platform's walls and of the podium's, each half a metre; and the core's height. */
const COURSE = 0.5
const LOW = [1, 3, 5, 7]
const TALL = [1, 3, 6, 10]
const CORE = [0, 0.4, 2, 4]
const CELLA = [0, 0, 0, 0, 3, 13, HIGH]
const PORCH = [
  [0, 0],
  [6, 12],
  [HIGH, HIGH],
]

export function divusWorks(
  F: Frame,
  d: Divus,
  w: number,
  l: number,
  marble: THREE.Color,
  shade: THREE.Color,
) {
  const L = lines(d, w, l, marble)
  const { front } = L
  const out = (d.bay * 4 + d.middle) / 2
  const right = [d.middle / 2, d.middle / 2 + d.bay, out]
  const v0 = front - EDGE - 1
  const side = out + d.diameter / 2
  const door = v0 - 2 * d.bay - ANTAE
  const rear = front - REAR + 0.3
  const R: Raised = {
    P: d.podium,
    H: d.column,
    D: d.diameter,
    order: d.order,
    U: [...right.map((u) => -u).reverse(), ...right],
    rows: [v0, v0 - d.bay],
    side,
    door,
    rear,
    thick: 0.9,
    doorW: 3.6,
    doorH: d.column * 0.7,
    flanks: [],
    behind: false,
    antae: ANTAE,
    wall: TRAVERTINE,
    column: marble,
    top: marble,
    eu: side + 0.3,
    eb: rear,
    ef: v0 + d.diameter * 0.65,
    E: d.column * 0.24,
  }
  for (const [i, [a, z]] of PHASES.entries())
    during(F, YEARS, a, z, (S) => {
      if (i === 10) {
        platform(S, L, 4)
        above(S, L, shade)
      } else {
        if (i < 4) rise(S, L, R, i)
        else raised(S, L, i)
        raiseCella(S, R, CELLA[Math.min(i, 6)], 5)
        if (i > 3) raisePorch(S, R, PORCH[Math.min(i, 6) - 4])
        if (i > 5) raiseCrown(S, R, (['beams', 'ring', 'timbers', 'tiles'] as const)[i - 6])
      }
      clutter(S, () => {
        men(S, L, R, i)
        yard(S, L, i)
      })
    })
}

/** The first years: the walls of travertine in the ground opened for them, and the core between. */
function rise(F: Site, L: Lines, R: Raised, i: number) {
  const { d, half, front, back } = L
  const c = COURSE
  const deep = -F.deep
  const [e0, e1] = [front - REAR, front - EDGE]
  flat(
    F,
    corners([-half - 0.8, half + 0.8, back - 0.8, front + 0.8]),
    0.06,
    RAW.earth,
    COL.pit,
  )
  // Under the terraces and the stand; then round the core, thickest under the columns.
  const low: Rect[] = [
    [-half, -half + 1.1, back, front - 0.9],
    [half - 1.1, half, back, front - 0.9],
    [-half, -HALF - WIDE + 0.1, front - 0.9, front],
    [HALF + WIDE - 0.1, half, front - 0.9, front],
    [-HALF, -d.niche, front - 1.1, front],
    [d.niche, HALF, front - 1.1, front],
  ]
  const tall: Rect[] = [
    [-HALF, HALF, e0, e0 + 1.4],
    [-HALF, -HALF + 1.7, e0 + 1.4, e1 - 2],
    [HALF - 1.7, HALF, e0 + 1.4, e1 - 2],
    [-HALF, HALF, e1 - 2, e1],
    [-HALF + 1.7, HALF - 1.7, R.door - 1.1, R.door + 0.3],
  ]
  for (const [k, r] of low.entries())
    rising(F, r, 0, LOW[i], d.platform / c, c, TRAVERTINE, k * 5 + i, deep)
  for (const [k, r] of tall.entries())
    rising(F, r, 0, TALL[i] + (k ? 0 : 0.6), d.podium / c, c, TRAVERTINE, k * 7 + i, deep)
  // The niche: concrete behind boards bent to its curve.
  if (i > 1) {
    const n = 10
    const arc = (r: number) =>
      Array.from({ length: n + 1 }, (_, k): Pt => {
        const a = Math.PI + (k / n) * Math.PI
        return [Math.cos(a) * r, front + Math.sin(a) * r]
      })
    const z = LOW[i] * c - 0.3
    F.ring(
      0,
      front,
      d.niche,
      d.niche + 0.9,
      deep,
      z,
      14,
      COL.concrete,
      COL.concrete,
      Math.PI,
      Math.PI * 2,
    )
    planks(F, arc(d.niche - 0.06), 0, z + 0.3, 5)
  }
  if (!i) {
    // Older blocks of tufa found on the spot, their own way round, cut to the new line.
    const S = F.sub(half - 2.4, back + 6, 0.148)
    ashlar(S, [-1.1, 1.1, -4, 4], 0, 0.9, 0.45, SITE.tufa)
    return
  }
  // The core in lifts, its rooms left open under their centering.
  const level = CORE[i]
  const [a, b] = [e0 + 1.4, R.door - 1.1]
  const cast = (r: Rect, z: number) => {
    F.box(r[0], r[1], r[2], r[3], 0, z - 0.02, COL.concrete)
    flat(F, corners(r), z, RAW.concrete, COL.concrete)
  }
  const inner = HALF - 1.7
  const rooms: [number, number][] = [
    [-5.4, -1.9],
    [1.9, 5.4],
  ]
  cast([-inner, inner, R.door + 0.3, e1 - 2], Math.max(0.3, level - 0.5))
  if (i < 3) {
    cast([-inner, -5.4, a, b], level)
    cast([-1.9, 1.9, a, b], level)
    cast([5.4, inner, a, b], level + 0.2)
    if (i > 1)
      for (const [k, [u0, u1]] of rooms.entries())
        ribs(F, [u0, u1, a + k * 1.6, b], level - 0.4, 1.7)
    return
  }
  // The vaults buried, all but the last corner.
  cast([-inner, inner, a, b], level)
  planks(
    F,
    [
      [-inner, b + 0.05],
      [inner, b + 0.05],
    ],
    level - 0.4,
    level + 0.3,
    7,
  )
  // Behind the terraces' walls rubble and earth thrown in.
  for (const e of [-1, 1]) {
    const [u0, u1] = e < 0 ? [-half + 1.1, -HALF] : [HALF, half - 1.1]
    flat(F, corners([u0, u1, back + 0.4, front - IN]), 2.2, RAW.earth, COL.earth)
    F.box(u0, u1, front - IN - 0.4, front - IN, 0, 2.2, COL.rubble)
  }
}

/** The platform and the podium built to their height, and faced in their last years. */
function raised(F: Site, L: Lines, i: number) {
  const { d, half, front, back, marble } = L
  const z = d.platform
  const c = COURSE
  const line = frontLine(L)
  const ring: Pt[] = [...line, [half, back], [-half, back]]
  const faced = i > 8
  if (faced)
    for (let k = 0; k < ring.length; k++) {
      const [p, q] = [ring[k], ring[(k + 1) % ring.length]]
      F.quad([...p, -F.deep], [...q, -F.deep], [...q, z], [...p, z], marble)
    }
  else {
    coursed(F, [...ring, ring[0]], -F.deep, 0, c, TRAVERTINE)
    coursed(F, [...ring, ring[0]], 0, z, c, TRAVERTINE)
  }
  flat(F, ring, z, faced ? RAW.ashlar : RAW.concrete, faced ? marble : COL.concrete)
  const [e0, e1] = [front - REAR, front - EDGE]
  ashlar(F, [-HALF, HALF, e0, e1], z, d.podium, c, i > 7 ? marble : TRAVERTINE)
  // The flights and the steps to the porch: a slope of concrete, then their treads.
  const foot = e1 + 2.4
  for (const e of [-1, 1]) {
    const [a, b] = [e * HALF, e * (HALF + WIDE)]
    const [u0, u1] = [Math.min(a, b), Math.max(a, b)]
    if (i > 7) F.steps(u0, u1, front - IN, front, 0, z, '+v', faced ? marble : TRAVERTINE)
    else if (i > 4)
      for (let k = 0; k < 3; k++)
        F.box(
          u0,
          u1,
          front - IN,
          front - IN + (IN * (3 - k)) / 3 - 0.3,
          (z * k) / 3 - (k ? 0.3 : F.deep),
          (z * (k + 1)) / 3 - 0.3,
          SITE.core,
        )
    else mouth(F, (u0 + u1) / 2, front - IN + 0.03, 1.6, 0, 1.9)
  }
  if (i > 7) F.steps(-STEP, STEP, e1, foot, z, d.podium, '+v', faced ? marble : TRAVERTINE)
  else if (i > 4) F.box(-STEP, STEP, e1, e1 + 1.1, z, z + 1.1, SITE.core)
}

/** Its cranes and scaffolds. */
function men(F: Site, L: Lines, R: Raised, i: number) {
  const { d, half, front, back } = L
  const [e0, e1] = [front - REAR, front - EDGE]
  const eaves = d.podium + d.column + R.E
  const crane = (
    foot: Pt,
    spread: Pt,
    head: number[],
    stone: THREE.Color,
    z0 = 0,
    hang = 3.4,
    stay = 0.25,
  ) => hoist(F, { foot, spread, head }, stone, z0, hang, stay)
  if (i === 0) return
  if (i < 4) {
    crane([-3, front + 5.6], [1, 0], [-3, front - 1, 7.6 + i], TRAVERTINE)
    if (i > 1)
      scaffold(F, ringFaces([-HALF, HALF, e0, e1], 1.2, [false, false, false, true]), 0, 5)
    return
  }
  if (i < 10) {
    const top = [d.podium + 2, d.podium + 7, eaves, eaves + 0.6, eaves + 1, eaves + 0.6][
      i - 4
    ]
    const every = i < 9
    scaffold(
      F,
      ringFaces([-HALF, HALF, e0, i < 7 ? R.door : e1], 1.2, [true, true, i > 6, every]),
      d.platform,
      top,
    )
  }
  const lift: [Pt, number][] = [
    [[-6.2, e1 + 5], 14],
    [[-6.2, e1 + 5], 20],
    [[-6.2, e1 + 5], 22],
    [[-6.2, e1 + 5], 24],
    [[-6.2, e1 + 5], 25],
  ]
  if (i < 9) {
    const [foot, h] = lift[i - 4]
    crane(foot, [1, 0], [foot[0], e1 - 1, h], L.marble, d.platform, 4)
  }
  if (i === 5 || i === 6)
    crane([half + 5, -6], [0, 1], [R.side - 0.4, -6, eaves + 3], TRAVERTINE, 0, 5, 0.15)
  if (i === 9)
    scaffold(
      F,
      [{ a: [-half, front + 1.3], b: [half, front + 1.3], inward: [0, -1], reach: 1.1 }],
      0,
      d.platform + 1,
    )
  if (i === 10) {
    // The upper beaks still to hang: poles before the right wing, and a crane by the left.
    scaffold(
      F,
      [
        {
          a: [d.niche - 0.4, front + 1.9],
          b: [HALF + 0.4, front + 1.9],
          inward: [0, -1],
          reach: 1.7,
        },
      ],
      0,
      d.platform + 0.6,
    )
  }
  void back
}

/** Its yard on the edge of the Forum's paving. */
function yard(F: Site, L: Lines, i: number) {
  const { front, half, marble } = L
  const at = (u: number, v: number, turn = 0) => F.sub(u, front + v, turn)
  if (i < 10) dirt(F, [-half - 0.6, half + 0.6, front - 0.4, front + (i < 9 ? 8.5 : 4)], 9)
  if (i === 0) {
    // The Forum's paving lifted and stacked, and the first loads in.
    for (let k = 0; k < 3; k++) stack(at(-9 + k * 4.2, 3.4, 0.08 * k), TRAVERTINE, 2, 2, k)
    heap(at(5, 4), 2.3, 1.5, COL.earth, 2)
    heap(at(9.6, 3.6), 1.9, 1.1, COL.earth, 5)
    cart(at(1, 6.6, 0.4), true, 3)
    return
  }
  if (i < 4) {
    heap(at(4.4, 3), 1.8, 1.1, COL.pozzolana, i)
    heap(at(8, 3.2), 1.7, 1, COL.rubble, i + 3)
    cubes(at(11, 3.2), i)
    pit(at(8.6, 6.6))
    shed(at(-9.6, 6, Math.PI))
    for (let k = 0; k < 2; k++)
      stack(at(-10 + k * 4.6, 2.6, lag(k + i) * 0.16), TRAVERTINE, 2, 2, k + i)
    return
  }
  if (i > 8) {
    if (i === 10) {
      // Beaks lying ready to be hung.
      for (let k = 0; k < 3; k++)
        beak(at(5 + k * 1.8, 2.6, 0.2 * k - 0.2), 0, 0, 0.45, 0.95, PART.bronze)
      timbers(at(9.4, 4.4, Math.PI / 2), 5, 3)
    } else {
      for (let k = 0; k < 3; k++) stack(at(-8 + k * 7, 2.6, 0.1 * k), marble, 2, 1, k)
      heap(at(9.6, 2.4), 1.3, 0.7, COL.chips, 4)
    }
    return
  }
  for (let k = 0; k < 3; k++)
    stack(
      at(-1 + k * 4.6, 2.4 + (k % 2) * 2.4, lag(k + i) * 0.2),
      k % 2 ? TRAVERTINE : marble,
      2,
      1 + (k % 2),
      k + i,
    )
  if (i < 7)
    for (let k = 0; k < 5; k++)
      drumDown(
        at(-10 + (k % 2) * 1.8, 1.4 + k * 1.3, 0.1 * k),
        L.d.diameter / 2,
        1.3,
        marble,
      )
  else timbers(at(-9, 4.4, Math.PI / 2), 8, i)
  heap(at(10.6, 5.6), 1.5, 0.8, COL.chips, i)
  cart(at(4, 6.8, 0.3), i % 2 === 0, i)
}
