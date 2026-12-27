/**
 * The Mausoleum of Augustus above its outer wall: the works of 26 to 23 BCE, and the tomb
 * finished. What came before is mausoleum.ts's, which has the rings this stands on.
 *
 * It is von Hesberg's restoration, measured on his elevation (Hesberg and Panciera, Das
 * Mausoleum des Augustus, 1994, Abb. 49, reproduced in the METU thesis `ozdengiz-mausoleum`,
 * fig. 26): inside the outer wall the mound climbs in terraces stepped by two low walls, on
 * the fourth ring and the third, to a drum on the second, which has a Doric entablature with
 * shields and a parapet; on that a second mound, and on its summit the statue on a tall base.
 * The passages are vaulted at three heights 11.5 m apart, the mound's foot at the third.
 *
 * Attested are "a mound of earth raised upon a high foundation of white marble … covered to
 * the top with ever-green shrubs", and the bronze Augustus on the summit (Strabo 5.3.8);
 * found were blocks of the entablature, a piece of a shield and one of a laurel in relief
 * (the thesis, p. 39). The rest is reconstruction: which ring the drum stood on, the
 * terraces, where the marble went, the pavement's extent. The bushes are low because tall
 * cypresses would have hidden the drum and the statue. The order of these works, the
 * cranes and the yard are guesses.
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { ALWAYS, CARVED, LIFT, type Pt, RAW, SKIN, STONE } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import {
  arc,
  cornice,
  COURSES,
  DOOR,
  FLOOR,
  foot,
  ground,
  off,
  raise,
  ramp,
  ring,
  RING,
  SOUTH,
  SPRING,
  stones,
  TOP,
  yard,
  YEARS,
} from './mausoleum.ts'
import { togatus } from './statues.ts'
import { beam, hoist, lag, SITE_COLOURS as SITE } from './works.ts'
import { as, at, block, clutter, COL, flat, heap, pit, shed, stack } from './worksite.ts'

const TAU = Math.PI * 2
const MARBLE = STONE.marble.face
const BRONZE = new THREE.Color('#96805A')
const TURF = new THREE.Color('#ffffff')
const LAUREL = new THREE.Color('#E6E2D8')

/** The heads of the passages' vaults, one over another. */
const VAULTS = [FLOOR + 12, FLOOR + 23.1, FLOOR + 34.7]
/** The terraces: each from its foot (radius, height) to its head. */
const SLOPES: [Pt, Pt][] = [
  [
    [RING.five[1], TOP - 0.4],
    [RING.four[1], 17.8],
  ],
  [
    [RING.four[0], 19.1],
    [RING.three[1], 21.5],
  ],
  [
    [22.4, 22.5],
    [15.2, 24.9],
  ],
]
/** The two low walls the terraces are stepped by: their faces, and their feet and tops. */
const STEPS = [
  { r: RING.four, z: [17.4, 19.4] },
  { r: [22.4, RING.three[1]], z: [21.2, 22.7] },
] as const
/** The drum: its face, the foot of its courses, how many, and what is over them. */
const DRUM = { r: 14.8, z: 25.6, courses: 10, frieze: 32.6, parapet: 34.9, top: 36.8 }
/** The mound on it, and the statue's base. */
const MOUND = { r: 13.9, z: 36.4, head: 4.6, top: 42.4 }
const SUMMIT = { steps: 5, from: 4.8, to: 2.3, z: 43.4, base: 1.45, top: 45.5, statue: 6 }
/** Half as wide as the marble round the door, as an angle: "c. 20 m on each side". */
const FACED = 20 / RING.face
/** Half as wide as the pavement round it, metres. */
const PAVED = 60
/** Triglyphs round the drum, and a shield on every fourth space between them. */
const TRIGLYPHS = 64

