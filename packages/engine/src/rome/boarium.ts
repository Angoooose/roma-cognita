/**
 * The Forum Boarium and the strip between it and the Tiber: the cattle market, the fish
 * market by the river, the precinct of Portunus, the platform under the round temple, and
 * what lay on the embankment.
 *
 * What is known of them is little. The market was the cattle market "as its name implies"
 * (Platner and Ashby, Forum Boarium, p. 224), and nothing of its fittings has been found.
 * Varro names the fish market, "secundum Tiberim ad Portunium" (De lingua Latina 5.146).
 * Of Portunus's precinct two walls of Anio tufa stand: one flush with the temple's back,
 * with a 3 m opening, and one over 30 m long down its east side, buttressed within; a wall
 * like the first once ran on west of the temple (Digital Augustan Rome, Portunus). The round
 * temple stood on a made platform 2–3 m over the market (the same, Round Temple: Tiberis).
 *
 * Guessed: the pens, troughs and stalls, all paving, the walls' heights, the platform's edges
 * and stairs, and the goods on the embankment.
 */
import * as THREE from 'three/webgpu'
import { Frame, PART } from './architecture.ts'
import { C, ON_EARTH, SKIN, type Pt } from './builder.ts'
import { bales, baskets, cart, crane, DYE, jars, sacks, skiff, timbers } from './harbour.ts'
import { squarePaving } from './paving.ts'
import { togatus } from './statues.ts'
import type { Mire } from './wear.ts'
import { SITE_COLOURS as SITE, beam, lag } from './works.ts'

const ANIO = SITE.peperino
const STRAW = ['#BCA574', '#B09A6A', '#C6B283'].map((c) => new THREE.Color(c))
const MUD = ['#9A8059', '#957B55', '#A0865F'].map((c) => new THREE.Color(c))
/** Worn paving of the grey tufas, and the paler stone of the fish market's floor. */
const COURT = new THREE.Color('#C2BAA9')
const WASHED = new THREE.Color('#D3CBBB')
const POOL = new THREE.Color('#7F9AA0')
const FISH = ['#A9B4B8', '#8F9EA6', '#C2B7A8'].map((c) => new THREE.Color(c))

/** Draws what stands on the open ground, which goes down with it where the ground falls. */
const onEarth = (F: Frame, build: () => void) => {
  const { look } = F.b
  F.b.look = ON_EARTH
  build()
  F.b.look = look
}

/** A patch lying on the ground, its edge wandering. */
const patch = (
  F: Frame,
  u: number,
  v: number,
  a: number,
  b: number,
  z: number,
  col: THREE.Color,
  seed: number,
) => {
  const n = 11
  const at = (k: number) => {
    const t = ((k % n) / n) * Math.PI * 2
    const r = 0.72 + lag(seed + (k % n)) * 0.4
    return [u + Math.cos(t) * a * r, v + Math.sin(t) * b * r, z]
  }
  for (let k = 0; k < n; k++) F.tri([u, v, z], at(k), at(k + 1), col)
}

// --- the cattle market -------------------------------------------------------------------

/** Where beasts and spilt water churn its ground (wear.ts): the pens, and round the troughs. */
export function miresOf(d: Boarium, centre: Pt, bearing: number): Mire[] {
  const [s, c] = [Math.sin(bearing), Math.cos(bearing)]
  const on = ([u, v]: Pt): Pt => [centre[0] + c * u + s * v, centre[1] - s * u + c * v]
  return [
    ...d.pens.map(({ at, n, pen }) => ({
      at: on(at),
      half: [(n[0] * pen[0]) / 2, (n[1] * pen[1]) / 2] as const,
      bearing,
      deep: 0.55,
    })),
    ...d.troughs.map(({ at, long, along }) => ({
      at: on(at),
      half: along ? ([1, long / 2] as const) : ([long / 2, 1] as const),
      bearing,
      deep: 1,
    })),
  ]
}

export interface Boarium {
  /** The blocks of pens: the middle of each, how many across and along, and a pen's size. */
  pens: { at: Pt; n: [number, number]; pen: [number, number] }[]
  /** The troughs: the middle of each, its length, and whether it lies along v. */
  troughs: { at: Pt; long: number; along?: boolean }[]
  /** Dealers' awnings, each turned this many degrees. */
  awnings: { at: Pt; turn: number }[]
  /** Carts of fodder. */
  carts: { at: Pt; turn: number }[]
}

