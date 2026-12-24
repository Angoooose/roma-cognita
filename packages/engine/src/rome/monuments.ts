import * as THREE from 'three/webgpu'
import { unknownTemple } from './unknownTemple.ts'
import {
  type Covering,
  Frame,
  hall,
  type Order,
  PART,
  type Storey,
  porticoEaves,
  porticoWall,
  quadriporticus,
  type Temple,
  temple,
  type Tholos,
  tholos,
} from './architecture.ts'
import { type Builder, C, type Pt, SKIN, STONE } from './builder.ts'
import {
  beak,
  draped,
  reclining,
  god,
  horse,
  matron,
  quadriga,
  rider,
  seated,
  spearman,
  standingBull,
  togatus,
  trophy,
  victory,
} from './statues.ts'
import { galbasTomb } from './tombs.ts'
import {
  BASILICA_WORKS,
  beam,
  beds,
  COURSE,
  CURIA_WORKS,
  disc,
  GENERAL_WORKS,
  lag,
  part,
  rafters,
  type Rect,
  ringBeds,
  ringFaces,
  SITE_COLOURS,
  site,
  type Stages,
  THEATRE_WORKS,
  arcFaces,
  PORTICUS_WORKS,
} from './works.ts'

/**
 * The known buildings built as themselves (DESIGN.md §7.7), from their designs
 * (pipeline/src/rome/designs.ts, where each one's sources are): the building types
 * of architecture.ts, and the monuments that are types of their own. Each builder
 * works in the monument's frame (architecture.ts `Frame`): `w` across its front,
 * `l` along its depth, its front towards +v.
 */

/** A design as model.json carries it: its own fields, its centre and size in plane metres, and its bearing. */
export interface Design {
  model: string
  centre: Pt
  /** Across its front and along its depth, metres. */
  size: Pt
  /** The way its front faces, radians clockwise from north. */
  bearing: number
  phases?: ({ from: number } & Record<string, unknown>)[]
  [k: string]: unknown
}

/** Builds one design, standing on `base`, in the builder's stone of the moment. */
export function buildDesign(b: Builder, d: Design, base: number) {
  const F0 = new Frame(b, d.centre[0], d.centre[1], d.bearing, base)
  F0.deep = Math.max(6, ((d.drop as number | undefined) ?? 0) + 1.5)
  // A building set off the centre of its site (a temple at the back of its court).
  const [du, dv] = (d.offset as Pt | undefined) ?? [0, 0]
  const F = du || dv ? F0.sub(du, dv) : F0
  // A building smaller than its site (a rebuilding that grew) has its own extent.
  const [w, l] = (d.extent as Pt | undefined) ?? d.size
  const build = BUILD[d.model]
  if (!build) throw new Error(`model of Rome: no way to build a ${d.model}`)
  if (b.works && !STAGED_TYPES.has(d.model)) return rising(F, d, w, l, build)
  build(F, d as never, w, l, b.face, b.shade)
}

/** The types whose builders stage their own works (works.ts); any other rises whole (`rising`). */
const STAGED_TYPES = new Set([
  'temple',
  'tholos',
  'basilica',
  'curia',
  'theatre',
  'porticus',
  'forum',
])

/**
 * A building of a type with no stages of its own, while it is being built: the whole
 * of it rising a course at a time over its works (`GENERAL_WORKS`), to the share of
 * its height its design says its works had reached (`progress`) or to its top, with
 * the site round its footprint — the scaffold on its flanks and back, a crane if it
 * is tall enough to want one, the yard before its front.
 */
function rising(F: Frame, d: Design, w: number, l: number, build: Build<never>) {
  const b = F.b
  const W = b.works!
  const S = GENERAL_WORKS
  W.follow(S)
  const share: [number, number] = [S.base[0], S.roof[1]]
  // Dated first (so what it overshadows is dated too), then told how it rises.
  W.stage(b, share, [0, 1])
  const start = b.mark()
  build(F, d as never, w, l, b.face, b.shade)
  const top = b.topSince(start)
  const reach = Math.min(1, (d.progress as number | undefined) ?? 1)
  if (b.rise) b.riseSince(start, [0, top * reach])
  const high = top * reach
  if (high < 3) return
  // The Mausoleum's rings were raised about 70 cm at a time with the earth between
  // them filled in as they went, each fill the floor for the next lift, "instead of
  // scaffolding" (the excavators of 2021, as reported at its reopening): earth
  // floors rise inside it, and no scaffold stands round it. A bridge's works stand in
  // the river, where no scaffold of poles on the ground could.
  const mausoleum = d.model === 'mausoleum'
  const open = mausoleum || d.model === 'bridge'
  if (mausoleum) {
    W.stage(b, share, [0, high], 1)
    for (let z = COURSE; z < high - 0.05; z += COURSE)
      disc(F, 0, 0, w / 2 - 0.6, z, 36, SITE_COLOURS.earth)
  }
  const side = (d.works as { crane?: string } | undefined)?.crane === 'left' ? -1 : 1
  site(
    F,
    {
      ground: [-w / 2 - 2, w / 2 + 2, -l / 2 - 2, l / 2 + 9.3],
      overWater: d.model === 'bridge',
      footings: [
        [-w / 2, w / 2, -l / 2, -l / 2 + 1.4],
        [-w / 2, w / 2, l / 2 - 1.4, l / 2],
        [-w / 2, -w / 2 + 1.4, -l / 2, l / 2],
        [w / 2 - 1.4, w / 2, -l / 2, l / 2],
      ],
      spoil: [-w / 2 - 1.5, -l / 2 - 1.5],
      scaffolds: open
        ? []
        : [
            {
              faces: ringFaces([-w / 2, w / 2, -l / 2, l / 2], 1.2, [
                true,
                true,
                false,
                true,
              ]),
              z0: 0,
              top: Math.min(high, 30) + 1.2,
              share,
              end: S.facing[0],
            },
          ],
      crane:
        high > 6 && d.model !== 'bridge'
          ? {
              foot: [side * (w / 2 + 5), 0],
              spread: [0, 1],
              head: [side * (w / 2 - 0.8), 0, high + 3],
            }
          : undefined,
      yard: {
        at: [-Math.min(w / 2, 12), Math.min(w / 2, 12), l / 2 + 1.2, l / 2 + 9],
        stone: b.face,
      },
      ruin: {
        at: [-w / 2, w / 2, -l / 2, l / 2],
        z: 0,
        flanks: [
          [-(w / 2 + 2.5), 0],
          [w / 2 + 2.5, 0],
        ],
      },
    },
    W,
  )
}

type Build<T = Design> = (
  F: Frame,
  d: T,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) => void

// --- the types --------------------------------------------------------------------------

/**
 * A basilica: a hall on a stepped platform, its nave raised over the aisles as a
 * clerestory under its own roof. Its outside is an arcade of `storeys` round all four
 * sides (the Julia); or along its front only, with plain walls elsewhere (the Porcia);
 * or, with `tabernae`, before a row of shops along its front (the Aemilia, the
 * Sempronia).
 */
