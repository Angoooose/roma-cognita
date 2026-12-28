import * as THREE from 'three/webgpu'
import { EXAGGERATION } from '@roma-cognita/world'
import { Frame, PART } from './architecture.ts'
import { ALWAYS, type Builder, C, SKIN } from './builder.ts'

/**
 * The Servian Wall (DESIGN.md §7.7), from what the pipeline laid out along its course
 * (model.ts `WALL`): a curtain of squared tufa laid in courses on a projecting footing,
 * a walk along its top behind a battlemented parapet, and stairs up to it; buttresses
 * and towers along the agger; a gatehouse at each gate; and on the Aventine a row of
 * arched openings for engines.
 */
export interface WallBuild {
  thick: number
  walk: number
  parapet: number
  merlon: number
  bay: number
  gate: { passage: number; pier: number; bastion: number; proud: number; court: number }
  buttress: { wide: number; gap: number; deep: number }
  /** The share of the wall's length that has lost its merlons, its parapet and its top courses, by year (pipeline extent.ts `WALL_DECAY`); none is lost without it. */
  decay?: Record<'merlons' | 'parapet' | 'broken', [number, number][]>
}

/**
 * A point of the curtain: x, y, the ground outside and inside its faces, its walk, how
 * soon it wears, 0 the first to 1 the last (pipeline model.ts `wear`), and the ground a little
 * way out, where what falls from it lies.
 */
type WallPt = number[]
const [WEAR, FALLEN] = [5, 6]
/** A year after all of them. */
const NEVER = 100000

/** A draw from 0 to 1 for a stone, the same in every build. */
const chance = (a: number, c: number) => {
  const v = Math.sin(a * 127.1 + c * 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** The first year the share gone passes `rank`: when a stone of that rank is lost. */
export function lostIn(curve: [number, number][] | undefined, rank: number) {
  if (!curve) return NEVER
  for (let k = 1; k < curve.length; k++) {
    const [[y0, s0], [y1, s1]] = [curve[k - 1], curve[k]]
    if (s1 > rank) return Math.ceil(y0 + ((y1 - y0) * Math.max(0, rank - s0)) / (s1 - s0))
  }
  return NEVER
}

/** Draws with the years narrowed to `from`–`to`, or not at all where none are left. */
function during(b: Builder, from: number, to: number, draw: () => void) {
  const dates = b.dates
  const [first, last] = [Math.max(dates[0], from), Math.min(dates[1], to)]
  if (first > last) return
  b.dates = [first, last, 1, 0]
  draw()
  b.dates = dates
}

/**
 * How high the walk is drawn over the ground `g` at a point of the curtain. It stands at
 * its true height over the higher of the grounds either side, and the drop from that to
 * the lower, the agger's, is drawn out as the ground is.
 */
function walkOver([, , out, inside, walk]: WallPt, g: number) {
  const high = Math.max(out, inside)
  return (high - g) * EXAGGERATION + walk - high
}

/** The point of the curtain's runs nearest `at`: its walk is a tower's, a gate's or an opening's too. */
export function nearestOn(runs: { pts: WallPt[] }[], [x, y]: [number, number]): WallPt {
  let [best, d] = [runs[0].pts[0], Infinity]
  for (const { pts } of runs)
    for (let i = 0; i + 1 < pts.length; i++) {
      const [p, q] = [pts[i], pts[i + 1]]
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]]
      const along = ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1)
      const t = Math.min(1, Math.max(0, along))
      const e = Math.hypot(p[0] + dx * t - x, p[1] + dy * t - y)
      if (e < d) [best, d] = [p.map((v, k) => v + (q[k] - v) * t), e]
    }
  return best
}

export interface Gate {
  name: string
  at: [number, number]
  /** Out of the city, a unit vector. */
  out: [number, number]
  ground: number
  walk: number
  /** How many passages it has, whether its leaves are plated with bronze, and half its length. */
  openings: number
  bronze: boolean
  half: number
  /** The last year it stood, where an arch took its place. */
  until?: number
}

export interface Tower {
  at: [number, number]
  out: [number, number]
  ground: number
  walk: number
}

/** The arched openings on the Aventine: the year they come, a bay's length, and each bay. */
export interface Engines {
  from: number
  bay: number
  bays: Tower[]
}

/** What stands along a run of the curtain, that it is built round. */
export interface Along {
  agger: boolean
  towers: Tower[]
  engines: Engines
}

/** How far each face's foot runs below its ground, metres, so no slope shows under it. */
const FOOT_M = 1.5
/** The footing's top over the ground, and how far it stands out (Middleton 1892, vol. 1, fig. 18), metres. */
const FOOTING = { high: 0.55, out: 0.28 }
/** The parapet's sill between the battlements, over the walk, and its thickness, metres. */
const SILL_M = 0.95
const PARAPET_THICK_M = 0.6
/** The string-course at the walk's level, and the slabs that cap the battlements, metres. */
const STRING = { high: 0.32, out: 0.2 }
const CAP = { high: 0.2, out: 0.09 }
/**
 * The agger's top behind the wall, which the wall lays itself where the bank stands
 * more than `from` over the ground outside: how far back it reaches, to where the
 * terrain has risen to it (pipeline model.ts `BANK_TOP_M`), and how far it dips under
 * the terrain there, metres.
 */
const BANK_TOP = { from: 1, reach: 13, dip: 0.6 }
/** A tower's size along the wall and how far it stands out beyond the outer face, and its height over the walk. */
const TOWER = { wide: 6.8, proud: 3.4, over: 4 }
/** Stairs up the wall's inner face: how far apart, how wide, and a step's rise and tread, metres. */
const STAIR = { every: 120, wide: 1.4, rise: 0.29, tread: 0.32 }
/** A course of the wall: two Roman feet (Platner & Ashby, Murus Servii Tullii), metres. */
const COURSE_M = 0.59
/** An opening for an engine: 11 ft 5 in wide and 9 ft 5 in high (Middleton 1892, vol. 1, fig. 20), metres. */
const OPENING = { wide: 3.5, high: 2.87 }