/** A length of rail fence from `a` to `b`: posts, and three rails between them. */
const rails = (F: Frame, a: Pt, b: Pt, seed: number) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n = Math.max(1, Math.round(L / 2.1))
  const at = (k: number): Pt => [
    a[0] + ((b[0] - a[0]) * k) / n + (lag(seed + k * 3) - 0.5) * 0.08,
    a[1] + ((b[1] - a[1]) * k) / n + (lag(seed + k * 5) - 0.5) * 0.08,
  ]
  for (let k = 0; k <= n; k++) {
    const [u, v] = at(k)
    const h = 1.42 + lag(seed + k) * 0.16
    F.box(u - 0.075, u + 0.075, v - 0.075, v + 0.075, -0.3, h, k % 3 ? DYE.spar : DYE.wale)
  }
  for (let k = 0; k < n; k++)
    for (const [i, z] of [0.42, 0.84, 1.26].entries()) {
      const [p, q] = [at(k), at(k + 1)]
      const e = (lag(seed + k * 7 + i) - 0.5) * 0.09
      beam(F, [p[0], p[1], z + e], [q[0], q[1], z - e], 0.075, DYE.spar)
    }
}

/** A gate of rails hung at `at`, its leaf `w` wide turned `turn` from the fence along u. */
const leaf = (F: Frame, at: Pt, w: number, turn: number) => {
  const G = F.sub(at[0], at[1], turn)
  for (const z of [0.35, 0.8, 1.25]) beam(G, [0, 0, z], [w, 0, z], 0.07, DYE.deck)
  for (const u of [0.04, w - 0.04]) beam(G, [u, 0, 0.25], [u, 0, 1.35], 0.08, DYE.deck)
  beam(G, [0, 0, 0.35], [w, 0, 1.25], 0.06, DYE.deck)
}

const GATE_M = 1.9

function pens(F: Frame, d: Boarium['pens'][number], seed: number) {
  const [nu, nv] = d.n
  const [pw, pl] = d.pen
  const [w, l] = [nu * pw, nv * pl]
  const B = F.sub(d.at[0], d.at[1])
  // Trodden darker within, with straw thrown down in wisps.
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const [u, v] = [-w / 2 + (i + 0.5) * pw, -l / 2 + (j + 0.5) * pl]
      const s = seed + i * 13 + j * 29
      const [a, b] = [pw / 2 - 0.12, pl / 2 - 0.12]
      B.quad(
        [u - a, v - b, 0.045],
        [u + a, v - b, 0.045],
        [u + a, v + b, 0.045],
        [u - a, v + b, 0.045],
        MUD[(i * 2 + j) % 3],
      )
      for (let k = 0; k < 6; k++) {
        if (lag(s + k * 11) < 0.35) continue
        const at = (e: number, r: number) => (lag(s + k * 7 + e) - 0.5) * 2 * (r - 0.7)
        patch(
          B,
          u + at(1, a),
          v + at(2, b),
          0.35 + lag(s + k) * 0.5,
          0.25 + lag(s + k + 3) * 0.35,
          0.06 + k * 0.004,
          STRAW[k % 3],
          s + k * 5,
        )
      }
    }
  for (let j = 0; j <= nv; j++)
    rails(B, [-w / 2, -l / 2 + j * pl], [w / 2, -l / 2 + j * pl], seed + j * 11)
  // The lines along v: whole between the pens, the outer two with a gate to each pen.
  for (let i = 0; i <= nu; i++) {
    const u = -w / 2 + i * pw
    const outer = i === 0 || i === nu
    for (let j = 0; j < nv; j++) {
      const [v0, v1] = [-l / 2 + j * pl, -l / 2 + (j + 1) * pl]
      const s = seed + 200 + i * 17 + j * 5
      if (!outer) {
        rails(B, [u, v0], [u, v1], s)
        continue
      }
      const g = v0 + (pl - GATE_M) / 2
      rails(B, [u, v0], [u, g], s)
      rails(B, [u, g + GATE_M], [u, v1], s + 3)
      // Some shut, some swung back outwards.
      const open = lag(s + 9) > 0.45
      leaf(B, [u, g], GATE_M, Math.PI / 2 + (open ? (i === 0 ? 1.5 : -1.5) : 0))
    }
  }
}