interface Basilica {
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
interface Tabernae {
  /** How many shops, and how deep the row is, from its front to the hall. */
  n: number
  depth: number
  /** The bays that are ways through to the hall, counted from the left. */
  passages: number[]
  /**
   * What covers the row and its portico: timber balconies standing out beyond the
   * columns, with a railing (the maeniana); a terrace behind a stone parapet; or tiles.
   */
  top: 'maeniana' | 'terrace' | 'tiles'
  /** Portrait shields on the columns, between the storeys. */
  shields?: boolean
  /** The bay with a painted shield hung over it for a sign. */
  sign?: number
}

/** While it is being built (works.ts): which flank its crane stands on. */
interface Building {
  works?: { crane?: 'left' | 'right' }
}

/**
 * Dates what a building of a type is built of while it goes up (works.ts): `stage`
 * for the parts that rise in a share of its works, `kept` for what a rebuilding kept.
 * Without works, both do nothing.
 */
function staging(F: Frame, stages: Stages) {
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
function base(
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
function cornice(F: Frame, [u0, u1, v0, v1]: Rect, z: number, col: THREE.Color) {
  for (const [o, a, b] of [
    [0.18, 0.55, 0.28],
    [0.42, 0.28, 0],
  ])
    F.box(u0 - o, u1 + o, v0 - o, v1 + o, z - a, z - b, col, null, true)
}

/** An opening in a wall whose face is v = 0: its dark, and the frame standing out round it. */
function frame(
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

/** How a part of the row of shops is dated while it is being built. */
interface RowStages {
  storey: (i: number, z: number, top: number) => void
  centering?: (i: number, z: number, top: number, centering: boolean) => void
  roof: () => void
  finish: () => void
}

/**
 * The shops before a basilica, from its hall (`hall`) out to the front of their
 * portico: rooms between cross-walls, each open to its full width under a beam, a
 * table standing in it; in the upper storey, where there is one, a door from each room
 * over them onto the gallery; and over all their balconies, terrace or tiles.
 */
function tabernae(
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
  if (R.top !== 'tiles')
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
  if (R.shields) {
    // Low panels between the upper columns, and a shield on the face of each.
    F.box(-w / 2, w / 2, l / 2 - 0.5, l / 2 - 0.35, P + h0, P + h0 + 0.85, face)
    for (let k = 0; k <= bays; k++)
      shield(F, -w / 2 + k * B, l / 2 + 0.28, P + h0 - 0.1, 0.8)
  }
}

const basilica: Build<Design & Basilica & Building> = (F, d, w, l, face, shade) => {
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
  // The hall, behind its shops where it has them, and how high its outer walls stand.
  const back = -l / 2
  const front = row ? l / 2 - depth - row.depth : l / 2
  const mid = (back + front) / 2
  const hallH = d.hallH ?? H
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
  if (!W) return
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

/** A senate house: a tall hall on a podium with a flight to its doors and a pedimented roof. */
interface Curia {
  h: number
  podium: number
  /** A porch of columns across the front, if it had one. */
  porch?: {
    columns: number
    order: Order
    depth: number
    /** How far it runs out past the walls either side, metres. */
    over?: number
  }
  /**
   * The front the coins of 29–27 BCE give the Curia Julia: a panelled door, three tall
   * windows close together over the colonnade, a heavy architrave across the top and an
   * armed figure standing at each corner of the gable.
   */
  coin?: boolean
  /** A Victory on a globe at the apex of its pediment (the Curia Julia's, on the coins). */
  victory?: boolean
  /** Walls of squared tufa showing, on a tufa foot under a cornice, windows down its sides. */
  ashlar?: boolean
  /** Whether its doorway and windows are walled up. */
  sealed?: boolean
}

const curia: Build<Design & Curia & Building> = (F, d, w, l, face) => {
  const S = CURIA_WORKS
  const st = staging(F, S)
  const { W, stage, kept } = st
  stage(S.ground)
  const P = d.podium
  const stairs = Frame.flight(P)
  const front = l / 2 - stairs - (d.porch?.depth ?? 0)
  // Half the porch's width.
  const pw = w / 2 + (d.porch?.over ?? 0)
  base(F, S, st, [-w / 2, w / 2, -l / 2, front + (d.porch?.depth ?? 0)], P, () => {
    F.box(-w / 2, w / 2, -l / 2, front, -F.deep, P, face)
    F.steps(-w * 0.3, w * 0.3, front + (d.porch?.depth ?? 0), l / 2, 0, P, '+v', face)
    if (d.porch) F.box(-pw, pw, front - 0.01, front + d.porch.depth, -F.deep, P, face)
  })
  if (d.porch) {
    // A low colonnade, its flat top under the windows' sills.
    const ph = d.h * 0.37
    stage(S.finish, [P, P + ph + 1])
    const D = Frame.diameter(ph, d.porch.order)
    const n = d.porch.columns
    F.b.fluted = true
    for (let k = 0; k < n; k++)
      F.column(
        -pw + D + ((pw - D) * 2 * k) / (n - 1),
        front + d.porch.depth - D,
        D,
        P,
        ph,
        d.porch.order,
        face,
      )
    F.b.fluted = false
    const top = F.entablature(
      -pw + D * 0.4,
      pw - D * 0.4,
      front,
      front + d.porch.depth - D * 0.4,
      P + ph,
      1.5,
      face,
      0.5,
      false,
      {
        order: d.porch.order,
        u: [-pw + D, ((pw - D) * 2) / (n - 1)],
        v: [front + d.porch.depth - D, d.porch.depth - D],
      },
    )
    F.box(
      -pw + 0.2,
      pw - 0.2,
      front,
      front + d.porch.depth - 0.2,
      top,
      top + 0.12,
      C.terrace,
    )
  }
  // Its walls, a course at a time, with a bed on each; its roof over its timbers.
  const walls: Rect = [-w / 2, w / 2, -l / 2, front]
  if (W && !kept(S.walls)) {
    stage(S.walls, [P, P + d.h], S.walls[1])
    ringBeds(F, walls, 1.4, P, P + d.h, face)
  }
  stage(S.walls, [P, P + d.h])
  const ridge = P + d.h + (w / 2 + 0.4) * (2 / 9)
  hall(F, -w / 2, w / 2, -l / 2, front, P, d.h, face, {
    door: d.sealed || d.coin ? 0 : 3.2,
    windows: d.ashlar && !d.sealed ? 4 : 0,
    along: 'v',
    roof: 'gable',
    roofing: (z) => {
      if (W && !kept(S.roof)) {
        stage(S.roof, null, S.finish[0])
        rafters(F, -w / 2 - 0.4, w / 2 + 0.4, -l / 2 - 0.4, front + 0.4, z, ridge, 'v')
      }
      stage(S.roof, [z, ridge + 1])
    },
  })
  if (d.victory) {
    stage(S.finish)
    victory(F, 0, front, ridge - 0.2, 3.6, PART.gilt)
  }
  stage(S.walls, [P, P + d.h])
  if (d.ashlar) {
    // A foot, piers at the corners and a cornice round the walls.
    const [z0, z1] = [P + 0.9, P + d.h]
    F.box(-w / 2 - 0.2, w / 2 + 0.2, -l / 2 - 0.2, front + 0.2, -F.deep, z0, PART.tufaGrey)
    for (const u of [-w / 2, w / 2 - 1.5])
      for (const v of [-l / 2, front - 1.5])
        F.box(u - 0.12, u + 1.62, v - 0.12, v + 1.62, z0, z1 - 0.9, face)
    F.box(-w / 2 - 0.3, w / 2 + 0.3, -l / 2 - 0.3, front + 0.3, z1 - 0.9, z1 - 0.5, face)
    F.box(-w / 2 - 0.55, w / 2 + 0.55, -l / 2 - 0.55, front + 0.55, z1 - 0.5, z1, face)
    if (d.sealed) {
      // The doorway and windows filled with rough blocks, a hand behind the wall's face.
      F.box(-1.6, 1.6, front, front + 0.05, P, P + 7, PART.tufaGrey)
    } else {
      for (const u of [-2.1, 1.6]) F.box(u, u + 0.5, front, front + 0.3, P, P + 7.2, face)
      F.box(-2.4, 2.4, front, front + 0.45, P + 7, P + 7.7, face)
    }
  }
  if (d.coin) {
    F.door(0, front, 3.6, P, 5.8, face)
    // Three lights side by side in the middle of the wall, divided by piers.
    const [z0, z1] = [P + d.h * 0.52, P + d.h * 0.8]
    for (const u of [-3.1, 0, 3.1]) frame(F.sub(0, front), u, 2.2, z0, z1, face)
    // The architrave across its top, standing out past the walls, under a cornice.
    const eaves = P + d.h
    const band = (o: number, a: number, b: number) =>
      F.box(-w / 2 - o, w / 2 + o, -l / 2 - o, front + o, a, b, face, face, true)
    band(0.35, eaves - 2.2, eaves - 2)
    band(0.25, eaves - 2, eaves - 0.55)
    band(0.45, eaves - 0.55, eaves - 0.35)
    band(0.75, eaves - 0.35, eaves)
    stage(S.finish)
    for (const s of [-1, 1]) {
      const u = s * (w / 2 - 0.3)
      F.box(u - 0.7, u + 0.7, front - 0.9, front + 0.5, eaves - 0.2, eaves + 0.9, face)
      spearman(F, u, front - 0.2, eaves + 0.9, 3.2, PART.gilt, s < 0)
    }
  }
  // Three tall windows over the doors.
  for (const u of d.sealed || d.coin ? [] : [-w * 0.26, 0, w * 0.26])
    F.quad(
      [u - 1.1, front + 0.04, P + d.h * 0.62],
      [u + 1.1, front + 0.04, P + d.h * 0.62],
      [u + 1.1, front + 0.04, P + d.h * 0.9],
      [u - 1.1, front + 0.04, P + d.h * 0.9],
      PART.dark,
    )
  if (!W) return
  const side = d.works?.crane === 'left' ? -1 : 1
  site(
    F,
    {
      ground: [-w / 2 - 2, w / 2 + 2, -l / 2 - 2, l / 2 + 9.3],
      footings: [
        [-w / 2, w / 2, -l / 2, -l / 2 + 1.6],
        [-w / 2, w / 2, front - 1.6, front],
        [-w / 2, -w / 2 + 1.6, -l / 2, front],
        [w / 2 - 1.6, w / 2, -l / 2, front],
      ],
      spoil: [-w / 2 - 1.5, -l / 2 - 1.5],
      scaffolds: [
        {
          faces: ringFaces(walls, 1.2, [true, true, false, true]),
          z0: 0,
          top: P + d.h + 1.2,
          share: [S.base[0], S.walls[1]],
          end: S.facing[0],
        },
      ],
      crane: {
        foot: [side * (w / 2 + 5), 0],
        spread: [0, 1],
        head: [side * (w / 2 - 0.8), 0, P + d.h + 3],
      },
      yard: { at: [-w / 2, w / 2, l / 2 + 1.2, l / 2 + 9], stone: face },
      ruin: {
        at: walls,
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

/**
 * The Forum of Caesar: a long square with double porticoes down its sides and across
 * its front, shops cut into the hill behind the right-hand one, and at its back a
 * temple (its own record) standing half out of it between two blocks, each hollowed by
 * a niche at a portico's head. All distances are metres on its own axes, `v` from the
 * middle of its site.
 */
interface Forum {
  /** Column height and order; the porticoes' depth, from their outer wall to their colonnade. */
  h: number
  /** The height of the columns of a second storey over the first. */
  upper?: number
  order: Order
  depth: number
  /** Between columns along the colonnades; along the row inside them, twice as far. */
  spacing: number
  /** The blocks either side of the temple: how deep, how far apart, and their niches' radius. */
  heads: { depth: number; apart: number; niche: number }
  /**
   * The front portico: where its colonnade, its middle row and its outer line stand
   * along `v`; its outer line a wall with a gateway this wide, or open, a row of piers
   * over steps.
   */
  front: { rows: [number, number, number]; gate?: number }
  /** The shops: how deep, on which sides (front, right, back, left), and where along `v` they start and end. */
  shops: { depth: number; sides: boolean[]; from: number; to: number }
  /** Where along `v` the founder's equestrian statue stands. */
  statue: number
}

/** How steeply its lean-to roofs rise, metres in each metre. */
const FORUM_PITCH = 0.18

/**
 * How high the shops behind it stand on the hill's side, metres: about its enclosure
 * wall's "12 metres" (Platner & Ashby, Forum Iulium, p. 227).
 */
const SHOPS_TOP = 12

const forum: Build<Design & Forum & Building> = (F, d, w, l, face) => {
  const P = PORTICUS_WORKS
  const { W, stage } = staging(F, P)
  const D = Frame.diameter(d.h, d.order)
  const E = porticoEaves(d.h)
  const wall = PART.tufaGrey
  const [court, floor] = [0.25, 0.85]
  const back = -l / 2
  const heads = back + d.heads.depth
  const near = d.heads.apart / 2
  const [row0, row1, row2] = d.front.rows
  const open = d.front.gate === undefined
  // Across: the colonnade's line, the outer wall's face; and the eaves over the colonnade.
  const U = w / 2 - d.depth
  // Its lower storey's top, and its eaves over the second.
  const storey = floor + d.h + E
  const Du = d.upper ? Frame.diameter(d.upper, 'tuscan') : 0
  const Eu = d.upper ? porticoEaves(d.upper) : 0
  const eave = storey + (d.upper ?? 0) + Eu
  const lip = D * 0.9
  const top = (c: number) => eave + (c + lip) * FORUM_PITCH
  const T = 0.9
  const H = top(d.depth)
  // The walls stop just under the tiles that lie over them.
  const Hw = top(d.depth - T)
  // The front portico's outer edge, and the side ones' end under its roof.
  const end = row2 + (open ? lip : T)
  const ridge = (row0 - lip + end) / 2
  const tread = 0.45

  // The square, and the porticoes' floors three steps over it.
  stage(P.base, [0, floor])
  F.box(
    -w / 2 + 0.1,
    w / 2 - 0.1,
    back + 0.1,
    end - 0.1,
    -F.deep,
    court - 0.01,
    wall,
    PART.earth,
  )
  stage(P.facing)
  F.paved(-U, U, back, row0, court, C.travertine)
  stage(P.base, [0, floor])
  for (let k = 0; k < 3; k++) {
    const z = floor - ((floor - court) * k) / 3
    const o = lip + tread * k
    for (const s of [-1, 1])
      F.box(
        Math.min(s * (U - o), s * (w / 2 - T / 2)),
        Math.max(s * (U - o), s * (w / 2 - T / 2)),
        heads,
        end,
        court,
        z,
        face,
      )
    F.box(-U + lip, U - lip, row0 - o, end, court, z, face)
    if (open) F.box(-w / 2, w / 2, row2, end + tread * k, -F.deep, z, face)
  }

  // The outer walls, of peperino; in the shops' side an arch to each shop, its imposts
  // of travertine, and a window over it.
  stage(P.walls, [0, H])
  const shopSide = d.shops.sides[1]
  // Where the front stands open its roof falls outward past the ridge, and they with it.
  for (const u of [-w / 2, w / 2 - T]) {
    F.box(u, u + T, back, open ? ridge : end, -F.deep, Hw, wall)
    if (open) F.box(u, u + T, ridge, end, -F.deep, eave, wall)
  }
  const bay = d.spacing * 2
  const shops = Math.floor((d.shops.to - d.shops.from) / bay)
  const inner = F.sub(w / 2 - T, 0, -Math.PI / 2)
  if (shopSide)
    for (let k = 0; k < shops; k++) {
      // In the wall's own frame: across is along the portico, forward is into it.
      const u = d.shops.from + bay * (k + 0.5)
      const [r, spring] = [bay * 0.31, floor + 3.2]
      const arch: number[][] = [
        [u + r, 0.04, floor],
        ...Array.from({ length: 9 }, (_, i) => {
          const a = (Math.PI * i) / 8
          return [u + Math.cos(a) * r, 0.04, spring + Math.sin(a) * r]
        }),
        [u - r, 0.04, floor],
      ]
      for (let i = 1; i + 1 < arch.length; i++)
        inner.tri(arch[0], arch[i], arch[i + 1], PART.dark)
      for (const s of [-1, 1])
        inner.box(
          u + s * r - 0.45 + s * 0.4,
          u + s * r + 0.45 + s * 0.4,
          0,
          0.12,
          spring - 0.35,
          spring,
          C.travertine,
        )
      inner.quad(
        [u - 0.6, 0.04, spring + r + 1],
        [u + 0.6, 0.04, spring + r + 1],
        [u + 0.6, 0.04, spring + r + 2.2],
        [u - 0.6, 0.04, spring + r + 2.2],
        PART.dark,
      )
    }

  // The blocks at the porticoes' heads, each round a niche behind two pillars, and the
  // walls from them to the temple's flanks.
  for (const s of [-1, 1]) {
    const mid = s * (w / 2 - d.depth / 2)
    const [a, b] = [s * near, s * (w / 2 - T)].sort((x, y) => x - y)
    const R = d.heads.niche
    const crown = floor + d.h * 0.86
    const round = Array.from({ length: 13 }, (_, i): Pt => {
      const t = (Math.PI * i) / 12
      return [mid + Math.cos(t) * R, heads - Math.sin(t) * R]
    })
    stage(P.walls, [0, eave])
    F.prism(
      [[b, heads], [b, back], [a, back], [a, heads], ...round.reverse()],
      -F.deep,
      crown,
      wall,
    )
    F.box(a, b, back, heads, crown, eave, wall, wall, true)
    F.prism(round, court, floor, face)
    stage(P.upper, [floor, crown])
    for (const o of [-1, 1])
      F.box(
        mid + o * 2 - D * 0.45,
        mid + o * 2 + D * 0.45,
        heads - D * 0.45,
        heads + D * 0.45,
        floor,
        crown,
        face,
      )
    stage(P.walls, [0, eave])
    const [c, e] = [s * near * 0.6, s * near].sort((x, y) => x - y)
    F.box(c, e, back, back + T, -F.deep, eave, wall)
  }

  // The front's outer line: a wall with its gateway, or piers open to the street.
  if (!open) {
    const g = d.front.gate! / 2
    stage(P.walls, [0, H])
    F.box(-w / 2, -g, row2, row2 + T, -F.deep, Hw, wall)
    F.box(g, w / 2, row2, row2 + T, -F.deep, Hw, wall)
    F.box(-g, g, row2, row2 + T, d.h * 0.75, Hw, wall, wall, true)
    F.box(-g, g, row2, row2 + T + 1, -F.deep, court, face)
    for (const u of [-g, g])
      F.box(u - 0.5, u + 0.5, row2 - 0.2, row2 + T + 0.2, -F.deep, d.h * 0.75, face)
    F.box(
      -g - 0.7,
      g + 0.7,
      row2 - 0.3,
      row2 + T + 0.3,
      d.h * 0.75,
      d.h * 0.75 + 0.7,
      face,
      face,
      true,
    )
  }

  // The columns: closely along the square, twice as far apart in the row inside, of
  // the front's outer line piers.
  stage(P.upper, [floor, storey])
  const rowOf = (
    p: Pt,
    q: Pt,
    gap: number,
    put: (u: number, v: number) => void,
    skip = 0,
  ) => {
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / gap))
    for (let k = skip; k <= n; k++)
      put(p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n)
  }
  const column = (u: number, v: number) => F.column(u, v, D, floor, d.h, d.order, face)
  const M = w / 2 - d.depth * 0.52
  for (const s of [-1, 1]) {
    rowOf([s * U, row0], [s * U, heads + D], d.spacing, column)
    rowOf([s * M, row1], [s * M, heads + bay], bay, column)
  }
  rowOf([-U + d.spacing, row0], [U - d.spacing, row0], d.spacing, column)
  rowOf([-M + bay, row1], [M - bay, row1], bay, column)
  if (open)
    rowOf([-w / 2 + 1, row2], [w / 2 - 1, row2], d.spacing * 1.13, (u, v) => {
      F.box(
        u - D * 0.45,
        u + D * 0.45,
        v - D * 0.45,
        v + D * 0.45,
        floor,
        floor + d.h,
        face,
      )
    })
  const half = D * 0.6
  for (const s of [-1, 1])
    F.entablature(
      s * U - half,
      s * U + half,
      heads - 0.2,
      row0 + half,
      floor + d.h,
      E,
      face,
      0.2,
    )
  F.entablature(-U - half, U + half, row0 - half, row0 + half, floor + d.h, E, face, 0.2)
  if (open)
    F.entablature(-w / 2, w / 2, row2 - half, row2 + half, floor + d.h, E, face, 0.2)
  if (d.upper) {
    // The second storey: its floor, a low parapet, and plain columns of peperino over
    // those below.
    stage(P.upper, [storey, eave])
    const plain = PART.tufaGrey
    const out = open ? row2 + half : row2
    for (const s of [-1, 1]) {
      const [a, b] = [s * (U - half), s * (w / 2 - T)].sort((x, y) => x - y)
      F.box(a, b, heads - 0.2, out, storey - 0.3, storey, plain, plain, true)
    }
    F.box(-U, U, row0 - half, out, storey - 0.3, storey, plain, plain, true)
    const small = (u: number, v: number) =>
      F.column(u, v, Du, storey, d.upper!, 'tuscan', plain)
    const e = Du * 0.55
    const over = (u0: number, u1: number, v0: number, v1: number) => {
      F.box(u0 + 0.15, u1 - 0.15, v0, v1, storey, storey + 0.95, plain)
      F.entablature(u0, u1, v0, v1, eave - Eu, Eu, plain, 0.15)
    }
    for (const s of [-1, 1]) {
      rowOf([s * U, row0], [s * U, heads + D], d.spacing, small)
      over(s * U - e, s * U + e, heads - 0.2, row0 + e)
    }
    rowOf([-U + d.spacing, row0], [U - d.spacing, row0], d.spacing, small)
    over(-U - e, U + e, row0 - e, row0 + e)
    if (open) {
      rowOf([-w / 2 + 1, row2], [w / 2 - 1, row2], d.spacing * 1.13, small)
      over(-w / 2, w / 2, row2 - e, row2 + e)
    }
  }

  // The roofs: down the sides a lean-to from the outer wall; across the front a lean-to from its wall, or a
  // roof with a ridge when it stands open.
  const lean = (at: (a: number, c: number) => Pt, a0: number, a1: number, c1: number) => {
    const look = F.b.look
    F.b.look = SKIN.roof * 10 + 0.7 * 0.9
    const run = c1 + lip + 0.3
    const pt = (a: number, c: number) => [...at(a, c), top(c) + 0.12, a - a0, c1 - c, run]
    F.skinQuad(pt(a0, c1), pt(a1, c1), pt(a1, -lip - 0.3), pt(a0, -lip - 0.3), C.roofTemple)
    F.b.look = look
  }
  stage(P.roof, [eave, H])
  const under = open ? ridge : end
  for (const s of [-1, 1]) {
    const side = (a: number, c: number): Pt => [s * (U + c), a]
    lean(side, back - 0.2, under, d.depth + 0.3)
    // The end over the block at its head, closed under the roof.
    F.tri(
      [...side(back, -lip), eave],
      [...side(back, d.depth), eave],
      [...side(back, d.depth), H],
      wall,
    )
  }
  if (open) {
    // From its ridge down to the square and to the street, closed at its ends.
    const look = F.b.look
    F.b.look = SKIN.roof * 10 + 0.7 * 0.9
    const [x, z] = [w / 2 + 0.2, eave + 0.12 - 0.3 * FORUM_PITCH]
    for (const v of [row0 - lip - 0.3, end + 0.3]) {
      const run = Math.abs(v - ridge)
      F.skinQuad(
        [-x, ridge, H + 0.12, 0, 0, run],
        [x, ridge, H + 0.12, 2 * x, 0, run],
        [x, v, z, 2 * x, run, run],
        [-x, v, z, 0, run, run],
        C.roofTemple,
      )
    }
    F.b.look = look
    for (const u of [-w / 2, w / 2])
      F.tri([u, ridge, eave], [u, end, eave], [u, ridge, H], wall)
  } else {
    lean((a, c) => [a, row0 + c], -w / 2 - 0.2, w / 2 + 0.2, end - row0 + 0.2)
    for (const s of [-1, 1])
      F.tri(
        [(s * w) / 2, row0 - lip, eave],
        [(s * w) / 2, end, eave],
        [(s * w) / 2, end, H],
        wall,
      )
  }

  // The shops behind the right-hand portico, of two storeys, their upper windows over
  // the street on the hill behind them, under a roof of their own that falls to it from
  // the portico's wall.
  if (shopSide) {
    const [a, b] = [d.shops.from, d.shops.to]
    const x = w / 2 + d.shops.depth
    const Z = SHOPS_TOP
    const rise = d.shops.depth * FORUM_PITCH
    stage(P.walls, [0, Z + rise])
    F.box(w / 2, x, a, b, -F.deep, Z, wall, null)
    for (const v of [a, b]) F.tri([w / 2, v, Z], [x, v, Z], [w / 2, v, Z + rise], wall)
    stage(P.roof, [Z, Z + rise])
    const look = F.b.look
    F.b.look = SKIN.roof * 10 + 0.7 * 0.9
    const [run, over] = [d.shops.depth + 0.4, 0.4]
    F.skinQuad(
      [x + over, b + 0.2, Z + 0.12 - over * FORUM_PITCH, 0, run, run],
      [x + over, a - 0.2, Z + 0.12 - over * FORUM_PITCH, b - a + 0.4, run, run],
      [w / 2, a - 0.2, Z + rise + 0.12, b - a + 0.4, 0, run],
      [w / 2, b + 0.2, Z + rise + 0.12, 0, 0, run],
      C.roofTemple,
    )
    F.b.look = look
    stage(P.walls, [0, Z + rise])
    for (let k = 0; k < shops; k++) {
      const v = d.shops.from + bay * (k + 0.5)
      F.quad(
        [x + 0.04, v - 0.6, Z - 3],
        [x + 0.04, v + 0.6, Z - 3],
        [x + 0.04, v + 0.6, Z - 1.4],
        [x + 0.04, v - 0.6, Z - 1.4],
        PART.dark,
      )
    }
  }

  // The founder on his horse, on its base.
  stage(P.finish)
  const S = F.sub(0, d.statue)
  S.box(-1.7, 1.7, -2.9, 2.9, 0, court + 0.35, face)
  S.box(-1.4, 1.4, -2.6, 2.6, 0, 2.5, face)
  S.box(-1.6, 1.6, -2.8, 2.8, 2.5, 2.8, face, face, true)
  rider(S, 2.8, 1.9, PART.bronze)

  if (!W) return
  site(
    F,
    {
      ground: [-w / 2 - 1.5, w / 2 + 1.5, back - 1.5, end + 1.5],
      footings: [
        [-w / 2, -w / 2 + 1.4, back, end],
        [w / 2 - 1.4, w / 2, back, end],
        [-w / 2, w / 2, end - 1.4, end],
      ],
      spoil: [0, 0],
      scaffolds: [
        {
          faces: ringFaces([-w / 2, w / 2, back, end], 1.2, [false, true, true, false]),
          z0: 0,
          top: H + 1.2,
          share: [P.base[0], P.upper[1]],
          end: P.facing[0],
        },
      ],
      crane: { foot: [-U + 7, 0], spread: [0, 1], head: [-U - d.depth * 0.4, 0, H + 3] },
      yard: { at: [-12, 12, row0 - 24, row0 - 14], drums: D, stone: face },
      ruin: { at: [-U, U, heads, row0], z: 0, flanks: [] },
    },
    W,
  )
}

/** Water in the air, whiter than a basin's (`PART.water`). */
const FALLING_WATER = new THREE.Color('#C4D4D6')
/** Cloth of gold, dulled by the weather (Propertius 2.32.12). */
const GOLD_CLOTH = new THREE.Color('#C29A55')

/**
 * A court inside porticoes: a porticus round temples or a garden. The
 * porticoes stand on the sides named (front, right, back, left), single or double;
 * the court is paved, or a garden of trees in rows.
 */
interface Porticus {
  /** A plain wall closes its back, where no portico stands there. */
  closed?: boolean
  /** Its court set out for an assembly to vote in. */
  voting?: Voting
  depth: number
  h: number
  order: Order
  sides?: [boolean, boolean, boolean, boolean]
  double?: boolean | 'flanks'
  paving?: 'travertine' | 'tufa' | 'marble' | 'garden' | 'earth'
  /**
   * Shops behind the porticoes on the sides named, this deep: `h` high (the
   * portico's wall, if not given).
   */
  shops?: {
    depth: number
    sides: [boolean, boolean, boolean, boolean]
    h?: number
  }
  /** A gateway in the middle of the front; with `gate`, a way that wide open through the wall behind it. */
  propylon?: { w: number; columns: number; gate?: number }
  /** A plain way through the middle of its front, `w` wide, with steps up to it from ground `fall` lower. */
  gate?: { w: number; fall: number }
  /** Where along its right side a building stands against the wall, with no portico. */
  gap?: [number, number]
  /** Whether it stands on a terrace, over a retaining wall of squared tufa. */
  raised?: boolean
  /**
   * A road climbing along the outside of its front to its gateway, from its left corner:
   * `w` wide, to a level landing before the gate that reaches `landing` to the left of
   * its middle. Its foot is at the ground there (`foot`, from the pipeline).
   */
  ramp?: { w: number; landing: number }
  foot?: number
  /** The statues in its court. */
  statues?: Standing[]
  /** Rows of trees in a garden court: how many rows, and their spacing. */
  groves?: { rows: number; spacing: number; kind: 'plane' | 'cypress' | 'oak' }
  /** Two long planted beds down a garden court (Pompey's). */
  beds?: Beds
  /** Curtains of gold cloth hung in the bays of its colonnades. */
  hangings?: boolean
  /** How wide its back wall opens in the middle, onto a building behind it. */
  door?: number
  /** Whether its paving lies almost level with the ground, on a side with no portico. */
  flush?: boolean
  /**
   * Along its front, a covered way of arches on piers, half-columns on their outer
   * faces: how deep, how far apart the piers stand and how wide each is.
   */
  gallery?: { depth: number; bay: number; pier: number }
  /** Its front a colonnade facing out, not in (`outwardFront`). */
  outward?: Outward
  /** Shallow niches along the outside of its flanks, between broad piers. */
  niches?: boolean
  /** A troop of bronze horsemen on one base in its court, facing its back. */
  horsemen?: { at: Pt; rows: number[]; h: number }
}

/**
 * The front of a porticus that looks onto the square outside it: a colonnade one aisle
 * deep on a base of squared tufa, moulded at its foot and top, since the court lies
 * `fall` higher than the square; a flight `flight` wide up to it; and behind it the
 * court's wall, with doorways through it at `doors`, across from its middle.
 */
interface Outward {
  depth: number
  fall: number
  flight: number
  doors: number[]
  spacing: number
}

/**
 * Two long beds of trees either side of a walk down the middle of a court, from its back
 * to its front: each `w` wide behind a low kerb of squared stone, `walk` apart, ending
 * `end` short of the court's ends, `rows` of trees in each, `spacing` apart. `statues`
 * stand along the walk, and at its front end is a basin where water falls from a
 * sleeping figure.
 */
interface Beds {
  w: number
  walk: number
  end: number
  rows: number
  spacing: number
  statues: number
  fountain: boolean
}

const planted = (
  F: Frame,
  d: Porticus,
  b: Beds,
  w: number,
  l: number,
  face: THREE.Color,
) => {
  const z = 0.25
  const [v0, v1] = [-l / 2 + d.depth + b.end, l / 2 - b.end]
  const [iu, path] = [w / 2 - d.depth, 5]
  const [u0, u1] = [b.walk / 2, b.walk / 2 + b.w]
  // The walks, of beaten gravel: down the middle and round the beds, along the
  // porticoes, and across either end.
  const walk = (a: number, c: number, e: number, f: number) =>
    F.box(a, c, e, f, 0, z + 0.03, C.sand)
  const [e0, e1] = [-l / 2 + d.depth, l / 2]
  walk(-iu, iu, e0, v0)
  walk(-iu, iu, v1, e1)
  walk(-u0, u0, v0, v1)
  for (const s of [-1, 1]) {
    const across = (a: number, c: number): [number, number] => (s > 0 ? [a, c] : [-c, -a])
    walk(...across(u1, u1 + path), v0, v1)
    walk(...across(iu - path, iu), v0, v1)
    const [a, c] = across(u0, u1)
    F.box(a, c, v0, v1, 0, z + 0.22, PART.earth)
    // The kerb, and a post on it at every other pace.
    const t = 0.5
    const top = z + 0.5
    F.box(a, a + t, v0, v1, 0, top, PART.tufa)
    F.box(c - t, c, v0, v1, 0, top, PART.tufa)
    F.box(a + t, c - t, v0, v0 + t, 0, top, PART.tufa)
    F.box(a + t, c - t, v1 - t, v1, 0, top, PART.tufa)
    const n = Math.round((v1 - v0) / 5)
    for (let k = 0; k <= n; k++) {
      const v = v0 + t / 2 + ((v1 - v0 - t) * k) / n
      for (const u of [a + t / 2, c - t / 2])
        F.box(u - 0.33, u + 0.33, v - 0.33, v + 0.33, top - 0.1, z + 1.25, face)
    }
    for (let i = 0; i < b.rows; i++) {
      const u = a + ((c - a) * (i + 0.5)) / b.rows
      for (let v = v0 + b.spacing / 2; v < v1 - 2; v += b.spacing)
        F.tree(u, v, 3.4, 'oak', z)
    }
    // Statues at the edge of the walk, facing across it.
    const m = b.statues / 2
    for (let k = 0; k < m; k++) {
      const v = v0 + ((v1 - v0) * (k + 0.5)) / m
      const S = F.sub(s * (u0 - 0.9), v, (-s * Math.PI) / 2, z)
      S.box(-0.6, 0.6, -0.6, 0.6, -0.2, 0.3, face)
      S.box(-0.48, 0.48, -0.48, 0.48, 0.3, 1.35, face)
      S.box(-0.58, 0.58, -0.58, 0.58, 1.35, 1.5, face)
      draped(S, 0, 0, 1.5, 2.1, PART.statue, k % 2 ? 'plain' : 'sceptre')
    }
  }
  if (b.fountain) {
    // A round basin; in the middle a rock, a sleeper on it, and the water falling.
    const v = v1 + b.end * 0.5
    const R = 4
    F.ring(0, v, R - 0.5, R, 0, z + 0.7, 24, face)
    F.drum(0, v, R - 0.45, R - 0.45, z, z + 0.45, 24, PART.water, PART.water)
    const stone = PART.tufaGrey
    for (const [u, w, r0, r1, z1, n] of [
      [0, 0, 1.9, 1.5, 0.95, 9],
      [-0.85, 0.15, 1.15, 0.85, 1.5, 7],
      [0.8, 0.1, 1.25, 0.9, 1.5, 8],
      [0, 0.1, 1.2, 0.95, 1.5, 7],
      [1.5, -0.5, 0.75, 0.45, 0.85, 6],
    ])
      F.drum(u, v + w, r0, r1, z, z + z1, n, stone, stone)
    reclining(F.sub(0, v + 0.1, Math.PI), 0, 0, z + 1.5, 2.7, 1, PART.bronze)
    // The water, over the rock's edge and down its two steps, white as it falls.
    const [t0, t1] = [v - 0.92, v - 1.72]
    for (const [w0, w1, a0, a1, z0, z1] of [
      [0.28, 0.32, t0, t0 - 0.35, 1.53, 0.99],
      [0.32, 0.42, t0 - 0.35, t1, 0.99, 0.95],
      [0.42, 0.5, t1, t1 - 0.4, 0.95, 0.47],
    ])
      F.quad(
        [-w0, a0, z + z0],
        [w0, a0, z + z0],
        [w1, a1, z + z1],
        [-w1, a1, z + z1],
        FALLING_WATER,
      )
  }
}

/** The covered way along a court's front (`Porticus.gallery`), from `u0` to `u1`. */
const galleryOf = (
  F: Frame,
  g: NonNullable<Porticus['gallery']>,
  h: number,
  order: Order,
  at: { u0: number; u1: number; v: number },
  face: THREE.Color,
  seed: number,
) => {
  const S = F.sub(0, at.v, Math.PI)
  const [a, b] = [-at.u1, -at.u0]
  const top = h + 0.4 + porticoEaves(h)
  S.box(a, b, 0, g.depth, -F.deep, 0.4, face)
  S.arcade(
    a + g.pier / 2,
    b - g.pier / 2,
    0,
    1.1,
    0.4,
    [{ h: top - 0.4, order, open: true, pier: g.pier }],
    g.bay,
    face,
    PART.dark,
    undefined,
    0,
    face,
    false,
  )
  // Its inner side, a row of columns towards the court.
  const D = Frame.diameter(h, order)
  const n = Math.round((b - a) / 3.4)
  for (let k = 0; k <= n; k++)
    S.column(a + D + ((b - a - 2 * D) * k) / n, g.depth - D, D, 0.4, h, order, face)
  S.entablature(
    a,
    b,
    g.depth - D * 1.6,
    g.depth - D * 0.4,
    h + 0.4,
    porticoEaves(h),
    face,
    0.2,
  )
  S.roof(a - 0.3, b + 0.3, -0.5, g.depth + 0.3, top, {
    along: 'u',
    tiles: C.roofTemple,
    gable: face,
    pitch: 0.24,
    seed,
  })
}

/**
 * A statue in the open, `h` high at `at` in its court, turned `turn` degrees clockwise
 * from the court's front, on a pedestal `base` high, or a column where that is `column`.
 */
interface Standing {
  what:
    | 'jupiter'
    | 'hercules'
    | 'apollo'
    | 'resting'
    | 'matron'
    | 'togatus'
    | 'rider'
    | 'trophy'
  at: Pt
  h: number
  turn?: number
  base: number
  column?: boolean
  gilt?: boolean
}

const standing = (F: Frame, s: Standing, z0: number, stone: THREE.Color) => {
  const S = F.sub(s.at[0], s.at[1], ((s.turn ?? 0) * Math.PI) / 180, z0)
  const col = s.gilt ? PART.gilt : PART.bronze
  const { h, base } = s
  // How far the figure reaches across and along from its middle.
  const [a, c] = {
    jupiter: [0.24, 0.17],
    hercules: [0.24, 0.17],
    apollo: [0.24, 0.17],
    togatus: [0.2, 0.2],
    resting: [0.28, 0.42],
    matron: [0.24, 0.34],
    trophy: [0.62, 0.24],
    rider: [0.32, 0.85],
  }[s.what].map((k) => k * h)
  if (s.column) {
    S.box(-a * 1.7, a * 1.7, -a * 1.7, a * 1.7, -0.4, 0.5, stone)
    S.column(0, 0, base / 8, 0.5, base - 0.9, 'tuscan', stone)
    S.box(-a * 1.1, a * 1.1, -a * 1.1, a * 1.1, base - 0.4, base, stone)
  } else {
    S.box(-a - 0.15, a + 0.15, -c - 0.15, c + 0.15, -0.4, base * 0.18, stone)
    S.box(-a, a, -c, c, base * 0.18, base * 0.88, stone)
    S.box(-a - 0.12, a + 0.12, -c - 0.12, c + 0.12, base * 0.88, base, stone)
  }
  if (s.what === 'togatus') togatus(S, 0, 0, base, h, col)
  else if (s.what === 'rider') rider(S, base, h, col)
  else if (s.what === 'trophy') trophy(S, 0, 0, base, h, col)
  else if (s.what === 'matron') matron(S, 0, -h * 0.06, base, h, col)
  else if (s.what === 'resting') seated(S, 0, -h * 0.05, base, h, col, 'hercules')
  else god(S, 0, 0, base, h, col, s.what)
}

/** The road up to a precinct's gate (`Porticus.ramp`), `w` and `l` the precinct's. */
const climb = (F: Frame, d: Porticus, w: number, l: number, face: THREE.Color) => {
  const { w: rw, landing } = d.ramp!
  const foot = d.foot ?? 0
  const [v0, v1] = [l / 2 + 0.9, l / 2 + 0.9 + rw]
  const [u0, u1, u2] = [-w / 2 - 0.9, -landing, (d.propylon?.w ?? 8) / 2 + 1]
  const top = 0.3
  // The landing, then the slope: each its paving and the wall that holds it.
  F.box(u1, u2, v0 - 0.5, v1, -F.deep, top - 0.02, PART.tufa, null)
  F.quad([u1, v0 - 0.5, top], [u2, v0 - 0.5, top], [u2, v1, top], [u1, v1, top], C.basalt)
  F.quad([u0, v0 - 0.5, foot], [u1, v0 - 0.5, top], [u1, v1, top], [u0, v1, foot], C.basalt)
  const at = (u: number) => (u >= u1 ? top : foot + ((top - foot) * (u - u0)) / (u1 - u0))
  F.quad([u0, v1, -F.deep], [u1, v1, -F.deep], [u1, v1, top], [u0, v1, foot], PART.tufa)
  // Its parapet, down the outer side and across the landing's end.
  const [p, t] = [0.95, 0.45]
  for (const [a, b] of [
    [u0, u1],
    [u1, u2],
  ]) {
    const [za, zb] = [at(a), at(b)]
    F.quad(
      [a, v1 + 0.1, za - 0.5],
      [b, v1 + 0.1, zb - 0.5],
      [b, v1 + 0.1, zb + p],
      [a, v1 + 0.1, za + p],
      face,
    )
    F.quad([a, v1 - t, za], [b, v1 - t, zb], [b, v1 - t, zb + p], [a, v1 - t, za + p], face)
    F.quad(
      [a, v1 - t, za + p],
      [b, v1 - t, zb + p],
      [b, v1 + 0.1, zb + p],
      [a, v1 + 0.1, za + p],
      face,
    )
  }
  F.quad(
    [u0, v1 - t, foot - 0.5],
    [u0, v1 + 0.1, foot - 0.5],
    [u0, v1 + 0.1, foot + p],
    [u0, v1 - t, foot + p],
    face,
  )
  F.box(u2 - t, u2, v0 + 2.2, v1 + 0.1, top, top + p, face)
}

/** The colonnade along a porticus's front that faces the square outside (`Porticus.outward`). */
const outwardFront = (
  F: Frame,
  d: Porticus,
  o: Outward,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) => {
  const [v0, v1] = [l / 2 - o.depth, l / 2]
  const half = w / 2 + 0.9
  const floor = 0.4
  // The base: its footing course, its die of squared tufa, its crown.
  const T = PART.tufa
  F.box(-half - 0.3, half + 0.3, v0, v1 + 0.3, -F.deep, -o.fall + 0.45, T)
  F.box(-half, half, v0, v1, -o.fall + 0.45, floor - 0.35, T)
  F.box(-half - 0.25, half + 0.25, v0, v1 + 0.25, floor - 0.35, floor, face)
  const run = Frame.flight(o.fall + floor)
  F.steps(-o.flight / 2, o.flight / 2, v1, v1 + run, -o.fall, floor, '+v', face)
  for (const s of [-1, 1]) {
    const u = s * (o.flight / 2 + 0.45)
    F.box(u - 0.45, u + 0.45, v1, v1 + run, -F.deep, floor - 0.35, T)
    F.box(u - 0.55, u + 0.55, v1, v1 + run + 0.1, floor - 0.35, floor, face)
  }
  // The court's wall, open at its doorways, and the ends of the aisle.
  const { h, order } = d
  const D = Frame.diameter(h, order)
  const E = porticoEaves(h)
  const top = floor + h
  const [dw, dh] = [3, 5]
  let from = -half
  for (const u of [...o.doors].sort((a, b) => a - b)) {
    F.box(from, u - dw / 2, v0 - 0.9, v0, 0, top + E, shade)
    F.box(u - dw / 2, u + dw / 2, v0 - 0.9, v0, floor + dh, top + E, shade, shade, true)
    F.box(
      u - dw / 2 - 0.35,
      u + dw / 2 + 0.35,
      v0,
      v0 + 0.12,
      floor + dh,
      floor + dh + 0.5,
      face,
    )
    for (const s of [-1, 1]) {
      const c = u + s * (dw / 2 + 0.17)
      F.box(c - 0.17, c + 0.17, v0, v0 + 0.12, floor, floor + dh, face)
    }
    from = u + dw / 2
  }
  F.box(from, half, v0 - 0.9, v0, 0, top + E, shade)
  // The columns, with a bay in the middle, between piers at the corners.
  const cv = v1 - D * 0.95
  const span = 2 * half - D * 1.7
  let n = Math.round(span / o.spacing)
  if (n % 2 === 0) n++
  for (let k = 0; k <= n; k++) {
    const u = -span / 2 + (span * k) / n
    if (k === 0 || k === n) {
      F.box(u - D * 0.55, u + D * 0.55, cv - D * 0.55, cv + D * 0.55, floor, top, face)
    } else F.column(u, cv, D, floor, h, order, face)
  }
  for (const s of [-1, 1]) {
    const u = s * (half - 0.35)
    F.box(u - 0.35, u + 0.35, v0, cv, floor, top, shade)
  }
  const z = F.entablature(-half, half, v0 - 0.5, cv + D * 0.6, top, E, face, 0.2)
  F.roof(-half - 0.3, half + 0.3, v0 - 1.1, cv + D * 0.6 + 0.4, z, {
    along: 'u',
    tiles: C.roofTemple,
    gable: shade,
    pitch: 0.36,
    seed: 0.4,
    acroteria: false,
  })
}

/** Shallow niches down a porticus's flanks outside (`Porticus.niches`): the piers and bands that frame them. */
const flankNiches = (
  F: Frame,
  w: number,
  v0: number,
  v1: number,
  top: number,
  col: THREE.Color,
) => {
  for (const s of [-1, 1]) {
    const S = F.sub(s * (w / 2 + 0.9), (v0 + v1) / 2, (-s * Math.PI) / 2 + Math.PI)
    const half = (v1 - v0) / 2
    const n = Math.round((v1 - v0) / 7)
    S.box(-half, half, 0, 0.35, -S.deep, 1.4, col)
    S.box(-half, half, 0, 0.35, top * 0.62, top - 0.2, col)
    for (let k = 0; k <= n; k++) {
      const u = -half + 1 + ((2 * half - 2) * k) / n
      S.box(u - 1, u + 1, 0, 0.35, 1.4, top * 0.62, col)
    }
  }
}

/** The troop of horsemen in a porticus's court (`Porticus.horsemen`), its leader before them. */
const troop = (F: Frame, t: NonNullable<Porticus['horsemen']>, stone: THREE.Color) => {
  const S = F.sub(t.at[0], t.at[1], Math.PI)
  const [across, deep] = [t.h * 1.6, t.h * 2.2]
  const wide = Math.max(...t.rows) * across
  const long = t.rows.length * deep
  S.box(-wide / 2 - 0.4, wide / 2 + 0.4, -long / 2 - 0.4, long / 2 + 0.4, -0.4, 0.45, stone)
  S.box(-wide / 2, wide / 2, -long / 2, long / 2, 0.45, 0.7, stone)
  t.rows.forEach((n, i) => {
    for (let k = 0; k < n; k++) {
      const u = (k - (n - 1) / 2) * across
      // Each a little out of line, as men riding are.
      const v = long / 2 - deep * (i + 0.5) + (lag(i * 7 + k) - 0.5) * 0.5
      const Q = S.sub(u, v, (lag(i * 5 + k * 3) - 0.5) * 0.24)
      const lead = i === 0
      rider(
        Q,
        0.7,
        lead ? t.h * 1.12 : t.h,
        PART.bronze,
        lead || (i + k) % 2 ? 'pacing' : 'standing',
        !lead,
      )
    }
  })
}

const porticus: Build<Design & Porticus & Building> = (F0, d, w, l0, face, shade) => {
  // A front that faces out stands before the court, whose other sides run back from it.
  const o = d.outward
  if (o) outwardFront(F0, d, o, w, l0, face, shade)
  const F = o ? F0.sub(0, -o.depth / 2) : F0
  const l = o ? l0 - o.depth : l0
  // While it is being built (works.ts `PORTICUS_WORKS`): the colonnades' floors, then
  // the enclosure walls, the columns and entablature, the lean-to roofs, and the
  // court paved last; the shops rise with the walls, the gateway with the columns.
  const P = PORTICUS_WORKS
  const { W, stage } = staging(F, P)
  const court =
    d.paving === 'garden'
      ? PART.garden
      : d.paving === 'tufa'
        ? C.tufa
        : d.paving === 'marble'
          ? face
          : d.paving === 'earth'
            ? TRODDEN
            : C.travertine
  quadriporticus(F, w, l, {
    depth: d.depth,
    h: d.h,
    order: d.order,
    face,
    shade,
    court,
    sides: o
      ? [false, d.sides?.[1] ?? true, d.sides?.[2] ?? true, d.sides?.[3] ?? true]
      : d.sides,
    double: d.double,
    seed: 0.4,
    gap: d.gap,
    gate: d.propylon?.gate ?? d.gate?.w,
    raised: d.raised,
    door: d.door,
    flush: d.flush,
    hangings: d.hangings ? GOLD_CLOTH : undefined,
    stage: W
      ? (part, _i, z0, z1) =>
          part === 'court'
            ? stage(P.facing)
            : part === 'floor'
              ? stage(P.base, [z0, z1])
              : part === 'wall'
                ? stage(P.walls, [z0, z1])
                : part === 'colonnade'
                  ? stage(P.upper, [z0, z1])
                  : stage(P.roof, [z0, z1])
      : undefined,
  })
  if (d.shops) {
    const s = d.shops.depth
    const H = d.shops.h ?? porticoWall(d.h, d.depth)
    const edges: [number, number, number, number][] = [
      [-w / 2, w / 2, l / 2, l / 2 + s],
      [w / 2, w / 2 + s, -l / 2, l / 2],
      [-w / 2, w / 2, -l / 2 - s, -l / 2],
      [-w / 2 - s, -w / 2, -l / 2, l / 2],
    ]
    edges.forEach(([u0, u1, v0, v1], i) => {
      if (!d.shops!.sides[i]) return
      stage(P.walls, [0, H])
      F.box(u0, u1, v0, v1, -F.deep, H, shade, null)
      if (W) {
        stage(P.walls, [0, H], P.walls[1])
        ringBeds(F, [u0, u1, v0, v1], 0.8, 0, H, shade)
      }
      stage(P.roof, [H, H + ((Math.min(u1 - u0, v1 - v0) + 0.6) / 2) * 0.28 + 0.5])
      F.roof(u0 - 0.3, u1 + 0.3, v0 - 0.3, v1 + 0.3, H, {
        tiles: C.roofTemple,
        pitch: 0.28,
        seed: 0.7,
      })
    })
  }
  if (d.propylon) {
    const pw = d.propylon.w
    const S = F.sub(0, l / 2 - 1, 0)
    stage(P.base)
    S.box(-pw / 2, pw / 2, -1.5, 3.5, -S.deep, 0.6, face)
    const D = Frame.diameter(d.h * 1.15, d.order)
    const n = d.propylon.columns
    stage(P.upper, [0.6, 0.6 + d.h * 1.15 + 1.3])
    for (let k = 0; k < n; k++)
      S.column(
        -pw / 2 + D + ((pw - 2 * D) * k) / (n - 1),
        3.5 - D,
        D,
        0.6,
        d.h * 1.15,
        d.order,
        face,
      )
    const z = S.entablature(-pw / 2, pw / 2, -1.5, 3.5, 0.6 + d.h * 1.15, 1.3, face)
    stage(P.roof)
    S.roof(-pw / 2 - 0.3, pw / 2 + 0.3, -1.8, 3.8, z, {
      along: 'v',
      tiles: C.roofTemple,
      gable: face,
    })
  }
  if (d.ramp) climb(F, d, w, l, face)
  if (d.gate) {
    const { w: g, fall } = d.gate
    stage(P.facing)
    const v = l / 2 + 0.9
    F.steps(-g / 2 - 1, g / 2 + 1, v, v + Frame.flight(fall), -fall, 0.25, '+v', face)
  }
  // Where no portico stands along its back, the court's wall alone.
  if ((o || d.closed) && d.sides?.[2] === false) {
    F.box(
      -w / 2 - 0.9,
      w / 2 + 0.9,
      -l / 2 - 0.9,
      -l / 2,
      -F.deep,
      porticoWall(d.h, d.depth) - 0.14,
      shade,
    )
    F.box(
      -w / 2 - 1,
      w / 2 + 1,
      -l / 2 - 1,
      -l / 2 + 0.1,
      porticoWall(d.h, d.depth) - 0.14,
      porticoWall(d.h, d.depth) + 0.1,
      face,
    )
  }
  if (d.niches) flankNiches(F, w, -l / 2, l / 2, porticoWall(d.h, d.depth), shade)
  if (d.horsemen) troop(F, d.horsemen, C.travertine)
  if (d.voting) voting(F, d.voting)
  for (const s of d.statues ?? []) standing(F, s, 0.25, face)
  if (d.gallery) {
    stage(P.upper)
    galleryOf(
      F,
      d.gallery,
      d.h,
      d.order,
      // Clear of a portico along its left side.
      { u0: -w / 2 + (d.sides?.[3] ? d.depth + 0.6 : 0), u1: w / 2, v: l / 2 },
      face,
      0.62,
    )
  }
  if (d.beds) {
    stage(P.facing)
    planted(F, d, d.beds, w, l, face)
  }
  if (d.groves) {
    // Planted once the court is laid out.
    stage(P.facing)
    const { rows, spacing, kind } = d.groves
    const inner = [w / 2 - d.depth - 4, l / 2 - d.depth - 4]
    for (let i = 0; i < rows; i++) {
      const u = -inner[0] + (2 * inner[0] * (i + 0.5)) / rows
      for (let v = -inner[1] + spacing / 2; v < inner[1]; v += spacing)
        F.tree(u, v, kind === 'cypress' ? 2.2 : 3.4, kind === 'plane' ? 'oak' : kind)
    }
  }
  if (!W) return
  // The site: the court is the yard, the crane stands in it leaning over the back
  // colonnade, and the scaffold stands round the outside of the walls.
  const wallTop = porticoWall(d.h, d.depth)
  const sides = d.sides ?? [true, true, true, true]
  const inner: Rect = [-w / 2 + d.depth, w / 2 - d.depth, -l / 2 + d.depth, l / 2 - d.depth]
  site(
    F,
    {
      ground: [-w / 2 - 1.5, w / 2 + 1.5, -l / 2 - 1.5, l / 2 + 1.5],
      footings: [
        [-w / 2, w / 2, -l / 2, -l / 2 + 1.4],
        [-w / 2, w / 2, l / 2 - 1.4, l / 2],
        [-w / 2, -w / 2 + 1.4, -l / 2, l / 2],
        [w / 2 - 1.4, w / 2, -l / 2, l / 2],
      ],
      spoil: [0, 0],
      scaffolds: [
        {
          // Outside the walls of the sides with porticoes (front, right, back, left).
          faces: ringFaces([-w / 2, w / 2, -l / 2, l / 2], 1.2, [
            sides[1],
            sides[3],
            sides[0],
            sides[2],
          ]),
          z0: 0,
          top: wallTop + 1.2,
          share: [P.base[0], P.upper[1]],
          end: P.facing[0],
        },
      ],
      crane: {
        foot: [0, inner[2] + 7],
        spread: [1, 0],
        head: [0, -l / 2 + d.depth * 0.5, wallTop + 3],
      },
      yard: {
        at: [
          -Math.min(12, (inner[1] - inner[0]) / 2),
          Math.min(12, (inner[1] - inner[0]) / 2),
          2,
          10,
        ],
        drums: Frame.diameter(d.h, d.order),
        stone: face,
      },
      ruin: { at: inner, z: 0, flanks: [] },
    },
    W,
  )
}

/**
 * A theatre: the cavea a half-ring of seats rising from the orchestra to an outer
 * wall of arcaded storeys, a colonnade round its top; the stage building across the
 * diameter, as high as the cavea, its columned front towards the seats. Its front
 * (+v) is the side the stage is on. A temple may stand at the top of the seats, on
 * the axis (Pompey's of Venus Victrix).
 */
interface Theatre {
  /** The outer radius, the orchestra's, and the height of the outer wall. */
  radius: number
  orchestra: number
  h: number
  storeys: Storey[]
  /** The stage building's depth, and its height over the cavea's. */
  scaena: number
  /** How long the stage building is, where that is known; default nine tenths of the theatre's breadth. */
  stage?: number
  /** Doors in the back of the stage building, onto what lies behind it. */
  back?: boolean
  /** A Victory on the wall behind the stage. */
  victory?: boolean
  /**
   * A temple at the top of the seats, standing out `behind` the outer wall on a
   * substructure as wide as itself, its base `down` below the wall's top.
   */
  temple?: Temple & { size: [number, number]; behind?: number; down?: number }
}

const theatre: Build<Design & Theatre & Building> = (F, d, w, l, face, shade) => {
  void w
  const R = d.radius
  const cv = -l / 2 + R
  const S = F.sub(0, cv)
  // While it is being built (works.ts `THEATRE_WORKS`): the arcade storey by storey
  // on centering, the vaulted seating rising behind it with it and the stage
  // building beside them; then the portico and roofs at the top, the stage's marble
  // front, and the orchestra paved last; the temple over the seats in its own works.
  const T = THEATRE_WORKS
  const { W, stage } = staging(F, T)
  const H = d.storeys.reduce((s, st) => s + st.h, 0)
  const n = d.storeys.length
  const rising = W
    ? (i: number, z: number, top: number, centering: boolean) => {
        const own = part([T.base[0], T.upper[1]], i, n)
        const next = i + 1 < n ? part([T.base[0], T.upper[1]], i + 1, n) : T.roof
        stage(own, [z, top], centering ? (next[0] + next[1]) / 2 : undefined)
      }
    : undefined
  // The half-ring behind the orchestra is towards -v: angles π to 2π.
  const [a0, a1] = [Math.PI, Math.PI * 2]
  const gallery = 5
  S.arcadeArc(0, 0, R, a0, a1, gallery, 0, d.storeys, 6.2, face, rising)
  stage([T.base[0], T.roof[0]], [1.2, d.h - 3.5])
  S.cavea(0, 0, d.orchestra, R - gallery, 1.2, d.h - 3.5, a0, a1, C.seating, { bands: 2 })
  if (W) {
    // Under the seats, the radial walls their vaults spring from, rising with the
    // arcade as one structure; each a little under the seats' slope, so the seats
    // cover it once laid.
    stage([T.base[0], T.upper[1]], [0, d.h - 3.5])
    const [r0, r1] = [d.orchestra + 2, R - gallery]
    const slope = (r: number) =>
      1.2 + ((d.h - 4.7) * (r - d.orchestra)) / (R - gallery - d.orchestra)
    const nr = Math.round(((a1 - a0) * R) / 6.2)
    for (let k = 1; k < nr; k++) {
      const a = a0 + ((a1 - a0) * k) / nr
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const [nx, ny] = [-s * 0.6, c * 0.6]
      const P = (r: number, side: number, z: number) => [
        c * r + nx * side,
        s * r + ny * side,
        z,
      ]
      for (const side of [-1, 1])
        S.quad(
          P(r0, side, 0),
          P(r1, side, 0),
          P(r1, side, slope(r1)),
          P(r0, side, slope(r0)),
          SITE_COLOURS.core,
        )
      S.quad(
        P(r0, -1, slope(r0)),
        P(r1, -1, slope(r1)),
        P(r1, 1, slope(r1)),
        P(r0, 1, slope(r0)),
        SITE_COLOURS.core,
      )
    }
  }
  // The gallery's roof, the colonnade round the top of the seats and its roof.
  stage(T.roof, [d.h - 3.5, d.h + 2.3])
  S.ring(0, 0, R - gallery, R, d.h - 0.4, d.h, 48, face, face, a0, a1)
  const top = d.h
  for (let k = 0; k <= 40; k++) {
    const a = a0 + ((a1 - a0) * k) / 40
    S.column(
      Math.cos(a) * (R - gallery - 1),
      Math.sin(a) * (R - gallery - 1),
      0.7,
      d.h - 3.5,
      5,
      'corinthian',
      face,
    )
  }
  S.ring(
    0,
    0,
    R - gallery - 1.6,
    R - gallery + 0.2,
    top + 1.5,
    top + 2.3,
    48,
    face,
    C.roofTemple,
    a0,
    a1,
  )
  // The orchestra, paved, and the stage.
  stage(T.facing)
  S.drum(0, 0, d.orchestra, d.orchestra, -0.2, 0.3, 24, C.travertine, C.travertine, a0, a1)
  const platform = 7
  stage(T.base, [0, 1.5])
  S.box(-d.orchestra - 12, d.orchestra + 12, 0, platform, -S.deep, 1.5, face)
  // The stage building: its front of columns in storeys, and its roof sloping back.
  const sw = d.stage ? d.stage / 2 : R * 0.9
  const v0 = platform
  const v1 = platform + d.scaena
  const scaena: [number, number] = [T.base[0] + 0.07, T.upper[1]]
  stage(scaena, [0, top + 2])
  S.box(-sw, sw, v0, v1, -S.deep, top + 2, shade, null)
  if (W) {
    stage(scaena, [0, top + 2], scaena[1])
    ringBeds(S, [-sw, sw, v0, v1], 1.4, 0, top + 2, shade)
  }
  stage(T.finish, [1.5, top])
  const D = 1.1
  const nc = Math.round((2 * sw) / 4.2)
  for (const [z, h] of [
    [1.5, (top - 1.5) * 0.36],
    [1.5 + (top - 1.5) * 0.36, (top - 1.5) * 0.32],
    [1.5 + (top - 1.5) * 0.68, (top - 1.5) * 0.3],
  ] as const) {
    for (let k = 0; k <= nc; k++) {
      const u = -sw + 1 + ((2 * sw - 2) * k) / nc
      // None before the doors.
      if (d.back && z < 2 && [0, -0.42, 0.42].some((q) => Math.abs(u - q * sw) < 3.4))
        continue
      S.column(u, v0 - D, D * (h / 9), z, h - 0.8, 'corinthian', face)
    }
    S.box(-sw, sw, v0 - D * 1.6, v0, z + h - 0.8, z + h, face)
  }
  const ridge = top + 2 + (d.scaena / 2 + 1.5) * 0.18
  if (W) {
    stage(T.roof, null, T.finish[0])
    rafters(S, -sw - 0.4, sw + 0.4, v0 - 2.5, v1 + 0.4, top + 2, ridge, 'u')
  }
  stage(T.roof, [top + 2, ridge + 1])
  S.roof(-sw - 0.4, sw + 0.4, v0 - 2.5, v1 + 0.4, top + 2, {
    along: 'u',
    tiles: C.roofTemple,
    pitch: 0.18,
    gable: shade,
    seed: 0.33,
  })
  if (d.back) {
    // The actors' three doors in its front, each under a gable on a pair of columns.
    stage(T.finish, [1.5, top])
    // A flat leaf rather than a box, which would take a wall's joints.
    const leaf = (
      Q: Frame,
      a: number,
      b: number,
      v: number,
      z: number,
      z1: number,
      c: THREE.Color,
    ) => Q.quad([a, v, z], [b, v, z], [b, v, z1], [a, v, z1], c)
    const S0 = S.sub(0, v0, Math.PI)
    for (const [u, dw, dh] of [
      [0, 4, 7],
      [-sw * 0.42, 2.8, 5],
      [sw * 0.42, 2.8, 5],
    ]) {
      const f = v0 - 3.2
      const half = dw / 2 + 1.5
      S.box(u - half, u + half, f - 0.2, v0, 1.5, 2.1, face)
      for (const s of [-1, 1])
        S.column(u + s * (half - 0.5), f + 0.5, 0.8, 2.1, dh + 0.5, 'corinthian', face)
      const z = S.entablature(u - half, u + half, f, v0, dh + 2.6, 0.9, face)
      S.roof(u - half - 0.2, u + half + 0.2, f - 0.2, v0, z, {
        along: 'v',
        tiles: C.roofTemple,
        gable: face,
        pitch: 0.3,
      })
      leaf(S0, -u - dw / 2, -u + dw / 2, 0.06, 2.1, 2.1 + dh, PART.door)
    }
    // Its back: a string-course under each storey, flat piers, and three doors.
    stage(T.finish, [0, top])
    const S1 = S.sub(0, v1)
    const zs = [0.36, 0.68, 0.98].map((k) => 1.5 + (top - 1.5) * k)
    for (const z of zs) S1.box(-sw - 0.2, sw + 0.2, -0.5, 0.45, z - 0.7, z, face)
    const n = 10
    for (let k = 0; k <= n; k++) {
      const u = -sw + 0.8 + ((2 * sw - 1.6) * k) / n
      // The middle one stands on the great door's lintel.
      S1.box(u - 0.75, u + 0.75, -0.4, 0.25, k * 2 === n ? 10 : -S.deep, top, face)
    }
    for (const [u, dw, dh] of [
      [0, 5, 8.5],
      [-sw * 0.5 - 1, 3.4, 6],
      [sw * 0.5 + 1, 3.4, 6],
    ]) {
      const door = (
        a: number,
        b: number,
        z0: number,
        z1: number,
        v: number,
        c: THREE.Color,
      ) => S1.box(a, b, -0.4, v, z0, z1, c)
      door(u - dw / 2 - 0.7, u + dw / 2 + 0.7, 0, dh + 0.9, 0.35, face)
      leaf(S1, u - dw / 2, u + dw / 2, 0.4, 0, dh, PART.door)
      door(u - dw / 2 - 1, u + dw / 2 + 1, dh + 0.9, dh + 1.5, 0.7, face)
    }
    // Windows to its stairs and passages, in the storeys above.
    for (let k = 0; k < n; k++) {
      const u = -sw + 0.8 + ((2 * sw - 1.6) * (k + 0.5)) / n
      for (const z of [zs[0] + 3.4, zs[1] + 3])
        leaf(S1, u - 0.65, u + 0.65, 0.03, z, z + 2.6, PART.dark)
    }
  }
  if (d.victory) {
    stage(T.finish)
    victory(S.sub(0, v1 - 1.2), 0, 0, top + 2.2, 4, PART.gilt)
  }
  // The halls at either end of the stage.
  for (const s of [-1, 1]) {
    const u0 = s < 0 ? -R : sw
    const u1 = s < 0 ? -sw : R
    stage(scaena, [0, top * 0.72])
    hall(S, u0, u1, 0, v1, 0, top * 0.72, face, {
      roof: 'hip',
      roofing: (z) => stage(T.roof, [z, z + 4]),
    })
  }
  // A temple at the top of the seats, on the axis, facing the stage: built once the
  // seats under it are up, in its own works over the rest of the theatre's.
  if (d.temple) {
    const [tw, tl] = d.temple.size
    const behind = d.temple.behind ?? 2
    const Tf = S.sub(0, -R + tl / 2 - behind, 0, d.h - (d.temple.down ?? 4))
    if (d.temple.behind) {
      // What carries it: two walls out from the arcades and one across, half-columns
      // on them storey by storey in line with the arcades' own.
      const out = (z0: number, z1: number, k: number, c: THREE.Color) =>
        S.box(-hw - k, hw + k, -R - behind - k, -R + 6, z0, z1, c)
      const hw = tw / 2 + 0.5
      let z = 0
      for (const [i, st] of d.storeys.entries()) {
        const own = part([T.base[0], T.upper[1]], i, n)
        stage(own, [z, z + st.h])
        const zt = Math.min(z + st.h, d.h - (d.temple.down ?? 4))
        if (zt <= z + 2) break
        out(i ? z : -S.deep, zt, 0, face)
        const ent = Math.min(1.5, st.h * 0.13)
        // The top one, cut short by the temple's floor, is a plain attic.
        const whole = zt >= z + st.h
        out(zt - ent, zt - 0.4, 0.2, face)
        out(zt - 0.4, zt, 0.5, face)
        const D = Frame.diameter(st.h - ent, st.order ?? 'tuscan')
        const rows: [Frame, number, number][] = [
          [S.sub(0, -R - behind, 0), 2 * hw, 5],
          [S.sub(hw, -R - behind / 2, -Math.PI / 2), behind, 2],
          [S.sub(-hw, -R - behind / 2, Math.PI / 2), behind, 2],
        ]
        for (const [Q, len, bays] of whole ? rows : [])
          for (let k = 0; k <= bays; k++)
            Q.column(
              -len / 2 + D * 0.6 + ((len - D * 1.2) * k) / bays,
              0,
              D,
              z,
              zt - z - ent,
              st.order ?? 'tuscan',
              face,
              true,
            )
        z += st.h
      }
    }
    const b = F.b
    const whole = b.works
    b.works = whole?.within([T.roof[0], 1]) ?? null
    temple(Tf, d.temple, tw, tl, face, shade)
    b.works = whole
    whole?.follow(T)
  }
  if (!W) return
  site(
    S,
    {
      ground: [-R - 2, R + 2, 0, v1 + 2],
      groundArc: [0, 0, R + 2, a0, a1],
      // Under the outer arcade, the ring of radial walls and the seats' inner edge;
      // under the stage building.
      footings: [[-sw, sw, v0, v1]],
      footingRings: [
        [0, 0, R - gallery, R, a0, a1],
        [0, 0, R * 0.62 - 1.4, R * 0.62, a0, a1],
        [0, 0, d.orchestra, d.orchestra + 1.4, a0, a1],
      ],
      spoil: [R + 4, -R * 0.5],
      scaffolds: [
        {
          // Round the outer arcade as it goes up, and faced from it last.
          faces: arcFaces(0, 0, R + 1.2, a0, a1, 16, 1.15),
          z0: 0,
          top: H + 1.2,
          share: [T.base[0], T.upper[1]],
          end: T.facing[0],
        },
        {
          // Round the stage building's flanks and back.
          faces: ringFaces([-sw, sw, v0, v1], 1.2, [true, true, true, false]),
          z0: 0,
          top: top + 3.2,
          share: scaena,
          end: T.facing[0],
        },
      ],
      crane: {
        // Behind the curve, leaning in over the outer arcade.
        foot: [0, -(R + 6.4)],
        spread: [1, 0],
        head: [0, -(R - gallery / 2), H + 3],
      },
      yard: { at: [R + 2, R + 16, -8, 0], stone: face },
      ruin: { at: [-R / 2, R / 2, -R / 2, 0], z: 0, flanks: [] },
    },
    W,
  )
}

/**
 * A circus: the arena between stands on its two long sides and round its curved end
 * (+v), the starting gates across its other end (-v). As Caesar rebuilt the Circus
 * Maximus in 46 BCE (Dionysius 3.68): seats in three tiers, the lowest of stone and
 * the upper two of timber; at their foot a water channel, the euripus; outside them a
 * portico of shops with dwellings over it. The arena is sunk below the street outside.
 * Before Caesar, timber stands on props along parts of its sides, on the valley's
 * banks. Down the axis there was no continuous barrier in the Republic: the turning
 * posts, statues on columns, altars, and the lap counters.
 */
interface Circus {
  /** Half the arena's width and how far it lies under the street outside, metres. */
  arena: { half: number; depth: number }
  /** How deep the stands are, and the top of the seats and the outer arcade's height (0: none) over the street. */
  stands: number
  h: number
  arcade: number
  gates: number
  /** Whether seats run round the curved end (from Caesar's rebuilding); default true. */
  curve?: boolean
  /** Whether the lowest tier is of stone (from Caesar's rebuilding), the rest timber. */
  stone?: boolean
  euripus?: boolean
  dolphins?: boolean
  /** Whether part of its timber seats has burnt: those on the Aventine side and the curve. */
  burnt?: boolean
  /** How many sets of eggs count the laps. */
  eggs?: number
  /** How far apart the turning posts stand, metres. */
  metae: number
}

/**
 * The Circus's parts, metres. Its seats: the podium wall at the arena's edge, how high
 * and thick; the walkways between the tiers and the walls behind them; how far apart
 * the stairs stand and how wide; the ways in through those walls. The old timber
 * stands: their lengths a side and the gaps between them, their front, and their
 * props. The starting gates: the width they span, their arc's radius, how high their
 * front stands, how deep the stalls are. The dwellings over the shops.
 */
const CIRCUS = {
  podium: { h: 2.4, thick: 0.8 },
  walk: 1.4,
  wall: 1.9,
  tread: 0.82,
  stairs: { every: 17, w: 1.1 },
  door: { w: 1.3, h: 1.6 },
  old: { lengths: 5, gap: 12, front: 1.2, props: 4.2 },
  gates: { width: 75, radius: 90, h: 6.2, stall: 6 },
  euripus: { w: 2.96, down: 0.5, kerb: 0.45 },
  flats: 3,
}
/** The Circus's timber, weathered; its painted doors and bands; the water of its channel. */
const CIRCUS_WOOD = [
  new THREE.Color('#A08A6E'),
  new THREE.Color('#A98F70'),
  new THREE.Color('#978268'),
]
const CIRCUS_PAINT = new THREE.Color('#A67E6A')
const CIRCUS_WATER = new THREE.Color('#72847F')

/** The bed under the Circus's timber seats, laid bare and covered in ash by a fire. */
const CIRCUS_ASH = new THREE.Color('#6E655A')
/** The awning over the gods' box. */
const CIRCUS_AWNING = new THREE.Color('#B77B5C')

/** A point on the arena's edge, and the way out from it. */
interface Edge {
  p: Pt
  n: Pt
  /** How far along the edge it is, metres. */
  at: number
}

const circus: Build<Design & Circus> = (F, d, w, l, face, shade) => {
  const T = CIRCUS
  const R = w / 2
  const cv = l / 2 - d.size[0] / 2
  const gates = -l / 2
  const D = d.stands
  const inner = d.arena.half
  const A = -d.arena.depth
  const arcadeD = d.arcade > 0 ? 4 : 0
  const seatD = D - arcadeD
  const curved = d.curve !== false
  const start = gates + 18
  const mix = (c: THREE.Color, k: number) => c.clone().multiplyScalar(k)

  // The arena's edge in stretches, from the gates on the right round to the gates on
  // the left: every part of the stands is a strip a given way out from it.
  const side = (s: number, a: number, b: number): Edge[] => [
    { p: [s * inner, a], n: [s, 0], at: 0 },
    { p: [s * inner, b], n: [s, 0], at: Math.abs(b - a) },
  ]
  const turn = (sides: number): Edge[] =>
    Array.from({ length: sides + 1 }, (_, k) => {
      const a = (Math.PI * k) / sides
      return {
        p: [Math.cos(a) * inner, cv + Math.sin(a) * inner],
        n: [Math.cos(a), Math.sin(a)],
        at: a * inner,
      }
    })
  const whole: Edge[][] = [side(1, start, cv), turn(48), side(-1, cv, start)]
  const lengths = T.old.lengths
  const each = (cv - start - T.old.gap * (lengths - 1)) / lengths
  const pieces: Edge[][] = curved
    ? whole
    : [1, -1].flatMap((s) =>
        Array.from({ length: lengths }, (_, k) => {
          const a = start + k * (each + T.old.gap)
          return side(s, a, a + each)
        }),
      )
  const point = (e: Edge, x: number, z: number, ...skin: number[]) => [
    e.p[0] + e.n[0] * x,
    e.p[1] + e.n[1] * x,
    z,
    ...skin,
  ]
  /** A strip along `along`, from `xa` out at height `za` to `xb` out at `zb`. */
  const strip = (
    along: Edge[][],
    xa: number,
    za: number,
    xb: number,
    zb: number,
    col: THREE.Color,
  ) => {
    for (const e of along)
      for (let k = 0; k + 1 < e.length; k++)
        F.quad(
          point(e[k], xa, za),
          point(e[k + 1], xa, za),
          point(e[k + 1], xb, zb),
          point(e[k], xb, zb),
          col,
        )
  }
  /** A wall along `along` between xa and xb out, from z0 to z1. */
  const wall = (
    along: Edge[][],
    xa: number,
    xb: number,
    z0: number,
    z1: number,
    col: THREE.Color,
    top = col,
  ) => {
    strip(along, xa, z0, xa, z1, col)
    strip(along, xb, z0, xb, z1, col)
    strip(along, xa, z1, xb, z1, top)
    // Its ends.
    for (const e of along)
      for (const q of [e[0], e[e.length - 1]])
        F.quad(point(q, xa, z0), point(q, xb, z0), point(q, xb, z1), point(q, xa, z1), col)
  }
  /** Places every `every` metres along `along` (measured `x` out), each with its own edge. */
  const places = (along: Edge[][], every: number, x: number, phase = 0.5) => {
    const out: Edge[] = []
    for (const e of along) {
      const round = e.length > 2
      const k = round ? (inner + x) / inner : 1
      const L = e[e.length - 1].at * k
      const n = Math.max(1, Math.round(L / every))
      for (let i = 0; i < n; i++) {
        const t = (i + phase) / n
        if (round) {
          const a = Math.PI * t
          const c: Pt = [Math.cos(a), Math.sin(a)]
          out.push({ p: [c[0] * inner, cv + c[1] * inner], n: c, at: L * t })
        } else {
          const [a, b] = [e[0], e[1]]
          out.push({ p: [a.p[0], a.p[1] + (b.p[1] - a.p[1]) * t], n: a.n, at: L * t })
        }
      }
    }
    return out
  }
  /** A flat panel across the way out at `e`, `x` out, `half` as wide, from z0 to z1. */
  const panel = (
    e: Edge,
    x: number,
    half: number,
    z0: number,
    z1: number,
    col: THREE.Color,
  ) => {
    const [cu, cw] = [e.p[0] + e.n[0] * x, e.p[1] + e.n[1] * x]
    const [tu, tw] = [-e.n[1] * half, e.n[0] * half]
    F.quad(
      [cu - tu, cw - tw, z0],
      [cu + tu, cw + tw, z0],
      [cu + tu, cw + tw, z1],
      [cu - tu, cw - tw, z1],
      col,
    )
  }

  // The arena's sand, to the channel's kerb; before Caesar to the foot of the banks.
  const edge = d.euripus ? -T.euripus.w - T.euripus.kerb : curved ? 0 : 2
  F.quad(
    [-inner - edge, gates, A],
    [inner + edge, gates, A],
    [inner + edge, cv, A],
    [-inner - edge, cv, A],
    C.sand,
  )
  F.drum(0, cv, inner + edge, inner + edge, A - 0.1, A, 48, C.sand, C.sand, 0, Math.PI)
  // Where the bank is open the sand turns down steeply into it, so that they meet in a
  // clean line whatever the ground's own mesh.
  if (!curved) strip(whole, edge, A, edge + 1.5, A - 2, C.sand)
  if (d.euripus) {
    // The channel of water at the foot of the seats, ten feet wide, on three sides.
    const water = A - T.euripus.down
    strip(whole, -T.euripus.w, water, 0, water, CIRCUS_WATER)
    wall(whole, edge, -T.euripus.w, water, A + 0.2, C.travertine)
  }

  // The seats: rows of a riser and a tread climbing from the podium wall in tiers, a
  // walkway behind each and a wall up to the next with the ways in through it.
  const seat = (
    along: Edge[][],
    x0: number,
    z: number,
    rows: number,
    rise: number,
    tread: number,
    tone: (j: number) => THREE.Color,
  ) => {
    const stairs = places(along, T.stairs.every, x0, 0.5)
    for (let j = 0; j < rows; j++) {
      const [xa, xb] = [x0 + tread * j, x0 + tread * (j + 1)]
      const [za, zb] = [z + rise * j, z + rise * (j + 1)]
      const col = tone(j)
      strip(along, xa, za, xa, zb, mix(col, 0.84))
      strip(along, xa, zb, xb, zb, col)
      // The stairs up through the rows: worn paler, a step's height proud of each.
      const pale = mix(col, 1.13)
      for (const e of stairs) {
        const [tu, tw] = [-e.n[1] * T.stairs.w * 0.5, e.n[0] * T.stairs.w * 0.5]
        const [a, b] = [point(e, xa - 0.04, zb + 0.05), point(e, xb, zb + 0.05)]
        F.quad(
          [a[0] - tu, a[1] - tw, a[2]],
          [a[0] + tu, a[1] + tw, a[2]],
          [b[0] + tu, b[1] + tw, b[2]],
          [b[0] - tu, b[1] - tw, b[2]],
          pale,
        )
      }
    }
    return [x0 + tread * rows, z + rise * rows] as const
  }
  const wood = (j: number) => CIRCUS_WOOD[(j * 7) % CIRCUS_WOOD.length]
  const stone = () => C.seating
  if (curved) {
    const pod = T.podium
    wall(pieces, 0, pod.thick, A - 1.2, A + pod.h, C.travertine)
    const treads = seatD - pod.thick - T.walk * 2 - 0.5
    const rows = Math.round(treads / T.tread)
    const tread = treads / rows
    const rise = (d.h - A - pod.h - T.wall * 2) / rows
    const [r0, r1] = [Math.round(rows * 0.32), Math.round(rows * 0.34)]
    let [x, z] = [pod.thick, A + pod.h]
    const tiers = [
      { n: r0, tone: d.stone ? stone : wood },
      { n: r1, tone: wood },
      { n: rows - r0 - r1, tone: wood },
    ]
    // After a fire the timber tiers on one side and round the curve are gone, down to the
    // sloping bed that carried them, with the charred ends of their beams.
    const stood = d.burnt ? pieces.slice(2) : pieces
    const gone = d.burnt ? pieces.slice(0, 2) : []
    for (const [i, t] of tiers.entries()) {
      const [x0, z0] = [x, z]
      ;[x, z] = seat(i === 0 ? pieces : stood, x, z, t.n, rise, tread, t.tone)
      if (i > 0 && gone.length) {
        strip(gone, x0, z0 - 0.7, x, z - 0.7, CIRCUS_ASH)
        for (const e of places(gone, 3.1, x0)) {
          // How much of each beam is left.
          const k = Math.abs(Math.sin(e.p[0] * 12.9 + e.p[1] * 78.2) * 43758.5) % 1
          const at = (t: number, up: number, across: number) => {
            const q = point(e, x0 + (x - x0) * t, z0 + (z - z0) * t - 0.7 + up)
            return [q[0] - e.n[1] * across, q[1] + e.n[0] * across, q[2]]
          }
          const col = PART.dark
          const beam = [-0.16, 0.16]
          F.quad(
            at(0, 0.35, beam[0]),
            at(0, 0.35, beam[1]),
            at(k, 0.35, beam[1]),
            at(k, 0.35, beam[0]),
            col,
          )
          for (const s of beam)
            F.quad(at(0, 0, s), at(k, 0, s), at(k, 0.35, s), at(0, 0.35, s), col)
        }
      }
      if (i === tiers.length - 1) break
      // The walkway, and the wall behind it up to the next tier.
      const col = i === 0 && d.stone ? C.travertine : CIRCUS_WOOD[0]
      strip(pieces, x, z, x + T.walk, z, mix(col, 1.06))
      x += T.walk
      strip(pieces, x, z, x, z + T.wall, mix(col, 0.95))
      for (const e of places(pieces, T.stairs.every, x, 0))
        panel(e, x - 0.04, T.door.w / 2, z, z + T.door.h, PART.dark)
      z += T.wall
    }
    // The wall behind the topmost seats, down to the shops outside.
    wall(pieces, x, x + 0.5, -F.deep, z + 1.1, shade, face)
    // The stands' ends by the gates.
    for (const s of [-1, 1])
      F.quad(
        [s * inner, start, A - 1],
        [s * (inner + seatD), start, A - 1],
        [s * (inner + seatD), start, d.h + 1.1],
        [s * inner, start, A + pod.h],
        shade,
      )
  } else {
    // The old stands: timber on props, the few rows of stone at their front.
    const { front, props } = T.old
    strip(pieces, 0, A - 1, 0, A + front, C.seating)
    const rows = Math.round(seatD / T.tread)
    const rise = (d.h - A - front) / rows
    seat(pieces, 0, A + front, rows, rise, seatD / rows, (j) =>
      j < 3 ? C.seating : wood(j),
    )
    // The props at the back and the rail over them, and the ends' boarding.
    strip(pieces, seatD, d.h - 0.35, seatD, d.h + 0.05, mix(CIRCUS_WOOD[2], 0.9))
    strip(pieces, seatD, d.h + 0.8, seatD, d.h + 0.95, CIRCUS_WOOD[2])
    for (const e of places(pieces, props, seatD)) {
      const [u, v] = point(e, seatD - 0.12, 0)
      F.box(u - 0.13, u + 0.13, v - 0.13, v + 0.13, -2.5, d.h + 0.9, CIRCUS_WOOD[1])
      const [u1, v1] = point(e, seatD - 4, 0)
      const low = d.h - (rise * 4 * rows) / seatD
      F.box(u1 - 0.13, u1 + 0.13, v1 - 0.13, v1 + 0.13, -4, low, CIRCUS_WOOD[1], null)
    }
    for (const e of pieces)
      for (const q of e)
        F.tri(
          point(q, 0, A + front),
          point(q, seatD, A + front),
          point(q, seatD, d.h),
          CIRCUS_WOOD[2],
        )
  }

  if (d.arcade > 0) {
    // Outside, the portico of shops, and over it their keepers' dwellings under a roof
    // of tiles leaning on the stands.
    const out = R - inner
    const storeys: Storey[] = [{ h: d.arcade, order: 'tuscan', open: true }]
    const len = cv - start
    for (const s of [-1, 1])
      F.sub(s * R, (start + cv) / 2, s > 0 ? -Math.PI / 2 : Math.PI / 2).arcade(
        -len / 2,
        len / 2,
        0,
        arcadeD,
        0,
        storeys,
        5.8,
        face,
      )
    F.arcadeArc(0, cv, R, 0, Math.PI, arcadeD, 0, storeys, 5.8, face)
    const eave = d.arcade + T.flats
    strip(pieces, out - 0.1, d.arcade, out - 0.1, eave, face)
    for (const e of places(pieces, 2.9, out))
      if (Math.abs(Math.sin(e.p[0] * 12.9 + e.p[1] * 78.2) * 43758.5) % 1 > 0.18)
        panel(e, out - 0.06, 0.42, d.arcade + 0.95, d.arcade + 2.05, PART.dark)
    const run = arcadeD + 0.7
    const look = F.b.look
    F.b.look = SKIN.roof * 10 + 0.61 * 0.9
    let before = 0
    for (const e of pieces) {
      for (let k = 0; k + 1 < e.length; k++) {
        const [a, b] = [e[k], e[k + 1]]
        const g = e.length > 2 ? R / inner : 1
        const [s0, s1] = [before + a.at * g, before + b.at * g]
        F.skinQuad(
          point(a, out + 0.5, eave - 0.1, s0, run, run),
          point(b, out + 0.5, eave - 0.1, s1, run, run),
          point(b, out - arcadeD, eave + 1.3, s1, 0, run),
          point(a, out - arcadeD, eave + 1.3, s0, 0, run),
          C.roofTemple,
        )
      }
      before += e[e.length - 1].at
    }
    F.b.look = look
  }

  // The starting gates: arched stalls of tufa, open to the sky, on an arc about the
  // start of the course, their painted doors shut; a tower at each end, and over the
  // middle the box of the magistrate who gave the signal.
  const G = T.gates
  const theta = Math.asin(G.width / 2 / G.radius)
  const vc = gates + 8 + G.radius
  const chord = 2 * G.radius * Math.sin(theta / d.gates)
  const merlons = (S: Frame, u0: number, u1: number, v0: number, v1: number, z: number) => {
    const n = Math.max(2, Math.round((u1 - u0) / 1.7))
    for (let k = 0; k < n; k++) {
      const u = u0 + ((u1 - u0) * (k + 0.25)) / n
      S.box(u, u + (u1 - u0) / n / 2, v0, v1, z, z + 0.85, PART.tufa)
    }
  }
  for (let k = 0; k < d.gates; k++) {
    const a = -theta + (2 * theta * (k + 0.5)) / d.gates
    const S = F.sub(Math.sin(a) * G.radius, vc - Math.cos(a) * G.radius, Math.PI - a, A)
    const h = chord / 2
    S.arcade(
      -h,
      h,
      0,
      0.9,
      0,
      [{ h: G.h, order: 'tuscan', open: true, pier: 1.9 }],
      chord,
      PART.tufa,
      mix(PART.tufa, 0.8),
      undefined,
      0,
      PART.tufa,
      false,
    )
    merlons(S, -h, h, 0.1, 0.6, G.h)
    // Its pair of doors, a dark joint between them, and the bars across them.
    const half = h - 0.95
    for (const s of [-1, 1]) {
      const [u0, u1] = s < 0 ? [-half, -0.04] : [0.04, half]
      S.box(u0, u1, 0.45, 0.6, 0.1, 3.5, CIRCUS_PAINT)
      for (const z of [0.7, 2.7])
        S.box(u0 + 0.08, u1 - 0.08, 0.38, 0.45, z, z + 0.22, CIRCUS_WOOD[2])
    }
    // The stalls' walls, and the bar across the back.
    S.box(-h - 0.15, -h + 0.15, 0.9, G.stall, -1, 2.8, CIRCUS_WOOD[0])
    if (k === d.gates - 1) S.box(h - 0.15, h + 0.15, 0.9, G.stall, -1, 2.8, CIRCUS_WOOD[0])
    S.box(-h, h, G.stall - 0.2, G.stall, 1, 1.25, CIRCUS_WOOD[1])
  }
  const box = F.sub(0, gates + 4.6, 0, A)
  const [bu, bv] = [4.6, 3.1]
  box.box(-bu, bu, -bv, bv, G.h, G.h + 0.5, C.travertine, C.travertine, true)
  for (const u of [-bu + 0.5, -bu / 3 + 0.17, bu / 3 - 0.17, bu - 0.5])
    for (const v of [-bv + 0.5, bv - 0.5]) {
      box.column(u, v, 0.42, G.h + 0.5, 3.4, 'tuscan', face)
      if (v < 0) box.box(u - 0.25, u + 0.25, v - 0.25, v + 0.25, -1, G.h, PART.tufa)
    }
  box.box(-bu + 0.3, bu - 0.3, bv - 0.35, bv - 0.2, G.h + 0.5, G.h + 1.4, face)
  box.entablature(-bu + 0.2, bu - 0.2, -bv + 0.2, bv - 0.2, G.h + 3.9, 0.7, face)
  box.roof(-bu, bu, -bv, bv, G.h + 4.6, {
    along: 'v',
    tiles: C.roofTemple,
    gable: face,
    pitch: 0.3,
  })
  for (const s of [-1, 1]) {
    // A tower between the last stall and the stands.
    const [u0, u1] = s < 0 ? [-inner - 6, -G.width / 2] : [G.width / 2, inner + 6]
    const [v0, v1] = [gates + 3, start]
    const top = 6.5
    F.box(u0, u1, v0, v1, -F.deep, top, PART.tufa)
    F.box(u0 - 0.2, u1 + 0.2, v0 - 0.2, v1 + 0.2, top - 0.7, top - 0.3, PART.tufaGrey)
    for (const v of [v0, v1 - 0.5]) merlons(F, u0, u1, v, v + 0.5, top)
    for (const u of [u0, u1]) {
      const S = F.sub(u, (v0 + v1) / 2, Math.PI / 2)
      const half = (v1 - v0) / 2
      merlons(S, -half, half, u === u0 ? 0 : -0.5, u === u0 ? 0.5 : 0, top)
    }
    // Its door from the arena and the windows over it.
    const u = s * (G.width / 2 + 3.6)
    F.box(u - 1.1, u + 1.1, v1, v1 + 0.06, A, A + 3.2, CIRCUS_PAINT)
    for (const z of [1, 3.6]) F.box(u - 0.4, u + 0.4, v1, v1 + 0.05, z, z + 1.2, PART.dark)
    for (const z of [1.4, 3.6])
      for (const t of [-0.28, 0.28])
        F.box(
          (u0 + u1) / 2 + t * (u1 - u0) - 0.4,
          (u0 + u1) / 2 + t * (u1 - u0) + 0.4,
          v0 - 0.05,
          v0,
          z,
          z + 1.2,
          PART.dark,
        )
  }

  // Down the axis, on the sand: the turning posts, and what stood between them.
  const S = F.sub(0, 0, 0, A)
  const middle = (gates + 8 + cv) / 2
  const [m0, m1] = [middle - d.metae / 2, middle + d.metae / 2]
  meta(S, m0, -1)
  meta(S, m1, 1)
  const along = (t: number) => m0 + (m1 - m0) * t
  if (d.eggs) lapCounter(S, m0 + 14, 'eggs', face)
  if ((d.eggs ?? 0) > 1) lapCounter(S, along(0.8), 'eggs', face)
  if (d.dolphins) lapCounter(S, along(0.7), 'dolphins', face)
  // Seia, Segesta and the goddess not named indoors, three altars before them; and the
  // two statues of Pollentia, one gilded.
  const statue = (v: number, h: number, col: THREE.Color, held: 'plain' | 'wreath') => {
    S.box(-0.85, 0.85, v - 0.85, v + 0.85, -0.6, 1, face)
    S.box(-0.95, 0.95, v - 0.95, v + 0.95, 1, 1.15, face)
    S.column(0, v, 0.72, 1.15, h, 'corinthian', face)
    draped(S, 0, v, 1.15 + h, 2.9, col, held)
  }
  for (const [k, held] of (['plain', 'wreath', 'plain'] as const).entries()) {
    const v = along(0.5) + (k - 1) * 9
    statue(v, 6.4, PART.bronze, held)
    S.box(3.2, 4.4, v - 0.7, v + 0.7, -0.6, 0.25, C.travertine)
    S.box(3.32, 4.28, v - 0.58, v + 0.58, 0.25, 1.05, C.travertine)
    S.box(3.2, 4.4, v - 0.7, v + 0.7, 1.05, 1.25, C.travertine)
  }
  statue(along(0.24), 5.2, PART.gilt, 'wreath')
  statue(along(0.31), 5.2, PART.bronze, 'wreath')
  // Consus's altar lies under the ground by the turning post: only its cover shows.
  S.drum(0, m1 - 9, 2, 2, -0.6, 0.2, 16, PART.tufaGrey, PART.earth)
  // The shrine of Murcia, a myrtle by it, on the Aventine side of the course.
  const M = S.sub(inner - 9, m1 - 4, -Math.PI / 2)
  M.box(-1.7, 1.7, -2.1, 2.1, -0.6, 0.5, PART.tufa)
  M.box(-1.35, 1.35, -1.8, 0.7, 0.5, 3, face)
  M.box(-0.45, 0.45, 0.7, 0.75, 0.5, 2.4, PART.door)
  for (const u of [-1.15, 1.15]) M.column(u, 1.6, 0.34, 0.5, 2.5, 'tuscan', face)
  M.roof(-1.7, 1.7, -2, 2.1, 3, {
    along: 'v',
    tiles: C.roofTemple,
    gable: face,
    pitch: 0.32,
    acroteria: false,
  })
  M.tree(3.4, -0.6, 1.2, 'oak')

  // The gods' box in the seats on the Palatine side: a platform of timber, an awning
  // over it.
  const pv = curved ? along(0.5) : start + 2.5 * each + 2 * T.old.gap
  const P = F.sub(-inner - 6.4, pv, Math.PI / 2, 0)
  const floor = curved ? A + 5.6 : A + 4.2
  P.box(-6, 6, -3.4, 3.4, floor - 3.5, floor, CIRCUS_WOOD[1])
  P.box(-6, 6, 3.2, 3.4, floor, floor + 0.9, CIRCUS_WOOD[0])
  for (const u of [-5.8, -1.95, 1.95, 5.8])
    for (const v of [-3.1, 3.1])
      P.box(u - 0.12, u + 0.12, v - 0.12, v + 0.12, floor, floor + 4 - v * 0.12, PART.wood)
  P.quad(
    [-6.3, -3.6, floor + 4.45],
    [6.3, -3.6, floor + 4.45],
    [6.3, 3.9, floor + 3.55],
    [-6.3, 3.9, floor + 3.55],
    CIRCUS_AWNING,
  )
  P.quad(
    [-6.3, 3.9, floor + 3.1],
    [6.3, 3.9, floor + 3.1],
    [6.3, 3.9, floor + 3.55],
    [-6.3, 3.9, floor + 3.55],
    mix(CIRCUS_AWNING, 0.88),
  )
}

/**
 * A turning post: a plinth round towards the chariots (`way`, along v), and on it three
 * tall cones of wood in bands, each ending in an egg, as on a terracotta relief of
 * about 45–70 CE (British Museum 1805,0703.337).
 */
function meta(F: Frame, v: number, way: number) {
  const [a0, a1] = way > 0 ? [0, Math.PI] : [Math.PI, Math.PI * 2]
  F.drum(0, v, 3.3, 3.3, -0.6, 1.5, 16, PART.tufa, PART.tufa, a0, a1)
  F.drum(0, v, 3.5, 3.5, 1.5, 1.75, 16, PART.tufa, PART.tufa, a0, a1)
  for (const [u, dv] of [
    [-1.75, 0.95],
    [0, 1.9],
    [1.75, 0.95],
  ]) {
    const at = v + dv * way
    F.box(u - 0.72, u + 0.72, at - 0.72, at + 0.72, 1.75, 2.35, PART.tufa)
    const [z0, z1, r0, r1] = [2.35, 7.6, 0.62, 0.3]
    const r = (t: number) => r0 + (r1 - r0) * t
    const n = 6
    for (let k = 0; k < n; k++) {
      const [t0, t1] = [k / n, (k + 1) / n]
      const z = (t: number) => z0 + (z1 - z0) * t
      const col = k % 2 ? CIRCUS_WOOD[1] : CIRCUS_PAINT
      F.drum(u, at, r(t0), r(t1), z(t0), z(t1) - 0.12, 10, col, null)
      F.drum(u, at, r(t1) + 0.07, r(t1) + 0.07, z(t1) - 0.12, z(t1), 10, PART.wood)
    }
    egg(F, u, at, z1, 0.3, 0.72, CIRCUS_WOOD[1])
  }
}

/** An egg standing on its broad end at (u, v, z), `r` in radius and `h` high. */
function egg(
  F: Frame,
  u: number,
  v: number,
  z: number,
  r: number,
  h: number,
  col: THREE.Color,
) {
  const rings: Pt[] = [
    [0.55, 0],
    [0.95, 0.2],
    [1, 0.42],
    [0.8, 0.7],
    [0.42, 0.92],
    [0.05, 1],
  ]
  for (let k = 0; k + 1 < rings.length; k++)
    F.drum(
      u,
      v,
      rings[k][0] * r,
      rings[k + 1][0] * r,
      z + rings[k][1] * h,
      z + rings[k + 1][1] * h,
      8,
      col,
      null,
    )
}

/**
 * The seven eggs, or seven dolphins, that counted a race's laps: in a row along the
 * axis on a beam, over two piers (the eggs, as on a painted terracotta relief in the
 * Museo Nazionale Romano, 62660) or four columns.
 */
function lapCounter(F: Frame, v: number, kind: 'eggs' | 'dolphins', face: THREE.Color) {
  const half = 3.9
  F.box(-1.1, 1.1, v - half - 0.4, v + half + 0.4, -0.6, 0.5, face)
  if (kind === 'eggs')
    for (const s of [-1, 1]) {
      const at = v + s * (half - 0.55)
      F.box(-0.5, 0.5, at - 0.5, at + 0.5, 0.5, 4.9, face)
      F.box(-0.62, 0.62, at - 0.62, at + 0.62, 4.9, 5.2, face)
    }
  else
    for (const s of [-1, 1])
      for (const u of [-0.55, 0.55])
        F.column(u, v + s * (half - 0.4), 0.48, 0.5, 4.7, 'corinthian', face)
  const top = F.entablature(-0.6, 0.6, v - half, v + half, 5.2, 0.8, face, 0.2)
  for (let k = 0; k < 7; k++) {
    const at = v - half + 0.45 + ((2 * half - 0.9) * k) / 6
    if (kind === 'eggs') egg(F, 0, at, top, 0.45, 1.05, C.travertine)
    else dolphin(F.sub(0, at, Math.PI / 2), top, 1.5, PART.bronze)
  }
}

/** A dolphin diving, `h` high from its snout at z, its back arched and its tail in the air. */
function dolphin(F: Frame, z: number, h: number, col: THREE.Color) {
  // Along its body, snout to tail: how far forward and up, and its thickness.
  const spine: [number, number, number][] = [
    [0.5, 0.06, 0.035],
    [0.42, 0.09, 0.09],
    [0.27, 0.17, 0.155],
    [0.08, 0.3, 0.17],
    [-0.08, 0.48, 0.13],
    [-0.13, 0.68, 0.08],
    [-0.08, 0.86, 0.045],
  ]
  const N = 7
  const rings = spine.map(([y, up, r], k) => {
    const [a, b] = [spine[Math.max(0, k - 1)], spine[Math.min(spine.length - 1, k + 1)]]
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    // Across the body in its own plane.
    const [ny, nz] = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]
    return Array.from({ length: N }, (_, i) => {
      const t = (2 * Math.PI * i) / N
      return [
        Math.cos(t) * r * 0.8 * h,
        (y + ny * Math.sin(t) * r) * h,
        z + (up + nz * Math.sin(t) * r) * h,
      ]
    })
  })
  for (let k = 0; k + 1 < rings.length; k++)
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N
      F.quad(rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i], col)
    }
  for (let i = 1; i + 1 < N; i++) F.tri(rings[0][0], rings[0][i], rings[0][i + 1], col)
  const at = (u: number, y: number, up: number) => [u * h, y * h, z + up * h]
  // The flukes, the fin on its back and the two at its sides.
  for (const s of [-1, 1]) {
    F.tri(at(0, -0.09, 0.84), at(s * 0.24, 0.02, 1.02), at(0, -0.02, 0.95), col)
    F.tri(at(s * 0.1, 0.2, 0.18), at(s * 0.3, 0.05, 0.08), at(s * 0.1, 0.08, 0.24), col)
  }
  F.tri(at(0, 0.12, 0.45), at(0, 0.02, 0.68), at(0, -0.02, 0.52), col)
}

/**
 * A great round tomb: a drum faced in stone, and above it a mound of earth planted
 * with evergreens, rising in terraces to a core that carries a statue. Inside, ring
 * walls one within another hold the earth: while it is being built they are what
 * shows.
 */
interface Mausoleum {
  /** The drum's height, and the heights and radii of the terraces above it. */
  drum: number
  terraces: [number, number][]
  statue?: number
  entrance?: number
}

const mausoleum: Build<Design & Mausoleum> = (F, d, w, _l, face) => {
  const R = w / 2
  F.drum(0, 0, R + 0.4, R + 0.4, -F.deep, 0.8, 40, face, null)
  F.drum(0, 0, R, R, 0.8, d.drum - 0.8, 40, face, null)
  F.ring(0, 0, R - 2.5, R + 0.4, d.drum - 0.8, d.drum, 40, face, face)
  // The mound's surface: from the drum's top at its rim up the terraces to the core.
  const pts: [number, number][] = [
    [R - 2.5, d.drum],
    ...d.terraces.map(([z, r]) => [r, z] as [number, number]),
  ]
  const surface = (r: number) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [[ra, za], [rb, zb]] = [pts[i], pts[i + 1]]
      if (r <= ra && r >= rb) return za + ((zb - za) * (ra - r)) / (ra - rb)
    }
    return pts[pts.length - 1][1]
  }
  // The ring walls inside, just under the earth, in reticulate.
  for (const k of [0.8, 0.62, 0.44, 0.27]) {
    const r = R * k
    F.ring(0, 0, r - 1.2, r, 0, surface(r) - 0.6, 36, PART.tufaGrey, PART.tufaGrey)
  }
  let [z, r] = [d.drum, R - 2.5]
  for (const [hz, rr] of d.terraces) {
    F.drum(0, 0, r, rr, z, hz, 36, PART.earth, PART.earth)
    const trees = Math.round((2 * Math.PI * (r + rr)) / 2 / 5)
    for (let k = 0; k < trees; k++) {
      const a = (k / trees) * Math.PI * 2 + z
      const rt = (r + rr) / 2
      F.tree(
        Math.cos(a) * rt,
        Math.sin(a) * rt,
        2.4 + (k % 3) * 0.4,
        k % 2 ? 'cypress' : 'oak',
        surface(rt),
      )
    }
    ;[z, r] = [hz, rr]
  }
  // The core, faced like the drum, with the statue on it.
  F.drum(0, 0, r, r, z - 1, z + 3, 24, face)
  if (d.statue) {
    F.box(-1.5, 1.5, -1.5, 1.5, z + 3, z + 5, face)
    togatus(F, 0, 0, z + 5, d.statue, PART.bronze)
  }
  if (d.entrance) {
    F.quad(
      [-d.entrance / 2, R + 0.45, 0.8],
      [d.entrance / 2, R + 0.45, 0.8],
      [d.entrance / 2, R + 0.45, 0.8 + d.entrance * 1.6],
      [-d.entrance / 2, R + 0.45, 0.8 + d.entrance * 1.6],
      PART.door,
    )
  }
}

/**
 * A bridge along its length (v, from bank to bank), `w` wide, built as its sources give
 * it (pipeline bridges.ts): arches of the given spans springing from piers with
 * pointed cutwaters, a small flood arch through a pier where it had one, abutments to
 * its full length, and the deck its design sets — clearing its arches, coming down on
 * ramps to its banks and running on as its approaches. The river and the ground are
 * fitted to it, not it to them. A timber bridge (the Sublicius) is another thing
 * (`timberBridge`).
 */
interface Bridge {
  /** The arches' spans, bank to bank, metres; and the piers' widths between them. */
  spans: number[]
  piers: number[]
  /** How high each arch rises for its span: a half for a semicircle, less for a flattened one. */
  rise?: number
  /** A flood arch through each pier, of this span. */
  flood?: number
  /** A timber bridge on trestles of piles (`timberBridge`). */
  timber?: boolean
  /** Faced in travertine, its piers and the undersides of its arches in grey peperino. */
  dressed?: boolean
  /** Its parapet of bronze rails between posts with four-faced heads, not a wall. */
  herms?: boolean
  /** Pilasters framing its flood arch. */
  pilasters?: boolean
  /** Its builder's name cut over its arches, on both faces. */
  text?: boolean
  /** The water's surface over its ground, metres (from the model). */
  water?: number
  /**
   * Its deck over its ground every metre along it from `from` (this frame's u), and
   * where its ramps come down to its banks; and each arch's springing (from the model).
   */
  deck?: { from: number; z: number[]; ramps: [number, number] }
  springs?: number[]
}

/** How low its parapets come down towards the foot of each ramp, and over how many metres. */
const PARAPET_FOOT = { h: 0.5, over: 3 }

/**
 * A bridge's parts, metres: the band of its faces between the arches' crowns and the
 * deck; its parapet's height and thickness; the string course along its faces at the
 * deck, how deep and how far it stands out; the ring of voussoirs round each arch, how
 * deep and how far it stands out; how high the hood over each cutwater rises to the
 * pier's face; how far under its deck its walls run down into the made ground, and how
 * far from the river they run down to the water instead, its strand being level with it.
 */
const BRIDGE = {
  fascia: 1.2,
  parapet: 1.1,
  parapetThick: 0.35,
  string: 0.3,
  stringOut: 0.22,
  ring: 0.7,
  ringOut: 0.08,
  hood: 1.4,
  footing: 4,
  strand: 20,
}
/**
 * A parapet of rails and posts, metres: how far apart its posts stand, their width and
 * height, the heads on them, the kerb between them and the rails' thickness.
 */
const HERMS = { every: 3.2, post: 0.42, h: 1.15, head: 0.17, kerb: 0.22, rail: 0.07 }
/**
 * The timber bridge's carpentry, metres. Its piles' section, their pairs, slope and
 * cross-beams follow the one Roman timber bridge described by its builder (Caesar,
 * Gallic War 4.17: piles a foot and a half thick in pairs two feet apart, sloping with
 * and against the stream, beams two feet thick between them); its footings' and rails'
 * sizes, how far its planks run onto the bank (`landing`) and its ramps' kerbs are guesses.
 */
const TIMBER = {
  pile: 0.44,
  pair: 0.6,
  splay: 1.5,
  beam: 0.55,
  string: 0.34,
  plank: 0.14,
  rail: 1.05,
  landing: 1.5,
  kerb: 0.35,
  kerbWide: 0.4,
  footing: { wide: 2.6, over: 1.1, point: 2 },
}

/**
 * How a bridge's approach ends, metres: its surface runs on this far past its end, down
 * this far into the ground. Seen from far off the ground is laid 1 m low (`under`,
 * shading.ts), so it goes deeper than that; it is short, or it would show as a flap.
 */
const TOE = { run: 1.6, down: 1.2 }

/** The end of an approach (`TOE`) from `u` out, `s` its way, `h` its half-width. */
function toe(S: Frame, u: number, s: number, h: number, z: number, c: THREE.Color) {
  const [q, y] = [u + s * TOE.run, z - TOE.down]
  S.quad([u, -h, z], [q, -h, y], [q, h, y], [u, h, z], c)
}

/**
 * The timber bridge: trestles on low footings of masonry in the stream, each two pairs
 * of piles leaning in to a cross-beam, a tie and braces between them; long beams from
 * trestle to trestle, propped near their ends; a deck of planks; and a post and rail
 * either side. On its banks its planks give onto a ramp of earth held by masonry.
 */
function timberBridge(
  S: Frame,
  d: Bridge,
  w: number,
  wl: number,
  T: number,
  deck: (u: number) => number,
  [uA, uB]: Pt,
) {
  const [wood, pale, stone] = [PART.timber, PART.wood, C.tufa]
  const K = TIMBER
  const n = d.spans.length
  const h = w / 2
  // The planks across it, a pace of them in one tone and the next in another, so they
  // read; and its edges.
  const worn = [pale.clone().lerp(C.paving, 0.18), pale.clone().lerp(wood, 0.25)]
  const [pA, pB] = [-T / 2 - K.landing, T / 2 + K.landing]
  const count = Math.round(pB - pA)
  for (let k = 0; k < count; k++) {
    const [a, b] = [pA + ((pB - pA) * k) / count, pA + ((pB - pA) * (k + 1)) / count]
    const [za, zb] = [deck(a), deck(b)]
    S.quad([a, -h, za], [b, -h, zb], [b, h, zb], [a, h, za], worn[k % 2])
    for (const v of [-h, h])
      S.quad([a, v, za - K.plank], [b, v, zb - K.plank], [b, v, zb], [a, v, za], wood)
    S.quad(
      [a, -h, za - K.plank],
      [b, -h, zb - K.plank],
      [b, h, zb - K.plank],
      [a, h, za - K.plank],
      wood,
    )
  }
  // The ramps past its ends: earth between walls that run down into the banks and stand
  // a kerb's height over it.
  for (const [a, b] of [
    [uA, -T / 2],
    [T / 2, uB],
  ]) {
    const m = Math.max(1, Math.ceil((b - a) / 2))
    for (let k = 0; k < m; k++) {
      const [p, q] = [a + ((b - a) * k) / m, a + ((b - a) * (k + 1)) / m]
      const [zp, zq] = [deck(p) - K.plank, deck(q) - K.plank]
      S.quad([p, -h, zp], [q, -h, zq], [q, h, zq], [p, h, zp], C.bankTop)
      // No kerb under the planks, nor on the level where the way comes in.
      const kerb = (u: number) =>
        u < pA || u > pB
          ? K.kerb * Math.min(1, Math.max(0, deck(u) - deck(u < 0 ? uA : uB)))
          : 0
      const [tp, tq] = [zp + kerb(p), zq + kerb(q)]
      for (const s of [-1, 1]) {
        const [v, i] = [s * h, s * (h - K.kerbWide)]
        S.quad([p, v, wl - 4], [q, v, wl - 4], [q, v, tq], [p, v, tp], stone)
        S.quad([p, i, zp], [q, i, zq], [q, i, tq], [p, i, tp], stone)
        S.quad([p, v, tp], [q, v, tq], [q, i, tq], [p, i, tp], stone)
      }
    }
    for (const u of [a, b])
      S.quad(
        [u, -h + 0.15, wl - 4],
        [u, h - 0.15, wl - 4],
        [u, h - 0.15, deck(u) - K.plank],
        [u, -h + 0.15, deck(u) - K.plank],
        stone,
      )
  }
  toe(S, uA, -1, h, deck(uA) - K.plank, C.bankTop)
  toe(S, uB, 1, h, deck(uB) - K.plank, C.bankTop)
  const at = (j: number) => -T / 2 + (T * j) / n
  // Under the planks the long beams, under those the cross-beam.
  const strung = (u: number) => deck(u) - K.plank - K.string / 2
  const capped = (u: number) => strung(u) - K.string / 2 - K.beam / 2
  for (let j = 0; j <= n; j++) {
    const u = at(j)
    const top = capped(u)
    const bank = j === 0 || j === n
    const foot = wl + 0.8
    if (!bank) {
      const [a, o] = [K.footing.wide / 2, h + K.splay + K.footing.over]
      S.prism(
        [
          [u - a, -o],
          [u, -o - K.footing.point],
          [u + a, -o],
          [u + a, o],
          [u, o + K.footing.point],
          [u - a, o],
        ],
        wl - 3,
        foot,
        stone,
        stone.clone().lerp(C.paving, 0.4),
      )
      const lean = (z: number) => h - 0.35 + K.splay * ((top - z) / (top - foot))
      for (const s of [-1, 1])
        for (const e of [-1, 1])
          beam(
            S,
            [u + (e * K.pair) / 2, s * lean(foot), foot],
            [u + (e * K.pair) / 2, s * lean(top), top],
            K.pile,
            wood,
          )
      const [low, high] = [foot + (top - foot) * 0.12, top - 0.35]
      const tie = foot + (top - foot) * 0.5
      beam(S, [u, -lean(tie) - 0.5, tie], [u, lean(tie) + 0.5, tie], 0.32, wood)
      for (const s of [-1, 1])
        beam(
          S,
          [u + s * 0.12, -s * lean(low), low],
          [u + s * 0.12, s * lean(high), high],
          0.24,
          pale,
        )
    }
    beam(S, [u, -h - 0.6, top], [u, h + 0.6, top], K.beam, wood)
    if (j === n) continue
    // The long beams of this bay, and the props under the outer two.
    const q = at(j + 1)
    const m = (u + q) / 2
    for (const v of [-h + 0.35, -h / 3, h / 3, h - 0.35])
      for (const [a, b] of [
        [u, m],
        [m, q],
      ])
        beam(S, [a, v, strung(a)], [b, v, strung(b)], K.string, wood)
    for (const v of [-h + 0.35, h - 0.35])
      for (const [a, s] of [
        [u, 1],
        [q, -1],
      ])
        if (Math.abs(a) < T / 2 - 1)
          beam(
            S,
            [a + s * 0.3, v * 1.06, capped(a) - 1.5],
            [a + s * 2.6, v, strung(a + s * 2.6) - 0.1],
            0.22,
            pale,
          )
  }
  const [rA, rB] = [pA, pB]
  const posts = Math.round((rB - rA) / 2.75)
  for (const v of [-h + 0.12, h - 0.12])
    for (let k = 0; k <= posts; k++) {
      const u = rA + ((rB - rA) * k) / posts
      beam(S, [u, v, deck(u)], [u, v, deck(u) + K.rail + 0.08], 0.16, wood)
      if (k === posts) continue
      const q = rA + ((rB - rA) * (k + 1)) / posts
      for (const z of [K.rail * 0.5, K.rail])
        beam(S, [u, v, deck(u) + z], [q, v, deck(q) + z], 0.11, pale)
    }
}

const bridge: Build<Design & Bridge> = (F, d, w, l, face) => {
  const wl = d.water ?? 2
  // Along the bridge in a frame turned so its u runs from bank to bank.
  const S = F.sub(0, 0, Math.PI / 2)
  const wall = face
  // Its copings, string courses and arch rings: the face's stone, a shade lighter.
  const trim = face.clone().lerp(C.paving, 0.45)
  const deckCol = C.paving
  // The undersides of its arches: grey where it was faced, its own stone where not.
  const soffit = d.dressed ? C.peperino : face.clone().lerp(PART.dark, 0.3)
  // Its arches and piers at their sourced size, centred, its abutments out to its
  // length; its deck as the model set it from its design, or level where it set none.
  const T = d.spans.reduce((s, x) => s + x, 0) + d.piers.reduce((s, x) => s + x, 0)
  const rise = d.rise ?? 0.5
  const flat = wl + 8
  const profile = d.deck ?? {
    from: -l / 2,
    z: [flat, flat],
    ramps: [-l / 2, l / 2] as [number, number],
  }
  const deck = (u: number) => {
    const { from, z } = profile
    const f = Math.min(z.length - 1, Math.max(0, u - from))
    const i = Math.min(z.length - 2, Math.floor(f))
    return z[i] + (z[i + 1] - z[i]) * (f - i)
  }
  const [uA, uB] = [profile.from, profile.from + profile.z.length - 1]
  const [rA, rB] = profile.ramps
  // Its parapets the length of the bridge and its ramps, coming down towards each
  // ramp's foot and ending there; the level approaches beyond run on without them.
  const parapetAt = (u: number) => {
    if (u < rA - 1e-3 || u > rB + 1e-3) return 0
    const t = Math.min(1, Math.max(0, Math.min(u - rA, rB - u) / PARAPET_FOOT.over))
    return PARAPET_FOOT.h + (BRIDGE.parapet - PARAPET_FOOT.h) * t
  }
  if (d.timber) return timberBridge(S, d, w, wl, T, deck, [uA, uB])
  // Its walls run down into the made ground under its ramps and approaches, and by the
  // river, where that falls to the strand, to under the water.
  const under = (u: number) =>
    Math.abs(u) < T / 2 + BRIDGE.strand ? wl - 2 : deck(u) - BRIDGE.footing
  const step = 2
  const us: number[] = []
  for (let u = uA; u < uB; u += step) us.push(u)
  us.push(uB, rA, rB)
  us.sort((a, b) => a - b)
  // A stone face laid in courses (`SKIN.ashlar`), as the island's embankment is, or
  // the blocks of its facing (`Builder.blocks`).
  const coursed = (on: boolean) => {
    if (!d.dressed) S.b.look = on ? SKIN.ashlar * 10 + 0.61 * 0.9 : 0
  }
  // A quad of a face along the bridge (points u, v, z), with its place in the courses.
  const faceQuad = (
    a: number[],
    b: number[],
    c: number[],
    dd: number[],
    col: THREE.Color,
  ) => {
    const s = (p: number[]) => [...p, p[0] + l, F.base + p[2]]
    S.skinQuad(s(a), s(b), s(c), s(dd), col)
  }
  const P = BRIDGE
  // The deck's paving; its faces from where the arches or piers take over up to the
  // parapet's coping in one, a string course standing out along them at the deck;
  // and the parapets' inner faces and copings.
  for (let i = 0; i + 1 < us.length; i++) {
    const [a, b] = [us[i], us[i + 1]]
    const [za, zb] = [deck(a), deck(b)]
    S.quad([a, -w / 2, za], [b, -w / 2, zb], [b, w / 2, zb], [a, w / 2, za], deckCol)
    for (const s of [-1, 1]) {
      const v = (s * w) / 2
      const pv = v - s * P.parapetThick
      // Past its parapets' ends, the face only up to the paving.
      const open = !!d.herms || parapetAt(a) === 0 || parapetAt(b) === 0
      const [ta, tb] = open ? [za, zb] : [za + parapetAt(a), zb + parapetAt(b)]
      coursed(true)
      faceQuad([a, v, za - P.fascia], [b, v, zb - P.fascia], [b, v, tb], [a, v, ta], wall)
      coursed(false)
      if (!open) {
        S.quad([a, pv, za], [b, pv, zb], [b, pv, tb], [a, pv, ta], wall)
        S.quad([a, v, ta], [b, v, tb], [b, pv, tb], [a, pv, ta], trim)
      }
      const sv = v + s * P.stringOut
      const [s0a, s0b, s1a, s1b] = [za - P.string, zb - P.string, za, zb]
      S.quad([a, sv, s0a], [b, sv, s0b], [b, sv, s1b], [a, sv, s1a], trim)
      S.quad([a, v, s1a], [b, v, s1b], [b, sv, s1b], [a, sv, s1a], trim)
      S.quad([a, v, s0a], [b, v, s0b], [b, sv, s0b], [a, sv, s0a], trim)
      // Its bed moulding, sloping in under it.
      const [m0a, m0b] = [s0a - P.string * 0.7, s0b - P.string * 0.7]
      const nv = v + s * P.stringOut * 0.7
      S.quad([a, v, m0a], [b, v, m0b], [b, nv, s0b], [a, nv, s0a], trim)
    }
  }
  toe(S, uA, -1, w / 2, deck(uA), deckCol)
  toe(S, uB, 1, w / 2, deck(uB), deckCol)
  // The deck's ends, closed down into the ground, and its parapets' ends.
  for (const u of [uA, uB]) {
    const z = deck(u)
    S.quad([u, -w / 2, under(u)], [u, w / 2, under(u)], [u, w / 2, z], [u, -w / 2, z], wall)
  }
  for (const u of d.herms ? [] : [rA, rB]) {
    const [z, h] = [deck(u), PARAPET_FOOT.h]
    for (const s of [-1, 1]) {
      const [v, pv] = [(s * w) / 2, (s * w) / 2 - s * P.parapetThick]
      S.quad([u, v, z], [u, pv, z], [u, pv, z + h], [u, v, z + h], wall)
    }
  }
  if (d.herms) {
    // Posts with four-faced heads, a kerb between them and bronze rails on it.
    const H = HERMS
    const n = Math.round((rB - rA) / H.every)
    for (const s of [-1, 1]) {
      const v = s * (w / 2 - H.post / 2)
      for (let k = 0; k <= n; k++) {
        const u = rA + ((rB - rA) * k) / n
        const [z, a] = [deck(u), H.post / 2]
        S.box(u - a, u + a, v - a, v + a, z - 0.2, z + H.h, trim)
        S.box(
          u - a - 0.05,
          u + a + 0.05,
          v - a - 0.05,
          v + a + 0.05,
          z + H.h,
          z + H.h + 0.1,
          trim,
        )
        const top = z + H.h + 0.1
        S.drum(u, v, H.head, H.head * 0.62, top, top + 0.14, 8, trim, null)
        S.drum(u, v, H.head * 0.8, H.head * 1.1, top + 0.14, top + 0.3, 8, trim, null)
        S.drum(u, v, H.head * 1.1, H.head * 0.6, top + 0.3, top + 0.48, 8, trim)
        if (k === n) continue
        const q = rA + ((rB - rA) * (k + 1)) / n
        const [p0, p1] = [u + a, q - a]
        const [y0, y1] = [deck(p0), deck(p1)]
        for (const e of [-1, 1])
          S.quad(
            [p0, v + e * 0.14, y0],
            [p1, v + e * 0.14, y1],
            [p1, v + e * 0.14, y1 + H.kerb],
            [p0, v + e * 0.14, y0 + H.kerb],
            trim,
          )
        S.quad(
          [p0, v - 0.14, y0 + H.kerb],
          [p1, v - 0.14, y1 + H.kerb],
          [p1, v + 0.14, y1 + H.kerb],
          [p0, v + 0.14, y0 + H.kerb],
          trim,
        )
        const [lo, hi] = [H.kerb + 0.1, H.h - 0.12]
        const rail = (z0: number, z1: number) =>
          beam(S, [p0, v, y0 + z0], [p1, v, y1 + z1], H.rail, PART.bronze)
        rail(lo, lo)
        rail(hi, hi)
        rail(lo, hi)
        rail(hi, lo)
      }
    }
  }
  if (d.text) {
    // A line of letters under the cornice over each arch, broken into words.
    let u = -T / 2
    d.spans.forEach((span, i) => {
      const m = u + span / 2
      u += span + (d.piers[i] ?? 0)
      for (const s of [-1, 1]) {
        const v = s * (w / 2 + 0.02)
        for (const [a, b] of [
          [-5.2, -4.4],
          [-4, -1.4],
          [-1, -0.5],
          [-0.1, 0.3],
          [0.7, 1.6],
          [2, 3],
          [3.4, 5.2],
        ])
          S.quad(
            [m + a, v, deck(m + a) - 0.86],
            [m + b, v, deck(m + b) - 0.86],
            [m + b, v, deck(m + b) - 0.52],
            [m + a, v, deck(m + a) - 0.52],
            face.clone().lerp(PART.dark, 0.35),
          )
      }
    })
  }
  // Solid masonry up to the deck, from under the ground or the river: at each end,
  // onto the land, and the piers.
  const solid = (u0: number, u1: number, bottom: (u: number) => number) => {
    const n = Math.max(1, Math.ceil((u1 - u0) / step))
    coursed(true)
    for (let j = 0; j < n; j++) {
      const [a, b] = [u0 + ((u1 - u0) * j) / n, u0 + ((u1 - u0) * (j + 1)) / n]
      const [za, zb] = [deck(a) - P.fascia, deck(b) - P.fascia]
      for (const s of [-1, 1]) {
        const v = (s * w) / 2
        faceQuad([a, v, bottom(a)], [b, v, bottom(b)], [b, v, zb], [a, v, za], wall)
      }
    }
    coursed(false)
    for (const u of [u0, u1]) {
      const [z0, z] = [bottom(u), deck(u) - P.fascia]
      S.quad([u, -w / 2, z0], [u, w / 2, z0], [u, w / 2, z], [u, -w / 2, z], wall)
    }
  }
  // The abutments, ramps and approaches: from under the river at its banks, down into
  // the made ground behind.
  const abut = (u: number) => Math.min(under(u), wl - 4)
  solid(uA, -T / 2, abut)
  solid(T / 2, uB, abut)
  // An arch from sa to sb springing at `spring`, rising `r0` of its span: its ring of
  // voussoirs, its spandrels up to the deck on both faces, its soffit dark.
  const arch = (sa: number, sb: number, spring: number, r0: number) => {
    // Edges of about a metre, fine enough to read as a curve.
    const N = Math.max(12, Math.round((sb - sa) * 1.3))
    const r = (sb - sa) / 2
    const um = (sa + sb) / 2
    const crown = spring + (sb - sa) * r0
    // The intrados, and the ring's outer edge round it.
    const curve = (grow: number) =>
      Array.from({ length: N + 1 }, (_, j) => {
        const a = Math.PI * (1 - j / N)
        return [
          um + Math.cos(a) * (r + grow),
          spring + Math.sin(a) * (crown - spring + grow),
        ] as Pt
      })
    const [pts, outer] = [curve(0), curve(Math.min(P.ring, r * 0.3))]
    for (const s of [-1, 1]) {
      const v = (s * w) / 2
      const rv = v + s * P.ringOut
      coursed(true)
      for (let j = 0; j < N; j++) {
        const [p, q] = [pts[j], pts[j + 1]]
        faceQuad(
          [p[0], v, p[1]],
          [q[0], v, q[1]],
          [q[0], v, deck(q[0]) - P.fascia],
          [p[0], v, deck(p[0]) - P.fascia],
          wall,
        )
      }
      coursed(false)
      for (let j = 0; j < N; j++) {
        const [p, q, oq, op] = [pts[j], pts[j + 1], outer[j + 1], outer[j]]
        S.quad(
          [p[0], rv, p[1]],
          [q[0], rv, q[1]],
          [oq[0], rv, oq[1]],
          [op[0], rv, op[1]],
          trim,
        )
        S.quad(
          [op[0], v, op[1]],
          [oq[0], v, oq[1]],
          [oq[0], rv, oq[1]],
          [op[0], rv, op[1]],
          trim,
        )
      }
    }
    for (let j = 0; j < N; j++) {
      const [p, q] = [pts[j], pts[j + 1]]
      S.quad(
        [p[0], -w / 2, p[1]],
        [q[0], -w / 2, q[1]],
        [q[0], w / 2, q[1]],
        [p[0], w / 2, p[1]],
        soffit,
      )
    }
    return spring
  }
  let u = -T / 2
  d.spans.forEach((span, i) => {
    arch(u, u + span, d.springs?.[i] ?? wl + 0.3, rise)
    u += span
    const p = d.piers[i]
    if (p === undefined) return
    const [pa, pb] = [u, u + p]
    const m = (pa + pb) / 2
    // The pier up to the deck, a flood arch through it where it had one (its crown a
    // little under the arches' ring course), and pointed cutwaters on both faces to
    // above the floods.
    if (d.flood) {
      const fs = Math.min(d.flood, p * 0.6)
      solid(pa, m - fs / 2, () => wl - 4)
      solid(m + fs / 2, pb, () => wl - 4)
      arch(m - fs / 2, m + fs / 2, deck(m) - P.fascia - 1 - fs / 2, 0.5)
    } else solid(pa, pb, () => wl - 4)
    for (const s of [-1, 1]) {
      const v0 = (s * w) / 2
      const tip = v0 + s * p * 0.75
      const [zt, zh] = [wl + 3, wl + 3 + P.hood]
      S.prism(
        [
          [pa, v0],
          [pb, v0],
          [m, tip],
        ],
        wl - 4,
        zt,
        wall,
      )
      // Its hood, sloping up from its point to the pier's face.
      S.tri([pa, v0, zh], [pb, v0, zh], [m, tip, zt], trim)
      S.tri([pa, v0, zt], [m, tip, zt], [pa, v0, zh], trim)
      S.tri([pb, v0, zt], [m, tip, zt], [pb, v0, zh], trim)
      if (d.pilasters && d.flood) {
        // Either side of the flood arch, from the hood up to the cornice.
        const [f, e] = [Math.min(d.flood, p * 0.6) / 2, v0 + s * 0.16]
        for (const c of [m - f - 0.75, m + f + 0.75]) {
          const [z0, z1] = [zh - 0.9, deck(c) - P.string]
          const [lo, hi] = [Math.min(v0, e), Math.max(v0, e)]
          S.box(c - 0.38, c + 0.38, lo, hi, z0, z1, trim)
          S.box(c - 0.48, c + 0.48, lo - 0.06, hi + 0.06, z1 - 0.38, z1, trim)
        }
      }
    }
    u = pb
  })
}

/** An honorary arch: `bays` arched passages, piers either side, an attic, and a group on top. */
interface Arch {
  span: number
  h: number
  bays?: number
  attic?: number
  quadriga?: boolean
  order?: Order
  /** Two of them side by side, their middles this far apart, metres. */
  pair?: number
  /** Gilded statues on its attic: three, or as many as it says. */
  statues?: boolean | number
  /** Two gilded horses on its attic, before the statues, and two marble basins before its front. */
  horses?: boolean
  basins?: boolean
}

const arch: Build<Design & Arch> = (F, d, w, l, face, shade) => {
  if (d.pair) {
    for (const s of [-1, 1])
      arch(
        F.sub((s * d.pair) / 2, 0, 0),
        { ...d, pair: undefined },
        w - d.pair,
        l,
        face,
        shade,
      )
    return
  }
  const bays = d.bays ?? 1
  const pier = (w - bays * d.span) / (bays + 1)
  const spring = d.h - d.span / 2 - 1.5
  for (let k = 0; k <= bays; k++) {
    const u0 = -w / 2 + k * (pier + d.span)
    F.box(u0, u0 + pier, -l / 2, l / 2, -F.deep, d.h, face)
    if (d.order)
      for (const v of [-l / 2, l / 2])
        F.column(u0 + pier / 2, v, Math.min(pier * 0.5, 0.9), 0, d.h - 1.2, d.order, face)
  }
  for (let k = 0; k < bays; k++) {
    const sa = -w / 2 + pier + k * (pier + d.span)
    const S = F.sub(0, 0, 0)
    S.arch(sa, sa + d.span, -l / 2, l, spring, spring + d.span / 2, d.h, face, PART.dark)
  }
  const attic = d.attic ?? 2.5
  F.box(-w / 2 - 0.3, w / 2 + 0.3, -l / 2 - 0.3, l / 2 + 0.3, d.h, d.h + 0.8, face)
  F.box(-w / 2, w / 2, -l / 2, l / 2, d.h + 0.8, d.h + 0.8 + attic, face)
  if (d.quadriga) {
    const z = d.h + 0.8 + attic
    quadriga(F, z, 1.35, PART.bronze)
  }
  if (d.statues) {
    const z = d.h + 0.8 + attic
    const n = typeof d.statues === 'number' ? d.statues : 3
    const at = Array.from({ length: n }, (_, k) =>
      n === 3 ? (k - 1) * w * 0.3 : -w / 2 + 0.6 + ((w - 1.2) * k) / (n - 1),
    )
    const v = d.horses ? -l * 0.28 : 0
    for (const [k, u] of at.entries()) {
      F.box(u - 0.45, u + 0.45, v - 0.45, v + 0.45, z, z + 0.25, face)
      const middle = k === (n - 1) / 2
      if (n > 3 && k % 2) togatus(F, u, v, z + 0.25, 1.9, PART.gilt)
      else draped(F, u, v, z + 0.25, 1.9, PART.gilt, middle ? 'sceptre' : 'plain')
    }
  }
  if (d.horses)
    for (const s of [-1, 1])
      horse(
        F.sub(s * w * 0.3, l * 0.24, (s * Math.PI) / 2),
        d.h + 0.8 + attic,
        1.35,
        PART.gilt,
        'pacing',
      )
  if (d.basins)
    for (const s of [-1, 1]) {
      const [u, v] = [s * (w / 2 - 0.75), l / 2 + 1]
      F.drum(u, v, 0.28, 0.2, 0, 0.75, 10, STONE.marble.face, null)
      F.drum(u, v, 0.25, 0.72, 0.75, 1.05, 14, STONE.marble.face)
      F.drum(u, v, 0.6, 0.6, 1.05, 1.06, 14, PART.water)
    }
}

/**
 * The record office on the Capitol's saddle, as Catulus built it in 78 BCE: a high
 * blank substructure towards the Forum, pierced by a few small windows, rising from
 * the Forum's ground to the saddle's; on it a gallery of arches framed by Doric
 * half-columns; and the office behind it at the level of the saddle. It stands as a
 * terrace on the slope (its ground the saddle's, its foundations the Forum's).
 */
interface Tabularium {
  gallery: Storey
  /**
   * The storey on top: the order of the arcade over the gallery, the height of the
   * ranges round the court behind it, and how far those are set in from the platform's
   * edges.
   */
  upper?: { order: Order; h: number; set: number }
  bays: number
  windows: number
  /** A corner left open, across and along (u0, u1, v0, v1): Veiovis's temple, built round. */
  notch?: [number, number, number, number]
}

/**
 * The Tabularium, as Delbrück measured it (Hellenistische Bauten in Latium I, 1907, pp.
 * 23–46; designs/capitol.ts): on the Forum side its substructure, battered and under a
 * projecting top course, with small windows and the door of its stair; on it the
 * gallery, its floor the building's level, under a low attic and a paved walk; behind
 * it a platform at the gallery's top over the substructures and rooms. What stood on
 * top is lost; it is drawn as the Digitales Forum Romanum reconstructs it, a second
 * arcade as high as the first under a roof of tiles, and behind it ranges round a
 * court, one of them against Veiovis's corner; its south-west end closed, with
 * wall strips and a deep niche; a travertine socle along its north-west front.
 */
const tabularium: Build<Design & Tabularium> = (F, d, w, l, face) => {
  const drop = F.deep - 1.5
  const { g, batter, course } = TABULARIUM
  const s = d.gallery
  const pier = s.pier ?? 2.6
  const ent = Math.min(1.6, s.h * 0.13)
  const half = Math.min(pier * 0.7, Frame.diameter(s.h - ent, s.order ?? 'doric') * 1.1)
  const inset = Math.max(half * 0.6, 0.35) - 0.15
  const back = l / 2 - inset - g
  const end0 = w / 2 - pier / 2 - 0.25
  // The deep niche in the south-west end, between its two north-western wall
  // strips, from the ground at its foot to its lintel under the top course (p. 40):
  // cut out of the walls it is in (`solid`).
  const end = d.notch ? d.notch[3] : -l / 2
  const strips = [back, back - TABULARIUM.rooms, end + 0.75]
  const N = TABULARIUM.niche
  const nv = (strips[1] + strips[2]) / 2
  const niche = [
    w / 2 - N.deep,
    nv - N.w / 2,
    nv + N.w / 2,
    N.floor,
    0.4 + s.h - 0.6 - N.lintel,
  ]
  const solid = (
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    z0: number,
    z1: number,
    top: THREE.Color | null = face,
  ) => {
    const [nu, a, b, nz0, nz1] = niche
    if (u1 <= nu || v1 <= a || v0 >= b || z1 <= nz0 || z0 >= nz1)
      return F.box(u0, u1, v0, v1, z0, z1, face, top)
    if (v0 < a) F.box(u0, u1, v0, a, z0, z1, face, top)
    if (v1 > b) F.box(u0, u1, b, v1, z0, z1, face, top)
    const [c0, c1] = [Math.max(v0, a), Math.min(v1, b)]
    if (u0 < nu) F.box(u0, nu, c0, c1, z0, z1, face, top)
    if (z0 < nz0) F.box(Math.max(u0, nu), u1, c0, c1, z0, nz0, face)
    if (z1 > nz1) F.box(Math.max(u0, nu), u1, c0, c1, nz1, z1, face, top, true)
  }
  // The substructure under the platform, to the gallery's floor.
  solid(-w / 2, w / 2, -l / 2, l / 2 - g, -F.deep, 0.4)
  // Under the gallery its Forum face, set back a little as it rises (25 courses
  // "treten leicht zurück", p. 29), under a projecting top course ("kragt vor"); the
  // courses show through its stucco as lines.
  F.b.look = SKIN.courses * 10
  F.box(-w / 2, w / 2, l / 2 - g, l / 2 - batter, -F.deep, 0.4, face)
  F.box(-w / 2, w / 2, l / 2 - batter, l / 2, -F.deep, -drop, face)
  F.quad(
    [-w / 2, l / 2, -drop],
    [w / 2, l / 2, -drop],
    [w / 2, l / 2 - batter, -course],
    [-w / 2, l / 2 - batter, -course],
    face,
  )
  for (const u of [-w / 2, w / 2])
    F.tri([u, l / 2, -drop], [u, l / 2 - batter, -drop], [u, l / 2 - batter, -course], face)
  F.box(-w / 2, w / 2, l / 2 - g, l / 2 + 0.15, -course, 0.4, face)
  F.b.look = 0
  // Its small windows, on the battered face.
  const faceAt = (z: number) => l / 2 - batter * ((z + drop) / (drop - course)) + 0.03
  for (let k = 0; k < d.windows; k++) {
    const u = -w / 2 + ((k + 0.5) * w) / d.windows
    const z = -drop * 0.5
    F.quad(
      [u - 0.45, faceAt(z), z],
      [u + 0.45, faceAt(z), z],
      [u + 0.45, faceAt(z + 1.6), z + 1.6],
      [u - 0.45, faceAt(z + 1.6), z + 1.6],
      PART.dark,
    )
  }
  // The arched doorway of its stair up from the Forum, at the south-west end (+u), on
  // the ground at its foot, in a frame of travertine.
  F.box(w / 2 - 6.6, w / 2 - 3, l / 2 - 0.2, l / 2 + 0.25, -drop, -drop + 4.8, C.travertine)
  F.quad(
    [w / 2 - 6, l / 2 + 0.28, -drop],
    [w / 2 - 3.6, l / 2 + 0.28, -drop],
    [w / 2 - 3.6, l / 2 + 0.28, -drop + 4],
    [w / 2 - 6, l / 2 + 0.28, -drop + 4],
    PART.dark,
  )
  // The gallery, closed at its south-west end by a wall to near its arches' crowns
  // (pp. 37, 40); the architrave of its half-columns of travertine (p. 33). It stands
  // on the wall below, its half-columns' fronts over the top course's (p. 33: "unter
  // den Halbsäulen liegt je ein Läufer") and its end piers and entablature within the
  // building's ends.
  const G = F.sub(0, l / 2 - inset, Math.PI)
  const z = G.arcade(
    -end0,
    end0,
    0,
    g,
    0.4,
    [s],
    (2 * end0) / d.bays,
    face,
    PART.dark,
    undefined,
    0,
    C.travertine,
  )
  F.box(w / 2 - 0.9, w / 2, back, l / 2 - inset, 0.4, z, face)
  // A low attic over its entablature, and the paving of the walk on its vaults (p. 35).
  G.box(-w / 2, w / 2, 0, 0.6, z, z + 1.1, face)
  G.box(-w / 2, w / 2, 0, g, z - 0.2, z, C.travertine)
  // Behind it, the platform at the gallery's top over the substructures and the rooms
  // of the floor below (p. 42), round the corner left for Veiovis's temple; along the
  // north-west front a socle of travertine a little over the gallery's floor (p. 40).
  const [n0, n1, m0, m1] = d.notch ?? [w, w, l, l]
  const parts: [number, number, number, number][] = d.notch
    ? [
        [-w / 2, n0, -l / 2, back],
        [n0, w / 2, m1, back],
      ]
    : [[-w / 2, w / 2, -l / 2, back]]
  void n1
  void m0
  // Its face to the gallery a little behind the gallery's back wall, not in its plane.
  for (const [u0, u1, v0, v1] of parts) solid(u0, u1, v0, v1 - 0.05, 0.4, z, C.travertine)
  F.box(
    -w / 2,
    d.notch ? n0 : w / 2,
    -l / 2 - 0.3,
    -l / 2,
    0.4,
    1.8,
    C.travertine,
    C.travertine,
  )
  if (d.upper) {
    const { order, h, set } = d.upper
    const tiled = (
      u0: number,
      u1: number,
      v0: number,
      v1: number,
      top: number,
      along: 'u' | 'v',
      seed: number,
    ) =>
      F.roof(u0 - 0.5, u1 + 0.5, v0 - 0.5, v1 + 0.5, top, {
        along,
        tiles: C.roofTemple,
        pitch: 0.32,
        seed,
      })
    // Over the gallery a second arcade, standing on the first's attic, with a range of
    // rooms behind it, under one roof.
    const z1 = z + 1.1
    const front = l / 2 - inset
    G.box(-w / 2, w / 2, 0.6, g, z, z1, face, null)
    const z2 = G.arcade(-end0, end0, 0, g, z1, [{ ...s, order }], (2 * end0) / d.bays, face)
    const rooms = back - TABULARIUM.rooms
    // A little behind the arcade's back wall, not in its plane.
    F.box(-w / 2, w / 2, rooms, back - 0.05, z, z2, face, null)
    tiled(-w / 2, w / 2, rooms, front, z2, 'u', 0.45)
    // Behind it the court, open to the sky, colonnades along two of its sides under the
    // eaves of the ranges behind them; a third range against Veiovis's corner, and
    // between that and the back a wall.
    const K = TABULARIUM.court
    const [c0, c1] = [-w / 2 + set + K.range, (d.notch ? n0 : w / 2) - set]
    const [v0, v1] = [-l / 2 + set, -l / 2 + set + K.range]
    const e = z + h
    const storey: Storey = { h, order, open: true, lintel: true }
    F.box(-w / 2 + set, c1, v0, v1 - K.aisle, z, e, face, null)
    F.sub(0, v1, Math.PI).arcade(-c1, -c0, 0, K.aisle, z, [storey], K.bay, face, face)
    tiled(-w / 2 + set, c1, v0, v1, e, 'u', 0.55)
    F.box(-w / 2 + set, c0 - K.aisle, v1 - K.aisle, rooms, z, e, face, null)
    F.sub(c0, 0, -Math.PI / 2).arcade(v1, rooms, 0, K.aisle, z, [storey], K.bay, face, face)
    tiled(-w / 2 + set, c0, v0, rooms - 0.5, e, 'v', 0.65)
    // Small windows high in the outer walls, a row to each range.
    const lit = (W: Frame, a: number, b: number, top: number) => {
      const n = Math.round((b - a) / 4)
      for (let k = 0; k < n; k++) {
        const u = a + ((k + 0.5) * (b - a)) / n
        const o = [0.5, 0.03, top - 2.6, top - 1.2]
        W.quad(
          [u - o[0], o[1], o[2]],
          [u + o[0], o[1], o[2]],
          [u + o[0], o[1], o[3]],
          [u - o[0], o[1], o[3]],
          PART.dark,
        )
      }
    }
    lit(F.sub(0, v0, Math.PI), -c1, w / 2 - set, e)
    lit(F.sub(-w / 2 + set, 0, -Math.PI / 2), v0, rooms, e)
    lit(F.sub(0, rooms, Math.PI), -w / 2, w / 2, z2)
    if (d.notch) {
      F.box(c1, w / 2 - set, m1 + set, rooms, z, e, face, null)
      tiled(c1, w / 2 - set, m1 + set, rooms - 0.5, e, 'u', 0.6)
      lit(F.sub(w / 2 - set, 0, Math.PI / 2), -rooms, -(m1 + set), e)
      F.box(c1 - 0.6, c1, v1, m1 + set, z, z + h * 0.6, face, C.travertine)
    }
  }
  // The south-west end, where it stands (to Veiovis's corner): three wall strips under
  // its top course, at the back walls of the gallery and of the rooms behind it and
  // further north-west, and a deep niche between the two north-western strips, its
  // lintel under the top course (pp. 37, 40).
  for (const v of strips)
    F.box(w / 2, w / 2 + 0.15, v - 0.75, v + 0.75, -F.deep, z - 0.3, face)
  F.box(w / 2, w / 2 + 0.25, end, back, z - 0.6, z, face)
  // Over the niche its lintel, a flat arch of wedges (p. 40), standing a little proud
  // of the wall.
  const [, a, b, , top] = niche
  F.box(w / 2, w / 2 + 0.08, a - 0.5, b + 0.5, top, top + N.lintel, face)
}

/**
 * The Tabularium's parts, metres: the gallery's depth (P&A, p. 507: "5 m wide"); how
 * far its Forum face is set back over its height, and its top course's depth (both
 * "leicht", not measured); the depth of the rooms behind the gallery, between the wall
 * strips of its south-west end (not given; drawn); the niche's width and depth (not
 * given; drawn), its floor (lost: drawn on the ground at its foot, at the higher end
 * of its slope, 1.9 m under the gallery's floor, as a shelter for the gate's guard,
 * which Delbrück suggests it may have been, would open on the street) and its
 * lintel's height (drawn); and the court on top: how deep the ranges round it are, the
 * colonnades under their eaves, and how far apart those columns stand (all drawn).
 */
const TABULARIUM = {
  g: 5,
  batter: 0.5,
  course: 0.6,
  rooms: 6,
  niche: { w: 3.6, deep: 2.4, floor: -1.9, lintel: 1.1 },
  court: { range: 8.5, aisle: 3.2, bay: 3.2 },
}

/**
 * A house or warehouse of rooms round courts: ranges roofed with tiles falling to
 * each court (an atrium's compluvium, a peristyle's garden, a warehouse's yard) and to
 * the outer walls. The courts are given across and along, and where their centres are,
 * in the frame.
 */
interface Domus {
  h: number
  /** The court, across and along, and whether it is a garden. */
  court?: [number, number]
  garden?: boolean
  /** A second court behind the first (a peristyle behind the atrium). */
  peristyle?: [number, number]
  /** Courts given in full: across, along, their centre across and along, and whether gardens. */
  courts?: [number, number, number, number, boolean][]
  /** Which of `courts` has a colonnade round it, its columns on the court's edge. */
  colonnade?: number | 'all'
  /** A range without a court at its right end, that wide, under a roof of its own. */
  wing?: number
  /** A row of shops along the street before it (`shopRow`). */
  row?: ShopRow
  /** Great rooms side by side open on the back of its first court, their mouths this wide. */
  halls?: { n: number; w: number }
  /** A warehouse's rooms opening on its courts, not a house's front door. */
  store?: boolean
}

/** How far a colonnade's walls stand behind its columns, metres. */
const WALK = 2.2

const domus: Build<Design & Domus> = (F, d, w, l, face) => {
  const H = d.h
  const courts: [number, number, number, number, boolean][] =
    d.courts ??
    (d.peristyle
      ? [
          [d.court![0], d.court![1], 0, l / 2 - l * 0.28, false],
          [d.peristyle[0], d.peristyle[1], 0, -l * 0.2, true],
        ]
      : [[d.court![0], d.court![1], 0, 0, !!d.garden]])
  const wall = d.store ? PART.tufa : face
  F.box(-w / 2, w / 2, -l / 2, l / 2, -F.deep, H, wall, null)
  courtRoofs(F, courts, [-w / 2, w / 2 - (d.wing ?? 0)], [-l / 2, l / 2], H)
  if (d.wing)
    F.roof(w / 2 - d.wing, w / 2 + 0.3, -l / 2 - 0.3, l / 2 + 0.3, H, {
      tiles: C.roofTemple,
      pitch: 0.26,
    })
  // The courts: their walls down to the ground, a pool, a garden or a paved yard.
  courts.forEach(([cw, cl, cu, cv, garden], k) => {
    const walk = d.colonnade === 'all' ? WALK + 0.8 : d.colonnade === k ? WALK : 0
    const [u0, u1] = [cu - cw / 2, cu + cw / 2]
    const [v0, v1] = [cv - cl / 2, cv + cl / 2]
    F.box(
      u0 - walk,
      u1 + walk,
      v0 - walk,
      v1 + walk,
      0.02,
      0.06,
      garden ? PART.garden : d.store ? C.tufa : C.travertine,
    )
    for (const [a, b, c, e] of [
      [u0 - walk, u1 + walk, v0 - walk - 0.02, v0 - walk],
      [u0 - walk, u1 + walk, v1 + walk, v1 + walk + 0.02],
      [u0 - walk - 0.02, u0 - walk, v0 - walk, v1 + walk],
      [u1 + walk, u1 + walk + 0.02, v0 - walk, v1 + walk],
    ])
      F.box(a, b, c, e, 0, H, wall, null)
    if (walk) {
      const [beam, D] = [0.6, 0.6]
      for (const [a, b, c, e] of [
        [u0 - D, u1 + D, v0 - D, v0],
        [u0 - D, u1 + D, v1, v1 + D],
        [u0 - D, u0, v0, v1],
        [u1, u1 + D, v0, v1],
      ])
        F.box(a, b, c, e, H - beam, H, face, null, true)
      const [nu, nv] = [cw, cl].map((s) =>
        Math.max(2, Math.round(s / (d.store ? 5.5 : 3.2))),
      )
      const at = new Map<string, [number, number]>()
      const post = (u: number, v: number) =>
        at.set(`${u.toFixed(2)},${v.toFixed(2)}`, [u, v])
      for (let i = 0; i <= nu; i++)
        for (const v of [v0 - D / 2, v1 + D / 2]) post(u0 - D / 2 + ((cw + D) * i) / nu, v)
      for (let i = 0; i <= nv; i++)
        for (const u of [u0 - D / 2, u1 + D / 2]) post(u, v0 - D / 2 + ((cl + D) * i) / nv)
      for (const [u, v] of at.values())
        F.column(u, v, d.store ? 0.7 : 0.5, 0.06, H - beam - 0.06, 'tuscan', C.travertine)
      if (!d.store) return
    }
    if (d.store) {
      // Doors all round the yard, one to each storeroom.
      const n = Math.max(2, Math.round(cl / 5.5))
      for (let i = 0; i < n; i++) {
        const v = v0 + ((i + 0.5) * cl) / n
        for (const u of [u0 - walk + 0.05, u1 + walk - 0.05])
          F.quad(
            [u, v - 0.8, 0],
            [u, v + 0.8, 0],
            [u, v + 0.8, 2.6],
            [u, v - 0.8, 2.6],
            PART.dark,
          )
      }
    } else if (!garden)
      F.box(cu - cw / 4, cu + cw / 4, cv - cl / 4, cv + cl / 4, 0.06, 0.1, PART.water)
    else
      for (const [u, v] of [
        [cu - cw / 4, cv - cl / 4],
        [cu + cw / 4, cv + cl / 4],
      ])
        F.tree(u, v, 2, 'oak')
  })
  if (d.halls) {
    const [cw, cl, cu, cv] = courts[0]
    const v = cv - cl / 2 + 0.03
    const { n, w: hw } = d.halls
    for (let k = 0; k < n; k++) {
      const u = cu - cw / 2 + ((k + 0.5) * cw) / n
      F.box(
        u - hw / 2 - 0.25,
        u + hw / 2 + 0.25,
        v,
        v + 0.12,
        0,
        H * 0.62 + 0.3,
        C.travertine,
      )
      F.quad(
        [u - hw / 2, v + 0.14, 0.06],
        [u + hw / 2, v + 0.14, 0.06],
        [u + hw / 2, v + 0.14, H * 0.62],
        [u - hw / 2, v + 0.14, H * 0.62],
        PART.dark,
      )
    }
  }
  if (d.row) shopRow(F, d.row, l / 2, face)
  const dw = d.store ? 3 : 1
  F.quad(
    [-dw, l / 2 + 0.03, 0],
    [dw, l / 2 + 0.03, 0],
    [dw, l / 2 + 0.03, 3],
    [-dw, l / 2 + 0.03, 3],
    PART.door,
  )
}

/**
 * The roofs of ranges round courts, over `us` × `vs` with their eaves at `h`: the
 * building parted midway between its courts, and round each a ridge halfway between
 * the court and the part's edge, tiles falling from it both ways.
 */
function courtRoofs(
  F: Frame,
  courts: [number, number, number, number, boolean][],
  us: [number, number],
  vs: [number, number],
  h: number,
) {
  // Which way the courts lie from one another: across or along.
  const spread = (i: 2 | 3) =>
    Math.max(...courts.map((c) => c[i])) - Math.min(...courts.map((c) => c[i]))
  const k = spread(2) > spread(3) ? 0 : 1
  const row = [...courts].sort((a, b) => (k ? a[3] - b[3] : a[2] - b[2]))
  const ends = [us, vs][k]
  // A court's near and far edge that way.
  const edge = (c: (typeof courts)[number], s: 1 | -1) =>
    (k ? c[3] : c[2]) + (s * (k ? c[1] : c[0])) / 2
  const between = row.slice(1).map((c, i) => (edge(row[i], 1) + edge(c, -1)) / 2)
  const cuts = [ends[0], ...between, ends[1]]
  const O = 0.3
  row.forEach(([cw, cl, cu, cv], i) => {
    const part = [cuts[i], cuts[i + 1]]
    const [u, v] = k === 0 ? [part, vs] : [us, part]
    // Over the walls at the building's own edges, flush where it meets another part.
    const outer = [
      u[0] - (u[0] === us[0] ? O : 0),
      u[1] + (u[1] === us[1] ? O : 0),
      v[0] - (v[0] === vs[0] ? O : 0),
      v[1] + (v[1] === vs[1] ? O : 0),
    ]
    const inner = [cu - cw / 2, cu + cw / 2, cv - cl / 2, cv + cl / 2]
    const ridge = outer.map((o, n) => (o + inner[n]) / 2)
    const rise = Math.min(...outer.map((o, n) => Math.abs(o - inner[n]) / 2)) * 0.5
    const corners = (r: number[]) => [
      [r[0], r[2]],
      [r[1], r[2]],
      [r[1], r[3]],
      [r[0], r[3]],
    ]
    const top = corners(ridge)
    const look = F.b.look
    F.b.look = SKIN.roof * 10 + 0.4 * 0.9
    for (const eave of [corners(outer), corners(inner)])
      for (let n = 0; n < 4; n++) {
        const m = (n + 1) % 4
        // Along the eave, and down from the ridge.
        const c = n % 2
        const run = Math.hypot(eave[n][1 - c] - top[n][1 - c], rise)
        const s = (p: number[]) => p[c] - eave[n][c]
        F.skinQuad(
          [...eave[n], h, s(eave[n]), run, run],
          [...eave[m], h, s(eave[m]), run, run],
          [...top[m], h + rise, s(top[m]), 0, run],
          [...top[n], h + rise, s(top[n]), 0, run],
          C.roofTemple,
        )
      }
    F.b.look = look
  })
}

/**
 * A row of shops along a street that runs askew to the house behind it: its middle in
 * the house's frame, how it is turned, degrees clockwise, and `n` bays, one of them,
 * `entry`, the house's vestibule. Walls close the yard between it and the house.
 */
interface ShopRow {
  at: [number, number]
  turn: number
  n: number
  bay: number
  depth: number
  h: number
  entry: number
}

function shopRow(F: Frame, d: ShopRow, front: number, face: THREE.Color) {
  const turn = (d.turn * Math.PI) / 180
  const S = F.sub(d.at[0], d.at[1], turn)
  const [w, l] = [d.n * d.bay, d.depth]
  hall(S, -w / 2, w / 2, -l / 2, l / 2, 0, d.h, face, {
    roof: 'hip',
    along: 'u',
    pitch: 0.3,
  })
  for (let k = 0; k < d.n; k++) {
    const u = -w / 2 + (k + 0.5) * d.bay
    const vestibule = k === d.entry
    const half = vestibule ? 0.9 : d.bay / 2 - 0.6
    const top = vestibule ? 3.2 : 2.7
    S.quad(
      [u - half, l / 2 + 0.03, 0],
      [u + half, l / 2 + 0.03, 0],
      [u + half, l / 2 + 0.03, top],
      [u - half, l / 2 + 0.03, top],
      vestibule ? PART.door : PART.dark,
    )
  }
  for (const s of [-1, 1]) {
    const [u, v] = F.local(...S.p((s * w) / 2, -l / 2))
    if (v > front) F.box(u - 0.25, u + 0.25, front, v, -F.deep, 3, face)
  }
}

/**
 * A house of rooms on two sides of a court, its other sides plain walls (the
 * Republican house of the Vestals): a range along its back and one down its left side,
 * each under a roof falling to the court, and a gateway in its front wall.
 */
interface CourtHouse {
  h: number
  /** The back range's depth and the left one's, metres. */
  ranges: [number, number]
  /** Rooms in the back range, a door to each. */
  rooms: number
  /** Its front wall's height, and its gateway's width. */
  wall: number
  gate: number
}

const courtHouse: Build<Design & CourtHouse> = (F, d, w, l, face) => {
  const [back, side] = d.ranges
  const [ub, vb] = [-w / 2 + side, -l / 2 + back]
  const t = 0.5
  // A range from its outer wall `a` to its court wall `b`, measured across it, over
  // the stretch s0–s1; `P` puts across and along back into the frame.
  const range = (
    P: (across: number, s: number, z: number, ...k: number[]) => number[],
    a: number,
    b: number,
    s0: number,
    s1: number,
  ) => {
    const run = Math.hypot(b - a, (b - a) * 0.3)
    const low = d.h - (b - a) * 0.3
    const wall = (x: number, z: number) =>
      F.quad(P(x, s0, -F.deep), P(x, s1, -F.deep), P(x, s1, z), P(x, s0, z), face)
    wall(a, d.h)
    wall(b, low)
    for (const s of [s0, s1])
      F.quad(P(a, s, -F.deep), P(b, s, -F.deep), P(b, s, low), P(a, s, d.h), face)
    const look = F.b.look
    F.b.look = SKIN.roof * 10 + 0.4 * 0.9
    F.skinQuad(
      P(a - 0.1, s0 - 0.1, d.h + 0.05, 0, 0, run),
      P(a - 0.1, s1 + 0.1, d.h + 0.05, s1 - s0, 0, run),
      P(b + 0.4, s1 + 0.1, low - 0.07, s1 - s0, run, run),
      P(b + 0.4, s0 - 0.1, low - 0.07, 0, run, run),
      C.roofTemple,
    )
    F.b.look = look
  }
  range((x, s, ...z) => [s, x, ...z], -l / 2, vb, -w / 2, w / 2)
  range((x, s, ...z) => [x, s, ...z], -w / 2, ub, vb, l / 2)
  F.box(ub, w / 2 - t, vb, l / 2 - t, 0.02, 0.06, C.travertine)
  F.box(w / 2 - t, w / 2, vb, l / 2, -F.deep, d.wall, face)
  const mid = (ub + w / 2) / 2
  F.box(ub, mid - d.gate / 2, l / 2 - t, l / 2, -F.deep, d.wall, face)
  F.box(mid + d.gate / 2, w / 2 - t, l / 2 - t, l / 2, -F.deep, d.wall, face)
  const door = (p: [number, number], q: [number, number]) =>
    F.quad([...p, 0], [...q, 0], [...q, 2.4], [...p, 2.4], PART.door)
  for (let k = 0; k < d.rooms; k++) {
    const u = ub + ((w / 2 - ub) * (k + 0.5)) / d.rooms
    door([u - 0.55, vb + 0.03], [u + 0.55, vb + 0.03])
  }
  for (const v of [0.3, 0.7].map((s) => vb + (l / 2 - vb) * s))
    door([ub + 0.03, v - 0.55], [ub + 0.03, v + 0.55])
}

/**
 * The speakers' platform, its front hung with the bronze beaks of captured ships and
 * statues on it: Caesar's bowed out towards the Forum with curved steps behind, until a
 * straight podium with a balustrade was set before it; the old one a stretch of the Comitium's ring, its front an arcade with a beak
 * on each pier, open at the back to the ring's top step.
 */
interface Rostra {
  h: number
  /** Beaks along the front: on an arcade one to a pier, so its bays are one fewer. */
  beaks: number
  /** Its back a hemicycle of steps (Caesar's), or a plain flight. */
  curved?: boolean
  /** The radius its front bows out on, metres, its steps behind on the same centre (Caesar's). */
  bow?: number
  /** Statues of men on horseback on it, the first two at its ends. */
  riders?: number
  /** Its front bent round a centre this far behind its middle, metres (the old one's). */
  arc?: number
  statues?: number
  /** The tribunes' long bench. */
  bench?: boolean
  /** A gilded statue of a man on horseback before the front (Sulla's). */
  rider?: boolean
}

/** Statues of men in togas, life-size and a little over, in a row on their bases. */
const statueRow = (F: Frame, at: Pt[], z: number, base: THREE.Color) => {
  for (const [u, v] of at) {
    F.box(u - 0.5, u + 0.5, v - 0.45, v + 0.45, z, z + 0.22, base)
    F.box(u - 0.4, u + 0.4, v - 0.36, v + 0.36, z + 0.22, z + 1.15, base)
    F.box(u - 0.5, u + 0.5, v - 0.45, v + 0.45, z + 1.15, z + 1.3, base)
    togatus(F, u, v, z + 1.3, 1.95, PART.bronze)
  }
}

const rostra: Build<Design & Rostra> = (F, d, w, l, face) => {
  if (d.arc) return arcRostra(F, d, d.arc, w, l)
  if (d.bow) return bowedRostra(F, d, d.bow, w, l, face)
  F.box(-w / 2, w / 2, -l / 2, l / 2, -F.deep, d.h, face)
  F.box(-w / 2 - 0.2, w / 2 + 0.2, -l / 2 - 0.2, l / 2 + 0.2, d.h - 0.4, d.h, face)
  F.box(-w / 2 - 0.15, w / 2 + 0.15, -l / 2, l / 2 + 0.15, -F.deep, 0.4, face)
  for (let k = 0; k < d.beaks; k++)
    beak(F, -w / 2 + ((k + 0.5) * w) / d.beaks, l / 2, d.h * 0.5, 1.1, PART.bronze)
  for (const [u0, u1, v0, v1] of [
    [-w / 2, w / 2, l / 2 - 0.3, l / 2],
    [-w / 2, -w / 2 + 0.3, -l / 2, l / 2],
    [w / 2 - 0.3, w / 2, -l / 2, l / 2],
  ])
    F.box(u0, u1, v0, v1, d.h, d.h + 1, face)
  if (d.curved) {
    for (let k = 0; k < 6; k++)
      F.ring(
        0,
        -l / 2,
        0.1,
        w / 2 - k * 0.4,
        -1,
        (d.h * (k + 1)) / 6,
        16,
        face,
        face,
        Math.PI,
        Math.PI * 2,
      )
  } else F.steps(-w * 0.3, w * 0.3, -l / 2 - Frame.flight(d.h), -l / 2, 0, d.h, '-v', face)
  const n = d.statues ?? 0
  statueRow(
    F,
    Array.from({ length: n }, (_, k): Pt => [((k + 1) / (n + 1) - 0.5) * w, -l / 4]),
    d.h,
    face,
  )
  for (let k = 0; k < (d.riders ?? 0); k++)
    mounted(F.sub([-w / 2 + 2.2, w / 2 - 2.2, -w / 4][k], 0), d.h, face)
}

/** A gilded man on horseback on a base standing on `z`, facing the front. */
function mounted(S: Frame, z: number, base: THREE.Color) {
  S.box(-0.85, 0.85, -1.5, 1.5, z, z + 0.25, base)
  S.box(-0.7, 0.7, -1.35, 1.35, z + 0.25, z + 1.1, base)
  S.box(-0.85, 0.85, -1.5, 1.5, z + 1.1, z + 1.28, base)
  rider(S, z + 1.28, 1.65, PART.gilt)
}

/** Caesar's Rostra: `w` along the chord of its front, which bows out on a radius of `bow`. */
function bowedRostra(
  F: Frame,
  d: Design & Rostra,
  bow: number,
  w: number,
  l: number,
  face: THREE.Color,
) {
  const c = l / 2 - bow
  const half = Math.asin(w / 2 / bow)
  const [a0, a1] = [Math.PI / 2 - half, Math.PI / 2 + half]
  const sides = 20
  const steps = 7
  const back = bow - l + steps * 0.4
  F.ring(0, c, back, bow, -F.deep, d.h, sides, face, face, a0, a1)
  F.ring(0, c, bow - 0.3, bow + 0.15, -F.deep, 0.4, sides, face, face, a0, a1)
  F.ring(0, c, bow - 0.4, bow + 0.2, d.h - 0.35, d.h + 0.02, sides, face, face, a0, a1)
  for (let k = 1; k < steps; k++)
    F.ring(
      0,
      c,
      back - k * 0.4,
      back - (k - 1) * 0.4,
      -F.deep,
      d.h * (1 - k / steps),
      sides,
      face,
      face,
      a0,
      a1,
    )
  for (let k = 0; k < d.beaks; k++) {
    const a = -half + ((k + 0.5) * 2 * half) / d.beaks
    beak(F.sub(0, c, a), 0, bow - 0.02, d.h * 0.5, 1.1, PART.bronze)
  }
  // Clear of the speaker in the middle.
  for (let k = 0; k < (d.riders ?? 0); k++) {
    const a = [-half + 1.6 / bow, half - 1.6 / bow, -half * 0.45][k]
    mounted(F.sub(0, c, a).sub(0, bow - 2.1), d.h, face)
  }
}

/** The old Rostra: `w` along the chord of its front, `l` deep, its arc's centre `arc` behind its middle. */
function arcRostra(F: Frame, d: Design & Rostra, arc: number, w: number, l: number) {
  const [r0, r1] = [arc - l / 2, arc + l / 2]
  const half = Math.asin(w / 2 / r1)
  const [stone, trim] = [PART.tufa, C.travertine]
  const [a0, a1] = [Math.PI / 2 - half, Math.PI / 2 + half]
  const bays = d.beaks - 1
  const sides = bays * 2
  // The platform behind the arches, its floor and the kerb along its front.
  const back = r1 - 0.9
  // A touch over the Comitium's top step, which it laps.
  F.ring(0, -arc, r0, back, -F.deep, d.h + 0.02, sides, stone, C.tufa, a0, a1)
  F.ring(0, -arc, back, r1, d.h - 0.16, d.h + 0.02, sides, stone, C.tufa, a0, a1)
  F.ring(0, -arc, r1 - 0.35, r1 + 0.18, d.h - 0.02, d.h + 0.2, sides, trim, trim, a0, a1)
  F.ring(0, -arc, r1 - 0.1, r1 + 0.1, d.h - 0.3, d.h - 0.02, sides, trim, trim, a0, a1)
  // The arcade: each bay a flat panel square to its own radius, so the front bends pier
  // by pier.
  const step = (2 * half) / bays
  const s = r1 * Math.sin(step / 2)
  const v = r1 * Math.cos(step / 2) - 0.02
  const pier = 0.36
  const [open, top] = [s - pier, d.h - 0.3]
  const spring = top - 0.22 - open
  for (let k = 0; k < bays; k++) {
    const B = F.sub(0, -arc, -half + (k + 0.5) * step)
    for (const e of [-1, 1]) {
      const [p, q] = [e * s, e * open]
      B.quad([p, v, -F.deep], [q, v, -F.deep], [q, v, top], [p, v, top], stone)
      B.quad(
        [q, v, -F.deep],
        [q, v - 0.9, -F.deep],
        [q, v - 0.9, spring],
        [q, v, spring],
        stone,
      )
      // The impost the arch springs from.
      B.box(Math.min(p, q), Math.max(p, q), v - 0.1, v + 0.07, spring - 0.14, spring, trim)
    }
    const n = 8
    const on = (j: number): Pt => {
      const t = (j / n) * Math.PI
      return [open * Math.cos(t), spring + open * Math.sin(t)]
    }
    for (let j = 0; j < n; j++) {
      const [[x0, z0], [x1, z1]] = [on(j), on(j + 1)]
      B.quad([x0, v, z0], [x1, v, z1], [x1, v, top], [x0, v, top], stone)
      B.quad([x0, v, z0], [x1, v, z1], [x1, v - 0.9, z1], [x0, v - 0.9, z0], stone)
    }
    B.quad(
      [-open, v - 0.86, 0],
      [open, v - 0.86, 0],
      [open, v - 0.86, top - 0.2],
      [-open, v - 0.86, top - 0.2],
      PART.dark,
    )
  }
  for (let k = 0; k <= bays; k++) {
    // Those at the ends are drawn in from the corner, to hang on their own pier.
    const a = -half + k * step + (k === 0 ? 1 : k === bays ? -1 : 0) * (0.2 / r1)
    beak(F.sub(0, -arc, a), 0, r1 - 0.03, d.h * 0.42, 1, PART.bronze)
  }
  if (d.bench) {
    // Drawn on the coin as a long seat on two pairs of legs.
    F.box(
      -1.7,
      1.7,
      l / 2 - 2.3,
      l / 2 - 1.75,
      d.h + 0.42,
      d.h + 0.54,
      PART.wood,
      PART.wood,
      true,
    )
    for (const u of [-1.55, -1.1, 1.1, 1.55])
      F.box(u - 0.06, u + 0.06, l / 2 - 2.25, l / 2 - 1.8, d.h, d.h + 0.42, PART.wood)
  }
  // The statues in two groups, clear of the speaker between them.
  const n = d.statues ?? 0
  for (let k = 0; k < n; k++) {
    const side = k % 2 ? 1 : -1
    const a = side * (half - (1.2 + 2 * Math.floor(k / 2)) / r1)
    statueRow(F.sub(0, -arc, a), [[0, r1 - 1.2]], d.h, trim)
  }
  if (d.rider) {
    const S = F.sub(0, l / 2 + 4.2)
    S.box(-0.95, 0.95, -1.6, 1.6, -1, 0.3, trim)
    S.box(-0.75, 0.75, -1.4, 1.4, 0.3, 1.75, trim)
    S.box(-0.9, 0.9, -1.55, 1.55, 1.75, 1.95, trim)
    rider(S, 1.95, 1.65, PART.gilt)
  }
}

/**
 * A small shrine: a round base with a railing and statues in it
 * (Cloacina's), a paved place with a railing and an altar (the Lacus Curtius), or a
 * basin of water sunk in the ground (Juturna's), a stone kerb round it.
 */
interface Shrine {
  form: 'round' | 'paved' | 'basin' | 'altar' | 'aedicula'
  h?: number
  statues?: number
  /** How far a basin lies turned from its bearing, degrees clockwise. */
  turn?: number
  /** Whether Castor and Pollux stand in the basin beside their horses. */
  dioscuri?: boolean
}

const shrine: Build<Design & Shrine> = (F, d, w, l, face) => {
  const h = d.h ?? 1.2
  if (d.form === 'round') {
    const r = w / 2
    F.drum(0, 0, r, r, -0.5, 0.4, 16, face)
    // The railing: posts, and two rails round them.
    for (let k = 0; k < 14; k++) {
      const a = ((k + 0.5) / 14) * Math.PI * 2
      F.drum(
        Math.cos(a) * (r - 0.1),
        Math.sin(a) * (r - 0.1),
        0.035,
        0.035,
        0.4,
        0.4 + h,
        5,
        PART.bronze,
      )
    }
    for (const z of [0.4 + h * 0.5, 0.4 + h])
      F.ring(0, 0, r - 0.14, r - 0.06, z - 0.07, z, 28, PART.bronze)
    for (let k = 0; k < (d.statues ?? 2); k++)
      draped(F, (k - 0.5) * r * 0.85, 0, 0.4, 1.75, face, 'plain')
  } else if (d.form === 'basin') {
    const B = d.turn ? F.sub(0, 0, (d.turn * Math.PI) / 180) : F
    const [kerb, top] = [0.55, 0.45]
    B.box(-w / 2 - 0.9, w / 2 + 0.9, -l / 2 - 0.9, l / 2 + 0.9, -1, 0.12, C.tufa)
    for (const [u0, u1, v0, v1] of [
      [-w / 2, w / 2, -l / 2, -l / 2 + kerb],
      [-w / 2, w / 2, l / 2 - kerb, l / 2],
      [-w / 2, -w / 2 + kerb, -l / 2 + kerb, l / 2 - kerb],
      [w / 2 - kerb, w / 2, -l / 2 + kerb, l / 2 - kerb],
    ])
      B.box(u0, u1, v0, v1, -1, top, PART.tufaGrey, C.travertine)
    const [iu, iv] = [w / 2 - kerb, l / 2 - kerb]
    B.box(-iu, iu, -iv, iv, 0.12, 0.2, PART.water)
    if (d.dioscuri) {
      // Their base just clear of the water; the horses side by side, reaching down over
      // the front of it to drink, and each twin outside his own.
      B.box(-1.5, 1.5, -1, 1, 0.1, 0.42, C.travertine)
      const { face: white, shade: dun } = STONE.marble
      horse(B.sub(-0.52, 0.06, -0.12), 0.42, 1.25, dun, 'drinking')
      horse(B.sub(0.52, -0.02, 0.12), 0.42, 1.25, dun, 'drinking')
      spearman(B, -1.15, 0.1, 0.42, 1.7, white, true)
      spearman(B, 1.15, 0.02, 0.42, 1.7, white)
    }
  } else if (d.form === 'paved') {
    F.box(-w / 2, w / 2, -l / 2, l / 2, -0.3, 0.3, C.tufa)
    F.ring(0, 0, Math.min(w, l) * 0.22, Math.min(w, l) * 0.27, 0.3, 1.1, 12, face)
    for (const [u0, u1, v0, v1] of [
      [-w / 2, w / 2, -l / 2, -l / 2 + 0.15],
      [-w / 2, w / 2, l / 2 - 0.15, l / 2],
      [-w / 2, -w / 2 + 0.15, -l / 2, l / 2],
      [w / 2 - 0.15, w / 2, -l / 2, l / 2],
    ])
      F.box(u0, u1, v0, v1, 0.3, 1.2, PART.bronze, null)
  } else if (d.form === 'altar') {
    F.box(-w / 2, w / 2, -l / 2, l / 2, -0.5, h, face)
    F.box(-w / 2 - 0.15, w / 2 + 0.15, -l / 2 - 0.15, l / 2 + 0.15, h - 0.25, h, face)
  } else {
    F.box(-w / 2, w / 2, -l / 2, l / 2, -1, 1, face)
    F.box(-w / 2 + 0.3, w / 2 - 0.3, -l / 2 + 0.3, l / 2 - 0.3, 1, h, face)
    F.roof(-w / 2, w / 2, -l / 2, l / 2, h, {
      along: 'v',
      tiles: C.roofTemple,
      gable: face,
      pitch: 0.3,
    })
  }
}

/** A known tomb: a plain façade (the Sempronii's), a square block (Galba's), or a front cut into a hillside (`scipiosTomb`). */
interface Tomb {
  form: 'facade' | 'block' | 'rock'
  h: number
  order?: Order
  /** A façade's plain arched door, under a frieze and cornice: its sill this high above the road. */
  sill?: number
}

/** A wall from u0 to u1 and z0 to z1, its face at v and `t` thick, with arched openings `half` wide either side of each `at`. */
const archedWall = (
  F: Frame,
  [u0, u1]: Pt,
  v: number,
  t: number,
  [z0, z1]: Pt,
  at: number[],
  half: number,
  sill: number,
  spring: number,
  col: THREE.Color,
) => {
  let u = u0
  for (const a of at) {
    F.box(u, a - half, v - t, v, z0, z1, col)
    if (sill > z0) F.box(a - half, a + half, v - t, v, z0, sill, col)
    F.arch(a - half, a + half, v - t, t, spring, spring + half, z1, col, PART.dark)
    u = a + half
  }
  F.box(u, u1, v - t, v, z0, z1, col)
}

/**
 * The front of the Scipios' tomb, cut into the hill, as Volpe rebuilds it (Volpe and
 * others 2014, fig. 13): a low podium with a plain door in its middle and an arched one
 * towards the Via Appia; on it a wall opening in one wide, shallow recess, where four
 * half-columns stand with three statues between them; an entablature across the whole.
 */
const scipiosTomb = (
  F: Frame,
  d: Design & Tomb,
  w: number,
  l: number,
  stone: THREE.Color,
) => {
  // Plastered over the rock, so no blocks show in it (Builder `blocks` goes by the stone).
  const face = stone.clone()
  // The front over it in peperino, bare (`BARE_TUFA`), and its order and mouldings.
  const wall = PART.tufaGrey
  const trim = PART.tufaGrey.clone().lerp(stone, 0.45)
  const f = l / 2
  const [u0, u1] = [-w / 2, w / 2]
  // The podium, the order on it and its entablature, by the drawing's proportions.
  const [z, order] = [d.h * 0.28, d.h * 0.53]
  const top = z + order
  // The recess: half its width, and its back wall.
  const [hw, back] = [w * 0.258, f - 1.7]
  // The new gallery's door, 9.5 m from the old one's on Gismondi's plan.
  const gallery = -9.5
  const [door, arch, spring] = [0.85, 0.9, 0.78]

  // As deep as the rock's own edge behind it is hidden (pipeline crag.ts).
  const rear = back - 1.6
  // The podium, its doors dark.
  F.box(u0, u1, rear, f - 1, -F.deep, z, face)
  for (const [u, half] of [
    [0, door],
    [gallery, arch],
  ])
    F.box(u - half - 0.05, u + half + 0.05, f - 1, f - 0.96, 0, z - 0.3, PART.dark, null)
  F.box(u0, u1, f - 1, f, -F.deep, 0, face)
  archedWall(F, [u0, -door], f, 1, [0, z], [gallery], arch, 0, spring, face)
  F.box(-door, door, f - 1, f, 1.75, z, face, face, true)
  F.box(door, u1, f - 1, f, 0, z, face)
  // The voussoirs round the arch.
  const ring = 7
  for (let k = 0; k < ring; k++) {
    const at = (n: number, r: number) => {
      const a = (Math.PI * n) / ring
      return [gallery + Math.cos(a) * r, f + 0.05, spring + Math.sin(a) * r]
    }
    const [m, n] = [k + 0.04, k + 0.96]
    F.quad(at(n, arch), at(m, arch), at(m, arch + 0.3), at(n, arch + 0.3), PART.tufaGrey)
  }
  F.box(u0 - 0.08, u1 + 0.08, f - 0.6, f + 0.08, z - 0.3, z - 0.14, trim, null, true)
  F.box(u0 - 0.2, u1 + 0.2, f - 0.6, f + 0.2, z - 0.14, z, trim, trim, true)

  // The wall over it, and its recess.
  F.box(u0, u1, rear, back, z, top, wall, null)
  for (const s of [-1, 1])
    F.box(
      Math.min(s * hw, s * u1),
      Math.max(s * hw, s * u1),
      back,
      f - 0.3,
      z,
      top,
      wall,
      null,
    )
  const D = order * 0.13
  const step = (2 * hw - D * 1.4) / 3
  for (let k = 0; k < 4; k++)
    F.sub(-hw + D * 0.7 + step * k, back, Math.PI).column(
      0,
      0,
      D,
      z,
      order,
      d.order ?? 'ionic',
      trim,
      true,
    )
  for (const u of [-step, 0, step]) {
    F.box(u - 0.45, u + 0.45, f - 1.35, f - 0.45, z, z + 0.4, trim)
    togatus(F, u, f - 0.9, z + 0.4, 1.85, PART.statue)
  }
  F.entablature(u0, u1, rear, f - 0.3, top, d.h - top, trim, 0.45, false, {
    order: d.order ?? 'ionic',
    plain: true,
    u: [u0, u1],
    v: [back, f],
  })
  // Its underside over the recess.
  F.quad([-hw, back, top], [-hw, f - 0.3, top], [hw, f - 0.3, top], [hw, back, top], trim)
}

const tomb: Build<Design & Tomb> = (F, d, w, l, face, shade) => {
  if (d.form === 'block') return galbasTomb(F, w, l, d.h)
  if (d.form === 'rock') return scipiosTomb(F, d, w, l, face)
  const f = l / 2
  const sill = d.sill ?? 0
  F.box(-w / 2, w / 2, -f, f - 0.6, -F.deep, d.h, face)
  F.box(-w / 2, w / 2, f - 0.6, f, -F.deep, 0, face)
  archedWall(F, [-w / 2, w / 2], f, 0.6, [0, d.h], [0], 0.6, sill, sill + 1.4, face)
  F.quad(
    [-0.6, f - 0.55, sill],
    [0.6, f - 0.55, sill],
    [0.6, f - 0.55, sill + 2],
    [-0.6, f - 0.55, sill + 2],
    PART.door,
  )
  F.box(-w / 2, w / 2, -f, f + 0.06, d.h, d.h + 0.4, shade)
  F.box(-w / 2 - 0.15, w / 2 + 0.15, -f, f + 0.25, d.h + 0.4, d.h + 0.62, face)
}

/** A plain building: walls `h` high under a hipped or gabled roof, a door on its front. */
interface Plain {
  h: number
  roof?: 'gable' | 'hip' | 'flat'
  stone?: 'tufa' | 'tufaGrey' | 'brick'
  covering?: Covering
}

const plain: Build<Design & Plain> = (F, d, w, l, face) => {
  const col = d.stone ? PART[d.stone] : face
  hall(F, -w / 2, w / 2, -l / 2, l / 2, 0, d.h, col, {
    roof: d.roof ?? 'hip',
    door: Math.min(3, w * 0.25),
  })
}

/**
 * The great hall at the Emporium, after Gatti's section and Rodriguez Almeida's drawing
 * of it: vaults side by side, each running back from the river front (+v), the floors
 * and the roofs going down to the river in steps, and light coming in over each step;
 * the front open in arches as wide as the vaults, the back wall pierced with openings.
 */
interface Navalia {
  halls: number
  /** From the front floor to where the front vaults spring, and how thick the walls between vaults are. */
  spring: number
  wall: number
  /** Each step from the front: how deep it is, and how far its roof and floor stand over the last's. */
  steps: { l: number; roof: number; floor: number }[]
}

const navalia: Build<Design & Navalia> = (F, d, w, l) => {
  const wall = PART.tufaGrey
  const vault = new THREE.Color('#BDB3A0')
  const inside = new THREE.Color('#8D8373')
  const hw = w / d.halls
  // The vault inside and its back outside, which shows above the filled valleys.
  const [ri, ro] = [(hw - d.wall) / 2, hw / 2 - 0.22]
  const valley = 2.1
  const N = 8
  const arc = (r: number, k: number, from = 0): Pt => {
    const a = from + ((Math.PI - 2 * from) * k) / N
    return [-Math.cos(a) * r, Math.sin(a) * r]
  }
  const low = Math.asin(valley / ro)
  const front = l / 2
  F.box(-w / 2, w / 2, -l / 2, l / 2, -F.deep, 0.12, wall)
  const open = d.steps[0].l - 1
  let [v1, zs, zf] = [front, d.spring, 0]
  d.steps.forEach((step, t) => {
    const v0 = v1 - step.l
    const last = zs + ro
    zs += step.roof
    zf += step.floor
    const top = zs + ro + 0.35
    for (let k = 0; k < d.halls; k++) {
      const um = -w / 2 + (k + 0.5) * hw
      for (let n = 0; n < N; n++) {
        const [p, q] = [arc(ro, n, low), arc(ro, n + 1, low)]
        F.quad(
          [um + p[0], v1, zs + p[1]],
          [um + q[0], v1, zs + q[1]],
          [um + q[0], v0, zs + q[1]],
          [um + p[0], v0, zs + p[1]],
          vault,
        )
        // Its end over the step before it.
        if (t)
          F.quad(
            [um + p[0], v1, zs + valley - 3],
            [um + q[0], v1, zs + valley - 3],
            [um + q[0], v1, zs + q[1]],
            [um + p[0], v1, zs + p[1]],
            wall,
          )
      }
      if (t) {
        const [r, z] = [1.25, last + 0.12]
        for (let n = 0; n < 6; n++) {
          const at = (m: number) => [
            um - Math.cos((Math.PI * m) / 6) * r,
            v1 + 0.04,
            z + Math.sin((Math.PI * m) / 6) * Math.min(r, step.roof - 0.4),
          ]
          F.tri([um, v1 + 0.04, z], at(n + 1), at(n), PART.dark)
        }
      }
      if (k) {
        const u = um - hw / 2
        F.box(u - 0.75, u + 0.75, v0, v1, zs + valley - 3, zs + valley, wall)
      }
    }
    for (const s of [-1, 1]) {
      const u = s * (w / 2 - d.wall / 4)
      F.box(u - d.wall / 4, u + d.wall / 4, v0, v1, 0, top, wall)
    }
    v1 = v0
  })
  // The front: an arch to each vault, seen into as far as the first row of piers.
  const crown = d.spring + ro + 0.35
  for (let k = 0; k <= d.halls; k++) {
    const u = -w / 2 + k * hw
    const [a, b] = [Math.max(-w / 2, u - d.wall / 2), Math.min(w / 2, u + d.wall / 2)]
    F.box(a, b, front - 1.3, front, 0, crown, wall)
    F.box(a, b, front - open, front - 1.3, 0, d.spring, inside, null)
    if (k === d.halls) break
    const um = u + hw / 2
    for (let n = 0; n < N; n++) {
      const [p, q] = [arc(ri, n), arc(ri, n + 1)]
      const z = d.spring
      F.quad(
        [um + q[0], front, z + q[1]],
        [um + p[0], front, z + p[1]],
        [um + p[0], front, crown],
        [um + q[0], front, crown],
        wall,
      )
      F.quad(
        [um + p[0], front, z + p[1]],
        [um + q[0], front, z + q[1]],
        [um + q[0], front - open, z + q[1]],
        [um + p[0], front - open, z + p[1]],
        inside,
      )
    }
    F.quad(
      [um - ri, front - open, 0],
      [um + ri, front - open, 0],
      [um + ri, front - open, crown - 0.4],
      [um - ri, front - open, crown - 0.4],
      PART.dark,
    )
    // The arches through the walls between the vaults.
    for (const s of [-1, 1]) {
      const x = um + s * (ri - 0.04)
      const [p, q] = s < 0 ? [front - 9, front - 4] : [front - 4, front - 9]
      F.quad([x, p, 0.12], [x, q, 0.12], [x, q, 6.2], [x, p, 6.2], PART.dark)
    }
  }
  F.box(-w / 2, w / 2, front - 1.3, front + 0.12, crown, crown + 0.25, wall)
  // The back wall: buttresses, and in each bay a tall opening, a pair and a small one.
  const back = -l / 2
  const top = zs + ro + 0.35
  F.box(-w / 2, w / 2, back, back + 1.2, 0, top, wall)
  const hole = (u: number, z: number, uw: number, h: number) =>
    F.quad(
      [u + uw / 2, back - 0.04, z],
      [u - uw / 2, back - 0.04, z],
      [u - uw / 2, back - 0.04, z + h],
      [u + uw / 2, back - 0.04, z + h],
      PART.dark,
    )
  for (let k = 0; k < d.halls; k++) {
    const um = -w / 2 + (k + 0.5) * hw
    hole(um, zf + 1.5, 1.63, 2.7)
    for (const s of [-1, 1]) hole(um + s * 2, zf + 5.6, 1.1, 1.8)
    hole(um, zf + 8.6, 0.9, 1.4)
    if (k) F.box(um - hw / 2 - 0.6, um - hw / 2 + 0.6, back - 0.9, back, -F.deep, zs, wall)
  }
}

/**
 * A hut of sticks and reeds (the Casa Romuli): an oblong with round corners, its posts
 * showing in the daub, under a steep hipped roof of thatch laid in courses, its ridge
 * held down by crossed poles; its door in the short end.
 */
const hut: Build<Design & { h: number }> = (F, d, w, l) => {
  const daub = new THREE.Color('#A8957A')
  const straw = ['#93825F', '#A08E68', '#8A7A5A'].map((c) => new THREE.Color(c))
  // The outline at `grow` past the wall: a square whose corners are rounded off.
  const N = 28
  const on = (k: number, grow: number): Pt => {
    const a = ((k + 0.5) / N) * Math.PI * 2
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const r = 1 / (Math.abs(c) ** 3.2 + Math.abs(s) ** 3.2) ** (1 / 3.2)
    return [c * r * (w / 2 + grow), s * r * (l / 2 + grow)]
  }
  F.prism(
    Array.from({ length: N }, (_, k) => on(k, 0)),
    -1.5,
    d.h,
    daub,
    null,
  )
  for (let k = 0; k < N; k += 2) {
    const [u, v] = on(k, 0.02)
    if (v > 0 && Math.abs(u) < 0.7) continue
    F.drum(u, v, 0.09, 0.07, -0.5, d.h, 5, PART.wood)
  }
  // The thatch, each course hanging a little over the one below; it draws in to a ridge.
  const rise = w * 0.85
  const ridge = Math.max(0.2, l / 2 - w * 0.36)
  const courses = 5
  const at = (k: number, t: number, z: number, out = 0): [number, number, number] => {
    const [u, v] = on(k, 0.55 + out)
    const end = Math.max(-ridge, Math.min(ridge, v))
    return [u * (1 - t), v + (end - v) * t, z]
  }
  for (let c = 0; c < courses; c++) {
    const [t0, t1] = [c / courses, (c + 1) / courses]
    const [z0, z1] = [d.h - 0.35 + rise * t0, d.h - 0.35 + rise * t1]
    for (let k = 0; k < N; k++) {
      const col = straw[Math.floor(lag(k * 5 + c * 31) * straw.length) % straw.length]
      const ragged = (i: number) => (lag((i % N) + c * 53) - 0.5) * 0.1
      const [a, b] = [
        at(k, t0, z0 + ragged(k), 0.08),
        at(k + 1, t0, z0 + ragged(k + 1), 0.08),
      ]
      F.quad(a, b, at(k + 1, t1, z1), at(k, t1, z1), col)
      F.quad(at(k, t0, z0 - 0.16, 0), at(k + 1, t0, z0 - 0.16, 0), b, a, straw[2])
    }
  }
  const top = d.h - 0.35 + rise
  F.box(-0.16, 0.16, -ridge - 0.1, ridge + 0.1, top - 0.15, top + 0.1, straw[2])
  for (let k = 0; k <= 3; k++) {
    const v = -ridge + (2 * ridge * k) / 3
    for (const s of [-1, 1])
      F.quad(
        [s * 0.62, v - 0.05, top - 0.62],
        [s * 0.62, v + 0.05, top - 0.62],
        [-s * 0.3, v + 0.05, top + 0.42],
        [-s * 0.3, v - 0.05, top + 0.42],
        PART.wood,
      )
  }
  const v = l / 2 + 0.04
  F.quad([-0.5, v, 0], [0.5, v, 0], [0.5, v, 1.6], [-0.5, v, 1.6], PART.dark)
  for (const s of [-1, 1])
    F.box(s * 0.58 - 0.08, s * 0.58 + 0.08, v - 0.1, v + 0.08, -0.5, 1.7, PART.wood)
  F.box(-0.7, 0.7, v - 0.1, v + 0.08, 1.6, 1.74, PART.wood)
}

/** A precinct wall round an open area, with a gate in its front, and an altar and a small shrine in it if it had them (Semo Sancus' was open to the sky). */
const enclosure: Build<
  Design & {
    h: number
    gate?: number
    paving?: 'tufa' | 'travertine' | 'earth'
    altar?: boolean
    aedicula?: boolean
  }
> = (F, d, w, l, face) => {
  if (d.altar) {
    F.box(-1, 1, -0.7, 0.7, 0, 1.1, face)
    F.box(-1.15, 1.15, -0.85, 0.85, 0.95, 1.2, face)
  }
  if (d.aedicula) {
    const v = -l / 2 + 3
    F.box(-1.8, 1.8, v - 1.6, v + 1.6, -1, 1, face)
    F.box(-1.4, 1.4, v - 1.3, v + 1.1, 1, 3.4, face)
    F.roof(-1.8, 1.8, v - 1.6, v + 1.6, 3.4, {
      along: 'v',
      tiles: C.roofTemple,
      gable: face,
      pitch: 0.3,
    })
  }
  const t = 0.8
  const g = d.gate ?? 0
  F.box(
    -w / 2,
    w / 2,
    -l / 2,
    l / 2,
    -0.2,
    0.15,
    d.paving === 'earth' ? PART.earth : d.paving === 'tufa' ? C.tufa : C.travertine,
  )
  F.box(-w / 2, w / 2, -l / 2, -l / 2 + t, -F.deep, d.h, face)
  F.box(-w / 2, -w / 2 + t, -l / 2, l / 2, -F.deep, d.h, face)
  F.box(w / 2 - t, w / 2, -l / 2, l / 2, -F.deep, d.h, face)
  F.box(-w / 2, -g / 2, l / 2 - t, l / 2, -F.deep, d.h, face)
  F.box(g / 2, w / 2, l / 2 - t, l / 2, -F.deep, d.h, face)
}

/**
 * The Regia: a range of three rooms under a tiled roof along the south, a small room at
 * its west end, and an irregular court north of it inside a wall, entered through a
 * covered lobby at the east.
 */
interface Regia {
  /** The range's walls, the lobby's and small room's, and the court's, metres. */
  h: number
  low: number
  wall: number
  /** Where each part stands, metres: from u0 to u1 and v0 to v1. */
  range: Rect
  lobby: Rect
  room: Rect
  /** The court wall's line, from the lobby round to the small room. */
  court: Pt[]
  /** In the court: its wells, its cistern, and the round base beside that. */
  wells: Pt[]
  cistern: Pt
  altar: Pt
  laurel?: Pt
  /** Marble cornices round the walls, and the court paved with marble. */
  fine?: boolean
}

const regia: Build<Design & Regia> = (F, d, _w, _l, face) => {
  const [u0, u1, v0, v1] = d.range
  const mid = (r: Rect): Pt => [(r[0] + r[1]) / 2, (r[2] + r[3]) / 2]
  const part = (r: Rect, h: number, along: 'u' | 'v', door?: number) => {
    const [u, v] = mid(r)
    const [a, b] = [(r[1] - r[0]) / 2, (r[3] - r[2]) / 2]
    const H = F.sub(u, v)
    hall(H, -a, a, -b, b, 0, h, face, {
      roof: 'gable',
      along,
      door,
      pitch: 0.34,
      acroteria: false,
    })
    H.box(-a - 0.1, a + 0.1, -b - 0.1, b + 0.1, -F.deep, 0.5, face)
    if (d.fine) {
      H.box(-a - 0.2, a + 0.2, -b - 0.2, b + 0.2, h - 0.85, h - 0.7, face)
      H.box(-a - 0.3, a + 0.3, -b - 0.3, b + 0.3, h - 0.28, h, face)
    }
  }
  part(d.range, d.h, 'u', 1.7)
  part(d.lobby, d.low, 'v', 2)
  part(d.room, d.low - 0.6, 'u')
  // The middle room's door on the street towards the Vestals' house, and a small window
  // high in each room.
  const uc = (u0 + u1) / 2
  const on = (a: number, b: number, z0: number, z1: number, v: number, col: THREE.Color) =>
    F.quad([a, v, z0], [b, v, z0], [b, v, z1], [a, v, z1], col)
  on(uc - 0.85, uc + 0.85, 0.1, 3.2, v0 - 0.13, PART.door)
  F.box(uc - 1.15, uc + 1.15, v0 - 0.3, v0, 3.2, 3.5, face)
  F.box(uc - 1.3, uc + 1.3, v0 - 0.55, v0, -1, 0.12, face)
  for (const s of [-1, 0, 1]) {
    const u = uc + (s * (u1 - u0)) / 3
    if (s) on(u - 0.4, u + 0.4, d.h * 0.62, d.h * 0.78, v0 - 0.04, PART.dark)
    if (s < 1) on(u - 0.4, u + 0.4, d.h * 0.7, d.h * 0.84, v1 + 0.04, PART.dark)
  }
  // The court: its floor, and its wall under a coping of tiles.
  const line = d.court
  F.prism(
    [...line, [d.room[0], v1], [d.lobby[1], v1]],
    -0.3,
    0.14,
    C.tufa,
    d.fine ? STONE.marble.shade : C.tufa,
  )
  for (let i = 0; i + 1 < line.length; i++) {
    const [p, q] = [line[i], line[i + 1]]
    const n = Math.hypot(q[0] - p[0], q[1] - p[1])
    const W = F.sub(
      (p[0] + q[0]) / 2,
      (p[1] + q[1]) / 2,
      Math.atan2(q[0] - p[0], q[1] - p[1]),
    )
    const [t, e] = [0.28, n / 2 + 0.24]
    W.box(-t, t, -e, e, -F.deep, d.wall, face)
    for (const s of [-1, 1]) {
      W.quad(
        [s * 0.5, -e, d.wall - 0.02],
        [s * 0.5, e, d.wall - 0.02],
        [0, e, d.wall + 0.32],
        [0, -e, d.wall + 0.32],
        C.roofTemple,
      )
      W.tri(
        [-0.5, s * e, d.wall - 0.02],
        [0.5, s * e, d.wall - 0.02],
        [0, s * e, d.wall + 0.32],
        face,
      )
    }
  }
  for (const [u, v] of d.wells) {
    F.ring(u, v, 0.42, 0.6, 0.1, 0.9, 12, C.travertine)
    F.drum(u, v, 0.45, 0.45, 0.1, 0.5, 12, PART.dark)
  }
  const [cu, cv] = d.cistern
  F.box(cu - 0.8, cu + 0.8, cv - 0.8, cv + 0.8, 0.1, 0.4, PART.tufaGrey)
  F.box(cu - 0.45, cu + 0.45, cv - 0.45, cv + 0.45, 0.4, 0.42, PART.dark)
  const [au, av] = d.altar
  F.box(au - 1.2, au + 1.2, av - 1.2, av + 1.2, 0.1, 0.45, PART.tufa)
  F.drum(au, av, 0.85, 0.85, 0.45, 0.6, 14, PART.tufaGrey)
  F.drum(au, av, 0.7, 0.7, 0.6, 1.15, 14, PART.tufaGrey)
  F.drum(au, av, 0.85, 0.85, 1.15, 1.3, 14, PART.tufaGrey)
  if (d.laurel) F.tree(d.laurel[0], d.laurel[1], 1.5, 'oak')
}

/** The prison: a low block of tufa with a small door, over the Tullianum's cell. */
const prison: Build<Design & { h: number }> = (F, d, w, l) => {
  hall(F, -w / 2, w / 2, -l / 2, l / 2, 0, d.h, PART.tufaGrey, { roof: 'flat', door: 1.4 })
}

const TRODDEN = new THREE.Color('#BCAB88')

/**
 * An open square, levelled and kept clear of houses. One of trodden earth is the ground
 * itself, painted as the walled city's is (rome/shading.ts `EARTH`); a paved one is a
 * floor laid on it. On its market days (`booths`) stalls stand in rows along its left
 * side: so many in each row, `at` across, from `from` along.
 */
const square: Build<
  Design & {
    paving?: 'earth' | 'tufa' | 'travertine'
    booths?: { at: number; from: number; n: number }[]
    voting?: Voting
  }
> = (F, d, w, l) => {
  // Down to the ground below it, where that falls away under its edge.
  if (d.paving === 'tufa' || d.paving === 'travertine')
    F.box(-w / 2, w / 2, -l / 2, l / 2, -F.deep, 0.12, C[d.paving])
  if (d.voting) voting(F, d.voting)
  d.booths?.forEach((row, r) => {
    for (let k = 0; k < row.n; k++) {
      const j = r * 17 + k
      // Pitched by hand: no two quite in line, and gaps where nobody came.
      if (lag(j * 3 + 1) < 0.24) continue
      booth(
        F.sub(
          row.at + (lag(j) - 0.5) * 3.2,
          row.from + k * 5.2 + (lag(j + 40) - 0.5) * 1.8,
          (lag(j + 9) - 0.5) * 0.7 + (r % 2 ? Math.PI / 2 : -Math.PI / 2),
        ),
        j,
      )
    }
  })
}

/**
 * A terrace round temples on a slope: a paved floor held up by walls of squared tufa. In
 * front it may run out over the street below on vaults (`deck`), whose outer wall opens
 * in shops and whose ends let the street through; a stepped way goes down from its
 * front (`stair`), and a basin is sunk in its floor.
 */
interface Terrace {
  paving: 'tufa' | 'travertine'
  /** From and to across, how far out, how many shops, and how wide the street under it is. */
  deck?: { u: [number, number]; out: number; shops: number; street: number }
  /** From and to across, how far it runs out, and how far it goes down. */
  stair?: { u: [number, number]; out: number; fall: number }
  /** Its middle, and its size across and along. */
  basin?: { at: Pt; size: Pt }
}

const terrace: Build<Design & Terrace> = (F, d, w, l, face) => {
  const floor = 0.12
  const kerb = 0.45
  const T = PART.tufaGrey
  const slab = (u0: number, u1: number, v0: number, v1: number) =>
    F.box(u0, u1, v0, v1, -F.deep, floor, T, C[d.paving])
  slab(-w / 2, w / 2, -l / 2, l / 2)
  // A coping along the edges that stand over lower ground, open where something meets them.
  const cope = (from: number, to: number, v: number) => {
    if (to - from > 0.5) F.box(from, to, v - 0.7, v + 0.12, floor - 0.3, kerb, face)
  }
  const gaps = [d.deck?.u, d.stair?.u].filter((g) => !!g).sort((a, b) => a[0] - b[0])
  let from = -w / 2
  for (const [a, b] of gaps) {
    cope(from, a, l / 2)
    from = b
  }
  cope(from, w / 2, l / 2)
  F.box(w / 2 - 0.7, w / 2 + 0.12, -l / 2, l / 2 + 0.12, floor - 0.3, kerb, face)
  if (d.deck) {
    const { u, out, shops, street } = d.deck
    const [v0, v1] = [l / 2, l / 2 + out]
    slab(u[0], u[1], v0, v1)
    cope(u[0], u[1], v1)
    for (const s of [0, 1])
      F.box(
        s ? u[1] - 0.7 : u[0] - 0.12,
        s ? u[1] + 0.12 : u[0] + 0.7,
        v0,
        v1 + 0.12,
        floor - 0.3,
        kerb,
        face,
      )
    const bay = (u[1] - u[0]) / shops
    for (let k = 0; k < shops; k++)
      mouth(F.sub(u[0] + bay * (k + 0.5), v1), bay * 0.31, -2.4, face)
    mouth(F.sub(u[1], v0 + street / 2 + 0.6, Math.PI / 2), street / 2, -2.2, face)
    mouth(F.sub(u[0], v0 + street / 2 + 0.6, -Math.PI / 2), street / 2, -2.2, face)
  }
  if (d.stair) {
    const { u, out, fall } = d.stair
    const [v0, v1] = [l / 2, l / 2 + out]
    for (const e of u) {
      const [a, b, p, q] = [e - 0.2, e + 0.2, floor + 0.5, floor - fall + 0.5]
      const low = -fall - 3
      F.quad([a, v1, q], [b, v1, q], [b, v0, p], [a, v0, p], face)
      F.quad([b, v1, low], [b, v0, low], [b, v0, p], [b, v1, q], T)
      F.quad([a, v0, low], [a, v1, low], [a, v1, q], [a, v0, p], T)
      F.quad([a, v1, low], [b, v1, low], [b, v1, q], [a, v1, q], T)
    }
    // A paved slope with a step every two metres or so.
    const n = Math.round(out / 2)
    const at = (k: number) => floor - (fall * k) / n
    for (let k = 0; k < n; k++) {
      const [a, b] = [v0 + ((v1 - v0) * k) / n, v0 + ((v1 - v0) * (k + 1)) / n]
      const [za, zb] = [at(k) - 0.14, at(k + 1)]
      F.quad([u[0], b, zb], [u[1], b, zb], [u[1], a, za], [u[0], a, za], C.tufa)
      F.box(u[0], u[1], b - 0.35, b, zb - 0.4, zb + 0.02, face)
    }
  }
  if (d.basin) {
    const [[u, v], [a, b]] = [d.basin.at, d.basin.size]
    F.box(u - a / 2 - 0.4, u + a / 2 + 0.4, v - b / 2 - 0.4, v + b / 2 + 0.4, 0, 0.3, T)
    F.box(u - a / 2, u + a / 2, v - b / 2, v + b / 2, 0.3, 0.32, PART.dark)
  }
}

/**
 * An assembly set out to vote: a lane for each tribe between post-and-rail fences, the
 * voters coming in at its far end (+v); at its near end a narrow raised gangway
 * (`pons`), and beyond them a long low platform with the jar each voter drops a tablet
 * in, and the presiding magistrate's bench (the denarius of P. Licinius Nerva shows
 * gangway, rail, tablet and jar).
 */
interface Voting {
  lanes: number
  /** How wide the lanes are together, where they start and how long they are. */
  w: number
  from: number
  long: number
}

const voting = (F: Frame, d: Voting) => {
  const { lanes, w, from, long } = d
  const each = w / lanes
  const W = PART.wood
  const high = 1
  const [gang, deep] = [5, 7]
  const p1 = from - gang
  F.box(-w / 2, w / 2, p1 - deep, p1, -0.4, high, W, PART.timber)
  for (const s of [-1, 1]) {
    const u = s * (w / 2)
    const [a, b] = s < 0 ? [u - 1.6, u] : [u, u + 1.6]
    F.steps(a, b, p1 - 5, p1 - 2, 0, high, s < 0 ? '-u' : '+u', W)
  }
  for (let k = 0; k <= lanes; k++) {
    const u = -w / 2 + each * k
    const n = Math.round(long / 7.5)
    for (let j = 0; j <= n; j++) {
      const v = from + (long * j) / n
      F.box(u - 0.07, u + 0.07, v - 0.07, v + 0.07, -0.4, 1.25, W, W)
    }
    for (const z of [0.6, 1.08])
      F.box(u - 0.035, u + 0.035, from, from + long, z, z + 0.1, W)
    if (k === lanes) break
    const m = u + each / 2
    // The gangway: up a short slope, then level to the platform, a rail along one side.
    const g = 0.42
    const up = from + 1.6
    F.quad(
      [m - g, up, 0.05],
      [m + g, up, 0.05],
      [m + g, from, high],
      [m - g, from, high],
      PART.timber,
    )
    F.box(m - g, m + g, p1, from, high - 0.16, high, W, PART.timber)
    for (const v of [from, from - gang / 2])
      F.box(m - g, m + g, v - 0.1, v, -0.4, high - 0.16, W)
    F.box(m - g - 0.04, m - g + 0.03, p1, from, high + 0.82, high + 0.92, W)
    for (const v of [p1 + 0.06, from - gang / 2, from - 0.06])
      F.box(m - g - 0.04, m - g + 0.03, v - 0.05, v + 0.05, high, high + 0.92, W)
    F.drum(m, p1 - 0.8, 0.2, 0.3, high, high + 0.75, 7, PART.terracotta)
  }
  F.box(-1.6, 1.6, p1 - deep + 0.8, p1 - deep + 2.6, high, high + 0.5, W, PART.timber)
  F.box(-0.9, 0.9, p1 - deep + 1.2, p1 - deep + 1.7, high + 0.5, high + 1, PART.timber)
}

/**
 * A public hall in its own walled ground, after the denarius of P. Fonteius Capito (the
 * Villa Publica): below, `arches` springing from columns under a plain band of wall;
 * over it a narrower storey set back, open between columns, under a tiled roof. It
 * stands at the back, its front to the gate.
 */
interface Villa {
  /** The hall's breadth and depth; how high its lower columns, its band of wall and its upper columns are. */
  hall: Pt
  columns: number
  band: number
  upper: number
  arches: number
  wall: number
  gate: number
}

const villa: Build<Design & Villa> = (F, d, w, l, face, shade) => {
  const [hw, hl] = d.hall
  const front = -l / 2 + hl + 3
  const S = F.sub(0, front - hl / 2)
  const [x0, y0] = [hw / 2, hl / 2]
  const gallery = 3.6
  const floor = 0.4
  S.box(-x0, x0, -y0, y0, -F.deep, floor, face)
  const bay = hw / d.arches
  const D = Frame.diameter(d.columns, 'tuscan')
  const r = bay / 2 - D * 0.5
  const spring = floor + d.columns
  const top = spring + r + 0.35 + d.band
  const v = y0 - D * 0.7
  const [vi, vo] = [v - D * 0.45, v + D * 0.45]
  const N = 8
  for (let k = 0; k <= d.arches; k++) {
    const u = Math.max(-x0 + D * 0.6, Math.min(x0 - D * 0.6, -x0 + bay * k))
    S.column(u, v, D, floor, d.columns, 'tuscan', face)
    if (k === d.arches) break
    const m = -x0 + bay * (k + 0.5)
    const on = (i: number): Pt => {
      const a = Math.PI * (1 - i / N)
      return [m + Math.cos(a) * r, spring + Math.sin(a) * r]
    }
    // The wall over the arch, front and back, and the arch's own underside.
    for (let i = 0; i < N; i++) {
      const [p, q] = [on(i), on(i + 1)]
      S.quad([p[0], vo, p[1]], [q[0], vo, q[1]], [q[0], vo, top], [p[0], vo, top], face)
      S.quad([q[0], vi, q[1]], [p[0], vi, p[1]], [p[0], vi, top], [q[0], vi, top], face)
      S.quad([p[0], vi, p[1]], [q[0], vi, q[1]], [q[0], vo, q[1]], [p[0], vo, p[1]], face)
    }
    for (const [a, b] of [
      [m - bay / 2, m - r],
      [m + r, m + bay / 2],
    ])
      S.box(a, b, vi, vo, spring, top, face)
  }
  S.box(-x0, x0, vo, vo + 0.14, spring + r + 0.2, spring + r + 0.42, face)
  // The rooms behind the walk, a dark doorway in every other bay, and the flat roof.
  S.box(-x0, x0, -y0, v - gallery, floor, top, shade)
  for (let k = 1; k < d.arches; k += 2) {
    const m = -x0 + bay * (k + 0.5)
    const w0 = v - gallery + 0.03
    S.quad(
      [m - 0.7, w0, floor],
      [m + 0.7, w0, floor],
      [m + 0.7, w0, floor + 2.7],
      [m - 0.7, w0, floor + 2.7],
      PART.door,
    )
  }
  for (const s of [-1, 1]) {
    const u = s * (x0 - 0.3)
    S.box(u - 0.3, u + 0.3, v - gallery, vi, floor, top, shade)
  }
  S.box(-x0, x0, -y0, vo, top - 0.3, top, shade, C.travertine)
  S.box(-x0 - 0.2, x0 + 0.2, vo - 0.4, vo + 0.3, top - 0.1, top + 0.3, face)
  // The upper storey, set back all round.
  const [ux, uy0, uy1] = [x0 * 0.7, -y0 + 1.2, y0 - 2.6]
  const ud = Frame.diameter(d.upper, 'tuscan')
  S.box(-ux, ux, uy0, uy1 - 2.6, top, top + d.upper, shade)
  const n = d.arches
  for (let k = 0; k <= n; k++)
    S.column(
      -ux + ud + ((2 * ux - 2 * ud) * k) / n,
      uy1 - ud,
      ud,
      top,
      d.upper,
      'tuscan',
      face,
    )
  for (const s of [-1, 1])
    S.column(s * (ux - ud), uy1 - 1.7, ud, top, d.upper, 'tuscan', face)
  S.box(-ux - 0.1, ux + 0.1, uy0 - 0.1, uy1 + 0.1, top + d.upper, top + d.upper + 0.5, face)
  S.roof(-ux - 0.7, ux + 0.7, uy0 - 0.7, uy1 + 0.7, top + d.upper + 0.5, {
    along: 'u',
    tiles: C.roofTemple,
    pitch: 0.4,
    seed: 0.3,
  })
  const H = d.wall
  const fence = (u0: number, u1: number, v0: number, v1: number) => {
    F.box(u0, u1, v0, v1, -F.deep, H, shade)
    F.box(u0 - 0.12, u1 + 0.12, v0 - 0.12, v1 + 0.12, H, H + 0.18, C.roofTemple)
  }
  const [x, y, t] = [w / 2, l / 2, 0.55]
  fence(-x, -d.gate / 2, y - t, y)
  fence(d.gate / 2, x, y - t, y)
  fence(-x, x, -y, -y + t)
  fence(-x, -x + t, -y + t, y - t)
  fence(x - t, x, -y + t, y - t)
  for (const s of [-1, 1]) {
    const u = s * (d.gate / 2 + 0.5)
    F.box(u - 0.5, u + 0.5, y - 1, y + 0.2, -F.deep, H + 0.7, face)
  }
  for (const [u, v] of [
    [-0.36, 0.12],
    [-0.38, 0.32],
    [0.37, 0.2],
    [0.35, -0.02],
  ])
    F.tree(u * w, v * l, 3, 'oak')
}

/** The mouth of a vault in a wall (at v = 0, facing +v): dark, `r` in radius, its crown at `z`, a ring of voussoirs round it. */
const mouth = (F: Frame, r: number, z: number, ring: THREE.Color) => {
  const N = 10
  const spring = z - r
  const on = (q: number, k: number, v: number) => {
    const a = Math.PI * (1 - k / N)
    return [Math.cos(a) * q, v, spring + Math.sin(a) * q]
  }
  F.quad(
    [-r, 0.05, -F.deep],
    [r, 0.05, -F.deep],
    [r, 0.05, spring],
    [-r, 0.05, spring],
    PART.dark,
  )
  for (let k = 0; k < N; k++) {
    F.tri([0, 0.05, spring], on(r, k, 0.05), on(r, k + 1, 0.05), PART.dark)
    F.quad(
      on(r, k, 0.09),
      on(r, k + 1, 0.09),
      on(r + 0.5, k + 1, 0.09),
      on(r + 0.5, k, 0.09),
      ring,
    )
  }
}

/** The cloths of market stalls: undyed linen, and wool in madder, ochre and weld. */
const CLOTHS = ['#D9CDB2', '#C9B48C', '#B4785A', '#D9CDB2', '#C2A15E'].map(
  (c) => new THREE.Color(c),
)

/** A market stall: a cloth on four poles over a trestle, with baskets by it; its counter towards +v. */
const booth = (F: Frame, j: number) => {
  const cloth = CLOTHS[Math.floor(lag(j + 5) * CLOTHS.length) % CLOTHS.length]
  const [a, b] = [1.5 + lag(j + 2) * 0.4, 1.1]
  const [hi, lo] = [2.7, 2.1]
  for (const u of [-a, a]) {
    F.box(u - 0.05, u + 0.05, b - 0.05, b + 0.05, -0.3, hi, PART.wood)
    F.box(u - 0.05, u + 0.05, -b - 0.05, -b + 0.05, -0.3, lo, PART.wood)
  }
  const n = 4
  const sag = (k: number) => -0.22 * Math.sin((Math.PI * k) / n)
  for (let k = 0; k < n; k++) {
    const [u0, u1] = [
      -a - 0.1 + ((2 * a + 0.2) * k) / n,
      -a - 0.1 + ((2 * a + 0.2) * (k + 1)) / n,
    ]
    const quad: [number, number, number][] = [
      [u0, b + 0.35, hi + sag(k)],
      [u1, b + 0.35, hi + sag(k + 1)],
      [u1, -b - 0.1, lo + sag(k + 1)],
      [u0, -b - 0.1, lo + sag(k)],
    ]
    F.quad(quad[0], quad[1], quad[2], quad[3], cloth)
    F.quad(quad[3], quad[2], quad[1], quad[0], cloth)
  }
  F.box(-a + 0.2, a - 0.2, b - 0.75, b - 0.1, 0.72, 0.8, PART.timber)
  for (const u of [-a + 0.45, a - 0.45])
    F.box(u - 0.06, u + 0.06, b - 0.65, b - 0.2, -0.3, 0.72, PART.timber)
  for (let k = 0; k < 3; k++) {
    const u = -a + 0.6 + lag(j + k * 7) * (2 * a - 1.2)
    const r = 0.2 + lag(j + k) * 0.12
    if (k) F.drum(u, b + 0.25, r * 0.8, r, -0.1, 0.4, 8, PART.wood)
    else F.drum(u, b - 0.42, r * 0.7, r * 0.9, 0.8, 1.02, 8, PART.wood)
  }
}

/**
 * The sanctuary of Hercules of the Muses, after the Marble Plan: a round temple with no
 * columns, `r` in radius, at the back of a long podium; before it two walls that zigzag
 * in and out, making niches on both faces, with a passage between them and a round
 * altar in it; a short flight up from the passage; and a half-round bite out of the
 * podium's back. The nine Muses stand on bases in a row behind.
 */
interface Musarum {
  /** The podium's height, the temple's radius, its wall's height, and the altar's and the bite's radii. */
  podium: number
  r: number
  h: number
  altar: number
  bite: number
  /** The height of the statues of the Muses, and how far apart they stand. */
  muses?: { h: number; every: number }
}

const musarum: Build<Design & Musarum> = (F, d, w, l, face, shade) => {
  const P = d.podium
  const deep = -F.deep
  const T = PART.tufaGrey
  const seg = l / 13
  const [out, back] = [w / 2, w / 2 - 1.7]
  const thick = 3.8
  // Along each side seven parts stand out and six in, from the front; the first seven
  // of the thirteen are the walls of the passage, the rest the podium's own body.
  const wings = 7
  const cap = (u0: number, u1: number, v0: number, v1: number) => {
    F.box(u0, u1, v0, v1, deep, P - 0.25, T)
    F.box(u0 - 0.12, u1 + 0.12, v0 - 0.12, v1 + 0.12, P - 0.25, P, face)
  }
  for (let k = 0; k < 13; k++) {
    const v1 = l / 2 - seg * k
    const v0 = v1 - seg
    const e = k % 2 ? back : out
    if (k < wings) {
      cap(e - thick, e, v0, v1)
      cap(-e, -e + thick, v0, v1)
    } else if (k < 11) cap(-e, e, v0, v1)
    else {
      // Either side of the bite in its back, whose curve the last two parts end on.
      cap(back - 0.6, e, v0, v1)
      cap(-e, -back + 0.6, v0, v1)
    }
  }
  const [vb, vc] = [-l / 2, -l / 2 + seg * 2]
  const R = d.bite
  const N = 10
  const edge = back - 0.6
  for (let k = 0; k < N; k++) {
    const at = (j: number) => {
      const a = (Math.PI * j) / N
      return [Math.cos(a) * R, vb + Math.sin(a) * R] as Pt
    }
    const [p, q] = [at(k), at(k + 1)]
    F.quad([p[0], p[1], deep], [q[0], q[1], deep], [q[0], q[1], P], [p[0], p[1], P], T)
    // The podium's top from the curve out to the body before it.
    F.quad([p[0], p[1], P], [q[0], q[1], P], [q[0], vc, P], [p[0], vc, P], face)
  }
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-edge, -R] : [R, edge]
    F.quad([a, vb, P], [b, vb, P], [b, vc, P], [a, vc, P], face)
    F.quad([b, vb, deep], [a, vb, deep], [a, vb, P], [b, vb, P], T)
  }
  // The passage between the walls, its altar, and the flight up to the temple.
  const vs = l / 2 - seg * wings
  F.box(-back + thick, back - thick, vs, l / 2, deep, 0.12, C.tufa)
  F.steps(-1.9, 1.9, vs, vs + Frame.flight(P), 0.12, P, '+v', face)
  const va = l / 2 - 20.3
  const A = d.altar
  F.drum(0, va, A + 0.25, A + 0.25, 0.1, 0.4, 24, face)
  F.drum(0, va, A, A, 0.4, 1.15, 24, face)
  F.drum(0, va, A + 0.18, A + 0.18, 1.15, 1.35, 24, face)
  // The round temple: a plain wall on a low plinth, a cornice, and a cone of tiles.
  const cv = l / 2 - 35.9
  const S = F.sub(0, cv, 0, P)
  const { r, h } = d
  S.drum(0, 0, r + 0.2, r + 0.2, -0.3, 0.45, 40, face)
  S.drum(0, 0, r, r, 0.45, h, 40, shade)
  S.ring(0, 0, r - 0.4, r + 0.25, h - 0.9, h - 0.45, 40, face)
  S.ring(0, 0, r - 0.4, r + 0.55, h - 0.45, h, 40, face)
  const look = F.b.look
  F.b.look = SKIN.roof * 10 + 0.45 * 0.9
  const [eave, apex] = [r + 0.75, h + r * 0.45]
  const run = Math.hypot(eave, apex - h)
  for (let k = 0; k < 40; k++) {
    const on = (j: number, q: number, z: number, down: number) => {
      const a = (j / 40) * Math.PI * 2
      return [Math.cos(a) * q, Math.sin(a) * q, z, a * eave, down, run]
    }
    S.skinQuad(
      on(k, eave, h, run),
      on(k + 1, eave, h, run),
      on(k + 1, 0.3, apex, 0),
      on(k, 0.3, apex, 0),
      C.roofTemple,
    )
  }
  F.b.look = look
  S.drum(0, 0, 0.45, 0.3, apex - 0.15, apex + 0.5, 10, face)
  // Its porch: two short walls and a gable before the door, with no columns.
  const [pw, pd] = [3.8, r + 1.8]
  const ph = h * 0.72
  for (const s of [-1, 1]) {
    const u = s * (pw - 0.4)
    S.box(u - 0.4, u + 0.4, r * 0.6, pd, 0, ph, shade)
    S.box(u - 0.5, u + 0.5, pd - 0.9, pd + 0.1, ph - 0.5, ph, face)
  }
  S.box(-pw, pw, r * 0.6, pd, -0.2, 0.04, face)
  const zt = S.entablature(-pw, pw, r * 0.5, pd, ph, 0.8, face, 0.2)
  S.roof(-pw - 0.3, pw + 0.3, r * 0.4, pd + 0.3, zt, {
    along: 'v',
    tiles: C.roofTemple,
    gable: face,
  })
  S.box(-1.7, 1.7, r - 0.3, r + 0.12, 0, ph * 0.86, face)
  S.quad(
    [-1.3, r + 0.15, 0],
    [1.3, r + 0.15, 0],
    [1.3, r + 0.15, ph * 0.78],
    [-1.3, r + 0.15, ph * 0.78],
    PART.door,
  )
  if (!d.muses) return
  const { h: mh, every } = d.muses
  const held = ['plain', 'sceptre', 'plain', 'wreath', 'plain'] as const
  for (let k = 0; k < 9; k++) {
    const M = F.sub((k - 4) * every, -l / 2 - 3.4, Math.PI)
    M.box(-0.75, 0.75, -0.75, 0.75, -0.5, 0.3, face)
    M.box(-0.6, 0.6, -0.6, 0.6, 0.3, 1.15, face)
    M.box(-0.7, 0.7, -0.7, 0.7, 1.15, 1.35, face)
    draped(M.sub(0, 0, (lag(k) - 0.5) * 0.3), 0, 0, 1.35, mh, PART.bronze, held[k % 5])
  }
}

