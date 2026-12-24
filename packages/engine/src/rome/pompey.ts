/**
 * Pompey's theatre, portico and senate house going up, year by year to the dedication of
 * 55 BCE. The finished buildings are monuments.ts's; these stand in the years before.
 *
 * What they were built of, and how, is read from what is left of them:
 * - The seats stand on vaults, not a hill: "the raking vaults supporting the cunei of
 *   concrete, and the radiating walls on which the vaults rested were built of travertine
 *   and peperino" (Middleton 1892, vol. 2, p. 65). The walls between are faced in reticulate,
 *   "opera reticolata in tufo di Monteverde con pilastri intermedi in opera quadrata"
 *   (Varesano 2024, p. 38); "traces of twenty-four arches of peperino" were found of the lower
 *   arcade (Platner & Ashby, p. 517).
 * - Its foundation: "a layer of travertine slabs at 10.38 masl, which was probably a section
 *   of the foundation" (Packer, Burge and Gagliardo 2007).
 * - "the engaged columns on the façade were built in travertine, but in combination with tuff
 *   walls", so that the front was plastered over (Grawehr 2022, p. 167). The plaster comes
 *   last, over the bare stones.
 * - Under the temple, two walls out behind the curve, of squared stone, 2 m thick and 16 m
 *   apart, with half-columns on them (Letellier-Taillefer 2016, n. 62).
 * - The senate house: a "concrete foundation made with pozzolanic mortar and tuff stone",
 *   over it "a concrete base bounded by three rows of Tufo Lionato blocks, and the internal
 *   walls in reticulated work" (Marra and others).
 *
 * Guessed: how much stood in each year, which way round the work went, the centering and
 * boards, the cranes, the scaffold and the yard, laid out in the portico's court as the one
 * open ground there; that its trees went in last.
 */
import * as THREE from 'three/webgpu'
import { Frame, PART, porticoWall, quadriporticus, type Storey } from './architecture.ts'
import { ALWAYS, C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import {
  arcFaces,
  beam,
  centering,
  hoist,
  lag,
  rafters,
  type Rect,
  ringFaces,
  scaffold,
  SITE_COLOURS as SITE,
} from './works.ts'
import {
  as,
  ashlar,
  at,
  COL,
  cubes,
  flat,
  heap,
  pit,
  planks,
  shed,
  Site,
  stack,
  upright,
} from './worksite.ts'

/** The years drawn, 59 BCE the first, and the last before the dedication. */
const YEARS = 4
const PEPERINO = C.peperino
const TRAVERTINE = C.travertine
/** The brown tufa of Monteverde, across the river, that the reticulate is cut from. */
const TUFA = new THREE.Color('#B59C79')
/** The inside of an arch, in the building's shadow. */
const DARK = PART.dark
/** Soil dug for planting: "rich brown dirt" (Gleason 1990). */
const SOIL = new THREE.Color('#7D6546')

/** Builds what stands in each of its years, within those being built now. */
function yearly(F: Frame, build: (S: Site, i: number) => void) {
  const b = F.b
  const W = b.works
  if (!W) return
  b.works = null
  b.rise = null
  for (let y = W.first; y <= Math.min(W.last, W.to); y++) {
    b.dates = [y, y, 1, 0]
    // Counted back from the last, should the works be given longer.
    build(new Site(F), Math.max(0, YEARS - 1 - (W.to - y)))
  }
  b.works = W
  b.dates = ALWAYS
}

/** What nothing else is shaded by: the yard's clutter. */
function clutter(F: Frame, build: () => void) {
  const { occludes } = F.b
  F.b.occludes = false
  build()
  F.b.occludes = occludes
}

/** Ground worn bare: wholly within `of` (metres outside it: 0 inside), and out over `fade`. */
function trodden(
  F: Frame,
  [u0, u1, v0, v1]: Rect,
  step: number,
  of: (u: number, v: number) => number,
  fade = 4,
) {
  const up = [0, 0, 1]
  const [n, m] = [Math.ceil((u1 - u0) / step), Math.ceil((v1 - v0) / step)]
  const p = (i: number, j: number) => {
    const [u, v] = [u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * j) / m]
    return [u, v, 0.08, u, v, Math.max(0, 1 - Math.max(0, of(u, v)) / fade)]
  }
  as(F, RAW.ground, () => {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]
        if (q.every((e) => e[5] === 0)) continue
        F.tri(q[0], q[1], q[2], COL.white, [up, up, up])
        F.tri(q[0], q[2], q[3], COL.white, [up, up, up])
      }
  })
}

/**
 * A wall of concrete faced in reticulate, over `rect`, its height at each stretch of about
 * 4 m along it `top(t)`, 0 to 1 from its first end; open where that is not over `z0`.
 */
function walled(
  F: Frame,
  [u0, u1, v0, v1]: Rect,
  z0: number,
  top: (t: number) => number,
  piece = 4,
  col = TUFA,
) {
  const long = u1 - u0 > v1 - v0
  const [a0, a1] = long ? [u0, u1] : [v0, v1]
  const n = Math.max(1, Math.round((a1 - a0) / piece))
  const high = Array.from({ length: n }, (_, i) => Math.max(z0, top((i + 0.5) / n)))
  for (let i = 0; i < n; i++) {
    // Stretches of one height are one face.
    let j = i
    while (j + 1 < n && Math.abs(high[j + 1] - high[i]) < 0.01) j++
    const [a, c] = [a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (j + 1)) / n]
    const z = high[i]
    const p = (s: number, side: number): Pt => (long ? [s, side] : [side, s])
    const [near, far] = long ? [v0, v1] : [u0, u1]
    const face = (s0: number, d0: number, s1: number, d1: number, foot: number) => {
      const [q, r] = [p(s0, d0), p(s1, d1)]
      const [x, y] = d0 === d1 ? [s0, s1] : [d0, d1]
      F.skinQuad(
        [...q, foot, x, foot, 0],
        [...r, foot, y, foot, 0],
        [...r, z, y, z, 0],
        [...q, z, x, z, 0],
        col,
      )
    }
    if (z > z0) {
      as(F, RAW.reticulate, () => {
        face(a, near, c, near, z0)
        face(a, far, c, far, z0)
        // Its ends only where they stand over the stretch beside.
        const [before, after] = [i ? high[i - 1] : z0, j + 1 < n ? high[j + 1] : z0]
        if (before < z) face(a, near, a, far, before)
        if (after < z) face(c, near, c, far, after)
      })
      flat(F, [p(a, near), p(c, near), p(c, far), p(a, far)], z, RAW.concrete, SITE.core)
    }
    i = j
  }
}

// --- the theatre --------------------------------------------------------------------------

interface Theatre {
  radius: number
  orchestra: number
  h: number
  storeys: Storey[]
  scaena: number
  stage?: number
  temple?: { size: [number, number]; behind?: number; down?: number; column: number }
}

/** The gallery behind the arches, metres deep, and the arches round the curve. */
const GALLERY = 5
const BAYS = 40
/** Where the ring walls stand that divide the vaults under the seats, metres out. */
const RINGS = [34, 50, 62] as const
/** From the seats down to the crown of the vault under them, and the vault's rise. */
const [BED, RISE] = [0.7, 1.7]
/** How deep the stage is, before its building. */
const STAGE = 7

/** An angle a share `t` of the way round the curve, from its north end. */
const round = (t: number) => Math.PI * (1 + t)