/** How far each part had got, as shares of the way round it: by guess, but in the order a part must follow what bears it. */
interface Late {
  /** The outer cornice; the low walls; the terraces' earth, from the foot up; the bushes on them. */
  cornice: number
  steps: [number, number]
  slopes: [number, number, number]
  planted: [number, number, number]
  /** The highest vaults cast, and courses of the drum over the last of them. */
  vaults: 0 | 1 | 2
  drum: number
  entablature: number
  parapet: number
  /** How high its mound is heaped, and whether the summit is built. */
  mound: number
  summit: boolean
  marble: number
  /** The pavement laid, from the back forward: how far along the front's axis. */
  paved: number | null
  ramp: boolean
}

const LATE: Late[] = [
  {
    cornice: 1,
    steps: [0.6, 0],
    slopes: [0.55, 0, 0],
    planted: [0, 0, 0],
    vaults: 0,
    drum: 0,
    entablature: 0,
    parapet: 0,
    mound: 0,
    summit: false,
    marble: 0,
    paved: null,
    ramp: true,
  },
  {
    cornice: 1,
    steps: [1, 0.7],
    slopes: [1, 0.6, 0],
    planted: [0, 0, 0],
    vaults: 1,
    drum: 6,
    entablature: 0,
    parapet: 0,
    mound: 0,
    summit: false,
    marble: 0.5,
    paved: null,
    ramp: true,
  },
  {
    cornice: 1,
    steps: [1, 1],
    slopes: [1, 1, 0.6],
    planted: [0.6, 0, 0],
    vaults: 2,
    drum: DRUM.courses,
    entablature: 0.55,
    parapet: 0,
    mound: 0.3,
    summit: false,
    marble: 1,
    paved: -4,
    ramp: false,
  },
  {
    cornice: 1,
    steps: [1, 1],
    slopes: [1, 1, 1],
    planted: [1, 1, 0.5],
    vaults: 2,
    drum: DRUM.courses,
    entablature: 1,
    parapet: 0.75,
    mound: 1,
    summit: false,
    marble: 1,
    paved: 26,
    ramp: false,
  },
]
const DONE: Late = {
  ...LATE[3],
  planted: [1, 1, 1],
  parapet: 1,
  summit: true,
  paved: PAVED,
}

export function mausoleum(F: Frame, face: THREE.Color) {
  const b = F.b
  const W = b.works
  if (!W) return tomb(F, face, DONE)
  const occludes = b.occludes
  b.rise = null
  const stages = YEARS.length + LATE.length
  for (let y = Math.max(W.from, W.first); y <= Math.min(W.to, W.last); y++) {
    b.dates = [y, y, 1, 0]
    const i = Math.round(((y - W.from) / Math.max(1, W.years - 1)) * (stages - 1))
    if (i < YEARS.length) raise(F, face, i)
    else site(F, face, i - YEARS.length)
  }
  b.occludes = occludes
  if (W.last > W.to) {
    b.dates = [Math.max(W.first, W.to + 1), W.last, 1, 0]
    b.works = null
    tomb(F, face, DONE)
    b.works = W
  }
  b.dates = ALWAYS
}

/** Its state in one of the later years of its works, and the site round it. */
function site(F: Frame, face: THREE.Color, k: number) {
  const s = LATE[k]
  F.b.occludes = true
  tomb(F, face, s)
  if (s.ramp) ramp(F, TOP - 0.5)
  F.b.occludes = false
  ground(F)
  cranes(F, face, k)
  if (s.paved === null) yard(F, face, 3)
  else lastYard(F, face, k)
}

/** Whether a share of the way round, counted from a little past the door, is done at an angle. */
function reaches(a: number, share: number) {
  const t = ((((a - SOUTH - 0.7) / TAU) % 1) + 1) % 1
  return t < share
}

/** What `share` of the way round is, as an arc; the rest of it. */
const round = (share: number): [number, number] => [
  SOUTH + 0.7,
  SOUTH + 0.7 + TAU * Math.min(1, share),
]
const rest = (share: number): [number, number] => [round(share)[1], SOUTH + 0.7 + TAU]

