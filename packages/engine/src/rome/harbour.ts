import * as THREE from 'three/webgpu'
import { EXAGGERATION } from '@roma-cognita/world'
import { Frame, PART } from './architecture.ts'
import { type Landed, landed } from './boarium.ts'
import { type Builder, C, ON_EARTH } from './builder.ts'
import { LEVEL } from './evidence.ts'
import { beam, lag } from './works.ts'

/**
 * Rome's river port (DESIGN.md §7.7): the quays, the boats lying at them, and what is
 * being landed. What the sources give is in the records' `form` (data/places/rome.yaml:
 * emporium, portus-tiberinus) and the designs (pipeline designs/south.ts); the rest is
 * after later pictures and finds, or guessed, and is shown so (`LEVEL.guessed`).
 *
 * Boats are built in a frame of their own on the water's surface: the bow towards +v,
 * z = 0 the water.
 */

/** The colours of the port: weathered planks, the pitch a hull is coated with, cloth and rope. */
export const DYE = {
  planks: ['#8F6F50', '#87684A', '#977756'].map((c) => new THREE.Color(c)),
  pitch: ['#5E4E41', '#574839'].map((c) => new THREE.Color(c)),
  wale: new THREE.Color('#6E5239'),
  deck: new THREE.Color('#AD9170'),
  inside: new THREE.Color('#7A5F46'),
  spar: new THREE.Color('#A98B66'),
  rope: new THREE.Color('#C2AB80'),
  sail: new THREE.Color('#E0D3B8'),
  awning: ['#D9C7A2', '#C98F6B', '#CDBE9C'].map((c) => new THREE.Color(c)),
  sack: ['#CDB88F', '#C2AB82', '#D6C49E'].map((c) => new THREE.Color(c)),
  clay: ['#B98560', '#C39A74', '#AE7A58', '#C7A27E'].map((c) => new THREE.Color(c)),
  basket: new THREE.Color('#A98A58'),
  iron: new THREE.Color('#6B645C'),
}
const pick = <T>(from: T[], seed: number) =>
  from[Math.floor(lag(seed) * from.length) % from.length]

/** The least height of a floor over the water, metres, or the river's sheet shows in the boat. */
const FLOOR_M = 0.35

/** A round body about an upright axis at (u, v), through [radius, height] pairs from its foot. */
const lathe = (
  F: Frame,
  u: number,
  v: number,
  z: number,
  profile: [number, number][],
  sides: number,
  col: THREE.Color,
) => {
  for (let k = 1; k < profile.length; k++) {
    const [[r0, z0], [r1, z1]] = [profile[k - 1], profile[k]]
    const cap = k === profile.length - 1 ? col : null
    F.drum(u, v, r0, r1, z + z0, z + z1, sides, col, cap, 0, Math.PI * 2, true)
  }
}

/** A rope from a to b, hanging `sag` metres below the straight line at its middle. */
const rope = (F: Frame, a: number[], b: number[], sag: number, t = 0.06) => {
  const n = sag > 0.05 ? 6 : 1
  const at = (k: number) => {
    const s = k / n
    return [
      a[0] + (b[0] - a[0]) * s,
      a[1] + (b[1] - a[1]) * s,
      a[2] + (b[2] - a[2]) * s - sag * 4 * s * (1 - s),
    ]
  }
  for (let k = 0; k < n; k++) beam(F, at(k), at(k + 1), t, DYE.rope)
}

/** A coil of rope lying at (u, v). */
const coil = (F: Frame, u: number, v: number, z: number, r = 0.35) =>
  F.ring(u, v, r * 0.45, r, z, z + 0.16, 9, DYE.rope)

// --- cargo -------------------------------------------------------------------------

/**
 * A wine jar of the late Republic (Dressel 1): a spike for a foot, a long body, an
 * angled shoulder, a tall neck and a collar for a rim, and two handles; or, not `whole`,
 * what shows of one among others: from its shoulder up.
 */
const jar = (
  F: Frame,
  u: number,
  v: number,
  z: number,
  col: THREE.Color,
  whole: boolean,
) => {
  const body: [number, number][] = [
    [0.03, 0],
    [0.12, 0.2],
    [0.145, 0.62],
    [0.06, 0.78],
    [0.055, 1],
    [0.085, 1.02],
    [0.08, 1.12],
  ]
  lathe(F, u, v, z, whole ? body : body.slice(2, 6), whole ? 7 : 5, col)
  if (!whole) return
  for (const s of [-1, 1]) {
    const [x0, x1] = [u + s * 0.06, u + s * 0.13]
    beam(F, [x0, v, z + 0.98], [x1, v, z + 0.93], 0.035, col)
    beam(F, [x1, v, z + 0.93], [x1, v, z + 0.72], 0.035, col)
  }
}

/** Jars set close in rows over `w` by `l`, each row between the two before it, a few gone; `open`, seen from the side. */
export const jars = (
  F: Frame,
  w: number,
  l: number,
  z: number,
  seed: number,
  open: boolean,
) => {
  const [pu, pv] = [0.34, 0.3]
  const rows = Math.max(1, Math.floor(l / pv))
  const cols = Math.max(1, Math.floor(w / pu))
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = seed * 53 + j * 17 + i * 3
      if (lag(k) < 0.05) continue
      const u = (i - (cols - 1) / 2 + (j % 2 ? 0.25 : -0.25)) * pu
      jar(
        F,
        u,
        (j - (rows - 1) / 2) * pv,
        z + lag(k + 1) * 0.03,
        pick(DYE.clay, k + 2),
        open && (j === 0 || j === rows - 1 || i === 0 || i === cols - 1),
      )
    }
}

/** A full sack lying along v, slumped: 0.95 m long. */
const sack = (F: Frame, u: number, v: number, z: number, seed: number) => {
  const col = pick(DYE.sack, seed)
  const S = F.sub(u, v, (lag(seed + 1) - 0.5) * 0.35, z)
  const rings = [
    [-0.48, 0.1, 0.12],
    [-0.36, 0.25, 0.3],
    [0, 0.3, 0.36],
    [0.34, 0.24, 0.3],
    [0.44, 0.07, 0.14],
  ]
  const n = 7
  const at = ([y, a, h]: number[], k: number) => {
    const t = (k / n) * Math.PI
    return [Math.cos(t) * a, y, Math.pow(Math.sin(t), 0.7) * h]
  }
  for (let r = 1; r < rings.length; r++)
    for (let k = 0; k < n; k++)
      S.quad(
        at(rings[r - 1], k),
        at(rings[r - 1], k + 1),
        at(rings[r], k + 1),
        at(rings[r], k),
        col,
      )
  for (const [ring, flip] of [
    [rings[0], true],
    [rings[rings.length - 1], false],
  ] as const)
    for (let k = 1; k < n - 1; k++)
      if (flip) S.tri(at(ring, 0), at(ring, k + 1), at(ring, k), col)
      else S.tri(at(ring, 0), at(ring, k), at(ring, k + 1), col)
}

/** Sacks in a heap `n` across and `m` deep at the bottom, one fewer across in each layer. */
export const sacks = (
  F: Frame,
  n: number,
  m: number,
  layers: number,
  seed: number,
  z = 0,
) => {
  for (let h = 0; h < layers; h++)
    for (let i = 0; i < n - h; i++)
      for (let j = 0; j < m; j++)
        sack(
          F,
          (i - (n - h - 1) / 2) * 0.62,
          (j - (m - 1) / 2) * 0.98,
          z + h * 0.31,
          seed + h * 31 + i * 7 + j,
        )
}

/** Baskets with lids of cloth, a few together. */
export const baskets = (F: Frame, n: number, seed: number) => {
  for (let k = 0; k < n; k++) {
    const [u, v] = [
      ((k % 3) - 1) * 0.85 + lag(seed + k) * 0.2,
      (Math.floor(k / 3) - 0.5) * 0.85 + lag(seed + k + 9) * 0.2,
    ]
    const h = 0.5 + lag(seed + k + 20) * 0.25
    F.drum(u, v, 0.27, 0.36, 0, h, 9, DYE.basket, null, 0, Math.PI * 2, true)
    F.drum(u, v, 0.38, 0.38, h - 0.05, h + 0.02, 9, DYE.wale, null)
    F.drum(
      u,
      v,
      0.34,
      0.12,
      h,
      h + 0.13,
      9,
      pick(DYE.sack, seed + k),
      undefined,
      0,
      Math.PI * 2,
      true,
    )
  }
}

/** Bales corded up in cloth, in a pile. */
export const bales = (F: Frame, seed: number) => {
  for (const [k, [u, v, z]] of [
    [-0.95, 0, 0],
    [0, 0.08, 0],
    [0.95, -0.05, 0],
    [-0.45, 0, 0.62],
    [0.5, 0.05, 0.62],
  ].entries()) {
    const B = F.sub(u, v, (lag(seed + k) - 0.5) * 0.2, z)
    const col = pick([...DYE.sack, DYE.awning[1]], seed + k * 3)
    B.box(-0.42, 0.42, -0.6, 0.6, 0, 0.6, col)
    for (const y of [-0.3, 0.3]) B.box(-0.44, 0.44, y - 0.035, y + 0.035, 0, 0.62, DYE.rope)
  }
}

