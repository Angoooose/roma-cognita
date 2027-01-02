/**
 * The country round the model of Rome (DESIGN.md §7.7): the farmland, meadows and
 * gardens outside the wall, as a land-use field on the plate's grid for the terrain
 * to paint (plate-2.png), and the trees that stand in it for the model to raise.
 *
 * Like the houses, the farmland is illustrative. No survey maps the plots round Rome
 * in the late Republic, so they are generated, following what the sources say the
 * land near the city was used for (data/sources.yaml, cited in `COUNTRY_SOURCES`):
 *
 * - **Market gardens and orchards close in**, on the watered low ground and along
 *   the roads: Varro's suburban farm that grows "gardens of violets and roses" and
 *   what the city buys (Varro, _On Agriculture_ 1.16.3; Cato, _On Agriculture_
 *   7–8).
 * - **Vines and olives on the slopes**, vines best turned to the sun.
 * - **Grain, stubble and fallow further out**, with pasture; in summer, when the
 *   model is set, the grain stands ripe or cut, and the fallow is being ploughed
 *   (Varro, _On Agriculture_ 1.29, 1.32).
 * - **Meadow on the Tiber's flats**, which flood.
 * - **Rough grazing and scrub** on the slopes too steep to plough.
 *
 * The land is laid out as a country of lanes and plots: blocks between lanes
 * (a Voronoi of jittered points) face the nearest road, and are cut into strips
 * running back from it, narrow near the city and broader further out, as land along
 * a road is divided so each plot has a frontage. The recorded gardens, groves and
 * burial ground, and the marsh (data/places/rome.yaml, kinds `garden`, `grove`,
 * `cemetery` and `marsh`), are drawn from their outlines
 * (data/geometry/rome-grounds.geojson) instead, and the Campus Martius and the ground
 * round the monuments are left open.
 *
 * plate-2: R the land's use × 16 plus a tone (for a recorded ground, its index in
 * `grounds`; for open ground, how worn it is), G the direction its rows run (0–255 over
 * half a turn; for open ground, how wet it lies, and whether grass stands on it in the
 * lowest bit; for a recorded ground, the use of the land it was laid out over × 16 plus
 * the direction in 16 steps), B the distance to a hedge between plots (in a marsh, or a
 * grove on the Campus, how far in from its outline, clamped at `SOFT_DEPTH_M`), A the
 * distance to a lane (and along a block edge that is not one, that plus `NOT_A_LANE_M`), both signed by
 * which side of the line a texel is on (128 for 0) and clamped (`EDGE_CLAMP_M`,
 * `LANE_CLAMP_M`). All of it is seeded, so every build is the same.
 */
import { projection } from '@roma-cognita/world'
import type { Place } from '@roma-cognita/schema'

type Pt = [number, number]

export interface Grid {
  x0: number
  y1: number
  width: number
  height: number
  texel: number
}

/** What the land is used for: plate-2's red channel over 16. */
export const LAND = {
  none: 0,
  garden: 1,
  vines: 2,
  olives: 3,
  orchard: 4,
  grain: 5,
  stubble: 6,
  fallow: 7,
  pasture: 8,
  meadow: 9,
  scrub: 10,
  open: 11,
  recorded: 12,
} as const

/** The farmland the weights below choose between, in order. */
const CROPS = [
  LAND.garden,
  LAND.vines,
  LAND.olives,
  LAND.orchard,
  LAND.grain,
  LAND.stubble,
  LAND.fallow,
  LAND.pasture,
] as const

/**
 * How the plots are shared out with distance from the wall, metres: market gardens
 * and orchards crowd the city, vines and olives take the middle ground, grain and
 * pasture the country beyond. Interpolated between.
 */
const ZONES: { at: number; weights: number[] }[] = [
  { at: 300, weights: [0.5, 0.12, 0.05, 0.15, 0.06, 0.03, 0.03, 0.06] },
  { at: 1400, weights: [0.12, 0.22, 0.15, 0.1, 0.18, 0.08, 0.05, 0.1] },
  { at: 3000, weights: [0.03, 0.14, 0.14, 0.04, 0.28, 0.14, 0.1, 0.13] },
]

/** The worn ground of the southern Campus gives way to turf over this far either side of its line, metres. */
const WORN_EDGE_M = 45

/** Lanes run between blocks this far apart, metres, jittered. */
const BLOCK_M = 230
const JITTER = 0.42
/**
 * The lanes wander: the ground is pushed about by a slow noise this many metres
 * before the blocks are found, so they bend as country lanes do.
 */
const WANDER_M = 45
/**
 * Each block is one of two sides (`hash` below), and the edge between two blocks
 * of different sides is a lane: about half of them. plate-2's lane field is signed
 * by the side, so it crosses zero only on a lane.
 */
const blockSide = (b: number) => (hash(b, 0, 14) < 0.5 ? 1 : -1)
/** The lane field along a block edge that is not a lane is pushed this far out, so no lane is drawn there. */
const NOT_A_LANE_M = 4
/** How far short of an open ground laid across the fields their hedges stop, metres. */
const HEDGE_STOPS_M = 6
/**
 * The plots, width along the road by depth back from it, metres, near the city and
 * far out (ZONES' first and last `at`), interpolated between.
 */
const PLOT = {
  near: { w: [12, 26], d: [28, 60] },
  far: { w: [34, 80], d: [90, 180] },
}
/** A plot takes its block's main use this often, so a farm reads as one. */
const FARM_SHARE = 0.45
/**
 * A plot that a block's edge cuts down to this many texels or fewer is left to the hedge:
 * a corner too small to work, and too small for the grid to draw hedges round.
 */
const SCRAP_TEXELS = 3
/** Steeper than this (rise over run) is left to scrub. */
const SCRUB_SLOPE = 0.2
/**
 * How far from the water its bank reaches, metres, where nothing is farmed or planted in
 * rows: the engine paints it over the plots (river.ts `BANK_TOP_M`), and riverside.ts
 * plants it.
 */
export const RIVERSIDE_M = 24
/**
 * A plot whose middle is this near the water is meadow however steep it lies there: the
 * slope is the river's cut bank, not a hillside.
 */
const BANK_SLOPE_M = RIVERSIDE_M + 12
/** How far from a recorded ground the strip between it and the river's bank reaches, in texels. */
const SLIVER_TEXELS = 9
/** How worn the ground between a suburb's houses is: 0 turf, 1 bare earth. */
const SUBURB_WORN = 0.45
/** How far what the banks grow is carried on under the river, in the grid's texels. */
const BANK_TEXELS = 4
/** Meadow: ground this little over the river's level, within this of it, metres. */
const MEADOW = { over: 5, within: 500 }
/** What the low ground dug as gardens grows (`gardened` below), by share: a guess. */
const GARDENED: [number, number][] = [
  [LAND.garden, 0.5],
  [LAND.orchard, 0.2],
  [LAND.meadow, 0.3],
]
/** The land is drawn this far beyond everything on the plan; the shader fades it out before. */
export const FIELDS_REACH_M = 1350
/** plate-2's distances are clamped at these, metres. */
export const EDGE_CLAMP_M = 6
/** How deep in from the outline of a ground with no plots plate-2's blue measures, metres (the shader's too). */
const SOFT_DEPTH_M = 60
/** Texels of open ground round one that hold a depth of 0. */
const SOFT_RIM = 3
export const LANE_CLAMP_M = 10
/**
 * What marks the turf beside a road of earth, over which the lanes are drawn on to the road
 * (the shader's too): hardly worn, and a wetness no other open ground off the Campus has.
 */
const WAYSIDE = { tone: 1, wet: 130 }
/** How near a rock face no plot is worked, metres. */
const ROCK_CLEAR_M = 6
/** The least share of a plot a quarter among the fields covers for the plot to be its turf. */
const GREEN_SHARE = 0.3
/** Monuments standing in the country keep this much open ground round them, metres. */
const MONUMENT_CLEAR_M = 14
/** What open ground leaves of a plot it cuts is open too, if smaller than this: too little to farm, square metres. */
const SCRAP_M2 = 400

/** A recorded ground: a garden, a grove, a burial ground or a marsh, from its record. */
export interface RecordedGround {
  id: string
  /** The record's location, plane metres: the side of the river it is on. */
  at: Pt
  kind: 'garden' | 'grove' | 'burial' | 'marsh'
  ring: Pt[]
  /** Astronomical years, inclusive. */
  years: [number, number]
  /**
   * What the land was before the record's first year: the index (from 1) of a
   * recorded ground it was laid out over, or 0 for the farmland it replaced.
   */
  prior: number
  /** The lie of its walks or its pits, radians over half a turn: along its longest side. */
  angle: number
  /** For the part of a ground laid out over an earlier one, the whole ground's index. */
  of?: number
}