function trough(F: Frame, long: number) {
  const [a, b] = [long / 2, 0.62]
  F.box(-a - 1.1, a + 1.1, -b - 1.1, b + 1.1, -0.4, 0.07, C.peperino)
  F.box(-a, a, -b, b, -0.4, 0.2, C.travertine)
  for (const s of [-1, 1]) {
    F.box(s > 0 ? a - 0.18 : -a, s > 0 ? a : -a + 0.18, -b, b, 0.2, 0.78, C.travertine)
    F.box(-a, a, s > 0 ? b - 0.18 : -b, s > 0 ? b : -b + 0.18, 0.2, 0.78, C.travertine)
  }
  F.box(-a + 0.18, a - 0.18, -b + 0.18, b - 0.18, 0.2, 0.62, PART.water)
  // The post its spout stands in.
  F.box(-0.32, 0.32, -b - 0.5, -b, -0.4, 1.35, C.travertine)
  F.box(-0.4, 0.4, -b - 0.56, -b + 0.04, 1.35, 1.52, C.travertine, C.travertine, true)
  F.box(-0.05, 0.05, -b, -b + 0.36, 1.02, 1.12, PART.bronze)
  F.box(-0.035, 0.035, -b + 0.28, -b + 0.35, 0.6, 1.04, PART.water)
}

/** A cloth on poles, `w` by `l`, over a table; `goods` are set out under it. */
function shade(F: Frame, w: number, l: number, seed: number, goods?: (S: Frame) => void) {
  const col = DYE.awning[Math.floor(lag(seed) * 3) % 3]
  const [hi, lo] = [2.75, 2.2]
  for (const u of [-w / 2, w / 2]) {
    beam(F, [u, l / 2, -0.2], [u, l / 2, hi], 0.1, DYE.spar)
    beam(F, [u, -l / 2, -0.2], [u, -l / 2, lo], 0.1, DYE.spar)
  }
  const n = 5
  const at = (i: number, j: number) => {
    const [s, t] = [i / n, j]
    return [
      (s - 0.5) * (w + 0.4),
      (t - 0.5) * (l + 0.5),
      lo + (hi - lo) * t - 0.2 * Math.sin(s * Math.PI),
    ]
  }
  for (let i = 0; i < n; i++) {
    F.quad(at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1), col)
    F.quad(at(i, 1), at(i + 1, 1), at(i + 1, 0), at(i, 0), col)
  }
  goods?.(F)
}

export function boarium(F: Frame, d: Boarium) {
  onEarth(F, () => {
    d.pens.forEach((p, k) => pens(F, p, 31 + k * 97))
    for (const t of d.troughs)
      trough(F.sub(t.at[0], t.at[1], t.along ? Math.PI / 2 : 0), t.long)
    d.awnings.forEach(({ at, turn }, k) =>
      shade(F.sub(at[0], at[1], (turn * Math.PI) / 180), 3.6, 2.6, k * 7 + 3, (S) => {
        // A dealer's table and bench, and hobbles and halters in baskets.
        S.box(-1.1, 1.1, -0.3, 0.35, 0.7, 0.78, DYE.deck, DYE.deck, true)
        for (const u of [-0.9, 0.9])
          S.box(u - 0.06, u + 0.06, -0.2, 0.25, -0.2, 0.7, DYE.spar)
        S.box(-0.9, 0.9, -0.95, -0.65, 0.38, 0.45, DYE.deck, DYE.deck, true)
        for (const u of [-0.7, 0.7])
          S.box(u - 0.05, u + 0.05, -0.9, -0.7, -0.2, 0.38, DYE.spar)
        baskets(S.sub(1.2, 0.95), 2, k + 4)
      }),
    )
    d.carts.forEach(({ at, turn }, k) => {
      const S = F.sub(at[0], at[1], (turn * Math.PI) / 180)
      cart(S, false, k * 5 + 1)
      // Its load of hay, and what fell from it.
      S.drum(0, 0, 0.95, 0.75, 0.9, 1.5, 9, STRAW[0], null)
      S.drum(0, 0, 0.75, 0.2, 1.5, 1.95, 9, STRAW[2])
      patch(S, 1.4, -1, 1.3, 1.1, 0.06, STRAW[1], k * 3 + 50)
    })
  })
}