function tomb(F: Frame, face: THREE.Color, s: Late) {
  foot(F, face)
  const door: [number, number] = [SOUTH, off(DOOR.half, RING.face)]
  const wall = [RING.five[1], RING.face] as const
  ring(F, wall, SPRING, () => COURSES, face, [door])
  const [d0, d1] = [SOUTH - door[1], SOUTH + door[1]]
  const lintel = SPRING + DOOR.courses * LIFT
  stones(F, wall, [d0, d1], [lintel, SPRING + COURSES * LIFT], face)
  cornice(F, face, (a) => reaches(a, s.cornice))
  entrance(F, s, lintel)
  terraces(F, face, s)
  drum(F, face, s)
  summit(F, s)
  if (s.paved !== null) pavement(F, face, s.paved)
}

/** The marble either side of the door, its laurels and the shield over it, and the door shut. */
function entrance(F: Frame, s: Late, lintel: number) {
  F.door(0, RING.face - 0.25, 3, FLOOR, lintel - FLOOR - 0.5, MARBLE)
  F.box(-DOOR.half, DOOR.half, 42, RING.face - 0.35, FLOOR, lintel, PART.dark)
  if (!s.marble) return
  const [r0, r1] = [RING.face - 0.02, RING.face + 0.1]
  const [gap, end] = [off(DOOR.half + 0.45, r1), FACED * s.marble]
  const head = SPRING + COURSES * LIFT
  for (const e of [-1, 1]) {
    const a = [SOUTH + e * gap, SOUTH + e * end].sort((p, q) => p - q) as [number, number]
    stones(F, [r0, r1], a, [SPRING, head], MARBLE, a[0], false)
  }
  stones(F, [r0, r1], [SOUTH - gap, SOUTH + gap], [lintel, head], MARBLE, SOUTH, false)
  if (s.marble < 1) return
  for (const e of [-1, 1]) {
    const S = F.sub(...at(r1, SOUTH + e * 0.105), -e * 0.105)
    laurel(S, 3.4)
  }
  shield(F.sub(0, r1 + 0.02), 0, lintel + 1.6, 0.8)
}

/** A laurel tree in low relief on a wall facing +v, from z up. */
function laurel(F: Frame, z: number) {
  const leaf = (u: number, h: number, a: number, l: number) => {
    const [x, y] = [Math.sin(a) * l, Math.cos(a) * l]
    const [p, q] = [Math.cos(a) * l * 0.2, -Math.sin(a) * l * 0.2]
    const [m, n] = [u + x / 2, h + y / 2]
    F.tri([u, 0.02, h], [m + p, 0.12, n + q], [u + x, 0.04, h + y], LAUREL)
    F.tri([u, 0.02, h], [u + x, 0.04, h + y], [m - p, 0.12, n - q], LAUREL)
  }
  F.box(-0.09, 0.09, 0, 0.1, z, z + 2.6, LAUREL)
  for (let i = 0; i < 9; i++) {
    const h = z + 1 + i * 0.3
    const l = 1.15 - Math.abs(i - 3) * 0.11
    for (const e of [-1, 1]) {
      leaf(0, h, e * 1.05, l)
      leaf(e * 0.35, h + 0.12, e * 0.5, l * 0.62)
    }
  }
  leaf(0, z + 3.4, 0, 0.8)
}

/** A round shield on a wall facing +v, its rim and boss. */
function shield(F: Frame, u: number, z: number, r: number, col = MARBLE) {
  const n = 12
  const p = (k: number, q: number, v: number) => {
    const a = (k / n) * TAU
    return [u + Math.cos(a) * q, v, z + Math.sin(a) * q]
  }
  for (let k = 0; k < n; k++) {
    F.quad(p(k, r, 0), p(k + 1, r, 0), p(k + 1, r * 0.92, 0.16), p(k, r * 0.92, 0.16), col)
    F.quad(
      p(k, r * 0.92, 0.16),
      p(k + 1, r * 0.92, 0.16),
      p(k + 1, r * 0.74, 0.08),
      p(k, r * 0.74, 0.08),
      col,
    )
    F.tri(p(k, r * 0.74, 0.08), p(k + 1, r * 0.74, 0.08), [u, 0.2, z], col)
  }
}