export interface FieldsInput {
  grid: Grid
  smooth: Float32Array
  /** Signed distance to the river, metres, clamped (plate.ts). */
  water: Float32Array
  /** Signed distance to the circuit, metres, clamped. */
  city: Float32Array
  /** Signed distance to the hull of the plan, metres, clamped. */
  reach: Float32Array
  /** Distance to the nearest road, metres, clamped. */
  roadDist: Float32Array
  roads: Pt[][]
  circuit: Pt[]
  riverRings: Pt[][]
  waterLevel: number
  /** Monuments' footprints, left open. */
  monuments: Pt[][]
  /** The ground of the sculpted rock faces (crag.ts). */
  rock: Pt[][]
  /** Ground outside the wall built up as a town, where no farmland is drawn (model.ts `builtGround`). */
  built: Pt[][]
  /**
   * Quarters of houses among the fields (model.ts `greenGround`): each takes the plots it
   * covers `GREEN_SHARE` of whole, so its turf ends at their hedges and not across them.
   */
  green?: Pt[][]
  /** Low ground by the river that was dug as gardens as well as mown (model.ts `gardenedGround`). */
  gardened?: Pt[]
  /** Markets outside the wall: trodden ground (model.ts `marketGround`). */
  markets: Pt[][]
  /**
   * Open ground: the Campus Martius. Its outline is loose; it stops at the river and
   * the roads, from the side `at` is on, and its edge wanders a little (`wobble`).
   */
  open: OpenGround[]
  /**
   * The roads of trodden earth, and how far to either side of each its ground reaches, its
   * verge and all, metres: turf laid across the farmland, so no plot is worked and no tree
   * planted on a road.
   */
  ways?: { line: Pt[]; half: number }[]
  /** The line the strip kept open at the wall's foot ends at, round the city. The lanes come out on it. */
  foot: Pt[]
  /** The Tiber Island's shore: open turf whole, for the years before its top is laid. */
  island?: Pt[]
  /** Where the open ground is worn to earth rather than turf; it gives way to grass over `WORN_EDGE_M`. */
  worn: Pt[][]
  /** How wet the Campus' turf lies, 0 to 1, and where grass stands on it (campus.ts). */
  turf?: { wet: (p: Pt) => number; grown: (p: Pt) => boolean }
  grounds: RecordedGround[]
}

export interface OpenGround {
  ring: Pt[]
  at: Pt
  wobble: number
  /** Laid across the fields: their hedges stop short of it, so its edge runs clean. */
  across?: boolean
}

export interface Fields {
  rgba: Uint8Array
  /** Signed distance to a block's edge where it is a hedge, metres, clamped (plate-1 alpha). */
  blockEdge: Float32Array
  /** The land's use at each texel (`LAND`). */
  use: Uint8Array
  /** The direction the rows run, radians, as the shader has it (quantised). */
  angle: (i: number) => number
  /** Distance to the plot's edge, metres, clamped. */
  edge: Float32Array
  /** The plot a point is in, and its frame: `foot` on the road, `dir` along it, `n·s` away from it. */
  plotAt: (p: Pt) => {
    key: string
    iu: number
    iv: number
    w: number
    d: number
    dir: Pt
    foot: Pt
    n: Pt
    s: number
    off: number
    fromWall: number
  }
  /** The recorded ground at each texel: its index in `grounds` plus 1, or 0. */
  recorded: Uint8Array
  /** How far a point is from the middle of the nearest lane, metres, to `LANE_CLAMP_M`. */
  toLane: (p: Pt) => number
  /** The same, negative on one side of a lane and positive on the other. */
  laneSide: (p: Pt) => number
}

