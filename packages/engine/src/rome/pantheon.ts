/**
 * Agrippa's Pantheon, and its works from 28 to 26 BCE. Dio has him complete it in 25
 * (53.27.2); its inscription, which Hadrian's building repeats, gives his third consulship,
 * 27 (Platner & Ashby, Pantheon). That the works began the year before is a guess.
 *
 * Found under Hadrian's porch (Digital Augustan Rome, Pantheum): a foundation of about 44 by
 * 20 m, its north wall of ten travertine piers with rubble between; a projection 7.75 m
 * farther north "with a flight of stairs at each corner"; another on the south 21.25 m wide;
 * and a stretch of round wall 0.61 m thick with the curve of the later rotunda. Its columns
 * were as thick and as far apart as the ones there now. The capitals were of Syracusan bronze
 * (Pliny, NH 34.13), and Diogenes of Athens made its caryatids and the figures on the gable
 * (36.38).
 *
 * What stood behind the porch is disputed. Drawn is the round court open to the sky, "of a
 * diameter equal to the Hadrianic rotunda", with a covered walk round it and the caryatids
 * over its columns. Guessed: that choice, every height, the order, the porch's inner columns,
 * the figures' subjects and places, the paving before it, and all of the works. No pavement of
 * its years is known there; the colonnaded square's remains are of the 3rd century.
 */
import * as THREE from 'three/webgpu'
import { Frame, PART, pediment } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { squarePaving } from './paving.ts'
import { drumDown, shaft } from './sosianus.ts'
import { draped, god, matron, togatus } from './statues.ts'
import { hoist, lag, rafters, roundFaces, scaffold, SITE_COLOURS as SITE } from './works.ts'
import {
  ashlar,
  clutter,
  COL,
  coursed,
  flat,
  heap,
  pit,
  rising,
  shed,
  type Site,
  stack,
  trodden,
  yearly,
} from './worksite.ts'

export interface Pantheon {
  /** The round court's centre, along from the frame's. */
  round: number
  /** The court's radius to its columns, and its outer wall's, metres. */
  court: number
  wall: number
  /** The porch's podium: across, its back and front along from the court's centre, and high. */
  porch: { w: number; back: number; front: number; h: number }
  /** How far the platform before it runs out, and how wide the block joining it to the court. */
  platform: number
  neck: number
  columns: { n: number; bay: number; d: number; h: number }
  /** The paved ground before it: across and along. */
  forecourt?: { w: number; l: number }
  /** The walk's columns round the court, and the caryatids' storey over them, metres. */
  ring: { n: number; h: number; attic: number }
}

const TRAVERTINE = new THREE.Color('#E3D6B8')
const PAVONAZZETTO = new THREE.Color('#D9CFD0')
const BRONZE = new THREE.Color('#A9854E')
const STUCCO = new THREE.Color('#EAE3D4')
const YEARS = 3
const TAU = Math.PI * 2
/** Half the way in from the porch, as an angle of the court's ring. */
const WAY = 0.17
const SIDES = 56

interface Lines {
  P: number
  back: number
  front: number
  half: number
  /** The porch columns' lines, across and along, the front one first. */
  us: number[]
  vs: number[]
  /** The face of the wall behind the porch. */
  wall: number
  /** The entablature's foot and head over the porch. */
  top: number
  eaves: number
  apex: number
}

function linesOf(d: Pantheon): Lines {
  const P = d.porch.h
  const { n, bay, d: D, h } = d.columns
  const us = Array.from({ length: n }, (_, k) => (k - (n - 1) / 2) * bay)
  const f = d.porch.front - D * 0.95
  const wall = d.porch.back + 4.4
  const step = (f - wall - 0.4) / 3
  const top = P + h
  const eaves = top + h * 0.21
  return {
    P,
    back: d.porch.back,
    front: d.porch.front,
    half: d.porch.w / 2,
    us,
    vs: [f, f - step, f - step * 2],
    wall,
    top,
    eaves,
    apex: eaves + (d.porch.w / 2) * (2 / 9),
  }
}

/** Which of the front's columns the inner rows stand behind: the ends, and two either side of the way in. */
const inner = (n: number) => [0, Math.floor(n / 3), n - 1 - Math.floor(n / 3), n - 1]