/** Squared timbers stacked on bearers, `long` along v. */
export const timbers = (F: Frame, long: number, seed: number, z = 0) => {
  for (const s of [-0.32, 0.32])
    F.box(-1, 1, s * long - 0.1, s * long + 0.1, z, z + 0.14, DYE.wale)
  for (let h = 0; h < 3; h++)
    for (let i = 0; i < 5 - h; i++) {
      const u = (i - (4 - h) / 2) * 0.4
      const v = (lag(seed + h * 7 + i) - 0.5) * 0.7
      const col = pick([DYE.spar, DYE.deck, PART.wood], seed + h * 3 + i)
      F.box(
        u - 0.18,
        u + 0.18,
        v - long / 2,
        v + long / 2,
        z + 0.14 + h * 0.34,
        z + 0.46 + h * 0.34,
        col,
      )
    }
}

/** A two-wheeled cart, its pole down on the ground towards +v. */
export const cart = (F: Frame, load: boolean, seed: number) => {
  const [r, z] = [0.62, 0.8]
  for (const s of [-1, 1]) {
    const [a, b] = [s * 0.86, s * 0.96]
    const n = 14
    const at = (k: number, u: number) => {
      const t = (k / n) * Math.PI * 2
      return [u, Math.cos(t) * r, r + Math.sin(t) * r]
    }
    for (let k = 0; k < n; k++) {
      F.quad(at(k, a), at(k + 1, a), at(k + 1, b), at(k, b), DYE.iron)
      F.quad(at(k, b), at(k + 1, b), at(k + 1, a), at(k, a), DYE.iron)
      for (const u of [a, b]) {
        F.tri([u, 0, r], at(k, u), at(k + 1, u), DYE.spar)
        F.tri([u, 0, r], at(k + 1, u), at(k, u), DYE.spar)
      }
    }
  }
  beam(F, [-1, 0, r], [1, 0, r], 0.12, DYE.wale)
  F.box(-0.72, 0.72, -1.25, 1.25, z, z + 0.1, DYE.deck, DYE.deck, true)
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++)
      beam(
        F,
        [s * 0.7, -1.15 + k * 0.57, z],
        [s * 0.78, -1.15 + k * 0.57, z + 0.55],
        0.06,
        DYE.spar,
      )
    beam(F, [s * 0.78, -1.25, z + 0.55], [s * 0.78, 1.25, z + 0.55], 0.08, DYE.spar)
  }
  beam(F, [0, 1.1, z], [0, 3.6, 0.1], 0.1, DYE.spar)
  if (load) sacks(F.sub(0, 0, 0, z + 0.1), 2, 2, 2, seed)
}

/** A cloth stretched on poles for shade, `w` by `l`, with a table under it. */
const awning = (F: Frame, w: number, l: number, seed: number) => {
  const col = pick(DYE.awning, seed)
  const [high, low] = [2.9, 2.3]
  for (const u of [-w / 2, 0, w / 2]) {
    beam(F, [u, -l / 2, 0], [u, -l / 2, high], 0.11, DYE.spar)
    beam(F, [u, l / 2, 0], [u, l / 2, low], 0.11, DYE.spar)
  }
  const n = 8
  // Hanging a little between its poles.
  const at = (i: number, j: number) => {
    const [s, t] = [i / n, j / 3]
    const sag = 0.16 * Math.abs(Math.sin(s * Math.PI * 2)) + 0.12 * Math.sin(t * Math.PI)
    return [
      (s - 0.5) * (w + 0.5),
      (t - 0.5) * (l + 0.5),
      high + (low - high) * t - sag + 0.05,
    ]
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 3; j++) {
      F.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), col)
      F.quad(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j), col)
    }
  F.box(-1, 1, -0.4, 0.4, 0.72, 0.8, DYE.deck, DYE.deck, true)
  for (const u of [-0.85, 0.85]) F.box(u - 0.06, u + 0.06, -0.3, 0.3, 0, 0.72, DYE.spar)
  baskets(F.sub(w * 0.3, -l * 0.15), 3, seed + 5)
}

// --- cranes ------------------------------------------------------------------------

/**
 * A crane at the water's edge (Vitruvius 10.2): `legs`, two timbers bolted at the head
 * and spread at the foot, held back by ropes, with a windlass between them; or `post`,
 * one timber and its jib on a platform that turns. It leans over +v by `reach`, from its
 * feet on z = 0, with a load on the hook.
 */
export const crane = (F: Frame, kind: 'legs' | 'post', reach: number, seed: number) => {
  let head: number[]
  if (kind === 'legs') {
    head = [0, reach, 7.6]
    for (const s of [-1, 1]) {
      beam(F, [s * 1.7, 0, 0], [s * 0.1, reach + 0.1, 7.9], 0.26, DYE.wale)
      F.box(s * 1.7 - 0.35, s * 1.7 + 0.35, -0.3, 0.3, 0, 0.14, DYE.spar)
      rope(F, head, [s * 3.4, -4.6, 0], 0.1)
      F.drum(s * 3.4, -4.6, 0.07, 0.07, 0, 0.5, 6, DYE.wale)
    }
    const along = (z: number) => [1.7 - (1.6 * z) / 7.9, ((reach + 0.1) * z) / 7.9]
    // The windlass between the legs, with its bars, and a brace higher up.
    const [a, y] = along(1.1)
    beam(F, [-a - 0.3, y, 1.1], [a + 0.3, y, 1.1], 0.3, DYE.spar)
    for (const s of [-1, 1]) {
      beam(F, [s * a * 0.7, y - 0.75, 0.9], [s * a * 0.7, y + 0.75, 1.3], 0.07, DYE.spar)
      beam(F, [s * a * 0.7, y - 0.2, 1.8], [s * a * 0.7, y + 0.2, 0.4], 0.07, DYE.spar)
    }
    const [c, x] = along(4.6)
    beam(F, [-c, x, 4.6], [c, x, 4.6], 0.16, DYE.spar)
    rope(F, head, [0, y, 1.2], 0)
  } else {
    head = [0, reach, 6.4]
    F.drum(0, 0, 1.75, 1.75, 0, 0.3, 14, DYE.wale, DYE.deck)
    F.drum(0, 0, 1.35, 1.35, 0.3, 0.5, 14, DYE.spar, DYE.deck)
    beam(F, [0, 0, 0.5], [0, 0, 5.4], 0.32, DYE.wale)
    beam(F, [0, -1.1, 4.9], [0, reach + 0.3, 6.5], 0.24, DYE.spar)
    beam(F, [0, 0, 2.7], [0, reach * 0.6, 5.9], 0.18, DYE.spar)
    for (const s of [-1, 1]) {
      beam(F, [s * 1, 0, 0.5], [0, 0, 2.4], 0.14, DYE.spar)
      F.box(s * 0.75 - 0.07, s * 0.75 + 0.07, -1.15, -0.65, 0.5, 1.5, DYE.wale)
    }
    beam(F, [-1, -0.9, 1.3], [1, -0.9, 1.3], 0.24, DYE.spar)
    beam(F, [0.95, -1.4, 1.3], [0.95, -0.4, 1.3], 0.07, DYE.spar)
    rope(F, [0, -1.1, 4.9], [0, -0.9, 1.4], 0)
  }
  // The blocks and the fall between them, and a net of sacks on the hook.
  const load = 2.3 + lag(seed) * 0.6
  F.box(
    -0.13,
    0.13,
    reach - 0.13,
    reach + 0.13,
    head[2] - 0.75,
    head[2] - 0.25,
    DYE.wale,
    DYE.wale,
    true,
  )
  F.box(
    -0.13,
    0.13,
    reach - 0.13,
    reach + 0.13,
    load + 1.15,
    load + 1.55,
    DYE.wale,
    DYE.wale,
    true,
  )
  for (const s of [-0.08, 0.08])
    beam(F, [s, reach, load + 1.5], [s, reach, head[2] - 0.6], 0.04, DYE.rope)
  for (const [a, b] of [
    [-0.45, -0.4],
    [0.45, -0.4],
    [0.45, 0.4],
    [-0.45, 0.4],
  ])
    beam(F, [a, reach + b, load + 0.3], [0, reach, load + 1.2], 0.04, DYE.rope)
  F.box(-0.6, 0.6, reach - 0.55, reach + 0.55, load - 0.08, load, DYE.deck, DYE.deck, true)
  sacks(F.sub(0, reach, 0, load), 2, 1, 2, seed + 3)
}

// --- boats -------------------------------------------------------------------------

/** A hull's lines, metres: over all, across, and its rail over the water amidships, at the bow and stern. */
export interface Lines {
  long: number
  beam: number
  rail: number
  bow: number
  stern: number
}

/** How far down a hull is drawn under the water, metres. */
const DRAUGHT_M = 0.5
/** Its planks from the keel to the rail, and where it is measured along its length. */
const STRAKES = 9
const STATIONS = 26

/**
 * A point of a hull's skin, on its +u side: `t` from the stern (-1) to the bow (1), and
 * `s` from under water (0) to the rail (1). Round-bellied and full at the stern, finer
 * at the bow, both ends drawn in to a post that rakes outwards as it rises.
 */