/** The height above the sea a point `z` over the ground `g` is drawn at. */
const overSea = (g: number, z: number) => g * EXAGGERATION + (z < 0 ? z * EXAGGERATION : z)

/**
 * Stone laid in courses (`SKIN.ashlar`): a point's surface coordinates are how far
 * along the face it is, the height above the sea it is drawn at, so the courses run
 * level whatever the ground does, and its height over its ground (`UP`), for the weather.
 */
const ashlar = (b: Builder, seed: number) => {
  b.look = SKIN.ashlar * 10 + (seed % 1) * 0.9
}
/** Added to a point's height over its ground, so that a face with none given reads as such (ModelLayer.ts `ashlarPaint`). */
const UP = 10

/** One merlon of the battlements and the slab that caps it, in a frame facing out. */
function merlon(
  F: Frame,
  u: number,
  v: number,
  turn: number,
  wide: number,
  z: number,
  W: WallBuild,
) {
  const top = z + W.parapet - CAP.high
  F.obox(u, v, turn, wide, PARAPET_THICK_M, z + SILL_M - 0.05, top, C.wallTufa, null)
  F.obox(
    u,
    v,
    turn,
    wide + CAP.out * 2,
    PARAPET_THICK_M + CAP.out * 2,
    top,
    top + CAP.high,
    C.wallCap,
  )
}

/** How far, as a share of the wall's length, stones side by side differ in when they go: what makes its edge ragged. */
const RAGGED = 0.3
/** A stone of the parapet's length, and how far from a gatehouse the wall keeps its courses, metres. */
const STONE_M = 1.3
const CLEAR_OF_GATE = 10
/**
 * The top of the wall (`SKIN.beds`, ModelLayer `bedsPaint`): its slabs, and what has taken root
 * in them since the year they were last kept clear, the third of its surface coordinates after
 * how far along the wall and across it a point is. A year after the map's for one always kept.
 */
const WALL_TOP = SKIN.beds * 10 + 6
const KEPT = 200
/** Grass in seed and in leaf, and the leaves of a bush. */
const BLADES = ['#A8A067', '#8F9356', '#BBAE78', '#7E8650'].map((c) => new THREE.Color(c))
const LEAVES = ['#6B7646', '#7C8552', '#5C693E'].map((c) => new THREE.Color(c))
/** Lit from above whichever way a blade leans, as a tuft is, not each on its own. */
const UPWARD = [0, 1, 2].map(() => [0, 0, 1])

/** A tuft of grass, `r` across its foot, its blades leaning out. */
function tuft(F: Frame, u: number, v: number, z: number, r: number, own: number) {
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9 + chance(own, k) * 0.8
    const [x, y] = [Math.cos(a), Math.sin(a)]
    const foot = r * 0.35
    const lean = r * (0.5 + chance(own, k + 10) * 0.9)
    const high = r * (1.1 + chance(own, k + 20) * 1.3)
    const wide = 0.035 + r * 0.09
    F.tri(
      [u + x * foot - y * wide, v + y * foot + x * wide, z - 0.03],
      [u + x * foot + y * wide, v + y * foot - x * wide, z - 0.03],
      [u + x * lean, v + y * lean, z + high],
      BLADES[Math.floor(chance(own, k + 30) * BLADES.length)],
      UPWARD,
    )
  }
}

/** A bush rooted in the wall's top: leaves all over a low dome, `r` its half-width. */
function bush(F: Frame, u: number, v: number, z: number, r: number, own: number) {
  for (let k = 0; k < 30; k++) {
    const a = k * 2.39996
    const up = 0.08 + (0.92 * (k + 0.5)) / 30
    const out = r * Math.sqrt(1 - up * up) * (0.8 + chance(own, k) * 0.35)
    const [x, y] = [u + Math.cos(a) * out, v + Math.sin(a) * out]
    const h = z + r * 1.1 * up * (0.85 + chance(own, k + 40) * 0.3)
    const leaf = r * (0.3 + chance(own, k + 80) * 0.2)
    const point = (turn: number, dz: number) => [
      x + Math.cos(a + turn) * leaf,
      y + Math.sin(a + turn) * leaf,
      h + dz * leaf,
    ]
    F.tri(
      point(0.3, -0.5),
      point(2.3, 0.35),
      point(4.4, 0.1),
      LEAVES[Math.floor(chance(own, k + 120) * LEAVES.length)],
      UPWARD,
    )
  }
}

/** A merlon while it is whole, and the stump of it, with no cap, that is left until its parapet goes. */
function wornMerlon(
  F: Frame,
  u: number,
  v: number,
  turn: number,
  wide: number,
  z: number,
  W: WallBuild,
  wear: number,
  own: number,
) {
  const rank = Math.max(0, wear + (chance(own, 1) - 0.5) * RAGGED)
  const falls = lostIn(W.decay?.merlons, rank)
  const goes = Math.max(falls, lostIn(W.decay?.parapet, wear - RAGGED / 2))
  during(F.b, -NEVER, falls - 1, () => merlon(F, u, v, turn, wide, z, W))
  // Two stones to a course, one lost lower than the other.
  const high = W.parapet - CAP.high - SILL_M
  during(F.b, falls, goes - 1, () => {
    const S = F.sub(u, v, turn)
    for (const e of [0, 1]) {
      const left = Math.round(chance(own, 2 + e) * 2.4) / 3
      if (!left) continue
      const [u0, u1] = e ? [0, wide / 2] : [-wide / 2, 0]
      const t = PARAPET_THICK_M / 2
      S.box(
        u0,
        u1,
        -t,
        t,
        z + SILL_M - 0.05,
        z + SILL_M + high * left,
        C.wallTufa,
        C.wallWalk,
      )
    }
  })
}

/**
 * A stone's length of a parapet from the year its stretch begins to go: first its upper course
 * goes, then its lower, each in a year of its own.
 */