/** Every column of the porch: across, along, and its row. */
function porchColumns(d: Pantheon, L: Lines): [number, number, number][] {
  return [
    ...L.us.map((u): [number, number, number] => [u, L.vs[0], 0]),
    ...[1, 2].flatMap((r) =>
      inner(d.columns.n).map((k): [number, number, number] => [L.us[k], L.vs[r], r]),
    ),
  ]
}

/** A column of the porch, its capital of bronze. */
function porchColumn(
  F: Frame,
  d: Pantheon,
  u: number,
  v: number,
  z: number,
  face: THREE.Color,
) {
  F.column(u, v, d.columns.d, z, d.columns.h, 'corinthian', face, false, BRONZE)
}

/** The angles between the ring's columns, clear of the way in at +v. */
function ringAngles(n: number): number[] {
  return Array.from({ length: n }, (_, k) => Math.PI / 2 + (TAU * (k + 0.5)) / n)
}

export function pantheon(
  F0: Frame,
  d: Pantheon,
  _w: number,
  _l: number,
  face: THREE.Color,
) {
  const F = F0.sub(0, d.round)
  const L = linesOf(d)
  if (d.forecourt) {
    // Laid up to the feet of its stairs, and giving out into the turf on its other sides.
    const { w, l } = d.forecourt
    const from = L.front + Math.round(L.P / 0.2) * 0.42
    const to = L.front + d.platform + l
    squarePaving(F.sub(0, (from + to) / 2), w, to - from, [3, 3, 0.01, 3], TRAVERTINE)
  }
  podium(F, d, L, face)
  porch(F, d, L, face)
  court(F, d, L, face)
  // Augustus and Agrippa in the porch (Dio 53.27.3), on either side of the door.
  for (const s of [-1, 1]) {
    const u = s * L.us[inner(d.columns.n)[2]] * 1.75
    F.box(u - 0.8, u + 0.8, L.wall + 0.3, L.wall + 1.9, L.P, L.P + 1.3, face)
    togatus(F, u, L.wall + 1.1, L.P + 1.3, 3, BRONZE)
  }
  // On the gable, figures nobody describes but to call them good (Pliny 36.38).
  pediment(F, 'angles', {
    eu: L.half,
    ef: L.front - 0.3,
    z: L.eaves,
    apex: L.apex,
    us: L.us,
    colFront: L.vs[0],
    D: d.columns.d,
    top: L.top,
    H: d.columns.h,
    face,
  })
}

/** The foundation's block faced and paved, the platform before it with a flight at each corner. */
function podium(F: Frame, d: Pantheon, L: Lines, face: THREE.Color) {
  const { P, half, back, front } = L
  const out = front + d.platform
  F.box(-half, half, back, front, -F.deep, P - 0.3, TRAVERTINE, null)
  F.box(-half - 0.18, half + 0.18, back, front + 0.18, P - 0.3, P, TRAVERTINE, null, true)
  F.box(-half - 0.18, half + 0.18, back, front + 0.18, 0, 0.42, TRAVERTINE)
  F.paved(-half, half, back, front, P + 0.01, PAVONAZZETTO)
  // The flights fill the platform's two outer corners, climbing back towards the porch.
  const w = 8.4
  const mid = half - w
  F.box(-mid, mid, front, out, -F.deep, P - 0.3, TRAVERTINE, null)
  F.box(-mid - 0.16, mid + 0.16, front, out + 0.16, P - 0.3, P, TRAVERTINE, null, true)
  F.paved(-mid, mid, front, out, P + 0.01, TRAVERTINE)
  const n = Math.round(P / 0.2)
  for (const s of [-1, 1]) {
    const [a, b] = [s * mid, s * (half - 0.7)].sort((p, q) => p - q)
    F.steps(a, b, front, front + n * 0.42, 0, P, '+v', TRAVERTINE, n)
    const c = s * (half - 0.35)
    F.box(c - 0.35, c + 0.35, front, out, -F.deep, P * 0.55, TRAVERTINE, face)
  }
}