export function hullAt(L: Lines, t: number, s: number): number[] {
  const end = Math.abs(t)
  const full = t > 0 ? Math.pow(1 - end ** 2.3, 0.8) : Math.pow(1 - end ** 3.2, 0.72)
  const rail = L.rail + (t > 0 ? L.bow - L.rail : L.stern - L.rail) * end ** 2.8
  // The section: a round turn of the bilge amidships, a wedge at the ends.
  const round = 0.3 + 0.5 * end ** 2
  const half = (L.beam / 2) * full * (0.5 + 0.5 * Math.pow(s, round)) * (0.94 + 0.06 * s)
  const rake = t > 0 ? 0.76 + 0.24 * s ** 0.8 : 0.86 + 0.14 * s
  const v = (L.long / 2) * t * (1 - (1 - rake) * end ** 3)
  return [half, v, -DRAUGHT_M + s * (rail + DRAUGHT_M)]
}

/** The hull's skin, planked, its lower strakes pitched; its inside; its wales and rail. */
const hull = (F: Frame, L: Lines, pitched: number) => {
  const T = (k: number) => Math.sin(((k / STATIONS) * 2 - 1) * (Math.PI / 2))
  // Its normals, from the lie of the skin round each point, so that it shades as one curve.
  const normal = (t: number, s: number, side: number) => {
    const d = 0.02
    const [t0, t1] = [Math.max(-1, t - d), Math.min(1, t + d)]
    const [s0, s1] = [Math.max(0.01, s - 0.06), Math.min(1, s + 0.06)]
    const [a, b, p, q] = [
      hullAt(L, t0, s),
      hullAt(L, t1, s),
      hullAt(L, t, s0),
      hullAt(L, t, s1),
    ]
    const e = b.map((x, i) => x - a[i])
    const f = q.map((x, i) => x - p[i])
    const n = [
      e[1] * f[2] - e[2] * f[1],
      e[2] * f[0] - e[0] * f[2],
      e[0] * f[1] - e[1] * f[0],
    ]
    const l = Math.hypot(n[0], n[1], n[2]) || 1
    const [x, y, z] = [(side * n[0]) / l, n[1] / l, n[2] / l]
    return [F.r[0] * x + F.f[0] * y, F.r[1] * x + F.f[1] * y, z]
  }
  const on = (t: number, s: number, side: number, off = 0) => {
    const [u, v, z] = hullAt(L, t, s)
    return [side * Math.max(0, u + off), v, z]
  }
  for (const side of [-1, 1])
    for (let k = 0; k < STATIONS; k++) {
      const [t0, t1] = [T(k), T(k + 1)]
      for (let j = 0; j < STRAKES; j++) {
        const [s0, s1] = [j / STRAKES, (j + 1) / STRAKES]
        const col = s1 <= pitched ? DYE.pitch[j % 2] : DYE.planks[j % 3]
        const c = [on(t0, s0, side), on(t1, s0, side), on(t1, s1, side), on(t0, s1, side)]
        const n = [
          normal(t0, s0, side),
          normal(t1, s0, side),
          normal(t1, s1, side),
          normal(t0, s1, side),
        ]
        const o = side > 0 ? [0, 1, 2, 3] : [1, 0, 3, 2]
        F.tri(c[o[0]], c[o[1]], c[o[2]], col, [n[o[0]], n[o[1]], n[o[2]]])
        F.tri(c[o[0]], c[o[2]], c[o[3]], col, [n[o[0]], n[o[2]], n[o[3]]])
        // Inside, from over the water up.
        if (s1 > 0.4) {
          const i = [
            on(t0, s0, side, -0.1),
            on(t1, s0, side, -0.1),
            on(t1, s1, side, -0.1),
            on(t0, s1, side, -0.1),
          ]
          F.quad(i[o[1]], i[o[0]], i[o[3]], i[o[2]], DYE.inside)
        }
      }
      // Two wales along its side and the rail it ends in.
      if (L.beam > 2)
        for (const s of [0.62, 0.82])
          beam(F, on(t0, s, side, 0.03), on(t1, s, side, 0.03), 0.13, DYE.wale)
      beam(
        F,
        on(t0, 1, side, -0.04),
        on(t1, 1, side, -0.04),
        L.beam > 2 ? 0.2 : 0.09,
        DYE.spar,
      )
    }
}

/** A flat floor across the hull from t0 to t1, at z(t), inside its skin. */
const deck = (
  F: Frame,
  L: Lines,
  t0: number,
  t1: number,
  z: (t: number) => number,
  col: THREE.Color,
) => {
  const n = 8
  const at = (k: number) => {
    const t = t0 + ((t1 - t0) * k) / n
    const h = z(t)
    const top = hullAt(L, t, 1)[2]
    const [u, v] = hullAt(L, t, Math.min(1, (h + DRAUGHT_M) / (top + DRAUGHT_M)))
    return [Math.max(0, u - 0.08), v, h]
  }
  for (let k = 0; k < n; k++) {
    const [a, b] = [at(k), at(k + 1)]
    F.quad(
      [-a[0], a[1], a[2]],
      [a[0], a[1], a[2]],
      [b[0], b[1], b[2]],
      [-b[0], b[1], b[2]],
      col,
    )
  }
}

/** What a boat carries in its open hold. */
export type Load = 'jars' | 'sacks' | 'timber' | 'none'

/** How a boat lies: which side the quay is on, how far off its ledge is and how high over the water it is drawn. */
interface Moored {
  side: 1 | -1
  gap: number
  ledge: number
}

/** The ropes that hold a boat to posts on the ledge, fore and aft, and the posts. */
const moor = (F: Frame, L: Lines, m: Moored) => {
  for (const e of [-1, 1]) {
    const [u, v, z] = hullAt(L, e * 0.8, 1)
    const at = [m.side * (L.beam / 2 + m.gap + 0.7), v + e * 1.8]
    F.drum(at[0], at[1], 0.17, 0.15, m.ledge - 0.05, m.ledge + 0.8, 8, DYE.wale, DYE.spar)
    F.drum(at[0], at[1], 0.2, 0.2, m.ledge + 0.42, m.ledge + 0.56, 8, DYE.rope)
    rope(F, [m.side * u, v, z], [...at, m.ledge + 0.5], 0.35, 0.07)
  }
}

/** The plank a boat is unloaded over, from its rail to the ledge, with cleats across it. */
const plank = (F: Frame, L: Lines, m: Moored, t: number) => {
  const [u, v, z] = hullAt(L, t, 1)
  const [a, b] = [m.side * (u - 0.3), m.side * (L.beam / 2 + m.gap + 1.5)]
  const [za, zb] = [z + 0.14, m.ledge + 0.05]
  for (const [d, c] of [
    [0.05, DYE.deck],
    [0, DYE.wale],
  ] as const) {
    const q = [
      [a, v - 0.32, za + d],
      [b, v - 0.32, zb + d],
      [b, v + 0.32, zb + d],
      [a, v + 0.32, za + d],
    ]
    const up = m.side > 0 === d > 0
    if (up) F.quad(q[0], q[1], q[2], q[3], c)
    else F.quad(q[3], q[2], q[1], q[0], c)
  }
  for (let k = 1; k < 9; k++) {
    const [x, h] = [a + ((b - a) * k) / 9, za + ((zb - za) * k) / 9 + 0.08]
    beam(F, [x, v - 0.32, h], [x, v + 0.32, h], 0.05, DYE.wale)
  }
}

/** A steering oar on each quarter: its shaft down from the deck, and its blade in the water. */
const steering = (F: Frame, L: Lines) => {
  for (const s of [-1, 1]) {
    const [u, v, z] = hullAt(L, -0.72, 1)
    const [x0, x1] = [s * (u - 0.15), s * (u + 0.55)]
    beam(F, [x0, v + 0.7, z + 1], [x1, v - 0.9, -0.3], 0.13, DYE.spar)
    const blade = [
      [x1 - s * 0.12, v - 0.45, 0.75],
      [x1 - s * 0.12, v - 0.9, 0.85],
      [x1 + s * 0.05, v - 1.45, -0.35],
      [x1 + s * 0.05, v - 0.65, -0.35],
    ]
    F.quad(blade[0], blade[1], blade[2], blade[3], DYE.deck)
    F.quad(blade[3], blade[2], blade[1], blade[0], DYE.deck)
  }
}

/** The stem, raking up past the rail, and the sternpost, curled over inboard. */
const posts = (F: Frame, L: Lines) => {
  const foot = (t: number, s: number) => {
    const [, v, z] = hullAt(L, t, s)
    return [0, v, z]
  }
  for (const t of [-1, 1])
    for (let k = 0; k < 5; k++)
      beam(F, foot(t, k / 5), foot(t, (k + 1) / 5), 0.24, DYE.wale)
  const [, bv, bz] = hullAt(L, 1, 1)
  beam(F, [0, bv - 0.15, bz - 0.1], [0, bv + 0.75, bz + 0.5], 0.26, DYE.wale)
  const [, sv, sz] = hullAt(L, -1, 1)
  const r = L.long * 0.055
  const curl = (k: number) => {
    const a = Math.PI - (k / 8) * Math.PI * 0.95
    return [0, sv + r + Math.cos(a) * r, sz + Math.sin(a) * r * 1.25]
  }
  for (let k = 0; k < 8; k++) beam(F, curl(k), curl(k + 1), 0.3 - k * 0.012, DYE.wale)
  const tip = curl(8)
  F.box(
    -0.2,
    0.2,
    tip[1] - 0.12,
    tip[1] + 0.14,
    tip[2] - 0.35,
    tip[2] + 0.1,
    DYE.spar,
    DYE.spar,
    true,
  )
}