export function layFields(f: FieldsInput): Fields {
  const { grid: g } = f
  const n = g.width * g.height
  const x0 = g.x0
  const y0 = g.y1 - g.height * g.texel
  const at = (i: number): Pt => [
    x0 + ((i % g.width) + 0.5) * g.texel,
    g.y1 - (Math.floor(i / g.width) + 0.5) * g.texel,
  ]

  // --- open ground ---------------------------------------------------------------------
  const open = new Uint8Array(n)
  const wobbled = (p: Pt, m: number): Pt =>
    m
      ? [
          p[0] + (noise(p[0] / 300, p[1] / 300, 61) - 0.5) * 2 * m,
          p[1] + (noise(p[0] / 300, p[1] / 300, 62) - 0.5) * 2 * m,
        ]
      : p
  for (const o of f.open) {
    const within = new Uint8Array(n)
    rasterise(g, grow(o.ring, o.wobble * 2), (i) => {
      if (inRing(wobbled(at(i), o.wobble), o.ring)) within[i] = 1
    })
    const seed = texelAt(g, o.at)
    const queue = seed >= 0 && within[seed] ? [seed] : []
    while (queue.length) {
      const i = queue.pop()!
      open[i] = 1
      const c = i % g.width
      for (const j of [i - 1, i + 1, i - g.width, i + g.width]) {
        if (j < 0 || j >= n || open[j] || !within[j] || f.water[j] < 3 || f.roadDist[j] < 6)
          continue
        if ((j === i - 1 && c === 0) || (j === i + 1 && c === g.width - 1)) continue
        open[j] = 1
        queue.push(j)
      }
    }
  }
  // The Campus itself, which the worn ground is part of, not the ground round monuments
  // elsewhere (the island's).
  const campus = open.slice()
  const onCampus = (gr: RecordedGround) => {
    const i = texelAt(g, gr.at)
    return i >= 0 && campus[i] === 1
  }
  for (const ring of f.monuments)
    rasterise(g, grow(ring, MONUMENT_CLEAR_M), (i) => (open[i] = 1))
  rasterise(g, f.foot, (i) => {
    if (f.city[i] >= 0) open[i] = 1
  })
  const market = new Uint8Array(n)
  for (const ring of f.markets) rasterise(g, ring, (i) => (open[i] = market[i] = 1))
  const built = new Uint8Array(n)
  for (const ring of f.built) rasterise(g, ring, (i) => (built[i] = 1))
  // How far outside the ground of the nearest road of earth a texel is, or within it if
  // negative. Through a suburb or a recorded ground a road runs as that ground lies.
  const toWay = new Float32Array(n).fill(LANE_CLAMP_M)
  for (const { line, half } of f.ways ?? [])
    line.slice(1).forEach((b, k) => {
      const seg: [Pt, Pt] = [line[k], b]
      const r = half + LANE_CLAMP_M
      const [ax, ay, bx, by] = box(seg)
      const near: Pt[] = [
        [ax - r, ay - r],
        [bx + r, ay - r],
        [bx + r, by + r],
        [ax - r, by + r],
        [ax - r, ay - r],
      ]
      rasterise(g, near, (i) => {
        toWay[i] = Math.min(toWay[i], nearestSeg([seg], at(i)).d - half)
      })
    })
  const wayside = new Uint8Array(n)
  for (let i = 0; i < n; i++)
    if (toWay[i] < 0 && f.city[i] >= 0 && f.water[i] >= 3 && !open[i] && !built[i])
      open[i] = wayside[i] = 1
  const island = new Uint8Array(n)
  if (f.island) rasterise(g, f.island, (i) => (island[i] = 1))
  // The edges of the recorded and open grounds, for the lane field below.
  // Where the clearings round monuments overlap, an edge of one inside another is no edge.
  const clearings = f.monuments.map((ring) => grow(ring, MONUMENT_CLEAR_M))
  const clearingBoxes = clearings.map(box)
  const insideAnother = (p: Pt, own: Pt[]) =>
    clearings.some((ring, k) => {
      const [bx0, by0, bx1, by1] = clearingBoxes[k]
      if (ring === own || p[0] < bx0 || p[0] > bx1 || p[1] < by0 || p[1] > by1) return false
      return inRing(p, ring) && distToRing(p, ring) > 0.5
    })
  const regionEdges: {
    ring: Pt[]
    wobble: number
    across?: boolean
    clearing?: boolean
  }[] = [
    ...f.grounds
      .filter((gr) => gr.kind === 'garden' || (gr.kind === 'grove' && onCampus(gr)))
      .map((gr) => ({ ring: gr.ring, wobble: 0 })),
    ...f.open.map(({ ring, wobble, across }) => ({ ring, wobble, across })),
    { ring: f.foot, wobble: 0 },
    ...clearings.map((ring) => ({ ring, wobble: 0, clearing: true })),
    ...[...f.built, ...f.markets].map((ring) => ({ ring, wobble: 0 })),
  ]

  // --- the blocks ------------------------------------------------------------------------
  const roadSegs = f.roads.flatMap((l) => l.slice(1).map((q, k) => [l[k], q] as [Pt, Pt]))
  const riverEdges = f.riverRings.flatMap((r) =>
    r.slice(0, -1).map((p, k) => [p, r[k + 1]] as [Pt, Pt]),
  )
  const circuitEdges = f.circuit
    .slice(0, -1)
    .map((p, k) => [p, f.circuit[k + 1]] as [Pt, Pt])
  const nx = Math.ceil((g.width * g.texel) / BLOCK_M) + 1
  const ny = Math.ceil((g.height * g.texel) / BLOCK_M) + 1
  interface Block {
    at: Pt
    /** Along the road it faces, and square to it. */
    dir: Pt
    foot: Pt
    side: number
    split: boolean
    fromWall: number
    fromRiver: number
  }
  const blocks: Block[] = []
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const h = hash(i, j, 1)
      const p: Pt = [
        x0 + (i + 0.5 + (h - 0.5) * 2 * JITTER) * BLOCK_M,
        y0 + (j + 0.5 + (hash(i, j, 2) - 0.5) * 2 * JITTER) * BLOCK_M,
      ]
      const road = nearestSeg(roadSegs, p)
      let angle = Math.atan2(road.b[1] - road.a[1], road.b[0] - road.a[0])
      // Far from a road the blocks turn a little each their own way.
      const loose = Math.min(1, Math.max(0, (road.d - 500) / 1200))
      angle += (hash(i, j, 3) - 0.5) * 0.7 * loose
      const dir: Pt = [Math.cos(angle), Math.sin(angle)]
      blocks.push({
        at: p,
        dir,
        foot: road.foot,
        side: Math.sign(cross(dir, [p[0] - road.foot[0], p[1] - road.foot[1]])),
        split: road.d < BLOCK_M * 1.6,
        fromWall: nearestSeg(circuitEdges, p).d,
        fromRiver: nearestSeg(riverEdges, p).d,
      })
    }

  /**
   * The plot a point is in (the texel loop below, and the suburb's buildings,
   * model.ts): its block, the plot's place in it — `iu` along the road it faces, `iv`
   * back from it — its width `w` and depth `d`, and the point's `u`, `v` in its block.
   */
  const plotOf = (p: Pt) => {
    // The two nearest block points, to the ground pushed about a little (`WANDER_M`).
    const q: Pt = [
      p[0] + (noise(p[0] / 260, p[1] / 260, 41) - 0.5) * 2 * WANDER_M,
      p[1] + (noise(p[0] / 260, p[1] / 260, 42) - 0.5) * 2 * WANDER_M,
    ]
    const ci = Math.floor((q[0] - x0) / BLOCK_M)
    const cj = Math.floor((q[1] - y0) / BLOCK_M)
    let [b1, b2, d1, d2] = [-1, -1, Infinity, Infinity]
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const [ii, jj] = [ci + di, cj + dj]
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue
        const k = jj * nx + ii
        const d = (blocks[k].at[0] - q[0]) ** 2 + (blocks[k].at[1] - q[1]) ** 2
        if (d < d1) [b2, d2, b1, d1] = [b1, d1, k, d]
        else if (d < d2) [b2, d2] = [k, d]
      }
    const b = blocks[b1]
    const o = blocks[b2]
    const sep = Math.hypot(o.at[0] - b.at[0], o.at[1] - b.at[1]) || 1
    const side = blockSide(b1)
    const isLane = side !== blockSide(b2)
    const toBlock = (d2 - d1) / (2 * sep)
    const toLane = isLane ? toBlock : LANE_CLAMP_M
    // A block that reaches over its road is two, one each side.
    const rel: Pt = [p[0] - b.foot[0], p[1] - b.foot[1]]
    const across = b.split && Math.sign(cross(b.dir, rel)) !== b.side ? 1 : 0
    const key = b1 * 2 + across
    const t = smooth01(
      (b.fromWall - ZONES[0].at) / (ZONES[ZONES.length - 1].at - ZONES[0].at),
    )
    const w = lerp(
      lerp(PLOT.near.w[0], PLOT.far.w[0], t),
      lerp(PLOT.near.w[1], PLOT.far.w[1], t),
      hash(key, 0, 4),
    )
    const d = lerp(
      lerp(PLOT.near.d[0], PLOT.far.d[0], t),
      lerp(PLOT.near.d[1], PLOT.far.d[1], t),
      hash(key, 0, 5),
    )
    const u = rel[0] * b.dir[0] + rel[1] * b.dir[1] + hash(key, 0, 6) * w
    const v = Math.abs(rel[0] * -b.dir[1] + rel[1] * b.dir[0])
    const [iu, iv] = [Math.floor(u / w), Math.floor(v / d)]
    return { b1, b2, b, side, isLane, toBlock, toLane, rel, key, w, d, u, v, iu, iv }
  }

  /** The middle of the plot a point is in. */
  const plotMiddle = (p: Pt): Pt => {
    const { b, rel, key, w, d, iu, iv } = plotOf(p)
    const n_: Pt = [-b.dir[1], b.dir[0]]
    const across = Math.sign(rel[0] * n_[0] + rel[1] * n_[1]) || 1
    const along = (iu + 0.5) * w - hash(key, 0, 6) * w
    return [
      b.foot[0] + b.dir[0] * along + n_[0] * across * (iv + 0.5) * d,
      b.foot[1] + b.dir[1] * along + n_[1] * across * (iv + 0.5) * d,
    ]
  }

  // --- recorded ground -------------------------------------------------------------------
  const recorded = new Uint8Array(n)
  // The part of a ground laid out over an earlier one is a ground of its own in the
  // list (`of` its whole), remembering that earlier one as `prior`: the plate holds
  // one ground a texel.
  const parts = new Map<string, number>()
  const count = f.grounds.length
  /** In a marsh or a grove on the Campus, metres in from its outline; −1 elsewhere. */
  const softDepth = new Float32Array(n).fill(-1)
  const overlying = (k: number, under: number) => {
    const key = `${k},${under}`
    if (!parts.has(key)) {
      f.grounds.push({ ...f.grounds[k], prior: under, of: k })
      parts.set(key, f.grounds.length)
      if (f.grounds.length > 15)
        throw new Error('fields: more than 15 recorded grounds (plate-2 has 4 bits)')
    }
    return parts.get(key)!
  }
  f.grounds.slice(0, count).forEach((gr, k) => {
    // Only the ground on the record's side of the river: an outline drawn loosely
    // along a bank (Caesar's gardens) does not cross it.
    // A burial ground stays outside the wall and its ditch, however its outline is
    // drawn: the dead were not buried in the city (Twelve Tables 10.1, Cicero, Laws
    // 2.58), and the houses inside stand over it otherwise.
    const minCity = gr.kind === 'burial' ? BURIAL_OUTSIDE_M : -Infinity
    // A garden was walled, and keeps its outline. Nobody recorded where a burial
    // ground or a grove ended, so each takes the whole plots whose middle falls inside
    // its outline, and its edge runs along their hedges and lanes like any field's.
    // A marsh has no plots to follow: it takes its outline, which the shader blurs.
    // Nor has a grove laid out on the Campus, which was never plots.
    const byPlot = gr.kind === 'burial' || (gr.kind === 'grove' && !onCampus(gr))
    // The burial ground's extent is a guess (its record says so), so it thins out
    // plot by plot over its last `BURIAL_FRAY_M`, each plot the likelier to be
    // farmland the nearer its outline, rather than stopping at a line.
    const segs = gr.ring.slice(0, -1).map((q, j) => [q, gr.ring[j + 1]] as [Pt, Pt])
    const frays = gr.kind === 'burial'
    const takes = (mid: Pt) => {
      if (!inRing(mid, gr.ring)) return false
      if (!frays) return true
      const depth = nearestSeg(segs, mid).d / BURIAL_FRAY_M
      return depth >= 1 || hash(Math.round(mid[0]), Math.round(mid[1]), 20) < depth
    }
    const within = new Uint8Array(n)
    rasterise(g, byPlot ? grow(gr.ring, PLOT_REACH_M) : gr.ring, (i) => {
      if (f.city[i] < minCity) return
      within[i] = !byPlot || takes(plotMiddle(at(i))) ? 1 : 0
    })
    const seed = texelAt(g, gr.at)
    const queue = seed >= 0 && within[seed] ? [seed] : []
    const reached = new Uint8Array(n)
    for (const i of queue) reached[i] = 1
    while (queue.length) {
      const i = queue.pop()!
      // A later ground laid out over an earlier one (Maecenas' gardens on the
      // Esquiline's burial ground) remembers it, for the years before its own: where
      // it was, not across the whole later ground.
      const under = recorded[i]
      recorded[i] = under ? overlying(k, under) : k + 1
      // A marsh keeps its own under a later grove, whose trees hide the fading there.
      const marsh = under > 0 && f.grounds[under - 1].kind === 'marsh'
      if (gr.kind === 'marsh' || (gr.kind === 'grove' && !byPlot && !marsh))
        softDepth[i] = Math.min(SOFT_DEPTH_M, nearestSeg(segs, at(i)).d)
      const c = i % g.width
      for (const j of [i - 1, i + 1, i - g.width, i + g.width]) {
        if (j < 0 || j >= n || reached[j] || !within[j] || f.water[j] < 3) continue
        if ((j === i - 1 && c === 0) || (j === i + 1 && c === g.width - 1)) continue
        reached[j] = 1
        queue.push(j)
      }
    }
  })

  // The shader looks the ground up a step from where it reads the depth, and between
  // texels, so the open ground just outside one holds a depth of 0, not its hedges'.
  for (let pass = 0; pass < SOFT_RIM; pass++) {
    const rim: number[] = []
    for (let i = 0; i < n; i++)
      if (
        softDepth[i] < 0 &&
        open[i] &&
        [i - 1, i + 1, i - g.width, i + g.width].some((j) => softDepth[j] >= 0)
      )
        rim.push(i)
    for (const i of rim) softDepth[i] = 0
  }

  // What a suburb's outline leaves between a recorded ground and the river's bank is too
  // narrow for houses: it is the plots' as the land beside it is, or in the years before
  // the ground was laid out it would show as a strip of its own.
  const sliver = (i: number) => {
    if (f.water[i] >= BANK_SLOPE_M) return false
    const [c, r] = [i % g.width, Math.floor(i / g.width)]
    for (let dr = -SLIVER_TEXELS; dr <= SLIVER_TEXELS; dr++)
      for (let dc = -SLIVER_TEXELS; dc <= SLIVER_TEXELS; dc++) {
        const [cc, rr] = [c + dc, r + dr]
        if (cc < 0 || rr < 0 || cc >= g.width || rr >= g.height) continue
        if (recorded[rr * g.width + cc]) return true
      }
    return false
  }

  // --- each texel ----------------------------------------------------------------------
  const use = new Uint8Array(n)
  const tone = new Uint8Array(n)
  const dirByte = new Uint8Array(n)
  const edge = new Float32Array(n).fill(EDGE_CLAMP_M)
  const lane = new Float32Array(n).fill(LANE_CLAMP_M)
  // What plate-2 stores for the hedges and the lanes, signed by the side of the line
  // a texel is on: a signed distance interpolated between texel centres crosses zero
  // on the line and draws it unbroken, where an unsigned one never reaches zero
  // between them and the line breaks into dashes. The sign must not change except
  // across a line: a hedge's is the plot's in a checkerboard of its block's plots, a
  // lane's its block's side.
  const hedgeAt = new Float32Array(n).fill(EDGE_CLAMP_M)
  const laneAt = new Float32Array(n).fill(LANE_CLAMP_M)
  const plots = new Map<string, number[]>()
  // A block's edge that is not a lane is a hedge too, but the hedge field cannot carry
  // it: its sign is the plot's, and two blocks' plots meet along it at random. So the
  // block edges have a field of their own (plate-1 alpha), signed by the block's own
  // side in a second colouring, chosen below so that it changes across them.
  const blockAt = new Int32Array(n).fill(-1)
  const toBlockAt = new Float32Array(n)
  const hedgeEdges = new Map<number, Set<number>>()
  const link = (a: number, b: number) => {
    if (!hedgeEdges.has(a)) hedgeEdges.set(a, new Set())
    hedgeEdges.get(a)!.add(b)
  }
  const S = 3
  const slopeAt = (i: number) => {
    const c = i % g.width
    const r = Math.floor(i / g.width)
    const cl = Math.max(0, c - S)
    const cr = Math.min(g.width - 1, c + S)
    const ru = Math.max(0, r - S)
    const rd = Math.min(g.height - 1, r + S)
    const gx =
      (f.smooth[r * g.width + cr] - f.smooth[r * g.width + cl]) / ((cr - cl) * g.texel)
    // Rows run south, so up the grid is north.
    const gy =
      (f.smooth[ru * g.width + c] - f.smooth[rd * g.width + c]) / ((rd - ru) * g.texel)
    return { slope: Math.hypot(gx, gy), south: gy / (Math.hypot(gx, gy) || 1) }
  }
  for (let i = 0; i < n; i++) {
    // Inside the wall only a recorded ground (Maecenas', over the rampart) is drawn.
    if (f.reach[i] > FIELDS_REACH_M || (f.city[i] < 0 && !recorded[i]) || f.water[i] < 3)
      continue
    const p = at(i)
    const { b, b1, b2, toBlock, toLane, key, w, d, u, v, iu, iv, side, isLane } = plotOf(p)
    blockAt[i] = b1
    toBlockAt[i] = toBlock
    if (!isLane && toBlock < g.texel) (link(b1, b2), link(b2, b1))
    const fu = u / w - iu
    const fv = v / d - iv
    const toU = Math.min(fu, 1 - fu) * w
    const toV = Math.min(fv, 1 - fv) * d
    const toRoad = Math.max(0, f.roadDist[i] - 4)
    edge[i] = Math.min(EDGE_CLAMP_M, toU, toV, toBlock, toRoad)
    lane[i] = Math.min(LANE_CLAMP_M, toLane)
    // Each plot keeps its sign throughout, and a block's edge cuts its plots short, so
    // the field falls to zero there as on a plot's own edge. Two plots of opposite sign
    // meet across it at zero, on the line: held away from zero up to it, the field
    // would jump from one clamp to the other, and cross zero in steps between texels.
    hedgeAt[i] = ((iu + iv) & 1 ? 1 : -1) * Math.min(EDGE_CLAMP_M, toU, toV, toBlock)
    const plot = `${key},${iu},${iv}`
    if (plots.has(plot)) plots.get(plot)!.push(i)
    else plots.set(plot, [i])
    laneAt[i] = side * Math.min(LANE_CLAMP_M, isLane ? toBlock : toBlock + NOT_A_LANE_M)
    if ((open[i] || (built[i] && !sliver(i)) || island[i]) && !recorded[i]) {
      // Open ground, and the ground between a suburb's houses: one tone, and no hedges
      // or lanes drawn (the fields under it are kept, so the lines round it stay
      // continuous).
      // The tone is how worn it is: 0 turf, 15 earth.
      use[i] = LAND.open
      let worn = island[i] ? 0 : built[i] && !open[i] ? SUBURB_WORN : market[i]
      for (const ring of campus[i] && !island[i] ? f.worn : []) {
        // Its line wanders, in long bends and short ones.
        const near = noise(p[0] / 70, p[1] / 70, 63) - 0.5
        const q = wobbled([p[0], p[1] + near * 60], 55)
        const d = distToRing(q, ring) * (inRing(q, ring) ? 1 : -1)
        worn = Math.max(worn, smooth01((d + WORN_EDGE_M) / (2 * WORN_EDGE_M)))
      }
      tone[i] = wayside[i] ? WAYSIDE.tone : Math.round(worn * 15)
      continue
    }

    // What the plot grows, from the ground at its middle, so the whole plot grows one
    // thing: taken texel by texel, a plot on a hillside changed crop across itself in
    // steps, with no hedge between.
    const mid = texelAt(g, plotMiddle(p))
    const m = mid >= 0 ? mid : i
    const { slope, south } = slopeAt(m)
    const low = f.smooth[m] < f.waterLevel + MEADOW.over && b.fromRiver < MEADOW.within
    let use_: number
    if (f.water[m] < BANK_SLOPE_M) use_ = LAND.meadow
    else if (slope > SCRUB_SLOPE) use_ = LAND.scrub
    else if (low && f.gardened && inRing(at(m), f.gardened)) {
      const r = hash(key * 131 + iu, iv, 15)
      let acc = 0
      use_ = GARDENED.find(([, share]) => r < (acc += share))?.[0] ?? LAND.meadow
    } else if (low) use_ = LAND.meadow
    else {
      const weights = zoneWeights(b.fromWall).map((wt, k) => {
        const crop = CROPS[k]
        const hill = smooth01((slope - 0.04) / 0.12)
        if (crop === LAND.vines) return wt * (1 + hill * (1.5 + Math.max(0, south)))
        if (crop === LAND.olives) return wt * (1 + hill * 1.6)
        if (crop === LAND.grain || crop === LAND.stubble || crop === LAND.fallow)
          return wt * (1 - hill * 0.6)
        // Gardens want water and the city's roads.
        if (crop === LAND.garden)
          return wt * (1 - hill * 0.7) * (f.roadDist[m] < d || b.fromRiver < 400 ? 1.6 : 1)
        return wt
      })
      const farm = pick(weights, hash(key, 0, 7))
      use_ =
        hash(key * 131 + iu, iv, 8) < FARM_SHARE
          ? farm
          : pick(weights, hash(key * 131 + iu, iv, 10))
    }
    // Rows run along the road or back from it, plot by plot.
    const turn = hash(key * 131 + iu, iv, 12) < 0.5 ? Math.PI / 2 : 0
    const a = (Math.atan2(b.dir[1], b.dir[0]) + turn + Math.PI * 4) % Math.PI
    if (recorded[i]) {
      // A recorded ground keeps the farmland under it for the years before it was
      // laid out: its use in the direction's high bits, the direction in 16 steps. On the
      // Campus that was its open turf.
      if (campus[i]) use_ = LAND.open
      use[i] = LAND.recorded
      tone[i] = recorded[i]
      dirByte[i] = (use_ << 4) | (Math.round((a / Math.PI) * 16) % 16)
      lane[i] = LANE_CLAMP_M
      continue
    }
    use[i] = use_
    tone[i] = Math.floor(hash(key * 131 + iu, iv, 11) * 16)
    dirByte[i] = Math.round((a / Math.PI) * 256) % 256
  }

  let scraps = 0
  for (const texels of plots.values())
    if (texels.length <= SCRAP_TEXELS) {
      scraps++
      for (const i of texels) hedgeAt[i] = 0
    }
  console.log(`fields: ${plots.size} plots, ${scraps} scraps of them left to the hedges`)

  const green = new Uint8Array(n)
  for (const ring of f.green ?? []) rasterise(g, ring, (i) => (green[i] = 1))
  for (const texels of plots.values()) {
    if (texels.filter((i) => green[i]).length < texels.length * GREEN_SHARE) continue
    for (const i of texels)
      if (use[i] !== LAND.recorded && use[i] !== LAND.open)
        ((use[i] = LAND.open), (tone[i] = Math.round(SUBURB_WORN * 15)), (dirByte[i] = 0))
  }

  // A plot that rock breaks into is left to grass whole, so the turf ends at the hedges.
  const rock = new Uint8Array(n)
  for (const ring of f.rock) rasterise(g, grow(ring, ROCK_CLEAR_M), (i) => (rock[i] = 1))
  for (const texels of plots.values())
    if (texels.some((i) => rock[i]))
      for (const i of texels)
        if (use[i] !== LAND.recorded && use[i] !== LAND.open)
          ((use[i] = LAND.open), (tone[i] = 0))

  for (const texels of plots.values()) {
    const left = texels.filter((i) => use[i] !== LAND.open)
    if (left.length === texels.length || left.length * g.texel ** 2 >= SCRAP_M2) continue
    if (left.some((i) => use[i] === LAND.recorded)) continue
    for (const i of left) ((use[i] = LAND.open), (tone[i] = 0))
  }

  // What the land grows, carried on under the river's edge: the shader looks it up in
  // whole texels a step off, and paints the river over it, so the bank is grown to the
  // water's edge rather than bare in ragged steps. Only as drawn: nothing is planted
  // there (`land`).
  const land = Uint8Array.from(use)
  for (let pass = 0; pass < BANK_TEXELS; pass++) {
    const from = Uint8Array.from(use)
    for (let i = g.width; i < n - g.width; i++) {
      if (from[i] || f.city[i] < 0 || f.water[i] >= 3) continue
      const j = [i - 1, i + 1, i - g.width, i + g.width].find((k) => from[k])
      if (j === undefined) continue
      use[i] = use[j]
      tone[i] = tone[j]
      dirByte[i] = dirByte[j]
      edge[i] = edge[j]
      hedgeAt[i] = hedgeAt[j]
      laneAt[i] = laneAt[j]
    }
  }

  // Where the land's use changes is an edge too (a garden's wall, the scrub's margin).
  const bound = new Float32Array(n).fill(EDGE_CLAMP_M)
  for (let r = 0; r < g.height; r++)
    for (let c = 0; c < g.width; c++) {
      const i = r * g.width + c
      const k = use[i] * 16 + (use[i] === LAND.recorded ? tone[i] : 0)
      const kr =
        c + 1 < g.width
          ? use[i + 1] * 16 + (use[i + 1] === LAND.recorded ? tone[i + 1] : 0)
          : k
      const kd =
        r + 1 < g.height
          ? use[i + g.width] * 16 +
            (use[i + g.width] === LAND.recorded ? tone[i + g.width] : 0)
          : k
      if (k !== kr)
        ((bound[i] = Math.min(bound[i], g.texel / 2)), (bound[i + 1] = g.texel / 2))
      if (k !== kd)
        ((bound[i] = Math.min(bound[i], g.texel / 2)), (bound[i + g.width] = g.texel / 2))
    }
  chamfer(bound, g.width, g.height, g.texel)
  // Inside a recorded ground only its own edge counts: the plots under it are gone.
  for (let i = 0; i < n; i++) {
    const e = use[i] === LAND.recorded ? bound[i] : Math.min(edge[i], bound[i])
    // A recorded ground keeps the hedges of the plots under it, for the years it
    // does not stand; the shader draws none while it does.
    edge[i] = e
  }

  // A recorded or open ground's edge is in the lane field, pushed out as a block
  // edge that is not a lane is (`NOT_A_LANE_M`), keeping each texel's sign: no lane
  // is drawn along it, but the shader looks up the land's use a step away from it,
  // so it runs smooth across the texels instead of stepping along them. (A garden's
  // walk is measured from it too.)
  for (const { ring, wobble, across, clearing } of regionEdges) {
    const reach = LANE_CLAMP_M - NOT_A_LANE_M + wobble
    const closed = ring[0] === ring[ring.length - 1] ? ring : [...ring, ring[0]]
    const segs = closed.slice(0, -1).map((q, k) => [q, closed[k + 1]] as [Pt, Pt])
    // Round each stretch of its edge, so a long, bent ground's is reached all along.
    for (const seg of segs) {
      const [x0, y0, x1, y1] = box(seg)
      const r = reach + wobble
      const near: Pt[] = [
        [x0 - r, y0 - r],
        [x1 + r, y0 - r],
        [x1 + r, y1 + r],
        [x0 - r, y1 + r],
      ]
      rasterise(g, [...near, near[0]], (i) => {
        const near = nearestSeg([seg], wobbled(at(i), wobble))
        const d = near.d + NOT_A_LANE_M
        if (clearing && d < Math.abs(laneAt[i]) && insideAnother(near.foot, ring)) return
        if (d < Math.abs(laneAt[i])) laneAt[i] = Math.sign(laneAt[i] || 1) * d
        // (The shader steps off the nearest hedge first.)
        if (!across || d - NOT_A_LANE_M > HEDGE_STOPS_M) return
        hedgeAt[i] = Math.sign(hedgeAt[i] || 1) * EDGE_CLAMP_M
        toBlockAt[i] = EDGE_CLAMP_M
      })
    }
  }

  // The edges of the roads' ground are laid across the plots the same way. No hedge runs on
  // over a road; a lane does, to join it.
  for (let i = 0; i < n; i++) {
    if (recorded[i] || built[i] || (open[i] && !wayside[i])) continue
    const d = Math.abs(toWay[i]) + NOT_A_LANE_M
    if (d < Math.abs(laneAt[i])) laneAt[i] = Math.sign(laneAt[i] || 1) * d
    if (toWay[i] > HEDGE_STOPS_M) continue
    hedgeAt[i] = Math.sign(hedgeAt[i] || 1) * EDGE_CLAMP_M
    toBlockAt[i] = EDGE_CLAMP_M
  }

  // The second colouring, each connected run of blocks met only by hedges taken
  // breadth first, then a block turned wherever more of its hedges would change sign
  // than not. A run that closes on itself round an odd number of blocks still leaves
  // one of its edges unsigned, and undrawn: the count is printed.
  const hedgeSide = new Map<number, number>()
  let unsigned = 0
  for (const start of hedgeEdges.keys()) {
    if (hedgeSide.has(start)) continue
    hedgeSide.set(start, 1)
    const queue = [start]
    for (let k = 0; k < queue.length; k++) {
      const a = queue[k]
      for (const b of hedgeEdges.get(a)!) {
        if (!hedgeSide.has(b)) {
          hedgeSide.set(b, -hedgeSide.get(a)!)
          queue.push(b)
        } else if (b > a && hedgeSide.get(b) === hedgeSide.get(a)) unsigned++
      }
    }
  }
  for (let pass = 0; pass < 20; pass++) {
    let turned = 0
    for (const [a, bs] of hedgeEdges) {
      let same = 0
      for (const b of bs) if (hedgeSide.get(b) === hedgeSide.get(a)) same++
      if (same * 2 > bs.size) (hedgeSide.set(a, -hedgeSide.get(a)!), turned++)
    }
    if (!turned) break
  }
  unsigned = 0
  for (const [a, bs] of hedgeEdges)
    for (const b of bs) if (b > a && hedgeSide.get(b) === hedgeSide.get(a)) unsigned++
  let edges = 0
  for (const [a, bs] of hedgeEdges) for (const b of bs) if (b > a) edges++
  console.log(`fields: ${edges} block edges hedged, ${unsigned} left undrawn`)
  const blockEdge = new Float32Array(n).fill(EDGE_CLAMP_M)
  for (let i = 0; i < n; i++)
    if (blockAt[i] >= 0)
      blockEdge[i] = (hedgeSide.get(blockAt[i]) ?? 1) * Math.min(EDGE_CLAMP_M, toBlockAt[i])

  const rgba = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    rgba[i * 4] = use[i] * 16 + (tone[i] & 15)
    rgba[i * 4 + 1] = dirByte[i]
    rgba[i * 4 + 2] = signedByte(
      softDepth[i] >= 0 ? softDepth[i] / SOFT_DEPTH_M : hedgeAt[i] / EDGE_CLAMP_M,
    )
    rgba[i * 4 + 3] = signedByte(laneAt[i] / LANE_CLAMP_M)
  }
  // The Campus' open turf has no rows: in place of their direction, how wet it lies, and in
  // the lowest bit whether grass stands on it, which it does not under a building.
  const under = new Uint8Array(n)
  for (const ring of f.monuments) rasterise(g, grow(ring, 2), (i) => (under[i] = 1))
  for (let i = 0; i < n; i++) {
    if (use[i] !== LAND.open) continue
    const p = at(i)
    const wet = campus[i] && f.turf ? f.turf.wet(p) : 0.5
    const grown = campus[i] && !under[i] && f.turf?.grown(p) ? 1 : 0
    rgba[i * 4 + 1] = wayside[i] ? WAYSIDE.wet : Math.round(wet * 127) * 2 + grown
  }
  const counts = new Map<number, number>()
  for (let i = 0; i < n; i++)
    if (land[i]) counts.set(land[i], (counts.get(land[i]) ?? 0) + 1)
  const km2 = (k: number) => (((counts.get(k) ?? 0) * g.texel * g.texel) / 1e6).toFixed(1)
  console.log(
    `fields: ${Object.entries(LAND)
      .filter(([, v]) => v)
      .map(([k, v]) => `${k} ${km2(v)}`)
      .join(', ')} km²`,
  )
  return {
    rgba,
    blockEdge,
    use: land,
    angle: (i: number) => (dirByte[i] / 256) * Math.PI,
    edge,
    recorded,
    toLane: (p: Pt) => {
      const i = texelAt(g, p)
      return i < 0 ? LANE_CLAMP_M : Math.abs(laneAt[i])
    },
    laneSide: (p: Pt) => {
      const i = texelAt(g, p)
      return i < 0 ? LANE_CLAMP_M : laneAt[i]
    },
    plotAt: (p: Pt) => {
      const { key, iu, iv, w, d, b, rel } = plotOf(p)
      const n: Pt = [-b.dir[1], b.dir[0]]
      const s = Math.sign(rel[0] * n[0] + rel[1] * n[1]) || 1
      // The plot's u runs from `off` along the road: u = rel·dir + off.
      const off = hash(key, 0, 6) * w
      return {
        key: `${key}:${iu}:${iv}`,
        iu,
        iv,
        w,
        d,
        dir: b.dir,
        foot: b.foot,
        n,
        s,
        off,
        fromWall: b.fromWall,
      }
    },
  }
}