/**
 * How far the work had got in each year: shares of the way round the curve, from the north,
 * or heights in metres.
 */
const THEATRE = {
  /** The storeys' arches closed, and their piers up, by storey. */
  arches: [
    [0, 0, 0],
    [0.56, 0, 0],
    [1, 0.62, 0],
    [1, 1, 0.76],
  ],
  piers: [
    [0.3, 0, 0],
    [0.86, 0, 0],
    [1, 0.86, 0],
    [1, 1, 0.95],
  ],
  /** The walls under the seats: how high, at the north end and at the south. */
  walls: [
    [4.6, -3],
    [13.2, 5.5],
    [25, 16],
    [40, 34],
  ],
  /** The vaults in their three rings, from the orchestra out. */
  vaults: [
    [0, 0, 0],
    [0.46, 0, 0],
    [1, 0.6, 0],
    [1, 1, 0.72],
  ],
  /** The seats laid, in the same rings and the lowest of them on its solid bed. */
  seats: [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [1, 0.4, 0, 0],
    [1, 1, 0.56, 0],
  ],
  /** The stage building's walls, the halls at its ends, and the walls behind for the temple. */
  scaena: [0.6, 6.5, 20, 34.5],
  halls: [0.5, 4, 13.5, 24.6],
  under: [1.6, 9.5, 21.5, 40],
}

export function pompeyTheatre(F: Frame, d: Theatre, _w: number, l: number) {
  const O = F.sub(0, -l / 2 + d.radius)
  const face = F.b.face
  yearly(O, (S, i) => {
    footings(S, d, i)
    substructure(S, d, i)
    seating(S, d, i)
    curve(S, d, i, face)
    stageBuilding(S, d, i, face)
    clutter(S, () => around(S, d, i))
    if (d.temple) venus(S, d, d.temple, i)
  })
}

/** How high the seats stand at a radius. */
const slopeOf = (d: Theatre) => {
  const run = d.radius - GALLERY - d.orchestra
  return (r: number) => 1.2 + ((d.h - 4.7) * (r - d.orchestra)) / run
}

/** The ground worn, and in the first year the footings cast in it and the last not yet dug. */
function footings(S: Site, d: Theatre, i: number) {
  const R = d.radius
  const back = STAGE + d.scaena
  const half = (d.stage ?? 0) / 2
  trodden(S, [-R - 9, R + 9, -R - 17, back + 2], 5.2, (u, v) => {
    const r = Math.hypot(u, v)
    const behind = Math.max(Math.abs(u) - 14, 0, -v - R - 11)
    return Math.min(v > 0 ? Math.max(0, Math.abs(u) - R) : r - R - 2, behind)
  })
  if (i) return
  // Lines of travertine slabs under the outer piers; concrete under the walls behind them.
  const strip = (r0: number, r1: number, a: number, wide: number, t: number) => {
    const Q = S.sub(Math.cos(a) * r0, Math.sin(a) * r0, Math.PI / 2 - a)
    const L = r1 - r0
    const rect = [-wide / 2, wide / 2, 0, L] as Rect
    const ring: Pt[] = [
      [rect[0], 0],
      [rect[1], 0],
      [rect[1], L],
      [rect[0], L],
    ]
    if (t < 0.74) {
      const z = 0.42 + lag(Math.round(a * 90)) * 0.16
      flat(Q, ring, z, RAW.concrete, COL.concrete)
      upright(Q, [...ring, ring[0]], 0, z, RAW.concrete, COL.concrete)
      return
    }
    // Dug, and boarded for the pour; the earth from it thrown up beside.
    flat(Q, ring, 0.14, RAW.earth, COL.pit)
    if (t < 0.92)
      for (const e of [-1, 1])
        planks(
          Q,
          [
            [(e * wide) / 2, 0.2],
            [(e * wide) / 2, L - 0.2],
          ],
          0.05,
          0.55,
          Math.round(a * 50) + e,
        )
    else
      for (let k = 0; k < 3; k++)
        heap(
          Q.sub(wide / 2 + 1.3, L * (0.2 + k * 0.3), Math.PI / 2),
          1.5,
          0.7,
          COL.earth,
          k + a * 9,
        )
  }
  for (let k = 0; k <= BAYS; k++) {
    const t = k / BAYS
    const a = round(t)
    strip(k % 2 ? RINGS[1] : d.orchestra + 1, R - GALLERY + 1, a, 2.3, t)
    if (t < 0.86) {
      const Q = S.sub(Math.cos(a) * (R - 1.4), Math.sin(a) * (R - 1.4), Math.PI / 2 - a)
      ashlar(Q, [-1.7, 1.7, -1.5, 1.9], 0, 0.5, 0.5, TRAVERTINE)
    }
  }
  // The footing of the rings, and of the stage building with its boards still on.
  for (const r of RINGS) {
    const n = 30
    const ring = [r - 1.1, r + 1.1].map((q) =>
      Array.from({ length: n + 1 }, (_, k) => at(q, round((k / n) * 0.74))),
    )
    flat(S, [...ring[1], ...ring[0].reverse()], 0.36, RAW.concrete, COL.concrete)
  }
  for (const [u0, u1, v0, v1] of [
    [-half - 0.4, half, STAGE - 0.4, STAGE + 2],
    [-half - 0.4, half, back - 2, back + 0.4],
  ] as Rect[]) {
    const to = u1 - (v0 > STAGE + 2 ? 34 : 14)
    ashlar(S, [u0, to, v0, v1], 0, 0.5, 0.5, SITE.core)
    flat(
      S,
      [
        [to, v0],
        [u1, v0],
        [u1, v1],
        [to, v1],
      ],
      0.14,
      RAW.earth,
      COL.pit,
    )
    for (const v of [v0, v1])
      planks(
        S,
        [
          [to - 9, v],
          [u1, v],
        ],
        0.05,
        0.75,
        v,
      )
  }
}