/**
 * A river barge, of the kind called codicaria (Seneca, De brevitate vitae 13.4), after the
 * Salerno relief and the wreck Fiumicino 1, both imperial (data/sources.yaml): a round
 * hull with an open hold between two decks, a mast in its fore part to be towed by, with
 * cleats to climb it, raised or `lowered` onto its crutches; a capstan aft, a steering
 * oar on each quarter behind a panelled screen, and a sternpost curled inboard.
 */
const barge = (
  F: Frame,
  L: Lines,
  load: Load,
  lowered: boolean,
  seed: number,
  m?: Moored,
) => {
  hull(F, L, 0.56)
  posts(F, L)
  steering(F, L)
  const top = (t: number) => hullAt(L, t, 1)[2]
  const level = (t: number) => Math.max(L.rail - 0.35, top(t) - 0.6)
  const [aft, fore] = [-0.42, 0.56]
  deck(F, L, -0.97, aft, level, DYE.deck)
  deck(F, L, fore, 0.97, level, DYE.deck)
  deck(F, L, aft, fore, () => FLOOR_M, DYE.inside)
  // The decks' ends, down to the hold, and the beams across it.
  for (const [t, d] of [
    [aft, 1],
    [fore, -1],
  ]) {
    const [u, v] = hullAt(L, t, 0.8)
    const z = level(t)
    const c = [
      [-u, v, FLOOR_M],
      [u, v, FLOOR_M],
      [u, v, z],
      [-u, v, z],
    ]
    if (d > 0) F.quad(c[1], c[0], c[3], c[2], DYE.wale)
    else F.quad(c[0], c[1], c[2], c[3], DYE.wale)
    beam(F, [-u, v, z], [u, v, z], 0.18, DYE.spar)
  }
  for (const t of [-0.1, 0.24]) {
    const [u, v, z] = hullAt(L, t, 0.95)
    beam(F, [-u, v, z], [u, v, z], 0.17, DYE.spar)
  }
  // The screen over each steering oar: a panel in a frame, standing off the side.
  for (const s of [-1, 1]) {
    const [a, b] = [hullAt(L, -0.8, 1), hullAt(L, -0.5, 1)]
    const p = (e: number[], h: number) => [s * (e[0] + 0.22), e[1], e[2] + h]
    const face = [p(a, -0.3), p(b, -0.3), p(b, 0.38), p(a, 0.38)]
    F.quad(face[0], face[1], face[2], face[3], DYE.planks[0])
    F.quad(face[3], face[2], face[1], face[0], DYE.planks[0])
    for (let k = 0; k < 4; k++) beam(F, face[k], face[(k + 1) % 4], 0.11, DYE.spar)
    beam(F, p(a, 0.05), p(b, 0.05), 0.07, DYE.wale)
  }
  // The capstan, its bars through its head.
  const cv = hullAt(L, -0.56, 1)[1]
  const cz = level(-0.56)
  F.drum(0, cv, 0.24, 0.17, cz, cz + 0.55, 8, DYE.wale, null)
  F.drum(0, cv, 0.24, 0.24, cz + 0.55, cz + 0.95, 8, DYE.spar)
  for (const a of [0.4, 0.4 + Math.PI / 2])
    beam(
      F,
      [Math.cos(a) * 0.95, cv + Math.sin(a) * 0.95, cz + 0.75],
      [-Math.cos(a) * 0.95, cv - Math.sin(a) * 0.95, cz + 0.75],
      0.08,
      DYE.spar,
    )
  coil(F, 0.9, hullAt(L, 0.7, 1)[1], level(0.7))
  coil(F, -0.8, hullAt(L, -0.62, 1)[1], level(-0.62), 0.3)

  const mast = L.long * 0.52
  const mv = hullAt(L, 0.3, 1)[1]
  const spar = (a: number[], b: number[]) => {
    const n = 5
    const at = (k: number) => a.map((x, i) => x + ((b[i] - x) * k) / n)
    for (let k = 0; k < n; k++) beam(F, at(k), at(k + 1), 0.3 - k * 0.028, DYE.spar)
    // Cleats, by turns on either side.
    for (let k = 1; k < 12; k++) {
      const c = a.map((x, i) => x + ((b[i] - x) * k) / 12)
      const s = k % 2 ? 1 : -1
      beam(F, c, [c[0] + s * 0.32, c[1], c[2] + 0.04], 0.07, DYE.wale)
    }
  }
  if (lowered) {
    const [a, b] = [hullAt(L, -0.4, 1), hullAt(L, 0.8, 1)]
    const [az, bz] = [a[2] + 0.55, b[2] + 0.75]
    beam(F, [0, a[1], level(-0.42)], [0, a[1], az], 0.2, DYE.wale)
    beam(F, [0, b[1], level(0.8)], [0, b[1], bz], 0.22, DYE.wale)
    const slope = (bz - az) / (b[1] - a[1])
    spar(
      [0, a[1] - 0.4, az + 0.12 - slope * 0.4],
      [0, a[1] - 0.4 + mast, az + 0.12 + slope * (mast - 0.4)],
    )
  } else {
    const head = [0, mv - 0.25, mast + 0.6]
    spar([0, mv, FLOOR_M], head)
    const [, bv, bz] = hullAt(L, 0.97, 1)
    rope(F, [0, head[1], head[2] - 0.5], [0, bv, bz], 0.12, 0.05)
    for (const s of [-1, 1]) {
      const [u, v, z] = hullAt(L, -0.3, 1)
      rope(F, [0, head[1], head[2] - 0.6], [s * u, v, z], 0.15, 0.05)
    }
    // The towing rope, taken in and made fast round the mast.
    F.drum(0, mv, 0.24, 0.24, L.rail + 0.5, L.rail + 0.85, 8, DYE.rope)
  }

  const [h0, h1] = [hullAt(L, aft, 1)[1] + 0.35, hullAt(L, 0.24, 1)[1] - 0.2]
  const H = F.sub(0, (h0 + h1) / 2)
  const wide = L.beam * 0.76
  if (load === 'jars') jars(H, wide, h1 - h0, FLOOR_M + 0.25, seed, false)
  else if (load === 'sacks')
    sacks(H, Math.floor(wide / 0.62), Math.floor((h1 - h0) / 0.98), 4, seed, FLOOR_M)
  else if (load === 'timber')
    for (const u of [-1.05, 1.05]) timbers(H.sub(u, 0), h1 - h0 - 0.4, seed + u, FLOOR_M)
  if (m) {
    moor(F, L, m)
    plank(F, L, m, 0.05)
  }
}

/** A lighter, `long` metres: an open hull of a barge's lines with no mast, half-decked at either end. */
export const lighter = (F: Frame, long: number) => {
  const L = { ...bargeLines(long), bow: 1.5, stern: 1.5 }
  hull(F, L, 0.56)
  steering(F, L)
  const level = (t: number) => Math.max(L.rail - 0.35, hullAt(L, t, 1)[2] - 0.6)
  deck(F, L, -0.97, -0.66, level, DYE.deck)
  deck(F, L, 0.7, 0.97, level, DYE.deck)
  deck(F, L, -0.66, 0.7, () => FLOOR_M, DYE.inside)
  for (const t of [-0.66, 0.7]) {
    const [u, v, z] = hullAt(L, t, 0.95)
    beam(F, [-u, v, z], [u, v, z], 0.17, DYE.spar)
  }
}