function porch(F: Frame, d: Pantheon, L: Lines, face: THREE.Color) {
  const { P, half, back, wall, top, eaves } = L
  const { d: D, h } = d.columns
  for (const [u, v] of porchColumns(d, L)) porchColumn(F, d, u, v, P, face)
  // The wall behind, a pilaster at each end and behind each inner row, and the great door.
  F.box(-half + 1, half - 1, back, wall, P, top, STUCCO, null)
  for (const k of inner(d.columns.n)) {
    const u = L.us[k]
    F.box(u - D * 0.45, u + D * 0.45, wall, wall + 0.3, P, top - D * 1.1, face)
    F.box(
      u - D * 0.58,
      u + D * 0.58,
      wall,
      wall + 0.42,
      top - D * 1.1,
      top,
      BRONZE,
      BRONZE,
      true,
    )
  }
  F.door(0, wall, 5.6, P, h * 0.66, face)
  const e = D * 0.45
  F.entablature(
    -L.us[d.columns.n - 1] - e,
    L.us[d.columns.n - 1] + e,
    back + 0.6,
    L.vs[0] + e,
    top,
    eaves - top,
    face,
    (eaves - top) * 0.34,
    false,
    { order: 'corinthian', u: [L.us[0], d.columns.bay], v: [L.vs[2], L.vs[0] - L.vs[1]] },
  )
  F.roof(-half, half, back - 0.2, L.front - 0.2, eaves, {
    along: 'v',
    tiles: C.roofTemple,
    gable: face,
    acroteria: false,
  })
}

/** The neck from the porch, the round wall, the walk behind its columns, and the caryatids over them. */
function court(F: Frame, d: Pantheon, L: Lines, face: THREE.Color) {
  const { court: r, wall: R } = d
  const { n, h, attic } = d.ring
  const floor = L.P
  const z = floor + h
  const cornice = z + h * 0.2
  const top = cornice + attic
  const [a0, a1] = [Math.PI / 2 + WAY, Math.PI / 2 + TAU - WAY]
  // The round floor in coloured marbles, laid square to the building; its podium's outer face.
  F.drum(0, 0, R, R, -F.deep, floor, SIDES, TRAVERTINE, null)
  round(F, R - 0.4, floor + 0.01, PAVONAZZETTO)
  // The outer wall, plain stucco to the ground outside, with a moulding at its foot and head.
  F.ring(0, 0, R - 0.61, R, floor, top - 0.5, SIDES, STUCCO, face, a0, a1)
  F.ring(0, 0, R - 0.7, R + 0.25, floor - 0.1, floor + 0.35, SIDES, TRAVERTINE)
  F.ring(0, 0, r - 0.5, R + 0.3, top - 0.5, top, SIDES, face)
  // The walk's vault under its terrace: a course back from the columns, dark behind them.
  F.ring(0, 0, r - 0.55, r + 0.75, z, cornice - 0.35, SIDES, face)
  F.ring(0, 0, r - 1, r + 0.95, cornice - 0.35, cornice, SIDES, face)
  F.ring(0, 0, r + 0.35, r + 0.95, cornice, top - 0.5, SIDES, STUCCO)
  const angles = ringAngles(n)
  for (const a of angles) {
    const [u, v] = [Math.cos(a) * r, Math.sin(a) * r]
    const S = F.sub(u, v, Math.atan2(-Math.cos(a), -Math.sin(a)))
    S.column(0, 0, h / 10, floor, h, 'corinthian', face)
    // A caryatid stands over each column, holding up the last cornice.
    S.box(-0.55, 0.55, -0.35, 0.6, cornice, cornice + 0.35, face)
    draped(S, 0, 0.12, cornice + 0.35, attic - 1.2, PART.statue, 'plain')
    S.box(-0.42, 0.42, -0.3, 0.55, top - 0.85, top - 0.5, face, face, true)
  }
  neck(F, d, L, face)
  // The gods Dio names, Mars and Venus (53.27.2), and Caesar between them (53.27.3), across from the door.
  const at = (a: number, k: number): Pt => [Math.cos(a) * k, Math.sin(a) * k]
  for (const [k, a] of [-0.42, 0, 0.42].entries()) {
    const [u, v] = at(-Math.PI / 2 + a, r - 3)
    const S = F.sub(u, v, Math.atan2(-u, -v))
    S.box(-1, 1, -1, 1, floor, floor + 1.7, face)
    S.box(-1.12, 1.12, -1.12, 1.12, floor + 1.55, floor + 1.7, face)
    if (k === 0) god(S, 0, 0, floor + 1.7, 3.6, PART.statue, 'jupiter')
    else if (k === 1) togatus(S, 0, 0, floor + 1.7, 3.8, PART.statue)
    else matron(S, 0, 0, floor + 1.7, 3.3, PART.statue)
  }
}