function wornParapet(
  F: Frame,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z: number,
  W: WallBuild,
  wear: number,
  own: number,
) {
  const rank = Math.max(0, wear + (chance(own, 21) - 0.5) * RAGGED)
  const upper = lostIn(W.decay?.parapet, rank)
  // Some of its lowest stones, bedded in the walk, outlast the years drawn.
  const stays = chance(own, 24) < 0.35
  const lower = stays
    ? NEVER
    : lostIn(W.decay?.parapet, rank + 0.04 + chance(own, 22) * 0.22)
  const box = (h: number, top: THREE.Color) =>
    coursedBox(F, u0, u1, v0, v1, z, z + h, own, top)
  during(F.b, -NEVER, upper - 1, () => box(SILL_M, C.wallCap))
  during(F.b, upper, lower - 1, () =>
    box(SILL_M * (0.4 + chance(own, 23) * 0.2), C.wallWalk),
  )
}

/** One run of the curtain, from gatehouse to gatehouse. */
export function curtain(b: Builder, pts: WallPt[], W: WallBuild, seed: number, has: Along) {
  const n = pts.length
  if (n < 2) return
  const half = W.thick / 2
  // Each point's outward normal: square to the course through its neighbours.
  const normal = pts.map((_, i) => {
    const [p, q] = [pts[Math.max(0, i - 1)], pts[Math.min(n - 1, i + 1)]]
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    return [(q[1] - p[1]) / L, -(q[0] - p[0]) / L]
  })
  const along: number[] = [0]
  for (let i = 1; i < n; i++)
    along.push(
      along[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]),
    )
  const off = (i: number, d: number) => [
    pts[i][0] + normal[i][0] * d,
    pts[i][1] + normal[i][1] * d,
  ]
  const [gOut, gIn] = [(i: number) => pts[i][2], (i: number) => pts[i][3]]
  // The walk over the ground outside and inside.
  const [wOut, wIn] = [
    (i: number) => walkOver(pts[i], gOut(i)),
    (i: number) => walkOver(pts[i], gIn(i)),
  ]
  /**
   * A strip along the run between two lines of it: `d` out from the course, `z` its
   * height over the ground `g`.
   */
  const strip = (
    d0: number,
    z0: (i: number) => number,
    g0: (i: number) => number,
    d1: number,
    z1: (i: number) => number,
    g1: (i: number) => number,
    col: THREE.Color,
    where?: (i: number) => boolean,
    /** The years each stretch of it is drawn, if not all. */
    span?: (i: number) => [number, number],
  ) => {
    const dates = b.dates
    for (let i = 0; i + 1 < n; i++) {
      const [j, k] = [i, i + 1]
      if (where && !(where(j) && where(k))) continue
      if (span) {
        const [first, last] = [
          Math.max(dates[0], span(i)[0]),
          Math.min(dates[1], span(i)[1]),
        ]
        if (first > last) continue
        b.dates = [first, last, 1, 0]
      }
      const pa = off(j, d0)
      const pb = off(k, d0)
      const pc = off(k, d1)
      const pd = off(j, d1)
      b.quad(
        [pa[0], pa[1], z0(j), along[j] + seed, overSea(g0(j), z0(j)), UP + z0(j)],
        [pb[0], pb[1], z0(k), along[k] + seed, overSea(g0(k), z0(k)), UP + z0(k)],
        [pc[0], pc[1], z1(k), along[k] + seed, overSea(g1(k), z1(k)), UP + z1(k)],
        [pd[0], pd[1], z1(j), along[j] + seed, overSea(g1(j), z1(j)), UP + z1(j)],
        [g0(j), g0(k), g1(k), g1(j)],
        col,
      )
    }
    b.dates = dates
  }
  // When each stretch between two points begins to lose its parapet, and, off the agger, its
  // top courses: until then it is whole, and after it stands stone by stone (`worn`).
  const near = (i: number) =>
    along[i] < CLEAR_OF_GATE || along[n - 1] - along[i + 1] < CLEAR_OF_GATE
  const frays = pts.map((q) => lostIn(W.decay?.parapet, (q[WEAR] ?? 1) - RAGGED / 2))
  const breaks = pts.map((q, i) =>
    has.agger || i + 1 >= n || near(i) ? NEVER : lostIn(W.decay?.broken, q[WEAR] ?? 1),
  )
  const unfrayed = (i: number): [number, number] => [
    -NEVER,
    Math.min(frays[i], breaks[i]) - 1,
  ]
  const unbroken = (i: number): [number, number] => [-NEVER, breaks[i] - 1]
  // Grass takes the walk from the time the merlons go.
  const untrod = pts.map((q) => lostIn(W.decay?.merlons, q[WEAR] ?? 1))
  const kept = untrod.map((year) => Math.min(year, KEPT))
  const sill = (i: number) => wOut(i) + SILL_M
  const deep = () => -FOOT_M
  const footing = () => FOOTING.high
  const under = (i: number) => wOut(i) - STRING.high
  const [foot, string] = [half + FOOTING.out, half + STRING.out]
  ashlar(b, seed)
  // The outer face: its footing, the wall over it, and the parapet to its sill.
  strip(foot, deep, gOut, foot, footing, gOut, C.wallTufa)
  strip(half, footing, gOut, half, under, gOut, C.wallTufa, undefined, unbroken)
  strip(half, wOut, gOut, half, sill, gOut, C.wallTufa, undefined, unfrayed)
  // The inner face, up to the walk, and the parapet's back.
  strip(-half, deep, gIn, -half, wIn, gIn, C.wallTufa, undefined, unbroken)
  strip(
    half - PARAPET_THICK_M,
    wOut,
    gOut,
    half - PARAPET_THICK_M,
    sill,
    gOut,
    C.wallTufa,
    undefined,
    unfrayed,
  )
  b.look = 0
  strip(foot, footing, gOut, half, footing, gOut, C.wallTufa)
  // The string-course at the walk's level.
  strip(half, under, gOut, string, under, gOut, C.wallShade, undefined, unbroken)
  strip(string, under, gOut, string, wOut, gOut, C.wallCap, undefined, unbroken)
  strip(string, wOut, gOut, half, wOut, gOut, C.wallCap, undefined, unbroken)
  // The parapet's sill and the walk.
  strip(
    half,
    sill,
    gOut,
    half - PARAPET_THICK_M,
    sill,
    gOut,
    C.wallCap,
    undefined,
    unfrayed,
  )
  // (The walk runs on under the parapet, for the years it is gone.)
  b.look = WALL_TOP
  for (let i = 0; i + 1 < n; i++)
    during(b, -NEVER, breaks[i] - 1, () => {
      const at = (k: number, d: number, z: number) => [
        ...off(k, d),
        z,
        along[k] + seed,
        d,
        kept[k],
      ]
      const lip = half - PARAPET_THICK_M
      for (const [d0, d1, w1, g1] of [
        [half, lip, wOut, gOut],
        [lip, -half, wIn, gIn],
      ] as const)
        b.quad(
          at(i, d0, wOut(i)),
          at(i + 1, d0, wOut(i + 1)),
          at(i + 1, d1, w1(i + 1)),
          at(i, d1, w1(i)),
          [gOut(i), gOut(i + 1), g1(i + 1), g1(i)],
          C.garden,
        )
    })
  // Where a stretch still whole meets one broken down, its core shows, squared stone all through.
  ashlar(b, seed)
  for (let i = 1; i + 1 < n; i++) {
    const [before, after] = [breaks[i - 1], breaks[i]]
    if (before === after) continue
    during(b, Math.min(before, after), Math.max(before, after) - 1, () => {
      const at = (d: number, z: number, g: number) => [
        ...off(i, d),
        z,
        along[i] + seed + d,
        overSea(g, z),
        UP + z,
      ]
      const face = [
        at(-half, deep(), gIn(i)),
        at(-half, wIn(i), gIn(i)),
        at(half, wOut(i), gOut(i)),
        at(half, deep(), gOut(i)),
      ]
      const grounds = [gIn(i), gIn(i), gOut(i), gOut(i)]
      // It faces the broken side.
      if (before < after) {
        face.reverse()
        grounds.reverse()
      }
      b.quad(face[0], face[1], face[2], face[3], grounds, C.wallTufa)
    })
  }
  b.look = 0
  // The bank's top, from the walk back to the terrain's.
  const bankTop = () => 0.15
  const back = -half - BANK_TOP.reach
  const banked = (i: number) => gIn(i) - gOut(i) > BANK_TOP.from
  strip(-half, bankTop, gIn, back + 4, bankTop, gIn, C.bankTop, banked)
  strip(back + 4, bankTop, gIn, back, () => -BANK_TOP.dip, gIn, C.bankTop, banked)
  const L = along[n - 1]
  /** A frame on the course `s` along the run, facing out, the grounds there and the walk over each. */
  const spot = (s: number) => {
    let i = 0
    while (i + 2 < n && along[i + 1] < s) i++
    const t = (s - along[i]) / (along[i + 1] - along[i] || 1)
    const lerp = (a: number, c: number) => a + (c - a) * t
    const nx = lerp(normal[i][0], normal[i + 1][0])
    const ny = lerp(normal[i][1], normal[i + 1][1])
    const [x, y] = [lerp(pts[i][0], pts[i + 1][0]), lerp(pts[i][1], pts[i + 1][1])]
    return {
      x,
      y,
      out: [nx, ny],
      bearing: Math.atan2(nx, ny),
      gOut: lerp(gOut(i), gOut(i + 1)),
      gIn: lerp(gIn(i), gIn(i + 1)),
      wOut: lerp(wOut(i), wOut(i + 1)),
      wIn: lerp(wIn(i), wIn(i + 1)),
      wear: lerp(pts[i][WEAR] ?? 1, pts[i + 1][WEAR] ?? 1),
      breaks: breaks[i],
      fallen: lerp(pts[i][FALLEN] ?? gOut(i), pts[i + 1][FALLEN] ?? gOut(i + 1)),
    }
  }
  // The battlements, one every bay along the parapet; where the engines' openings come,
  // only until they do.
  const bays = Math.floor(L / W.bay)
  const start = (L - bays * W.bay) / 2
  for (let k = 0; k < bays; k++) {
    const p = spot(start + (k + 0.5) * W.bay)
    const F = new Frame(b, p.x, p.y, p.bearing, p.gOut)
    const givesWay = has.engines.bays.some(
      (e) => Math.hypot(e.at[0] - p.x, e.at[1] - p.y) < (has.engines.bay + W.merlon) / 2,
    )
    const until = Math.min(p.breaks, givesWay ? has.engines.from : NEVER) - 1
    during(b, -NEVER, until, () =>
      wornMerlon(
        F,
        0,
        half - PARAPET_THICK_M / 2,
        0,
        W.merlon,
        p.wOut,
        W,
        p.wear,
        seed + k,
      ),
    )
  }
  // Where it is worn: the parapet stone by stone, the courses under the walk where they have
  // gone too, what fell lying along its foot, and bushes rooted in the top.
  for (let i = 0; i + 1 < n; i++) {
    const goes = Math.min(frays[i], breaks[i])
    if (goes >= NEVER && untrod[i] >= NEVER) continue
    const long = along[i + 1] - along[i]
    const stones = Math.max(1, Math.round(long / STONE_M))
    const w = long / stones / 2
    for (let k = 0; k < stones; k++) {
      const s = along[i] + (k + 0.5) * 2 * w
      const p = spot(s)
      const F = new Frame(b, p.x, p.y, p.bearing, p.gOut)
      const own = seed * 7 + s
      const draw = (j: number) => chance(own, j)
      const v = half - PARAPET_THICK_M
      during(b, frays[i], breaks[i] - 1, () =>
        wornParapet(F, -w, w, v, half, p.wOut, W, p.wear, own),
      )
      // Broken down course by course, its outer stones further than its inner.
      during(b, breaks[i], NEVER, () => {
        const deepest = Math.max(1, Math.min(4, Math.floor((p.wOut - 2) / COURSE_M)))
        const mid = Math.sin(((s - along[i]) / long) * Math.PI) * 0.85 + draw(3) * 0.4
        const down = Math.min(deepest, Math.round(mid * 3))
        const cut = (c: number) => p.wOut - STRING.high - c * COURSE_M
        const back = Math.max(0, down - 1 - Math.round(draw(4)))
        const split = half * (draw(5) - 0.3)
        // Each face's foot reaches the ground on its own side.
        const low = Math.min(0, (p.gIn - p.gOut) * EXAGGERATION) - FOOT_M
        coursedBox(F, -w, w, split, half, -FOOT_M, cut(down), own, C.garden, breaks[i])
        coursedBox(F, -w, w, -half, split, low, cut(back), own + 0.4, C.garden, untrod[i])
      })
      // What fell outside, sunk a little and lying every way.
      if (draw(6) < 0.4 && !near(i))
        during(b, goes + Math.floor(draw(7) * 12), NEVER, () => {
          const out = half + 0.7 + draw(8) ** 2 * 1.8
          const size = 0.45 + draw(9) * 0.7
          const turn = (draw(10) - 0.5) * 2.6
          const high = 0.2 + draw(11) * 0.32
          const lies = new Frame(b, p.x, p.y, p.bearing, p.fallen)
          lies.obox(0, out, turn, size, 0.5, -0.5, high, C.wallTufa, C.wallWalk)
        })
      // Weeds root first where dust gathers, at the parapet's foot and along the inner edge.
      const walk = (at: number) => {
        const [z0, z1] = [p.wOut, p.wIn + (p.gIn - p.gOut) * EXAGGERATION]
        return z0 + ((z1 - z0) * (v - at)) / (v + half)
      }
      for (const [k, at] of [v - 0.22, 0.25 - half, (draw(16) - 0.5) * 2].entries())
        if (draw(20 + k) < (k < 2 ? 0.75 : 0.35))
          during(b, untrod[i] + 4 + Math.floor(draw(24 + k) * 45), breaks[i] - 1, () => {
            const u = (draw(28 + k) - 0.5) * 2 * w
            tuft(F, u, at, walk(at), 0.16 + draw(32 + k) * 0.2, own + k * 5)
          })
      if (draw(12) < 0.12)
        during(b, untrod[i] + 12 + Math.floor(draw(13) * 30), breaks[i] - 1, () => {
          const at = draw(15) < 0.6 ? 0.5 - half : v - 0.5
          bush(F, 0, at, walk(at), 0.3 + draw(14) * 0.4, own)
        })
    }
  }
  // The agger's buttresses, evenly between one tower or gatehouse and the next.
  if (has.agger) {
    const { wide, gap, deep: out } = W.buttress
    const stops = [4, L - 4]
    for (const t of has.towers) {
      const i = pts.findIndex((p) => Math.hypot(p[0] - t.at[0], p[1] - t.at[1]) < 1)
      if (i >= 0) stops.push(along[i] - TOWER.wide / 2, along[i] + TOWER.wide / 2)
    }
    stops.sort((p, q) => p - q)
    for (let k = 0; k + 1 < stops.length; k += 2) {
      const room = stops[k + 1] - stops[k]
      const count = Math.floor((room - gap * 0.8) / (wide + gap))
      for (let j = 0; j < count; j++) {
        const p = spot(stops[k] + (room * (j + 1)) / (count + 1))
        const F = new Frame(b, p.x, p.y, p.bearing, p.gOut)
        const top = p.wOut - STRING.high
        const [u, v] = [wide / 2, half + out]
        coursedBox(F, -u, u, half - 0.1, v, -FOOT_M, top, seed + k + j * 0.17, C.wallCap)
        plinth(F, -u, u, half, v)
      }
    }
  }
  // Stairs up the inner face, where no bank rises to it and the wall runs straight.
  for (let s = STAIR.every / 2; s < L - 25; s += STAIR.every) {
    if (s < 25) continue
    const p = spot(s)
    const high = p.wIn
    const steps = Math.round(high / STAIR.rise)
    const long = steps * STAIR.tread
    const [q, m] = [spot(s - long / 2), spot(s + long / 2)]
    if (high < 2.5 || q.out[0] * m.out[0] + q.out[1] * m.out[1] < 0.998) continue
    stair(new Frame(b, p.x, p.y, p.bearing, p.gIn), steps, high, half, seed + s)
  }
  // Its ends, where a gatehouse meets it.
  for (const i of [0, n - 1]) {
    const [o, p] = [off(i, half), off(i, -half)]
    b.quad(
      [o[0], o[1], -FOOT_M],
      [p[0], p[1], -FOOT_M],
      [p[0], p[1], wIn(i)],
      [o[0], o[1], sill(i)],
      [gOut(i), gIn(i), gIn(i), gOut(i)],
      C.wallTufa,
    )
  }
}