/** The walls under the seats and the raking vaults over them. */
function substructure(S: Site, d: Theatre, i: number) {
  const slope = slopeOf(d)
  const outer = d.radius - GALLERY
  const [north, south] = THEATRE.walls[i]
  const level = (t: number, k: number) => {
    const z = north + (south - north) * t
    return z + (lag(k * 5 + i) - 0.5) * 1.6
  }
  // Out along each line from the middle, every other one from the ring inside.
  for (let k = 0; k <= BAYS; k++) {
    const t = k / BAYS
    const a = round(t)
    const r0: number = k % 2 ? RINGS[1] : RINGS[0]
    const n = Math.round((outer - r0) / 4)
    const Q = S.sub(0, 0, Math.PI / 2 - a)
    const T = 0.62
    const under = (r: number) => slope(r) - BED - RISE
    // Stretches cut off level where they are still going up, or finished at the slope.
    let from = r0
    for (let j = 0; j < n; j++) {
      const r1 = r0 + ((outer - r0) * (j + 1)) / n
      const z = level(t, k) - j * 0.25 + (lag(k * 7 + j) - 0.5) * 0.8
      const cut = z < under(r1)
      // One face as long as it follows the slope.
      if (!cut && j + 1 < n && level(t, k) - (j + 1) * 0.25 - 0.4 >= under(r1 + 4)) continue
      const [z0, z1] = cut ? [Math.min(z, under(from)), z] : [under(from), under(r1)]
      if (z1 > 0.3) {
        as(Q, RAW.reticulate, () => {
          for (const e of [-T, T])
            Q.skinQuad(
              [e, from, 0, from, 0, 0],
              [e, r1, 0, r1, 0, 0],
              [e, r1, z1, r1, z1, 0],
              [e, from, z0, from, z0, 0],
              TUFA,
            )
          for (const [r, z] of [
            [from, z0],
            [r1, z1],
          ])
            Q.skinQuad(
              [-T, r, 0, -T, 0, 0],
              [T, r, 0, T, 0, 0],
              [T, r, z, T, z, 0],
              [-T, r, z, -T, z, 0],
              TUFA,
            )
        })
        as(Q, RAW.concrete, () =>
          Q.skinQuad(
            [-T, from, z0, -T, from, 0],
            [T, from, z0, T, from, 0],
            [T, r1, z1, T, r1, 0],
            [-T, r1, z1, -T, r1, 0],
            SITE.core,
          ),
        )
      }
      from = r1
    }
    // The pier of squared stone at its outer end.
    const z = Math.min(level(t, k) + 0.6, d.h - 4)
    if (z > 0.5) ashlar(Q, [-0.85, 0.85, outer - 1.7, outer + 0.05], 0, z, 0.6, PEPERINO)
  }
  if (!i) return
  // The lowest seats' bed, solid.
  const bed = (r: number, dz = BED) => slope(r) - dz
  const line = (r: number, z: number, n = BAYS) =>
    Array.from({ length: n + 1 }, (_, k) => [...at(r, round(k / n)), z])
  const [low, high] = [
    line(d.orchestra + 0.8, bed(d.orchestra) + 0.3),
    line(RINGS[0], bed(RINGS[0])),
  ]
  for (let k = 0; k < BAYS; k++) {
    as(S, RAW.concrete, () => {
      const p = ([u, v, z]: number[], s = v) => [u, v, z, u, s, 0]
      S.skinQuad(p(low[k]), p(low[k + 1]), p(high[k + 1]), p(high[k]), COL.concrete)
      S.skinQuad(
        p([low[k][0], low[k][1], 0], 0),
        p([low[k + 1][0], low[k + 1][1], 0], 0),
        p(low[k + 1], 0.8),
        p(low[k], 0.8),
        COL.concrete,
      )
    })
  }
  // Its two ends, over the ways in from the sides.
  for (const [k, a] of [
    [0, low[0]],
    [BAYS, low[BAYS]],
  ] as [number, number[]][])
    as(S, RAW.concrete, () => {
      const e = high[k]
      const run = Math.abs(e[0] - a[0])
      S.skinQuad(
        [a[0], a[1], 0, 0, 0, 0],
        [e[0], e[1], 0, run, 0, 0],
        [...e, run, e[2], 0],
        [...a, 0, a[2], 0],
        COL.concrete,
      )
    })
  // The vaults, ring by ring; then a few where the boards lie ready for the concrete.
  const edges = [...RINGS, outer]
  for (let ring = 0; ring < 3; ring++) {
    const wide = ring ? 1 : 2
    const done = THEATRE.vaults[i][ring] * BAYS
    for (let k = 0; k < BAYS; k += wide) {
      const boards = k >= done && k < done + (done ? 5 : 0)
      if (k >= done && !boards) continue
      vault(S, slope, edges[ring], edges[ring + 1], k / BAYS, (k + wide) / BAYS, boards)
    }
  }
}

/** A raking vault over one wedge of the seats, or the boards it is to be cast on. */
function vault(
  S: Site,
  slope: (r: number) => number,
  r0: number,
  r1: number,
  t0: number,
  t1: number,
  boards: boolean,
) {
  const n = 6
  const thick = 0.55
  const lift = (j: number) => Math.sin((Math.PI * j) / n)
  const p = (r: number, j: number, dz: number) => {
    const [u, v] = at(r, round(t0 + ((t1 - t0) * j) / n))
    return [u, v, slope(r) - BED - RISE * (1 - lift(j)) - dz]
  }
  const skin = (q: number[], j: number) => [...q, j * 0.9, q[2] * 1.6, 0]
  if (boards) {
    for (let j = 0; j < n; j++)
      S.quad(
        p(r0, j, thick),
        p(r0, j + 1, thick),
        p(r1, j + 1, thick),
        p(r1, j, thick),
        COL.plank[(j + Math.round(t0 * BAYS)) % 3],
      )
    // The ribs they lie on, and the props under them.
    for (const r of [r0 + 0.4, r1 - 0.3]) {
      for (let j = 0; j < n; j += 2)
        beam(S, p(r, j, thick + 0.15), p(r, j + 2, thick + 0.15), 0.2, SITE.timber)
      for (const j of [1, 3, 5]) {
        const q = p(r, j, thick + 0.2)
        beam(S, [q[0], q[1], Math.max(0, q[2] - 7)], q, 0.18, SITE.pole)
      }
    }
    return
  }
  as(S, RAW.concrete, () => {
    for (let j = 0; j < n; j++) {
      S.skinQuad(
        skin(p(r0, j, 0), j),
        skin(p(r0, j + 1, 0), j + 1),
        skin(p(r1, j + 1, 0), j + 1),
        skin(p(r1, j, 0), j),
        COL.concrete,
      )
      for (const r of [r0, r1])
        S.skinQuad(
          skin(p(r, j, thick), j),
          skin(p(r, j + 1, thick), j + 1),
          skin(p(r, j + 1, 0), j + 1),
          skin(p(r, j, 0), j),
          SITE.core,
        )
    }
  })
}

/** The rows of seats laid so far, on beds of mortar over the vaults. */
function seating(S: Site, d: Theatre, i: number) {
  const slope = slopeOf(d)
  const edges = [d.orchestra, ...RINGS, d.radius - GALLERY]
  const riser = C.seating.clone().multiplyScalar(0.8)
  const total = Math.round((d.radius - GALLERY - d.orchestra) / 1.6)
  const step = (d.radius - GALLERY - d.orchestra) / total
  for (let j = 0; j < total; j++) {
    const [r0, r1] = [d.orchestra + j * step, d.orchestra + (j + 1) * step]
    const ring = edges.findIndex((e, k) => r1 > e && r1 <= edges[k + 1] + 0.01)
    // Each row a little behind the one under it.
    const reach = THEATRE.seats[i][ring] ?? 0
    const upto = reach >= 1 ? BAYS : Math.floor(reach * BAYS - (r0 - edges[ring]) * 0.5)
    const [z0, z1] = [slope(r0), slope(r1)]
    for (let k = 0; k < upto; k++) {
      const [a, c] = [round(k / BAYS), round((k + 1) / BAYS)]
      const p = (r: number, q: number, z: number) => [...at(r, q), z]
      S.quad(p(r0, a, z0), p(r0, c, z0), p(r0, c, z1), p(r0, a, z1), riser)
      S.quad(p(r0, a, z1), p(r0, c, z1), p(r1, c, z1), p(r1, a, z1), C.seating)
    }
    if (upto > 0 && upto < BAYS) {
      const a = round(upto / BAYS)
      const p = (r: number, z: number) => [...at(r, a), z]
      S.quad(p(r0, z0 - 0.8), p(r1, z0 - 0.8), p(r1, z1), p(r0, z1), riser)
    }
  }
  // Stairs up between the wedges, over the rows that are down.
  for (let s = 1; s < 14; s++) {
    const t = s / 14
    let last = 0
    for (let e = 0; e < 4; e++) if (t < THEATRE.seats[i][e] - 0.14) last = e + 1
    if (!last) continue
    const [r0, r1] = [d.orchestra, edges[last]]
    const a = round(t)
    const n = Math.round((r1 - r0) / step)
    for (let j = 0; j < n; j++) {
      const [ra, rb] = [r0 + j * step, r0 + (j + 1) * step]
      const z = slope(rb) + 0.06
      const w = 0.7 / 48
      S.quad(
        [...at(ra, a - w), z],
        [...at(ra, a + w), z],
        [...at(rb, a + w), z],
        [...at(rb, a - w), z],
        riser,
      )
    }
  }
}