/** The block between the porch and the court, as wide as the foundation's south projection. */
function neck(F: Frame, d: Pantheon, L: Lines, face: THREE.Color) {
  const w = d.neck / 2
  const from = Math.sqrt(d.wall ** 2 - w ** 2) - 0.7
  const h = L.P + d.ring.h * 1.2 + d.ring.attic + 1
  F.box(-w, w, from, L.back, -F.deep, h - 0.6, STUCCO, null)
  F.box(-w - 0.25, w + 0.25, from, L.back, h - 0.6, h, face, COL.concrete, true)
  // Its door on the court, in the shade of the walk.
  const door = Math.sin(WAY) * d.court
  const S = F.sub(0, d.court + 0.4, Math.PI)
  S.door(0, 0, door * 1.5, L.P, d.ring.h * 0.86, face)
}

/** A round floor in slabs, their joints square to the building. */
function round(F: Frame, r: number, z: number, col: THREE.Color) {
  const N = 14
  for (let k = 0; k < N; k++) {
    const [a, b] = [-r + (2 * r * k) / N, -r + (2 * r * (k + 1)) / N]
    const m = Math.sqrt(Math.max(0, r * r - Math.max(Math.abs(a), Math.abs(b)) ** 2))
    if (m > 0.5) F.paved(-m, m, a, b, z, col)
    // The slivers out to the circle.
    const [p, q] = [a, b].map((v) => Math.sqrt(Math.max(0, r * r - v * v)))
    for (const s of [-1, 1])
      F.quad([s * m, a, z], [s * p, a, z], [s * q, b, z], [s * m, b, z], col)
  }
}

// --- its works -----------------------------------------------------------------------------

export function pantheonWorks(
  F: Frame,
  d: Pantheon,
  w: number,
  l: number,
  face: THREE.Color,
) {
  const L = linesOf(d)
  yearly(F, YEARS, (S0, i) => {
    trodden(S0, [-w / 2 - 12, w / 2 + 2, -l / 2 - 10, l / 2 + 16], 6, (u, v) =>
      Math.max(Math.abs(u) - w / 2, Math.abs(v) - l / 2),
    )
    const S = S0.sub(0, d.round)
    if (i === 0) footings(S, d, L, face)
    else {
      raisePorch(S, d, L, face, i)
      raiseCourt(S, d, L, face, i)
    }
    clutter(S, () => yard(S, d, L, face, i))
  })
}