/** A small trading ship come up from the sea (Dionysius 3.44.3): her mast amidships, the sail furled on its yard. */
const merchantman = (F: Frame, L: Lines, seed: number, m?: Moored) => {
  hull(F, L, 0.5)
  posts(F, L)
  steering(F, L)
  const top = (t: number) => hullAt(L, t, 1)[2]
  const level = (t: number) => Math.max(L.rail - 0.3, top(t) - 0.65)
  deck(F, L, -0.97, 0.97, level, DYE.deck)
  // The hatch, its boards off, and the cabin aft.
  const z = level(0)
  const at = (t: number) => hullAt(L, t, 1)[1]
  F.box(-1.15, 1.15, at(0.18), at(0.5), z, z + 0.3, DYE.wale, DYE.inside)
  sacks(F.sub(0, (at(0.18) + at(0.5)) / 2, 0, z + 0.3), 3, 2, 1, seed)
  const [c0, c1, cz] = [at(-0.78), at(-0.5), level(-0.64)]
  F.box(-1.1, 1.1, c0, c1, cz - 0.3, cz + 1.25, DYE.planks[2], null)
  for (const s of [-1, 1]) {
    const eave = [
      [s * 1.3, c0 - 0.2, cz + 1.2],
      [s * 1.3, c1 + 0.2, cz + 1.2],
      [0, c1 + 0.2, cz + 1.6],
      [0, c0 - 0.2, cz + 1.6],
    ]
    if (s > 0) F.quad(eave[0], eave[1], eave[2], eave[3], DYE.deck)
    else F.quad(eave[1], eave[0], eave[3], eave[2], DYE.deck)
  }
  for (const v of [c0, c1]) {
    F.tri([-1.1, v, cz + 1.25], [1.1, v, cz + 1.25], [0, v, cz + 1.58], DYE.planks[2])
    F.tri([1.1, v, cz + 1.25], [-1.1, v, cz + 1.25], [0, v, cz + 1.58], DYE.planks[2])
  }
  const mv = at(0.04)
  const mast = L.long * 0.66
  F.drum(0, mv, 0.19, 0.1, z, mast, 8, DYE.spar, undefined, 0, Math.PI * 2, true)
  // The yard, hoisted part-way and swung a little, with the sail gathered up under it.
  const [yz, half, swing] = [mast * 0.74, L.long * 0.3, 0.5]
  const Y = F.sub(0, mv + 0.25, swing)
  beam(Y, [-half, 0, yz], [half, 0, yz], 0.17, DYE.spar)
  const n = 14
  const roll = (k: number, a: number) => {
    const s = (k / n) * 2 - 1
    const r =
      (0.3 + 0.1 * Math.abs(Math.sin(k * 1.6))) * Math.pow(1 - Math.abs(s) ** 4, 0.5) + 0.03
    return [s * half * 0.95, Math.cos(a) * r * 0.85, yz - 0.18 - r * 0.6 + Math.sin(a) * r]
  }
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < 7; j++) {
      const [a, b] = [(j / 7) * Math.PI * 2, ((j + 1) / 7) * Math.PI * 2]
      Y.quad(roll(k, a), roll(k, b), roll(k + 1, b), roll(k + 1, a), DYE.sail)
    }
    if (k % 3 === 1)
      Y.box(
        roll(k, 0)[0] - 0.05,
        roll(k, 0)[0] + 0.05,
        -0.33,
        0.33,
        yz - 0.75,
        yz + 0.1,
        DYE.rope,
        DYE.rope,
        true,
      )
  }
  for (const s of [-1, 1]) {
    beam(Y, [s * half * 0.92, 0, yz], [0, -0.2, mast - 0.3], 0.05, DYE.rope)
    for (const t of [-0.22, -0.08, 0.06]) {
      const [u, v, h] = hullAt(L, t, 1)
      beam(F, [s * u, v, h], [0, mv, mast - 0.5], 0.05, DYE.rope)
    }
  }
  const [, bv, bz] = hullAt(L, 0.98, 1)
  beam(F, [0, bv, bz + 0.3], [0, mv, mast - 0.3], 0.06, DYE.rope)
  const [, av, ah] = hullAt(L, -0.95, 1)
  beam(F, [0, av, ah], [0, mv, mast - 0.3], 0.06, DYE.rope)
  coil(F, -0.8, at(0.66), level(0.66))
  if (m) {
    moor(F, L, m)
    plank(F, L, m, 0.12)
  }
}

/** A skiff (linter): long, narrow and open, with thwarts across it and its oars shipped. */
export const skiff = (F: Frame, long: number, seed: number) => {
  const L: Lines = { long, beam: 1.35, rail: 0.62, bow: 0.95, stern: 0.85 }
  hull(F, L, 0.45)
  deck(F, L, -0.9, 0.9, () => FLOOR_M - 0.1, DYE.inside)
  for (const t of [-0.55, -0.15, 0.25, 0.6]) {
    const [u, v] = hullAt(L, t, 0.8)
    F.box(-u, u, v - 0.13, v + 0.13, 0.5, 0.55, DYE.deck, DYE.deck, true)
  }
  for (const s of [-1, 1]) {
    beam(F, [s * 0.25, -long * 0.26, 0.6], [s * 0.18, long * 0.22, 0.68], 0.06, DYE.spar)
    F.box(
      s * 0.18 - 0.09,
      s * 0.18 + 0.09,
      long * 0.22,
      long * 0.31,
      0.65,
      0.69,
      DYE.spar,
      DYE.spar,
      true,
    )
  }
  if (lag(seed) < 0.6) baskets(F.sub(0, -long * 0.33, 0, FLOOR_M - 0.1), 1, seed)
}

// --- quays -------------------------------------------------------------------------

/** A drain's mouth in a quay's wall: along it, its arch's radius and rings of voussoirs. */
export interface Outlet {
  u: number
  r: number
  rings: number
}

/** A landing place at the foot of a quay, and what is going on at it. */
export interface Landing {
  /** How far the ledge stands out from the wall, and how high over the water it is. */
  out: number
  over: number
  /** How many flights of steps go down to it, evenly along it, with a berth at each. */
  stairs: number
  /** What lies at each berth, in order: a barge by her load, or a ship from the sea. */
  berths: (Load | 'ship')[]
  /** How long a barge is there, metres. */
  barge: number
  /** The berths with a crane, and its kind. */
  cranes?: { berth: number; kind: 'legs' | 'post' }[]
  /** A fence of posts round the quay's landward sides. */
  fence?: boolean
  /** Whether other quays run on from its ends (`wharf`); otherwise each end is broken down into the bank. */
  joined?: boolean
}

/** A barge's lines at `long` metres: the proportions of the Fiumicino 1 wreck, 17.18 by 5.6 m. */
export const bargeLines = (long: number): Lines => {
  const k = long / 17.18
  return {
    long,
    beam: 5.6 * k,
    rail: 0.45 + 0.95 * k,
    bow: 0.6 + 1.9 * k,
    stern: 0.7 + 1.9 * k,
  }
}

/** Half the width of a flight of steps down to a landing, metres, and how far off the wall's end. */
const FLIGHT = { half: 3.2, ends: 1.5 }
/** Clear water between the ledge and a boat's side, metres. */
const FENDER_M = 0.55

/**
 * A quay of tufa along a river: its paved top at the bank's level, its wall down to the
 * water, a landing at its foot (`landing`) that broad flights of steps go down to, with
 * boats at it, and the mouths of the drains that empty through it (`outlets`), half
 * under water.
 */
export const quay = (
  F: Frame,
  d: { water?: number; landing?: Landing; outlets?: Outlet[]; goods?: Landed[] },
  w: number,
  l: number,
) => {
  const top = 0.3
  const water = Math.min(-0.5, d.water ?? -2)
  const v = l / 2
  const g = d.landing
  const z = g ? water + g.over : 0
  const run = g ? Frame.flight(top - z) : 0
  const berth = g ? w / g.stairs : 0
  const heads = g
    ? Array.from({ length: g.stairs }, (_, k) => -w / 2 + (k + 0.5) * berth)
    : []
  const half = Math.min(FLIGHT.half, berth * 0.16)

  // The body, cut back where a flight goes down; its paving, and the coping at its edge.
  const block = (u0: number, u1: number, v0: number, v1: number, edge: boolean) => {
    F.box(u0, u1, v0, v1, -F.deep, top - 0.4, C.tufa, null)
    F.box(u0, u1, v0, v1 + (edge ? 0.14 : 0), top - 0.4, top, C.peperino, null)
    const e = edge ? 0.75 : 0
    F.paved(u0, u1, v0, v1 - e, top, C.stone)
    if (edge) F.box(u0, u1, v1 - e, v1 + 0.14, top - 0.05, top + 0.02, C.peperino)
  }
  const back = v - run
  if (heads.length) {
    block(-w / 2, w / 2, -v, back, false)
    const cuts = [-w / 2, ...heads.flatMap((u) => [u - half, u + half]), w / 2]
    for (let k = 0; k < cuts.length; k += 2) block(cuts[k], cuts[k + 1], back, v, true)
  } else block(-w / 2, w / 2, -v, v, true)
  // A step up onto it along its landward side.
  F.box(-w / 2, w / 2, -v - 0.45, -v, -1, top - 0.15, C.peperino)

  if (g) {
    const edge = v + g.out
    F.box(-w / 2, w / 2, v, edge, -F.deep, z - 0.3, PART.tufaGrey, null)
    F.box(-w / 2, w / 2, v, edge + 0.1, z - 0.3, z, C.peperino, null)
    F.paved(-w / 2, w / 2, v, edge - 0.6, z, C.tufa)
    F.box(-w / 2, w / 2, edge - 0.6, edge + 0.1, z - 0.05, z + 0.02, C.peperino)
    for (const u of heads) {
      F.steps(u - half, u + half, back, v, z, top, '+v', C.retainingTop)
      // From the ledge into the water, past the berth's bow.
      const at = u + berth * 0.42
      F.steps(
        at - 1.8,
        at + 1.8,
        edge,
        edge + Frame.flight(g.over + 0.4),
        water - 0.4,
        z,
        '+v',
        C.retainingTop,
      )
    }
    // Blocks to make fast to, standing out of the ledge's face, each with a hole through it.
    const n = Math.round(w / 8)
    for (let k = 0; k < n; k++) {
      const u = -w / 2 + ((k + 0.5) * w) / n
      if (heads.some((h) => Math.abs(u - h - berth * 0.42) < 2.4)) continue
      const [a, b] = [edge + 0.02, edge + 0.72]
      const h = [z - 0.62, z - 0.12]
      F.box(u - 0.36, u - 0.13, a, b, h[0], h[1], C.travertine, C.travertine, true)
      F.box(u + 0.13, u + 0.36, a, b, h[0], h[1], C.travertine, C.travertine, true)
      F.box(u - 0.13, u + 0.13, b - 0.2, b, h[0], h[1], C.travertine, C.travertine, true)
      F.box(u - 0.13, u + 0.13, a, a + 0.2, h[0], h[1], C.travertine, C.travertine, true)
    }
    if (g.fence) fence(F, w, v, top, heads, !!g.joined)
    const known = F.b.level
    F.b.level = LEVEL.guessed
    harbourside(F, g, { w, v, top, z, water, edge, berth, half, back, heads })
    roundabout(F, w, v, top, heads)
    if (!g.joined)
      for (const s of [-1, 1]) tumbled(F.sub((s * w) / 2, v, 0), s, g.out, top, water)
    F.b.level = known
  }
  for (const o of d.outlets ?? []) outlet(F, o, v, top, water)
  if (d.goods) {
    const known = F.b.level
    F.b.level = LEVEL.guessed
    landed(F, d.goods, l, top, water)
    F.b.level = known
  }
}