// --- the fish market ---------------------------------------------------------------------

export interface Piscarium {
  /** Rows of stalls: how far across, from where along, and how many. */
  rows: { at: number; from: number; n: number }[]
}

/** A slab of stone on two feet, wet, with the catch laid out, and a tub before it. */
function fishStall(F: Frame, seed: number) {
  shade(F, 3.3, 2.5, seed, (S) => {
    S.box(-1.35, 1.35, 0.1, 0.95, 0.74, 0.86, C.travertine, C.travertine, true)
    for (const u of [-0.95, 0.95])
      S.box(u - 0.14, u + 0.14, 0.2, 0.85, -0.2, 0.74, C.peperino)
    for (let k = 0; k < 9; k++) {
      if (lag(seed + k * 3) < 0.2) continue
      const u = -1.15 + k * 0.28
      const h = 0.4 + lag(seed + k) * 0.25
      const col = FISH[Math.floor(lag(seed + k * 5) * 3) % 3]
      // A fish, broad at the shoulder, with its tail to the seller.
      const z = 0.93
      const [n, m, t] = [
        [u, 0.88, z - 0.03],
        [u, 0.88 - h * 0.35, z + 0.04],
        [u, 0.88 - h, z - 0.03],
      ]
      for (const s of [-1, 1]) {
        const side = [u + s * 0.085, 0.88 - h * 0.35, z - 0.05]
        if (s > 0) {
          S.tri(n, m, side, col)
          S.tri(m, t, side, col)
        } else {
          S.tri(n, side, m, col)
          S.tri(m, side, t, col)
        }
      }
    }
    baskets(S.sub(-0.5, -0.6), 2, seed + 2)
    // A tub for the live ones.
    const u = lag(seed + 8) > 0.5 ? 1.2 : -1.2
    S.drum(u, 1.55, 0.42, 0.5, -0.1, 0.55, 12, DYE.wale, null)
    S.drum(u, 1.55, 0.43, 0.43, 0.4, 0.46, 12, POOL, POOL)
  })
}

export function piscarium(F: Frame, d: Piscarium, w: number, l: number) {
  squarePaving(F, w, l, [4, 3, 4, 3], WASHED)
  onEarth(F, () => {
    d.rows.forEach((r, i) => {
      for (let k = 0; k < r.n; k++) {
        const s = i * 23 + k * 5
        if (lag(s + 3) < 0.16) continue
        const S = F.sub(
          r.at + (lag(s) - 0.5) * 0.7,
          r.from + k * 4.5 + (lag(s + 1) - 0.5) * 0.6,
          (i % 2 ? Math.PI / 2 : -Math.PI / 2) + (lag(s + 2) - 0.5) * 0.12,
          0.1,
        )
        fishStall(S, s)
      }
    })
  })
}

// --- the precinct of Portunus ------------------------------------------------------------

export interface Precinct {
  /** Its east wall, over from the temple's middle, and from where to where along. */
  east: { u: number; from: number; to: number }
  /** The walls' height and the east one's thickness. */
  h: number
  thick: number
  /** Its rear wall, once built: how far along, how far west it ran, and its opening. */
  rear?: { v: number; west: number; door: Pt }
  /** The temple's own ground, across and along, which the paving goes round. */
  temple: [number, number]
  /** The bases of Gaius and Lucius Caesar, either side of the way to the temple's stair. */
  caesars?: [number, number]
}

/** A wall of squared tufa, in courses, under a coping of travertine. */
const walling = (F: Frame, u0: number, u1: number, v0: number, v1: number, h: number) => {
  F.box(u0 - 0.12, u1 + 0.12, v0 - 0.12, v1 + 0.12, -F.deep, 0.5, ANIO)
  F.box(u0, u1, v0, v1, 0.5, h - 0.22, ANIO)
  F.box(u0 - 0.14, u1 + 0.14, v0 - 0.14, v1 + 0.14, h - 0.22, h, C.travertine)
}

