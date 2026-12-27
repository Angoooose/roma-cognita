/**
 * Basilicas (DESIGN.md §7.7): the hall, the arcades round it or the row of shops before it,
 * and what a building of a type is dated by while it goes up, which other types share.
 */
import * as THREE from 'three/webgpu'
import { Frame, PART, type Storey } from './architecture.ts'
import { C, SKIN } from './builder.ts'
import { parthian } from './statues.ts'
import type { Build, Design } from './monuments.ts'
import {
  BASILICA_WORKS,
  beds,
  part,
  rafters,
  type Rect,
  ringBeds,
  ringFaces,
  SITE_COLOURS,
  site,
  type Stages,
} from './works.ts'

/**
 * A basilica: a hall on a stepped platform, its nave raised over the aisles as a
 * clerestory under its own roof. Its outside is an arcade of `storeys` round all four
 * sides (the Julia); or along its front only, with plain walls elsewhere (the Porcia);
 * or, with `tabernae`, before a row of shops along its front (the Aemilia, the
 * Sempronia).
 */
export interface Basilica {
  storeys: Storey[]
  bay: number
  /** The nave's width and length, and the height of its roof's eaves. */
  nave: [number, number]
  naveH: number
  /** The height of the hall's outer walls, where they rise over the storeys before it. */
  hallH?: number
  /** The platform's height, its steps along the front. */
  platform?: number
  /** How deep the gallery behind the arcade is. */
  depth?: number
  /** The arcade runs along the front only, plain walls round the rest. */
  arcade?: 'front'
  tabernae?: Tabernae
  /** Flat terraces over its aisles, a parapet round them, in place of a roof of tiles. */
  flatAisles?: boolean
  /** Clerestory windows in pairs, a pilaster between one pair and the next. */
  paired?: boolean
}

/** The row of shops before a basilica, and what is over and on it. */
export interface Tabernae {
  /** How many shops, and how deep the row is, from its front to the hall. */
  n: number
  depth: number
  /** The bays that are ways through to the hall, counted from the left. */
  passages: number[]
  /**
   * What covers the row and its portico: timber balconies standing out beyond the
   * columns, with a railing (the maeniana); a terrace behind a stone parapet; or tiles.
   * `bare`, only the floor over them, with a storey still to be built on it; `attic`, a
   * terrace behind a high attic, a Parthian of coloured marble before it over each pier and
   * two portrait shields in each bay, and a row of piers at the terrace's back.
   */
  top: 'maeniana' | 'terrace' | 'tiles' | 'bare' | 'attic'
  /** Portrait shields on the columns, between the storeys. */
  shields?: boolean
  /** The bay with a painted shield hung over it for a sign. */
  sign?: number
}

/** While it is being built (works.ts): which flank its crane stands on. */
export interface Building {
  works?: { crane?: 'left' | 'right' }
}

/**
 * Dates what a building of a type is built of while it goes up (works.ts): `stage`
 * for the parts that rise in a share of its works, `kept` for what a rebuilding kept.
 * Without works, both do nothing.
 */
export function staging(F: Frame, stages: Stages) {
  const W = F.b.works
  W?.follow(stages)
  return {
    W,
    stage: (share: [number, number], rise: [number, number] | null = null, end?: number) =>
      W?.stage(F.b, share, rise, end),
    kept: (share: [number, number]) => !!W?.survived(share),
  }
}

/**
 * A base (a platform or a podium) over u0–u1 × v0–v1 up to P: going up, its core in
 * lifts with a bed at each course, faced at the end (`faced`); rebuilt on it, it
 * stands throughout.
 */
