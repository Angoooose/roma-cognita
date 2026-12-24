/**
 * The record office on the Capitol's saddle, as Catulus built it from 78 BCE: finished,
 * and going up.
 *
 * What is measured of it is Delbrück's (Hellenistische Bauten in Latium I, 1907, pp. 23–46,
 * Tafeln III–IX, figs 22–43): on the Forum side a retaining wall of 25 courses; on it a
 * gallery of eleven bays, its back wall open in five of them to square chambers; behind that
 * "gewaltige Unterbauten aus Mörtelwerk" holding the shafts of the great stair, four
 * chambers sealed up in the concrete, and at the north-east end two storeys of rooms. That
 * plan (his fig. 23) is covered over in the finished building; its works are what shows it.
 *
 * How it goes up is read from the marks he found (pp. 26–30): walls "in Lagen von etwa 0,60 m
 * Höhe aufgemauert", the concrete with the courses of its stone facing, or where it has none
 * behind boards raised a layer at a time; blocks two feet by two by four, stretchers and
 * headers in turn, grey sperone outside and red tufa within; vaults cast in level layers
 * over a framework of good boards; the stones left rough and dressed once set; the face of
 * the retaining wall stuccoed.
 *
 * What no source gives, and is drawn by guess: which year each part was reached, the order
 * along it (from the south-west, where the Clivus brings the stone up), the cranes, the
 * scaffold and the yards; and, as in the finished building, everything over the gallery.
 */
import * as THREE from 'three/webgpu'
import { EXAGGERATION } from '@roma-cognita/world'
import { Frame, type Order, PART, type Storey } from './architecture.ts'
import { ALWAYS, BLOCK, C, LIFT, type Pt, RAW, SKIN } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { beam, hoist, lag, scaffold, SITE_COLOURS as SITE } from './works.ts'
import {
  as,
  block,
  COL,
  flat,
  heap,
  pit,
  planks,
  runs,
  shed,
  stack,
  upright,
} from './worksite.ts'

export interface Tabularium {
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
 * The Tabularium's parts, metres: the gallery's depth (P&A, p. 507: "5 m wide"); how
 * far its Forum face is set back over its height, and its top course's depth (both
 * "leicht", not measured); how many courses that face has (Delbrück, p. 29); the depth of
 * the gallery's piers, and of its back wall (Tafel III); the depth of the rooms behind the
 * gallery, between the wall strips of its south-west end; the bays its back wall opens in,
 * counted from the north-east (p. 33); the niche's width and depth (not given; drawn), its
 * floor (lost: drawn on the ground at its foot, at the higher end of its slope, 1.9 m under
 * the gallery's floor, as a shelter for the gate's guard, which Delbrück suggests it may
 * have been, would open on the street) and its lintel's height (drawn); and the court on
 * top: how deep the ranges round it are, the colonnades under their eaves, and how far
 * apart those columns stand (all drawn).
 */
const T = {
  g: 5,
  batter: 0.5,
  course: 0.6,
  courses: 25,
  pier: 1.5,
  back: 1.1,
  rooms: 6,
  open: [3, 4, 9, 10, 11],
  niche: { w: 3.6, deep: 2.4, floor: -1.9, lintel: 1.1 },
  court: { range: 8.5, aisle: 3.2, bay: 3.2 },
}
/** The gallery's floor over the building's level. */
const FLOOR = 0.4

/** Its stones: grey sperone outside, red tufa within. */
const SPERONE = new THREE.Color('#C2B79F')
const RED = new THREE.Color('#B98F6E')
/** How dark the back of a gallery five metres deep lies behind its arches. */
const SHADE = 0.6

/** The lines the parts share, worked out once. */
function lines(F: Frame, d: Tabularium, w: number, l: number) {
  const s = d.gallery
  const pier = s.pier ?? 2.6
  const drop = F.deep - 1.5
  const ent = Math.min(1.6, s.h * 0.13)
  const half = Math.min(pier * 0.7, Frame.diameter(s.h - ent, s.order ?? 'doric') * 1.1)
  const inset = Math.max(half * 0.6, 0.35) - 0.15
  const front = l / 2 - inset
  const back = front - T.g
  const end0 = w / 2 - pier / 2 - 0.25
  const B = (2 * end0) / d.bays
  /** The middle of a bay, counted from the north-east. */
  const bay = (n: number) => -end0 + (n - 0.5) * B
  const crown = FLOOR + s.h - ent - 0.35
  const span = B - pier
  /** Its Forum face at a height, set back a little as it rises. */
  const faceAt = (z: number) =>
    l / 2 - T.batter * Math.min(1, Math.max(0, (z + drop) / (drop - T.course)))
  // The end strips, and the deep niche between the two north-western (pp. 37, 40).
  const end = d.notch ? d.notch[3] : -l / 2
  const strips = [back, back - T.rooms, end + 0.75]
  const nv = (strips[1] + strips[2]) / 2
  return {
    ...{ w, l, s, pier, drop, ent, half, front, back, end0, B, bay, crown, span, faceAt },
    ...{ end, strips, spring: crown - span / 2, top: FLOOR + s.h, capped: crown + 0.35 },
    niche: [nv - T.niche.w / 2, nv + T.niche.w / 2] as Pt,
    corner: d.notch ? d.notch[0] : w / 2,
  }
}
type Lines = ReturnType<typeof lines>

/** Dates what `build` builds, from one stage of the works to another; always, without works. */
type During = (from: number, to: number, build: () => void) => void
/** How many years its works are drawn in: 78 to 66 BCE. */
const STAGES = 13
const LAST = STAGES - 1

/**
 * The Tabularium (designs/capitol.ts): on the Forum side its substructure, battered and
 * under a projecting top course, with small windows and the door of its stair; on it the
 * gallery, its floor the building's level, under a low attic and a paved walk; behind
 * it a platform at the gallery's top over the substructures and rooms. What stood on
 * top is lost; it is drawn as the Digitales Forum Romanum reconstructs it, a second
 * arcade as high as the first under a roof of tiles, and behind it ranges round a
 * court, one of them against Veiovis's corner; its south-west end closed, with
 * wall strips and a deep niche; a travertine socle along its north-west front.
 */
export function tabularium(
  F: Frame,
  d: Tabularium,
  w: number,
  l: number,
  face: THREE.Color,
) {
  const L = lines(F, d, w, l)
  const b = F.b
  const W = b.works
  if (!W) return finished(F, L, d, face)
  const occludes = b.occludes
  b.rise = null
  const year = (i: number) => W.from + Math.round((i * W.years) / STAGES)
  const during: During = (from, to, build) => {
    const [a, z] = [Math.max(year(from), W.first), Math.min(year(to + 1) - 1, W.last, W.to)]
    if (a > z) return
    b.dates = [a, z, 1, 0]
    build()
  }
  rising(new Site(F), L, d, face, during)
  b.occludes = occludes
  // Its works done, it stands for the rest of the years this is built for.
  if (W.last > W.to) {
    b.dates = [Math.max(W.to + 1, W.first), W.last, 1, 0]
    finished(F, L, d, face)
  }
  b.dates = ALWAYS
}

// --- finished ---------------------------------------------------------------------------

function finished(F: Frame, L: Lines, d: Tabularium, face: THREE.Color) {
  substructure(F, L, d, face)
  gallery(F, L, d, face)
  platform(F, L, d, face)
  if (!d.upper) return
  ranges(F, L, d, d.upper, face)
  roofs(F, L, d, d.upper)
  arcade(F, L, d, d.upper, face)
  tiled(F, frontRoof(L), 'u', 0.45)
}

/** A wall of the building's own, cut out where the deep niche in its south-west end is. */
function solid(
  F: Frame,
  L: Lines,
  [u0, u1, v0, v1]: [number, number, number, number],
  z0: number,
  z1: number,
  face: THREE.Color,
  top: THREE.Color | null = face,
) {
  const [a, b] = L.niche
  const nu = L.w / 2 - T.niche.deep
  const [nz0, nz1] = [T.niche.floor, L.top - 0.6 - T.niche.lintel]
  if (u1 <= nu || v1 <= a || v0 >= b || z1 <= nz0 || z0 >= nz1)
    return F.box(u0, u1, v0, v1, z0, z1, face, top)
  if (v0 < a) F.box(u0, u1, v0, a, z0, z1, face, top)
  if (v1 > b) F.box(u0, u1, b, v1, z0, z1, face, top)
  const [c0, c1] = [Math.max(v0, a), Math.min(v1, b)]
  if (u0 < nu) F.box(u0, nu, c0, c1, z0, z1, face, top)
  if (z0 < nz0) F.box(Math.max(u0, nu), u1, c0, c1, z0, nz0, face)
  if (z1 > nz1) F.box(Math.max(u0, nu), u1, c0, c1, nz1, z1, face, top, true)
}

