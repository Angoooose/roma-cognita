/**
 * The foundations of the Theatre of Marcellus, which lay for twenty years before it was built
 * on them (theatres.ts).
 *
 * Caesar "laid the foundations, but did not finish it" in 44 BCE, and was blamed "for
 * tearing down the dwellings and temples on the site, and likewise because he burned up the
 * statues, which were almost all of wood" (Cassius Dio 43.49.2–3). When Marcellus died in
 * 23 they were still what "had already been laid by the former Caesar" (53.30.5). So in 44
 * it is a site at work, and from 43 one left standing, with the weather and grass at it.
 *
 * What was laid is on the section of Ciancio Rossetto and Buonfiglio 2010, p. 56 (in Passos
 * 2021, `passos-2021`, fig. 11): a slab of concrete under the seats, 35 m wide; a ring of
 * earth left within it; a second footing at the orchestra's edge; and under the outer 14 m
 * a bed of oak piles, "10 e 20 cm" apart, driven before the concrete was poured over them.
 * Vitruvius gives the method for such ground (3.4.2): dug out, "set with piles", which are
 * "driven down by machinery, very closely together".
 *
 * Drawn otherwise than it was: the pit is shallower than its 7.5 m, as the terrain is one
 * for every year, so the slab shows only its uppermost 2 m; and the piles stand a metre
 * apart, to be told from each other. Guessed: how much of it Caesar's men had done and from
 * which end, the bays it was cast in, the gear and heaps, and how it aged.
 */
import { EXAGGERATION } from '@roma-cognita/world'
import * as THREE from 'three/webgpu'
import type { Frame } from './architecture.ts'
import { ALWAYS, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { draped } from './statues.ts'
import { beam, lag, SITE_COLOURS as SITE } from './works.ts'
import { as, at, COL, flat, heap, pit, planks, shed, Site, upright } from './worksite.ts'

/** Its rings, metres from the middle of the orchestra (see above). */
const RING = {
  slab: [24.7, 60],
  earth: [15, 24.7],
  inner: [11.2, 15],
} as const
/** The slab's bands, cast one beyond another, and how many bays each is cast in. */
const BANDS = [24.7, 35.5, 46, 60]
const BAYS = 24
/** A lift of the concrete as poured, and how many show over the floor of the pit. */
const POUR = 0.55
const LIFTS = 4
const TOP = POUR * LIFTS
/** The piles: how far in from the slab's edge they go, and how far apart they are drawn. */
const PILES = { in: 14, apart: 1.05 }

/**
 * How far apart the heights in `rim` are, metres, the first of them this far inside the
 * ground's own pit: the one drawn here begins there, to stand clear of it.
 */
const STEP = 2.5

/** What years it is seen in, and how far grass has got: 0 none, 1 over all of it. */
const STATES: { from: number; to: number; grown: number }[] = [
  { from: -43, to: -43, grown: 0 },
  { from: -42, to: -40, grown: 0.3 },
  { from: -39, to: -34, grown: 0.6 },
  { from: -33, to: -22, grown: 0.85 },
]

export interface TheatreFooting {
  /**
   * The ground round the pit: points along its edge, across and along, the way out of it,
   * and how high the ground stands over its floor at each `STEP` out, from one inside it.
   */
  rim: number[][]
  pit: { r: number; v: number; bank: number }
}

export function theatreFooting(F: Frame, d: TheatreFooting) {
  const b = F.b
  const W = b.works
  const occludes = b.occludes
  b.rise = null
  const [first, last] = W ? [W.first, W.last] : [STATES[0].from, STATES[3].to]
  /** Draws what stood in some years, those of them it is built for. */
  const during = (from: number, to: number, build: () => void) => {
    const [y0, y1] = [Math.max(from, first), Math.min(to, last)]
    if (y0 > y1) return
    b.dates = [y0, y1, 1, 0]
    build()
  }
  // The middle of the orchestra; the seats behind it are towards −v.
  const O = F.sub(0, d.pit.v)
  during(STATES[0].from, STATES[3].to, () => {
    slab(O)
    middle(O)
    piles(O)
  })
  b.occludes = false
  STATES.forEach(({ from, to, grown }, i) =>
    during(from, to, () => {
      dug(F, d, grown)
      const [e0, e1] = RING.earth
      sheet(
        O,
        [0, 1 / 3, 2 / 3, 1].map((t) =>
          arc(e0 + (e1 - e0) * t, round(0), round(1), 24).map(([u, v]) => [
            u,
            v,
            TOP - 0.1 + 0.12 * Math.sin(t * Math.PI),
            Math.max(0.4, bare(1, grown, u + 7, v)),
          ]),
        ),
        true,
      )
      if (i) left(O, grown, i)
      else working(O)
    }),
  )
  b.occludes = occludes
  b.dates = ALWAYS
}

const arc = (r: number, a0: number, a1: number, n: number): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => at(r, a0 + ((a1 - a0) * i) / n))
/** The angle a share `t` of the way round the seats, from the south-east end. */
const round = (t: number) => Math.PI * (1 + t)