/** The recorded grounds among the places, with their outlines (build.ts). */
export function recordedGrounds(
  places: Map<string, Place>,
  outlines: Map<string, Pt[][][]>,
): RecordedGround[] {
  const out: RecordedGround[] = []
  for (const p of places.values()) {
    if (
      p.kind !== 'garden' &&
      p.kind !== 'grove' &&
      p.kind !== 'cemetery' &&
      p.kind !== 'marsh'
    )
      continue
    // A garden no source locates (Pompey's) is a point, and not drawn.
    const polys = outlines.get(p.id)
    if (!polys) continue
    for (const poly of polys)
      out.push({
        id: p.id,
        at: projection.forward(...p.location),
        kind: p.kind === 'cemetery' ? 'burial' : p.kind,
        ring: poly[0],
        years: [p.from.year, p.to.year],
        prior: 0,
        angle: longestSide(poly[0]),
      })
  }
  // Earlier first, so a ground laid out over another comes after it (`prior`).
  out.sort((a, b) => a.years[0] - b.years[0])
  if (out.length > 15)
    throw new Error('fields: more than 15 recorded grounds (plate-2 has 4 bits)')
  return out
}

/** The direction of a ring's longest side, radians over half a turn. */
function longestSide(ring: Pt[]) {
  let best = 0
  let angle = 0
  for (let i = 0; i + 1 < ring.length; i++) {
    const [dx, dy] = [ring[i + 1][0] - ring[i][0], ring[i + 1][1] - ring[i][1]]
    const L = Math.hypot(dx, dy)
    if (L > best) [best, angle] = [L, (Math.atan2(dy, dx) + Math.PI * 2) % Math.PI]
  }
  return Math.round(angle * 1e4) / 1e4
}

