/**
 * The two stone theatres dedicated in 13 BCE, Marcellus' by Augustus (Dio 54.26.1) and
 * Balbus' by himself (54.25.2), and how they went up. Both stand on vaults, as Pompey's does,
 * and go up as his is drawn to (pompey.ts), each by its own plan and pace.
 *
 * Marcellus' is the better known. Its front stands to the top of the second storey, on
 * Caesar's foundations (marcellus.ts), and is drawn on that outline:
 * - "three series of open arcades", Doric with "an attic, 1.20 metre high" over it, then
 *   Ionic (Platner & Ashby, pp. 514–515), 41 bays of them (Passos 2021, p. 207). The third
 *   storey is lost: a wall with Corinthian pilasters in later study (Sovrintendenza).
 * - The Doric columns are eight of their diameters high and the Ionic nine, an Ionic column as
 *   thick below as a Doric above (Anderson & others). How thick is an inference.
 * - White marble theatre masks from the keys of its arches (Sovrintendenza).
 * - A walk behind columns at the top of the seats: two Corinthian capitals were found, which
 *   Fidenzoni took for one and Calza Bini did not (Passos, p. 198).
 * - Four great columns of Scaurus' house in its "regia" (Asconius, on Scaur. 45), taken here
 *   as the stage's royal door, where Platner & Ashby hold it may be a hall at its side.
 * - A hall at each end of the stage, and behind it a walled space with two small square
 *   buildings, on the Marble Plan (Digital Augustan Rome), whose use is disputed.
 *
 * Of Balbus' what is known is its breadth, its frame of travertine and tufa with walls of
 * concrete faced in reticulate, and four small columns of onyx (Pliny, NH 36.60). Its front is
 * drawn after Marcellus', a guess.
 *
 * Guessed of both: how much stood in each year. That Marcellus' could be sat in by 17 BCE,
 * unfinished, is known (Platner & Ashby, p. 513).
 */
import * as THREE from 'three/webgpu'
import { Frame, hall, PART, type Storey } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { type TheatreFooting, theatreFooting, theatreSlab } from './marcellus.ts'
import {
  curve,
  type Rising,
  round,
  seating,
  slopeOf,
  STAGE,
  stageBuilding,
  substructure,
  type Theatre,
} from './pompey.ts'
import { type CurvedSquare, curvedPaving } from './paving.ts'
import { drumDown } from './sosianus.ts'
import { carver } from './statues.ts'
import { arcFaces, hoist, lag, type Rect, scaffold, SITE_COLOURS as SITE } from './works.ts'
import {
  ashlar,
  at,
  clutter,
  COL,
  cords,
  cubes,
  flat,
  heap,
  pit,
  shed,
  Site,
  stack,
  trodden,
} from './worksite.ts'

export interface StoneTheatre extends Theatre {
  /** The arches round its curve, and how deep the gallery behind them is, metres. */
  bays: number
  gallery: number
  /** Where the ring walls under its seats stand, metres out. */
  rings: [number, number, number]
  /** How high its floor is over the bottom of the pit its foundations lie in, metres. */
  lift?: number
  /** The attic between its first storey and its second, metres. */
  attic?: number
  /** Marble masks on the keys of its arches. */
  masks?: boolean
  /** The columns by the stage's middle door: how high, how thick, and their stone. */
  regia: { h: number; d: number; colour: string }
  /** Halls at the ends of its stage, across and along, with an apse or without. */
  halls: { size: [number, number]; apse?: boolean }
  /** The walled space behind its stage: how far out it reaches, and how high its wall is. */
  yard?: { out: number; h: number }
  /** The paved square before its curve, whose slabs keep to it. */
  square?: CurvedSquare
}

const LUNA = new THREE.Color('#EFEBE2')
const FLOOR = new THREE.Color('#DDD3BF')
const HAIR = new THREE.Color('#D9D2C4')