/**
 * An assembly place open to the sky (the Comitium): rings of low tufa steps round a
 * paved floor, standing along the arcs its design gives (degrees clockwise from its
 * front, +v), the rest of the ring left out where other buildings stood on it — the
 * Rostra at its front, and from Sulla's time the Curia over its north side.
 */
interface Comitium {
  /** The outer radius and the floor's, metres. */
  radius: number
  orchestra: number
  /** The top step's height over the floor, and how many steps. */
  h: number
  steps: number
  arcs: [number, number][]
}

const comitium: Build<Design & Comitium> = (F, d) => {
  F.drum(0, 0, d.orchestra, d.orchestra, -0.3, 0.12, 32, C.tufa)
  for (const [from, to] of d.arcs) {
    const a0 = Math.PI / 2 - (to * Math.PI) / 180
    const a1 = Math.PI / 2 - (from * Math.PI) / 180
    F.cavea(0, 0, d.orchestra, d.radius, 0.12, d.h, a0, a1, C.tufa, {
      rows: d.steps,
      stairs: 3,
      bands: 0,
    })
  }
}

/**
 * The Tiber Island walled as a ship (from the 60s–50s BCE): "a stone platform was
 * built round it, and upon this a wall" (designs/south.ts) — a travertine embankment
 * from the water up to the island's level top, a low parapet along it rising towards
 * the prow at the downstream end (+v), and the platform paved behind it.
 */