/**
 * How many lifts had been cast in a bay of a band: all in the first two-thirds, going down
 * in steps to where only the piles were in, the inner bands ahead of the outer.
 */
function cast(band: number, bay: number) {
  if (bay < 0 || bay >= BAYS || band < 0 || band > 2) return 0
  const got = 18.5 - band * 1.4 + (lag(band * 5 + 3) - 0.5)
  return Math.max(0, Math.min(LIFTS, Math.ceil((got - bay) * 1.15)))
}
/** The height a bay stands to: no two were struck off quite alike. */
const reached = (band: number, bay: number) => {
  const n = cast(band, bay)
  return n ? n * POUR + (lag(band * 31 + bay * 7) - 0.5) * 0.12 : 0
}

/** The slab, as far as it was `cast`; or, `whole`, with what Augustus' men added to it. */
function slab(O: Frame, whole = false) {
  const level = (band: number, bay: number) =>
    whole ? (bay < 0 || bay >= BAYS || band < 0 || band > 2 ? 0 : TOP) : reached(band, bay)
  const tint = (k: number) => COL.concrete.clone().multiplyScalar(0.93 + lag(k) * 0.13)
  for (let j = 0; j < 3; j++) {
    const [r0, r1] = [BANDS[j], BANDS[j + 1]]
    for (let i = 0; i < BAYS; i++) {
      const z = level(j, i)
      if (!z) continue
      const [a0, a1] = [round(i / BAYS), round((i + 1) / BAYS)]
      const col = tint(j * 13 + i)
      const [inner, outer] = [arc(r0, a0, a1, 2), arc(r1, a0, a1, 3)]
      flat(O, [...inner, ...[...outer].reverse()], z, RAW.concrete, col)
      // Its sides, wherever what is beside it is lower.
      const side = (line: Pt[], beside: number) =>
        upright(O, line, beside, z, RAW.concrete, col)
      side([...outer].reverse(), j < 2 ? level(j + 1, i) : 0)
      side(inner, j ? level(j - 1, i) : TOP)
      side([outer[0], inner[0]], level(j, i - 1))
      side([inner[2], outer[3]], level(j, i + 1))
      // Boards still up along the edge of an unfinished bay.
      const [n, next] = [cast(j, i), cast(j, i + 1)]
      if (!whole && next < n && n > 1)
        planks(
          O,
          [at(r1 - 0.3, a1 + 0.004), at(r0 + 0.3, a1 + 0.006)],
          next * POUR,
          z + 0.25,
          j * 9 + i,
        )
    }
  }
}

/**
 * The slab in the years the theatre goes up on it (theatres.ts), all of it cast now; its pit
 * open round it for the first `FILLED` of them, until the ground there is raised.
 */
export function theatreSlab(F: Frame, d: TheatreFooting, i: number) {
  const O = F.sub(0, d.pit.v)
  slab(O, true)
  middle(O)
  if (i < FILLED) dug(F, d, 0)
}
const FILLED = 4