/** The arcade round the curve, storey by storey, and the gallery's floors behind it. */
function curve(S: Site, d: Theatre, i: number, face: THREE.Color) {
  const R = d.radius
  let z = 0
  for (const [s, st] of d.storeys.entries()) {
    const arches = THEATRE.arches[i][s] * BAYS
    const piers = THEATRE.piers[i][s] * BAYS
    for (let k = 0; k <= BAYS; k++) {
      if (k > piers && k >= arches) break
      const t = (k + 0.5) / BAYS
      const a = round(t)
      const chord = 2 * R * Math.sin(Math.PI / BAYS / 2)
      const out = R * Math.cos(Math.PI / BAYS / 2)
      const Q = S.sub(
        Math.cos(a) * out,
        Math.sin(a) * out,
        Math.atan2(-Math.cos(a), -Math.sin(a)),
      )
      // Racked down toward its end while the storey is going up.
      const left = Math.max(0, Math.min(1, (piers - k) / 7))
      const plastered = i === 3 && t < 0.3
      bay(Q, chord, z, st, k < Math.floor(arches), left, k, plastered ? face : null)
    }
    z += st.h
  }
  // The colonnade round the top, begun.
  if (i < 3) return
  for (let k = 0; k <= 9; k++) {
    const a = round(k / 40)
    const r = R - GALLERY - 1
    S.column(
      Math.cos(a) * r,
      Math.sin(a) * r,
      0.7,
      d.h - 3.5,
      k > 7 ? 2.4 : 5,
      'corinthian',
      TRAVERTINE,
    )
  }
}

/**
 * One bay of the arcade, from its pier to the next: closed, with its half-column and the
 * entablature over it, or the pier alone as far up as it has got. `plaster` is what colour it
 * is once plastered; before that its stones show.
 */
function bay(
  Q: Site,
  wide: number,
  z: number,
  st: Storey,
  closed: boolean,
  left: number,
  k: number,
  plaster: THREE.Color | null,
) {
  const pier = Math.min(wide * 0.36, 2.6)
  const ent = Math.min(1.6, st.h * 0.13)
  const top = z + st.h
  const under = top - ent
  const [stone, trim] = [plaster ?? PEPERINO, plaster ?? TRAVERTINE]
  const u0 = -wide / 2
  const deep = GALLERY
  const up = closed ? under : z + (under - z) * left * (0.94 + lag(k) * 0.1)
  if (up <= z + 0.3) return
  const shaft = (h: number) => {
    // The columns are built up with their pier, block by block.
    const order = st.order ?? 'tuscan'
    const D = Math.min(pier * 0.7, Frame.diameter(st.h - ent, order) * 1.1)
    if (closed) Q.column(u0, -D * 0.1, D, z, st.h - ent, order, trim, true)
    else
      Q.drum(
        u0,
        -D * 0.1,
        D / 2,
        D / 2,
        z,
        z + h,
        8,
        TRAVERTINE,
        TRAVERTINE,
        0,
        Math.PI * 2,
        true,
      )
  }
  const rect: Rect = [u0 - pier / 2, u0 + pier / 2, 0, deep]
  if (plaster) Q.box(...rect, z, up, stone)
  else ashlar(Q, [rect[0], rect[1], 0, closed ? deep : 2.2], z, up, 0.6, stone)
  shaft(Math.min(up, under) - z)
  const [sa, sb] = [u0 + pier / 2, u0 + wide - pier / 2]
  const crown = under - 0.35
  const spring = Math.max(z + 0.8, crown - (sb - sa) / 2)
  if (!closed) {
    // The next arches to be turned have their centering up.
    if (up > spring && k % 2 === 0) centering(Q, sa, sb, 0, 3.4, spring, crown)
    return
  }
  Q.arch(sa, sb, 0, deep, spring, crown, under, stone, DARK, false)
  if (!plaster) {
    // Its voussoirs, their faces a little proud of the wall.
    const n = 8
    const p = (j: number, out: number) => {
      const a = Math.PI * (1 - j / n)
      const r = (sb - sa) / 2
      return [
        Math.cos(a) * (r + out),
        -0.04,
        Math.min(under, spring + Math.sin(a) * (crown - spring + out)),
      ]
    }
    for (let j = 0; j < n; j++) {
      const shade = TRAVERTINE.clone().multiplyScalar(0.9 + lag(k * 9 + j) * 0.12)
      Q.quad(p(j, 0), p(j + 1, 0), p(j + 1, 0.55), p(j, 0.55), shade)
    }
    for (const u of [sa, sb])
      Q.box(u - 0.14, u + 0.14, -0.1, 1, spring - 0.3, spring, TRAVERTINE)
  }
  // The dark of the gallery, and the entablature with its floor behind.
  Q.quad([sa, deep, z], [sb, deep, z], [sb, deep, under], [sa, deep, under], DARK)
  Q.entablature(u0 - 0.1, u0 + wide + 0.1, -0.1, deep, under, ent, trim, 0.25)
}