interface Island {
  /** Its shore, plane metres with the ground's height over the model's water there. */
  outline?: number[][]
  /** Whether the ship's walls stand yet. */
  ship?: boolean
  /** Its level top over its base, metres (from the model). */
  top?: number
  /** The river as it is drawn round it, over its base, metres (from the model). */
  river?: number
  /** Where the bridges land on it: plane metres, the way onto it, and half the deck's width. */
  landings?: { at: Pt; onto: Pt; half: number }[]
  /** Where the ways from the bridges meet, plane metres: trodden ground, out to `r`. */
  crossing?: { at: Pt; r: number }
}

/**
 * The embankment, metres: how far in from the shore its face stands at its top; its
 * parapet over the island's top, and how much that rises over the last `sheerM` to
 * the prow; its thickness, its coping's depth and how far that stands out over the
 * face; how far out the face's foot is from its top (it leans back into the island);
 * how high the river's stain reaches up it; and the paved walk behind it.
 */
const EMBANKMENT = {
  inset: 1.5,
  parapet: 0.5,
  sheer: 1.8,
  sheerM: 45,
  thick: 1.2,
  coping: 0.35,
  lip: 0.25,
  batter: 0.4,
  stain: 0.9,
  walk: 2.5,
}
/** Travertine at the waterline, darkened and greened by the river. */
const WET = new THREE.Color('#B4AE92')
/** The island's grass: the map's own open ground, as it is drawn lit. */
const ISLAND_GROUND = new THREE.Color('#A6A476')
/** Its grass where it is thick, and its earth where it is walked bare. */
const ISLAND_LUSH = new THREE.Color('#8C9660')
const ISLAND_TRODDEN = new THREE.Color('#BFA984')