/** The earth left between the footings, and the footing round the orchestra. */
function middle(O: Frame) {
  const [e0, e1] = RING.earth
  const n = 24
  const ring = (r0: number, r1: number, a0: number, a1: number) => [
    ...arc(r0, a0, a1, n),
    ...arc(r1, a0, a1, n).reverse(),
  ]
  const [w, e] = [round(0), round(1)]
  upright(O, arc(e1, w, e, n).reverse(), 0, TOP - 0.1, RAW.earth, COL.pit)
  for (const a of [w, e])
    upright(O, [at(e0, a), at(e1, a)], 0, TOP - 0.1, RAW.earth, COL.pit)
  // The footing, cast as far round as the slab, and beyond it the earth's bare face.
  const [r0, r1] = RING.inner
  const to = round(0.78)
  flat(O, ring(r0, r1, w, to), TOP + 0.05, RAW.concrete, COL.concrete)
  upright(O, arc(r0, w, to, n), 0, TOP + 0.05, RAW.concrete, COL.concrete)
  for (const a of [w, to])
    upright(O, [at(r0, a), at(r1, a)], 0, TOP + 0.05, RAW.concrete, COL.concrete)
  upright(O, arc(e0, to, e, 8), 0, TOP - 0.1, RAW.earth, COL.pit)
}

/** The oak piles, their heads standing out of the pit's floor where no concrete is over them. */
function piles(O: Frame) {
  const oak = [
    new THREE.Color('#7A6348'),
    new THREE.Color('#6B563E'),
    new THREE.Color('#87704F'),
  ]
  const R = RING.slab[1] - 0.6
  for (let j = 0; j * PILES.apart < PILES.in; j++) {
    const r = R - j * PILES.apart
    const n = Math.floor((Math.PI * r) / PILES.apart)
    for (let i = 0; i < n; i++) {
      const t = (i + (j % 2) / 2 + 0.25) / n
      if (cast(2, Math.floor(t * BAYS))) continue
      const k = j * 71 + i
      // The last of them are not in yet.
      if (t > 0.965 - lag(k) * 0.03) continue
      const [u, v] = at(r + (lag(k) - 0.5) * 0.2, round(t))
      const [s, z] = [0.17, 0.45 + lag(k + 9) * 0.5]
      const col = oak[k % 3]
      const c: Pt[] = [
        [u - s, v - s],
        [u + s, v - s],
        [u + s, v + s],
        [u - s, v + s],
      ]
      for (let e = 0; e < 4; e++) {
        const [p, q] = [c[e], c[(e + 1) % 4]]
        O.quad([...p, -0.1], [...q, -0.1], [...q, z], [...p, z], col)
      }
      O.quad([...c[0], z], [...c[1], z], [...c[2], z], [...c[3], z], COL.plank[k % 3])
    }
  }
}

/** Ground: a grid of points across, along, height, and how bare; `under` when its rows run the other way. */
function sheet(F: Frame, rows: number[][][], under = false) {
  const up: [number, number, number] = [0, 0, 1]
  const p = ([u, v, z, c]: number[]) => [u, v, z, u, v, c]
  as(F, RAW.ground, () => {
    for (let j = 0; j + 1 < rows.length; j++)
      for (let i = 0; i + 1 < rows[j].length; i++) {
        const q = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]].map(p)
        if (under) q.reverse()
        F.tri(q[0], q[1], q[2], COL.white, [up, up, up])
        F.tri(q[0], q[2], q[3], COL.white, [up, up, up])
      }
  })
}

/** How bare ground worn `worn` is once grass has got `grown` of the way over it, in patches. */
const bare = (worn: number, grown: number, u: number, v: number) => {
  const patch =
    Math.sin(u * 0.21 + v * 0.13 + 1) * 0.5 + Math.sin(v * 0.31 - u * 0.17 + 2.2) * 0.5
  return Math.max(0, Math.min(1, worn - grown * (0.86 + patch * 0.45)))
}