/** Posts and rails round a quay's back and ends, with an opening behind each flight, and along the river if quays run on (`joined`). */
const fence = (
  F: Frame,
  w: number,
  v: number,
  top: number,
  heads: number[],
  joined: boolean,
) => {
  const line = (a: number[], b: number[]) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.max(1, Math.round(long / 2.2))
    const at = (k: number) => [
      a[0] + ((b[0] - a[0]) * k) / n,
      a[1] + ((b[1] - a[1]) * k) / n,
    ]
    for (let k = 0; k <= n; k++) {
      const [x, y] = at(k)
      const h = top + (k === 0 || k === n ? 1.55 : 1.25)
      F.box(x - 0.1, x + 0.1, y - 0.1, y + 0.1, top - 0.3, h, DYE.spar)
      if (k === n) continue
      const q = at(k + 1)
      for (const r of [0.5, 1])
        beam(F, [x, y, top + r], [q[0], q[1], top + r], 0.1, DYE.spar)
    }
  }
  const y = -v + 0.35
  const ends = [-w / 2 + 0.35, ...heads.flatMap((u) => [u - 3, u + 3]), w / 2 - 0.35]
  for (let k = 0; k < ends.length; k += 2) line([ends[k], y], [ends[k + 1], y])
  // Open towards the river, for the way along the quays.
  const to = joined ? v - 8 : v - 1
  for (const s of [-1, 1]) line([s * (w / 2 - 0.35), y], [s * (w / 2 - 0.35), to])
}

/** What lies on a quay, each lot about 5 m across: jars of wine most of all. */
const GOODS: ((F: Frame, seed: number, roomy: boolean) => void)[] = [
  (F, n) => jars(F, 3.6 + lag(n) * 1.6, 2 + lag(n + 1) * 1.2, 0, n, true),
  (F, n) => sacks(F, 4 + Math.floor(lag(n) * 3), 2 + Math.floor(lag(n + 1) * 2), 3, n),
  (F, n) => baskets(F, 4 + Math.floor(lag(n) * 3), n),
  (F, n, roomy) => {
    if (roomy) awning(F, 5 + lag(n), 3.6, n)
    else jars(F, 3, 1.6, 0, n, true)
  },
  (F, n) => jars(F, 4.8, 1.6 + lag(n) * 1.6, 0, n, true),
  (F, n) => bales(F, n),
  (F, n) => cart(F.sub(0, 0, lag(n) * 6), lag(n + 1) < 0.6, n),
  (F, n, roomy) => timbers(F.sub(0, 0, roomy ? 1.45 : 1.57), roomy ? 6 : 4.5, n),
  () => {},
]

interface Side {
  w: number
  v: number
  top: number
  z: number
  water: number
  edge: number
  berth: number
  half: number
  back: number
  heads: number[]
}

/** The boats at a landing, and what is coming off them: guessed, all of it. */
const harbourside = (F: Frame, g: Landing, q: Side) => {
  const lines = bargeLines(g.barge)
  q.heads.forEach((u, k) => {
    const seed = k * 101 + Math.round(q.w)
    const kind = g.berths[k % g.berths.length]
    // Berthed alongside, by turns heading up and down the river.
    const side = k % 2 ? -1 : 1
    const L: Lines =
      kind === 'ship'
        ? { long: g.barge * 0.95, beam: g.barge * 0.29, rail: 1.75, bow: 2.9, stern: 3.3 }
        : lines
    const B = F.sub(
      u - berthShift(q.berth, g.barge),
      q.edge + FENDER_M + L.beam / 2,
      (side * Math.PI) / 2 + (lag(seed) - 0.5) * 0.03,
      q.water,
    )
    const m: Moored = { side, gap: FENDER_M, ledge: g.over * EXAGGERATION }
    if (kind === 'ship') merchantman(B, L, seed, m)
    else barge(B, L, kind, k % 3 === 1, seed, m)
    // Another made fast outside her, waiting for the berth.
    if (k === g.stairs - 1 && g.stairs > 2) {
      const R = F.sub(
        u - berthShift(q.berth, g.barge) + 1.5,
        q.edge + 2 * FENDER_M + L.beam + lines.beam / 2,
        (-side * Math.PI) / 2,
        q.water,
      )
      barge(R, lines, 'jars', true, seed + 50)
    }
    // A skiff or two in the gap to the next berth, beyond the steps into the water.
    if (u + q.berth * 0.42 + 2 < q.w / 2 || k === 0)
      skiff(
        F.sub(
          u + q.berth * 0.42 + 0.6,
          q.edge + 3.6 + lag(seed + 4),
          1.35 + lag(seed + 5) * 0.4,
          q.water,
        ),
        6 + lag(seed + 6) * 1.5,
        seed,
      )

    // On the quay, clear of the way from the flight to the opening in the fence: a lot of
    // goods at each place, no two stretches of it alike.
    const lot = q.berth / 2
    const deep = q.back + q.v
    const rows = deep > 16 ? [3.2, 8.8, 14.6, 20.4] : [2.6, deep - 2.6]
    const places = rows.flatMap((dv) =>
      [-0.76, -0.42, 0.42, 0.76].map((x) => [x * lot, q.back - dv]),
    )
    places.forEach(([du, dv], i) => {
      const n = seed + i * 13
      const near = i < 4
      const j = [(lag(n) - 0.5) * 2.2, (lag(n + 1) - 0.5) * (near ? 0.6 : 1.8)]
      const P = F.sub(u + du + j[0], dv + j[1], (lag(n + 2) - 0.5) * 0.16, q.top)
      GOODS[(i * 5 + k * 3 + (near ? 0 : 4)) % GOODS.length](P, n + 3, deep > 16)
    })
    // On the ledge, by the wall, waiting to go up.
    const W = (du: number, turn = 0) =>
      F.sub(u + du, q.v + Math.min(1.5, g.out * 0.3), turn, q.z)
    if (kind === 'sacks' || kind === 'ship') sacks(W(-q.half - 3), 4, 1, 2, seed + 11)
    else jars(W(-q.half - 3), 3.6, 1.2, 0, seed + 11, true)
    baskets(W(q.half + 2.2), 4, seed + 12)
    const c = g.cranes?.find((x) => x.berth === k)
    if (c && g.out > 5)
      crane(
        F.sub(
          u - berthShift(q.berth, g.barge) - g.barge * 0.13 * side,
          q.edge - 2.2,
          0,
          q.z,
        ),
        c.kind,
        4.4,
        seed + 13,
      )
  })
}

/** How far a boat lies down the berth from its middle, clear of the steps into the water, metres. */
const berthShift = (berth: number, long: number) =>
  Math.max(0, long / 2 + 3 - berth * 0.42 + 1.8)

/** A drain's mouth in a quay's face at `v`: dark, in rings of voussoirs, its springing under water. */
const outlet = (F: Frame, o: Outlet, v: number, top: number, water: number) => {
  // As far under as leaves the outer ring clear of the coping.
  const ring = 0.7
  const outer = o.r + o.rings * ring
  const spring = Math.min(water - 0.2, top - 0.9 - outer)
  const N = 11
  const on = (r: number, k: number, y: number): [number, number, number] => {
    const a = Math.PI * (1 - k / N)
    return [o.u + Math.cos(a) * r, y, spring + Math.sin(a) * r]
  }
  for (let k = 0; k < N; k++)
    F.tri([o.u, v + 0.1, spring], on(o.r, k, v + 0.1), on(o.r, k + 1, v + 0.1), PART.dark)
  // Each ring stands a little before the one inside it.
  for (let n = 0; n < o.rings; n++) {
    const [r0, r1] = [o.r + n * ring, o.r + (n + 1) * ring]
    const y = v + 0.22 + n * 0.1
    for (let k = 0; k < N; k++) {
      const col = (k + n) % 2 ? C.peperino : PART.tufaGrey
      F.quad(on(r0, k, y), on(r0, k + 1, y), on(r1, k + 1, y), on(r1, k, y), col)
      F.quad(on(r0, k, v), on(r0, k + 1, v), on(r0, k + 1, y), on(r0, k, y), col)
      F.quad(on(r1, k, y), on(r1, k + 1, y), on(r1, k + 1, v), on(r1, k, v), col)
    }
  }
}

/**
 * Earth as the ground beside it is painted (shading.ts), in this light: trodden bare round
 * the docks, and packed hard and pale along the ways.
 */