/** A sloping belt of earth round it, turf where `bare` is 0, shaded as the slope it is. */
function belt(
  F: Frame,
  [[r0, z0], [r1, z1]]: [Pt, Pt],
  [a0, a1]: [number, number],
  bare: number,
) {
  if (a1 - a0 < 1e-6) return
  const n = Math.max(1, Math.ceil(((a1 - a0) / TAU) * 72))
  const l = Math.hypot(r0 - r1, z1 - z0)
  const [flatwise, upwards] = [(z1 - z0) / l, (r0 - r1) / l]
  const p = (i: number, r: number, z: number) => {
    const a = a0 + ((a1 - a0) * i) / n
    return bare > 0 ? [...at(r, a), z, a * r0, r, bare] : [...at(r, a), z, 0, a * r0, 0]
  }
  const out = (i: number) => {
    const [x, y] = at(flatwise, a0 + ((a1 - a0) * i) / n)
    return [F.r[0] * x + F.f[0] * y, F.r[1] * x + F.f[1] * y, upwards]
  }
  // Grown over, it is turf: a building site's ground is cut away where it is not trodden.
  const look = F.b.look
  const draw = (build: () => void) => {
    if (bare > 0) return as(F, RAW.ground, build)
    F.b.look = SKIN.crag * 10
    build()
    F.b.look = look
  }
  const col = bare > 0 ? COL.white : TURF
  draw(() => {
    for (let i = 0; i < n; i++) {
      const [e, g] = [out(i), out(i + 1)]
      F.tri(p(i, r0, z0), p(i + 1, r0, z0), p(i + 1, r1, z1), col, [e, g, g])
      F.tri(p(i, r0, z0), p(i + 1, r1, z1), p(i, r1, z1), col, [e, g, e])
    }
  })
}

/** Low evergreen bushes over a belt, in rings, for `share` of the way round. */
function planted(F: Frame, [[r0, z0], [r1, z1]]: [Pt, Pt], share: number, seed: number) {
  if (!share) return
  const rows = Math.max(1, Math.round((r0 - r1 - 1.4) / 2.7))
  for (let j = 0; j < rows; j++) {
    const t = (j + 0.5) / rows
    const r = r0 - 0.7 + (r1 - r0 + 1.4) * t
    const n = Math.round((TAU * r) / 2.9)
    for (let i = 0; i < n; i++) {
      const k = seed + j * 97 + i
      const a = ((i + (j % 2) / 2 + (lag(k) - 0.5) * 0.45) / n) * TAU
      if (!reaches(a, share)) continue
      const q = r + (lag(k + 500) - 0.5) * 0.9
      const z = z0 + ((z1 - z0) * (r0 - q)) / (r0 - r1)
      const size = 0.95 + lag(k + 900) * 0.6
      // A bush, not a tree: its trunk is under the earth.
      F.tree(...at(q, a), size, 'oak', z - size * 0.95)
    }
  }
}