/** The pit's floor, the yard before it and its sloping sides, greener as the years go. */
function dug(F: Frame, d: TheatreFooting, grown: number) {
  const { r: wide, v: mid, bank } = d.pit
  const r = wide - STEP
  // The floor, and the yard, wearing out into the grass towards the river.
  const across = Array.from({ length: 29 }, (_, i) => -1 + i / 14)
  const rows: number[][][] = []
  for (let j = 0; j <= 14; j++) {
    const v = mid - r * Math.cos((j / 14) * (Math.PI / 2))
    const half = Math.sqrt(Math.max(0, r * r - (v - mid) ** 2))
    rows.push(across.map((x) => [x * half, v, 0.05, bare(1, grown, x * half, v)]))
  }
  for (const [out, z, worn] of [
    [6, 0.05, 1],
    [12, 0.05, 1],
    [18, 0.05, 1],
    [23, 0.05, 0.95],
    [28, 0.03, 0.7],
    [33, -0.05, 0],
  ])
    rows.push(
      across.map((x) => {
        const [u, v] = [x * r, mid + out + (out > 24 ? 2.5 * Math.sin(x * 7) : 0)]
        const edge = x < -0.95 ? 0.3 : 1
        return [u, v, z, bare(worn * edge, grown, u, v)]
      }),
    )
  sheet(F, rows)
  // Its sides, up to the ground outside: a slope of their own, or laid over the ground's
  // where that stands higher, by what it was not dug from under.
  const side = (row: number, over: number, worn: number) =>
    d.rim.map(([u, v, ou, ov, ...h], i) => {
      const out = row * STEP
      const from = out - STEP - (row ? 0 : 1)
      const [x, y] = [u + ou * from, v + ov * from]
      // Cut near upright and falling back at its top, clear of the terrain's coarse mesh.
      const slope = h[4] * (1 - Math.max(0, 1 - out / (bank + STEP)) ** 4)
      // As high as the ground beside it too, whose corners fall between two points.
      const near = [d.rim[i - 1], d.rim[i + 1]].map((e) => e?.[4 + row] ?? 0)
      const z = EXAGGERATION * (row % 4 ? Math.max(h[row], ...near, slope) : h[row])
      return [x, y, z + over, h[4] < 0.25 ? 0 : bare(worn, grown * 0.8, x, y)]
    })
  sheet(
    F,
    [
      side(0, 0.03, 1),
      side(1, 0.2, 1),
      side(2, 0.25, 1),
      side(3, 0.2, 0.9),
      side(4, 0.1, 0),
    ],
    true,
  )
}

/** The site at work, 44 BCE. */
function working(O: Frame) {
  const upon = (r: number, t: number, z = 0, turn = 0) => {
    const [u, v] = at(r, round(t))
    return new Site(O, z).sub(u, v, turn)
  }
  // Engines driving the piles, "by machinery" (Vitruvius 3.4.2).
  for (const [r, t, k] of [
    [50, 0.955, 1],
    [57, 0.9, 2],
    [44, 0.88, 3],
  ])
    driver(upon(r, t, 0, k * 0.7), k)
  // Concrete going in: earth, lime and stone carried up onto the slab, and boards to run on.
  for (const [r, t, w, col] of [
    [40, 0.52, 1.5, COL.pozzolana],
    [36, 0.55, 1.2, COL.lime],
    [43, 0.57, 1.7, COL.rubble],
    [53, 0.44, 1.6, COL.rubble],
    [50, 0.47, 1.4, COL.pozzolana],
    [30, 0.6, 1.4, COL.rubble],
  ] as const)
    heap(upon(r, t, TOP), w, w * 0.55, col, r)
  const run = (a: Pt, z0: number, c: Pt, z1: number) => {
    const L = Math.hypot(c[0] - a[0], c[1] - a[1])
    const n: Pt = [(-(c[1] - a[1]) / L) * 0.7, ((c[0] - a[0]) / L) * 0.7]
    O.quad(
      [a[0] - n[0], a[1] - n[1], z0],
      [c[0] - n[0], c[1] - n[1], z1],
      [c[0] + n[0], c[1] + n[1], z1],
      [a[0] + n[0], a[1] + n[1], z0],
      COL.plank[0],
    )
  }
  run([-42, 9], 0.1, [-41, -1.5], TOP + 0.12)
  run([-30, 9], 0.1, [-30, -1.5], TOP + 0.12)
  run(at(26, round(0.6)), TOP + 0.1, at(54, round(0.5)), TOP + 0.14)
  // The yard towards the river, where what came by water was landed.
  const yard = (u: number, v: number, turn = 0) => O.sub(u, v, turn)
  pit(yard(-36, 19, 0.1))
  heap(yard(-25, 20), 3.2, 1.8, COL.pozzolana, 3)
  heap(yard(-19, 23.5), 2.7, 1.5, COL.pozzolana, 8)
  heap(yard(-11, 20), 3, 1.6, COL.rubble, 5)
  heap(yard(-4, 23), 2.5, 1.3, COL.rubble, 12)
  shed(yard(-47, 20, 0.1))
  for (let i = 0; i < 5; i++)
    timbers(yard(30 + (i % 3) * 7, 13 + Math.floor(i / 3) * 5, 0.1), 7, i + 2)
  for (const [u, v, turn] of [
    [-30, 13, 1.7],
    [2, 13, 1.2],
    [18, 24, -0.4],
    [37, 5, 0.3],
  ])
    cart(yard(u, v, turn), false, u)
  spoil(O, 0)
  rubble(O)
  statues(yard(17, 8))
}