const EARTH = {
  trodden: new THREE.Color('#AC9876'),
  packed: new THREE.Color('#CDBE9C'),
  /** A way worn on the terrain (shading.ts `TRACK`), as it comes out in the ground's own light. */
  way: new THREE.Color('#B5AB92'),
}

// --- round the docks -----------------------------------------------------------------

/** A slab or block lying about at (u, v), its top `up` over z and a little out of level: `a` by `b` metres. */
const loose = (
  F: Frame,
  u: number,
  v: number,
  z: number,
  a: number,
  b: number,
  up: number,
  seed: number,
  col: THREE.Color,
) => {
  const S = F.sub(u, v, (lag(seed) - 0.5) * 1.4, z)
  const tip = [lag(seed + 1) - 0.5, lag(seed + 2) - 0.5].map((t) => t * 0.16)
  const c = [
    [-a / 2, -b / 2],
    [a / 2, -b / 2],
    [a / 2, b / 2],
    [-a / 2, b / 2],
  ].map(([x, y]) => [x, y, up + x * tip[0] + y * tip[1]])
  S.quad(c[0], c[1], c[2], c[3], col)
  for (let k = 0; k < 4; k++) {
    const [p, q] = [c[k], c[(k + 1) % 4]]
    S.quad([p[0], p[1], -0.7], [q[0], q[1], -0.7], q, p, col)
  }
}

/**
 * What a paved quay's back runs out into: earth trodden up to it at each opening, slabs
 * worn loose along its edge, and goods set down on the bare ground beyond.
 */
const roundabout = (F: Frame, w: number, v: number, top: number, heads: number[]) => {
  for (const u of heads) {
    const [a, b] = [2.6, 4.4]
    const c = [
      [u - a, -v - 0.4, top - 0.02],
      [u + a, -v - 0.4, top - 0.02],
      [u + b, -v - 6, -0.45],
      [u - b, -v - 6, -0.45],
    ]
    F.quad(c[3], c[2], c[1], c[0], EARTH.packed)
    F.tri(c[0], [u - b, -v - 0.4, -0.45], c[3], EARTH.packed)
    F.tri(c[1], c[2], [u + b, -v - 0.4, -0.45], EARTH.packed)
    // Its foot runs on under the earth, which lies lower the farther off it is seen from.
    const f = [[u - b, -v - 0.4, -0.45], c[3], c[2], [u + b, -v - 0.4, -0.45]]
    const g = [
      [u - b - 1.2, -v - 0.4, EARTH_FOOT],
      [u - b - 1.2, -v - 8.5, EARTH_FOOT],
      [u + b + 1.2, -v - 8.5, EARTH_FOOT],
      [u + b + 1.2, -v - 0.4, EARTH_FOOT],
    ]
    for (let k = 0; k < 3; k++) F.quad(f[k + 1], g[k + 1], g[k], f[k], EARTH.packed)
  }
  const look = F.b.look
  F.b.look = ON_EARTH
  const n = Math.round(w / 1.7)
  for (let k = 0; k < n; k++) {
    const seed = k * 7 + Math.round(w)
    if (lag(seed) < 0.35) continue
    const u = -w / 2 + ((k + lag(seed + 1)) * w) / n
    if (heads.some((h) => Math.abs(h - u) < 4.6)) continue
    const off = 0.9 + Math.pow(lag(seed + 2), 2) * 4.5
    const [a, b] = [0.8 + lag(seed + 3) * 0.9, 0.6 + lag(seed + 4) * 0.5]
    loose(F, u, -v - off, 0, a, b, 0.09 - off * 0.016, seed, pick(PAVED, seed + 5))
  }
  const lots = Math.max(2, Math.round(w / 11))
  for (let k = 0; k < lots; k++) {
    const seed = k * 31 + Math.round(w) + 400
    const u = -w / 2 + ((k + 0.5) * w) / lots + (lag(seed) - 0.5) * 3
    if (lag(seed + 1) < 0.2 || heads.some((h) => Math.abs(h - u) < 6)) continue
    const P = F.sub(
      u,
      -v - (v > 10 ? 9 : 6.2) - lag(seed + 2) * 3,
      (lag(seed + 3) - 0.5) * 0.7,
    )
    pick(SPILT, seed + 4)(P, seed + 5, false)
  }
  F.b.look = look
}
/** Paving stones, and those that have lain in the earth. */
const PAVED = [C.stone, C.tufa, EARTH.packed]
/** How far down made earth goes to meet the ground, which is drawn as much as this under the model from afar. */
const EARTH_FOOT = -3.5
/** What is set down off the paving: what takes no harm from the ground, or is on wheels. */
const SPILT = [
  GOODS[1],
  GOODS[2],
  GOODS[5],
  GOODS[6],
  GOODS[6],
  GOODS[7],
  GOODS[7],
  GOODS[0],
]

/**
 * Where a quay stops short: the bank heaped against its end (towards `s`), and fallen
 * blocks of it down to the water. Its frame is at the wall's corner, the ledge before it.
 */
const tumbled = (F: Frame, s: number, out: number, top: number, water: number) => {
  const drop = top - water
  // The bank: from the top of the end wall down and away, and round to the ledge's front.
  const ridge = [
    [0, -6, top - 0.1],
    [0, -1, top - 0.25],
    [0, out * 0.5, top - drop * 0.55],
    [0, out, water + 0.15],
  ]
  const foot = [
    [11, -9, -1.2],
    [10, -4, water + drop * 0.35],
    [8, 0, water - 0.7],
    [4, out * 0.8, water - 0.9],
  ]
  for (let k = 0; k + 1 < ridge.length; k++) {
    const q = [ridge[k], foot[k], foot[k + 1], ridge[k + 1]].map(([u, v, z]) => [
      u * s,
      v,
      z,
    ])
    // And straight down from its foot, for where the ground is drawn lower.
    const down = [q[1], q[2]].map(([u, v]) => [u, v, EARTH_FOOT])
    F.quad(q[1], down[0], down[1], q[2], EARTH.trodden)
    if (s > 0) F.quad(q[3], q[2], q[1], q[0], EARTH.trodden)
    else F.quad(q[0], q[1], q[2], q[3], EARTH.trodden)
  }
  for (let k = 0; k < 13; k++) {
    const seed = k * 17 + (s > 0 ? 3 : 90)
    const [a, r] = [lag(seed), lag(seed + 1)]
    const u = 0.4 + a * 6
    const v = -1 + r * (out + 1.4)
    const z = top - 0.2 - ((v + 1) / (out + 1.5)) * drop - u * 0.09 * drop
    loose(
      F,
      u * s,
      v,
      Math.max(water - 0.2, z),
      1.1,
      0.6 + a * 0.3,
      0.28,
      seed + 2,
      PART.tufaGrey,
    )
  }
}

/** A quay along the river, as the pipeline lays it (wharf.ts): the top of its wall, the river on its left. */
export interface WharfLine {
  line: number[][]
  /** Whether each of its ends stands free. */
  free: [boolean, boolean]
}
/**
 * How far the wharf's own top runs back over the bank, where it lies `under` its edge on the
 * bank's own ground (pipeline wharf.ts `LEVELLED`), and where its paving gives out, metres.
 */
const WHARF = { back: 14, under: 0.33, paved: [3.2, 7.5], slab: 2 } as const

/**
 * A plain quay of tufa following the bank: its wall and coping, a paved edge worn away
 * into trodden earth behind, stones to make fast to, stairs down its face to the water,
 * and here and there a boat and what came off it. That tufa quays ran along here is known;
 * their height, their line and all that is on them are guessed (data/places/rome.yaml,
 * emporium), so the whole of it is shown as a guess.
 */