const island: Build<Design & Island> = (F, d) => {
  if (!d.ship || !d.outline) return
  const E = EMBANKMENT
  const wl = (d.water as number | undefined) ?? 2
  const level = d.top ?? wl + 3
  const river = d.river ?? wl - 1
  const shore = d.outline.map(([x, y]) => F.local(x, y))
  const [p0, pn] = [shore[0], shore[shore.length - 1]]
  if (p0[0] === pn[0] && p0[1] === pn[1]) shore.pop()
  // Its long sides in short ones, so the wall opens wherever along one a bridge lands.
  const pts = shore.flatMap((p, i) => {
    const q = shore[(i + 1) % shore.length]
    const k = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2))
    return Array.from({ length: k }, (_, j) => [
      p[0] + ((q[0] - p[0]) * j) / k,
      p[1] + ((q[1] - p[1]) * j) / k,
    ])
  })
  const n = pts.length
  if (n < 4) return
  // Its winding, so each point's normal is towards the island.
  let area = 0
  for (let i = 0; i < n; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % n]]
    area += a[0] * b[1] - b[0] * a[1]
  }
  const inward = area > 0 ? 1 : -1
  const normal = pts.map((_, i) => {
    const [p, q] = [pts[(i - 1 + n) % n], pts[(i + 1) % n]]
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    return [(-(q[1] - p[1]) / L) * inward, ((q[0] - p[0]) / L) * inward]
  })
  // Its face a little in from the shore, so the river as it is painted runs in under it.
  for (let i = 0; i < n; i++)
    pts[i] = [pts[i][0] + normal[i][0] * E.inset, pts[i][1] + normal[i][1] * E.inset]
  const along = [0]
  for (let i = 1; i <= n; i++) {
    const [p, q] = [pts[i - 1], pts[i % n]]
    along.push(along[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]))
  }
  // The parapet's top: level, rising as a ship's sides do towards its prow.
  const tip = pts.reduce((m, p) => (p[1] > m[1] ? p : m), pts[0])
  const top = pts.map((p) => {
    const t = Math.max(0, 1 - Math.hypot(p[0] - tip[0], p[1] - tip[1]) / E.sheerM)
    return level + E.parapet + E.sheer * t * t
  })
  // From well under the river as it is drawn round the island (the terrain is drawn a
  // little under its own heights, TerrainTiles `standInDrop`), stained up from it.
  const foot = river - 4
  const stain = river + E.stain
  const face = (i: number) => top[i % n] - E.coping
  // A point of the wall's line: where it is, its normal in, how far along the wall, and
  // its parapet's top.
  type WallPt = { p: number[]; n: number[]; al: number; top: number }
  const wp = (i: number): WallPt => ({
    p: pts[i % n],
    n: normal[i % n],
    al: along[i],
    top: top[i % n],
  })
  const between = (a: WallPt, b: WallPt, t: number): WallPt => {
    const m = (x: number, y: number) => x + (y - x) * t
    const nn = [m(a.n[0], b.n[0]), m(a.n[1], b.n[1])]
    const L = Math.hypot(nn[0], nn[1]) || 1
    return {
      p: [m(a.p[0], b.p[0]), m(a.p[1], b.p[1])],
      n: [nn[0] / L, nn[1] / L],
      al: m(a.al, b.al),
      top: m(a.top, b.top),
    }
  }
  // How far out from the shore the face is at a height: its foot furthest out.
  const out = (w: WallPt, z: number) => {
    const f = w.top - E.coping
    return -E.batter * Math.max(0, (f - z) / (f - foot))
  }
  // A point `off` in from the wall's line towards the island, at height z; with its
  // place in the courses for a face laid in them.
  const on = (w: WallPt, off: number, z: number, coursed = false) => {
    const q = [w.p[0] + w.n[0] * off, w.p[1] + w.n[1] * off, z]
    return coursed ? [...q, w.al, F.base + z] : q
  }
  const at = (i: number, off: number, z: number) => on(wp(i), off, z)
  const lip = -E.lip
  const [back, pave] = [E.thick, E.thick + E.walk]
  const [low, walk] = [level - 0.3, level + 0.04]
  const side = (a: WallPt, b: WallPt) => {
    const [fa, fb] = [a.top - E.coping, b.top - E.coping]
    // The face in courses of squared stone: stained where the river rises, bare above.
    F.b.look = SKIN.ashlar * 10 + 0.37 * 0.9
    for (const [z0, za, zb, col] of [
      [foot, stain, stain, WET],
      [stain, fa, fb, STONE.travertine.shade],
    ] as const) {
      F.skinQuad(
        on(a, out(a, z0), z0, true),
        on(b, out(b, z0), z0, true),
        on(b, out(b, zb), zb, true),
        on(a, out(a, za), za, true),
        col,
      )
    }
    F.b.look = 0
    // The coping, standing out a little over the face; the parapet's back down to the
    // platform; and the platform's paving behind it.
    F.quad(on(a, 0, fa), on(b, 0, fb), on(b, lip, fb), on(a, lip, fa), C.travertine)
    F.quad(
      on(a, lip, fa),
      on(b, lip, fb),
      on(b, lip, b.top),
      on(a, lip, a.top),
      C.travertine,
    )
    F.quad(
      on(a, lip, a.top),
      on(b, lip, b.top),
      on(b, back, b.top),
      on(a, back, a.top),
      C.travertine,
    )
    F.quad(
      on(a, back, a.top),
      on(b, back, b.top),
      on(b, back, low),
      on(a, back, low),
      STONE.travertine.shade,
    )
    F.quad(
      on(a, back, walk),
      on(b, back, walk),
      on(b, pave, walk),
      on(a, pave, walk),
      C.tufa,
    )
  }
  // Its end where it stops at a bridge's abutment.
  const end = (w: WallPt) =>
    F.quad(
      on(w, out(w, foot), foot),
      on(w, back, foot),
      on(w, back, w.top),
      on(w, lip, w.top),
      STONE.travertine.shade,
    )
  // Open where a bridge lands, between the sides of its deck: the bridge's abutment
  // takes the embankment's place there.
  const gaps = (d.landings ?? []).map((g) => {
    const a = F.local(g.at[0], g.at[1])
    const b = F.local(g.at[0] + g.onto[0], g.at[1] + g.onto[1])
    return { a, f: [b[0] - a[0], b[1] - a[1]], half: g.half }
  })
  const across = (g: (typeof gaps)[number], p: number[]) =>
    -(p[0] - g.a[0]) * g.f[1] + (p[1] - g.a[1]) * g.f[0]
  const gapAt = (p: number[]) =>
    gaps.find((g) => {
      const al = (p[0] - g.a[0]) * g.f[0] + (p[1] - g.a[1]) * g.f[1]
      return Math.abs(across(g, p)) < g.half && al > -4 && al < 14
    })
  for (let i = 0; i < n; i++) {
    const [a, b] = [wp(i), wp(i + 1)]
    const [ga, gb] = [gapAt(a.p), gapAt(b.p)]
    if (!ga && !gb) side(a, b)
    else if (!ga || !gb) {
      // Cut at the side of the deck.
      const g = (ga ?? gb)!
      const [kept, open] = ga ? [b, a] : [a, b]
      const [ck, co] = [across(g, kept.p), across(g, open.p)]
      const m = between(kept, open, (Math.sign(ck) * g.half - ck) / (co - ck))
      if (ga) side(m, b)
      else side(a, m)
      end(m)
    }
  }
  // The island's top, level out to the embankment under it: the map's terrain is too
  // coarse to hold an edge there, and slopes down to the river inside the wall.
  // Ground, not a roof: it overshadows nothing.
  const z = level + 0.02
  const occludes = F.b.occludes
  F.b.occludes = false
  islandTop(F, d, pts, z)
  F.b.occludes = occludes
  // Near the prow on each side the relief of Aesculapius' staff and serpent (drawn as
  // a darker panel), as the ornament survives there.
  const near = pts
    .map((p, i) => ({ i, d: Math.hypot(p[0] - tip[0], p[1] - tip[1]) }))
    .filter((q) => q.d > 8 && q.d < 16)
  const sides = near.length
    ? [near[0], near.find((q) => Math.abs(q.i - near[0].i) > 8)]
    : []
  for (const q of sides) {
    if (!q) continue
    const [z0, z1] = [face(q.i) - 2, face(q.i) - 0.5]
    for (let j = q.i; j < q.i + 3; j++) {
      const off = (k: number, z: number) => out(wp(k), z) - 0.06
      F.quad(
        at(j, off(j, z0), z0),
        at(j + 1, off(j + 1, z0), z0),
        at(j + 1, off(j + 1, z1), z1),
        at(j, off(j, z1), z1),
        PART.tufaGrey,
      )
    }
  }
}