/** The substructure behind its Forum face, round the corner left for Veiovis's temple. */
function body(F: Frame, L: Lines, top: number, face: THREE.Color) {
  const [half, front] = [L.w / 2, L.l / 2 - T.g]
  solid(F, L, [-half, L.corner, -L.l / 2, front], -F.deep, top, face)
  if (L.corner < half) solid(F, L, [L.corner, half, L.end, front], -F.deep, top, face)
}

/** The substructure to the gallery's floor: its body, its Forum face, windows and door. */
function substructure(F: Frame, L: Lines, d: Tabularium, face: THREE.Color) {
  const { w, l } = L
  body(F, L, FLOOR, face)
  forumFace(F, L, -w / 2, w / 2, face)
  for (const u of [-w / 2, w / 2])
    F.tri(
      [u, l / 2, -L.drop],
      [u, l / 2 - T.batter, -L.drop],
      [u, l / 2 - T.batter, -T.course],
      face,
    )
  openings(F, L, d)
}

/**
 * Its Forum face from u0 to u1, stuccoed: set back a little as it rises (25 courses "treten
 * leicht zurück", p. 29), under a projecting top course ("kragt vor"); the courses show
 * through its stucco as lines.
 */
function forumFace(F: Frame, L: Lines, u0: number, u1: number, face: THREE.Color) {
  const { l, drop } = L
  F.b.look = SKIN.courses * 10
  F.box(u0, u1, l / 2 - T.g, l / 2 - T.batter, -F.deep, FLOOR, face)
  F.box(u0, u1, l / 2 - T.batter, l / 2, -F.deep, -drop, face)
  F.quad(
    [u0, l / 2, -drop],
    [u1, l / 2, -drop],
    [u1, l / 2 - T.batter, -T.course],
    [u0, l / 2 - T.batter, -T.course],
    face,
  )
  F.box(u0, u1, l / 2 - T.g, l / 2 + 0.15, -T.course, FLOOR, face)
  F.b.look = 0
}

/**
 * The windows of the passage behind the wall, "zwei Schichten hoch, außen eine Steinbreite
 * weit" (p. 30), one under each bay from the fourth to the ninth from the north-east, that
 * nearest Concord moved over to clear its temple; and the door of the great stair under the
 * ninth (p. 31), its posts, lintel and cornice of travertine, 1.87 m wide (Tafel VII).
 */
function openings(F: Frame, L: Lines, d: Tabularium) {
  const { drop, faceAt, l } = L
  for (let k = 0; k < d.windows; k++) {
    const u = L.bay(9 - k) + (k === d.windows - 1 ? 1.3 : 0)
    const [z0, z1] = [-4.3, -3.08]
    F.quad(
      [u - 0.32, faceAt(z0) + 0.03, z0],
      [u + 0.32, faceAt(z0) + 0.03, z0],
      [u + 0.32, faceAt(z1) + 0.03, z1],
      [u - 0.32, faceAt(z1) + 0.03, z1],
      PART.dark,
    )
  }
  const u = L.bay(9)
  const [w, h] = [0.94, 3.33]
  const v = l / 2 + 0.2
  for (const s of [-1, 1])
    F.box(
      u + s * w,
      u + s * (w + 0.45),
      l / 2 - 0.3,
      v,
      -drop - 0.4,
      -drop + h,
      C.travertine,
    )
  F.box(
    u - w - 0.5,
    u + w + 0.5,
    l / 2 - 0.3,
    v + 0.03,
    -drop + h,
    -drop + h + 0.45,
    C.travertine,
  )
  F.box(
    u - w - 0.75,
    u + w + 0.75,
    l / 2 - 0.3,
    v + 0.3,
    -drop + h + 0.45,
    -drop + h + 0.65,
    C.travertine,
    C.travertine,
    true,
  )
  F.quad(
    [u - w, l / 2 + 0.04, -drop - 0.4],
    [u + w, l / 2 + 0.04, -drop - 0.4],
    [u + w, l / 2 + 0.04, -drop + h],
    [u - w, l / 2 + 0.04, -drop + h],
    PART.dark,
  )
}

/** A gallery's back wall and ceiling behind its arches: open to the chambers behind in `T.open`. */
function behind(F: Frame, L: Lines, z: number, height: number, stone: THREE.Color) {
  const { w, back } = L
  const face = stone.clone().multiplyScalar(SHADE)
  const v = back + 0.02
  F.quad(
    [-w / 2, v, z],
    [w / 2, v, z],
    [w / 2, v, z + height],
    [-w / 2, v, z + height],
    face,
  )
  const r = L.span / 2
  const spring = z + (L.spring - FLOOR)
  for (const n of T.open) {
    const u = L.bay(n)
    const p = [
      [u - r, z],
      [u + r, z],
      ...Array.from({ length: 9 }, (_, k) => [
        u + Math.cos((k / 8) * Math.PI) * r,
        spring + Math.sin((k / 8) * Math.PI) * r,
      ]),
    ]
    for (let k = 1; k + 1 < p.length; k++)
      F.tri(
        [p[0][0], v + 0.03, p[0][1]],
        [p[k][0], v + 0.03, p[k][1]],
        [p[k + 1][0], v + 0.03, p[k + 1][1]],
        PART.dark,
      )
  }
  const c = z + height
  F.quad(
    [-w / 2, back, c],
    [w / 2, back, c],
    [w / 2, L.front, c],
    [-w / 2, L.front, c],
    face,
  )
}

/**
 * The gallery, closed at its south-west end by a wall to near its arches' crowns
 * (pp. 37, 40); the architrave of its half-columns of travertine (p. 33). It stands
 * on the wall below, its half-columns' fronts over the top course's (p. 33: "unter
 * den Halbsäulen liegt je ein Läufer") and its end piers and entablature within the
 * building's ends. Over its entablature a low attic, and the paving of the walk on its
 * vaults (p. 35).
 */
function gallery(F: Frame, L: Lines, d: Tabularium, face: THREE.Color) {
  const { w, end0, back, front, top } = L
  const G = F.sub(0, front, Math.PI)
  G.arcade(
    -end0,
    end0,
    0,
    T.g,
    FLOOR,
    [{ ...d.gallery, deep: T.pier }],
    L.B,
    face,
    face.clone().multiplyScalar(SHADE),
    undefined,
    0,
    C.travertine,
    false,
  )
  behind(F, L, FLOOR, L.capped - FLOOR - 0.02, face)
  for (const s of [-1, 1])
    F.box(s * (w / 2 - 0.9), s * (w / 2), back, front, FLOOR, top, face)
  G.box(-w / 2, w / 2, 0, 0.6, top, top + 1.1, face)
  G.box(-w / 2, w / 2, 0, T.g, top - 0.2, top, C.travertine)
}

/**
 * Behind it, the platform at the gallery's top over the substructures and the rooms
 * of the floor below (p. 42), round the corner left for Veiovis's temple; along the
 * north-west front a socle of travertine a little over the gallery's floor (p. 40). Its
 * south-west end, where it stands (to Veiovis's corner): three wall strips under
 * its top course, at the back walls of the gallery and of the rooms behind it and
 * further north-west, and a deep niche between the two north-western strips, its
 * lintel under the top course (pp. 37, 40).
 */
function platform(F: Frame, L: Lines, d: Tabularium, face: THREE.Color) {
  const { w, l, back, corner, top, end } = L
  // Its face to the gallery a little behind the gallery's back wall, not in its plane.
  solid(F, L, [-w / 2, corner, -l / 2, back - 0.05], FLOOR, top, face, C.travertine)
  if (d.notch)
    solid(F, L, [corner, w / 2, d.notch[3], back - 0.05], FLOOR, top, face, C.travertine)
  F.box(-w / 2, corner, -l / 2 - 0.3, -l / 2, FLOOR, 1.8, C.travertine, C.travertine)
  for (const v of L.strips)
    F.box(w / 2, w / 2 + 0.15, v - 0.75, v + 0.75, -F.deep, top - 0.3, face)
  F.box(w / 2, w / 2 + 0.25, end, back, top - 0.6, top, face)
  // Over the niche its lintel, a flat arch of wedges (p. 40), standing a little proud
  // of the wall.
  const under = top - 0.6 - T.niche.lintel
  F.box(
    w / 2,
    w / 2 + 0.08,
    L.niche[0] - 0.5,
    L.niche[1] + 0.5,
    under,
    under + T.niche.lintel,
    face,
  )
}

/** A roof's eaves, u0–u1 × v0–v1, and their height. */
type Eaves = [number, number, number, number, number]

const PITCH = 0.32

function tiled(F: Frame, [u0, u1, v0, v1, z]: Eaves, along: 'u' | 'v', seed: number) {
  F.roof(u0 - 0.5, u1 + 0.5, v0 - 0.5, v1 + 0.5, z, {
    along,
    tiles: C.roofTemple,
    pitch: PITCH,
    seed,
  })
}