export function base(
  F: Frame,
  S: Stages,
  { W, stage, kept }: ReturnType<typeof staging>,
  rect: Rect,
  P: number,
  faced: () => void,
) {
  const [u0, u1, v0, v1] = rect
  if (W && !kept(S.base)) {
    stage(S.base, [0, P], S.facing[0])
    F.box(u0, u1, v0, v1, -F.deep, P, SITE_COLOURS.core)
    stage(S.base, [0, P], S.base[1])
    beds(F, u0, u1, v0, v1, 0, P, SITE_COLOURS.core)
  }
  stage(kept(S.base) ? S.base : S.facing)
  faced()
}

/** A cornice round a rectangle's walls, its top at `z`, two courses standing out in turn. */
export function cornice(F: Frame, [u0, u1, v0, v1]: Rect, z: number, col: THREE.Color) {
  for (const [o, a, b] of [
    [0.18, 0.55, 0.28],
    [0.42, 0.28, 0],
  ])
    F.box(u0 - o, u1 + o, v0 - o, v1 + o, z - a, z - b, col, null, true)
}

/** An opening in a wall whose face is v = 0: its dark, and the frame standing out round it. */
export function frame(
  L: Frame,
  u: number,
  w: number,
  z0: number,
  z1: number,
  col: THREE.Color,
  door = false,
) {
  const [a, b] = [u - w / 2, u + w / 2]
  L.quad([a, 0.03, z0], [b, 0.03, z0], [b, 0.03, z1], [a, 0.03, z1], PART.dark)
  L.box(a - 0.18, a, 0, 0.12, z0, z1, col)
  L.box(b, b + 0.18, 0, 0.12, z0, z1, col)
  L.box(a - 0.26, b + 0.26, 0, 0.18, z1, z1 + 0.24, col, col, true)
  if (!door) L.box(a - 0.26, b + 0.26, 0, 0.2, z0 - 0.16, z0, col, col, true)
}

/** A round shield hung on a wall whose face is v: its rim, its bowl, a head in relief. */
function shield(F: Frame, u: number, v: number, z: number, r: number) {
  const sides = 14
  const at = (k: number, rr: number, dv: number) => {
    const a = (Math.PI * 2 * k) / sides
    return [u + Math.cos(a) * rr, v + dv, z + Math.sin(a) * rr]
  }
  for (let k = 0; k < sides; k++) {
    F.quad(at(k, r, 0), at(k + 1, r, 0), at(k + 1, r, 0.12), at(k, r, 0.12), PART.shield)
    F.quad(
      at(k, r, 0.12),
      at(k + 1, r, 0.12),
      at(k + 1, r * 0.84, 0.12),
      at(k, r * 0.84, 0.12),
      PART.shield,
    )
    F.quad(
      at(k, r * 0.84, 0.12),
      at(k + 1, r * 0.84, 0.12),
      at(k + 1, r * 0.78, 0.05),
      at(k, r * 0.78, 0.05),
      PART.bronze,
    )
    F.tri(at(k, r * 0.78, 0.05), at(k + 1, r * 0.78, 0.05), [u, v + 0.2, z], PART.shield)
  }
  // The portrait: a head and shoulders.
  F.box(u - r * 0.2, u + r * 0.2, v + 0.1, v + 0.3, z - r * 0.1, z + r * 0.45, PART.silver)
  F.box(
    u - r * 0.42,
    u + r * 0.42,
    v + 0.05,
    v + 0.24,
    z - r * 0.5,
    z - r * 0.1,
    PART.silver,
  )
}

/** The attic's height, and the coloured marbles its Parthians are of. */
export const ATTIC = 3.9
const [PAVONAZZETTO, GIALLO, AFRICANO] = ['#CFC3C6', '#D8B468', '#7B655F'].map(
  (c) => new THREE.Color(c),
)
const PARTHIANS = [PAVONAZZETTO, GIALLO, PAVONAZZETTO, AFRICANO]

/**
 * The attic over a one-storeyed front from its bay `from` on, with its statues up from bay
 * `peopled` on; whole, with the row of piers behind the terrace.
 */