/** A flight of solid stone against the wall's inner face, climbing along it to the walk. */
function stair(F: Frame, steps: number, high: number, half: number, seed: number) {
  const [v0, v1] = [-half - STAIR.wide, -half + 0.02]
  const u0 = (-steps * STAIR.tread) / 2
  for (let k = 0; k < steps; k++) {
    const [a, c] = [u0 + k * STAIR.tread, u0 + (k + 1) * STAIR.tread]
    const [z0, z1] = [(high * k) / steps, (high * (k + 1)) / steps]
    F.quad([a, v0, z0], [a, v1, z0], [a, v1, z1], [a, v0, z1], C.wallTufa)
    F.quad([a, v0, z1], [c, v0, z1], [c, v1, z1], [a, v1, z1], C.wallWalk)
    ashlar(F.b, seed)
    F.skinQuad(
      [a, v0, -FOOT_M, a, overSea(F.base, -FOOT_M), UP - FOOT_M],
      [c, v0, -FOOT_M, c, overSea(F.base, -FOOT_M), UP - FOOT_M],
      [c, v0, z1, c, overSea(F.base, z1), UP + z1],
      [a, v0, z1, a, overSea(F.base, z1), UP + z1],
      C.wallTufa,
    )
    F.b.look = 0
  }
  // Its high end.
  F.quad(
    [-u0, v0, -FOOT_M],
    [-u0, v1, -FOOT_M],
    [-u0, v1, high],
    [-u0, v0, high],
    C.wallTufa,
  )
}