// --- trees ---------------------------------------------------------------------------------

/** What a tree is (model.bin's fifth value; ModelLayer builds each). */
export const TREE = {
  mixed: 0,
  olive: 1,
  fruit: 2,
  oak: 3,
  cypress: 4,
  pine: 5,
  willow: 6,
  poplar: 7,
  reeds: 8,
} as const

/**
 * Trees stand on the rows of olive groves and orchards, the same rows the shader
 * paints (plate-2's direction, at `ROWS_M` apart, measured from the grid's north-west
 * corner); scattered on the scrub; and in the recorded grounds, planted as the
 * record's kind. None stand on the Campus Martius, "a meadow for horses and the most
 * suitable drill-field for the youth" (Dionysius 5.13.2), but in the two groves planted
 * there, Augustus' behind his Mausoleum and Agrippa's by his lake: that the rest had no trees
 * is our inference from that use, not something a source says.
 */
export const ROWS_M = { olives: 9, orchard: 7 }
/**
 * A garden is cut into square quarters by its walks, this far apart, metres, on the
 * garden's own lie, each quarter planted as one of `QUARTER`. Both are the shader's too
 * (engine fields.ts), so the trees stand where the ground is painted for them. The plan
 * is illustrative, since nobody recorded one; what grows in it is what the sources put
 * in the gardens of the time:
 *
 * - planes, and pines among them (Horace, _Odes_ 2.11.13–14, 2.15.4–5);
 * - beds of violets (Horace, _Odes_ 2.15.5–6; Varro, _On Agriculture_ 1.16.3);
 * - thickets of laurel and myrtle (Horace, _Odes_ 2.15.6, 9–10);
 * - cherries, which Lucullus brought from Pontus (Pliny, _Natural History_ 15.30.1);
 * - cypresses in rows, as they had long marked them in vineyards (Pliny 16.60.1). The
 *   clipped hedges and figures he goes on to describe are of his own day, and clipped
 *   arbours a novelty of Augustus' (12.13), so nothing here is clipped.
 */