export function attic(
  F: Frame,
  w: number,
  l: number,
  hall: number,
  z: number,
  bays: number,
  face: THREE.Color,
  from = 0,
  peopled = from,
) {
  const B = w / bays
  const u0 = -w / 2 + from * B
  const [v0, v1, top] = [l / 2 - 1.15, l / 2 - 0.4, z + ATTIC]
  F.box(u0, w / 2, v0, v1, z, top - 0.3, face)
  F.box(u0 - 0.1, w / 2 + 0.15, v0 - 0.15, v1 + 0.3, top - 0.3, top, face, face, true)
  for (let k = from; k <= bays; k++) {
    const u = Math.min(Math.max(-w / 2 + k * B, -w / 2 + 0.6), w / 2 - 0.6)
    F.box(u - 0.6, u + 0.6, v1, v1 + 0.16, z, top - 0.3, face)
    F.box(u - 0.6, u + 0.6, v1, l / 2 + 0.72, z - 0.1, z + 0.5, face)
    if (k >= peopled) parthian(F, u, l / 2 + 0.2, z + 0.5, 3, PARTHIANS[k % 4], PART.statue)
    if (k < bays)
      for (const e of [-1, 1])
        shield(F, -w / 2 + (k + 0.5) * B + e * B * 0.17, v1 + 0.02, z + 2, 0.72)
  }
  if (from) return
  for (const e of [-1, 1])
    F.box(
      e * (w / 2 - 0.35) - 0.35,
      e * (w / 2 - 0.35) + 0.35,
      hall,
      v0,
      z,
      top - 0.3,
      face,
    )
  // The row of piers before the hall's wall.
  const [h, v] = [4.4, hall + 1.7]
  for (let k = 0; k <= bays * 2; k++) {
    const u = -w / 2 + 1.1 + ((w - 2.2) * k) / (bays * 2)
    F.box(u - 0.3, u + 0.3, v - 0.3, v + 0.3, z, z + h, face)
  }
  F.box(-w / 2 + 0.7, w / 2 - 0.7, hall, v + 0.45, z + h, z + h + 0.7, face, null, true)
}

/** How a part of the row of shops is dated while it is being built. */
export interface RowStages {
  storey: (i: number, z: number, top: number) => void
  centering?: (i: number, z: number, top: number, centering: boolean) => void
  roof: () => void
  finish: () => void
}

/**
 * Where the piers before the shops are only as deep as `deep`, a walk runs between them and
 * the shops: an arch over each of its ends, in every storey.
 */
function porticoEnds(
  F: Frame,
  d: Basilica,
  w: number,
  l: number,
  vS: number,
  P: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  let z = P
  for (const s of d.storeys) {
    const top = z + s.h
    if (s.deep && s.open) {
      const ent = Math.min(1.6, s.h * 0.13)
      const half = (l / 2 - s.deep - vS) / 2
      const crown = top - ent - 0.35
      const spring = Math.max(z + 0.8, crown - half)
      for (const e of [-1, 1])
        F.sub((e * w) / 2, vS + half, (-e * Math.PI) / 2).arch(
          -half,
          half,
          0,
          0.9,
          spring,
          crown,
          top - ent,
          face,
          shade,
        )
    }
    z = top
  }
}

/**
 * The shops before a basilica, from its hall (`hall`) out to the front of their
 * portico: rooms between cross-walls, each open to its full width under a beam, a
 * table standing in it; in the upper storey, where there is one, a door from each room
 * over them onto the gallery; and over all their balconies, terrace or tiles.
 */