/** Over the gallery and the range of rooms behind the second arcade, one roof. */
const frontRoof = (L: Lines): Eaves => [
  -L.w / 2,
  L.w / 2,
  L.back - T.rooms,
  L.front,
  L.top + 1.1 + L.s.h,
]

/** The lines of what stands round the court. */
function court(L: Lines, d: Tabularium, set: number, h: number) {
  const K = T.court
  const { w, l, top, back } = L
  const [c0, c1] = [-w / 2 + set + K.range, L.corner - set]
  const [v0, v1] = [-l / 2 + set, -l / 2 + set + K.range]
  const rooms = back - T.rooms
  const west = d.notch ? d.notch[3] + set : 0
  return { c0, c1, v0, v1, rooms, west, z: top, e: top + h }
}

/** The second arcade, standing on the first's attic, a range of rooms behind it. */
function arcade(
  F: Frame,
  L: Lines,
  d: Tabularium,
  { order }: NonNullable<Tabularium['upper']>,
  face: THREE.Color,
) {
  const { w, end0, back, top } = L
  const z1 = top + 1.1
  const G = F.sub(0, L.front, Math.PI)
  G.box(-w / 2, w / 2, 0.6, T.g, top, z1, face, face)
  const storey = { ...d.gallery, order, deep: T.pier }
  const z2 = G.arcade(
    -end0,
    end0,
    0,
    T.g,
    z1,
    [storey],
    L.B,
    face,
    face.clone().multiplyScalar(SHADE),
    undefined,
    0,
    face,
    false,
  )
  behind(F, L, z1, L.capped - FLOOR - 0.02, face)
  for (const s of [-1, 1])
    F.box(s * (w / 2 - 0.9), s * (w / 2), back, L.front, z1, z2, face)
  const rooms = back - T.rooms
  F.box(-w / 2, w / 2, rooms, back - 0.05, top, z2, face, null)
  lit(F.sub(0, rooms, Math.PI), -w / 2, w / 2, z2)
}

/** Small windows high in an outer wall, in a row from a to b. */
function lit(W: Frame, a: number, b: number, top: number) {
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

/**
 * Behind it the court, open to the sky, colonnades along two of its sides under the
 * eaves of the ranges behind them; a third range against Veiovis's corner, and
 * between that and the back a wall.
 */
function ranges(
  F: Frame,
  L: Lines,
  d: Tabularium,
  { order, h, set }: NonNullable<Tabularium['upper']>,
  face: THREE.Color,
) {
  const K = T.court
  const { w } = L
  const { c0, c1, v0, v1, rooms, west, z, e } = court(L, d, set, h)
  const storey: Storey = { h, order, open: true, lintel: true }
  F.box(-w / 2 + set, c1, v0, v1 - K.aisle, z, e, face, null)
  F.sub(0, v1, Math.PI).arcade(-c1, -c0, 0, K.aisle, z, [storey], K.bay, face, face)
  F.box(-w / 2 + set, c0 - K.aisle, v1 - K.aisle, rooms, z, e, face, null)
  F.sub(c0, 0, -Math.PI / 2).arcade(v1, rooms, 0, K.aisle, z, [storey], K.bay, face, face)
  lit(F.sub(0, v0, Math.PI), -c1, w / 2 - set, e)
  lit(F.sub(-w / 2 + set, 0, -Math.PI / 2), v0, rooms, e)
  if (!d.notch) return
  F.box(c1, w / 2 - set, west, rooms, z, e, face, null)
  lit(F.sub(w / 2 - set, 0, Math.PI / 2), -rooms, -west, e)
  F.box(c1 - 0.6, c1, v1, west, z, z + h * 0.6, face, C.travertine)
}

/** The eaves of the ranges' roofs, and which way each one's ridge runs. */
function rangeRoofs(
  L: Lines,
  d: Tabularium,
  { h, set }: NonNullable<Tabularium['upper']>,
): [Eaves, 'u' | 'v', number][] {
  const { c0, c1, v0, v1, rooms, west, e } = court(L, d, set, h)
  const { w } = L
  return [
    [[-w / 2 + set, c1, v0, v1, e], 'u', 0.55],
    [[-w / 2 + set, c0, v0, rooms - 0.5, e], 'v', 0.65],
    ...(d.notch
      ? ([[[c1, w / 2 - set, west, rooms - 0.5, e], 'u', 0.6]] as [Eaves, 'u', number][])
      : []),
  ]
}

function roofs(F: Frame, L: Lines, d: Tabularium, upper: NonNullable<Tabularium['upper']>) {
  for (const [at, along, seed] of rangeRoofs(L, d, upper)) tiled(F, at, along, seed)
}

// --- going up ---------------------------------------------------------------------------

/**
 * A frame whose ground can be raised on what is built, `up` metres: the frame's own base is
 * the ground's, drawn with the terrain's exaggeration, which what stands on it is not.
 */
class Site extends Frame {
  readonly up: number
  constructor(F: Frame, up = 0) {
    super(F.b, F.cx, F.cy, F.bearing, F.base)
    this.deep = F.deep
    this.up = up
  }
  override q(u: number, v: number, z: number, ...s: number[]) {
    return super.q(u, v, z + this.up, ...s)
  }
  override sub(u: number, v: number, turn = 0, dz = 0) {
    return new Site(super.sub(u, v, turn, dz), this.up)
  }
  /** A frame standing at (u, v) at height z of the building, over its level or under it. */
  on(u: number, v: number, z: number, turn = 0) {
    return new Site(super.sub(u, v, turn, Math.min(0, z)), Math.max(0, z))
  }
}

/** How far each part had got, a stage a line: by guess. */
interface Stage {
  /** Courses of the retaining wall, of 25. */
  wall: number
  /** Courses over the gallery's floor: the gallery's piers and back wall, and the concrete behind. */
  piers: number
  fill: number
}
const AT: Stage[] = [
  { wall: 1.4, piers: 0, fill: 0 },
  { wall: 5, piers: 0, fill: 0 },
  { wall: 10, piers: 0, fill: 0 },
  { wall: 14, piers: 0, fill: 0 },
  { wall: 19, piers: 0, fill: 0 },
  { wall: 23, piers: 0, fill: 0 },
  { wall: 25, piers: 3, fill: 1 },
  { wall: 25, piers: 10, fill: 7 },
  { wall: 25, piers: 14, fill: 12 },
  { wall: 25, piers: 14, fill: 16 },
]
/** The stage in which the platform is closed over, and the upper storey begun on it. */
const CLOSED = 10

type Rect = [number, number, number, number]
const ring = ([u0, u1, v0, v1]: Rect): Pt[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
]

/** Metres into the measure the shader's courses are in (`RAW.ashlar`), along and up. */
const along = (a: number, z: number) => (a * LIFT) / T.course / (z < 0 ? 1.5 : 1)
const upward = (z: number) =>
  2.5 + ((z + 15.3) * LIFT) / (z < 0 ? 15.3 / T.courses : T.course)

/** Upright faces of squared stone along a line of points. */
function stone(F: Frame, line: Pt[], z0: number, z1: number, col: THREE.Color) {
  if (z1 <= z0) return
  as(F, RAW.ashlar, () => {
    let s = 0
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i], line[i + 1]]
      const e = s + Math.hypot(q[0] - p[0], q[1] - p[1])
      const at = (g: Pt, a: number, z: number) => [...g, z, along(a, z0), upward(z), 0]
      F.skinQuad(at(p, s, z0), at(q, e, z0), at(q, e, z1), at(p, s, z1), col)
      s = e
    }
  })
}

/** A piece of a wall of squared stone; its front, `v1`, may lie back at its top. */
function ashlar(
  F: Frame,
  [u0, u1, v0, v1]: Rect,
  z0: number,
  z1: number,
  col: THREE.Color,
  lean = 0,
) {
  if (z1 <= z0) return
  const t = v1 - lean
  as(F, RAW.ashlar, () => {
    const [ka, kb] = [along(u0, z0), along(u1, z0)]
    const [a, b] = [upward(z0), upward(z1)]
    F.skinQuad(
      [u0, v1, z0, ka, a, 0],
      [u1, v1, z0, kb, a, 0],
      [u1, t, z1, kb, b, 0],
      [u0, t, z1, ka, b, 0],
      col,
    )
    F.skinQuad(
      [u0, v0, z0, ka, a, 0],
      [u1, v0, z0, kb, a, 0],
      [u1, v0, z1, kb, b, 0],
      [u0, v0, z1, ka, b, 0],
      col,
    )
    for (const u of [u0, u1]) {
      const [ca, cb, ct] = [v0, v1, t].map((v) => along(v, z0))
      F.skinQuad(
        [u, v0, z0, ca, a, 0],
        [u, v1, z0, cb, a, 0],
        [u, t, z1, ct, b, 0],
        [u, v0, z1, ca, b, 0],
        col,
      )
    }
    // Seen from above, its rows of blocks.
    const rows = (Math.round((v1 - v0) / 0.6) || 1) * LIFT - 0.002
    F.skinQuad(
      [u0, v0, z1, ka, 2.501, 0],
      [u1, v0, z1, kb, 2.501, 0],
      [u1, t, z1, kb, 2.5 + rows, 0],
      [u0, t, z1, ka, 2.5 + rows, 0],
      col,
    )
  })
}