/** The first year: the porch's block cast between its ten piers, the round wall's trench dug. */
function footings(S: Site, d: Pantheon, L: Lines, face: THREE.Color) {
  const { half, back, front } = L
  const c = 0.5
  flat(S, rect(-half - 2.2, half + 2.2, back - 1.6, front + 1.9), 0.12, RAW.earth, COL.pit)
  // Ten travertine piers along the north, one under each column; rubble between them.
  for (const [k, u] of L.us.entries()) {
    const up = 0.9 + lag(k + 3) * 0.5
    ashlar(S, [u - 1.05, u + 1.05, front - 2.2, front], 0, up, c, TRAVERTINE)
    if (k)
      S.box(
        L.us[k - 1] + 1.05,
        u - 1.05,
        front - 1.9,
        front - 0.25,
        0,
        0.7,
        COL.rubble,
        COL.concrete,
      )
  }
  // Behind them the block in lifts, the south end a lift ahead.
  for (let k = 0; k < 3; k++) {
    const [a, b] = [back + k * 5.6, back + (k + 1) * 5.6]
    const up = [1.2, 0.9, 0.55][k]
    S.box(-half, half, a, Math.min(b, front - 2.2), 0, up, COL.concrete, COL.concrete)
    flat(
      S,
      rect(-half, half, a, Math.min(b, front - 2.2)),
      up + 0.02,
      RAW.concrete,
      COL.concrete,
    )
  }
  const n = d.neck / 2
  S.box(-n, n, back - 6, back, 0, 0.5, COL.concrete, COL.concrete)
  // The round trench, its footing cast half way about from the south.
  const { wall: R, court: r } = d
  ringFlat(S, R - 1.6, R + 0.6, 0.1, 0, TAU, COL.pit, RAW.earth)
  ringFlat(S, r - 1.1, r + 1.1, 0.1, 0, TAU, COL.pit, RAW.earth)
  S.ring(
    0,
    0,
    R - 1,
    R + 0.1,
    0,
    0.45,
    26,
    SITE.core,
    COL.concrete,
    Math.PI * 1.02,
    TAU - 0.05,
  )
  S.ring(
    0,
    0,
    r - 0.7,
    r + 0.7,
    0,
    0.35,
    18,
    SITE.core,
    COL.concrete,
    Math.PI * 1.15,
    Math.PI * 1.7,
  )
  clutter(S, () => {
    for (let k = 0; k < 9; k++) {
      const a = Math.PI * (0.62 + k * 0.045 + (k > 4 ? 0.9 : 0))
      heap(S.sub(Math.cos(a) * (R - 4), Math.sin(a) * (R - 4)), 1.7, 0.8, COL.earth, k)
    }
    drumDown(S.sub(half + 1, back - 4, 0.4), 0.8, 2.2, face)
  })
}

function raisePorch(S: Site, d: Pantheon, L: Lines, face: THREE.Color, i: number) {
  const { P, half, back, front, wall, top, eaves, apex } = L
  const { d: D, h } = d.columns
  const c = h / 24
  const out = front + d.platform
  // The podium stands, bare concrete behind its travertine face; the platform follows it.
  ashlar(S, [-half, half, back, front], -S.deep, P, 0.5, TRAVERTINE, false)
  if (i === 2) S.paved(-half, half, back, front, P + 0.01, PAVONAZZETTO)
  else flat(S, rect(-half, half, back, front), P + 0.01, RAW.concrete, COL.concrete)
  const mid = half - 8.4
  ashlar(S, [-mid, mid, front, out], -S.deep, i === 1 ? P * 0.45 : P, 0.5, TRAVERTINE)
  if (i === 2)
    for (const s of [-1, 1]) {
      const [a, b] = [s * mid, s * (half - 0.7)].sort((p, q) => p - q)
      // The west flight laid, the east one half way up.
      const n = s < 0 ? 11 : 5
      S.steps(a, b, front, front + n * 0.42, 0, (P * n) / 11, '+v', TRAVERTINE, n)
    }
  // The wall behind the porch, its doorway left open.
  const n = i === 1 ? 13 : 24
  for (const [k, [a, b]] of [
    [-half + 1, -2.8],
    [2.8, half - 1],
  ].entries())
    rising(S, [a, b, back, wall], P, n, 24, c, SITE.tufa, k * 9 + i, P)
  if (i === 2) ashlar(S, [-2.8, 2.8, back, wall], P + h * 0.66, P + h, c, SITE.tufa)
  // The columns: the back rows first, the front going up from its two ends.
  for (const [k, [u, v, row]] of porchColumns(d, L).entries()) {
    const edge = Math.min(k, d.columns.n - 1 - k)
    if (i === 2) porchColumn(S, d, u, v, P, face)
    else if (row)
      shaft(S, u, v, P, h, row === 2 ? 18 : 9 + Math.round(lag(k) * 5), face, false, D)
    else if (edge < 3) shaft(S, u, v, P, h, 7 - edge * 3, face, false, D)
    else S.box(u - D * 0.65, u + D * 0.65, v - D * 0.65, v + D * 0.65, P, P + 0.3, face)
  }
  const poles = [
    {
      a: [-half + 1, wall + 1.5] as Pt,
      b: [half - 1, wall + 1.5] as Pt,
      inward: [0, -1] as Pt,
      reach: 1.4,
    },
  ]
  if (i === 1) {
    scaffold(S, poles, P, P + h * 0.66)
    hoist(
      S,
      {
        foot: [-half - 5, front - 3],
        spread: [0, 1],
        head: [-half + 5, L.vs[0], P + h + 3.5],
      },
      face,
      0,
      5,
      0.3,
    )
    return
  }
  // The last year: the beams on, the gable's stone at its ends, rafters, tiles from the back.
  const e = D * 0.45
  const U = L.us[d.columns.n - 1] + e
  S.entablature(-U, U, back + 0.6, L.vs[0] + e, top, eaves - top, face, 0.9, true)
  rafters(S, -half + 0.6, half - 0.6, back, front - 1, eaves, apex, 'v')
  const tiled = back + (front - back) * 0.45
  S.roof(-half, half, back - 0.2, tiled, eaves, {
    along: 'v',
    tiles: C.roofTemple,
    gable: face,
    acroteria: false,
  })
  scaffold(
    S,
    [{ a: [-half, front + 1.3], b: [half, front + 1.3], inward: [0, -1], reach: 1.4 }],
    P * 0.4,
    apex + 1,
  )
  hoist(
    S,
    { foot: [half + 1, front + 6], spread: [1, 0], head: [half - 7, front - 1, apex + 5] },
    PART.statue,
    0,
    4,
    0.25,
  )
}