const GARDEN_WALK_M = 45
const QUARTER = { planes: 0, beds: 1, laurels: 2, orchard: 3, lawn: 4 } as const
/**
 * What a garden's quarter is, from whole-number arithmetic the shader repeats exactly:
 * a pattern with no order the eye finds, where lawns and planes often fall side by side
 * and run together, since no walk is drawn between them (engine fields.ts).
 */
const QUARTERS = [0, 4, 0, 1, 4, 3, 0, 2, 4, 3, 4]
const quarterOf = (iu: number, iv: number) => {
  const n = (3 * iu * iu + 7 * iv * iv + 5 * iu * iv + iu + 4 * iv) % 11
  return QUARTERS[(n + 11) % 11]
}
/**
 * The groves and orchards are raised as trees this far from the wall, metres; beyond,
 * the shader's painted rows carry them, too small by then to stand out.
 */
const TREES_WITHIN_M = 1600

/** How far beyond its outline a plot's middle can lie for a texel inside it, metres. */
const PLOT_REACH_M = 100

/** Over how much of its outline's inside the burial ground thins out, metres. */
const BURIAL_FRAY_M = 160

/**
 * How far outside the wall's line a burial ground begins, metres: past the wall, its
 * berm and its ditch (model.ts `WALL`, `AGGER`).
 */