/** A theatre mask of marble on the key of an arch, its face `s` high; `Q` looks out from the wall. */
function mask(Q: Frame, z: number, s: number, seed: number) {
  const carve = carver(Q, 0, 0.12, z, s, LUNA)
  // The face, broad at the brow, and a beard or a bare chin under the open mouth.
  const chin = lag(seed) > 0.5 ? 0.4 : 0.3
  carve(
    [
      [0, 0.1, 0.06, chin * 0.7, 0.16],
      [0, 0.14, 0.3, 0.38, 0.24],
      [0, 0.12, 0.62, 0.4, 0.26],
      [0, 0.06, 0.88, 0.34, 0.22],
    ],
    { n: 8 },
  )
  // Its hair piled over the brow, and hanging in locks at the sides.
  const locks = carver(Q, 0, 0.12, z, s, HAIR)
  locks(
    [
      [-0.4, 0.1, 0.9, 0.12, 0.16],
      [0, 0.22, 1.06, 0.18, 0.2],
      [0.4, 0.1, 0.9, 0.12, 0.16],
    ],
    { n: 6, side: [0, 0, 1] },
  )
  for (const e of [-1, 1])
    locks(
      [
        [e * 0.42, 0.06, 0.3, 0.07, 0.1],
        [e * 0.43, 0.08, 0.86, 0.1, 0.13],
      ],
      { n: 5 },
    )
  // The mouth and eyes, cut through.
  const hole = (x: number, y0: number, w: number, h: number, out: number) =>
    Q.quad(
      [(x - w / 2) * s, 0.12 + out * s, z + y0 * s],
      [(x + w / 2) * s, 0.12 + out * s, z + y0 * s],
      [(x + w / 2) * s, 0.12 + (out - 0.02) * s, z + (y0 + h) * s],
      [(x - w / 2) * s, 0.12 + (out - 0.02) * s, z + (y0 + h) * s],
      PART.dark,
    )
  hole(0, 0.18, 0.36, 0.2, 0.41)
  for (const e of [-1, 1]) hole(e * 0.18, 0.58, 0.15, 0.09, 0.4)
}

/** The frame of a bay of the curve, looking out from its middle, and how wide the bay is. */
function bayFrame(O: Frame, R: number, bays: number, k: number) {
  const a = round((k + 0.5) / bays)
  const out = R * Math.cos(Math.PI / bays / 2)
  return O.sub(Math.cos(a) * out, Math.sin(a) * out, Math.PI / 2 - a)
}

/** A flat pilaster on a wall whose face is at v, with a base and a leafed capital. */
function pilaster(
  Q: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  w: number,
  col: THREE.Color,
) {
  const c = w * 1.15
  Q.box(u - w / 2, u + w / 2, v - 0.1, v + 0.2, z + 0.4, z + h - c, col)
  Q.box(u - w * 0.62, u + w * 0.62, v - 0.1, v + 0.32, z, z + 0.4, col)
  for (const [f, k0, k1] of [
    [0.52, 0, 0.42],
    [0.6, 0.42, 0.78],
    [0.72, 0.78, 1],
  ])
    Q.box(
      u - w * f,
      u + w * f,
      v - 0.1,
      v + 0.2 + (f - 0.5) * 0.9,
      z + h - c + c * k0,
      z + h - c + c * k1,
      col,
    )
}