/** The footing's projecting course round a box that stands out of the wall from v0. */
function plinth(F: Frame, u0: number, u1: number, v0: number, v1: number) {
  const o = FOOTING.out
  coursedBox(F, u0 - o, u1 + o, v0, v1 + o, -FOOT_M, FOOTING.high, 0.7, C.wallTufa)
}

/** Stone courses on the sides of a box in a frame (`Frame.box`), its top in `top`. */
function coursedBox(
  F: Frame,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z0: number,
  z1: number,
  seed: number,
  top: THREE.Color = C.wallWalk,
  /** The year its top was last kept clear, if weeds take it (`WALL_TOP`). */
  left?: number,
) {
  const c: [number, number][] = [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ]
  ashlar(F.b, seed)
  let s = seed * 37
  for (let i = 0; i < 4; i++) {
    const [a, d] = [c[i], c[(i + 1) % 4]]
    const len = Math.hypot(d[0] - a[0], d[1] - a[1])
    F.skinQuad(
      [a[0], a[1], z0, s, overSea(F.base, z0), UP + z0],
      [d[0], d[1], z0, s + len, overSea(F.base, z0), UP + z0],
      [d[0], d[1], z1, s + len, overSea(F.base, z1), UP + z1],
      [a[0], a[1], z1, s, overSea(F.base, z1), UP + z1],
      C.wallTufa,
    )
    s += len
  }
  F.b.look = left === undefined ? 0 : WALL_TOP
  const c1 = (u: number, v: number) => [u, v, z1, seed + u, v, Math.min(left ?? 0, KEPT)]
  if (left === undefined)
    F.quad([u0, v0, z1], [u1, v0, z1], [u1, v1, z1], [u0, v1, z1], top)
  else F.skinQuad(c1(u0, v0), c1(u1, v0), c1(u1, v1), c1(u0, v1), top)
  F.b.look = 0
}