/**
 * A wall going up in whole blocks from `z0`, the courses each has reached given by `up`
 * and its ends racked back; `lean` how far its face lies back at a height.
 */
function courses(
  F: Frame,
  [u0, u1, v0, v1]: Rect,
  z0: number,
  high: number,
  up: (u: number) => number,
  col: THREE.Color,
  lean: (z: number) => number = () => 0,
) {
  const n = Math.max(1, Math.round((u1 - u0) / ((BLOCK * T.course) / LIFT)))
  const w = (u1 - u0) / n
  const all = Array.from({ length: n }, (_, j) => Math.round(up(u0 + (j + 0.5) * w)))
  const low = Math.max(0, Math.min(...all))
  const piece = (a: number, b: number, k0: number, k1: number) => {
    const [z, y] = [z0 + k0 * high, z0 + k1 * high]
    ashlar(F, [a, b, v0, v1 - lean(z)], z, y, col, lean(y) - lean(z))
  }
  if (low > 0) piece(u0, u1, 0, low)
  for (let k = low; k < Math.max(...all); k++)
    for (const [on, a, b] of runs(n, (j) => all[j] > k))
      if (on) piece(u0 + a * w, u0 + b * w, k, k + 1)
}

/** An arch of cut stone from sa to sb, `depth` deep back from v, up to level courses at `top`. */
function arch(
  F: Frame,
  sa: number,
  sb: number,
  [v0, v1]: Pt,
  spring: number,
  crown: number,
  top: number,
  col: THREE.Color,
) {
  const n = 8
  const m = (sa + sb) / 2
  const p = (k: number): Pt => {
    const t = Math.PI * (1 - k / n)
    return [m + (Math.cos(t) * (sb - sa)) / 2, spring + Math.sin(t) * (crown - spring)]
  }
  as(F, RAW.ashlar, () => {
    for (let k = 0; k < n; k++) {
      const [a, b] = [p(k), p(k + 1)]
      const at = (g: Pt, v: number, z: number) => [g[0], v, z, along(g[0], 1), upward(z), 0]
      for (const v of [v0, v1])
        F.skinQuad(at(a, v, a[1]), at(b, v, b[1]), at(b, v, top), at(a, v, top), col)
      F.skinQuad(
        [a[0], v0, a[1], along(k * 0.7, 1), 2.5, 0],
        [b[0], v0, b[1], along(k * 0.7 + 0.7, 1), 2.5, 0],
        [b[0], v1, b[1], along(k * 0.7 + 0.7, 1), 2.5 + LIFT * 2, 0],
        [a[0], v1, a[1], along(k * 0.7, 1), 2.5 + LIFT * 2, 0],
        col,
      )
    }
  })
  ashlar(F, [sa, sb, v0, v1], top - 0.01, top, col)
}

/** A rounded vault's centring over a rectangle, boarded: its axis along `axis`. */
function boards(
  F: Frame,
  [u0, u1, v0, v1]: Rect,
  spring: number,
  crown: number,
  axis: 'u' | 'v',
  seed: number,
  ribs = true,
) {
  const n = 7
  const [a0, a1, c0, c1] = axis === 'v' ? [v0, v1, u0, u1] : [u0, u1, v0, v1]
  const at = (a: number, k: number, d = 0) => {
    const t = Math.PI * (1 - k / n)
    const c = (c0 + c1) / 2 + Math.cos(t) * ((c1 - c0) / 2 - d)
    const z = spring + Math.sin(t) * (crown - spring) - d
    return axis === 'v' ? [c, a, z] : [a, c, z]
  }
  const m = Math.max(1, Math.round((a1 - a0) / 2.6))
  for (let j = 0; j < m; j++) {
    const [p, q] = [a0 + ((a1 - a0) * j) / m, a0 + ((a1 - a0) * (j + 1)) / m]
    for (let k = 0; k < n; k++)
      F.quad(
        at(p, k),
        at(p, k + 1),
        at(q, k + 1),
        at(q, k),
        COL.plank[Math.floor(lag(seed + j * 5 + k * 3) * 3)],
      )
  }
  if (!ribs) return
  for (const a of [a0 + 0.1, a1 - 0.1]) {
    for (let k = 0; k < n; k++) beam(F, at(a, k, 0.1), at(a, k + 1, 0.1), 0.18, SITE.timber)
    beam(F, at(a, 0, 0.1), at(a, n, 0.1), 0.2, SITE.timber)
  }
}

/** A cloister vault's centring over a bay of the gallery, its four sides boarded. */
function cloister(
  F: Frame,
  [u0, u1, v0, v1]: Rect,
  spring: number,
  crown: number,
  seed: number,
) {
  const n = 3
  const at = (k: number) => {
    const t = k / n
    const [mu, mv] = [((u1 - u0) / 2) * t, ((v1 - v0) / 2) * t]
    const z = spring + Math.sqrt(1 - (1 - t) ** 2) * (crown - spring)
    return ring([u0 + mu, u1 - mu, v0 + mv, v1 - mv]).map((p) => [...p, z])
  }
  for (let k = 0; k < n; k++) {
    const [a, b] = [at(k), at(k + 1)]
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      F.quad(a[i], a[j], b[j], b[i], COL.plank[Math.floor(lag(seed + k * 3 + i) * 3)])
    }
  }
}

/**
 * The rooms and shafts in the mass behind the gallery (Delbrück, fig. 23 and Tafeln III, V,
 * measured off them), red tufa where they were used and bare concrete, its boards' marks
 * left on it, where they were sealed: the stage in which each is under its centring, and
 * the stage in which it is vaulted over.
 */
interface Hollow {
  at: Rect
  /** Of cut stone, or cast against boards. */
  faced: boolean
  /** Its floor's height, once a storey is vaulted under it. */
  floor?: number
  spring: number
  crown: number
  axis: 'u' | 'v'
  centred: number
  vaulted: number
}
function hollows(L: Lines): Hollow[] {
  const wall = L.back - T.back
  const chamber = (n: number, centred: number): Hollow => {
    const u = L.bay(n)
    return {
      at: [u - 2.35, u + 2.35, wall - 4.7, wall],
      faced: true,
      ...{ spring: 7, crown: 9.4, axis: 'v', centred, vaulted: centred + 1 },
    }
  }
  const sealed = (at: Rect, axis: 'u' | 'v', centred: number, crown = 9.7): Hollow => ({
    ...{ at, faced: false, spring: crown - 1.9, crown, axis },
    ...{ centred, vaulted: centred + 1 },
  })
  const north = [-14.3, -8.6, -2.9, 2.8].map((v, i): Hollow => ({
    at: [-33.4, -23.9, v, v + 4.9],
    faced: true,
    ...{
      spring: 8.2,
      crown: 9.6,
      axis: 'u',
      centred: i > 1 ? 8 : 9,
      vaulted: i > 1 ? 9 : 10,
    },
  }))
  return [
    chamber(11, 8),
    chamber(10, 8),
    chamber(9, 8),
    chamber(4, 9),
    chamber(3, 9),
    sealed([-3.6, 9.6, 7.4, 13.7], 'u', 9),
    sealed([-3.2, 6, -1.9, 5.2], 'v', 8, 7),
    sealed([-22, -15.5, 3.9, 8.8], 'v', 9),
    sealed([-22, -15.5, -5.5, 1.9], 'v', 9),
    // The head of the great stair's two flights.
    { ...sealed([16.9, 20.5, -2.5, 8.6], 'v', 9), faced: true },
    ...north,
    { ...north[0], at: [-33.4, -23.2, 9.6, 14.5], centred: 8, vaulted: 9 },
  ]
}

/** The mass behind the gallery in the parts its gangs work in, each at its own height. */
function parts(L: Lines): { ring: Pt[]; ahead: number }[] {
  const { w, l, back, corner, end } = L
  const front = back - T.back
  const [out, edge] = [w / 2 - 1.2, -l / 2 + 1.2]
  const [a, b] = L.niche
  const inside = w / 2 - T.niche.deep
  return [
    {
      ahead: 1,
      ring: [
        [13.2, end + 1.2],
        [out, end + 1.2],
        [out, a - 0.5],
        [inside, a - 0.5],
        [inside, b + 0.5],
        [out, b + 0.5],
        [out, front],
        [13.2, front],
      ],
    },
    {
      ahead: 0,
      ring: [
        [-9.6, edge],
        [corner - 1.2, edge],
        [corner - 1.2, end + 1.2],
        [13.2, end + 1.2],
        [13.2, front],
        [-9.6, front],
      ],
    },
    { ahead: -1, ring: ring([-22.6, -9.6, edge, front]) },
    { ahead: 0, ring: ring([-out, -22.6, edge, front]) },
  ]
}