/** An engine for driving piles: a tall frame, and a block of oak hauled up it and let fall. */
function driver(S: Frame, k: number) {
  const head = [0, 0, 6.2]
  for (const [u, v] of [
    [-1.3, -1],
    [1.3, -1],
    [0, 2],
  ])
    beam(S, [u, v, 0], head, 0.2, SITE.timber)
  beam(S, [-1.05, -0.8, 1.2], [1.05, -0.8, 1.2], 0.13, SITE.timber)
  const z = 2.2 + lag(k) * 1.8
  beam(S, [0, 0, 0], [0, 0, 1.6], 0.32, COL.plank[1])
  S.box(-0.35, 0.35, -0.35, 0.35, z, z + 0.9, SITE.charred)
  beam(S, [0, 0, z + 0.9], head, 0.06, SITE.rope)
  beam(S, head, [-2.6, -3.6, 1.1], 0.06, SITE.rope)
}

/** The earth dug out and not yet carted off. */
function spoil(O: Frame, grown: number) {
  for (const [u, v, r, h] of [
    [49, 21, 6.6, 2.8],
    [40, 25, 5, 1.9],
    [54, 11, 4.4, 1.7],
  ]) {
    if (grown) turf(O.sub(u, v), r, h * (1 - grown * 0.35), grown, u, 0.5)
    else heap(O.sub(u, v), r, h, COL.earth, u)
  }
}

/** What was left of the houses pulled down: stubs of wall, broken stone and tiles. */
function rubble(O: Frame) {
  const wall = ['#C6B28C', '#B59A76', '#CDBFA3'].map((c) => new THREE.Color(c))
  for (let i = 0; i < 7; i++) {
    const S = O.sub(
      -54 + i * 5.2 + (i > 2 ? 34 : 0),
      27.4 + (i % 2) * 1.4 - (i > 4 ? 8 : 0),
      lag(i) - 0.5,
    )
    heap(S, 1.7 + lag(i + 4), 0.8, i % 2 ? COL.rubble : SITE.rubble, i + 30)
    const col = wall[i % 3]
    const high = 0.7 + lag(i) * 1.5
    for (let k = 0; k < 4; k++)
      S.box(
        -2.6 + k,
        -1.6 + k,
        -1.7,
        -1.25,
        0,
        high * (1 - k * 0.2 - lag(i * 5 + k) * 0.15),
        col,
      )
    S.box(-2.6, -2.15, -1.25, 0.4 + lag(i + 7), 0, high * 0.6, col)
    if (i % 3 === 0) heap(S.sub(3, 1), 1.3, 0.6, SITE.tiles, i)
  }
}

/** The wooden statues of the temples pulled down, burning (Cassius Dio 43.49.3). */
function statues(S: Frame) {
  heap(S, 3, 0.25, new THREE.Color('#3B332C'), 6)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    const [u, v] = at(2.1, a)
    beam(S, [u, v, 0.1], [-u * 0.2, -v * 0.2, 1.5 + lag(i) * 0.5], 0.2, SITE.charred)
  }
  const wood = [
    new THREE.Color('#8C6A47'),
    new THREE.Color('#5E4632'),
    new THREE.Color('#A3814F'),
  ]
  // Two on the fire, one thrown down by it, and the rest waiting their turn.
  const lying = (T: Frame, z: number, col: THREE.Color) => {
    T.box(-0.24, 0.24, -0.14, 0, z - 0.06, z + 0.42, wood[1])
    T.box(-0.2, 0.2, 0, 0.8, z, z + 0.34, col)
    T.box(-0.25, 0.25, 0.8, 1.32, z, z + 0.36, col)
    T.box(-0.07, 0.07, 1.32, 1.42, z + 0.1, z + 0.24, col)
    T.box(-0.11, 0.11, 1.42, 1.68, z + 0.05, z + 0.29, col)
  }
  lying(S.sub(-0.5, -1.2, 0.3), 1.15, wood[1])
  lying(S.sub(0.8, 0.8, 2.6), 1.35, wood[0])
  lying(S.sub(3.9, -2.2, 1), 0.06, wood[2])
  for (const [u, v, turn, h] of [
    [4.4, 0.2, -1.4, 1.75],
    [5.5, 1.1, -1.9, 1.6],
  ]) {
    const T = S.sub(u, v, turn)
    T.box(-0.28, 0.28, -0.24, 0.24, 0, 0.14, wood[1])
    draped(T, 0, 0, 0.14, h, wood[u > 5 ? 2 : 0], 'plain')
  }
}