/** Its curved front, storey on storey, and the walk behind columns at the top of the seats. */
function front(O: Frame, d: StoneTheatre, face: THREE.Color) {
  const [R, G] = [d.radius, d.gallery]
  const [a0, a1] = [Math.PI, Math.PI * 2]
  const bay = (Math.PI * R) / d.bays
  let z = 0
  for (const [i, st] of d.storeys.entries()) {
    if (st.open) {
      O.arcadeArc(0, 0, R, a0, a1, G, z, [st], bay, face)
      if (d.masks)
        for (let k = 0; k < d.bays; k++) {
          const ent = Math.min(1.6, st.h * 0.13)
          mask(bayFrame(O, R, d.bays, k), z + st.h - ent - 1.25, 1.35, k * 3 + i)
        }
    } else top(z, st)
    z += st.h
    if (!i && d.attic) {
      const T = 0.35
      O.ring(0, 0, R - 1.2, R + T, z, z + d.attic - 0.2, 96, face, face, a0, a1)
      O.ring(
        0,
        0,
        R - 1.2,
        R + T + 0.15,
        z + d.attic - 0.2,
        z + d.attic,
        96,
        face,
        face,
        a0,
        a1,
      )
      z += d.attic
    }
  }
  /** The top storey: a wall with pilasters outside, open on columns inside. */
  function top(z: number, st: Storey) {
    const h = st.h
    const foot = 1.3
    const ent = 1.5
    const thick = 1.1
    for (let k = 0; k < d.bays; k++) {
      const Q = bayFrame(O, R, d.bays, k)
      const w = 2 * R * Math.sin(Math.PI / d.bays / 2)
      Q.box(-w / 2 - 0.04, w / 2 + 0.04, -thick, 0, z, z + h - ent, face, null)
      Q.box(-w / 2 - 0.04, w / 2 + 0.04, 0, 0.28, z, z + foot, face)
      pilaster(Q, -w / 2, 0, z + foot, h - ent - foot, 0.95, face)
      if (k === d.bays - 1) pilaster(Q, w / 2, 0, z + foot, h - ent - foot, 0.95, face)
      Q.entablature(-w / 2 - 0.1, w / 2 + 0.1, -thick, 0.2, z + h - ent, ent, face, 0.3)
      // A window in every other bay, to light the walk behind.
      if (k % 2) {
        const y = z + foot + (h - ent - foot) * 0.42
        Q.box(-0.75, 0.75, 0, 0.1, y - 0.2, y, face)
        Q.quad(
          [0.55, 0.03, y],
          [-0.55, 0.03, y],
          [-0.55, 0.03, y + 1.7],
          [0.55, 0.03, y + 1.7],
          PART.dark,
        )
      }
    }
    // The walk: its floor, its columns over the seats and the lean-to of tiles over it.
    const r = R - G - 0.3
    O.ring(0, 0, r - 0.6, R - 0.5, z - 0.5, z + 0.1, 60, face, FLOOR, a0, a1)
    const ch = Math.min(7.5, h - ent - 1)
    const n = d.bays
    for (let k = 0; k <= n; k++) {
      const [u, v] = at(r, round(k / n))
      O.sub(u, v, Math.PI / 2 - round(k / n)).column(
        0,
        0,
        0.72,
        z + 0.1,
        ch,
        'corinthian',
        face,
      )
    }
    O.ring(0, 0, r - 0.5, r + 0.4, z + 0.1 + ch, z + 0.9 + ch, 60, face, face, a0, a1)
    const [e0, e1] = [z + 0.9 + ch, z + h - ent + 0.2]
    for (let k = 0; k < 60; k++) {
      const p = (q: number, m: number, e: number) => [...at(q, round(m / 60)), e]
      O.quad(
        p(r - 0.7, k, e0),
        p(r - 0.7, k + 1, e0),
        p(R - 0.9, k + 1, e1),
        p(R - 0.9, k, e1),
        C.roofTemple,
      )
    }
  }
}

/** The stage's own wall of columns in storeys, its three doors, and its roof. */
function scene(O: Frame, d: StoneTheatre, face: THREE.Color, shade: THREE.Color) {
  const half = (d.stage ?? d.radius * 1.5) / 2
  const [v0, v1] = [STAGE, STAGE + d.scaena]
  const high = d.h * 0.86
  O.box(-half, half, v0, v1, -O.deep, high, shade, null)
  // The boards, and the stone front they stand behind, with niches in it.
  const reach = Math.min(half, d.orchestra + 12)
  O.box(-reach, reach, 0, v0, -O.deep, 1.4, face, C.timber)
  for (let k = 0; k < 13; k++) {
    if (k % 2) continue
    const u = -reach + (2 * reach * (k + 0.5)) / 13
    O.quad(
      [u + 0.9, -0.03, 0.2],
      [u - 0.9, -0.03, 0.2],
      [u - 0.9, -0.03, 1.15],
      [u + 0.9, -0.03, 1.15],
      PART.dark,
    )
  }
  // From here on in a frame that looks at the seats, its wall at 0.
  const Q = O.sub(0, v0, Math.PI)
  const doors: [number, number, number][] = [
    [0, 4, 7],
    [-half * 0.45, 2.6, 4.8],
    [half * 0.45, 2.6, 4.8],
  ]
  // The storeys start over the royal door's columns' own height.
  const low = Math.min(high * 0.4, d.regia.h > 8 ? d.regia.h + 1.6 : high * 0.4)
  const storeys: [number, number][] = [
    [1.4, low],
    [1.4 + low, (high - 1.4 - low) * 0.54],
    [1.4 + low + (high - 1.4 - low) * 0.54, (high - 1.4 - low) * 0.46],
  ]
  const n = Math.round((2 * half) / 4.6)
  for (const [i, [z, h]] of storeys.entries()) {
    const ent = h * 0.13
    const D = Frame.diameter(h - ent - 0.8, 'corinthian')
    Q.box(-half, half, 0, 1.9, z, z + 0.8, face)
    Q.entablature(-half, half, 0, 1.7, z + h - ent, ent, face, 0.25)
    for (let k = 0; k <= n; k++) {
      const u = -half + 1 + ((2 * half - 2) * k) / n
      if (!i && doors.some(([c, w]) => Math.abs(u - c) < w / 2 + 2)) continue
      Q.column(u, 1.1, D, z + 0.8, h - ent - 0.8, 'corinthian', i === 1 ? COLOURED : face)
    }
    // Statues' niches between them, dark.
    if (i)
      for (let k = 0; k < n; k += 2) {
        const u = -half + 1 + ((2 * half - 2) * (k + 0.5)) / n
        Q.quad(
          [u + 0.7, 0.05, z + 1.6],
          [u - 0.7, 0.05, z + 1.6],
          [u - 0.7, 0.05, z + h * 0.7],
          [u + 0.7, 0.05, z + h * 0.7],
          PART.dark,
        )
      }
  }
  for (const [c, w, h] of doors) {
    Q.box(c - w / 2 - 0.5, c + w / 2 + 0.5, 0, 0.35, 1.4, 1.4 + h + 0.6, LUNA)
    Q.quad(
      [c - w / 2, 0.4, 1.45],
      [c + w / 2, 0.4, 1.45],
      [c + w / 2, 0.4, 1.4 + h],
      [c - w / 2, 0.4, 1.4 + h],
      PART.door,
    )
  }
  regia(Q, d)
  // Its roof, sloping back from over the stage.
  const eave = high + 1.6
  Q.box(-half, half, -d.scaena, 0, high, high + 1.2, face)
  for (let k = 0; k <= 10; k++) {
    const u = -half + 0.6 + ((2 * half - 1.2) * k) / 10
    Q.box(u - 0.15, u + 0.15, -0.5, STAGE - 0.6, eave - 0.2, eave + 0.15, C.timber)
  }
  O.roof(-half - 0.3, half + 0.3, 1, v1 + 0.5, high + 1.2, {
    along: 'u',
    tiles: C.roofTemple,
    pitch: 0.16,
    gable: shade,
    seed: 0.4,
  })
  back(O.sub(0, v1), half, high, face)
}