function raiseCourt(S: Site, d: Pantheon, L: Lines, face: THREE.Color, i: number) {
  const { court: r, wall: R } = d
  const { n, h, attic } = d.ring
  const P = L.P
  const top = P + h * 1.2 + attic
  coursed(S, circle(R), -S.deep, P, 0.5, TRAVERTINE)
  if (i === 1) {
    ringFlat(S, 0, R, P - 0.02, 0, TAU, COL.earth, RAW.earth)
  } else {
    ringFlat(S, 0, R, P - 0.02, 0, TAU, COL.concrete, RAW.concrete)
    // Its marble laid as far as the middle, from the side away from the door.
    for (let k = 0; k < 6; k++) {
      const [a, b] = [-R + 1 + k * 4.2, -R + 1 + (k + 1) * 4.2]
      const m = Math.sqrt(
        Math.max(0, (R - 1) ** 2 - Math.max(Math.abs(a), Math.abs(b)) ** 2),
      )
      if (m > 1) S.paved(-m, m, a, b, P + 0.03, PAVONAZZETTO)
    }
  }
  // The round wall in lengths, each gang at its own course, its reticulate still bare.
  const gangs = 14
  for (let k = 0; k < gangs; k++) {
    const [a, b] = [k, k + 1].map((x) => Math.PI / 2 + WAY + ((TAU - 2 * WAY) * x) / gangs)
    const south = 1 - Math.abs((k + 0.5) / gangs - 0.5) * 2
    const up = i === 1 ? 0.25 + south * 0.35 + lag(k) * 0.12 : 0.82 + south * 0.25
    const z = P + (top - P) * Math.min(1, up)
    const arc = [0, 1, 2, 3, 4].map((j) => a + ((b - a) * j) / 4)
    for (const q of [R - 0.61, R])
      coursed(
        S,
        arc.map((x): Pt => [Math.cos(x) * q, Math.sin(x) * q]),
        P,
        z,
        0.4,
        SITE.tufa,
      )
    S.ring(0, 0, R - 0.61, R, z - 0.05, z, 4, SITE.tufa, COL.concrete, a, b)
  }
  const cornice = P + h * 1.2
  for (const [k, a] of ringAngles(n).entries()) {
    const south = -Math.sin(a)
    const Q = S.sub(
      Math.cos(a) * r,
      Math.sin(a) * r,
      Math.atan2(-Math.cos(a), -Math.sin(a)),
    )
    if (i === 1) {
      if (south > 0.1)
        shaft(Q, 0, 0, P, h, Math.round(4 + south * 10 + lag(k) * 4), face, false, h / 10)
      continue
    }
    Q.column(0, 0, h / 10, P, h, 'corinthian', face)
    // The caryatids go up from the side away from the door.
    if (south > 0.35) {
      Q.box(-0.55, 0.55, -0.35, 0.6, cornice, cornice + 0.35, face)
      draped(Q, 0, 0.12, cornice + 0.35, attic - 1.2, PART.statue, 'plain')
    }
  }
  if (i === 2) {
    S.ring(0, 0, r - 0.55, r + 0.75, P + h, cornice - 0.35, SIDES, face)
    S.ring(0, 0, r - 1, r + 0.95, cornice - 0.35, cornice, SIDES, face)
    S.ring(0, 0, r + 0.9, R - 0.6, cornice - 0.6, cornice - 0.3, SIDES, COL.concrete)
  }
  const w = d.neck / 2
  const from = Math.sqrt(R * R - w * w) - 0.7
  const m = i === 1 ? 9 : 24
  const c = (top + 1 - P) / 24
  for (const s of [-1, 1])
    rising(
      S,
      s < 0 ? [-w, -w + 1.2, from, L.back] : [w - 1.2, w, from, L.back],
      P,
      m,
      24,
      c,
      SITE.tufa,
      i + s,
      -S.deep,
    )
  // Poles about the round wall where it is going up.
  const faces = roundFaces(0, 0, R + 1.6, 16, 1.4).filter((_, k) =>
    i === 1 ? k > 8 && k < 15 : k < 3 || k > 13,
  )
  scaffold(S, faces, 0, i === 1 ? P + (top - P) * 0.6 : top + 1)
}