const BURIAL_OUTSIDE_M = 40

/**
 * Agrippa's grove by his lake was planted, not found, so it is set out in rows: how far apart
 * its trees are, metres, the share that took, and how many rows to one of cypresses. All guesses.
 */
const IN_ROWS = { id: 'nemus-agrippae', step: 7, share: 0.92, cypress: 5 } as const

/** A grove laid out after this year, astronomical, is newly planted on the map: the window's first. */
const YOUNG_FROM = -132

export interface Tree {
  x: number
  y: number
  r: number
  kind: number
  years: [number, number]
  /** The recorded ground it was planted in, if any. */
  ground?: RecordedGround
}

export function fieldTrees(
  f: Fields,
  grid: Grid,
  reach: Float32Array,
  maxReach: number,
  grounds: RecordedGround[],
  circuit: Pt[],
  /** Whether a tree may stand at a point; `inCity`, inside the wall too. */
  free: (p: Pt, inCity?: boolean) => boolean,
): Tree[] {
  const circuitEdges = circuit.slice(0, -1).map((p, k) => [p, circuit[k + 1]] as [Pt, Pt])
  const near = (p: Pt) => nearestSeg(circuitEdges, p).d < TREES_WITHIN_M
  const trees: Tree[] = []
  const g = grid
  const always: [number, number] = [-100000, 100000]
  const burialAt = (i: number) =>
    f.recorded[i] > 0 && grounds[f.recorded[i] - 1].kind === 'burial'
  for (let i = 0; i < f.use.length; i++) {
    if (reach[i] > maxReach) continue
    const u = f.use[i]
    const c = i % g.width
    const r = Math.floor(i / g.width)
    const cx = g.x0 + (c + 0.5) * g.texel
    const cy = g.y1 - (r + 0.5) * g.texel
    if (u === LAND.olives || u === LAND.orchard) {
      // The lattice cell this texel's centre is in; planted by the texel its centre falls in.
      // In metres from the grid's north-west corner, as the shader has them.
      const S = u === LAND.olives ? ROWS_M.olives : ROWS_M.orchard
      const a = f.angle(i)
      const [ca, sa] = [Math.cos(a), Math.sin(a)]
      const [rx, ry] = [cx - g.x0, cy - g.y1]
      const lu = Math.floor((rx * ca + ry * sa) / S)
      const lv = Math.floor((-rx * sa + ry * ca) / S)
      const [pu, pv] = [(lu + 0.5) * S, (lv + 0.5) * S]
      const x = g.x0 + pu * ca - pv * sa
      const y = g.y1 + pu * sa + pv * ca
      if (Math.floor((x - g.x0) / g.texel) !== c || Math.floor((g.y1 - y) / g.texel) !== r)
        continue
      if (f.edge[i] < 2 || !near([x, y]) || !free([x, y])) continue
      const h = hash(lu, lv, u)
      trees.push({
        x,
        y,
        r: u === LAND.olives ? 2.2 + h * 1.2 : 1.8 + h * 0.9,
        kind: u === LAND.olives ? TREE.olive : TREE.fruit,
        years: always,
      })
    } else if (u === LAND.scrub) {
      const h = hash(c, r, 21)
      if (h > 0.03 || !free([cx, cy]) || !near([cx, cy])) continue
      trees.push({
        x: cx + (hash(c, r, 22) - 0.5) * 3,
        y: cy + (hash(c, r, 23) - 0.5) * 3,
        r: 2.5 + hash(c, r, 24) * 2,
        kind: hash(c, r, 25) < 0.25 ? TREE.cypress : TREE.oak,
        years: always,
      })
    } else if (burialAt(i)) {
      // What grew among the graves: wild figs, "torn up from graves" by Horace's witch
      // on the Esquiline, and "funeral cypresses" (_Epodes_ 5.17–18). In clumps where a
      // slow noise is high, and a stray one between them.
      const clump = smooth01((noise(cx / 70, cy / 70, 63) - 0.6) / 0.2)
      if (hash(c, r, 26) > 0.004 + clump * 0.03 || !free([cx, cy])) continue
      const q = hash(c, r, 24)
      const cypress = hash(c, r, 25) < 0.25
      trees.push({
        x: cx + (hash(c, r, 22) - 0.5) * 3,
        y: cy + (hash(c, r, 23) - 0.5) * 3,
        r: cypress ? 2 + q * 1.5 : 1.3 + q * 1.4,
        kind: cypress ? TREE.cypress : TREE.fruit,
        years: grounds[f.recorded[i] - 1].years,
      })
    }
  }
  // The recorded grounds, planted on a looser grid of their own.
  const onGround = (p: Pt, k: number) => {
    const i = texelAt(g, p)
    if (i < 0 || !f.recorded[i]) return false
    return f.recorded[i] === k + 1 || grounds[f.recorded[i] - 1].of === k
  }
  /** A grove set out in rows, its trees in fives, a row of cypresses to every few of the rest. */
  const rows = (gr: RecordedGround, k: number) => {
    const S = IN_ROWS.step
    const [ca, sa] = [Math.cos(gr.angle), Math.sin(gr.angle)]
    const turned = gr.ring.map(([x, y]): Pt => [x * ca + y * sa, -x * sa + y * ca])
    const [u0, v0, u1, v1] = box(turned)
    for (let j = 0; v0 + j * S < v1; j++)
      for (let i = 0; u0 + i * S < u1; i++) {
        const [u, v] = [
          u0 + (i + (j % 2) / 2 + (hash(i, j, 31) - 0.5) * 0.14) * S,
          v0 + (j + 0.5 + (hash(i, j, 32) - 0.5) * 0.14) * S,
        ]
        const p: Pt = [u * ca - v * sa, u * sa + v * ca]
        if (!onGround(p, k) || !free(p, true) || hash(i, j, 33) > IN_ROWS.share) continue
        const cypress = j % IN_ROWS.cypress === 2
        trees.push({
          x: p[0],
          y: p[1],
          r: (cypress ? 1.5 : 2) + hash(i, j, 34) * 0.8,
          kind: cypress ? TREE.cypress : TREE.oak,
          years: gr.years,
          ground: gr,
        })
      }
  }
  grounds.forEach((gr, k) => {
    if (gr.kind !== 'grove' || gr.of !== undefined) return
    // A sacred grove: a stand of trees with glades in it, not a wood. One planted within the
    // window (the Mausoleum's, Agrippa's) stands closer, its trees small yet: a guess.
    const young = gr.years[0] > YOUNG_FROM
    if (gr.id === IN_ROWS.id) return rows(gr, k)
    const S = young ? 7.5 : 10
    const [bx0, by0, bx1, by1] = box(gr.ring)
    for (let y = by0; y < by1; y += S)
      for (let x = bx0; x < bx1; x += S) {
        const [li, lj] = [Math.round(x / S), Math.round(y / S)]
        const p: Pt = [
          x + (hash(li, lj, 31) - 0.5) * S * 0.8,
          y + (hash(li, lj, 32) - 0.5) * S * 0.8,
        ]
        if (!onGround(p, k) || !free(p, true) || hash(li, lj, 33) > 0.5) continue
        const q = hash(li, lj, 34)
        trees.push({
          x: p[0],
          y: p[1],
          r: young ? 1.5 + q * 1.1 : 3.5 + q * 2.5,
          kind: q < 0.85 ? TREE.oak : TREE.cypress,
          years: gr.years,
          ground: gr,
        })
      }
  })
  // The gardens, quarter by quarter (`QUARTER`), in the frame the shader draws them in:
  // metres from the grid's north-west corner, turned to the garden's own lie.
  grounds.forEach((gr, k) => {
    if (gr.kind !== 'garden' || gr.of !== undefined) return
    const W = GARDEN_WALK_M
    const [ca, sa] = [Math.cos(gr.angle), Math.sin(gr.angle)]
    const frame = gr.ring.map(([x, y]): Pt => {
      const [rx, ry] = [x - g.x0, y - g.y1]
      return [rx * ca + ry * sa, -rx * sa + ry * ca]
    })
    const [u0, v0, u1, v1] = box(frame)
    for (let iv = Math.floor(v0 / W - 0.5); iv <= v1 / W; iv++)
      for (let iu = Math.floor(u0 / W - 0.5); iu <= u1 / W; iu++) {
        /** A tree `du`, `dv` metres into the quarter from its corner, where the walks cross. */
        const plant = (du: number, dv: number, r: number, kind: number) => {
          const [u, v] = [(iu + 0.5) * W + du, (iv + 0.5) * W + dv]
          const p: Pt = [g.x0 + u * ca - v * sa, g.y1 + u * sa + v * ca]
          if (!onGround(p, k) || !free(p, true)) return
          trees.push({ x: p[0], y: p[1], r, kind, years: gr.years, ground: gr })
        }
        const roll = (a: number, salt: number) => hash(iu * 97 + a, iv, salt)
        const quarter = quarterOf(iu, iv)
        if (quarter === QUARTER.planes)
          for (let a = 0; a < 16; a++) {
            if (roll(a, 33) > 0.8) continue
            const q = roll(a, 34)
            plant(
              7.5 + (a % 4) * 10 + (roll(a, 31) - 0.5) * 7,
              7.5 + Math.floor(a / 4) * 10 + (roll(a, 32) - 0.5) * 7,
              3 + q * 2.5,
              q < 0.15 ? TREE.pine : TREE.oak,
            )
          }
        else if (quarter === QUARTER.orchard)
          for (let a = 0; a < 25; a++) {
            if (roll(a, 33) > 0.92) continue
            plant(
              7.5 + (a % 5) * 7.5,
              7.5 + Math.floor(a / 5) * 7.5,
              1.9 + roll(a, 34) * 0.7,
              TREE.fruit,
            )
          }
        else if (quarter === QUARTER.laurels)
          for (let a = 0; a < 36; a++) {
            if (roll(a, 33) > 0.6) continue
            plant(
              5 + (a % 6) * 7 + (roll(a, 31) - 0.5) * 5,
              5 + Math.floor(a / 6) * 7 + (roll(a, 32) - 0.5) * 5,
              1.4 + roll(a, 34) * 1.3,
              TREE.oak,
            )
          }
        else if (quarter === QUARTER.lawn)
          for (let a = 0; a < 4; a++)
            if (roll(a, 33) < 0.6)
              plant(
                8 + roll(a, 31) * (W - 16),
                8 + roll(a, 32) * (W - 16),
                3 + roll(a, 34) * 2.5,
                TREE.oak,
              )
        // Every other walk is an avenue, cypresses down both its sides.
        if (iv % 2 === 0)
          for (let du = 5; du < W; du += 11.25)
            for (const dv of [-3.6, 3.6]) plant(du, dv, 3, TREE.cypress)
      }
  })
  // A garden's walk round its edge is lined with cypresses.
  grounds.forEach((gr, k) => {
    if (gr.kind !== 'garden' || gr.of !== undefined) return
    const inset = grow(gr.ring, -5)
    for (let e = 0; e + 1 < inset.length; e++) {
      const [a, b] = [inset[e], inset[e + 1]]
      const L = Math.hypot(b[0] - a[0], b[1] - a[1])
      for (let t = 4; t < L - 4; t += 8) {
        const p: Pt = [a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L]
        if (!onGround(p, k) || !free(p, true)) continue
        trees.push({
          x: p[0],
          y: p[1],
          r: 3,
          kind: TREE.cypress,
          years: gr.years,
          ground: gr,
        })
      }
    }
  })
  return trees
}