const COLOURED = new THREE.Color('#D9C9A8')

/** The four columns by the royal door, two either side, under a gable of their own. */
function regia(Q: Frame, d: StoneTheatre) {
  const { h, d: D, colour } = d.regia
  const stone = new THREE.Color(colour)
  const big = h > 8
  const z = 1.4 + (big ? 0.4 : 1.2)
  for (const s of [-1, 1])
    for (const v of big ? [1.6, 4.4] : [1.2, 2.2]) {
      const u = s * (big ? 3.7 : 2.9)
      Q.box(u - D * 0.9, u + D * 0.9, v - D * 0.9, v + D * 0.9, 1.4, z, LUNA)
      Q.column(u, v, D, z, h, 'corinthian', stone)
    }
  if (!big) {
    Q.box(-3.5, 3.5, 0, 2.7, z + h, z + h + 0.6, LUNA)
    return
  }
  Q.entablature(-4.6, 4.6, 0, 5.2, z + h, 1.3, LUNA, 0.25)
  Q.roof(-4.8, 4.8, 0, 5.4, z + h + 1.3, {
    along: 'v',
    tiles: C.roofTemple,
    gable: LUNA,
    pitch: 0.3,
  })
}

/** The back of the stage building: piers, string-courses, windows and its three doors. */
function back(Q: Frame, half: number, high: number, face: THREE.Color) {
  const n = Math.round((2 * half) / 7)
  const levels = [0.38, 0.72, 0.98].map((k) => high * k)
  for (const z of levels) Q.box(-half - 0.2, half + 0.2, -0.3, 0.42, z - 0.6, z, face)
  for (let k = 0; k <= n; k++) {
    const u = -half + 0.7 + ((2 * half - 1.4) * k) / n
    Q.box(u - 0.6, u + 0.6, -0.3, 0.24, -Q.deep, high, face)
  }
  for (let k = 0; k < n; k++) {
    const u = -half + 0.7 + ((2 * half - 1.4) * (k + 0.5)) / n
    const door = Math.abs(u) < 3.6 || k === 1 || k === n - 2
    for (const [i, z] of [1, levels[0] + 2.6, levels[1] + 2].entries()) {
      const [w, h] = i ? [1.2, 2.4] : [2.4, 4.4]
      if (!i && !door) continue
      Q.box(
        u - w / 2 - 0.25,
        u + w / 2 + 0.25,
        0,
        0.1,
        (i ? z : 0) - 0.05,
        (i ? z : 0) + h + 0.3,
        face,
      )
      Q.quad(
        [u - w / 2, 0.13, i ? z : 0.05],
        [u + w / 2, 0.13, i ? z : 0.05],
        [u + w / 2, 0.13, (i ? z : 0) + h],
        [u - w / 2, 0.13, (i ? z : 0) + h],
        i ? PART.dark : PART.door,
      )
    }
  }
}