export function precinct(F: Frame, d: Precinct, w: number, l: number) {
  const { u, from, to } = d.east
  const t = d.thick
  walling(F, u, u + t, from, to, d.h)
  // Its buttresses, on the inner face.
  const n = Math.round((to - from) / 5)
  for (let k = 0; k < n; k++) {
    const v = from + ((k + 0.5) * (to - from)) / n
    if (d.rear && v < d.rear.v + 1.2) continue
    F.box(u - 1.2, u, v - 0.5, v + 0.5, -F.deep, d.h - 0.9, ANIO)
    // Weathered back to the wall at its head.
    F.quad(
      [u - 1.2, v - 0.5, d.h - 0.9],
      [u - 1.2, v + 0.5, d.h - 0.9],
      [u, v + 0.5, d.h - 0.3],
      [u, v - 0.5, d.h - 0.3],
      ANIO,
    )
    F.tri(
      [u - 1.2, v - 0.5, d.h - 0.9],
      [u, v - 0.5, d.h - 0.3],
      [u, v - 0.5, d.h - 0.9],
      ANIO,
    )
    F.tri(
      [u - 1.2, v + 0.5, d.h - 0.9],
      [u, v + 0.5, d.h - 0.9],
      [u, v + 0.5, d.h - 0.3],
      ANIO,
    )
  }
  const [tw, tl] = d.temple
  if (d.rear) {
    const { v, west, door } = d.rear
    const wall = (a: number, b: number) => walling(F, a, b, v, v + 0.9, d.h)
    wall(-west, -tw / 2)
    wall(tw / 2, door[0])
    wall(door[1], u)
    // The opening's lintel and threshold.
    F.box(
      door[0] - 0.3,
      door[1] + 0.3,
      v - 0.05,
      v + 0.95,
      d.h - 1,
      d.h - 0.22,
      C.travertine,
      C.travertine,
      true,
    )
    F.box(
      door[0] - 0.44,
      door[1] + 0.44,
      v - 0.14,
      v + 1.04,
      d.h - 0.22,
      d.h,
      C.travertine,
      C.travertine,
      true,
    )
    F.box(door[0], door[1], v, v + 0.9, -0.3, 0.16, C.travertine)
  }
  // The court's floor: beside the temple on either hand, and before it.
  const [u0, u1] = [d.rear ? -d.rear.west : -w / 2, u]
  const back = d.rear ? d.rear.v + 0.9 : -tl / 2
  const front = l / 2
  const lay = (
    a: number,
    b: number,
    c: number,
    e: number,
    edges: [number, number, number, number],
  ) => squarePaving(F.sub((a + b) / 2, (c + e) / 2), b - a, e - c, edges, COURT)
  lay(tw / 2 + 0.1, u1, back, tl / 2, [0.1, 0.1, 0.1, 0.1])
  lay(u0, -tw / 2 - 0.1, back, tl / 2, [0.1, 0.1, 0.1, 2.4])
  lay(u0, u1, tl / 2, front, [4, 2, 0.1, 3])
  if (d.caesars) {
    const [cu, cv] = d.caesars
    for (const s of [-1, 1]) {
      const S = F.sub(s * cu, cv)
      S.box(-0.75, 0.75, -0.7, 0.7, -F.deep, 0.32, C.travertine)
      S.box(-0.6, 0.6, -0.55, 0.55, 0.32, 1.5, C.travertine)
      S.box(-0.72, 0.72, -0.67, 0.67, 1.5, 1.72, C.travertine)
      togatus(S, 0, 0, 1.72, 1.95, PART.bronze)
    }
  }
}

// --- the timber dealers' portico ----------------------------------------------------------

/**
 * The portico the aediles of 192 BCE built "extra portam Trigeminam inter lignarios", outside
 * the gate among the timber dealers (Livy 35.41.10). Nothing of it has been found: its place,
 * its plain piers and its size are guesses, as is the dealers' yard behind it.
 */
export interface Lignarii {
  /** How deep the portico is, how high its piers, and how far apart. */
  portico: { depth: number; h: number; bay: number }
  /** The stacks of timber in the yard: the middle of each, its length, and its turn in degrees. */
  stacks: { at: Pt; long: number; turn?: number }[]
  /** Trestles with a beam on them being sawn. */
  saws: { at: Pt; turn: number }[]
}