export const wharf = (b: Builder, { line, free }: WharfLine, waterLevel: number) => {
  const n = line.length
  // Each point's way over the river, square to the wall there.
  const over = line.map((_, k) => {
    const [p, q] = [line[Math.max(0, k - 1)], line[Math.min(n - 1, k + 1)]]
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    return [-(q[1] - p[1]) / L, (q[0] - p[0]) / L]
  })
  const along = [0]
  for (let k = 1; k < n; k++)
    along.push(
      along[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]),
    )
  const total = along[n - 1]
  // It runs from the water to the bank's top, so it is drawn out with the ground.
  const G = new Frame(b, line[0][0], line[0][1], 0, waterLevel)
  b.spansGround = true
  /** The frame at `s` metres along it: +v over the river, z = 0 its top. */
  const at = (s: number) => {
    let k = 0
    while (k + 2 < n && along[k + 1] < s) k++
    const t = (s - along[k]) / (along[k + 1] - along[k])
    const mix = (p: number[], q: number[], i: number) => p[i] + (q[i] - p[i]) * t
    const [p, q] = [line[k], line[k + 1]]
    const way = Math.atan2(mix(over[k], over[k + 1], 0), mix(over[k], over[k + 1], 1))
    return new Frame(b, mix(p, q, 0), mix(p, q, 1), way, mix(p, q, 2))
  }
  /** A point `s` along, `v` over the river and z over its top, in the frame of all of it. */
  const w = (s: number, v: number, z: number) => {
    const S = at(s)
    const [x, y] = S.p(0, v)
    return [x - G.cx, y - G.cy, S.base - waterLevel + z]
  }
  /**
   * Earth from what stands on the wall (`a`, `e`) back to the open ground (`c`, `d`), which
   * is drawn lower the farther off it is seen from: that edge goes down with it, so that the
   * two meet at every scale. Lit as the level ground it is, however far down it is let.
   */
  const eased = (
    [a, e, c, d]: number[][],
    [near, far]: THREE.Color[],
    looks = [0, ON_EARTH],
  ) => {
    const p = ([x, y, z]: number[]) => [G.cx + x, G.cy + y, z]
    const up = [0, 0, 1]
    const [n, f] = looks
    b.tri(p(a), p(e), p(c), waterLevel, [near, near, far], [up, up, up], [n, n, f])
    b.tri(p(a), p(c), p(d), waterLevel, [near, far, far], [up, up, up], [n, f, f])
  }
  /** The earth at the back: as pale as the way worn behind it, where one is: not by a quay that stands free. */
  const worn = (s: number) =>
    free[0] || free[1]
      ? EARTH.trodden
      : EARTH.trodden.clone().lerp(EARTH.way, Math.min(1, Math.max(0, s / 12 - 1)))
  /** Where the earth behind the wall starts to sink to the bank's: nowhere in a straight line. */
  const ebb = (s: number) => {
    const from = 9 + 1.6 * Math.sin(s / 9 + 2 * Math.sin(s / 31)) + 0.8 * Math.sin(s / 3.7)
    const end = Math.min(free[0] ? s : Infinity, free[1] ? total - s : Infinity)
    return -Math.min(from, 4 + end * 0.4)
  }
  const pieces = Math.round(total / WHARF.slab)
  const step = total / pieces
  for (let k = 0; k < pieces; k++) {
    const [a, c] = [k * step, (k + 1) * step]
    const q = (v0: number, z0: number, v1: number, z1: number, col: THREE.Color) =>
      G.quad(w(a, v0, z0), w(c, v0, z0), w(c, v1, z1), w(a, v1, z1), col)
    // The wall, down past the river's bed, and its coping.
    const foot = (s: number) => {
      const p = w(s, 0, 0)
      return [p[0], p[1], -2]
    }
    G.quad(foot(c), foot(a), w(a, 0, -0.4), w(c, 0, -0.4), PART.tufaGrey)
    q(0.14, 0, 0.14, -0.4, C.peperino)
    q(0.14, -0.4, 0, -0.4, C.peperino)
    q(-0.75, 0, 0.14, 0, C.peperino)
    // Earth behind it, sinking to the bank's own and in under it.
    const [ea, ec] = [ebb(a), ebb(c)]
    const back = [w(a, -WHARF.back, -WHARF.under), w(c, -WHARF.back, -WHARF.under)]
    const far = worn((a + c) / 2)
    eased([w(c, ec, -0.12), w(a, ea, -0.12), ...back], [EARTH.trodden, far])
    eased(
      [back[1], back[0], w(a, -WHARF.back - 3, -0.9), w(c, -WHARF.back - 3, -0.9)],
      [far, far],
      [ON_EARTH, ON_EARTH],
    )
    G.quad(
      w(a, ea, -0.12),
      w(c, ec, -0.12),
      w(c, -0.75, -0.05),
      w(a, -0.75, -0.05),
      EARTH.trodden,
    )
  }
  // The paving, in rows along the edge, each of slabs of its own lengths, sinking into the
  // earth where it is worn: whole at the edge, broken at its back, and gone past `paved`.
  const paved = (x: number) => {
    const [near, far] = WHARF.paved
    const wave = 0.5 + 0.5 * Math.sin(x / 23 + 1.3 * Math.sin(x / 61))
    return near + (far - near) * wave
  }
  const deep = 1.1
  for (let r = 0; r * deep < WHARF.paved[1] + 1; r++) {
    const v = -0.75 - r * deep
    for (let x = 0, k = 0; x < total; k++) {
      const seed = r * 977 + k * 7
      const to = Math.min(total, x + 1.1 + lag(seed) * 1.5)
      const left = paved(x) - r * deep
      if (left > 0 && (r < 2 || lag(seed + 1) < 0.35 + left * 0.45)) {
        const col = pick([C.stone, C.stone, C.tufa], seed + 2)
          .clone()
          .lerp(EARTH.trodden, Math.min(0.75, Math.max(0.1, 0.8 - left * 0.22)))
        const [a, c] = [x + 0.03, to - 0.03]
        const z = -0.02
        G.quad(
          w(a, v - deep + 0.05, z),
          w(c, v - deep + 0.05, z),
          w(c, v, z),
          w(a, v, z),
          col,
        )
      }
      x = to
    }
  }
  // Its ends: a face where the bank or a lower landing shows it.
  for (const [s, turn] of [
    [0, 1],
    [total, -1],
  ]) {
    const [p, q] = [w(s, 0.14, 0), w(s, ebb(s), -0.12)]
    const c = [p, [p[0], p[1], -3], [q[0], q[1], -3], q]
    if (turn > 0) G.quad(c[0], c[1], c[2], c[3], PART.tufaGrey)
    else G.quad(c[3], c[2], c[1], c[0], PART.tufaGrey)
    // Under the top as it sinks to the bank.
    const r = w(s, -WHARF.back, -WHARF.under)
    eased([q, [q[0], q[1], -3], [r[0], r[1], -3], r], [PART.tufaGrey, PART.tufaGrey])
  }
  b.spansGround = false
  for (const [k, s] of [0, total].entries())
    if (free[k]) {
      const E = at(s)
      tumbled(E, k ? 1 : -1, 1.6, 0, waterLevel - E.base)
    }

  // Stairs down its face, and a skiff at the foot of most.
  const flights = Math.max(1, Math.round(total / 95))
  const stairs = Array.from({ length: flights }, (_, k) => ((k + 0.55) * total) / flights)
  for (const [k, s] of stairs.entries()) {
    const E = at(s)
    const water = waterLevel - E.base
    const steps = Math.ceil((0.25 - water) / 0.24)
    const tread = 0.32
    for (let i = 0; i < steps; i++) {
      const z = -i * 0.24
      const u = (i - steps / 2) * tread
      E.box(
        u,
        u + tread + 0.01,
        0,
        1.5,
        water - 1.6,
        z - 0.02,
        PART.tufaGrey,
        C.retainingTop,
      )
    }
    if (lag(k * 7 + 2) < 0.8)
      skiff(
        E.sub((steps / 2) * tread + 3.4, 1.5 + lag(k) * 0.6, Math.PI / 2 + 0.06, water),
        6 + lag(k + 9) * 1.4,
        k * 41 + 7,
      )
  }
  const clear = (s: number, by: number) => stairs.every((x) => Math.abs(x - s) > by)

  // Stones to make fast to, out of its face.
  for (let k = 0; k < Math.floor(total / 11); k++) {
    const s = (k + 0.5) * 11
    if (!clear(s, 4)) continue
    const E = at(s)
    const z = Math.max(waterLevel - E.base + 0.7, -1.5)
    E.box(-0.34, 0.34, 0, 0.6, z, z + 0.45, C.travertine, C.travertine, true)
  }

  // Barges alongside, fewer than at the docks, with what came off them on the edge.
  const berths = Math.max(1, Math.round(total / 150))
  for (let k = 0; k < berths; k++) {
    const s = ((k + 0.5 + (lag(k * 5 + berths) - 0.5) * 0.5) * total) / berths
    const by = stairs.reduce((m, x) => (Math.abs(x - s) < Math.abs(m - s) ? x : m))
    // Off the stairs, above or below them.
    const S = Math.abs(by - s) < 17 ? by + (s < by ? -17 : 17) : s
    if (S < 14 || S > total - 14) continue
    const E = at(S)
    const L = bargeLines(12.5 + lag(k + 3) * 4)
    const water = waterLevel - E.base
    const side = k % 2 ? -1 : 1
    const v = FENDER_M + L.beam / 2 + 0.3
    barge(
      E.sub(0, v, (side * Math.PI) / 2, water),
      L,
      (['timber', 'sacks', 'none', 'jars'] as const)[k % 4],
      k % 3 !== 1,
      k * 77 + 19,
    )
    // Her rail over the quay's top, as heights here are drawn: out with the ground if under it.
    const rail = water * EXAGGERATION + L.rail + 0.5
    const made = rail < 0 ? rail / EXAGGERATION : rail
    for (const e of [-1, 1]) {
      const post = e * (L.long / 2 + 1.5)
      E.drum(post, -1.1, 0.17, 0.14, -0.5, 0.75, 7, DYE.spar)
      rope(E, [post, -1.1, 0.55], [e * L.long * 0.43, v - 0.5, made], 0.35)
    }
    timbers(E.sub(-4.5, -4.6, 1.5), 5, k + 60)
    pick(SPILT, k * 3 + 1)(E.sub(3.5, -4.4, 0.1), k + 61, false)
  }
  // And more of it along the way behind, thinning with distance from the docks.
  for (let k = 0; k < Math.floor(total / 17); k++) {
    const s = (k + 0.2 + lag(k + 70) * 0.6) * 17
    if (lag(k * 3 + 71) < 0.45 || !clear(s, 6) || s > total - 6) continue
    pick(SPILT, k * 5 + 72)(
      at(s).sub(0, -5 - lag(k + 73) * 1.5, (lag(k + 74) - 0.5) * 0.9, -0.09),
      k + 75,
      false,
    )
  }
}