/** The halls either side of the stage, a nave under its own roof, an apse in its outer end. */
function halls(O: Frame, d: StoneTheatre, face: THREE.Color) {
  const [w, l] = d.halls.size
  const half = (d.stage ?? 0) / 2
  const h = d.h * 0.52
  for (const s of [-1, 1]) {
    const [u0, u1] = s < 0 ? [-half - w, -half] : [half, half + w]
    const v1 = STAGE + d.scaena
    hall(O, u0, u1, v1 - l, v1, 0, h, face, {
      roof: 'gable',
      along: 'v',
      door: 3,
      windows: 5,
    })
    if (!d.halls.apse) continue
    const [u, r] = [s < 0 ? u0 : u1, l * 0.24]
    const a = s < 0 ? Math.PI / 2 : -Math.PI / 2
    O.drum(u, v1 - l / 2, r, r, -O.deep, h * 0.72, 14, face, null, a, a + Math.PI)
    O.drum(
      u,
      v1 - l / 2,
      r + 0.4,
      0.3,
      h * 0.72,
      h * 0.72 + r * 0.42,
      14,
      C.roofTemple,
      null,
      a,
      a + Math.PI,
    )
  }
}

/** The outline of the walled space behind the stage, out to `out` in the middle. */
function bow(d: StoneTheatre, inset: number, n = 28): Pt[] {
  const half = (d.stage ?? 0) / 2 + 2 - inset
  const v1 = STAGE + d.scaena
  const out = d.yard!.out - inset
  return Array.from({ length: n + 1 }, (_, k) => {
    const a = (Math.PI * k) / n
    return [Math.cos(a) * half, v1 + Math.sin(a) * out]
  })
}

/** The square before its curve, from one end of the seats round past the other, to the Circus Flaminius. */
function squareRound(O: Frame, d: StoneTheatre) {
  if (d.square)
    curvedPaving(O, d.radius, d.square, [Math.PI * 0.98, Math.PI * 2.1], C.travertine)
}

/** The walled space behind the stage, paved, with its two small square buildings. */
function terrace(O: Frame, d: StoneTheatre, face: THREE.Color, share = 1) {
  if (!d.yard) return
  const { h } = d.yard
  const [outer, inner] = [bow(d, 0), bow(d, 0.9)]
  const n = Math.round((outer.length - 1) * share)
  for (let k = 0; k < n; k++) {
    const [p, q, r, s] = [outer[k], outer[k + 1], inner[k + 1], inner[k]]
    O.quad([...p, -O.deep], [...q, -O.deep], [...q, h], [...p, h], C.tufa)
    O.quad([...r, 0], [...s, 0], [...s, h], [...r, h], C.tufa)
    O.quad([...p, h], [...q, h], [...r, h], [...s, h], face)
  }
  if (share < 1) return
  flat(O, inner, 0.08, RAW.ashlar, FLOOR)
  const v = STAGE + d.scaena + d.yard.out * 0.46
  for (const s of [-1, 1]) {
    const Q = O.sub(s * 9, v)
    Q.box(-2.6, 2.6, -2.6, 2.6, 0, 0.7, face)
    Q.steps(-1.4, 1.4, 2.6, 3.6, 0, 0.7, '+v', face)
    Q.box(-2.1, 2.1, -2.1, 2.1, 0.7, 4.6, face)
    Q.quad(
      [-0.8, 2.14, 0.75],
      [0.8, 2.14, 0.75],
      [0.8, 2.14, 3.4],
      [-0.8, 2.14, 3.4],
      PART.door,
    )
    Q.box(-2.3, 2.3, -2.3, 2.3, 4.6, 5.1, face)
    Q.roof(-2.5, 2.5, -2.5, 2.5, 5.1, {
      along: 'v',
      tiles: C.roofTemple,
      gable: face,
      pitch: 0.24,
    })
  }
}