/** A squared beam up on two trestles, a saw left in its cut, and the dust under it. */
const sawing = (F: Frame, seed: number) => {
  for (const v of [-1.7, 1.7])
    for (const s of [-1, 1]) {
      beam(F, [s * 0.75, v - 0.25, -0.2], [0, v, 1.15], 0.12, DYE.wale)
      beam(F, [s * 0.75, v + 0.25, -0.2], [0, v, 1.15], 0.12, DYE.wale)
    }
  F.box(-0.2, 0.2, -3.1, 3.1, 1.12, 1.5, DYE.spar, DYE.deck, true)
  F.box(-0.02, 0.02, 0.35, 0.5, 0.55, 2.15, PART.bronze)
  for (const z of [0.55, 2.15]) F.box(-0.3, 0.3, 0.37, 0.48, z - 0.04, z + 0.04, DYE.wale)
  patch(F, 0.1, 0.4, 1.1, 1.5, 0.06, STRAW[2], seed)
}

export function lignarii(F: Frame, d: Lignarii, w: number, l: number) {
  const { depth, h, bay } = d.portico
  const [v0, v1] = [l / 2 - depth, l / 2]
  const a = w / 2
  F.box(-a, a, v0, v1, -F.deep, 0.24, C.tufa, COURT)
  const n = Math.round((w - 0.8) / bay)
  const at = (k: number) => -a + 0.4 + ((w - 0.8) * k) / n
  // Piers along the road, a beam over them, and a wall behind with ways through to the yard.
  for (let k = 0; k <= n; k++) {
    F.box(at(k) - 0.3, at(k) + 0.3, v1 - 0.8, v1 - 0.2, 0.24, h - 0.2, ANIO)
    F.box(at(k) - 0.38, at(k) + 0.38, v1 - 0.88, v1 - 0.12, h - 0.2, h, ANIO, ANIO, true)
  }
  F.box(-a, a, v1 - 0.78, v1 - 0.22, h, h + 0.4, DYE.wale, DYE.wale, true)
  for (let k = 0; k < n; k++) {
    const [p, q] = [at(k) - (k ? 0 : 0.4), at(k + 1) + (k === n - 1 ? 0.4 : 0)]
    if (k % 3 !== 1) {
      F.box(p, q, v0, v0 + 0.45, 0.24, h + 0.4, C.tufa)
      continue
    }
    const m = (p + q) / 2
    F.box(p, m - 1.25, v0, v0 + 0.45, 0.24, h + 0.4, C.tufa)
    F.box(m + 1.25, q, v0, v0 + 0.45, 0.24, h + 0.4, C.tufa)
    F.box(m - 1.25, m + 1.25, v0, v0 + 0.45, h - 0.7, h + 0.4, C.tufa, C.tufa, true)
  }
  // Its roof of tiles, a ridge along the middle.
  const mid = (v0 + v1) / 2
  const run = depth / 2 + 0.55
  const [low, high] = [h + 0.36, h + 0.36 + run * 0.42]
  const slope = Math.hypot(run, high - low)
  const [r0, r1] = [-a - 0.35, a + 0.35]
  const { look } = F.b
  F.b.look = SKIN.roof * 10 + 4.2
  for (const s of [1, -1]) {
    const e = mid + s * run
    const [p, q] = s > 0 ? [r0, r1] : [r1, r0]
    F.skinQuad(
      [p, mid, high, 0, 0, slope],
      [q, mid, high, r1 - r0, 0, slope],
      [q, e, low, r1 - r0, slope, slope],
      [p, e, low, 0, slope, slope],
      C.roofTemple,
    )
  }
  F.b.look = look
  for (const s of [1, -1]) {
    const u = s * a
    const [p, q] = s > 0 ? [v0, v1] : [v1, v0]
    F.tri([u, p, h + 0.4], [u, q, h + 0.4], [u, mid, high - 0.05], C.tufa)
  }
  // Rafters' undersides, seen from the road.
  F.box(-a, a, v0 + 0.45, v1 - 0.78, h + 0.3, h + 0.34, DYE.deck, null, true)
  onEarth(F, () => {
    // The yard: rails round it, stacks of timber, and the sawyers' trestles.
    const e = -l / 2 + 0.3
    rails(F, [-a + 0.3, v0], [-a + 0.3, e], 911)
    rails(F, [a - 0.3, e], [a - 0.3, v0], 923)
    rails(F, [-a + 0.3, e], [-2.6, e], 937)
    rails(F, [2.6, e], [a - 0.3, e], 941)
    d.stacks.forEach((s, k) =>
      timbers(F.sub(s.at[0], s.at[1], ((s.turn ?? 0) * Math.PI) / 180), s.long, 61 + k * 7),
    )
    d.saws.forEach((s, k) =>
      sawing(F.sub(s.at[0], s.at[1], (s.turn * Math.PI) / 180), 71 + k * 9),
    )
  })
}