/** The terraces of earth from the outer wall to the drum, and the low walls between them. */
function terraces(F: Frame, face: THREE.Color, s: Late) {
  SLOPES.forEach((slope, k) => {
    const share = s.slopes[k]
    const bare = s.planted[k] >= 1 ? 0 : 0.9
    if (s.planted[k] > 0 && s.planted[k] < 1) {
      belt(F, slope, round(s.planted[k]), 0)
      belt(F, slope, [round(s.planted[k])[1], round(share)[1]], bare)
    } else belt(F, slope, round(share), bare)
    planted(F, slope, s.planted[k], k * 1000 + 7)
    if (share >= 1) return
    // Where it is still to be filled: the vaults and lower earth under it, a step at each end.
    const [[r0, z0], [r1, z1]] = slope
    const low = k === 0 ? 1.6 : 1.1
    const a = rest(share)
    if (k === 0)
      belt(F, [[r0, z0 - low], [r1, z1 - low]], a, 1) // prettier-ignore
    else
      flat(
        F,
        [...arc(r0, ...a, 40), ...arc(r1, ...a, 40).reverse()],
        z0 - low,
        RAW.concrete,
        COL.concrete,
      )
    if (k > 0) F.drum(0, 0, r0, r0, z0 - low - 4, z0 - low, 40, COL.concrete, null, ...a)
    const foot = k === 0 ? z1 - low : z0 - low
    for (const e of a)
      as(F, RAW.earth, () =>
        F.skinQuad(
          [...at(r0, e), k === 0 ? z0 - low : z0 - low, 0, 0, 0],
          [...at(r1, e), foot, r0 - r1, 0, 0],
          [...at(r1, e), z1, r0 - r1, z1 - foot, 0],
          [...at(r0, e), z0, 0, low, 0],
          COL.earth,
        ),
      )
  })
  STEPS.forEach(({ r, z }, k) => {
    if (s.steps[k]) {
      const a = round(s.steps[k])
      stones(F, r, a, [z[0] - 0.6, z[1] - 0.3], face, a[0])
      stones(F, [r[0] - 0.1, r[1] + 0.12], a, [z[1] - 0.3, z[1]], face, a[0])
    }
    // The ring it stands on, where it is still concrete.
    if (s.steps[k] < 1) {
      const a = rest(s.steps[k])
      const top = z[0] - (k ? 1.4 : 0.9)
      flat(
        F,
        [...arc(r[1], ...a, 40), ...arc(r[0], ...a, 40).reverse()],
        top,
        RAW.concrete,
        COL.concrete,
      )
      F.drum(0, 0, r[1], r[1], top - 4, top, 40, COL.concrete, null, ...a)
    }
  })
}

/** A flat round or ring of concrete, from radius r0 out to r1. */
function floor(F: Frame, r0: number, r1: number, z: number) {
  const n = 40
  for (let q = 0; q < 4; q++) {
    const a: [number, number] = [(q * TAU) / 4, ((q + 1) * TAU) / 4]
    const inner: Pt[] = r0 > 0 ? arc(r0, ...a, n / 4).reverse() : [[0, 0]]
    flat(F, [...arc(r1, ...a, n / 4), ...inner], z, RAW.concrete, COL.concrete)
  }
}