export function stoneTheatre(
  F: Frame,
  d: StoneTheatre,
  _w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const O = F.sub(0, -l / 2 + d.radius, 0, d.lift ?? 0)
  O.deep = F.deep + (d.lift ?? 0)
  front(O, d, face)
  const [G, top] = [d.gallery, d.seats ?? d.h - 3.5]
  O.cavea(
    0,
    0,
    d.orchestra,
    d.radius - G - 0.6,
    1.2,
    top,
    Math.PI,
    Math.PI * 2,
    C.seating,
    {
      rows: Math.round((d.radius - G - d.orchestra) / 1.15),
      stairs: 14,
      bands: 3,
    },
  )
  ends(O, d, face)
  O.drum(0, 0, d.orchestra, d.orchestra, -0.2, 0.25, 32, FLOOR, FLOOR, Math.PI, Math.PI * 2)
  O.box(-d.orchestra, d.orchestra, 0, 0.6, -0.2, 0.25, FLOOR)
  // The low wall round the orchestra, and the broad steps for the senate's chairs in it.
  O.ring(
    0,
    0,
    d.orchestra - 0.5,
    d.orchestra + 0.1,
    0.2,
    1.25,
    36,
    LUNA,
    LUNA,
    Math.PI,
    Math.PI * 2,
  )
  for (const k of [1, 2])
    O.ring(
      0,
      0,
      d.orchestra - 0.5 - k * 1.3,
      d.orchestra - 0.5 - (k - 1) * 1.3,
      0.2,
      0.25 + (3 - k) * 0.22,
      36,
      LUNA,
      LUNA,
      Math.PI,
      Math.PI * 2,
    )
  scene(O, d, face, shade)
  halls(O, d, face)
  terrace(O, d, face)
  squareRound(O, d)
}

/** The two cut ends of the seats, over the ways into the orchestra. */
function ends(O: Frame, d: StoneTheatre, face: THREE.Color) {
  const slope = slopeOf(d, d.gallery)
  const [r0, r1] = [d.orchestra, d.radius - d.gallery]
  for (const s of [-1, 1]) {
    const p = (r: number, z: number) => [s * r, 0.02, z]
    O.quad(p(r0, 0), p(r1, 0), p(r1, slope(r1)), p(r0, slope(r0)), face)
    // The vaulted way in, through its end.
    const [a, b] = [r0 + 3, r0 + 6.4]
    O.quad(
      [s * a, 0.06, 0],
      [s * b, 0.06, 0],
      [s * b, 0.06, 3],
      [s * a, 0.06, 3],
      PART.dark,
    )
    // The wall that closes the gallery beside it.
    O.box(
      Math.min(s * r1, s * d.radius),
      Math.max(s * r1, s * d.radius),
      -0.4,
      0.5,
      -O.deep,
      d.h - 1.5,
      face,
    )
  }
}

// --- their works ----------------------------------------------------------------------------

/** From 22 to 14 BCE, on what Caesar had left. In the sixth, 17, the games are held in it. */
const MARCELLUS = {
  first: -21,
  arches: [
    [0, 0, 0],
    [0.3, 0, 0],
    [0.8, 0, 0],
    [1, 0.35, 0],
    [1, 0.85, 0],
    [1, 1, 0],
    [1, 1, 0.35],
    [1, 1, 0.8],
    [1, 1, 1],
  ],
  piers: [
    [0.35, 0, 0],
    [0.75, 0, 0],
    [1, 0.2, 0],
    [1, 0.7, 0],
    [1, 1, 0],
    [1, 1, 0.15],
    [1, 1, 0.6],
    [1, 1, 1],
    [1, 1, 1],
  ],
  walls: [
    [3, -4],
    [8, 2.5],
    [12, 8],
    [17, 13],
    [22, 18],
    [26, 24],
    [30, 28],
    [30, 30],
    [30, 30],
  ],
  vaults: [
    [0, 0, 0],
    [0.4, 0, 0],
    [1, 0.4, 0],
    [1, 1, 0.35],
    [1, 1, 0.9],
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 1],
  ],
  seats: [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0.7, 0, 0, 0],
    [1, 0.7, 0, 0],
    [1, 1, 0.6, 0],
    [1, 1, 1, 0.95],
    [1, 1, 1, 1],
    [1, 1, 1, 1],
    [1, 1, 1, 1],
  ],
  scaena: [0, 0.6, 2.5, 5, 8, 11, 17, 24, 28],
  halls: [0, 0.5, 2, 4, 7, 10, 14, 17, 17],
  stage: [0, 0, 0, 0, 0.5, 1, 1, 1, 1],
  columns: [0, 0, 0, 0, 0, 0, 0, 0.4, 0.85],
}

/** From 18 to 14 BCE. */
const BALBUS = {
  first: -17,
  arches: [
    [0, 0, 0],
    [0.55, 0, 0],
    [1, 0.4, 0],
    [1, 1, 0.25],
    [1, 1, 1],
  ],
  piers: [
    [0.3, 0, 0],
    [0.9, 0, 0],
    [1, 0.8, 0],
    [1, 1, 0.55],
    [1, 1, 1],
  ],
  walls: [
    [2.4, -3],
    [8, 3],
    [15, 10],
    [22, 19],
    [24, 24],
  ],
  vaults: [
    [0, 0, 0],
    [0.5, 0, 0],
    [1, 0.7, 0],
    [1, 1, 0.8],
    [1, 1, 1],
  ],
  seats: [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [1, 0.5, 0, 0],
    [1, 1, 0.7, 0],
    [1, 1, 1, 0.9],
  ],
  scaena: [0, 3, 9, 16, 21],
  halls: [0, 2, 6, 10, 12],
  stage: [0, 0, 0.3, 1, 1],
  columns: [0, 0, 0, 0.3, 0.85],
}