/** Standing water, brown with silt. */
const MUD = new THREE.Color('#7C8272')

/** The site as it was left, from 43: heaps slumped, water lying, grass taking hold. */
function left(O: Frame, grown: number, state: number) {
  spoil(O, grown)
  // Rain and the river's water in the lowest of it.
  const pool = (u: number, v: number, r: number, k: number) => {
    const n = 18
    const p = (i: number) => {
      const a = (i / n) * Math.PI * 2
      const [x, y] = at(
        r * (1 + 0.2 * Math.sin(2 * a + k) + 0.12 * Math.sin(3 * a + k * 2)),
        a,
      )
      return [u + x, v + y * 0.7, 0.12]
    }
    O.b.look = 0
    for (let i = 0; i < n; i++) O.tri([u, v, 0.12], p(i), p(i + 1), MUD)
  }
  pool(-1, -3, 5.6, 1)
  pool(at(52, round(0.93))[0], at(52, round(0.93))[1], 4.6, 2)
  pool(at(31, round(0.9))[0], at(31, round(0.9))[1], 3.6, 4)
  // What nobody came back for.
  if (state < 3) timbers(O.sub(31, 13, 0.1), state < 2 ? 5 : 3, 3)
  heap(O.sub(-11, 20), 3, 0.9 - grown * 0.4, COL.rubble, 5)
  heap(O.sub(-25, 20), 3.2, 0.8 - grown * 0.4, COL.pozzolana, 3)
  // Grass in the silt over the concrete, first against its edges, then all across it.
  const n = Math.round(20 + grown * 130)
  for (let k = 0; k < n; k++) {
    const t = lag(k * 3 + 1)
    const bay = Math.floor(t * BAYS)
    const r = 26.5 + lag(k * 3 + 2) ** 0.8 * 31
    const band = r < BANDS[1] ? 0 : r < BANDS[2] ? 1 : 2
    const z = reached(band, bay)
    if (z < TOP - 0.2) continue
    // Clear of the steps between one bay and the next.
    const edge = Math.min(...BANDS.map((e) => Math.abs(e - r)))
    const wide = Math.min(1 + lag(k + 50) ** 2 * 4 * (0.5 + grown), edge * 0.95)
    if (wide < 0.6) continue
    const [u, v] = at(r, round((bay + 0.5) / BAYS))
    turf(new Site(O, z).sub(u, v, k), wide, 0.05 + lag(k) * 0.05, grown, k)
  }
}

/** A patch of turf on a low swell, ragged at its edge unless its `foot` is bare earth. */
function turf(S: Frame, r: number, h: number, grown: number, seed: number, foot = 0) {
  const n = r < 2 ? 9 : 14
  const up = (u: number, v: number): [number, number, number] => {
    const [x, y] = [(u / r) * h * 0.8, (v / r) * h * 0.8]
    const l = Math.hypot(x, y, 1)
    return [(S.r[0] * x + S.f[0] * y) / l, (S.r[1] * x + S.f[1] * y) / l, 1 / l]
  }
  const ring = (w: number, z: number, c: number) =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2
      const e = 1 + 0.2 * Math.sin(2 * a + seed) + 0.16 * Math.sin(3 * a + seed * 2.3)
      const [u, v] = at(r * w * e, a)
      return [u, v * 0.85, z, u + seed * 3, v, c]
    })
  const thin = 0.52 - grown * 0.3
  const [out, mid] = [ring(1, 0.02, foot), ring(0.6, h * 0.7, thin)]
  const top = [0, 0, h, seed * 3, 0, thin]
  as(S, RAW.ground, () => {
    const put = (...p: number[][]) =>
      S.tri(p[0], p[1], p[2], COL.white, p.map((q) => up(q[0], q[1])) as never)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      put(out[i], out[j], mid[j])
      put(out[i], mid[j], mid[i])
      put(mid[i], mid[j], top)
    }
  })
}