/**
 * The island's level top at `z` within its shore `pts`: grass, uneven, walked bare
 * where the bridges' ways meet. In triangles about `TOP_STEP` across, coloured at their
 * corners, so its patches have no edges.
 */
const TOP_STEP = 6
function islandTop(F: Frame, d: Island, pts: number[][], z: number) {
  const hub = d.crossing && F.local(d.crossing.at[0], d.crossing.at[1])
  const ways = hub
    ? (d.landings ?? []).map((g) => [F.local(g.at[0], g.at[1]), hub, g.half + 0.5] as const)
    : []
  const bare = (p: number[]) => {
    if (!hub || !ways.length) return 0
    let far = Math.hypot(p[0] - hub[0], p[1] - hub[1]) - d.crossing!.r
    for (const [a, b, half] of ways) {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.max(
        0,
        Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
      )
      far = Math.min(far, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t) - half)
    }
    return 1 - Math.max(0, Math.min(1, (far + 1) / 5))
  }
  // Long soft patches and short ones, from sines at odd angles to each other.
  const uneven = ([u, v]: number[]) =>
    0.5 +
    0.22 * Math.sin(u * 0.13 + v * 0.07 + 1.3) +
    0.18 * Math.sin(v * 0.19 - u * 0.11) +
    0.1 * Math.sin(u * 0.47 + v * 0.31 + 0.6)
  const colour = (p: number[]) =>
    new THREE.Color()
      .lerpColors(ISLAND_LUSH, ISLAND_GROUND, Math.min(1, uneven(p) * 1.3))
      .lerp(ISLAND_TRODDEN, bare(p))
  const split = (a: number[], b: number[], c: number[], deep: number) => {
    // Its longest side halved, which its neighbour along it halves too.
    const len = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1])
    const [ab, bc, ca] = [len(a, b), len(b, c), len(c, a)]
    const most = Math.max(ab, bc, ca)
    if (most <= TOP_STEP * 1.5 || deep > 16) {
      F.tri([...a, z], [...b, z], [...c, z], [colour(a), colour(b), colour(c)])
      return
    }
    const half = (p: number[], q: number[]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    if (most === ab) {
      const m = half(a, b)
      split(a, m, c, deep + 1)
      split(m, b, c, deep + 1)
    } else if (most === bc) {
      const m = half(b, c)
      split(b, m, a, deep + 1)
      split(m, c, a, deep + 1)
    } else {
      const m = half(c, a)
      split(c, m, b, deep + 1)
      split(m, a, b, deep + 1)
    }
  }
  const contour = pts.map(([u, v]) => new THREE.Vector2(u, v))
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, []))
    split(pts[a], pts[b], pts[c], 0)
}