export function tabernae(
  F: Frame,
  d: Basilica,
  R: Tabernae,
  w: number,
  l: number,
  P: number,
  depth: number,
  hall: number,
  face: THREE.Color,
  shade: THREE.Color,
  at: RowStages,
) {
  const bays = R.n + R.passages.length
  const B = w / bays
  const vS = l / 2 - depth
  const S = F.sub(0, vS)
  const [h0, H] = [d.storeys[0].h, d.storeys.reduce((s, st) => s + st.h, 0)]
  const Sd = F.sub(0, l / 2, Math.PI)
  Sd.arcade(
    -w / 2,
    w / 2,
    0,
    depth,
    P,
    d.storeys,
    B,
    face,
    shade,
    at.centering,
    0,
    face,
    false,
  )
  at.storey(0, P, P + h0)
  porticoEnds(F, d, w, l, vS, P, face, shade)
  const wall = 0.45
  const opening = (through: boolean) => P + Math.min(h0 - 1.2, through ? 4.6 : 3.3)
  for (let k = 0; k <= bays; k++) {
    const u = -w / 2 + k * B
    const [a, b] = [Math.max(u - wall, -w / 2), Math.min(u + wall, w / 2)]
    F.box(a, b, hall, vS, P, P + h0, shade, null)
  }
  for (let k = 0; k < bays; k++) {
    const through = R.passages.includes(k)
    const [a, b] = [-w / 2 + k * B + wall, -w / 2 + (k + 1) * B - wall]
    const open = opening(through)
    const inside = through ? hall - vS + 0.05 : -3
    F.box(a, b, vS - 0.6, vS, open + 0.3, P + h0, shade, null, true)
    S.quad(
      [a, inside, P],
      [b, inside, P],
      [b, inside, P + h0],
      [a, inside, P + h0],
      PART.dark,
    )
  }
  // The beams over them and the tables in them, once the walls are up.
  at.finish()
  for (let k = 0; k < bays; k++) {
    const through = R.passages.includes(k)
    const [a, b] = [-w / 2 + k * B + wall, -w / 2 + (k + 1) * B - wall]
    const open = opening(through)
    F.box(
      a - 0.15,
      b + 0.15,
      vS - 0.62,
      vS + 0.06,
      open,
      open + 0.3,
      PART.timber,
      PART.timber,
      true,
    )
    if (through) continue
    // The table, to one side or the other.
    const left = (k * 7) % 3 !== 0
    const [t0, t1] = left ? [a + 0.1, a + (b - a) * 0.55] : [b - (b - a) * 0.55, b - 0.1]
    F.box(t0, t1, vS - 1, vS - 0.35, P, P + 0.95, C.counter[k % C.counter.length])
  }
  if (R.sign !== undefined) {
    // A long Cimbric shield, painted, over a shop.
    const u = -w / 2 + (R.sign + 0.5) * B
    const z = opening(false) + 1.05
    S.box(u - 0.38, u + 0.38, 0, 0.1, z - 0.45, z + 0.45, PART.brick)
    S.box(u - 0.26, u + 0.26, 0, 0.1, z - 0.7, z + 0.7, PART.brick)
    S.box(u - 0.16, u + 0.16, 0.1, 0.16, z - 0.22, z + 0.22, PART.silver)
  }
  // The rooms over the shops, their doors on the gallery.
  if (d.storeys.length > 1) {
    const [z0, z1] = [P + h0, P + H]
    at.storey(1, z0, z1)
    F.box(-w / 2, w / 2, hall, vS, z0, z1, shade, null)
    at.finish()
    for (let k = 0; k < bays; k++)
      frame(S, -w / 2 + (k + 0.5) * B, 1.2, z0, z0 + 2.3, face, true)
  }
  const top = P + H
  at.roof()
  if (R.top === 'tiles') {
    // A lean-to from the hall's wall down over the rooms and the gallery.
    const [u0, u1] = [-w / 2 - 0.5, w / 2 + 0.5]
    const [e, hi] = [l / 2 + 0.5, top + 0.1 + (l / 2 + 0.5 - hall) * 0.2]
    const run = Math.hypot(e - hall, hi - top)
    const look = F.b.look
    F.b.look = SKIN.roof * 10 + 0.4 * 0.9
    F.skinQuad(
      [u1, e, top + 0.1, 0, run, run],
      [u0, e, top + 0.1, u1 - u0, run, run],
      [u0, hall, hi, u1 - u0, 0, run],
      [u1, hall, hi, 0, 0, run],
      C.roofTemple,
    )
    F.b.look = look
    for (const u of [-w / 2, w / 2])
      F.tri([u, hall, top], [u, l / 2, top], [u, hall, hi - 0.1], shade)
  } else {
    F.box(-w / 2, w / 2, hall, l / 2, top - 0.2, top + 0.3, C.terrace)
  }
  at.finish()
  const rail = (a: number, b: number, v: number, z: number, h: number) => {
    const m = Math.max(1, Math.round((b - a) / (B / 2)))
    for (let k = 0; k <= m; k++) {
      const u = a + ((b - a) * k) / m
      F.box(u - 0.07, u + 0.07, v - 0.07, v + 0.07, z, z + h, C.timber)
    }
    for (const t of [0.35, 0.68, 1])
      F.box(a, b, v - 0.05, v + 0.05, z + h * t - 0.09, z + h * t, C.timber, C.timber, true)
  }
  if (R.top === 'maeniana') {
    // Beams run out over the columns, boarded, with a railing at their ends.
    const out = l / 2 + 1.5
    const joists = bays * 3
    for (let k = 0; k <= joists; k++) {
      const u = -w / 2 + 0.12 + ((w - 0.24) * k) / joists
      F.box(u - 0.11, u + 0.11, l / 2 - 0.4, out, top, top + 0.24, C.timber, null, true)
    }
    F.box(
      -w / 2,
      w / 2,
      l / 2 - 0.4,
      out + 0.06,
      top + 0.24,
      top + 0.34,
      PART.wood,
      PART.wood,
      true,
    )
    rail(-w / 2 + 0.1, w / 2 - 0.1, out - 0.05, top + 0.34, 1.05)
  } else if (R.top === 'terrace') {
    // A parapet, a pier over each pier under it.
    F.box(-w / 2, w / 2, l / 2 - 0.4, l / 2 - 0.05, top + 0.3, top + 1.2, face)
    F.box(
      -w / 2 - 0.1,
      w / 2 + 0.1,
      l / 2 - 0.5,
      l / 2 + 0.05,
      top + 1.2,
      top + 1.38,
      face,
      face,
      true,
    )
    for (let k = 0; k <= bays; k++) {
      const u = Math.min(Math.max(-w / 2 + k * B, -w / 2 + 0.5), w / 2 - 0.5)
      F.box(u - 0.5, u + 0.5, l / 2 - 0.55, l / 2 + 0.05, top + 0.3, top + 1.2, face)
    }
  }
  if (R.top === 'maeniana' || R.top === 'terrace')
    for (const u of [-w / 2 + 0.2, w / 2 - 0.2])
      F.box(
        u - 0.2,
        u + 0.2,
        hall,
        l / 2 - 0.4,
        top + 0.3,
        top + 1.2,
        R.top === 'terrace' ? face : shade,
      )
  if (R.top === 'attic') attic(F, w, l, hall, top, bays, face)
  if (R.shields) {
    // Low panels between the upper columns, and a shield on the face of each.
    F.box(-w / 2, w / 2, l / 2 - 0.5, l / 2 - 0.35, P + h0, P + h0 + 0.85, face)
    for (let k = 0; k <= bays; k++)
      shield(F, -w / 2 + k * B, l / 2 + 0.28, P + h0 - 0.1, 0.8)
  }
}