/** The stage building: its long walls and those across, and the halls at either end. */
function stageBuilding(S: Site, d: Theatre, i: number, face: THREE.Color) {
  const half = (d.stage ?? d.radius * 1.8) / 2
  const [v0, v1] = [STAGE, STAGE + d.scaena]
  const high = THEATRE.scaena[i]
  if (!i) return
  const ragged = (seed: number, lean: number) => (t: number) =>
    Math.min(
      d.h + 2,
      high - (i < 3 ? t * lean + (lag(seed + Math.round(t * 40)) - 0.5) * 1.4 : t * 2.2),
    )
  const T = 1.5
  const doors = [0, -half * 0.5 - 1, half * 0.5 + 1]
  // The long walls, left open at the doors and the wall over each on its lintel.
  for (const [k, v] of [v0, v1 - T].entries()) {
    const top = ragged(k * 7 + i, 3)
    let from = -half
    const gaps = k ? doors : [0, -0.42 * half, 0.42 * half]
    for (const c of [...gaps].sort((a, b) => a - b).concat(half + 2)) {
      const [w, h] = c === 0 ? [2.5, k ? 8.5 : 9.1] : [k ? 1.7 : 1.4, k ? 6 : 7.1]
      const to = Math.min(half, c - w)
      const at = (a: number, b: number) => (t: number) =>
        top((a + (b - a) * t + half) / (2 * half))
      walled(S, [from, to, v, v + T], 0, at(from, to))
      if (c < half && high > h + 2) {
        walled(S, [c - w, c + w, v, v + T], h, at(c - w, c + w))
        S.box(c - w - 0.5, c + w + 0.5, v - 0.1, v + T + 0.1, h - 0.1, h + 0.7, TRAVERTINE)
      }
      from = c + w
    }
  }
  for (let k = 0; k <= 8; k++) {
    const u = -half + T / 2 + ((2 * half - T) * k) / 8
    if (k === 4) continue
    walled(S, [u - 0.6, u + 0.6, v0 + T, v1 - T], 0, () =>
      Math.max(0.6, ragged(k + 20, 3)(k / 8) - 1),
    )
  }
  // In the last year its first coat of plaster, on the court's side, down from the top.
  if (i === 3) {
    const n = 12
    for (let k = 0; k < n; k++) {
      const [a, c] = [half - (half * 1.1 * (k + 1)) / n, half - (half * 1.1 * k) / n]
      const foot = Math.min(high - 4, 9 + k * 1.7 + lag(k + 3) * 2)
      const out = v1 + 0.05
      S.quad(
        [a, out, foot],
        [c, out, foot],
        [c, out, high - 1.6],
        [a, out, high - 1.6],
        face,
      )
    }
  }
  // The stage's front wall and its boards on joists, once the walls are clear of them.
  if (i > 1) {
    const reach = d.orchestra + 12
    ashlar(S, [-reach, reach, -0.6, 0], 0, 1.4, 0.5, TRAVERTINE)
    const to = i === 3 ? reach : 4
    for (let k = 0; k * 2.4 < 2 * reach; k++)
      beam(S, [-reach + k * 2.4, 0, 1.3], [-reach + k * 2.4, v0, 1.3], 0.22, SITE.timber)
    for (let k = 0; k < 7; k++)
      S.quad(
        [-reach, k, 1.46],
        [to - lag(k) * 3, k, 1.46],
        [to - lag(k) * 3, k + 0.97, 1.46],
        [-reach, k + 0.97, 1.46],
        COL.plank[k % 3],
      )
  }
  // The columns before it, set from one end.
  if (i === 3) {
    const n = Math.round((2 * half) / 4.2)
    const h = (d.h - 1.5) * 0.36
    for (let k = 0; k <= n * 0.62; k++) {
      const u = -half + 1 + ((2 * half - 2) * k) / n
      if ([0, -0.42, 0.42].some((q) => Math.abs(u - q * half) < 3.4)) continue
      S.column(u, v0 - 1.1, 1.1 * (h / 9), 1.5, h - 0.8, 'corinthian', face)
    }
    S.box(-half, -half * 0.3, v0 - 1.8, v0, 1.5 + h - 0.8, 1.5 + h, face)
  }
  // The halls.
  const low = THEATRE.halls[i]
  for (const s of [-1, 1]) {
    const [u0, u1] = s < 0 ? [-d.radius, -half] : [half, d.radius]
    const top = (k: number) => (t: number) =>
      Math.min(
        (d.h * 5) / 7,
        low - (s > 0 ? 1.8 : 0) + (lag(k * 9 + Math.round(t * 9) + i) - 0.5) * 1.6,
      )
    walled(S, [u0, u1, 0, 1.3], 0, top(1))
    walled(S, [u0, u1, v1 - 1.3, v1], 0, top(2))
    walled(S, [s < 0 ? u0 : u1 - 1.3, s < 0 ? u0 + 1.3 : u1, 1.3, v1 - 1.3], 0, top(3))
    if (i === 3 && s < 0) rafters(S, u0, u1, -0.4, v1 + 0.4, low + 1, low + 5, 'u')
  }
}

/** The walls out behind the curve, the platform on them, and the temple of Venus going up. */
function venus(S: Site, d: Theatre, t: NonNullable<Theatre['temple']>, i: number) {
  const [w, l] = t.size
  const behind = t.behind ?? 2
  const [R, hw, T] = [d.radius, w / 2 + 0.5, 2]
  const floor = d.h - (t.down ?? 4)
  const high = Math.min(floor, THEATRE.under[i])
  const v0 = -R - behind
  // Squared stone outside, and concrete cast between in lifts.
  const inner = high >= floor ? floor - 0.1 : Math.max(0.3, high - 1.8)
  for (const [k, r] of (
    [
      [-hw, hw, v0, v0 + T],
      [-hw, -hw + T, v0 + T, -R + 6],
      [hw - T, hw, v0 + T, -R + 6],
    ] as Rect[]
  ).entries())
    ashlar(
      S,
      r,
      -S.deep,
      Math.min(floor, high + (high < floor ? (1 - k) * 0.6 : 0)),
      0.6,
      PEPERINO,
      high < floor,
    )
  flat(
    S,
    [
      [-hw + (high < floor ? T : 0), v0 + (high < floor ? T : 0)],
      [hw - (high < floor ? T : 0), v0 + (high < floor ? T : 0)],
      [hw - (high < floor ? T : 0), -R + 6],
      [-hw + (high < floor ? T : 0), -R + 6],
    ],
    inner + (high >= floor ? 0.1 : 0),
    RAW.concrete,
    COL.concrete,
  )
  // Its half-columns, storey by storey in line with the arcade's.
  let z = 0
  for (const st of d.storeys) {
    const ent = Math.min(1.5, st.h * 0.13)
    if (high < z + 1 || z + st.h > floor) break
    const up = Math.min(high, z + st.h - ent)
    const whole = high >= z + st.h - 0.2
    const D = Frame.diameter(st.h - ent, st.order ?? 'tuscan')
    for (const [Q, len, bays] of [
      [S.sub(0, v0, 0), 2 * hw, 5],
      [S.sub(hw, -R - behind / 2, -Math.PI / 2), behind, 2],
      [S.sub(-hw, -R - behind / 2, Math.PI / 2), behind, 2],
    ] as [Frame, number, number][])
      for (let k = 0; k <= bays; k++) {
        const u = -len / 2 + D * 0.6 + ((len - D * 1.2) * k) / bays
        if (whole) Q.column(u, 0, D, z, st.h - ent, st.order ?? 'tuscan', TRAVERTINE, true)
        else Q.drum(u, 0, D / 2, D / 2, z, up - lag(k + i), 8, TRAVERTINE, TRAVERTINE)
      }
    if (whole)
      S.box(-hw - 0.35, hw + 0.35, v0 - 0.35, -R + 6, z + st.h - ent, z + st.h, TRAVERTINE)
    z += st.h
  }
  if (i < 3) return
  // The temple: its platform and walls, and the porch's columns up as far as the crane had got.
  const P = S.on(0, -R + l / 2 - behind, floor)
  const [back, front] = [-l / 2, l / 2]
  ashlar(P, [-w / 2, w / 2, back, front], 0, 1.2, 0.6, TRAVERTINE)
  const door = front - 7.4
  const [wall, e] = [1.1, w / 2 - 1.5]
  const tall = (seed: number) => (q: number) =>
    1.2 + 8.6 + (lag(seed + Math.round(q * 8)) - 0.5) * 1.6
  for (const [k, r] of (
    [
      [-e, e, back + 1.2, back + 1.2 + wall],
      [-e, -e + wall, back + 1.2 + wall, door],
      [e - wall, e, back + 1.2 + wall, door],
      [-e, -2, door - wall, door],
      [2, e, door - wall, door],
    ] as Rect[]
  ).entries())
    walled(P, r, 1.2, tall(k * 11), 2.4)
  const D = t.column / 10
  const [n, m] = [5, 2]
  for (let k = 0; k <= n; k++)
    for (let j = 0; j < m; j++) {
      if (j && k && k < n) continue
      const u = -w / 2 + 1.3 + ((w - 2.6) * k) / n
      const v = front - 1.3 - j * 3.5
      const up = k < 4 ? 1 : k === 4 ? 0.55 : 0.2
      if (up === 1) P.column(u, v, D, 1.2, t.column, 'corinthian', TRAVERTINE)
      else
        P.drum(
          u,
          v,
          D / 2,
          D * 0.47,
          1.2,
          1.2 + t.column * up,
          14,
          TRAVERTINE,
          TRAVERTINE,
          0,
          Math.PI * 2,
          true,
        )
    }
  // The first of the architrave.
  P.box(-w / 2 + 0.7, -w / 2 + 8.2, front - 1.9, front - 0.7, 13.2, 14.1, TRAVERTINE)
  clutter(P, () => {
    scaffold(
      P,
      ringFaces([-w / 2, w / 2, back, door], 0.9, [true, true, false, true]),
      0,
      13,
    )
    hoist(
      P,
      { foot: [2.2, 1.6], spread: [1, 0], head: [3.6, front - 1.4, 18.6] },
      TRAVERTINE,
      1.2,
      4.4,
      0.5,
    )
  })
}