// --- the round temple's platform ---------------------------------------------------------

/** A platform under a building, `w` by `l` and `h` high, a flight set in the middle of its front. */
export function platform(F: Frame, [w, l, h]: [number, number, number], within: number) {
  const run = Frame.flight(h)
  const half = 4.2
  const [a, b] = [w / 2, l / 2]
  const body = (u0: number, u1: number, v0: number, v1: number) => {
    F.box(u0, u1, v0, v1, -F.deep, h - 0.35, C.tufa, null)
    F.box(u0, u1, v0, v1, h - 0.35, h - 0.02, C.travertine, C.stone)
  }
  body(-a, a, -b, b - run)
  body(-a, -half, b - run, b)
  body(half, a, b - run, b)
  F.steps(-half, half, b - run, b, 0, h, '+v', C.travertine)
  // Its coping, a little proud of the wall and of the floor.
  const lip = (u0: number, u1: number, v0: number, v1: number) =>
    F.box(u0, u1, v0, v1, h - 0.3, h + 0.12, C.travertine, C.travertine, true)
  lip(-a - 0.14, a + 0.14, -b - 0.14, -b + 0.5)
  lip(-a - 0.14, -a + 0.5, -b + 0.5, b + 0.14)
  lip(a - 0.5, a + 0.14, -b + 0.5, b + 0.14)
  lip(-a + 0.5, -half, b - 0.5, b + 0.14)
  lip(half, a - 0.5, b - 0.5, b + 0.14)
  // Its paving, laid in strips clear of the temple's lowest step.
  const T = F.sub(0, 0, 0, h)
  const [p, q] = [a - 0.5, b - 0.5]
  T.paved(-p, p, -q, -within, 0.02, C.stone)
  T.paved(-p, -within, -within, within, 0.02, C.stone)
  T.paved(within, p, -within, within, 0.02, C.stone)
  T.paved(-p, p, within, b - run, 0.02, C.stone)
}

// --- the embankment ----------------------------------------------------------------------

/** What lies on the embankment, in order along it: where along, and what. */
export type Landed = {
  u: number
  what: 'jars' | 'sacks' | 'timber' | 'bales' | 'crane' | 'skiff'
}

/** Goods landed on a quay `l` deep whose paved top is `top` and whose river is at `water`. */
export function landed(F: Frame, goods: Landed[], l: number, top: number, water: number) {
  // Posts to make fast to, along its edge.
  for (const { u, what } of goods) {
    const s = Math.round(u * 3) + 400
    const S = F.sub(u, -0.6 + (lag(s) - 0.5) * 1.6, (lag(s + 1) - 0.5) * 0.3, top)
    if (what === 'jars') {
      jars(S, 3.2, 1.8, 0, s, true)
      jars(S.sub(4.1, 0.4), 1.6, 1.5, 0, s + 9, true)
    } else if (what === 'sacks') {
      sacks(S, 5, 2, 3, s)
      baskets(S.sub(3, 0.2), 4, s + 3)
    } else if (what === 'timber') {
      const T = S.sub(0, -0.4, Math.PI / 2)
      timbers(T, 7.5, s)
    } else if (what === 'bales') {
      bales(S, s)
      cart(S.sub(4.6, -0.6, 1.2), true, s + 5)
    } else if (what === 'crane') crane(F.sub(u, l / 2 - 2.6, 0, top), 'post', 4.4, s)
    else skiff(F.sub(u, l / 2 + 1.7, Math.PI / 2, water), 6.5, s)
  }
}