/** The inner rings going up through their vaults, then the drum's own face and what crowns it. */
function drum(F: Frame, face: THREE.Color, s: Late) {
  const { r, z, frieze, parapet, top } = DRUM
  if (s.vaults < 2) {
    // The three inner rings stand over the last vaults cast between them.
    const base = VAULTS[s.vaults]
    const uneven = (a: number, k: number) => Math.sin(a * 2 + k) * 0.9 + Math.sin(a + k)
    floor(F, 0, s.vaults ? r : RING.three[0], base)
    const up = (n: number, k: number) => (a: number) =>
      Math.max(1, Math.round(n + uneven(a, k)))
    if (s.vaults) {
      // The drum's face, begun over the terraces, and the ring inside it.
      drumFoot(F, face)
      ring(F, [RING.two[0], r], z, up(s.drum, 1), face)
      ring(F, RING.one, base, up(s.drum + 3, 2), face)
      F.drum(0, 0, RING.core, RING.core, base, base + (s.drum + 5) * LIFT, 24, face)
      centring(F, base)
    } else {
      ring(F, RING.two, base, up(8, 1), face)
      ring(F, RING.one, base, up(9, 2), face)
      F.drum(0, 0, RING.core, RING.core, base, base + 11 * LIFT, 24, face)
      centring(F, base)
      ring(F, RING.three, base, up(6, 3), face)
    }
    return
  }
  drumFoot(F, face)
  // In pieces short enough to be round.
  const K = 8
  for (let k = 0; k < K; k++) {
    const a: [number, number] = [(k * TAU) / K, ((k + 1) * TAU) / K]
    for (let j = 0; j < 5; j++) {
      const w = (a[1] - a[0]) / 5
      const p: [number, number] = [a[0] + j * w, a[0] + (j + 1) * w]
      stones(F, [r - 0.7, r], p, [z, frieze], face, 0, false)
    }
  }
  entablature(F, s.entablature)
  if (s.entablature < 1) {
    const a = rest(s.entablature)
    flat(
      F,
      [...arc(r, ...a, 30), ...arc(r - 1.6, ...a, 30).reverse()],
      frieze,
      RAW.concrete,
      COL.concrete,
    )
  }
  floor(F, 0, r - 0.6, frieze + 0.2)
  if (s.parapet) {
    const [a0, a1] = round(s.parapet)
    const n = Math.round((48 * (a1 - a0)) / TAU)
    F.ring(0, 0, r - 0.6, r, parapet, top - 0.25, n, MARBLE, MARBLE, a0, a1)
    F.ring(0, 0, r - 0.72, r + 0.14, top - 0.25, top, n, MARBLE, MARBLE, a0, a1)
    F.ring(0, 0, r - 0.6, r + 0.12, parapet, parapet + 0.25, n, MARBLE, MARBLE, a0, a1)
    // Its posts, one to every other side.
    for (let k = 0; k <= n; k += 2) {
      const a = a0 + ((a1 - a0) * k) / n
      F.obox(...at(r + 0.02, a), Math.PI / 2 - a, 0.55, 0.2, parapet, top - 0.2, MARBLE)
    }
  }
}

/** The drum's moulded base over the highest terrace. */
function drumFoot(F: Frame, face: THREE.Color) {
  const { r, z } = DRUM
  F.drum(0, 0, r + 0.6, r + 0.6, z - 5, z - 0.4, 48, face, null, 0, TAU, true)
  F.ring(0, 0, r - 0.2, r + 0.6, z - 0.42, z - 0.4, 48, face)
  F.drum(0, 0, r + 0.45, r + 0.02, z - 0.4, z, 48, face, null, 0, TAU, true)
}

/** The Doric entablature on the drum: its plain architrave, triglyphs, shields and cornice. */
function entablature(F: Frame, share: number) {
  const n = Math.round(TRIGLYPHS * share)
  if (!n) return
  const { r, frieze: z0, parapet: z3 } = DRUM
  const [z1, z2] = [z0 + 0.72, z0 + 1.72]
  const step = TAU / TRIGLYPHS
  const a0 = SOUTH + 0.7 - ((SOUTH + 0.7) % step)
  const angle = (k: number) => a0 + k * step
  const look = F.b.look
  const face = (q: number, lo: number, hi: number, kind: number) => {
    F.b.look = SKIN.carved * 10 + kind
    for (let k = 0; k < n; k++) {
      const [p, e] = [at(q, angle(k)), at(q, angle(k + 1))]
      const h = hi - lo
      F.skinQuad(
        [...p, lo, k - 0.5, 0, h],
        [...e, lo, k + 0.5, 0, h],
        [...e, hi, k + 0.5, h, h],
        [...p, hi, k - 0.5, h, h],
        MARBLE,
      )
    }
    F.b.look = look
  }
  face(r + 0.05, z0, z1, CARVED.pegs)
  face(r, z1, z2, CARVED.triglyphs)
  const [a, c] = [angle(0), angle(n)]
  F.ring(0, 0, r - 0.6, r + 0.1, z1 - 0.1, z1, n, MARBLE, MARBLE, a, c)
  F.ring(0, 0, r - 0.6, r + 0.32, z2, z2 + 0.16, n, MARBLE, MARBLE, a, c)
  F.ring(0, 0, r - 0.6, r + 0.8, z2 + 0.16, z3, n, MARBLE, MARBLE, a, c)
  for (let k = 0; k < n; k++) {
    // What is seen from below of the cornice.
    const [p, q] = [angle(k), angle(k + 1)]
    F.quad(
      [...at(r, p), z2 + 0.16],
      [...at(r + 0.8, p), z2 + 0.16],
      [...at(r + 0.8, q), z2 + 0.16],
      [...at(r, q), z2 + 0.16],
      MARBLE,
    )
    if (k % 4 !== 2) continue
    shield(F.sub(...at(r - 0.01, p), Math.PI / 2 - p), 0, (z1 + z2) / 2, 0.5)
  }
}