/** A string-course round a box in a frame, its top at z. */
function stringCourse(F: Frame, u0: number, u1: number, v0: number, v1: number, z: number) {
  const o = STRING.out
  F.box(u0 - o, u1 + o, v0 - o, v1 + o, z - STRING.high, z, C.wallCap, C.wallCap, true)
}

/** Battlements round the top of a box in a frame, standing on `z` behind a parapet. */
function battlements(
  F: Frame,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z: number,
  W: WallBuild,
  /** How soon the wall beside it wears, and a number of its own. */
  wear: number,
  own: number,
) {
  const t = PARAPET_THICK_M
  // The parapet, four walls to the sill, each whole until it begins to go.
  const frays = lostIn(W.decay?.parapet, wear - RAGGED / 2)
  const sides: [number, number, number, number][] = [
    [u0, u1, v1 - t, v1],
    [u0, u1, v0, v0 + t],
    [u0, u0 + t, v0 + t, v1 - t],
    [u1 - t, u1, v0 + t, v1 - t],
  ]
  sides.forEach(([a0, a1, c0, c1], side) => {
    during(F.b, -NEVER, frays - 1, () =>
      coursedBox(F, a0, a1, c0, c1, z, z + SILL_M, 0.3, C.wallCap),
    )
    during(F.b, frays, NEVER, () => {
      const across = side < 2
      const n = Math.max(1, Math.round((across ? a1 - a0 : c1 - c0) / STONE_M))
      for (let k = 0; k < n; k++) {
        const [e0, e1] = [k / n, (k + 1) / n]
        const [w, l] = [a1 - a0, c1 - c0]
        wornParapet(
          F,
          across ? a0 + w * e0 : a0,
          across ? a0 + w * e1 : a1,
          across ? c0 : c0 + l * e0,
          across ? c1 : c0 + l * e1,
          z,
          W,
          wear,
          own + side * 31 + k,
        )
      }
    })
  })
  // A merlon at each corner of a side and evenly between.
  const row = (long: number, put: (s: number, wide: number) => void) => {
    const wide = Math.min(W.merlon, long / 4)
    const n = Math.max(1, Math.round((long - wide) / W.bay))
    for (let k = 0; k <= n; k++) put(wide / 2 + ((long - wide) * k) / n, wide)
  }
  for (const v of [v0 + t / 2, v1 - t / 2])
    row(u1 - u0, (s, wide) =>
      wornMerlon(F, u0 + s, v, 0, wide, z, W, wear, own + s + v * 3),
    )
  for (const u of [u0 + t / 2, u1 - t / 2])
    row(v1 - v0, (s, wide) =>
      wornMerlon(F, u, v0 + s, Math.PI / 2, wide, z, W, wear, own + s + u * 5),
    )
}

/** Narrow slits in a face at v, `z` up. */
function slits(F: Frame, us: number[], v: number, z: number) {
  for (const u of us) F.box(u - 0.11, u + 0.11, v - 0.05, v + 0.02, z, z + 1.25, C.wallDark)
}

/**
 * The wall over an arch, laid in courses, on the face at `v`: from the arch's curve up
 * to `top`, over the opening `r` either side of `u`.
 */
function overArch(
  F: Frame,
  u: number,
  r: number,
  v: number,
  spring: number,
  top: number,
  seed: number,
) {
  const N = 10
  ashlar(F.b, seed)
  for (let k = 0; k < N; k++) {
    const [p, q] = [k, k + 1].map((j) => {
      const a = Math.PI * (1 - j / N)
      return [u + Math.cos(a) * r, spring + Math.sin(a) * r]
    })
    const at = (x: number, z: number) => [
      x,
      v,
      z,
      x + seed * 37,
      overSea(F.base, z),
      UP + z,
    ]
    F.skinQuad(at(p[0], p[1]), at(q[0], q[1]), at(q[0], top), at(p[0], top), C.wallTufa)
  }
  F.b.look = 0
}