/** Where the hall lies in its building, behind its shops where it has them, and how high its outer walls stand. */
export function hallLines(d: Basilica, l: number) {
  const depth = d.depth ?? 5
  const row = d.tabernae
  const back = -l / 2
  const front = row ? l / 2 - depth - row.depth : l / 2
  return {
    back,
    front,
    mid: (back + front) / 2,
    hallH: d.hallH ?? d.storeys.reduce((s, st) => s + st.h, 0),
  }
}

/** The hall: its outer walls, where no arcade is them, its raised nave and its roofs. */
export function hall(
  F: Frame,
  d: Basilica,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
  { W, stage, kept }: ReturnType<typeof staging>,
) {
  const S = BASILICA_WORKS
  const P = d.platform ?? 1
  const depth = d.depth ?? 5
  const row = d.tabernae
  const { back, front, mid, hallH } = hallLines(d, l)
  if (row || d.arcade === 'front') {
    const v1 = row ? front : l / 2 - depth
    stage(S.walls, [P, P + hallH])
    const look = F.b.look
    F.b.look = SKIN.courses * 10
    F.box(-w / 2, w / 2, back, v1, P, P + hallH, face, null)
    F.b.look = look
    F.box(-w / 2 - 0.2, w / 2 + 0.2, back - 0.2, v1, P, P + 0.9, face)
    if (W && !kept(S.walls)) {
      stage(S.walls, [P, P + hallH], S.walls[1])
      ringBeds(F, [-w / 2, w / 2, back, v1], 1.2, P, P + hallH, face)
    }
    stage(S.roof)
    cornice(F, [-w / 2, w / 2, back, v1], P + hallH + 0.2, face)
  }
  // The nave's clerestory, with its windows, over the aisles.
  const N = F.sub(0, mid)
  const [nw, nl] = d.nave
  const along = w >= l ? 'u' : 'v'
  const [hu, hv] = along === 'u' ? [nl / 2, nw / 2] : [nw / 2, nl / 2]
  const eaves = P + d.naveH
  stage(S.upper, [P + hallH, eaves])
  N.box(-hu, hu, -hv, hv, P + hallH, eaves, shade, null)
  if (W && !kept(S.upper)) {
    stage(S.upper, [P + hallH, eaves], S.upper[1])
    ringBeds(N, [-hu, hu, -hv, hv], 1, P + hallH, eaves, shade)
    stage(S.upper, [P + hallH, eaves])
  }
  // The windows down its long sides, each set in a frame standing out from the wall,
  // worked once the wall is up.
  stage(S.roof)
  const nwin = Math.max(3, Math.round(nl / 5))
  const pitch = nl / nwin
  // Their sills clear of the aisles' tiles, where those meet the wall.
  const low = row ? 0.2 : 0.14
  const tiles = d.flatAisles
    ? P + hallH + 0.6
    : P + hallH + 0.2 + ((Math.min(w, front - back) - nw) / 2 + 0.5) * low
  const [sill, head] = [Math.max(eaves - 3.2, tiles + 0.35), eaves - 1.1]
  for (const t of [0, Math.PI]) {
    const L =
      along === 'u'
        ? N.sub(0, Math.cos(t) * hv, t)
        : N.sub(Math.cos(t) * hu, 0, t + Math.PI / 2)
    for (let k = 0; k < nwin; k++) {
      const s = -nl / 2 + (k + 0.5) * pitch
      const lights = d.paired ? [s - 0.95, s + 0.95] : [s]
      for (const x of lights) frame(L, x, d.paired ? 1.3 : 1.7, sill, head, face)
      if (d.paired)
        L.box(
          s - pitch / 2 - 0.3,
          s - pitch / 2 + 0.3,
          0,
          0.16,
          sill - 1,
          eaves - 0.5,
          face,
        )
    }
    if (d.paired) L.box(nl / 2 - 0.3, nl / 2, 0, 0.16, sill - 1, eaves - 0.5, face)
  }
  if (d.flatAisles) {
    // Three more lights at each end, the middle one taller.
    const [across, out] = along === 'u' ? [hv, hu] : [hu, hv]
    for (const s of [-1, 1]) {
      const L =
        along === 'u'
          ? N.sub(s * out, 0, (-s * Math.PI) / 2)
          : N.sub(0, s * out, s > 0 ? 0 : Math.PI)
      for (const k of [-1, 0, 1])
        frame(L, k * across * 0.55, 1.9, sill, head + (k ? 0 : 0.4), face)
    }
  }
  cornice(N, [-hu, hu, -hv, hv], eaves, face)
  // The aisles' roof, a low hip of tiles over the whole, under the nave; then the
  // nave's gable over its timbers.
  const aisles = P + hallH + 0.2
  stage(S.roof, [aisles, aisles + (Math.min(w, front - back) / 2) * low + 0.6])
  if (d.flatAisles) {
    F.box(-w / 2, w / 2, back, front, aisles - 0.2, aisles + 0.1, C.terrace)
    // The parapet, a block over each pier of the arcades.
    for (const [Sd, len] of [
      [F.sub(0, front, Math.PI), w],
      [F.sub(0, back, 0), w],
      [F.sub(w / 2, mid, -Math.PI / 2), front - back],
      [F.sub(-w / 2, mid, Math.PI / 2), front - back],
    ] as [Frame, number][]) {
      const n = Math.max(2, Math.round(len / d.bay))
      Sd.box(-len / 2, len / 2, 0.15, 0.5, aisles, aisles + 0.95, face)
      Sd.box(-len / 2, len / 2, 0.05, 0.6, aisles + 0.95, aisles + 1.12, face, face, true)
      for (let k = 0; k <= n; k++) {
        const u = Math.min(
          Math.max(-len / 2 + (len * k) / n, -len / 2 + 0.45),
          len / 2 - 0.45,
        )
        Sd.box(u - 0.45, u + 0.45, 0.05, 0.6, aisles, aisles + 0.95, face)
      }
    }
  } else
    F.roof(-w / 2 - 0.5, w / 2 + 0.5, back - 0.5, front + 0.5, aisles, {
      tiles: C.roofTemple,
      pitch: low,
      seed: 0.21,
    })
  const ridge = eaves + (along === 'u' ? hv + 0.4 : hu + 0.4) * 0.2
  stage(S.roof, [eaves, ridge + 1])
  N.roof(-hu - 0.5, hu + 0.5, -hv - 0.5, hv + 0.5, eaves, {
    along,
    tiles: C.roofTemple,
    gable: shade,
    pitch: 0.2,
    seed: 0.63,
  })
  if (W && !kept(S.roof)) {
    stage(S.roof, null, S.finish[0])
    rafters(N, -hu - 0.4, hu + 0.4, -hv - 0.4, hv + 0.4, eaves, ridge, along)
  }
}