/** A drain's mouth in a quay's wall: along it, its arch's radius and rings of voussoirs. */
interface Outlet {
  u: number
  r: number
  rings: number
}

/** A wine jar of the Republic (Dressel 1): long and thin, with a tall neck. */
const jar = (F: Frame, u: number, v: number, z: number, col: THREE.Color) => {
  F.drum(u, v, 0.05, 0.15, z, z + 0.3, 6, col)
  F.drum(u, v, 0.15, 0.14, z + 0.3, z + 0.72, 6, col)
  F.drum(u, v, 0.07, 0.08, z + 0.72, z + 1.1, 6, col)
}

/** Jars standing in rows, `n` by `m`, a few gone. */
const jars = (F: Frame, n: number, m: number, seed: number) => {
  const cols = ['#B98560', '#C39A74', '#AE7A58'].map((c) => new THREE.Color(c))
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const k = i * 13 + j * 7 + seed * 29
      if (lag(k) < 0.12) continue
      const at = [(i - (n - 1) / 2) * 0.4, (j - (m - 1) / 2) * 0.4]
      jar(F, at[0], at[1], 0, cols[Math.floor(lag(k + 3) * 3) % 3])
    }
}

/** How high a river boat's floor is over the water, metres. */
const BOAT_FLOOR_M = 0.35