/** The scaffolds and cranes of the theatre, and what lies about in its orchestra. */
function around(S: Site, d: Theatre, i: number) {
  const R = d.radius
  const slope = slopeOf(d)
  // Round the stretch of the curve that is being built, or, at the north end, plastered.
  const poles = (t0: number, t1: number, top: number) =>
    scaffold(
      S,
      arcFaces(0, 0, R + 1.3, round(t0), round(t1), Math.round((t1 - t0) * 16), 1.2),
      0,
      top,
    )
  if (i === 1) poles(0.42, 0.8, 13)
  if (i === 2) poles(0.5, 0.88, 24.4)
  if (i === 3) {
    poles(0.63, 0.94, 36)
    poles(0.19, 0.44, 36)
  }
  if (i) {
    const half = (d.stage ?? 0) / 2
    const v1 = STAGE + d.scaena
    const top = Math.min(d.h + 3, THEATRE.scaena[i] + 1)
    scaffold(
      S,
      [{ a: [-half, v1 + 1.2], b: [half, v1 + 1.2], inward: [0, -1], reach: 1.15 }],
      0,
      top,
    )
  }
  // The cranes: outside while the ground storey goes up, then standing on what is built.
  const crane = (t: number, r: number, z: number, over: number, h: number) => {
    const a = round(t)
    const Q = S.on(Math.cos(a) * r, Math.sin(a) * r, z, Math.PI / 2 - a)
    hoist(
      Q,
      { foot: [0, 0], spread: [1, 0], head: [0, over - r, h] },
      TRAVERTINE,
      0,
      3.4,
      0.42,
    )
  }
  if (i === 0) crane(0.3, R + 5.4, 0, R - 1, 11)
  if (i === 1) {
    crane(0.62, R + 6, 0, R - 1.5, 18)
    crane(0.5, 27, slope(27) - BED, 38, 15)
  }
  if (i === 2) {
    crane(0.66, R - 14, 0, R - 2, 29)
    crane(0.6, 55, slope(55) - BED, 65, 15)
  }
  if (i === 3) {
    crane(0.79, 60, slope(60) - BED, R - 2, 17)
    crane(0.4, 53, slope(53), 61, 13)
  }
  // The orchestra: mortar and stone for the walls about it, last the marble of its floor.
  const o = d.orchestra
  if (i < 3) {
    heap(S.sub(-8, -5), 2.6, 1.5, COL.pozzolana, 3)
    heap(S.sub(-2.6, -8), 2.4, 1.3, COL.rubble, 7)
    pit(S.sub(7, -4.6, 0.3))
    cubes(S.sub(-13, -7, 0.5), 2)
    cubes(S.sub(-10.4, -10.4, 0.8), 5)
    cubes(S.sub(3, -13.6, 0.1), 6)
    cart(S.sub(10.4, -11, 2.2), false, i + 3)
  }
  for (let k = 0; k < 4; k++) {
    const [u, v] = at(o - 4 - (k % 2) * 3.4, round(0.2 + k * 0.2))
    stack(S.sub(u, v, k * 0.6), i > 1 ? C.seating : PEPERINO, 3, 2, k + i)
  }
  if (i === 2) shed(S.sub(-16, 3.6, 0.05))
  // Spoil from the footings, thrown up outside the curve till it is wanted for filling.
  if (!i)
    for (const [r, t, w] of [
      [R + 4.4, 0.76, 3],
      [R + 5, 0.83, 3.6],
      [R + 4.6, 0.89, 3.2],
      [R + 4.8, 0.95, 3.4],
    ])
      heap(S.sub(...at(r, round(t))), w, w * 0.42, COL.earth, r)
}

// --- the portico --------------------------------------------------------------------------

interface Porticus {
  depth: number
  h: number
  order: Storey['order']
  shops?: { depth: number }
  door?: number
  beds?: { w: number; walk: number; end: number; rows: number; spacing: number }
}

/**
 * The portico: its lines pegged out and its footings begun while its court is the yard for
 * the whole, its walls from 58, its columns from 57, its trees last.
 */