/** What lies about it, on the open ground west of it and before its steps. */
function yard(S: Site, d: Pantheon, L: Lines, face: THREE.Color, i: number) {
  const x = -L.half - 9
  for (let k = 0; k < 5 - i; k++)
    stack(S.sub(x, L.front - 6 - k * 5, 0.06 * k), TRAVERTINE, 3, 2, k + i)
  for (let k = 0; k < [2, 3, 1][i]; k++) pit(S.sub(x - 1, L.back - 8 - k * 7))
  for (let k = 0; k < [4, 4, 2][i]; k++)
    heap(
      S.sub(x + 4 - (k % 2) * 6, L.back - 27 - k * 4),
      2.4,
      1.3,
      k % 2 ? COL.rubble : COL.pozzolana,
      k,
    )
  const before = L.front + d.platform + 7
  if (i < 2)
    for (let k = 0; k < 6; k++)
      drumDown(
        S.sub(-14 + k * 5.6, before + (k % 2) * 2.4, 0.1 * k),
        d.columns.d / 2,
        i ? 3.4 : 5,
        face,
      )
  shed(S.sub(17, before + 5, 0.1))
  for (let k = 0; k < [1, 2, 2][i]; k++)
    cart(S.sub(24 + k * 7, before + 7, 0.3 + k), k === 0, k)
  if (i) timbers(S.sub(4, before + 6, 0.2), 9, i)
  if (i === 2) {
    // Bronze capitals and two caryatids waiting to go up.
    for (let k = 0; k < 4; k++)
      S.drum(-15 + k * 2.6, before, 0.62, 0.95, 0, 1.5, 12, BRONZE)
    for (let k = 0; k < 2; k++)
      draped(S, -2 + k * 1.8, before, 0.05, d.ring.attic - 1.2, PART.statue, 'plain')
  }
}

const rect = (a: number, b: number, c: number, e: number): Pt[] => [
  [a, c],
  [b, c],
  [b, e],
  [a, e],
]
const circle = (r: number): Pt[] =>
  Array.from({ length: SIDES + 1 }, (_, k) => [
    Math.cos((TAU * k) / SIDES) * r,
    Math.sin((TAU * k) / SIDES) * r,
  ])

/** A flat ring at height z, one of the site's stuffs. */
function ringFlat(
  F: Frame,
  r0: number,
  r1: number,
  z: number,
  a0: number,
  a1: number,
  col: THREE.Color,
  kind: number,
) {
  const n = 40
  const p = (k: number, r: number): Pt => {
    const a = a0 + ((a1 - a0) * k) / n
    return [Math.cos(a) * r, Math.sin(a) * r]
  }
  for (let k = 0; k < n; k++)
    flat(
      F,
      r0 > 0
        ? [p(k, r0), p(k, r1), p(k + 1, r1), p(k + 1, r0)]
        : [[0, 0], p(k, r1), p(k + 1, r1)],
      z,
      kind,
      col,
    )
}