/** Whether a rectangle's middle lies in a part of the mass. */
const inPart = (r: Pt[], [u0, u1, v0, v1]: Rect) => {
  const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2]
  const us = r.map((p) => p[0])
  const vs = r.map((p) => p[1])
  return (
    u > Math.min(...us) && u < Math.max(...us) && v > Math.min(...vs) && v < Math.max(...vs)
  )
}

/** Its thirteen years, and what lies about it in them. */
function rising(F: Site, L: Lines, d: Tabularium, face: THREE.Color, during: During) {
  const b = F.b
  b.occludes = true
  for (let i = 0; i < 6; i++) during(i, i, () => below(F, L, i))
  // The wall to its full height, bare, and stuccoed from the south-west.
  during(6, LAST, () => {
    body(F, L, 0.02, SPERONE)
    openings(F, L, d)
  })
  during(8, LAST, () => forumFace(F, L, -L.w / 2, L.w / 2, face))
  during(7, 7, () => forumFace(F, L, 3, L.w / 2, face))
  for (const [i, u1] of [
    [6, L.w / 2],
    [7, 3],
  ])
    during(i, i, () => bareFace(F, L, -L.w / 2, u1))
  for (let i = 6; i < CLOSED; i++) during(i, i, () => storey(F, L, i))
  during(CLOSED, LAST, () => {
    gallery(F, L, d, face)
    platform(F, L, d, face)
  })
  if (d.upper) above(F, L, d, d.upper, face, during)
  // What lies about a site is too slight to darken what is round it.
  b.occludes = false
  for (let i = 0; i < STAGES; i++) during(i, i, () => about(F, L, i, face))
}

/** The retaining wall bare of stucco, under its projecting headers. */
function bareFace(F: Frame, L: Lines, u0: number, u1: number) {
  const { l, drop } = L
  const lean = (z: number) => l / 2 - L.faceAt(z)
  ashlar(F, [u0, u1, l / 2 - 1.8, l / 2], -F.deep - 6, -drop, SPERONE)
  ashlar(F, [u0, u1, l / 2 - 1.8, l / 2], -drop, -T.course, SPERONE, lean(-T.course))
  ashlar(F, [u0, u1, l / 2 - 1.8, l / 2 + 0.15], -T.course, FLOOR, SPERONE)
}

/**
 * The retaining wall going up out of its trench, its outer row grey and the rows behind it
 * red, and the concrete packed in behind it a course later, up to the hillside.
 */
function below(F: Site, L: Lines, i: number) {
  const { w, l, drop } = L
  const high = drop / T.courses
  const lean = (z: number) => l / 2 - L.faceAt(z)
  const wall = AT[i].wall
  /** Further on to the south-west, where the stone comes in. */
  const up = (u: number) => {
    const t = u / w + 0.5
    const wave = Math.sin(u * 0.16 + i * 1.7) * 0.7 + (t - 0.55) * (i ? 2.4 : 4.4)
    return Math.max(i ? 1 : 0, Math.min(T.courses - 1, wall + wave))
  }
  // Its footing, a course under the ground and deeper by Concord.
  const [f0, f1] = [i ? -w / 2 : -9, w / 2]
  ashlar(F, [f0, f1, l / 2 - 2.6, l / 2 + 0.35], -F.deep - 6, -drop + 0.02, SITE.core)
  if (!i) {
    // The trench for the rest, the first of its concrete boxed in.
    flat(F, ring([-w / 2, f0, l / 2 - 3.4, l / 2 + 0.8]), -drop - 0.02, RAW.earth, COL.pit)
    planks(
      F,
      [
        [f0 - 0.05, l / 2 - 2.6],
        [f0 - 0.05, l / 2 + 0.4],
      ],
      -drop - 0.4,
      -drop + 0.3,
      3,
    )
  }
  courses(F, [-w / 2, w / 2, l / 2 - 0.6, l / 2], -drop, high, up, SPERONE, lean)
  courses(
    F,
    [-w / 2, w / 2, l / 2 - 1.8, l / 2 - 0.6],
    -drop,
    high,
    (u) => up(u - 1.7) - 0.4,
    RED,
    lean,
  )
  if (!i) return
  // The ends, up the slope beside the Clivus and the north-east street.
  for (const s of [-1, 1]) {
    const E = F.sub(s * (w / 2), l / 2 - 1.8, (s * Math.PI) / 2)
    const at = (u: number) => up((s * w) / 2) - Math.abs(u) * 0.04
    const [a, b] = s > 0 ? [0, 24] : [-24, 0]
    courses(E as Frame, [a, b, -1.1, 0], -drop, high, at, SPERONE)
  }
  // The concrete, a stretch to each gang.
  const inner = l / 2 - 1.8
  const cuts = [-w / 2 + 1, -14.4, 3, 15.6, 21.8, w / 2 - 1]
  const passage = i === 4
  const behind = passage ? inner - 5 : inner
  const levels = cuts.slice(1).map((c, k) => {
    const low = Math.min(up(cuts[k]), up((c + cuts[k]) / 2), up(c))
    return -drop + Math.max(0.4, Math.floor(low - (k % 2 ? 1 : 0.6))) * high
  })
  const stair = L.bay(9)
  const steps = (v: number) => -drop + (l / 2 - 1 - v) * Math.tan((29 * Math.PI) / 180)
  levels.forEach((z, k) => {
    const [a, c] = [cuts[k], cuts[k + 1]]
    // The great stair's shaft, open until it is vaulted over from its foot up.
    const from = Math.min(
      inner - 0.4,
      l / 2 - 1 - (z - 4.2 + drop) / Math.tan((29 * Math.PI) / 180),
    )
    const shaft: Rect = [stair - 1, stair + 1, 5, Math.min(behind - 0.4, from)]
    const open = k === 3 && shaft[3] > 7
    flat(
      F,
      ring([a, c, -6, behind]),
      z,
      RAW.concrete,
      COL.concrete,
      open ? [ring(shaft)] : [],
    )
    if (open) {
      stone(
        F,
        [
          [shaft[0], shaft[2]],
          [shaft[0], shaft[3]],
        ],
        -drop,
        z,
        RED,
      )
      stone(
        F,
        [
          [shaft[1], shaft[2]],
          [shaft[1], shaft[3]],
        ],
        -drop,
        z,
        RED,
      )
      stone(
        F,
        [
          [shaft[0], shaft[3]],
          [shaft[1], shaft[3]],
        ],
        -drop,
        z,
        RED,
      )
    }
    if (k) {
      const other = levels[k - 1]
      const [lo, hi] = [Math.min(z, other), Math.max(z, other)]
      if (hi - lo > 0.1)
        planks(
          F,
          [
            [a, behind],
            [a, behind - 6],
            [a, behind - 13],
            [a, -3],
          ],
          lo,
          hi + 0.15,
          k + i * 5,
        )
    }
    // Rubble and mortar brought up for the next lift.
    for (let j = 0; j < 3; j++) {
      const v = behind - 1.6 - lag(k * 7 + j + i) * 3
      const u = a + (c - a) * (0.2 + lag(k * 5 + j * 3 + i * 2) * 0.6)
      if (open && Math.abs(u - stair) < 2.4) continue
      if (slope(v) > z - 0.2) continue
      const r = 0.6 + lag(j + k + i) * 0.6
      heap(F.on(u, v, z), r, r * 0.6, j % 2 ? COL.rubble : COL.pozzolana, j + k, 0)
    }
  })
  for (let k = 0; k < 24; k++) {
    const v = l / 2 - 1.2 - k * 0.72
    if (steps(v) > levels[3] - 0.4 || v < 6) break
    F.box(stair - 1, stair + 1, v - 0.75, v, steps(v) - 0.5, steps(v), C.travertine)
  }
  if (passage) windowPassage(F, L, inner, levels)
}

/** The hillside's height under the building, metres from its level, as the ground's survey has it. */
function slope(v: number) {
  const at = [-2, 2, 6, 10, 14, 18, 22]
  const z = [-0.4, -2.2, -5.1, -8.5, -11.6, -14, -15.2]
  if (v <= at[0]) return 0
  for (let k = 1; k < at.length; k++)
    if (v < at[k]) return z[k - 1] + ((z[k] - z[k - 1]) * (v - at[k - 1])) / 4
  return -15.3
}

/**
 * The passage behind the wall, two-thirds of the way up it, open before it is vaulted:
 * five low piers of red tufa, "so weit auseinander, als sie breit sind", that carry the
 * gallery's (Delbrück, p. 30), and the centring going up over its south-western bays.
 */