// --- helpers ---------------------------------------------------------------------------------

function zoneWeights(fromWall: number) {
  const z = ZONES
  if (fromWall <= z[0].at) return z[0].weights
  for (let k = 0; k + 1 < z.length; k++)
    if (fromWall <= z[k + 1].at) {
      const t = (fromWall - z[k].at) / (z[k + 1].at - z[k].at)
      return z[k].weights.map((w, m) => lerp(w, z[k + 1].weights[m], t))
    }
  return z[z.length - 1].weights
}

function pick(weights: number[], r: number) {
  const sum = weights.reduce((s, w) => s + w, 0)
  let acc = 0
  for (let k = 0; k < weights.length; k++) {
    acc += weights[k] / sum
    if (r < acc) return CROPS[k]
  }
  return CROPS[CROPS.length - 1]
}

/** Smooth value noise in [0, 1], seeded. */
export function noise(x: number, y: number, seed: number) {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t))
  const a = lerp(hash(i, j, seed), hash(i + 1, j, seed), u)
  const b = lerp(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), u)
  return lerp(a, b, v)
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** −1…1 as a byte, 128 for 0. */
const signedByte = (v: number) => Math.round(128 + Math.max(-1, Math.min(1, v)) * 127)
const smooth01 = (t: number) => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}
const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0]

/** A hash of two integers and a salt to [0, 1). */
export function hash(a: number, b: number, salt: number) {
  let h =
    Math.imul(a | 0, 0x27d4eb2d) ^
    Math.imul(b | 0, 0x165667b1) ^
    Math.imul(salt, 0x9e3779b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function nearestSeg(segs: [Pt, Pt][], p: Pt) {
  let best = { d: Infinity, a: [0, 0] as Pt, b: [1, 0] as Pt, foot: p }
  for (const [a, b] of segs) {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const t = Math.max(
      0,
      Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
    )
    const foot: Pt = [a[0] + t * dx, a[1] + t * dy]
    const d = Math.hypot(foot[0] - p[0], foot[1] - p[1])
    if (d < best.d) best = { d, a, b, foot }
  }
  return best
}

function box(ring: Pt[]): [number, number, number, number] {
  const xs = ring.map((q) => q[0])
  const ys = ring.map((q) => q[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/** How far `p` is from a ring's edge, closed or not. */
export function distToRing([x, y]: Pt, ring: Pt[]) {
  let d = Infinity
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j]
    const [dx, dy] = [ring[i][0] - ax, ring[i][1] - ay]
    const t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)
    const k = Math.min(1, Math.max(0, t))
    d = Math.min(d, Math.hypot(ax + dx * k - x, ay + dy * k - y))
  }
  return d
}

function inRing([x, y]: Pt, ring: Pt[]) {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

/** A ring pushed out from its centre by `m` metres: enough for a monument's margin. */
function grow(ring: Pt[], m: number): Pt[] {
  const cx = ring.reduce((s, q) => s + q[0], 0) / ring.length
  const cy = ring.reduce((s, q) => s + q[1], 0) / ring.length
  return ring.map(([x, y]) => {
    const l = Math.hypot(x - cx, y - cy) || 1
    return [x + ((x - cx) / l) * m, y + ((y - cy) / l) * m]
  })
}

/** The texel a plane point falls in, or -1 off the grid. */
function texelAt(g: Grid, [x, y]: Pt) {
  const c = Math.floor((x - g.x0) / g.texel)
  const r = Math.floor((g.y1 - y) / g.texel)
  return c < 0 || r < 0 || c >= g.width || r >= g.height ? -1 : r * g.width + c
}

/** Calls `set` for each texel whose centre is inside a ring. */
function rasterise(g: Grid, ring: Pt[], set: (i: number) => void) {
  const [bx0, by0, bx1, by1] = box(ring)
  const c0 = Math.max(0, Math.floor((bx0 - g.x0) / g.texel))
  const c1 = Math.min(g.width - 1, Math.ceil((bx1 - g.x0) / g.texel))
  const r0 = Math.max(0, Math.floor((g.y1 - by1) / g.texel))
  const r1 = Math.min(g.height - 1, Math.ceil((g.y1 - by0) / g.texel))
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++)
      if (inRing([g.x0 + (c + 0.5) * g.texel, g.y1 - (r + 0.5) * g.texel], ring))
        set(r * g.width + c)
}

/** A two-pass chamfer distance transform in place: each value becomes the least over its neighbours plus the step. */
function chamfer(d: Float32Array, w: number, h: number, texel: number) {
  const [a, b] = [texel, texel * Math.SQRT2]
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      const i = r * w + c
      let v = d[i]
      if (c > 0) v = Math.min(v, d[i - 1] + a)
      if (r > 0) {
        v = Math.min(v, d[i - w] + a)
        if (c > 0) v = Math.min(v, d[i - w - 1] + b)
        if (c + 1 < w) v = Math.min(v, d[i - w + 1] + b)
      }
      d[i] = v
    }
  for (let r = h - 1; r >= 0; r--)
    for (let c = w - 1; c >= 0; c--) {
      const i = r * w + c
      let v = d[i]
      if (c + 1 < w) v = Math.min(v, d[i + 1] + a)
      if (r + 1 < h) {
        v = Math.min(v, d[i + w] + a)
        if (c + 1 < w) v = Math.min(v, d[i + w + 1] + b)
        if (c > 0) v = Math.min(v, d[i + w - 1] + b)
      }
      d[i] = v
    }
}