export function pompeyPortico(F: Frame, d: Porticus, w: number, l: number) {
  const face = F.b.face
  const shade = F.b.shade
  const order = d.order ?? 'ionic'
  yearly(F, (S, i) => {
    const deep = d.depth
    const wall = porticoWall(d.h, deep)
    trodden(S, [-w / 2 - 12, w / 2 + 6, -l / 2 - 6, l / 2 + 2], 8, (u, v) =>
      Math.max(Math.abs(u) - w / 2, Math.abs(v) - l / 2 - 1),
    )
    const s = d.shops?.depth ?? 0
    // Its outer walls and the shops' (north, east either side of the senate house, south).
    const g = (d.door ?? 0) / 2
    const lines: [Rect, number][] = [
      [[w / 2, w / 2 + 0.9, -l / 2 - 0.9, l / 2], 0.4],
      [[-w / 2, -g, -l / 2 - 0.9, -l / 2], 0.8],
      [[g, w / 2, -l / 2 - 0.9, -l / 2], 0.9],
      [[-w / 2 - 0.9, -w / 2, -l / 2 - 0.9, l / 2], -0.9],
      [[-w / 2 - s, -w / 2 - s + 0.8, -l / 2, l / 2], -1.5],
    ]
    // How high they are, on average, going down towards the theatre.
    const high = [0, 1.8, 6.6, wall][i]
    for (const [k, [r, lead]] of lines.entries()) {
      if (i === 3) {
        if (k < 4) continue
        walled(S, r, 0, () => wall - 0.1)
        continue
      }
      if (i)
        walled(
          S,
          r,
          0,
          (t) =>
            Math.max(
              0.4,
              high +
                lead -
                (k === 1 || k === 2 ? 0 : t * (i + 1)) +
                (lag(k * 31 + Math.round(t * 60) + i) - 0.5) * 0.9,
            ),
          6,
        )
      else {
        // Dug and cast from the east end; the rest pegged out and corded.
        const [u0, u1, v0, v1] = r
        const across = u1 - u0 > v1 - v0
        const to = across ? v1 : v0 + (v1 - v0) * (0.34 + k * 0.05)
        ashlar(S, [u0 - 0.4, u1 + 0.4, v0, to], 0, 0.35, 0.5, SITE.core)
        if (across) continue
        flat(
          S,
          [
            [u0 - 0.3, to],
            [u1 + 0.3, to],
            [u1 + 0.3, to + 26],
            [u0 - 0.3, to + 26],
          ],
          0.16,
          RAW.earth,
          COL.pit,
        )
        clutter(S, () => {
          for (let q = 0; q < 5; q++)
            heap(S.sub(u1 + 2.2, to + 3 + q * 5.2), 1.5, 0.7, COL.earth, q + k)
          cords(S, [u0, to + 26], [u0, v1])
        })
      }
    }
    if (!i)
      clutter(S, () => {
        // Where the columns will stand.
        const [a, c] = [w / 2 - deep, -l / 2 + deep]
        cords(S, [a, c], [a, l / 2])
        cords(S, [-a, c], [-a, l / 2])
        cords(S, [-a, c], [a, c])
      })
    // The cross walls of the shops.
    if (i)
      for (let v = -l / 2 + 8; v < l / 2; v += 10)
        walled(S, [-w / 2 - s + 0.8, -w / 2 - 0.9, v, v + 0.6], 0, () =>
          i === 3 ? wall - 0.1 : Math.max(0.4, high - 1.6 - lag(v) * 0.8),
        )
    if (i > 1) {
      // Its floors and columns: along the east in 57, then all but the south's roof.
      const b = S.b
      const own = b.dates
      const none = [1, 0, 1, 0]
      quadriporticus(S, w, l, {
        depth: deep,
        h: d.h,
        order,
        face,
        shade,
        court: null,
        sides: [false, true, true, true],
        door: d.door,
        stage: (part, side) => {
          const built =
            i === 3
              ? part !== 'roof' || side !== 3
              : (part === 'floor' && side !== 3) || (part === 'colonnade' && side === 2)
          b.dates = built ? own : none
        },
      })
      b.dates = own
      if (i === 3) {
        // Rafters bare along the south, tiles going on from the east.
        const n = 66
        const z0 = d.h + 0.4 + Math.max(0.8, d.h * 0.18)
        for (let k = 0; k < n; k++) {
          const v = -l / 2 + deep + ((l - deep) * (k + 0.5)) / n
          beam(
            S,
            [-w / 2 - 0.9, v, wall],
            [-w / 2 + deep + 0.3, v, z0 + 0.05],
            0.2,
            SITE.timber,
          )
        }
        rafters(S, -w / 2 - s, -w / 2 - 0.9, -l / 2, l / 2, wall, wall + 1.2)
      }
      if (i === 2)
        // Shafts for the north side, set up as they come from the lathe.
        for (let k = 0; k < 13; k++) {
          const v = -l / 2 + deep + 3.6 * (k + 1)
          const D = Frame.diameter(d.h, order)
          const u = w / 2 - deep + D
          if (k < 7) S.column(u, v, D, 0.4, d.h, order, face)
          else if (k < 10)
            S.drum(
              u,
              v,
              D / 2,
              D * 0.46,
              0.4,
              0.4 + 5.4 - (k - 7) * 1.8,
              10,
              face,
              face,
              0,
              Math.PI * 2,
              true,
            )
        }
    }
    clutter(S, () => yard(S, d, w, l, i))
  })
}

/** A line set out for a wall: pegs, and the cord between them. */
function cords(F: Frame, a: Pt, c: Pt) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1])
  const n = Math.max(1, Math.round(L / 14))
  const p = (k: number, z: number) => [
    a[0] + ((c[0] - a[0]) * k) / n,
    a[1] + ((c[1] - a[1]) * k) / n,
    z,
  ]
  for (let k = 0; k <= n; k++) {
    beam(F, p(k, 0), p(k, 1), 0.14, SITE.pole)
    if (k < n) beam(F, p(k, 0.8), p(k + 1, 0.8), 0.07, SITE.rope)
  }
}

/** The yard in the court; and in the last year the beds, dug and planted from the east. */
function yard(S: Site, d: Porticus, w: number, l: number, i: number) {
  const inner = w / 2 - d.depth
  const on = (u: number, v: number, turn = 0) => S.sub(u, v, turn)
  if (i === 3 && d.beds) {
    const { w: bw, walk, end, spacing, rows } = d.beds
    const [v0, v1] = [-l / 2 + d.depth + end, l / 2 - end]
    for (const s of [-1, 1]) {
      const [a, c] = s > 0 ? [walk / 2, walk / 2 + bw] : [-walk / 2 - bw, -walk / 2]
      const to = s > 0 ? v1 : v1 - 58
      flat(
        S,
        [
          [a, v0],
          [c, v0],
          [c, to],
          [a, to],
        ],
        0.3,
        RAW.earth,
        SOIL,
      )
      ashlar(S, [a, a + 0.5, v0, to], 0, 0.75, 0.5, TUFA)
      ashlar(S, [c - 0.5, c, v0, to], 0, 0.75, 0.5, TUFA)
      ashlar(S, [a + 0.5, c - 0.5, v0, v0 + 0.5], 0, 0.75, 0.5, TUFA)
      for (let r = 0; r < rows; r++)
        for (let v = v0 + spacing / 2; v < to - 26; v += spacing) {
          const u = a + (bw * (r + 0.5)) / rows
          S.tree(u, v, 1.9, 'oak', 0.3)
          beam(S, [u + 0.5, v, 0.3], [u + 0.5, v, 2.4], 0.1, SITE.pole)
        }
      // Holes open for the next, and carts of trees and soil.
      for (let r = 0; r < rows; r++)
        for (let k = 0; k < 3; k++) {
          const u = a + (bw * (r + 0.5)) / rows
          heap(on(u + 1.7, to - 22 + k * spacing), 1.3, 0.7, SOIL, k + r * 3)
        }
      cart(on((a + c) / 2, to + 5, 0.4 * s), false, s + 4)
    }
    for (let k = 0; k < 4; k++)
      heap(on(-16 + k * 1.2, l / 2 - 40 - k * 9), 3.4, 1.7, SOIL, k)
  }
  // Lime slaking, and the red volcanic sand and broken tufa for the concrete.
  const pits = [3, 4, 3, 1][i]
  for (let k = 0; k < pits; k++) pit(on(-inner + 9, l / 2 - 20 - k * 8, 0.04))
  const heaps = [5, 7, 5, 1][i]
  for (let k = 0; k < heaps; k++) {
    const u = -inner + 20 + (k % 2) * 7.4
    const v = l / 2 - 14 - k * 5.4
    if (i === 3) break
    heap(on(u, v), 3.4 - (k % 3) * 0.4, 1.9, k % 2 ? COL.rubble : COL.pozzolana, k + 2)
  }
  // Squared stone off the river boats, by kind, and the tufa cut for facing.
  const rowsOf = (n: number, u0: number, v0: number, col: THREE.Color, seed: number) => {
    for (let k = 0; k < n; k++)
      stack(
        on(u0 + (k % 3) * 6.4, v0 - Math.floor(k / 3) * 4.6, (lag(seed + k) - 0.5) * 0.1),
        col,
        3,
        k % 4 === 3 ? 1 : 2,
        seed + k,
      )
  }
  const edge = i === 3 ? 38 : 12
  rowsOf([9, 11, 7, 2][i], edge, l / 2 - 14, PEPERINO, 3)
  rowsOf([4, 6, 8, 4][i], edge, l / 2 - 38, TRAVERTINE, 21)
  for (let k = 0; k < [6, 12, 9, 0][i]; k++)
    cubes(on(-inner + 8 + (k % 4) * 4, l / 2 - 60 - Math.floor(k / 4) * 3.6, lag(k)), k)
  // By the portico's own walls as they go up: tufa for the facing, rubble, sand.
  if (i === 1 || i === 2)
    for (const s of [-1, 1])
      for (let k = 0; k < 6; k++) {
        const [u, v] = [s * (inner - 5 - (k % 2) * 2), l / 2 - 92 - k * 16]
        if (v < -l / 2 + d.depth + 6) continue
        if (k % 3 === 0) cubes(on(u, v, k), k + 5)
        else
          heap(
            on(u, v),
            2.2 + (k % 2) * 0.5,
            1.2,
            k % 3 === 1 ? COL.rubble : COL.pozzolana,
            k,
          )
        if (k % 2) stack(on(u - s * 7, v + 5, 0.05 * k), TUFA, 3, 2, k + s)
      }
  if (i < 3)
    for (let k = 0; k < 3; k++) cubes(on(-14 + k * 14, -l / 2 + d.depth + 7, k), k + 9)
  // Timber for scaffolds, centering and roofs.
  for (let k = 0; k < [4, 7, 7, 3][i]; k++)
    timbers(on(inner - 8 - (k % 2) * 4.4, l / 2 - 22 - Math.floor(k / 2) * 11, 0.03), 9, k)
  if (i < 3) {
    shed(on(-10, l / 2 - 26, 0.03))
    shed(on(-10, l / 2 - 38, -0.02))
  }
  shed(on(inner - 9, l / 2 - 72, Math.PI / 2))
  // Marble and columns for the portico and the stage, once they are wanted.
  if (i === 2)
    for (let k = 0; k < 9; k++)
      S.sub(18 + (k % 3) * 2.2, -4 - Math.floor(k / 3) * 2.4).drum(
        0,
        0,
        0.44,
        0.42,
        0,
        1.8,
        12,
        S.b.face,
        S.b.face,
        0,
        Math.PI * 2,
        true,
      )
  // Carts on the way through, from the river's side.
  for (let k = 0; k < [5, 6, 5, 2][i]; k++)
    cart(
      on(-2 + (k % 2) * 5 + (i === 3 ? 34 : 0), 64 - k * 17, k % 2 ? 0.1 : 3.2),
      false,
      k,
    )
}