function windowPassage(F: Site, L: Lines, inner: number, levels: number[]) {
  const floor = -7.3
  const rear = inner - 5
  const [a, b] = [L.bay(4) - 1.5, L.bay(9) + 3]
  flat(F, ring([a, b, rear, inner]), floor, RAW.concrete, COL.concrete)
  stone(
    F,
    [
      [a, rear],
      [b, rear],
    ],
    floor,
    Math.max(...levels),
    RED,
  )
  // Either side of it, solid.
  for (const [u0, u1, z] of [
    [-L.w / 2 + 1, a, levels[0]],
    [b, L.w / 2 - 1, levels[4]],
  ]) {
    flat(F, ring([u0, u1, rear, inner]), z, RAW.concrete, COL.concrete)
    const u = u0 === b ? u0 : u1
    stone(
      F,
      [
        [u, rear],
        [u, inner],
      ],
      floor,
      z,
      RED,
    )
  }
  for (let n = 4; n < 9; n++) {
    const u = L.bay(n) + L.B / 2
    ashlar(
      F,
      [u - 1.5, u + 1.5, inner - 3, inner],
      floor,
      floor + (n < 7 ? 5 : 4) * 0.61,
      RED,
    )
  }
  for (let n = 7; n < 10; n++)
    boards(F, [L.bay(n) - 1.6, L.bay(n) + 1.6, inner - 3, inner], -4.9, -3.2, 'v', n)
  boards(F, [L.bay(7) - 1.6, b, rear, inner - 3], -4.7, -3.3, 'u', 31)
}

/** The gallery's storey and what is behind it going up, in the years before it is closed. */
function storey(F: Site, L: Lines, i: number) {
  const { w, l, back, front, end0, B, pier, end, corner } = L
  const s = AT[i]
  const h = T.course
  const rear = back - T.back
  /** Behind to the north-east. */
  const later = (u: number, by = 2) => ((w / 2 - u) / w) * by
  /** The last bay, from the south-west, whose arches stand; and those under centring. */
  const arched = i < 8 ? 0 : i === 8 ? 5 : 11
  const centred = i === 8 ? 8 : 0
  const from = (n: number) => 12 - n
  const top = (n: number) => Math.min(16, n) * h + FLOOR
  const z = (c: number) => Math.min(L.top - 0.02, top(c))

  // The paving's bed, and the gallery's piers with their half-columns.
  flat(
    F,
    ring([-w / 2, w / 2, rear, l / 2 - 0.4]),
    FLOOR + 0.02,
    RAW.concrete,
    COL.concrete,
  )
  const impost = 10
  const rises = (k: number) => {
    const u = -end0 + k * B
    const done = from(k) < arched || k === 11 ? 1 : 0
    return Math.max(
      1,
      Math.round(s.piers - (done && i > 7 ? 0 : later(u, i === 6 ? 2.6 : i === 7 ? 4 : 3))),
    )
  }
  for (let k = 0; k <= 11; k++) {
    const u = -end0 + k * B
    const n = rises(k)
    const low = Math.min(n, impost)
    ashlar(
      F,
      [u - pier / 2, u + pier / 2, front - T.pier, front],
      FLOOR,
      FLOOR + low * h,
      SPERONE,
    )
    if (n >= impost)
      F.box(
        u - pier / 2 - 0.08,
        u + pier / 2 + 0.08,
        front - T.pier - 0.08,
        front + 0.06,
        z(impost) - 0.45,
        z(impost),
        C.travertine,
        C.travertine,
        true,
      )
    if (n > impost)
      ashlar(
        F,
        [u - pier / 2, u + pier / 2, front - T.pier, front],
        z(impost),
        Math.min(L.capped, z(n)),
        SPERONE,
      )
    const r = L.half / 2
    const cut = Math.min(L.capped - 0.6, z(n))
    F.drum(u, front + r * 0.2, r, r * 0.88, FLOOR, cut, 10, SPERONE)
    // The Doric capital, lifted finished.
    if (n >= 14)
      F.box(
        u - r * 1.25,
        u + r * 1.25,
        front - 0.1,
        front + r * 1.45,
        L.capped - 0.6,
        L.capped,
        C.travertine,
        C.travertine,
        true,
      )
  }
  for (let n = 1; n <= 11; n++) {
    const [sa, sb] = [L.bay(n) - L.span / 2, L.bay(n) + L.span / 2]
    if (from(n) <= arched)
      arch(F, sa, sb, [front - T.pier, front], L.spring, L.crown, L.capped, SPERONE)
    const under = from(n) > arched - 2 && from(n) <= centred
    if (under) {
      boards(F, [sa, sb, front - T.pier, front], L.spring, L.crown - 0.04, 'v', n)
      for (const u of [sa + 0.15, sb - 0.15])
        for (const v of [front - 0.2, front - T.pier + 0.2])
          beam(F, [u, v, FLOOR], [u, v, L.spring], 0.18, SITE.pole)
    }
  }
  if (i === 9) {
    // The travertine architrave, laid as flat arches; the vaults from the south-west, cast
    // over the first of the bays, boarded over the next and their centring still to come.
    const laid = -end0 + 4 * B
    F.box(
      laid,
      w / 2 - 0.25,
      front - T.pier,
      front + 0.12,
      L.capped,
      L.capped + 0.55,
      C.travertine,
    )
    const cast = -end0 + 7 * B
    F.box(
      cast,
      w / 2 - 0.25,
      back,
      front - T.pier,
      L.capped - 0.4,
      L.capped + 0.3,
      COL.concrete,
      null,
      true,
    )
    flat(
      F,
      ring([cast, w / 2 - 0.25, back, front - T.pier]),
      L.capped + 0.3,
      RAW.concrete,
      COL.concrete,
    )
    planks(
      F,
      [
        [cast - 0.05, back],
        [cast - 0.05, front - T.pier],
      ],
      L.capped - 0.3,
      L.capped + 0.45,
      5,
    )
    for (let n = 4; n <= 7; n++) {
      const u = L.bay(n)
      cloister(
        F,
        [u - L.span / 2, u + L.span / 2, back, front - T.pier],
        L.spring,
        L.crown,
        n,
      )
    }
  }

  // The gallery's back wall, open to the chambers.
  const level = Math.min(16, s.fill + 1.4)
  const backAt = (u: number) => level - later(u, i === 6 ? 1 : 2)
  let u = -w / 2
  for (const n of [...T.open, 99]) {
    const [sa, sb] =
      n > 90 ? [w / 2, w / 2] : [L.bay(n) - L.span / 2, L.bay(n) + L.span / 2]
    courses(F, [u, sa, rear, back], FLOOR, h, backAt, SPERONE)
    if (n < 90 && backAt(L.bay(n)) > 11.5)
      arch(
        F,
        sa,
        sb,
        [rear, back],
        L.spring,
        L.crown,
        Math.max(L.crown + 0.35, z(Math.floor(backAt(L.bay(n))))),
        SPERONE,
      )
    u = sb
  }

  // The outer walls round the rest, of sperone, on travertine to the north-west.
  const outer = (
    at: [number, number],
    turn: number,
    len: number,
    seed: number,
    gap?: Pt,
  ) => {
    const E = F.sub(at[0], at[1], turn) as Frame
    const up = (a: number) =>
      Math.max(s.fill + 1, level + Math.sin(a * 0.3 + seed + i) * 0.8)
    const pieces: Pt[] = gap
      ? [
          [0, gap[0]],
          [gap[1], len],
        ]
      : [[0, len]]
    for (const [a, c] of pieces) courses(E, [a, c, -1.2, 0], FLOOR, h, up, SPERONE)
  }
  // Along each from its left as one faces it from outside.
  outer([w / 2, back], Math.PI / 2, back - end, 1, [back - L.niche[1], back - L.niche[0]])
  outer([w / 2, end], Math.PI, w / 2 - corner + 1.2, 2)
  outer([corner, end], Math.PI / 2, end + l / 2, 3)
  outer([corner, -l / 2], Math.PI, corner + w / 2, 4)
  outer([-w / 2, -l / 2], -Math.PI / 2, back + l / 2, 5)
  F.box(-w / 2, corner, -l / 2 - 0.3, -l / 2, FLOOR, i > 6 ? 1.8 : 1.1, C.travertine)
  for (const v of L.strips)
    ashlar(
      F,
      [w / 2, w / 2 + 0.15, v - 0.75, v + 0.75],
      -F.deep,
      FLOOR + (level - 1) * h,
      SPERONE,
    )

  mass(F, L, i, z)
}