export const basilica: Build<Design & Basilica & Building> = (F, d, w, l, face, shade) => {
  const S = BASILICA_WORKS
  const st = staging(F, S)
  const { W, stage, kept } = st
  stage(S.ground)
  const P = d.platform ?? 1
  const flight = P > 0.3 ? Frame.flight(P) : 0
  base(F, S, st, [-w / 2, w / 2, -l / 2, l / 2], P, () => {
    F.box(-w / 2, w / 2, -l / 2, l / 2, -F.deep, P, face)
    if (flight) F.steps(-w / 2, w / 2, l / 2, l / 2 + flight, 0, P, '+v', face)
  })
  const depth = d.depth ?? 5
  const H = d.storeys.reduce((s, st) => s + st.h, 0)
  const n = d.storeys.length
  // Each storey of the arcades goes up in its own share of the walls' years, on
  // centering; a rebuilding that kept the walls has them standing.
  const rising = W
    ? (i: number, z: number, top: number, centering: boolean) => {
        // Its centering stands until the storey over it is half built, or the
        // clerestory, over the last.
        const next = i + 1 < n ? part(S.walls, i + 1, n) : S.upper
        if (!kept(S.walls))
          stage(
            part(S.walls, i, n),
            [z, top],
            centering ? (next[0] + next[1]) / 2 : undefined,
          )
        else if (centering) W.none(F.b)
        else stage(S.walls)
      }
    : undefined
  const row = d.tabernae
  const { front, mid, hallH } = hallLines(d, l)
  hall(F, d, w, l, face, shade, st)
  if (row)
    tabernae(F, d, row, w, l, P, depth, front, face, shade, {
      storey: (i, z, top) => rising?.(i, z, top, false),
      centering: rising,
      roof: () => stage(S.roof),
      finish: () => stage(S.finish),
    })
  else {
    const sides: [Frame, number][] = [
      [F.sub(0, l / 2, Math.PI), w],
      [F.sub(w / 2, 0, -Math.PI / 2), l],
      [F.sub(0, -l / 2, 0), w],
      [F.sub(-w / 2, 0, Math.PI / 2), l],
    ]
    for (const [Sd, len] of d.arcade === 'front' ? sides.slice(0, 1) : sides)
      Sd.arcade(
        -len / 2,
        len / 2,
        0,
        depth,
        P,
        d.storeys,
        d.bay,
        face,
        undefined,
        rising,
        0,
        face,
        true,
        d.arcade !== 'front',
      )
  }
  if (!W) return
  const [nw, nl] = d.nave
  const along = w >= l ? 'u' : 'v'
  const [hu, hv] = along === 'u' ? [nl / 2, nw / 2] : [nw / 2, nl / 2]
  const side = d.works?.crane === 'left' ? -1 : 1
  const off = 1.2
  const yard0 = l / 2 + flight + 1.2
  const order = d.storeys[0].order ?? 'tuscan'
  site(
    F,
    {
      ground: [-w / 2 - 2, w / 2 + 2, -l / 2 - 2, yard0 + 8.3],
      footings: [
        [-w / 2, w / 2, -l / 2, -l / 2 + 1.6],
        [-w / 2, w / 2, l / 2 - 1.6, l / 2],
        [-w / 2, -w / 2 + 1.6, -l / 2, l / 2],
        [w / 2 - 1.6, w / 2, -l / 2, l / 2],
        [-hu, hu, mid - hv, mid - hv + 1.4],
        [-hu, hu, mid + hv - 1.4, mid + hv],
      ],
      spoil: [-w / 2 - 1.5, -l / 2 - 1.5],
      scaffolds: [
        {
          // Round its flanks and back while its storeys go up, and faced from it last.
          faces: ringFaces([-w / 2, w / 2, -l / 2, l / 2], off, [true, true, false, true]),
          z0: 0,
          top: P + H + 1.2,
          share: [S.base[0], S.walls[1]],
          end: S.facing[0],
        },
        {
          // Round the clerestory, standing on the aisles.
          faces: ringFaces([-hu, hu, mid - hv, mid + hv], 1, [true, true, true, true]),
          z0: P + hallH,
          top: P + d.naveH + 1.2,
          share: S.upper,
          end: S.finish[0],
        },
      ],
      // The crane on a long side — the back, when the long sides are front and back —
      // leaning over the outer arcade, which is the heavy lifting.
      crane:
        along === 'u'
          ? {
              foot: [side * w * 0.2, -(l / 2 + off + 3.8)],
              spread: [1, 0],
              head: [side * w * 0.2, -(l / 2 - depth / 2), P + H + 3],
            }
          : {
              foot: [side * (w / 2 + off + 3.8), 0],
              spread: [0, 1],
              head: [side * (w / 2 - depth / 2), 0, P + H + 3],
            },
      yard: {
        at: [-Math.min(w / 2, 14), Math.min(w / 2, 14), yard0, yard0 + 8],
        drums: Frame.diameter(d.storeys[0].h, order),
        stone: face,
      },
      ruin: {
        at: [-hu, hu, mid - hv, mid + hv],
        z: kept(S.base) ? P : 0,
        flanks: [
          [-(w / 2 + 2.5), 0],
          [w / 2 + 2.5, 0],
        ],
      },
    },
    W,
  )
}