// --- the senate house ---------------------------------------------------------------------

interface Curia {
  h: number
  podium: number
}

export function pompeyCuria(F: Frame, d: Curia, w: number, l: number) {
  const face = F.b.face
  yearly(F, (S, i) => {
    const P = d.podium
    const front = l / 2 - Frame.flight(P)
    const [u, back] = [w / 2, -l / 2]
    trodden(S, [-u - 6, u + 6, back - 4, l / 2 + 3], 5, (x, v) =>
      Math.max(Math.abs(x) - u - 1, back - v, v - l / 2),
    )
    const ring: Pt[] = [
      [-u, back],
      [u, back],
      [u, front],
      [-u, front],
    ]
    if (!i) {
      // The concrete of the foundation, boarded where the last of it is still to be cast.
      const mid = 3
      ashlar(S, [-u, u, back, mid], 0, 0.5, 0.5, SITE.core, false)
      flat(S, [ring[0], ring[1], [u, mid], [-u, mid]], 0.5, RAW.concrete, COL.concrete)
      flat(S, [[-u, mid], [u, mid], ring[2], ring[3]], 0.14, RAW.earth, COL.pit)
      planks(
        S,
        [
          [-u, mid],
          [-u, front],
          [u, front],
          [u, mid],
        ],
        0,
        0.7,
        4,
      )
      clutter(S, () => {
        heap(S.sub(-5, 7), 2.4, 1.2, COL.pozzolana, 4)
        heap(S.sub(4.4, 6.4), 2.2, 1, COL.rubble, 6)
        cart(S.sub(8.6, 8, 0.4), false, 2)
      })
      return
    }
    // Three rows of blocks round the concrete base.
    const c = P / 3
    for (const r of [
      [-u, u, back, back + 1.3],
      [-u, u, front - 1.3, front],
      [-u, -u + 1.3, back + 1.3, front - 1.3],
      [u - 1.3, u, back + 1.3, front - 1.3],
    ] as Rect[])
      ashlar(S, r, i === 1 ? 0 : -S.deep, P, c, TUFA)
    flat(
      S,
      [
        [-u + 1.3, back + 1.3],
        [u - 1.3, back + 1.3],
        [u - 1.3, front - 1.3],
        [-u + 1.3, front - 1.3],
      ],
      P - 0.06,
      RAW.concrete,
      COL.concrete,
    )
    if (i > 1) S.steps(-w * 0.3, w * 0.3, front, l / 2, 0, P, '+v', i === 3 ? face : TUFA)
    // The walls, faced outside and in; the back leading, the door left open.
    const T = 1.3
    const full = P + d.h
    const at = (seed: number, lead: number) => (t: number) =>
      i === 3
        ? full
        : Math.min(
            full,
            P + [0, 1.6, 9.4][i] + lead + (lag(seed + Math.round(t * 7)) - 0.5) * 1.1,
          )
    walled(S, [-u, u, back, back + T], P, at(1, 1.6), 4)
    walled(S, [-u, -u + T, back + T, front - T], P, at(12, 0.6), 4)
    walled(S, [u - T, u, back + T, front - T], P, at(23, 0.1), 4)
    walled(S, [-u, -1.6, front - T, front], P, at(34, -0.7), 4)
    walled(S, [1.6, u, front - T, front], P, at(45, -1), 4)
    if (i > 1) {
      S.box(-2.4, 2.4, front - T - 0.1, front + 0.1, P + 7, P + 7.7, TRAVERTINE)
      walled(S, [-1.6, 1.6, front - T, front], P + 7.7, at(50, -0.8), 4)
    }
    if (i === 3) {
      const apex = full + (u + 0.4) * (2 / 9)
      for (const v of [back, front - 0.8])
        for (const q of [v, v + 0.8])
          S.tri([-u, q, full], [u, q, full], [0, q, apex - 0.1], TUFA)
      rafters(S, -u - 0.4, u + 0.4, back - 0.4, front + 0.4, full, apex)
      S.box(-u - 0.45, u + 0.45, back - 0.45, back + 0.6, full - 0.5, full, face)
      for (const e of [-1, 1])
        S.box(
          ...((e < 0 ? [-u - 0.45, -u + 0.6] : [u - 0.6, u + 0.45]) as [number, number]),
          back + 0.6,
          front,
          full - 0.5,
          full,
          face,
        )
    }
    clutter(S, () => {
      const top = [0, 4, 12.5, full + 1][i]
      scaffold(S, ringFaces([-u, u, back, front], 1.2, [true, true, false, i > 1]), 0, top)
      if (i === 1)
        hoist(S, { foot: [3, 5], spread: [1, 0], head: [-3, -7, 14] }, TUFA, P, 3.4, 0.25)
      if (i === 2)
        hoist(
          S,
          { foot: [0, 4], spread: [1, 0], head: [1, -6, 21] },
          SITE.timber,
          P,
          5,
          0.18,
        )
      for (let k = 0; k < [0, 4, 4, 0][i]; k++)
        cubes(S.sub(u + 3.6 + (k % 2) * 2.6, front - 3 - k * 3.4, k), k)
    })
  })
}