/** An arch's ring of voussoirs, each its own stone, standing a little out of the face at `v`. */
function voussoirs(
  F: Frame,
  u: number,
  r: number,
  v: number,
  spring: number,
  deep: number,
  col: THREE.Color[],
) {
  const N = 11
  const [proud, back] = [v + 0.1, v - 0.02]
  for (let k = 0; k < N; k++) {
    const [a, c] = [k + 0.04, k + 0.96].map((j) => Math.PI * (1 - j / N))
    const R = r + deep + (k === (N - 1) / 2 ? 0.14 : 0)
    const at = (g: number, d: number, w: number) => [
      u + Math.cos(g) * d,
      w,
      spring + Math.sin(g) * d,
    ]
    const tone = col[k % col.length]
    F.quad(at(a, r, proud), at(c, r, proud), at(c, R, proud), at(a, R, proud), tone)
    F.quad(at(a, R, proud), at(c, R, proud), at(c, R, back), at(a, R, back), tone)
    F.quad(at(a, r, back), at(c, r, back), at(c, r, proud), at(a, r, proud), tone)
  }
}

/** The underside of an arch from v0 to v1. */
function soffit(F: Frame, u: number, r: number, v0: number, v1: number, spring: number) {
  const N = 10
  for (let k = 0; k < N; k++) {
    const [p, q] = [k, k + 1].map((j) => {
      const a = Math.PI * (1 - j / N)
      return [u + Math.cos(a) * r, spring + Math.sin(a) * r]
    })
    F.quad(
      [p[0], v0, p[1]],
      [q[0], v0, q[1]],
      [q[0], v1, q[1]],
      [p[0], v1, p[1]],
      C.wallShade,
    )
  }
}

/** A tower on the agger, by the curtain's point `on`: a square of coursed tufa standing out from the outer face. */
export function tower(b: Builder, t: Tower, on: WallPt, W: WallBuild, seed: number) {
  const F = new Frame(b, t.at[0], t.at[1], Math.atan2(t.out[0], t.out[1]), t.ground)
  const walkZ = walkOver(on, t.ground)
  const top = walkZ + TOWER.over
  const [u0, u1] = [-TOWER.wide / 2, TOWER.wide / 2]
  const [v0, v1] = [-W.thick / 2 + 0.2, W.thick / 2 + TOWER.proud]
  coursedBox(F, u0, u1, v0, v1, -FOOT_M, top, seed)
  plinth(F, u0, u1, W.thick / 2, v1)
  stringCourse(F, u0, u1, v0, v1, walkZ)
  stringCourse(F, u0, u1, v0, v1, top)
  slits(F, [-1.6, 1.6], v1, walkZ + 1.2)
  slits(F, [0], v1, walkZ * 0.5)
  battlements(F, u0, u1, v0, v1, top, W, on[WEAR] ?? 1, seed * 13)
}

/**
 * The `k`th bay of the openings for engines, `ons` the curtain's points by them all: the wall's upper part, set back a little from its
 * face, pierced by one arch of hard red tufa over its sill.
 */
export function engineBay(
  b: Builder,
  E: Engines,
  k: number,
  ons: WallPt[],
  W: WallBuild,
  seed: number,
) {
  const t = E.bays[k]
  const F = new Frame(b, t.at[0], t.at[1], Math.atan2(t.out[0], t.out[1]), t.ground)
  b.dates = [E.from, ALWAYS[1], 1, 0]
  const walkZ = walkOver(ons[k], t.ground)
  const [v0, v1] = [W.thick / 2 - 1.9, W.thick / 2 - 0.3]
  const r = OPENING.wide / 2
  const sill = walkZ + SILL_M
  const spring = sill + OPENING.high - r
  // One level along the row, over its highest arch.
  const highest = Math.max(...ons.map((on) => walkOver(on, t.ground)))
  const top = highest + SILL_M + OPENING.high + COURSE_M * 2.5
  const end = E.bay / 2 + 0.05
  for (const [u0, u1] of [
    [-end, -r],
    [r, end],
  ])
    coursedBox(F, u0, u1, v0, v1, walkZ - 0.05, top, seed + u0 * 0.1)
  coursedBox(F, -r, r, v0, W.thick / 2 - 0.02, walkZ - 0.05, sill, seed, C.wallCap)
  for (const v of [v0, v1]) overArch(F, 0, r, v, spring, top, seed)
  soffit(F, 0, r, v0, v1, spring)
  voussoirs(F, 0, r, v1, spring, 0.62, C.wallArch)
  F.quad([-r, v0, top], [r, v0, top], [r, v1, top], [-r, v1, top], C.wallWalk)
  F.box(
    -end,
    end,
    v0 - CAP.out,
    v1 + STRING.out,
    top,
    top + STRING.high,
    C.wallCap,
    C.wallCap,
    true,
  )
  b.dates = ALWAYS
}

/** A gate's leaf, standing open: boards or bronze plates `wide` across, with its bands. */
function leaf(
  F: Frame,
  u: number,
  v: number,
  turn: number,
  wide: number,
  high: number,
  bronze: boolean,
) {
  const L = F.sub(u, v, turn)
  const [face, band] = bronze ? [PART.bronze, PART.shield] : [PART.timber, PART.door]
  L.box(-0.07, 0.07, -wide, 0, 0.05, high, face)
  for (const z of [0.35, high * 0.5, high - 0.45])
    L.box(-0.11, 0.11, -wide + 0.05, -0.05, z, z + (bronze ? 0.24 : 0.14), band)
}