/** The concrete behind the gallery at stage i, and the rooms and shafts left in it. */
function mass(F: Site, L: Lines, i: number, z: (courses: number) => number) {
  const all = hollows(L)
  for (const [p, part] of parts(L).entries()) {
    const top = z(AT[i].fill + part.ahead * (i === 9 ? 0 : i === 6 ? 0.5 : 1))
    const mine = all.filter((h) => inPart(part.ring, h.at))
    const open = mine.filter((h) => i < h.vaulted)
    flat(
      F,
      part.ring,
      top,
      RAW.concrete,
      COL.concrete,
      open.map((h) => ring(h.at)),
    )
    // Its sides to its neighbours, behind boards.
    const us = part.ring.map((q) => q[0])
    if (p && i < 9)
      planks(
        F,
        [-20, -10, 0, 10, 15.6]
          .filter((v) => p > 1 || v > 0)
          .map((v): Pt => [Math.max(...us), v]),
        top - 0.6,
        top + 0.7,
        p * 7 + i,
      )
    for (const [k, h] of open.entries()) {
      const line = [...ring(h.at), ring(h.at)[0]]
      if (h.faced) stone(F, line, FLOOR, top, RED)
      else upright(F, line, FLOOR, top, RAW.concrete, COL.concrete)
      flat(F, ring(h.at), FLOOR + 0.03, RAW.earth, h.faced ? COL.concrete : COL.earth)
      if (i >= h.centred)
        boards(F, h.at, h.spring, Math.min(h.crown, top + 1.5), h.axis, k + i * 3)
      else if (!h.faced && i > 6) planks(F, line, top - 0.6, top + 0.35, k + i)
      // A lower storey of rooms vaulted at half their height, its centring in and struck.
      if (h.at[1] < -22.6 && h.at[3] < 9 && i === 7) boards(F, h.at, 3.2, 4.7, 'u', k * 3)
      if (h.at[1] < -22.6 && h.at[3] < 9 && i > 7)
        flat(F, ring(h.at), 5.3, RAW.concrete, COL.concrete)
    }
    // For the next lift.
    const vs = part.ring.map((q) => q[1])
    for (let j = 0; j < 7; j++) {
      const u =
        Math.min(...us) +
        1.5 +
        lag(j * 3 + p * 11 + i) * (Math.max(...us) - Math.min(...us) - 3)
      const v =
        Math.min(...vs) +
        1.5 +
        lag(j * 5 + p * 7 + i * 2) * (Math.max(...vs) - Math.min(...vs) - 3)
      const clear = ([a, b, c, e]: Rect, m = 1.7) =>
        u < a - m || u > b + m || v < c - m || v > e + m
      if (!mine.every((h) => clear(h.at)) || !clear([L.corner - 1, 40, -40, L.end + 1]))
        continue
      const r = 0.8 + lag(j + p) * 0.7
      heap(
        F.on(u, v, top),
        r,
        r * 0.6,
        [COL.rubble, COL.pozzolana, COL.lime][j % 3],
        j + p,
        0,
      )
    }
  }
}

/**
 * The upper storey, whose form is a guess in the finished building too: its walls begun on
 * the paved platform, its ranges up and its second arcade on centring, then its roofs.
 */
function above(
  F: Site,
  L: Lines,
  d: Tabularium,
  upper: NonNullable<Tabularium['upper']>,
  face: THREE.Color,
  during: During,
) {
  const { w, end0, B, pier, front, back, top } = L
  const h = T.course
  const z1 = top + 1.1
  const K = court(L, d, upper.set, upper.h)
  const { aisle } = T.court
  const rooms = back - T.rooms
  /** A range's four walls, in courses. */
  const range = ([u0, u1, v0, v1]: Rect, z: number, up: (u: number) => number) => {
    courses(F, [u0, u1, v0, v0 + 0.9], z, h, up, SPERONE)
    courses(F, [u0, u1, v1 - 0.9, v1], z, h, up, RED)
    for (const u of [u0 + 0.9, u1]) {
      const E = F.sub(u, v0 + 0.9, Math.PI / 2) as Frame
      courses(E, [-(v1 - v0 - 1.8), 0, -0.9, 0], z, h, () => up(u), SPERONE)
    }
  }
  /** Piers of the second arcade, `up` courses of them. */
  const piers = (up: (k: number) => number) => {
    for (let k = 0; k <= 11; k++) {
      const u = -end0 + k * B
      const n = Math.max(0, Math.round(up(k)))
      const t = Math.min(z1 + L.capped - FLOOR, z1 + n * h)
      ashlar(F, [u - pier / 2, u + pier / 2, front - T.pier, front], z1, t, SPERONE)
      F.drum(u, front + L.half * 0.08, L.half * 0.42, L.half * 0.37, z1, t, 10, SPERONE)
    }
  }
  const ledge = () => F.box(-w / 2, w / 2, back, front - 0.6, top, z1, SPERONE)
  const upperRooms: Rect = [-w / 2, w / 2, rooms, back]
  during(10, 10, () => {
    ledge()
    piers((k) => 2 + k * 0.35)
    range(upperRooms, top, (u) => 4 + (u / w) * 3)
    range([-w / 2 + upper.set, K.c1, K.v0, K.v1 - aisle], top, (u) => 3 + (u / w) * 3)
    range([-w / 2 + upper.set, K.c0 - aisle, K.v1 - aisle, rooms], top, () => 2)
    if (d.notch) range([K.c1, w / 2 - upper.set, K.west, rooms], top, () => 5)
  })
  during(11, 11, () => {
    ledge()
    piers((k) => (k > 5 ? 15 : 10 + k * 0.4))
    const up = z1 - FLOOR
    for (let n = 3; n <= 11; n++) {
      const [sa, sb] = [L.bay(n) - L.span / 2, L.bay(n) + L.span / 2]
      if (n > 6)
        arch(
          F,
          sa,
          sb,
          [front - T.pier, front],
          L.spring + up,
          L.crown + up,
          L.capped + up,
          SPERONE,
        )
      if (n > 8) continue
      boards(F, [sa, sb, front - T.pier, front], L.spring + up, L.crown + up - 0.04, 'v', n)
      for (const u of [sa + 0.15, sb - 0.15])
        beam(
          F,
          [u, front - T.pier / 2, z1],
          [u, front - T.pier / 2, L.spring + up],
          0.2,
          SITE.pole,
        )
    }
    range(upperRooms, top, (u) => 14 + (u / w) * 5)
  })
  during(11, LAST, () => ranges(F, L, d, upper, face))
  during(11, 11, () => {
    for (const [at, along] of rangeRoofs(L, d, upper)) rafters(F, at, along)
  })
  during(12, LAST, () => {
    arcade(F, L, d, upper, face)
    roofs(F, L, d, upper)
    rafters(F, frontRoof(L), 'u')
    eaves(F, frontRoof(L), 0.52)
  })
}

/** A hipped roof's timbers: ties and rafters under its ridge, and battens over them. */
function rafters(F: Frame, [u0, u1, v0, v1, z]: Eaves, along: 'u' | 'v') {
  const [a0, a1, c0, c1] = along === 'v' ? [v0, v1, u0, u1] : [u0, u1, v0, v1]
  const P = (a: number, c: number, y: number) => (along === 'v' ? [c, a, y] : [a, c, y])
  const [half, mid] = [(c1 - c0) / 2, (c0 + c1) / 2]
  const e = Math.min(half, (a1 - a0) / 2)
  const rise = half * PITCH
  const n = Math.round((a1 - a0) / 1.8)
  for (let j = 0; j <= n; j++) {
    const a = a0 + ((a1 - a0) * j) / n
    const t = Math.min(1, Math.min(a - a0, a1 - a) / e)
    for (const s of [-1, 1])
      if (t > 0.05)
        beam(
          F,
          P(a, mid + s * half, z),
          P(a, mid + s * half * (1 - t), z + rise * t),
          0.18,
          SITE.timber,
        )
    if (j % 2 && t === 1) beam(F, P(a, c0, z), P(a, c1, z), 0.24, SITE.timber)
  }
  if (a1 - a0 > 2 * e)
    beam(F, P(a0 + e, mid, z + rise), P(a1 - e, mid, z + rise), 0.26, SITE.timber)
  for (const a of [a0, a1])
    for (const s of [-1, 1])
      beam(
        F,
        P(a, mid + s * half, z),
        P(a + (a === a0 ? e : -e), mid, z + rise),
        0.24,
        SITE.timber,
      )
  for (const t of [0.35, 0.7])
    for (const s of [-1, 1])
      beam(
        F,
        P(a0 + e * t, mid + s * half * (1 - t), z + rise * t + 0.1),
        P(a1 - e * t, mid + s * half * (1 - t), z + rise * t + 0.1),
        0.13,
        SITE.pole,
      )
}

/** Tiles laid from the eaves so far up a hipped roof along u. */
function eaves(F: Frame, [u0, u1, v0, v1, z]: Eaves, share: number) {
  const o = 0.5
  const half = (v1 - v0) / 2 + o
  const mid = (v0 + v1) / 2
  const run = Math.hypot(half, half * PITCH)
  const at = (u: number, s: number, t: number, a: number) => [
    u,
    mid + s * half * (1 - t),
    z + half * PITCH * t + 0.12,
    ...[a, run * (1 - t), run],
  ]
  const look = F.b.look
  F.b.look = SKIN.roof * 10 + 0.4
  const [a, b, e] = [u0 - o, u1 + o, half * share]
  for (const s of [-1, 1])
    F.skinQuad(
      at(a, s, 0, a),
      at(b, s, 0, b),
      at(b - e, s, share, b - e),
      at(a + e, s, share, a + e),
      C.roofTemple,
    )
  for (const [c, k] of [
    [a, 1],
    [b, -1],
  ])
    F.skinQuad(
      at(c, -1, 0, 0),
      at(c, 1, 0, 2 * half),
      at(c + k * e, 1, share, 2 * half - e),
      at(c + k * e, -1, share, e),
      C.roofTemple,
    )
  F.b.look = look
}