/** The mound on the drum, as high as it is heaped, and the statue on its stepped base. */
function summit(F: Frame, s: Late) {
  if (!s.mound) return
  const { r, z, head, top } = MOUND
  const high = z + (top - z) * s.mound
  const slope: [Pt, Pt] = [
    [r, z],
    [head, high],
  ]
  if (s.mound < 1) {
    // Earth begun inside the drum's head round the core, which goes up ahead of it.
    const at0 = DRUM.frieze + 0.2
    const up = (high - z) * 1.2
    belt(F, [[12.4, at0], [8.6, at0 + up]], [0, TAU], 1) // prettier-ignore
    floor(F, 0, 8.6, at0 + up)
    F.drum(0, 0, RING.core, RING.core, at0, at0 + up + 2.4, 24, COL.concrete, COL.concrete)
    return
  }
  belt(F, slope, [0, TAU], s.summit ? 0 : 0.9)
  F.drum(0, 0, r + 0.4, r + 0.4, z - 0.5, z, 48, COL.earth, COL.earth)
  if (!s.summit) {
    F.drum(0, 0, SUMMIT.from, SUMMIT.from, top - 0.6, top + 0.35, 32, MARBLE)
    F.box(-1, 1, -1, 1, top, top + 1.6, COL.concrete)
    return
  }
  planted(F, slope, 1, 4007)
  const { steps, from, to, base } = SUMMIT
  for (let k = 0; k < steps; k++) {
    const q = from + ((to - from) * k) / (steps - 1)
    const [a, c] = [k, k + 1].map((e) => top - 0.1 + ((SUMMIT.z - top + 0.1) * e) / steps)
    F.drum(0, 0, q, q, a - (k ? 0 : 0.8), c, 32, MARBLE)
  }
  F.box(-base, base, -base, base, SUMMIT.z, SUMMIT.top, MARBLE)
  for (const [o, lo, hi] of [
    [0.16, SUMMIT.z, SUMMIT.z + 0.25],
    [0.18, SUMMIT.top - 0.28, SUMMIT.top],
  ])
    F.box(-base - o, base + o, -base - o, base + o, lo, hi, MARBLE, MARBLE, true)
  togatus(F, 0, 0, SUMMIT.top, SUMMIT.statue, BRONZE)
}

/** Travertine slabs round it to `front` along its axis, from the back, on their bed. */
function pavement(F: Frame, face: THREE.Color, front: number) {
  const R = 47
  const N = 12
  const edge = (v: number) => Math.sqrt(Math.max(0, R * R - v * v))
  for (let k = 0; k < N * 2; k++) {
    const [v0, v1] = [k - N, k + 1 - N].map((e) => (e * PAVED) / N)
    if (v0 >= front) break
    const v = Math.min(v1, front)
    const in0 = Math.min(edge(v0), edge(v))
    for (const e of [-1, 1]) {
      const [a, c] = [e * PAVED, e * in0].sort((p, q) => p - q)
      F.paved(a, c, v0, v, 0.13, face)
    }
  }
  F.box(-PAVED, PAVED, -PAVED, front, -1.6, 0.125, face, null)
}