/** The cut end of a run at its point `e`, where the wall was later broken through: its blocks, racked. */
export function cutEnd(b: Builder, pts: WallPt[], e: number, W: WallBuild) {
  const p = pts[e]
  const q = pts[e ? e - 1 : 1]
  // Facing into the gap, its back against the wall that is left.
  const F = new Frame(b, p[0], p[1], Math.atan2(q[0] - p[0], q[1] - p[1]), p[2])
  const h = walkOver(p, p[2])
  const half = W.thick / 2 - 0.02
  for (let k = 0; k < 4; k++)
    coursedBox(F, -half, half, -0.5, 0.2 + k * 0.55, -FOOT_M, h * (1 - k * 0.24), 0.3 + k)
}

/**
 * A gatehouse, by the curtain's point `on`: two bastions of coursed tufa either side of
 * its arched passages through the wall, the wall carried over them; behind it the court, its side walls closing in
 * to the inner gate, with as many openings.
 */
export function gatehouse(b: Builder, g: Gate, on: WallPt, W: WallBuild, seed: number) {
  const F = new Frame(b, g.at[0], g.at[1], Math.atan2(g.out[0], g.out[1]), g.ground)
  const G = W.gate
  const walkZ = Math.max(6.5, walkOver(on, g.ground))
  const top = walkZ + TOWER.over + 0.6
  const r = G.passage / 2
  const half = W.thick / 2
  const mid = g.half - G.bastion
  const pitch = G.passage + G.pier
  const doors = Array.from(
    { length: g.openings },
    (_, k) => (k - (g.openings - 1) / 2) * pitch,
  )
  const [vB, vF] = [-half - 1, half + G.proud]
  // The bastions.
  for (const s of [-1, 1]) {
    const [u0, u1] = s < 0 ? [-g.half, -mid] : [mid, g.half]
    coursedBox(F, u0, u1, vB, vF, -FOOT_M, top, seed + s)
    // The footing, but not into the way through.
    const [p0, p1] = s < 0 ? [u0, u1 - FOOTING.out] : [u0 + FOOTING.out, u1]
    plinth(F, p0, p1, half, vF)
    stringCourse(F, u0, u1, vB, vF, walkZ)
    stringCourse(F, u0, u1, vB, vF, top)
    const c = (u0 + u1) / 2
    slits(F, [c - 1.5, c + 1.5], vF, walkZ + 1.4)
    slits(F, [c], vF, walkZ * 0.48)
    battlements(F, u0, u1, vB, vF, top, W, on[WEAR] ?? 1, seed * 13 + s)
  }
  // The passages' arches, the wall's courses over them, and the piers between.
  const spring = Math.min(3.7, walkZ - 2.9)
  const over = walkZ + 1.3
  for (const u of doors) {
    for (const v of [vB, half]) overArch(F, u, r, v, spring, over, seed)
    soffit(F, u, r, vB, half, spring)
    voussoirs(F, u, r, half, spring, 0.72, C.wallVoussoir)
    for (const s of [-1, 1]) {
      leaf(F, u + s * (r - 0.1), vB, s * 0.12, r - 0.1, spring - 0.1, g.bronze)
      // The impost the arch springs from.
      const w = u + s * r
      F.box(w - 0.12, w + 0.12, half - 0.6, half + 0.14, spring - 0.3, spring, C.wallCap)
    }
  }
  for (let k = 0; k + 1 < doors.length; k++)
    coursedBox(F, doors[k] + r, doors[k + 1] - r, vB, half, -FOOT_M, over, seed + k * 0.3)
  F.quad(
    [-mid, vB, over],
    [mid, vB, over],
    [mid, half, over],
    [-mid, half, over],
    C.wallWalk,
  )
  F.box(
    -mid,
    mid,
    half - 0.1,
    half + STRING.out,
    over - STRING.high,
    over,
    C.wallCap,
    C.wallCap,
    true,
  )
  for (const v of [vB, half - PARAPET_THICK_M])
    coursedBox(F, -mid, mid, v, v + PARAPET_THICK_M, over, over + SILL_M, 0.3, C.wallCap)
  const crenels = Math.max(1, Math.round((mid * 2) / W.bay))
  for (let k = 0; k < crenels; k++) {
    const u = -mid + (mid * 2 * (k + 0.5)) / crenels
    merlon(F, u, half - PARAPET_THICK_M / 2, 0, W.merlon, over, W)
  }
  // The court: its side walls from the curtain's inner face, closing in to the inner
  // gate, a little lower than the walk.
  const courtH = Math.min(walkZ - 1.5, 6.5)
  const [vA, vC] = [vB, vB - G.court]
  for (const s of [-1, 1]) {
    const [ua, ub] = [s * (g.half - 0.6), s * (mid + 0.9)]
    const turn = Math.atan2(ub - ua, vC - vA)
    const len = Math.hypot(ub - ua, vC - vA)
    const S = F.sub((ua + ub) / 2, (vA + vC) / 2, turn)
    coursedBox(S, -0.6, 0.6, -len / 2, len / 2, -FOOT_M, courtH, seed + s * 0.2, C.wallCap)
  }
  // The inner gate: arches between short piers at the court's inner end.
  const [w0, w1] = [vC, vC + 1.5]
  const inner = Math.min(3.1, courtH - 2.7)
  for (const s of [-1, 1]) {
    const [u0, u1] = s < 0 ? [-mid - 1.7, -mid] : [mid, mid + 1.7]
    coursedBox(F, u0, u1, w0, w1, -FOOT_M, courtH, seed + s * 0.4, C.wallCap)
  }
  for (let k = 0; k + 1 < doors.length; k++)
    coursedBox(F, doors[k] + r, doors[k + 1] - r, w0, w1, -FOOT_M, courtH, seed + k * 0.7)
  for (const u of doors) {
    for (const v of [w0, w1]) overArch(F, u, r, v, inner, courtH, seed)
    soffit(F, u, r, w0, w1, inner)
    voussoirs(F, u, r, w1, inner, 0.6, C.wallVoussoir)
  }
  F.box(
    -mid - 1.7 - CAP.out,
    mid + 1.7 + CAP.out,
    w0 - CAP.out,
    w1 + CAP.out,
    courtH,
    courtH + CAP.high,
    C.wallCap,
    C.wallCap,
    true,
  )
}