/** The ground on the saddle behind it, metres from its level: a plane fitted to the survey. */
const saddle = (u: number, v: number) => 0.4 + 0.085 * u - 0.11 * (v + 30)

/** What lies about the works in stage i: the yards at its foot and on the saddle, and its cranes. */
function about(F: Site, L: Lines, i: number, face: THREE.Color) {
  const { l, drop, w } = L
  const foot = (u: number, v: number, turn = 0) => F.on(u, v, -drop, turn)
  const upon = (u: number, v: number, turn = 0) => F.sub(u, v, turn, saddle(u, v) + 0.02)
  if (!i) ruins(F)
  // At its foot: stone off the carts, and some being squared.
  if (i < 9) {
    const rows = [5, 7, 7, 6, 6, 4, 3, 2, 1][i]
    for (let j = 0; j < rows; j++)
      stack(
        foot(31 - (j % 4) * 6.4, 28.6 + Math.floor(j / 4) * 3, (lag(j + i) - 0.5) * 0.12),
        SPERONE,
        3,
        j < rows - 1 ? 2 : 1,
        j * 7 + i,
      )
    for (let j = 0; j < 4; j++) {
      const S = foot(4.5 - j * 2.7, 26.4 + (j % 2) * 2.2, (lag(j + 40) - 0.5) * 1.1)
      heap(S, 1.3 + lag(j) * 0.4, 0.08, COL.chips, j + 2)
      block(S, SPERONE, -0.6, 0.6, -0.3, 0.3, 0.2, 0.8)
      for (const e of [-0.4, 0.4]) S.box(e - 0.1, e + 0.1, -0.45, 0.45, 0, 0.2, SITE.timber)
    }
    cart(foot(12, 32.4, Math.PI / 2 + 0.15), false, i)
  }
  if (i < 7) {
    heap(foot(33, 25.4), 1.9, 1.1, COL.pozzolana, 3)
    heap(foot(28.6, 25.6), 1.6, 0.9, COL.rubble, 9)
  }
  // On the saddle, before the platform's back: lime, sand and rubble, timber and a shelter.
  if (i > 0) {
    pit(upon(-14, -30))
    heap(upon(-23, -29), 2.6, 1.4, COL.pozzolana, 4)
    heap(upon(-28, -31), 2.3, 1.3, COL.rubble, 8)
    heap(upon(-5, -30.5), 2.4, 1.2, COL.rubble, 14)
    timbers(upon(3, -30, 0.2), 7, 4)
    shed(upon(-20, -37, Math.PI + 0.1))
    cart(upon(-9, -35, 1.9), false, 5)
    const rows = i < 5 ? 1 : i < 11 ? 4 : 2
    for (let j = 0; j < rows; j++)
      stack(
        upon(-33 + (j % 2) * 5.6, -35.5 - Math.floor(j / 2) * 3),
        j % 3 ? RED : SPERONE,
        3,
        2,
        j + i,
      )
  }
  if (i === LAST || i === 11)
    for (let j = 0; j < 4; j++) {
      const S = upon(-2 + j * 2.4, -26)
      S.box(-0.9, 0.9, -0.6, 0.6, 0, 0.9 + lag(j) * 0.5, SITE.tiles)
    }
  // Cranes: on the fill, reaching out over the wall to what lies at its foot; and behind.
  const crane = (u: number, v: number, z: number, reach: Pt, high: number, hang = 3.4) => {
    const S = F.on(u, v, z)
    hoist(
      S,
      { foot: [0, 0], spread: [1, 0], head: [reach[0], reach[1], high] },
      SPERONE,
      0,
      hang,
    )
  }
  if (i < 2) crane(i ? 6 : 23, 28.4, -drop, [0, -6.4], 10 + i * 4)
  if (i > 1 && i < 6) {
    const z = -drop + (AT[i].wall - 2) * (drop / T.courses)
    for (const u of [9, -8]) {
      const v = Math.max(13.5, 16.4 - (i - 2) * 0.8)
      crane(
        u - i * 1.1,
        v - (i === 4 ? 4 : 0),
        z,
        [0, l / 2 - 0.6 - v + (i === 4 ? 4 : 0)],
        8.5,
        2.6,
      )
    }
  }
  if (i > 5 && i < CLOSED) {
    const z = Math.min(L.top, FLOOR + AT[i].fill * T.course)
    crane(12, 12, z, [0, 8.4], 13 - (i - 6) * 0.8)
    crane(-9.2, -4, z, [-5, 2.5], 10.5)
  }
  if (i > 9) crane([15, -6, -20][i - 10], 6.5, L.top, [0, 12.5], [16, 17.5, 17][i - 10], 4)
  if (i === 10) crane(-17, -9, L.top, [-6, 0], 11)
  // Plasterers' scaffold down the Forum face, moved along it.
  for (const [n, u0, u1] of [
    [7, 3.5, w / 2 - 1],
    [8, -9, 3.5],
  ])
    if (i === n) {
      const S = F.on(0, l / 2 + 1.5, -drop)
      const inward: Pt = [0, -1]
      scaffold(S, [{ a: [u0, 0], b: [u1, 0], inward, reach: 1.6 }], 0, drop * 1.5 - 1)
    }
  void face
}

/**
 * The hillside being cleared in the first year: what the fire of 83 left of the houses on
 * it, pulled down from the south-west, and the earth dug out for the footings.
 */
function ruins(F: Site) {
  const wall = new THREE.Color('#A8977C')
  const rows = [
    [13.6, -30, 2],
    [5.4, -31, -4],
    [-4.6, -30, -7],
  ]
  let seed = 3
  const next = () => lag(seed++)
  for (const [v, from, to] of rows)
    for (let u = from; u < to;) {
      const wide = 7 + next() * 4
      const deep = 5.2 + next() * 1.6
      const mid = u + wide / 2
      const z = slope(v)
      const S = F.on(mid, v + (next() - 0.5) * 1.6, z, (next() - 0.5) * 0.14)
      const [a, c] = [wide / 2 - 0.3, deep / 2]
      // The slope under it, from its middle: drawn steeper than what stands on it (`Site`).
      const under = (y: number) => {
        const g = slope(v + y) - z
        return g > 0 ? g * EXAGGERATION : g
      }
      // Its walls, broken off in steps, lower to the south-west where they are being cleared.
      const stood = 0.35 + 0.65 * Math.min(1, (to - u) / (to - from))
      const broken = (p: Pt, q: Pt) => {
        const n = 4
        for (let k = 0; k < n; k++) {
          const h = (0.3 + next() ** 1.6 * 2.3) * stood
          const at = (t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
          const [m, e] = [at((k + 0.5) / n), [q[0] - p[0], q[1] - p[1]]]
          const len = Math.hypot(e[0], e[1]) / n
          const g = under(m[1])
          S.obox(
            m[0],
            m[1],
            Math.atan2(-e[1], e[0]),
            len,
            0.42,
            g - 1.5,
            g + h,
            next() < 0.3 ? SITE.rubble : wall,
          )
        }
      }
      broken([-a, -c], [a, -c])
      broken([-a, -c], [-a, c])
      if (next() < 0.75) broken([a, -c], [a, c * 0.5])
      if (next() < 0.5) broken([-a * 0.1, -c], [-a * 0.1, c * 0.2])
      for (let k = 0; k < 3; k++) {
        const [x, y] = [(next() - 0.5) * wide * 0.7, (next() - 0.6) * deep * 0.6]
        const r = 0.9 + next() * 1.1
        heap(S.sub(x, y), r, r * 0.42, k % 2 ? SITE.rubble : COL.rubble, seed, 0)
      }
      for (let k = 0; k < 3; k++) {
        const t = next() * Math.PI
        const [x, y, r] = [(next() - 0.5) * a, (next() - 0.6) * c, 1 + next() * 1.4]
        const e = [Math.cos(t) * r, Math.sin(t) * r]
        beam(
          S,
          [x - e[0], y - e[1], under(y - e[1]) + 0.35],
          [x + e[0], y + e[1], under(y + e[1]) + 0.35 + next() * 0.9],
          0.22,
          SITE.charred,
        )
      }
      u += wide + (next() < 0.35 ? 2.2 : 0.4)
    }
  for (let j = 0; j < 6; j++) {
    const v = 17.6 + (j % 2) * 1.2
    heap(F.on(32 - j * 6.6, v, slope(v)), 2.4 + lag(j), 1.4, j % 2 ? COL.earth : COL.pit, j)
  }
}