/** Ribs of centring standing on the last vaults, for the next between the two inner rings. */
function centring(F: Frame, base: number) {
  const [r0, r1] = [RING.core, RING.one[0]]
  const half = (r1 - r0) / 2
  for (let j = 0; j < 14; j++) {
    const a = SOUTH + 2.6 + j * 0.13
    const p = (t: number) => {
      const q = r0 + half - Math.cos(t) * half
      return [...at(q, a), base + 4.4 + Math.sin(t) * half]
    }
    for (let i = 0; i < 4; i++)
      beam(F, p((i / 4) * Math.PI), p(((i + 1) / 4) * Math.PI), 0.16, SITE.timber)
    for (const q of [r0 + 0.15, r1 - 0.15])
      beam(F, [...at(q, a), base], [...at(q, a), base + 4.4], 0.16, SITE.pole)
  }
}

/** The cranes: inside, on the terraces; the last on the drum, for the summit. */
function cranes(F: Frame, face: THREE.Color, k: number) {
  const inside = (a: number, r: number, over: number, z0: number, h: number) =>
    hoist(
      F,
      { foot: at(r, a), spread: at(1, a + Math.PI / 2), head: [...at(over, a), z0 + h] },
      k > 1 ? MARBLE : face,
      z0,
    )
  if (k === 0) {
    inside(SOUTH + 5.6, 27, 16.5, 16.5, 11)
    inside(SOUTH + 2.3, 27, 16.5, 16.5, 11)
  } else if (k === 1) {
    inside(SOUTH + 5.2, 20.5, 14, 21.4, 14)
    inside(SOUTH + 2.4, 20.5, 14, 21.4, 14)
  } else if (k === 2) {
    inside(SOUTH + 4.7, 20.2, 14.4, 21.4, 19)
    inside(SOUTH + 3.6, 9.5, 14.3, DRUM.frieze + 0.2, 9)
  } else inside(SOUTH + 2.2, 9.2, 1.2, MOUND.z + 2.6, 13.5)
}

/** The last years' yard, before the door while the pavement comes round to it. */
function lastYard(F: Frame, face: THREE.Color, k: number) {
  const spot = (deg: number, r: number, turn = 0) => {
    const a = (deg * Math.PI) / 180
    return F.sub(...at(r, a), Math.PI / 2 - a + turn)
  }
  clutter(F, () => {
    // Slabs for the paving, and marble for the drum while there is any to lift.
    for (let j = 0; j < (k === 2 ? 5 : 3); j++)
      stack(spot(62 - (j % 3) * 7, 54 + Math.floor(j / 3) * 4), face, 3, 2, j * 13 + k)
    if (k === 2)
      for (let j = 0; j < 4; j++)
        block(spot(82 - j * 3, 56, lag(j) - 0.5), MARBLE, -0.8, 0.8, -0.4, 0.4, 0.15, 0.95)
    heap(spot(108, 55), 2.4, 1.3, COL.pozzolana, 3)
    heap(spot(114, 57.5), 2, 1, COL.chips, 9)
    pit(spot(101, 59))
    timbers(spot(124, 57, 0.3), 7, 4)
    shed(spot(131, 60, Math.PI))
    cart(spot(72, 60, 2.8), false, 5)
    // Bushes in their baskets, waiting to be planted.
    for (let j = 0; j < 14; j++) {
      const S = spot(91 + (j % 5) * 1.6, 53 + Math.floor(j / 5) * 1.7)
      S.drum(0, 0, 0.28, 0.36, 0, 0.45, 7, SITE.rope)
      S.tree(0, 0, 0.5, 'oak', 0.1)
    }
    if (k === 2) heap(spot(140, 54), 3.4, 1.7, COL.earth, 21)
  })
}