type Plan = typeof MARCELLUS

/** The attic over the first storey is one with it while they go up. */
const rowed = (d: StoneTheatre): StoneTheatre => ({
  ...d,
  storeys: d.storeys.map((s, i) => (i ? s : { ...s, h: s.h + (d.attic ?? 0) })),
})

function works(
  F: Frame,
  d: StoneTheatre,
  l: number,
  plan: Plan,
  face: THREE.Color,
  about: (S: Site, d: StoneTheatre, T: Rising, i: number) => void,
) {
  const b = F.b
  const W = b.works
  if (!W) return
  const T: Rising = {
    ...plan,
    bays: d.bays,
    gallery: d.gallery,
    rings: d.rings,
    stone: C.travertine,
    trim: C.travertine,
    plaster: false,
  }
  const O = F.sub(0, -l / 2 + d.radius, 0, d.lift ?? 0)
  O.deep = F.deep + (d.lift ?? 0)
  const q = rowed(d)
  b.works = null
  b.rise = null
  for (let y = Math.max(W.first, plan.first); y <= Math.min(W.last, W.to); y++) {
    const i = Math.min(plan.scaena.length - 1, y - plan.first)
    b.dates = [y, y, 1, 0]
    const S = new Site(O)
    substructure(S, q, T, i)
    seating(S, q, T, i)
    curve(S, q, T, i, face)
    stageBuilding(S, q, T, i, face)
    about(S, d, T, i)
  }
  b.works = W
}

/** Cranes on what is built, poles round the stretch going up, and the yard before the stage. */
function site(S: Site, d: StoneTheatre, T: Rising, i: number) {
  const [R, G] = [d.radius, d.gallery]
  const last = T.scaena.length - 1
  const slope = slopeOf(d, G)
  const poles = (t0: number, t1: number, top: number) =>
    scaffold(
      S,
      arcFaces(
        0,
        0,
        R + 1.3,
        round(t0),
        round(t1),
        Math.max(3, Math.round((t1 - t0) * 18)),
        1.2,
      ),
      0,
      top,
    )
  let z = 0
  for (const [s, st] of d.storeys.entries()) {
    const [done, up] = [T.arches[i][s], T.piers[i][s]]
    const h = st.h + (s ? 0 : (d.attic ?? 0))
    if (up > done + 0.02) poles(Math.max(0, done - 0.1), Math.min(0.98, up), z + h * 0.85)
    z += h
  }
  if (i === last) poles(0.62, 0.9, d.h)
  if (T.scaena[i] > 1) {
    const [half, v1] = [(d.stage ?? 0) / 2, STAGE + d.scaena]
    scaffold(
      S,
      [{ a: [-half, v1 + 1.2], b: [half, v1 + 1.2], inward: [0, -1], reach: 1.15 }],
      0,
      Math.min(d.h, T.scaena[i] + 1),
    )
  }
  const crane = (t: number, r: number, foot: number, over: number, h: number) => {
    const a = round(t)
    hoist(
      S.on(...at(r, a), foot, Math.PI / 2 - a),
      { foot: [0, 0], spread: [1, 0], head: [0, over - r, h] },
      C.travertine,
      0,
      3.4,
      0.42,
    )
  }
  // Outside while the first storey goes up, then on the vaults inside.
  const s = T.piers[i].findIndex((p, k) => p > 0 && T.arches[i][k] < 1)
  if (s === 0) crane(Math.min(0.9, T.arches[i][0] + 0.12), R + 6, 0, R - 1, 14)
  if (s > 0) {
    const r = R - G - 4
    crane(Math.min(0.92, T.arches[i][s] + 0.08), r, slope(r) - 0.7, R - 2, 12)
    if (T.vaults[i][2] < 1)
      crane(0.45, d.rings[0] - 2, slope(d.rings[0] - 2), d.rings[1], 13)
  }
}