/**
 * A river boat on the water, its bow towards +v: a round-bellied open hull, decked at
 * its ends, with a short mast forward for the rope it was towed by.
 */
const boat = (F: Frame, long: number, beam: number, load: number) => {
  const n = 10
  const plank = new THREE.Color('#8A6A4C')
  const [out, deck] = [plank, PART.timber]
  // Along it: how wide at the rail and at the water, and how high the rail.
  const st = (k: number) => {
    const t = (k / n) * 2 - 1
    const full = Math.pow(1 - Math.abs(t) ** 2.6, 0.7)
    const rail = 0.95 + 0.85 * Math.abs(t) ** 2.4 * (t > 0 ? 1.25 : 1)
    return { v: (t * long) / 2, a: (full * beam) / 2, b: (full * beam) / 2.9, z: rail }
  }
  for (let k = 0; k < n; k++) {
    const [p, q] = [st(k), st(k + 1)]
    for (const s of [-1, 1]) {
      const side = [
        [s * p.b, p.v * 0.94, -0.4],
        [s * q.b, q.v * 0.94, -0.4],
        [s * q.a, q.v, q.z],
        [s * p.a, p.v, p.z],
      ]
      const [i0, i1, i2, i3] = s < 0 ? [1, 0, 3, 2] : [0, 1, 2, 3]
      F.quad(side[i0], side[i1], side[i2], side[i3], out)
      F.quad(side[i1], side[i0], side[i3], side[i2], out)
      const w = 0.12
      F.quad(
        [s * p.a, p.v, p.z + 0.02],
        [s * q.a, q.v, q.z + 0.02],
        [s * Math.max(0, q.a - w), q.v, q.z + 0.02],
        [s * Math.max(0, p.a - w), p.v, p.z + 0.02],
        PART.wood,
      )
    }
    const ends = k < 2 || k >= n - 2
    // Its floor stands clear of the water's surface (river.ts), which would show in it.
    const lift = ends ? 0.62 : BOAT_FLOOR_M
    F.quad(
      [-p.a * 0.94, p.v, lift],
      [p.a * 0.94, p.v, lift],
      [q.a * 0.94, q.v, lift],
      [-q.a * 0.94, q.v, lift],
      deck,
    )
  }
  const m = long * 0.2
  F.drum(0, m, 0.13, 0.08, 0, 5.2, 6, PART.wood)
  for (const s of [-1, 1]) {
    F.box(
      s * (beam / 2) - 0.06,
      s * (beam / 2) + 0.06,
      -long * 0.42,
      -long * 0.3,
      0.9,
      1.05,
      PART.wood,
    )
  }
  F.quad(
    [beam * 0.42, -long * 0.36, 1.2],
    [beam * 0.46, -long * 0.33, 1.2],
    [beam * 0.62, -long * 0.5, -0.4],
    [beam * 0.52, -long * 0.53, -0.4],
    PART.wood,
  )
  if (load) jars(F.sub(0, -long * 0.08, 0, BOAT_FLOOR_M), 6, load, load)
}

/** A landing place at the foot of a quay, and what is going on at it (the Emporium's). */
interface Landing {
  /** How far the ledge stands out from the wall, and how high over the water it is. */
  out: number
  over: number
  /** Pairs of stairs down the wall to it, and boats lying at it. */
  stairs: number
  boats: number
  /** A fence of posts along the quay's edge. */
  fence?: boolean
}

/**
 * A quay of tufa along a river: its paved top at the bank's level, its wall down to the
 * water, a landing at its foot (`landing`), and the mouths of the drains that empty
 * through it (`outlets`), half under water.
 */
const quay: Build<Design & { water?: number; landing?: Landing; outlets?: Outlet[] }> = (
  F,
  d,
  w,
  l,
) => {
  const top = 0.3
  F.box(-w / 2, w / 2, -l / 2, l / 2, -F.deep, top - 0.45, C.tufa)
  F.box(-w / 2, w / 2, -l / 2, l / 2 + 0.15, top - 0.45, top, C.peperino, C.tufa)
  const water = Math.min(-0.5, d.water ?? -2)
  if (d.landing) {
    const { out, over, stairs, boats, fence } = d.landing
    const v = l / 2
    const z = water + over
    F.box(-w / 2, w / 2, v, v + out, -F.deep, z, PART.tufaGrey, C.tufa)
    const run = Frame.flight(top - z)
    const heads: number[] = []
    for (let k = 0; k < stairs; k++) {
      const u = -w / 2 + ((k + 0.5) * w) / stairs
      // Two flights down along the wall from one head.
      F.box(u - 1.3, u + 1.3, v, v + 1.9, z, top, C.tufa)
      F.steps(u + 1.3, u + 1.3 + run, v, v + 1.9, z, top, '+u', C.tufa)
      F.steps(u - 1.3 - run, u - 1.3, v, v + 1.9, z, top, '-u', C.tufa)
      heads.push(u)
      // From the ledge into the water, for the boats to unload at.
      const at = u + w / stairs / 2.6
      if (at < w / 2 - 3)
        F.steps(
          at - 2,
          at + 2,
          v + out,
          v + out + Frame.flight(over + 0.3),
          water - 0.3,
          z,
          '+v',
          C.tufa,
        )
    }
    if (fence) {
      const n = Math.round(w / 2.4)
      for (let k = 0; k < n; k++) {
        const [a, b] = [-w / 2 + (w * k) / n + 0.2, -w / 2 + (w * (k + 1)) / n + 0.2]
        F.box(a - 0.1, a + 0.1, v - 0.5, v - 0.3, top - 0.3, top + 1.15, PART.wood)
        if (heads.some((h) => Math.abs((a + b) / 2 - h) < 1.9)) continue
        F.box(a, Math.min(b, w / 2), v - 0.43, v - 0.37, top + 0.85, top + 0.97, PART.wood)
      }
    }
    // Stones to make fast to, standing out of the ledge's face.
    const moor = Math.round(w / 11)
    for (let k = 0; k < moor; k++) {
      const u = -w / 2 + ((k + 0.5) * w) / moor
      F.box(u - 0.3, u + 0.3, v + out, v + out + 0.6, z - 0.75, z - 0.2, C.travertine)
      F.quad(
        [u - 0.13, v + out + 0.61, z - 0.6],
        [u + 0.13, v + out + 0.61, z - 0.6],
        [u + 0.13, v + out + 0.61, z - 0.35],
        [u - 0.13, v + out + 0.61, z - 0.35],
        PART.dark,
      )
    }
    for (let k = 0; k < boats; k++) {
      const u = -w / 2 + ((k + 0.5) * w) / boats + (lag(k + 2) - 0.5) * 9
      const long = 12 + lag(k + 11) * 4
      const beam = long * 0.29
      const at = v + out + beam / 2 + 0.7
      boat(
        F.sub(u, at, (k % 2 ? 1 : -1) * (Math.PI / 2) + (lag(k + 5) - 0.5) * 0.05, water),
        long,
        beam,
        k % 3 ? 5 + (k % 3) * 2 : 0,
      )
    }
    // What has come ashore: jars on the ledge and on the quay, sacks by them.
    for (let k = 0; k < boats * 3; k++) {
      const u = -w / 2 + 6 + lag(k + 21) * (w - 12)
      if (heads.some((h) => Math.abs(u - h) < run + 3)) continue
      const up = k % 3 > 0
      const S = F.sub(
        u,
        up ? v - 4 - lag(k + 31) * (l - 9) : v + out * 0.45,
        lag(k + 8) * 0.5,
        up ? top : z,
      )
      if (k % 4 === 3)
        for (let i = 0; i < 9; i++)
          S.drum(
            ((i % 3) - 1) * 0.7,
            (Math.floor(i / 3) - 1) * 0.6,
            0.34,
            0.2,
            0,
            0.55 + lag(i + k) * 0.2,
            7,
            new THREE.Color('#C4B08A'),
          )
      else jars(S, 5 + (k % 3) * 2, up ? 6 : 4, k)
    }
  }
  for (const o of d.outlets ?? []) {
    // Its springing under water, as far as leaves the outer ring clear of the coping.
    const ring = 0.7
    const outer = o.r + o.rings * ring
    const spring = Math.min(water - 0.2, top - 0.9 - outer)
    const N = 11
    const on = (r: number, k: number, v: number): [number, number, number] => {
      const a = Math.PI * (1 - k / N)
      return [o.u + Math.cos(a) * r, v, spring + Math.sin(a) * r]
    }
    // The mouth, dark, and round it each ring standing a little before the one inside it.
    for (let k = 0; k < N; k++)
      F.tri(
        [o.u, l / 2 + 0.1, spring],
        on(o.r, k, l / 2 + 0.1),
        on(o.r, k + 1, l / 2 + 0.1),
        PART.dark,
      )
    for (let n = 0; n < o.rings; n++) {
      const [r0, r1] = [o.r + n * ring, o.r + (n + 1) * ring]
      const v = l / 2 + 0.22 + n * 0.1
      for (let k = 0; k < N; k++) {
        const col = (k + n) % 2 ? C.peperino : PART.tufaGrey
        F.quad(on(r0, k, v), on(r0, k + 1, v), on(r1, k + 1, v), on(r1, k, v), col)
        F.quad(on(r0, k, l / 2), on(r0, k + 1, l / 2), on(r0, k + 1, v), on(r0, k, v), col)
        F.quad(on(r1, k, v), on(r1, k + 1, v), on(r1, k + 1, l / 2), on(r1, k, l / 2), col)
      }
    }
  }
}

/**
 * A great altar (the Ara Maxima): a moulded podium with steps up its front, a low wall
 * round its edge, and on it a long altar table on its own steps, its ends rolled, with
 * the god's bronze statue behind it.
 */
const ara: Build<Design & { h: number }> = (F, d, w, l, face) => {
  const h = d.h
  // The podium: plinth and base moulding, the die, and the cornice.
  F.box(-w / 2 - 0.45, w / 2 + 0.45, -l / 2 - 0.45, l / 2 + 0.45, -F.deep, 0.35, face)
  F.box(-w / 2 - 0.2, w / 2 + 0.2, -l / 2 - 0.2, l / 2 + 0.2, 0.35, 0.6, face)
  F.box(-w / 2, w / 2, -l / 2, l / 2, 0.6, h - 0.45, face)
  F.box(-w / 2 - 0.2, w / 2 + 0.2, -l / 2 - 0.2, l / 2 + 0.2, h - 0.45, h - 0.25, face)
  F.box(-w / 2 - 0.4, w / 2 + 0.4, -l / 2 - 0.4, l / 2 + 0.4, h - 0.25, h, face)
  // The steps between their cheeks.
  const sw = w * 0.26
  const run = Frame.flight(h)
  F.steps(-sw, sw, l / 2 + 0.4, l / 2 + 0.4 + run, 0, h, '+v', face)
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-sw - 1.1, -sw] : [sw, sw + 1.1]
    F.box(a, b, l / 2, l / 2 + 0.4 + run * 0.55, -F.deep, h, face)
    F.box(a - 0.1, b + 0.1, l / 2, l / 2 + 0.5 + run * 0.55, h, h + 0.2, face)
  }
  // The enclosure: a coped wall, open at the head of the steps.
  const t = 0.45
  const wall = (u0: number, u1: number, v0: number, v1: number) => {
    F.box(u0, u1, v0, v1, h, h + 1.25, face)
    F.box(u0 - 0.1, u1 + 0.1, v0 - 0.1, v1 + 0.1, h + 1.25, h + 1.45, face)
  }
  wall(-w / 2, w / 2, -l / 2, -l / 2 + t)
  wall(-w / 2, -w / 2 + t, -l / 2 + t, l / 2)
  wall(w / 2 - t, w / 2, -l / 2 + t, l / 2)
  wall(-w / 2 + t, -sw, l / 2 - t, l / 2)
  wall(sw, w / 2 - t, l / 2 - t, l / 2)
  // The altar on three steps, across the podium.
  const [aw, al, av] = [w * 0.42, 3, l * 0.08]
  for (let k = 0; k < 3; k++) {
    const e = (3 - k) * 0.4
    F.box(
      -aw / 2 - e,
      aw / 2 + e,
      av - al / 2 - e,
      av + al / 2 + e,
      h + k * 0.22,
      h + (k + 1) * 0.22,
      C.travertine,
    )
  }
  const z = h + 0.66
  const slab = (e: number, z0: number, z1: number) =>
    F.box(-aw / 2 - e, aw / 2 + e, av - al / 2 - e, av + al / 2 + e, z0, z1, C.travertine)
  slab(0.16, z, z + 0.25)
  slab(0, z + 0.25, z + 1.2)
  slab(0.18, z + 1.2, z + 1.45)
  // The rolled ends of its top, along its short sides.
  for (const s of [-1, 1]) {
    const N = 10
    const c = (s * aw) / 2 - s * 0.12
    const r = 0.3
    const p = (k: number, v: number): [number, number, number] => {
      const a = (k / N) * Math.PI * 2
      return [c + Math.cos(a) * r, v, z + 1.45 + r * 0.7 + Math.sin(a) * r]
    }
    const [v0, v1] = [av - al / 2 - 0.18, av + al / 2 + 0.18]
    for (let k = 0; k < N; k++) {
      F.quad(p(k, v0), p(k, v1), p(k + 1, v1), p(k + 1, v0), C.travertine)
      for (const v of [v0, v1])
        F.tri([c, v, z + 1.45 + r * 0.7], p(k, v), p(k + 1, v), C.travertine)
    }
  }
  // The fire's bed between them, ash-dark.
  F.box(-aw * 0.3, aw * 0.3, av - 0.8, av + 0.8, z + 1.45, z + 1.52, PART.dark)
  // Hercules, over life-size, on a plinth behind the altar.
  const sv = -l * 0.24
  F.box(-1, 1, sv - 1, sv + 1, h, h + 0.3, C.travertine)
  F.box(-0.8, 0.8, sv - 0.8, sv + 0.8, h + 0.3, h + 1.8, C.travertine)
  F.box(-0.95, 0.95, sv - 0.95, sv + 0.95, h + 1.8, h + 2.05, C.travertine)
  draped(F, 0, sv, h + 2.05, 2.8, PART.bronze, 'plain')
}

/** A bronze bull on a base (the Forum Boarium's), `h` high at the withers. */
const bull: Build<Design & { h: number }> = (F, d, w, l) => {
  F.box(
    -w / 2 - 0.15,
    w / 2 + 0.15,
    -l / 2 - 0.15,
    l / 2 + 0.15,
    -F.deep,
    0.3,
    C.travertine,
  )
  F.box(-w * 0.3, w * 0.3, -l / 2 + 0.3, l / 2 - 0.3, 0.3, 1.4, C.travertine)
  F.box(-w * 0.35, w * 0.35, -l / 2 + 0.15, l / 2 - 0.15, 1.4, 1.62, C.travertine)
  standingBull(F, 1.62, d.h, PART.bronze)
}

const BUILD: Record<string, Build<never>> = {
  square,
  terrace,
  villa,
  musarum,
  comitium,
  island,
  quay,
  ara,
  bull,
  horrea: domus,
  temple: (F, d, w, l, face, shade) => temple(F, d as Temple, w, l, face, shade),
  tholos: (F, d, w, _l, face, shade) => tholos(F, d as Tholos, w / 2, face, shade),
  unknownTemple,
  basilica,
  curia,
  forum,
  porticus,
  theatre,
  circus,
  mausoleum,
  bridge,
  arch,
  tabularium,
  domus,
  courtHouse,
  rostra,
  shrine,
  tomb,
  plain,
  navalia,
  hut,
  enclosure,
  regia,
  prison,
}