/** Heaps, pits, stone and carts in the orchestra, fewer as it is paved. */
function yard(S: Site, d: StoneTheatre, i: number, last: number) {
  const o = d.orchestra
  const left = last - i
  if (left > 1) {
    heap(S.sub(-o * 0.42, -4), 2.4, 1.4, COL.pozzolana, 3)
    heap(S.sub(-o * 0.1, -7), 2.2, 1.2, COL.rubble, 7)
    pit(S.sub(o * 0.4, -4.4, 0.3))
    cubes(S.sub(-o * 0.6, -6.4, 0.5), 2)
    cubes(S.sub(1.5, -o * 0.7, 0.1), 6)
    cart(S.sub(o * 0.55, -o * 0.5, 2.2), false, i + 3)
  }
  for (let k = 0; k < Math.min(5, left + 1); k++)
    stack(
      S.sub(...at(o - 3.6 - (k % 2) * 3, round(0.16 + k * 0.17)), k * 0.6),
      i > last / 2 ? C.seating : C.travertine,
      3,
      2,
      k + i,
    )
  // Column drums and marble for the stage, on the ground behind it.
  if (i > last / 2)
    for (let k = 0; k < 7; k++)
      drumDown(S.sub(-16 + k * 2.6, STAGE + d.scaena + 7, 0.2 * k), 0.5, 1.6, LUNA)
  if (left && i) shed(S.sub(20, STAGE + d.scaena + 8, 0.06))
}

export function marcellus(
  F: Frame,
  d: StoneTheatre & TheatreFooting,
  _w: number,
  l: number,
  face: THREE.Color,
) {
  const W = F.b.works
  if (!W) return
  theatreFooting(F, d)
  works(F, d, l, MARCELLUS, face, (S, _d, T, i) => {
    // What the footings had wanted since Caesar, and the ground of the site.
    theatreSlab(F, d, i)
    clutter(S, () => {
      site(S, d, T, i)
      yard(S, d, i, MARCELLUS.scaena.length - 1)
      if (i < 3) {
        for (let k = 0; k < 5; k++)
          stack(
            S.sub(-30 + k * 7, 26 + (k % 2) * 4, k * 0.3),
            C.travertine,
            3,
            2,
            k + i * 7,
          )
        timbers(S.sub(26, 22, 0.4), 5, 6, i)
        cart(S.sub(34, 28, 1.2), true, i)
      }
    })
    if (i > 6) {
      terrace(S, d, C.travertine, i === 7 ? 0.55 : 0.999)
      squareRound(S, d)
    }
  })
}

export function balbus(
  F: Frame,
  d: StoneTheatre,
  _w: number,
  l: number,
  face: THREE.Color,
) {
  works(F, d, l, BALBUS, face, (S, _d, T, i) => {
    const R = d.radius
    trodden(S, [-R - 8, R + 8, -R - 8, STAGE + d.scaena + 4], 5, (u, v) =>
      v > 0 ? Math.abs(u) - R : Math.hypot(u, v) - R,
    )
    if (!i) lines(S, d)
    clutter(S, () => {
      site(S, d, T, i)
      yard(S, d, i, BALBUS.scaena.length - 1)
    })
  })
}

/** The first year of Balbus': footings cast round from the north, the rest dug or pegged out. */
function lines(S: Site, d: StoneTheatre) {
  const [R, G] = [d.radius, d.gallery]
  const arc = (r: number, t0: number, t1: number, n = 24) =>
    Array.from({ length: n + 1 }, (_, k) => at(r, round(t0 + ((t1 - t0) * k) / n)))
  for (const [k, [r, w]] of (
    [[R - 1.2, 1.7], [R - G, 1.2], ...d.rings.map((q) => [q, 1] as [number, number])] as [
      number,
      number,
    ][]
  ).entries()) {
    const cast = 0.66 - k * 0.05
    flat(
      S,
      [...arc(r + w, 0, cast), ...arc(r - w, 0, cast).reverse()],
      0.36,
      RAW.concrete,
      COL.concrete,
    )
    flat(
      S,
      [...arc(r + w, cast, cast + 0.2), ...arc(r - w, cast, cast + 0.2).reverse()],
      0.14,
      RAW.earth,
      COL.pit,
    )
    const rest = arc(r, cast + 0.2, 1, 5)
    clutter(S, () => {
      for (let j = 0; j + 1 < rest.length; j++) cords(S, rest[j], rest[j + 1])
    })
  }
  const half = (d.stage ?? 0) / 2
  for (const [v0, v1] of [
    [STAGE - 0.3, STAGE + 1.8],
    [STAGE + d.scaena - 1.8, STAGE + d.scaena + 0.3],
  ])
    ashlar(S, [-half, half * 0.3, v0, v1] as Rect, 0, 0.5, 0.5, SITE.core)
}
