/**
 * The generated city inside the Servian Wall (DESIGN.md §7.7): its streets, its blocks
 * and the lots round them. None of it is a claim about any building; it follows how
 * pre-modern cities are modelled and what Rome's fabric is known to have been like.
 *
 * 1. **Streets, in a hierarchy.** The recorded streets are kept. Main streets run from
 *    each gate to the Forum by the easiest way over the ground (a cheapest path that
 *    shuns slopes and prefers the recorded streets, after Emilien et al. 2012 and
 *    Galin et al. 2011), so they bend along the valleys and merge as they near the
 *    centre; where one runs along a recorded street, that street is the street. The
 *    local streets are grown off them, out from the Forum, one lane off another,
 *    following the contours and lining up with their neighbours (growth.ts). Blocks
 *    are what is left between: some 30–40 m by 55–80 m in the crowded valleys
 *    (Cosa, Pompeii), larger on the hills. Rome was "casually built upon … rather
 *    than regularly planned" (Livy 5.55), with "narrow, twisting lanes" (Tacitus,
 *    *Annals* 15.38).
 * 2. **Plots from the street to the middle.** Every cell of a block belongs to the
 *    street frontage nearest it, so a plot runs from its street to the middle of the
 *    block and the block is built solid (the straight-skeleton split of Vanegas et
 *    al. 2012, "Procedural Generation of Parcels in Urban Modeling", done cell by
 *    cell so any outline will do). A corner plot is one plot, fronting both streets,
 *    and belongs to the one that matters more (Conzen; Emilien et al. 2012). Along a
 *    street the plots come in series of one width. A shallow plot is built to its
 *    back; a deep one fills its front and leaves its back as yard, so the yards of
 *    plots back to back make one yard in the middle of the block, and a few large
 *    buildings stand round a court of their own (the Marble Plan's courtyard
 *    blocks), all built wall to wall.
 * 3. **Buildings, not lots.** A run of one to five neighbouring lots along a street
 *    is one building, as the blocks of flats on the Marble Plan take several shops'
 *    frontage: one height, one render, and one low roof along the street, hipped at
 *    the block's corners. Heights change smoothly across the city — a pattern some
 *    200 m across, a storey more on the main and recorded streets, a storey less on
 *    the ranges behind — and step a storey up or down only between buildings. A
 *    lone narrow deep one turns its gable to the street, a few have a flat terrace, and an atrium house's
 *    ranges fall inward to its court (the houses of Pompeii; the Marble Plan).
 * 4. **Areas.** Each hill and valley has a profile of its own (areas.ts): how high it
 *    stands, how much of it is open, how many great houses stand among its flats, as
 *    rich and poor stood side by side on the Marble Plan. A great house stands where
 *    excavation has found one (`houses`); near the river, warehouses on long lots.
 *
 * Everything is on a 2 m grid, and seeded, so every build is the same. The works
 * followed are catalogued in data/sources.yaml (vanegas-2012, emilien-2012,
 * galin-2011, weber-2009, chen-2008, courtat-2011, dylla-2009, forma-urbis-stanford,
 * reynolds-expedition, poehler-2017, pecs-cosa, livy, tacitus-ann, varro-ll,
 * cicero-agr, vitruvius).
 */
import type { CourseGate } from './servian.ts'
import type { StreetLine } from './streets.ts'
import { growStreets, type GrowthInput } from './growth.ts'
import type { Profile } from './areas.ts'

type Pt = [number, number]

export interface CityInput {
  circuit: Pt[]
  /** The wall's gates, and how a street leaves each. */
  gates: Pick<CourseGate, 'at' | 'out' | 'inner'>[]
  streets: StreetLine[]
  /** The Forum's square: where the main streets lead. */
  forum: Pt[]
  /** Other squares no house stands in: the Capitol's precinct. */
  squares: Pt[][]
  /** Excavated pieces of street (SITAR) on no recorded street, as short lines, for the generated streets to pass along. */
  pieces: Pt[][]
  /** Footprints of the monuments standing from before the window, which nothing crosses. */
  monuments: Pt[][]
  /** Of those, the ones no shop looks on: the city wall, the aqueducts. */
  blank?: Pt[][]
  /** The ground's height and slope, and whether a point is in the river. */
  at: (x: number, y: number) => number
  slopeAt: (x: number, y: number) => number
  wet: (x: number, y: number) => boolean
  /** How the city is built at a point (areas.ts). */
  profileAt: (p: Pt) => Profile
  /** Where excavation has found a house: a great house stands at each, or as near as one fits. */
  houses?: Pt[]
  /** Lanes laid first, which the others grow from as they do from the streets. */
  lanes?: Pt[][]
  /** The sharpest corner between two lanes, radians (growth.ts). */
  sharpest?: number
  /** Lanes that lie off their neighbours' lines (growth.ts), and corner plots cut to them. */
  askew?: GrowthInput['askew']
  /**
   * Chances of their own for the small baths and the work yards, so that the rest of
   * the city does not hang on them. Without it there are none.
   */
  extras?: () => number
  rand: () => number
}

/**
 * What a generated lot is: flats over shops, an atrium house, a warehouse, a suburban
 * house, or open ground walled round (the suburb's yards and gardens: a floor and a
 * low wall, not a building), or a building behind the street's, with no shops.
 * A great house is several: its street range (`house`), the parts behind it (`wing`),
 * the colonnaded walks of its garden (`walk`) and the garden's floor (`court`).
 * A small bath (`bath`) is one lot, its whole plot; the engine lays its rooms out on it.
 */
export const LOT_KIND = {
  flats: 0,
  house: 1,
  warehouse: 2,
  suburb: 3,
  yard: 4,
  garden: 5,
  back: 6,
  wing: 7,
  walk: 8,
  court: 9,
  hut: 10,
  bath: 11,
} as const

/**
 * How a lot is roofed: a ridge along the street (a row makes one long roof), a
 * ridge across it (the gable to the street, as on a narrow deep lot), a flat
 * terrace, a single slope falling to the back (an atrium's roof, falling to its
 * court), or a ridge along the street hipped at both ends, its left or its right,
 * where the building turns a corner or stands alone.
 */
export const ROOF = {
  along: 0,
  across: 1,
  flat: 2,
  lean: 3,
  hip: 4,
  hipLeft: 5,
  hipRight: 6,
} as const

export interface Lot {
  /** Front left, front right (on the street), back right, back left: counter-clockwise. */
  pts: [Pt, Pt, Pt, Pt]
  /** Wall height, metres. */
  h: number
  kind: number
  roof: number
  /** A seed shared by the lots of one building: its render and its roof's weathering. */
  tone: number
  /** The whole house this is a part of: it stands and goes with it, on one level. */
  whole?: Pt[]
  /** A part of a building that fronts its yard or court and not a street: no shops. */
  inner?: boolean
}

const CELL = 2
/** How far before a building's front its street may lie, metres. */
const FRONT_REACH_M = 9
/** Too steep to build on: rise over run. */
const MAX_SLOPE = 0.45
/** Clearance round the monuments, cells. */
const MONUMENT_CLEAR = 2
/**
 * Half-widths, metres: recorded roads and streets, the main streets, the local
 * streets, alleys and stairs. The main streets are 7 m wide, the lanes 3–4.4 m, a
 * flight of steps 2 m: Pompeii's streets run from some 9 m down to 2–4 m (Poehler
 * 2017), and no Roman city street was much wider than 10 m.
 */
export const HALF = { road: 4.5, street: 3.5, main: 3.5, local: [1.5, 2.2], alley: 1 }
/** Storey heights: a tall ground floor of shops, then upper floors. */
const GROUND_FLOOR = 3.8
/** The furthest a plot reaches in from its street, metres: less where it meets the plots opposite. */
const PLOT_MAX_M = 26
/**
 * An excavated house's plot (`houses`): how wide and deep, metres, tried from the
 * largest; the furthest it may stand from its find; and how much plot, m², is worth
 * a metre's distance from it.
 */
const EXCAVATED = {
  width: [20, 17, 14, 11],
  depth: [34, 30, 26, 22, 18, 14],
  reach: 30,
  near: 40,
}
/** The most the ground may rise or fall over a great house's plot, metres: its terrace's height. */
export const HOUSE_TERRACE_M = 4
/** The rise front to back over which a building is cut into steps, metres. */
const STEP_M = 2.2
/** Of the ground a step rises or falls, the share its storeys take up: the rest it is cut into the slope. */
const STEP_STOREYS = 0.6
/** A plot this deep or less, one or two rooms lit from the street, is built to its back, metres. */
const SOLID_TO_M = 17
/** How deep a building of flats on a deeper plot runs back from the street, metres; the rest is its yard. */
const FRONT_M: [number, number] = [12, 17]
/** The shallowest yard worth leaving behind a building, metres; less is built over. */
const YARD_MIN_M = 5
/** Of the runs of three deep plots or more, the share built as one building round a court. */
const COURTYARD = 0.3
/** How deep every plot of a courtyard building must be, metres. */
const COURTYARD_MIN_M = 20
/** A courtyard building's range on the street, and its court, front to back, metres. */
const RANGE_M: [number, number] = [9, 12]
const COURT_M: [number, number] = [6, 9]
/** The buildings behind the frontages, largest first: how wide, metres; and the smallest worth building. */
const INFILL_M = [11, 7, 4.5]
const INFILL_MIN_M2 = 16
/** Open ground inside a block smaller than this has no tree, m²: a light-well is not a garden. */
const TREE_YARD_M2 = 150
/** The atrium's opening, as a share of the atrium's width: a quarter to a third (Vitruvius 6.3.6). */
const OPENING = 0.32
/**
 * A great house's parts, metres: its range on the street, the least its side wings
 * are wide, its tablinum's range, the walks round its garden, and the least depth a
 * colonnaded garden takes.
 */
const DOMUS = { street: 5.2, wing: 3.2, tablinum: 5, walk: 2.8, garden: 9.5 }
/** How deep a house too small for an atrium runs back from its street, metres; the rest is its yard. */
const SMALL_HOUSE_M = 12
/** How deep a small house's plot must be for a wing behind its range, metres. */
const SMALL_HOUSE_L_M = 11
/**
 * Buildings are ranges, not solid blocks: of those on plots `SHAPED_MIN_M` deep or
 * more and not steep, this share is a range on the street, `RANGE_DEEP_M` front to
 * back, with wings or lean-tos behind it; the rest are one mass, if no
 * deeper than `SOLID_TO_M`.
 */
const SHAPED = 0.75
const SHAPED_MIN_M = 12
/** The most the ground may rise or fall over such a plot, metres; a steeper one's building steps with it. */
const SHAPED_RELIEF_M = 4.5
const RANGE_DEEP_M: [number, number] = [7, 10]
/** Of the buildings with wings, the share with one at each end, round a court. */
const TWO_WINGS = 0.35
/** The narrowest wing, a room and its walls, and the widest, lit from its court, metres. */
const WING_M: [number, number] = [4, 8]
/** The share of plots with no wing that have a lean-to on the back of their range, and how deep, metres. */
const LEAN_TO = 0.45
const LEAN_TO_M: [number, number] = [2.6, 4]
/** Of the buildings of three plots or more, the share raised a storey, or left one lower, over part of their length. */
const PART_RAISED = 0.35
/** A corner takes a plot of its own when it turns between 55° and 125°. */
const CORNER_COS = Math.cos((55 * Math.PI) / 180)
const FLOOR = 3.0
/** The wall height of a building of `n` storeys, metres. */
export const storeys = (n: number) => GROUND_FLOOR + (n - 1) * FLOOR
/** The tallest a block of flats stands: six storeys are under the 70 feet Augustus allowed (Strabo 5.3.7). */
const MAX_STOREYS = 6
/** The size of the pattern the city's heights follow, metres. */
const HEIGHT_PATTERN_M = 200
/**
 * How far one building, and so one roof, runs along a street, metres: most, those on a
 * main street, and the few big blocks (`share` of all). A guess, so that a street reads as many
 * buildings and not one.
 */
const ROOFLINE_M = {
  most: [12, 24] as [number, number],
  major: [15, 28] as [number, number],
  big: [28, 36] as [number, number],
  share: 0.12,
}
/** How much the storeys of one building may be taller than the least, over its whole height, metres. */
const EAVES_VARY_M = 0.8
/** The least step between the eaves of two buildings that touch, metres. */
const EAVES_STEP_M = 0.6

/** The wall height of the shops a bath stands behind, metres: one storey. */
const BATH_FRONT_M = 4.3
/**
 * The small public baths, run for profit, that "existed in Rome" before Agrippa's
 * (Kontokosta 2019, 48–50): fitted into the crowded blocks like any other building,
 * as the Marble Plan still shows them. Their plots are `width` along the street and
 * `depth` back from it, metres, on ground that rises no more than `relief`: about the size
 * of the Republican Baths at Pompeii, 30 by 24 m, or smaller. No two stand closer than
 * `apart`, and only a `share` of the plots that would do is taken. How many there were
 * is not known: Agrippa counted 170 in 33 BCE (Pliny, Natural History 36.121), which
 * may be offers of free bathing and not buildings (Fagan 1993), so there are far fewer.
 */
const BATH = {
  width: [16.5, 27] as [number, number],
  depth: [17, 25] as [number, number],
  relief: 1.8,
  apart: 210,
  share: 0.3,
}
/**
 * The work yards: the "large, irregular spaces … perhaps open to the sky, with small
 * shops in front" of the Marble Plan's Subura (Stanford Digital Forma Urbis, fragment
 * 10abcde). In `share` of the blocks one takes this much of the block (`takes`), at its
 * middle, the furthest from the streets. The plan is of about 203–211 CE, and both
 * figures are guesses.
 */
const WORK_YARD = { share: 0.3, takes: [0.12, 0.26] as [number, number] }

/** How many lots a building of flats takes along its street, drawn from these. */
const BUILDING_LOTS = [1, 2, 2, 2, 3, 3, 3, 4, 4, 5]
/** The shallowest building, metres front to back: a room and its walls. */
const MIN_DEPTH_M = 6
/**
 * A plot is at a corner if its side is this near it, metres; it leans no more than this for
 * each metre it is deep; and the other street runs straight along this much of its depth.
 */
const WEDGE = { near: 2.5, most: 0.9, along: 0.6 }
/** A building turns with its street through a bend up to 35°, but not round a corner. */
const BEND_COS = Math.cos((35 * Math.PI) / 180)

/** How high the few tall blocks of flats of an area stand, storeys (areas.ts `tall`). */
const TALL_STOREYS = 5

export function layCity(c: CityInput) {
  const rand = c.rand
  const pick = ([a, b]: [number, number]) => a + rand() * (b - a)

  // --- the grid -------------------------------------------------------------------------
  const xs = c.circuit.map((p) => p[0])
  const ys = c.circuit.map((p) => p[1])
  const x0 = Math.min(...xs) - 40
  const y0 = Math.min(...ys) - 40
  const nx = Math.ceil((Math.max(...xs) + 40 - x0) / CELL)
  const ny = Math.ceil((Math.max(...ys) + 40 - y0) / CELL)
  const N = nx * ny
  const cx = (i: number) => x0 + (i + 0.5) * CELL
  const cy = (j: number) => y0 + (j + 0.5) * CELL
  const cellOf = (p: Pt) => {
    const i = Math.floor((p[0] - x0) / CELL)
    const j = Math.floor((p[1] - y0) / CELL)
    return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i
  }

  const inside = new Uint8Array(N)
  fillRing(c.circuit, x0, y0, nx, ny, (k) => (inside[k] = 1))
  const monument = new Uint8Array(N)
  for (const r of c.monuments) fillRing(r, x0, y0, nx, ny, (k) => (monument[k] = 1))
  for (let pass = 0; pass < MONUMENT_CLEAR; pass++) dilate(monument, nx, ny)
  const square = new Uint8Array(N)
  for (const r of [c.forum, ...c.squares])
    if (r.length > 2) fillRing(r, x0, y0, nx, ny, (k) => (square[k] = 1))

  /** 0 nothing may stand, 1 a building may, 2 a street. */
  const st = new Uint8Array(N)
  const wet = new Uint8Array(N)
  const slope = new Float32Array(N)
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      if (!inside[k]) continue
      const [x, y] = [cx(i), cy(j)]
      wet[k] = c.wet(x, y) ? 1 : 0
      slope[k] = c.slopeAt(x, y)
      st[k] = wet[k] || monument[k] || square[k] || slope[k] > MAX_SLOPE ? 0 : 1
    }

  const paint = (line: Pt[], half: number, only?: (k: number) => boolean) => {
    for (let s = 0; s + 1 < line.length; s++) {
      const [a, b] = [line[s], line[s + 1]]
      const i0 = Math.floor((Math.min(a[0], b[0]) - half - x0) / CELL)
      const i1 = Math.ceil((Math.max(a[0], b[0]) + half - x0) / CELL)
      const j0 = Math.floor((Math.min(a[1], b[1]) - half - y0) / CELL)
      const j1 = Math.ceil((Math.max(a[1], b[1]) + half - y0) / CELL)
      for (let j = Math.max(0, j0); j <= Math.min(ny - 1, j1); j++)
        for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i1); i++) {
          const k = j * nx + i
          if (st[k] !== 1 || (only && !only(k))) continue
          if (segDist([cx(i), cy(j)], a, b) <= half) st[k] = 2
        }
    }
  }

  // --- 1. streets -------------------------------------------------------------------------
  for (const s of c.streets) paint(s.pts, s.road ? HALF.road : HALF.street)
  const mains = offRecorded(
    mainStreets(c, { x0, y0, nx, ny, inside, monument, wet, slope, square }),
    c.streets.map((s) => s.pts),
  )
  for (const m of mains) paint(m, HALF.main)

  const slopeOf = (p: Pt) => {
    const gx = (c.at(p[0] + 12, p[1]) - c.at(p[0] - 12, p[1])) / 24
    const gy = (c.at(p[0], p[1] + 12) - c.at(p[0], p[1] - 12)) / 24
    return Math.hypot(gx, gy)
  }

  // How tall the city stands: a smooth pattern over it, some 200 m across, so a
  // stretch of street is of a height and the change comes between stretches.
  const seed = Math.floor(rand() * 2 ** 31)
  const lattice = (i: number, j: number) => {
    let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) ^ seed
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1
  }
  const ease = (t: number) => t * t * (3 - 2 * t)
  const pattern = ([x, y]: Pt) => {
    const [fx, fy] = [x / HEIGHT_PATTERN_M, y / HEIGHT_PATTERN_M]
    const [i, j] = [Math.floor(fx), Math.floor(fy)]
    const [u, v] = [ease(fx - i), ease(fy - j)]
    const top = lattice(i, j) * (1 - u) + lattice(i + 1, j) * u
    const bottom = lattice(i, j + 1) * (1 - u) + lattice(i + 1, j + 1) * u
    return top * (1 - v) + bottom * v
  }
  /** Storeys at a point, before a building's own step: the area's range, by the pattern. */
  const storeysAt = (p: Pt, lo: number, hi: number) =>
    (lo + hi) / 2 + pattern(p) * ((hi - lo) / 2 + 0.5)

  // The recorded and main streets, which the generated ones grow from.
  const majors: [Pt, Pt][] = [...c.streets.map((s) => s.pts), ...mains].flatMap((l) =>
    l.slice(1).map((q, i) => [l[i], q] as [Pt, Pt]),
  )
  /** Whether a point fronts a main or recorded street. */
  const onMajor = (p: Pt) => majors.some((sg) => segDist(p, sg[0], sg[1]) < 6.5)

  // Local streets, grown out from them (growth.ts). A block's size is the area's,
  // varying smoothly over the city by a pattern of its own; on a slope the blocks
  // are shallower terraces.
  const blockAt = (p: Pt) => {
    const q = c.profileAt(p).block
    const t = (pattern([p[0] + 5000, p[1] - 3000]) + 1) / 2
    const terrace = slopeOf(p) > 0.08 ? 0.75 : 1
    return {
      depth: (q.depth[0] + (q.depth[1] - q.depth[0]) * t) * terrace,
      length: q.length[0] + (q.length[1] - q.length[0]) * (1 - t),
    }
  }
  const circle = c.forum
  const centre: Pt = [
    circle.reduce((s, q) => s + q[0], 0) / circle.length,
    circle.reduce((s, q) => s + q[1], 0) / circle.length,
  ]
  const lanes = growStreets({
    fixed: [...c.streets.map((s) => s.pts), ...mains, ...(c.lanes ?? [])],
    pieces: c.pieces,
    open: (p) => {
      const k = cellOf(p)
      return k >= 0 && inside[k] === 1 && st[k] !== 0
    },
    height: c.at,
    block: blockAt,
    centre,
    sharpest: c.sharpest,
    askew: c.askew,
    rand,
  })
  const locals: Pt[][] = [...(c.lanes ?? [])]
  for (const l of locals) paint(l, HALF.local[1])
  for (const l of lanes) {
    paint(l.pts, l.stair ? HALF.alley : pick(HALF.local as [number, number]))
    locals.push(l.pts)
  }

  // Blocks: what is left between the streets.
  const findBlocks = () => {
    const seen = new Uint8Array(N)
    const found: { cells: number[]; profile: Profile; slope: number }[] = []
    for (let k0 = 0; k0 < N; k0++) {
      if (st[k0] !== 1 || seen[k0]) continue
      const cells: number[] = [k0]
      seen[k0] = 1
      for (let h = 0; h < cells.length; h++) {
        const k = cells[h]
        const i = k % nx
        for (const q of [k - 1, k + 1, k - nx, k + nx]) {
          if (q < 0 || q >= N) continue
          if ((q === k - 1 && i === 0) || (q === k + 1 && i === nx - 1)) continue
          if (seen[q] || st[q] !== 1) continue
          seen[q] = 1
          cells.push(q)
        }
      }
      if (cells.length * CELL * CELL < 120) continue
      const shape = pca(cells, nx, cx, cy)
      found.push({ cells, profile: c.profileAt(shape.c), slope: slopeOf(shape.c) })
    }
    return found
  }
  let blocks = findBlocks()

  // A block the lanes left much longer than the area's is cut across its middle,
  // straight, from street to street — through a junction on one of its long sides
  // where there is one near, so the street crosses on.
  const ends = locals.flatMap((l) => [l[0], l[l.length - 1]])
  for (let round = 0; round < 2; round++) {
    let cut = false
    for (const b of blocks) {
      const shape = pca(b.cells, nx, cx, cy)
      if (shape.long < LONG_BLOCK * blockAt(shape.c).length || shape.short < 16) continue
      const across: Pt = [-shape.axis[1], shape.axis[0]]
      const alongOf = (p: Pt) =>
        (p[0] - shape.c[0]) * shape.axis[0] + (p[1] - shape.c[1]) * shape.axis[1]
      const acrossOf = (p: Pt) =>
        (p[0] - shape.c[0]) * across[0] + (p[1] - shape.c[1]) * across[1]
      let offset = (rand() - 0.5) * 0.2 * shape.long
      const aligned = ends
        .filter(
          (p) =>
            Math.abs(alongOf(p)) < shape.long * 0.25 &&
            Math.abs(Math.abs(acrossOf(p)) - shape.short / 2) < 10,
        )
        .sort((p, q) => Math.abs(alongOf(p)) - Math.abs(alongOf(q)))[0]
      if (aligned) offset = alongOf(aligned)
      const mid: Pt = [
        shape.c[0] + shape.axis[0] * offset,
        shape.c[1] + shape.axis[1] * offset,
      ]
      const reach = shape.short / 2 + 10
      const line: Pt[] = [
        [mid[0] - across[0] * reach, mid[1] - across[1] * reach],
        [mid[0] + across[0] * reach, mid[1] + across[1] * reach],
      ]
      const set = new Set(b.cells)
      paint(line, pick(HALF.local as [number, number]), (k) => set.has(k))
      locals.push(line)
      cut = true
    }
    if (!cut) break
    blocks = findBlocks()
  }

  /**
   * The buildings behind the frontages of a block: rooms, workshops and back ranges
   * crowded into its middle, as the Marble Plan draws them, till only the area's
   * share of the block is open. Each takes the largest rectangle that fits in the
   * ground left, square to the building nearest it, lower than the street's, and
   * keeps a light-well beside it, so the open ground ends as many small courts.
   */
  const infill = (cells: number[], built: Lot[], q: Profile, yard: number): Lot[] => {
    if (!built.length) return []
    const free = new Set(cells)
    const cover = (pts: Pt[], pad: number) => {
      const xs = pts.map((p) => p[0])
      const ys = pts.map((p) => p[1])
      const [i0, i1] = [Math.min(...xs) - pad, Math.max(...xs) + pad].map((v) =>
        Math.floor((v - x0) / CELL),
      )
      const [j0, j1] = [Math.min(...ys) - pad, Math.max(...ys) + pad].map((v) =>
        Math.floor((v - y0) / CELL),
      )
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const p: Pt = [cx(i), cy(j)]
          if (inRing(p, pts) || (pad > 0 && nearRing(p, pts, pad))) free.delete(j * nx + i)
        }
    }
    for (const l of built) cover(l.pts, 0)
    // The block's work yard, if it has one: the ground nearest its innermost point.
    if (yard) {
      let [heart, hd] = [-1, -1]
      const at = (k: number): Pt => [cx(k % nx), cy(Math.floor(k / nx))]
      for (const k of free) {
        const p = at(k)
        let d = Infinity
        for (const l of built)
          for (let i = 0; i < 4 && d > hd; i++)
            d = Math.min(d, segDist(p, l.pts[i], l.pts[(i + 1) % 4]))
        if (d > hd) [heart, hd] = [k, d]
      }
      if (heart >= 0) {
        const c0 = at(heart)
        const far = (k: number) => Math.hypot(at(k)[0] - c0[0], at(k)[1] - c0[1])
        const nearest = [...free].sort((a, b) => far(a) - far(b))
        for (const k of nearest.slice(0, Math.round(cells.length * yard))) free.delete(k)
      }
    }
    const target = cells.length * Math.max(0, q.open - yard)
    const out: Lot[] = []
    const all = [...built]
    const has = (p: Pt) => free.has(cellOf(p))
    // Seeds in a seeded order, the same each build.
    const seeds = [...free].sort((a, b) => a - b)
    for (let i = seeds.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[seeds[i], seeds[j]] = [seeds[j], seeds[i]]
    }
    let wells = 0
    for (const size of INFILL_M) {
      for (const k of seeds) {
        if (free.size + wells <= target) return out
        if (!free.has(k)) continue
        const p: Pt = [cx(k % nx), cy(Math.floor(k / nx))]
        let [host, hd]: [Lot, number] = [all[0], Infinity]
        for (const l of all) {
          const d = Math.min(
            ...l.pts.map((a, i) => segDist(p, a, l.pts[(i + 1) % l.pts.length])),
          )
          if (d < hd) [host, hd] = [l, d]
        }
        const [f0, f1] = host.pts
        const L = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]) || 1
        const u: Pt = [(f1[0] - f0[0]) / L, (f1[1] - f0[1]) / L]
        const v: Pt = [-u[1], u[0]]
        const P = (s: number, t: number): Pt => [
          p[0] + u[0] * s + v[0] * t,
          p[1] + u[1] * s + v[1] * t,
        ]
        // Grown out from the seed a metre at a time on each side while the ground is free.
        const box = [-1, 1, -1, 1]
        const clear = (side: number, at: number) => {
          const [a, z] = side < 2 ? [box[2], box[3]] : [box[0], box[1]]
          for (let w = a; w <= z; w += 1)
            if (!has(side < 2 ? P(at, w) : P(w, at))) return false
          return true
        }
        const max = size * (1 + rand() * 0.6)
        const open = [true, true, true, true]
        for (let step = 0; step < 24 && open.some(Boolean); step++)
          for (const side of [0, 1, 2, 3]) {
            if (!open[side]) continue
            const lo = side % 2 === 0
            const span = side < 2 ? box[1] - box[0] : box[3] - box[2]
            const at = box[side] + (lo ? -1 : 1)
            if (span >= (side < 2 ? max * 1.4 : max) || !clear(side, at)) open[side] = false
            else box[side] = at
          }
        const [w, d] = [box[1] - box[0], box[3] - box[2]]
        if (Math.min(w, d) < size * 0.6 || w * d < INFILL_MIN_M2) continue
        const pts: [Pt, Pt, Pt, Pt] = [
          P(box[0], box[2]),
          P(box[1], box[2]),
          P(box[1], box[3]),
          P(box[0], box[3]),
        ]
        if (!pts.every((a) => c.slopeAt(a[0], a[1]) < MAX_SLOPE)) continue
        const low = q.warehouses ? 1 : host.h > 9 ? 2 : 1
        const st = Math.max(1, low + (rand() < 0.35 ? 1 : 0))
        const r = rand()
        const lot: Lot = {
          pts,
          h: GROUND_FLOOR - 0.4 + (st - 1) * FLOOR + rand() * 0.4,
          kind: LOT_KIND.back,
          roof:
            Math.min(w, d) < 6.5 && r < 0.6
              ? ROOF.lean
              : w * d < 70 && r < 0.8 && r > 0.6
                ? ROOF.flat
                : ROOF.along,
          tone: rand(),
        }
        out.push(lot)
        all.push(lot)
        cover(pts, 0)
        // Its light-well: a strip on one side the next buildings keep off.
        const back = rand() < 0.5 ? box[3] + 1.5 : box[2] - 1.5
        for (let s = box[0]; s <= box[1]; s += 1) {
          const n = cellOf(P(s, back))
          if (free.delete(n)) wells++
        }
      }
    }
    return out
  }

  // --- 2–4. lots round each block ----------------------------------------------------------
  const lots: Lot[] = []
  const gardens: Pt[] = []
  /** The middles of the small baths. */
  const baths: Pt[] = []
  const blockMask = new Int32Array(N).fill(-1)
  blocks.forEach((b, n) => b.cells.forEach((k) => (blockMask[k] = n)))
  // Each excavated house to the block it lies in, or the nearest within reach.
  const sites = new Map<number, Pt[]>()
  /** The plot of each excavated house, or null where none fits within reach of its find. */
  const sited = new Map<Pt, Pt[] | null>()
  for (const p of c.houses ?? []) {
    sited.set(p, null)
    let [near, nd] = [-1, EXCAVATED.reach]
    const R = Math.ceil(EXCAVATED.reach / CELL)
    for (let dj = -R; dj <= R; dj++)
      for (let di = -R; di <= R; di++) {
        const d = Math.hypot(di, dj) * CELL
        const k = cellOf([p[0] + di * CELL, p[1] + dj * CELL])
        if (d < nd && k >= 0 && blockMask[k] >= 0) [near, nd] = [blockMask[k], d]
      }
    if (near >= 0) sites.set(near, [...(sites.get(near) ?? []), p])
  }
  for (const [n, b] of blocks.entries()) {
    const own = (k: number) => k >= 0 && blockMask[k] === n
    const q = b.profile
    const firstLot = lots.length
    /** A lone lot's roof: along the street, the gable to it on a narrow deep lot. */
    const loneRoof = (quad: [Pt, Pt, Pt, Pt]) => {
      const w = Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1])
      const d = Math.hypot(quad[3][0] - quad[0][0], quad[3][1] - quad[0][1])
      return w < d * 0.8 && rand() < 0.2 ? ROOF.across : ROOF.along
    }
    /** The rise and fall of the ground over a plot, metres. */
    const relief = (quad: [Pt, Pt, Pt, Pt]) => {
      const ground = quad.map((p) => c.at(p[0], p[1]))
      return Math.max(...ground) - Math.min(...ground)
    }
    /** Whether a building is laid out as ranges: a plot deep enough, and none too steep. */
    const rangeable = (run: StripLot[]) =>
      run.some((e) => depthOf(e.quad) >= SHAPED_MIN_M) &&
      run.every((e) => relief(e.quad) < SHAPED_RELIEF_M)
    /**
     * A building laid out as ranges on the plots of `run`: one range along the street
     * under one roof, its corners hipped; behind it a wing at one end or both, by the
     * side street where it has one, or lean-tos; the rest open to light the rooms, for
     * the block's back buildings to crowd into (`infill`). Part of a long one stands a
     * storey higher or lower, as buildings were added to piecemeal.
     */
    const shaped = (run: StripLot[], h: number, kind: number, tone: number) => {
      const out: Lot[] = []
      const n = run.length
      const add = (pts: [Pt, Pt, Pt, Pt], hh: number, roof: number, inner = false) =>
        out.push({ pts, h: hh, kind, roof, tone, inner })
      const end = (i: number) =>
        hipped(run[i].sides[0] && i === 0, run[i].sides[1] && i === n - 1)
      const deepest = Math.max(...run.map((e) => depthOf(e.quad)))
      if (deepest <= SOLID_TO_M && rand() > SHAPED) {
        run.forEach((e, i) => add(e.quad, h, end(i)))
        return out
      }
      const range = Math.min(pick(RANGE_DEEP_M), deepest - WING_M[0])
      // Which plots are raised or left low: some of the row from one of its ends.
      const heights = run.map(() => h)
      if (n >= 3 && rand() < PART_RAISED) {
        const step = h > GROUND_FLOOR + FLOOR * 1.5 && rand() < 0.5 ? -FLOOR : FLOOR
        const count = 1 + Math.floor(rand() * (n - 1))
        const tall = h + step < GROUND_FLOOR + (MAX_STOREYS - 1) * FLOOR + 0.5
        const left = rand() < 0.5
        if (tall) for (let i = 0; i < count; i++) heights[left ? i : n - 1 - i] += step
      }
      const both = rand() < TWO_WINGS && run.reduce((w, e) => w + widthOf(e.quad), 0) >= 14
      const right = run[n - 1].sides[1] || (!run[0].sides[0] && rand() < 0.5)
      const lower = rand() < 0.5 ? FLOOR : 0
      run.forEach((e, i) => {
        const w = widthOf(e.quad)
        const d = depthOf(e.quad)
        const at = within(e.quad)
        const hh = heights[i]
        add(truncate(e.quad, range), hh, end(i))
        // Too shallow for more than its range: what is left is the block's.
        if (d < range + LEAN_TO_M[0]) return
        const wings = [i === 0 && (both || !right), i === n - 1 && (both || right)]
        const wide = Math.min(
          pick(WING_M),
          w * (wings[0] && wings[1] ? 0.36 : n > 1 ? 1 : 0.55),
        )
        const wh = Math.max(GROUND_FLOOR, hh - lower)
        // Two roofs meet in a valley only on one level.
        const joined = wh === hh && relief(e.quad) < 0.8
        for (const side of [0, 1])
          if (wings[side])
            add(wingAt(at, w, range, d, side, wide / w, joined), wh, ROOF.across, true)
        if (!wings[0] && !wings[1] && rand() < LEAN_TO) {
          const to = Math.min(d, range + pick(LEAN_TO_M))
          const low = Math.max(
            3,
            Math.min(hh - FLOOR, GROUND_FLOOR + (rand() < 0.3 ? FLOOR : 0)),
          )
          add([at(0, range), at(1, range), at(1, to), at(0, to)], low, ROOF.lean)
        }
      })
      return out
    }
    /**
     * The plots of a strip, built. Runs of neighbouring flats along one street become
     * buildings, each of one height (the city's pattern, `storeysAt`), one render and
     * one roof (`shaped`), no longer than `ROOFLINE_M` and stepped from its neighbour's. A plot reaches to the middle of its block. Some long
     * buildings on deep plots stand round a closed court, as the blocks of flats round
     * their light-wells on the Marble Plan, and one on ground too steep for ranges is
     * one mass, stepped with it (`stepped`). On the Palatine's top (`yard`) a plot of
     * flats is built only 14 m deep, its back a yard. A house is laid out over its
     * plot by `greatHouse`.
     */
    /** A small bath's plot, from the lots of `strip` from the `i`th on, and how many it takes; or null. */
    const bathAt = (strip: StripLot[], i: number) => {
      const lots: StripLot[] = []
      let w = 0
      for (let k = i; k < strip.length && w < BATH.width[0]; k++) {
        const e = strip[k]
        const prev = lots[lots.length - 1]
        if (e.kind !== LOT_KIND.flats || e.corner || depthOf(e.quad) < BATH.depth[0])
          return null
        const [a, z] = [prev?.quad[1] ?? e.quad[0], e.quad[0]]
        if (prev && (prev.edge !== e.edge || Math.hypot(a[0] - z[0], a[1] - z[1]) > 0.5))
          return null
        lots.push(e)
        w += widthOf(e.quad)
      }
      if (w < BATH.width[0] || w > BATH.width[1]) return null
      const [first, last] = [lots[0].quad, lots[lots.length - 1].quad]
      const deep = Math.min(BATH.depth[1], ...lots.map((e) => depthOf(e.quad)))
      const plot = truncate([first[0], last[1], last[2], first[3]], deep)
      const p = centroid(plot)
      if (relief(plot) > BATH.relief) return null
      if (baths.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < BATH.apart)) return null
      return { plot, p, count: lots.length }
    }
    const build = (strip: StripLot[], yard: boolean) => {
      let run: StripLot[] = []
      let size = 0
      let limit = 0
      /** Where the last building ended on the street, and its height there. */
      let last: { at: Pt; h: number } | null = null
      const flush = () => {
        if (!run.length) return
        const front: Pt = [
          (run[0].quad[0][0] + run[run.length - 1].quad[1][0]) / 2,
          (run[0].quad[0][1] + run[run.length - 1].quad[1][1]) / 2,
        ]
        const [lo, hi] = q.storeys
        const major = onMajor(front)
        let st = Math.round(storeysAt(front, lo, hi) + (major ? 1 : 0))
        // Neighbours were built and raised at different times, so they differ in height.
        if (rand() < 0.45) st += rand() < 0.5 ? -1 : 1
        st = Math.max(1, Math.min(Math.min(MAX_STOREYS, hi + 1), st))
        if (q.tall && rand() < q.tall) st = Math.max(st, TALL_STOREYS)
        const bare = GROUND_FLOOR + (st - 1) * FLOOR
        let h = bare + rand() * EAVES_VARY_M
        const start = run[0].quad[0]
        const stop = run[run.length - 1].quad[1]
        // Two that touch never share an eaves line, which would read as one long roof.
        if (
          last &&
          Math.hypot(last.at[0] - start[0], last.at[1] - start[1]) < 0.5 &&
          Math.abs(h - last.h) < EAVES_STEP_M
        )
          h = last.h - EAVES_STEP_M >= bare ? last.h - EAVES_STEP_M : last.h + EAVES_STEP_M
        last = { at: stop, h }
        const tone = rand()
        const terrace = !major && run.length === 1 && rand() < 0.15
        // A large building of flats — three plots or more, all deep — may be built
        // round one court: its end plots are its wings, its middle ones a range on
        // the street, the court, and a range behind (the courtyard blocks of the
        // Marble Plan). Otherwise a deep plot's building fills its front, lit from the
        // street, and the back of the plot is its yard; the yards of plots back to back
        // make an open yard in the middle of the block.
        const courtyard =
          !yard &&
          run.length >= 3 &&
          run.every((e) => depthOf(e.quad) >= COURTYARD_MIN_M) &&
          rand() < COURTYARD
        const range = pick(RANGE_M)
        const court = pick(COURT_M)
        if (!yard && !courtyard && !terrace && rangeable(run)) {
          const built = shaped(run, h, LOT_KIND.flats, tone)
          lots.push(...built)
          // Its far end may have been raised or left low.
          const end = built.find((l) => l.pts[1][0] === stop[0] && l.pts[1][1] === stop[1])
          if (end) last.h = end.h
          run = []
          return
        }
        run.forEach((e, i) => {
          const roof = terrace
            ? ROOF.flat
            : run.length === 1 && !e.corner
              ? loneRoof(e.quad)
              : hipped(e.sides[0] && i === 0, e.sides[1] && i === run.length - 1)
          const flats = (pts: [Pt, Pt, Pt, Pt], hh = h, r = roof, inner = false) =>
            lots.push({ pts, h: hh, kind: LOT_KIND.flats, roof: r, tone, inner })
          if (yard) return flats(truncate(e.quad, 14))
          const d = depthOf(e.quad)
          if (courtyard) {
            const wing = i === 0 || i === run.length - 1
            if (d < range + court + MIN_DEPTH_M) return flats(e.quad)
            flats(truncate(e.quad, range))
            if (wing) {
              const at = within(e.quad)
              const w = widthOf(e.quad)
              const share = Math.min(1, pick(WING_M) / w)
              lots.push({
                pts: wingAt(at, w, range, range + court, i === 0 ? 0 : 1, share, true),
                h,
                kind: LOT_KIND.flats,
                roof: ROOF.across,
                tone,
                inner: true,
              })
            }
            flats(
              behind(e.quad, range + court),
              Math.max(GROUND_FLOOR, h - FLOOR),
              ROOF.along,
              true,
            )
            return
          }
          // One or two rooms deep is lit from the street: the plot is built to its back.
          if (e.corner || d <= SOLID_TO_M) return flats(e.quad)
          const front = Math.min(d, pick(FRONT_M))
          // A yard too shallow to use is built over.
          if (d - front < YARD_MIN_M) return flats(e.quad)
          flats(truncate(e.quad, front))
        })
        run = []
      }
      let skip = 0
      for (const [i, e] of strip.entries()) {
        if (skip-- > 0) continue
        skip = 0
        const bath = c.extras && !yard && !q.warehouses ? bathAt(strip, i) : null
        if (bath && c.extras!() < BATH.share) {
          flush()
          last = null
          baths.push(bath.p)
          const tone = c.extras!()
          lots.push({
            pts: bath.plot,
            h: BATH_FRONT_M,
            kind: LOT_KIND.bath,
            roof: ROOF.flat,
            tone,
            whole: bath.plot,
          })
          skip = bath.count - 1
          continue
        }
        if (e.kind !== LOT_KIND.flats) {
          flush()
          if (e.kind === LOT_KIND.house) {
            const house = greatHouse(e.quad, rand)
            lots.push(...house.lots)
            gardens.push(...house.trees)
          } else
            lots.push({
              pts: e.quad,
              h: 7.5 + rand() * 1.5,
              kind: e.kind,
              roof: ROOF.along,
              tone: rand(),
            })
          continue
        }
        // A building runs on round a gentle bend in the street, not round a corner,
        // and not across a gap where a lot was too small to build.
        const prev = run[run.length - 1]
        const bends =
          prev && prev.edge !== e.edge && prev.u[0] * e.u[0] + prev.u[1] * e.u[1] < BEND_COS
        const gap =
          prev &&
          Math.hypot(prev.quad[1][0] - e.quad[0][0], prev.quad[1][1] - e.quad[0][1]) > 0.5
        const long = run.reduce((w, l) => w + widthOf(l.quad), widthOf(e.quad)) > limit
        if (run.length && (bends || gap || long || run.length >= size)) flush()
        // Along a main street the buildings run longer.
        if (!run.length) {
          const major = onMajor(e.quad[0])
          size = BUILDING_LOTS[Math.floor(rand() * BUILDING_LOTS.length)] + (major ? 1 : 0)
          limit = pick(
            rand() < ROOFLINE_M.share
              ? ROOFLINE_M.big
              : major
                ? ROOFLINE_M.major
                : ROOFLINE_M.most,
          )
        }
        run.push(e)
      }
      flush()
    }
    // Plots come in series along a street, laid out together: a run of lots of one
    // width, now and then a double one, then another run (Conzen). Smaller houses
    // stand on some; by the river, warehouses on long ones.
    let series = 0
    let module = 0
    const next = () => {
      if (q.small && rand() < q.small)
        return {
          w: pick([11, 17]),
          kind: LOT_KIND.house,
        }
      if (q.warehouses) return { w: pick(q.frontage), kind: LOT_KIND.warehouse }
      if (series-- <= 0) {
        module = pick(q.frontage)
        series = 2 + Math.floor(rand() * 6)
      }
      return {
        w: module * (rand() < 0.15 ? 2 : 1) * (0.94 + rand() * 0.12),
        kind: LOT_KIND.flats,
      }
    }
    /** How much a street matters, for which of two a corner plot fronts. */
    const rank = (a: Pt, e: Pt) => {
      const L = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1
      const mid: Pt = [
        (a[0] + e[0]) / 2 + ((e[1] - a[1]) / L) * 4,
        (a[1] + e[1]) / 2 - ((e[0] - a[0]) / L) * 4,
      ]
      return onMajor(mid) ? 2 : 1
    }
    const rings = traceRings(b.cells, own, nx, x0, y0)
      .map((r) => simplifyRing(r, 3))
      .filter((r) => r.length >= 3 && Math.abs(polygonArea(r)) >= 100)
    const cellPts = b.cells.map((k): Pt => [cx(k % nx), cy(Math.floor(k / nx))])
    /** Whether a great house may take the plot: all of it in the block, on ground its terrace can level. */
    const fits = (quad: [Pt, Pt, Pt, Pt]) => {
      const [f0, f1, b1, b0] = quad
      const [w, d] = [depthOf([f1, b1, b0, f0]), depthOf(quad)]
      const [nu, nv] = [Math.ceil(w / CELL), Math.ceil(d / CELL)]
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          // Held a little inside the plot's edge, whose outline the block's cells only approximate.
          const u = Math.min(Math.max((i / nu) * w, 1), w - 1) / w
          const v = Math.min(Math.max((j / nv) * d, 1.5), d - 0.5) / d
          const x = f0[0] + (f1[0] - f0[0]) * u + (b0[0] - f0[0]) * v
          const y = f0[1] + (f1[1] - f0[1]) * u + (b0[1] - f0[1]) * v
          if (!own(cellOf([x, y]))) return false
        }
      const ground = quad.map((p) => c.at(p[0], p[1]))
      return Math.max(...ground) - Math.min(...ground) <= HOUSE_TERRACE_M
    }
    const plots = frontagePlots(cellPts, rings, (L) => splitFrontage(L, next), rank, {
      ...q.great,
      sites: sites.get(n) ?? [],
      found: (p, quad) => sited.set(p, quad),
      fits,
      rand,
      wedges: !!c.askew,
    })
    if (q.warehouses) for (const e of plots) if (e.corner) e.kind = LOT_KIND.warehouse
    build(plots, !!q.gardens)
    // The ground behind the frontages was built over too, but for its courts.
    // On the Palatine's top it stayed the great houses' gardens.
    if (!q.gardens) {
      const open = c.extras && c.extras() < WORK_YARD.share
      const [least, most] = WORK_YARD.takes
      const yard = open ? least + c.extras!() * (most - least) : 0
      lots.push(...infill(b.cells, lots.slice(firstLot), q, yard))
    }
    // What is left open is yard and garden. A tree stands only in open ground big
    // enough to be a yard, more in the gardens of the rich: a light-well is not a
    // garden, and the crowded quarters had little ground to plant.
    const built = lots.slice(firstLot)
    const covered = new Set<number>()
    for (const l of built) {
      const xs = l.pts.map((p) => p[0])
      const ys = l.pts.map((p) => p[1])
      const [i0, i1] = [
        Math.floor((Math.min(...xs) - x0) / CELL),
        Math.floor((Math.max(...xs) - x0) / CELL),
      ]
      const [j0, j1] = [
        Math.floor((Math.min(...ys) - y0) / CELL),
        Math.floor((Math.max(...ys) - y0) / CELL),
      ]
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++)
          if (inRing([cx(i), cy(j)], l.pts)) covered.add(j * nx + i)
    }
    const seen = new Set<number>()
    const planted: Pt[] = []
    for (const k0 of b.cells) {
      if (covered.has(k0) || seen.has(k0)) continue
      const yardCells = [k0]
      seen.add(k0)
      for (let h = 0; h < yardCells.length; h++) {
        const k = yardCells[h]
        for (const q of [k - 1, k + 1, k - nx, k + nx])
          if (own(q) && !covered.has(q) && !seen.has(q)) {
            seen.add(q)
            yardCells.push(q)
          }
      }
      if (yardCells.length * CELL * CELL < TREE_YARD_M2) continue
      for (let t = 0; t < yardCells.length / 8; t++) {
        const k = yardCells[Math.floor(rand() * yardCells.length)]
        const p: Pt = [cx(k % nx), cy(Math.floor(k / nx))]
        if (
          rand() > q.trees ||
          planted.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 9)
        )
          continue
        if (built.some((l) => nearRing(p, l.pts, 3))) continue
        planted.push(p)
      }
    }
    gardens.push(...planted)
  }

  // On a slope a building steps with the ground it stands on. Where the ground
  // rises more than STEP_M from a plot's street front to its back, its building is
  // cut front to back into two or three parts, each on its own ground: going up the
  // slope from the street, fewer storeys over each step; going down, more. Its shops
  // stay on its street front.
  const steppedLots = lots.flatMap((l) =>
    l.whole || l.kind === LOT_KIND.house || l.kind === LOT_KIND.back
      ? [l]
      : stepped(l, c.at),
  )
  lots.length = 0
  lots.push(...steppedLots)

  // A block's edge may lie along the wall, a cliff or the open country and not a street:
  // the buildings there front nothing, and have no shops.
  const looksOn = new Uint8Array(N)
  for (const r of c.monuments) fillRing(r, x0, y0, nx, ny, (k) => (looksOn[k] = 1))
  for (const r of c.blank ?? []) fillRing(r, x0, y0, nx, ny, (k) => (looksOn[k] = 0))
  for (let k = 0; k < N; k++) if (st[k] === 2 || square[k]) looksOn[k] = 1
  const frontsStreet = ([a, b]: Pt[]) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const n: Pt = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]
    for (const t of [0.2, 0.5, 0.8])
      for (let d = 1; d <= FRONT_REACH_M; d += CELL / 2) {
        const k = cellOf([
          a[0] + (b[0] - a[0]) * t + n[0] * d,
          a[1] + (b[1] - a[1]) * t + n[1] * d,
        ])
        if (k >= 0 && looksOn[k]) return true
      }
    return false
  }
  for (const l of lots)
    if (l.kind === LOT_KIND.flats && !l.inner && !frontsStreet(l.pts)) l.inner = true

  // The slopes too steep to build on are left to scrub and trees.
  const taken = new Set<number>()
  for (let k = 0; k < N; k++) {
    if (!inside[k] || monument[k] || square[k] || wet[k] || slope[k] <= MAX_SLOPE) continue
    if (rand() > 0.06) continue
    const [i, j] = [k % nx, Math.floor(k / nx)]
    const coarse = Math.floor(j / 4) * nx + Math.floor(i / 4)
    if (taken.has(coarse)) continue
    taken.add(coarse)
    gardens.push([cx(i), cy(j)])
  }

  return { lots, gardens, mains, locals, blocks: blocks.length, sited, baths }
}

// --- main streets ---------------------------------------------------------------------------

/**
 * From every gate to the Forum by the cheapest way over a 6 m grid: a step costs its
 * length, more on a slope, less along a recorded street; monuments and the river
 * cannot be crossed. One search from the Forum outward serves every gate, so the
 * streets merge as they near it, as roads into a city do.
 */
function mainStreets(
  c: CityInput,
  g: {
    x0: number
    y0: number
    nx: number
    ny: number
    inside: Uint8Array
    monument: Uint8Array
    wet: Uint8Array
    slope: Float32Array
    square: Uint8Array
  },
) {
  const S = 6
  const f = S / CELL
  const mx = Math.ceil(g.nx / f)
  const my = Math.ceil(g.ny / f)
  const M = mx * my
  const fine = (i: number, j: number) =>
    Math.min(g.ny - 1, Math.floor(j * f + f / 2)) * g.nx +
    Math.min(g.nx - 1, Math.floor(i * f + f / 2))
  const px = (i: number) => g.x0 + (i + 0.5) * S
  const py = (j: number) => g.y0 + (j + 0.5) * S
  const known = new Uint8Array(M)
  for (const s of c.streets)
    for (let n = 0; n + 1 < s.pts.length; n++) {
      const [a, b] = [s.pts[n], s.pts[n + 1]]
      const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)
      for (let t = 0; t <= steps; t++) {
        const i = Math.floor((a[0] + ((b[0] - a[0]) * t) / steps - g.x0) / S)
        const j = Math.floor((a[1] + ((b[1] - a[1]) * t) / steps - g.y0) / S)
        if (i >= 0 && j >= 0 && i < mx && j < my) known[j * mx + i] = 1
      }
    }
  const cost = new Float32Array(M)
  const source: number[] = []
  for (let j = 0; j < my; j++)
    for (let i = 0; i < mx; i++) {
      const k = j * mx + i
      const q = fine(i, j)
      if (!g.inside[q] || g.monument[q] || g.wet[q]) {
        cost[k] = Infinity
        continue
      }
      cost[k] = (1 + 40 * g.slope[q] ** 2) * (known[k] ? 0.35 : 1)
      if (g.square[q] && inRing([px(i), py(j)], c.forum)) source.push(k)
    }
  const dist = new Float32Array(M).fill(Infinity)
  const prev = new Int32Array(M).fill(-1)
  const heap = new Heap()
  for (const k of source) {
    dist[k] = 0
    heap.push(k, 0)
  }
  const steps = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ]
  while (heap.size) {
    const [k, d] = heap.pop()
    if (d > dist[k]) continue
    const i = k % mx
    const j = Math.floor(k / mx)
    for (const [di, dj, len] of steps) {
      const [a, b] = [i + di, j + dj]
      if (a < 0 || b < 0 || a >= mx || b >= my) continue
      const q = b * mx + a
      const nd = d + len * S * (cost[k] + cost[q]) * 0.5
      if (nd < dist[q]) {
        dist[q] = nd
        prev[q] = k
        heap.push(q, nd)
      }
    }
  }
  // From each gate, a little inside the wall, back along the cheapest way.
  const lines: Pt[][] = []
  for (const gate of c.gates) {
    // In through its court, then the nearest ground a street can take, whichever way it lies:
    // straight on may be through a building.
    let start = -1
    const [gi, gj] = [
      Math.floor((gate.inner[0] - g.x0) / S),
      Math.floor((gate.inner[1] - g.y0) / S),
    ]
    let least = Infinity
    for (let j = Math.max(0, gj - 10); j <= Math.min(my - 1, gj + 10); j++)
      for (let i = Math.max(0, gi - 10); i <= Math.min(mx - 1, gi + 10); i++) {
        const d = Math.hypot(i - gi, j - gj)
        if (d < least && Number.isFinite(dist[j * mx + i])) [start, least] = [j * mx + i, d]
      }
    if (start < 0) continue
    const path: Pt[] = [gate.at, gate.inner]
    for (let k = start; k >= 0 && dist[k] > 0; k = prev[k])
      path.push([px(k % mx), py(Math.floor(k / mx))])
    if (path.length < 3) continue
    lines.push(chaikin(simplifyLine(path, 5), 2))
  }
  return lines
}

/** A block longer than this many times its area's block length is cut across. */
const LONG_BLOCK = 1.7
/** A main street this near a recorded one is running along it, metres. */
const ALONG_RECORDED = 12
/** The shortest stretch of main street kept off the recorded ones, metres. */
const MIN_MAIN = 30
/**
 * How far a main street must go from the recorded ones, metres, between leaving one and
 * meeting one again: nearer, it only swings out round a corner and comes back.
 */
const SWING_M = 30
/** So does one more than this many times as long as the way between its ends. */
const HAIRPIN = 2

/**
 * The main streets where they are not the recorded streets over again: a main
 * street's way to the Forum often follows a recorded street a few metres off its
 * line, and there the recorded street is the street. What is left of it is joined
 * on to the recorded street it leaves or meets.
 */
function offRecorded(mains: Pt[][], recorded: Pt[][]): Pt[][] {
  const segs = recorded.flatMap((l) => l.slice(1).map((q, i) => [l[i], q] as [Pt, Pt]))
  const nearest = (p: Pt) => {
    let [best, bd]: [Pt, number] = [p, Infinity]
    for (const [a, b] of segs) {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.max(
        0,
        Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
      )
      const q: Pt = [a[0] + dx * t, a[1] + dy * t]
      const d = Math.hypot(q[0] - p[0], q[1] - p[1])
      if (d < bd) [best, bd] = [q, d]
    }
    return { at: best, d: bd }
  }
  const out: Pt[][] = []
  for (const line of mains) {
    // Resampled every 3 m, so a stretch along a recorded street is found wherever it starts.
    const pts: Pt[] = [line[0]]
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]]
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3))
      for (let k = 1; k <= n; k++)
        pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
    }
    let run: Pt[] = []
    let left = false
    const flush = (joinEnd: boolean) => {
      if (run.length > 1) {
        const joined = [...run]
        if (joinEnd) joined.push(nearest(run[run.length - 1]).at)
        const [a, b] = [joined[0], joined[joined.length - 1]]
        const len = joined
          .slice(1)
          .reduce((s, q, i) => s + Math.hypot(q[0] - joined[i][0], q[1] - joined[i][1]), 0)
        const swing =
          left &&
          joinEnd &&
          (run.every((q) => nearest(q).d < SWING_M) ||
            len > HAIRPIN * Math.hypot(b[0] - a[0], b[1] - a[1]))
        if (len >= MIN_MAIN && !swing) out.push(simplifyLine(joined, 1))
      }
      run = []
    }
    for (const p of pts) {
      const n = nearest(p)
      if (n.d < ALONG_RECORDED) {
        flush(true)
        continue
      }
      // Leaving a recorded street: start from it.
      if (!run.length) {
        left = p !== pts[0]
        if (left) run.push(n.at)
      }
      run.push(p)
    }
    flush(false)
  }
  return out
}

// --- lots -------------------------------------------------------------------------------------

/** A lot of a strip: its quad, its kind, the edge of the ring it fronts, and whether it turns a corner. */
type StripLot = {
  quad: [Pt, Pt, Pt, Pt]
  kind: number
  edge: number
  /** The direction of the edge it fronts. */
  u: Pt
  corner: boolean
  /** Whether its left and its right side stand on a street too. */
  sides: [boolean, boolean]
}
type Frontage = { t: number[]; kinds: number[] }

/**
 * The plots of a block, laid out from its streets. Every 2 m cell of the block
 * belongs to the street frontage nearest it, out to `PLOT_MAX_M`: so a plot runs
 * from its street to the middle of the block, where it meets the plots behind, and
 * the block is split between its streets as a straight skeleton splits it (Vanegas
 * et al. 2012), however ragged its outline. At a corner that turns between 55° and
 * 125° the corner plot is one and fronts both streets: it belongs to the street
 * `rank` puts higher, or the longer frontage, as a corner plot belongs to one
 * street (Conzen; the "corner conquest" of Emilien et al. 2012). Each frontage is
 * then cut into plots along it where `split` says, each as deep as its cells reach.
 * The `great` houses' plots come first, whole rectangles wherever one `fits` behind a
 * street, those at the excavated `sites` before the rest; the others take the frontage
 * between them.
 */
function frontagePlots(
  cells: Pt[],
  rings: Pt[][],
  split: (length: number) => Frontage | null,
  rank: (a: Pt, b: Pt) => number,
  great: {
    share?: number
    width?: [number, number]
    depth?: [number, number]
    sites: Pt[]
    found: (site: Pt, quad: Pt[]) => void
    fits: (quad: [Pt, Pt, Pt, Pt]) => boolean
    rand: () => number
    /** The plot at a slanting corner has its side along the other street, and is a wedge. */
    wedges?: boolean
  },
): StripLot[] {
  type Edge = { a: Pt; b: Pt; L: number; u: Pt; nrm: Pt }
  const edges: Edge[] = []
  /** Each ring's edges, by index into `edges`. */
  const ringEdges: number[][] = []
  for (const r of rings) {
    const ids: number[] = []
    for (let i = 0; i < r.length; i++) {
      const [a, b] = [r[i], r[(i + 1) % r.length]]
      const L = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (L < 0.5) continue
      const u: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
      ids.push(edges.length)
      edges.push({ a, b, L, u, nrm: [-u[1], u[0]] })
    }
    ringEdges.push(ids)
  }
  const coords = (c: Pt, e: Edge) => {
    const [dx, dy] = [c[0] - e.a[0], c[1] - e.a[1]]
    return { t: dx * e.u[0] + dy * e.u[1], d: dx * e.nrm[0] + dy * e.nrm[1] }
  }
  // Each cell to its nearest frontage.
  const owner = new Int32Array(cells.length).fill(-1)
  const T = new Float32Array(cells.length)
  const Dp = new Float32Array(cells.length)
  cells.forEach((c, i) => {
    let bd = PLOT_MAX_M
    for (const [k, e] of edges.entries()) {
      const { t, d } = coords(c, e)
      if (d < -1) continue
      const tc = Math.max(0, Math.min(e.L, t))
      const dist = Math.hypot(c[0] - (e.a[0] + e.u[0] * tc), c[1] - (e.a[1] + e.u[1] * tc))
      if (dist < bd) [bd, owner[i], T[i], Dp[i]] = [dist, k, tc, Math.max(0, d)]
    }
  })
  // Corners: the corner plot to the street that owns it.
  for (const ids of ringEdges)
    for (let j = 0; j < ids.length; j++) {
      const [k0, k1] = [ids[(j - 1 + ids.length) % ids.length], ids[j]]
      const [e0, e1] = [edges[k0], edges[k1]]
      const turn = e0.u[0] * e1.u[1] - e0.u[1] * e1.u[0]
      const cos = -(e0.u[0] * e1.u[0] + e0.u[1] * e1.u[1])
      if (turn < 0.05 || Math.abs(cos) >= CORNER_COS) continue
      const [r0, r1] = [rank(e0.a, e0.b), rank(e1.a, e1.b)]
      const dom = r0 !== r1 ? (r0 > r1 ? k0 : k1) : e0.L >= e1.L ? k0 : k1
      const other = dom === k0 ? k1 : k0
      // How deep the owning street's plots run: the corner plot is as wide along the
      // other street.
      const depths: number[] = []
      owner.forEach((o, i) => o === dom && depths.push(Dp[i]))
      if (!depths.length) continue
      depths.sort((x, y) => x - y)
      const reach = depths[Math.floor(depths.length * 0.9)] + CELL / 2
      const E = edges[dom]
      cells.forEach((c, i) => {
        if (owner[i] !== other) return
        const along = other === k1 ? T[i] : edges[other].L - T[i]
        if (along >= reach) return
        const { t, d } = coords(c, E)
        if (d < 0) return
        owner[i] = dom
        T[i] = Math.max(0, Math.min(E.L, t))
        Dp[i] = d
      })
    }
  /** The plot from `ta` to `tb` along a street, `dA` and `dB` deep at its two sides. */
  const plot = (e: Edge, ta: number, tb: number, dA: number, dB = dA) => {
    const P = (t: number, d: number): Pt => [
      e.a[0] + e.u[0] * t + e.nrm[0] * d,
      e.a[1] + e.u[1] * t + e.nrm[1] * d,
    ]
    return [P(ta, 0), P(tb, 0), P(tb, dB), P(ta, dA)] as [Pt, Pt, Pt, Pt]
  }
  const houses: (StripLot & { t: [number, number] })[] = []
  for (const p of great.sites) {
    let best: { k: number; t: [number, number]; quad: [Pt, Pt, Pt, Pt] } | null = null
    let most = -Infinity
    for (const [k, e] of edges.entries())
      for (const w of EXCAVATED.width)
        for (let t = 0; t + w <= e.L + 0.5; t += CELL)
          for (const d of EXCAVATED.depth) {
            const quad = plot(e, t, t + w, d)
            const away = inRing(p, quad)
              ? 0
              : Math.min(...quad.map((a, i) => segDist(p, a, quad[(i + 1) % 4])))
            const worth = w * d - away * EXCAVATED.near
            if (away > EXCAVATED.reach || worth <= most) continue
            if (!great.fits(quad) || houses.some((o) => overlaps(o.quad, quad))) continue
            ;[best, most] = [{ k, t: [t, t + w], quad }, worth]
          }
    if (!best) continue
    great.found(p, best.quad)
    houses.push({
      quad: best.quad,
      kind: LOT_KIND.house,
      edge: best.k,
      u: edges[best.k].u,
      corner: false,
      sides: [false, false],
      t: best.t,
    })
  }
  if (great.share && great.width && great.depth) {
    const { share, width, depth, fits, rand } = great as Required<typeof great>
    const span = ([a, b]: [number, number]) => a + rand() * (b - a)
    // The longest streets first, where a row of houses can stand side by side.
    const order = edges.map((_, k) => k).sort((a, b) => edges[b].L - edges[a].L)
    for (const k of order) {
      const e = edges[k]
      for (let t = 0; t + width[0] <= e.L + 0.5;) {
        const w = Math.min(span(width), Math.max(width[0], e.L - t))
        let quad: [Pt, Pt, Pt, Pt] | null = null
        for (
          let d = span([(depth[0] + depth[1]) / 2, depth[1]]);
          d >= depth[0];
          d -= CELL
        ) {
          const q = plot(e, t, t + w, d)
          if (!fits(q) || houses.some((o) => overlaps(o.quad, q))) continue
          quad = q
          break
        }
        if (quad && rand() < share) {
          houses.push({
            quad,
            kind: LOT_KIND.house,
            edge: k,
            u: e.u,
            corner: false,
            sides: [false, false],
            t: [t, t + w],
          })
          t += w
        } else t += quad ? w : CELL
      }
    }
  }
  const out: StripLot[] = []
  /** Whether the street runs on round the join of two edges, with no more than a gentle bend. */
  const gentle = (a: number, b: number) => {
    const [u, v] = [edges[a].u, edges[b].u]
    return u[0] * v[0] + u[1] * v[1] > BEND_COS && u[0] * v[1] - u[1] * v[0] > -0.05
  }
  /** Turns one side of a plot, at its street's start (0) or end (1), to lie along the street round the corner. */
  const lean = (quad: [Pt, Pt, Pt, Pt], end: 0 | 1, e: Edge, o: Edge, deep: number) => {
    const away: Pt = end ? o.u : [-o.u[0], -o.u[1]]
    const into = away[0] * e.nrm[0] + away[1] * e.nrm[1]
    const by = (away[0] * e.u[0] + away[1] * e.u[1]) / into
    if (into < 0.3 || Math.abs(by) > WEDGE.most || o.L < deep * WEDGE.along) return
    const back = quad[end ? 2 : 3]
    quad[end ? 2 : 3] = [back[0] + e.u[0] * by * deep, back[1] + e.u[1] * by * deep]
  }
  for (const ids of ringEdges)
    for (const [j, k] of ids.entries()) {
      const e = edges[k]
      const mine: number[] = []
      owner.forEach((o, i) => o === k && mine.push(i))
      if (!mine.length) continue
      // Round a gentle bend the plots run on to the bend, so the row does not break
      // where the street's outline turns.
      const [prev, nxt] = [
        ids[(j - 1 + ids.length) % ids.length],
        ids[(j + 1) % ids.length],
      ]
      const t0 = gentle(prev, k)
        ? 0
        : Math.max(0, Math.min(...mine.map((i) => T[i])) - CELL / 2)
      const t1 = gentle(k, nxt)
        ? e.L
        : Math.min(e.L, Math.max(...mine.map((i) => T[i])) + CELL / 2)
      // The frontage the great houses leave, cut into plots.
      const free: [number, number][] = []
      let from = t0
      for (const h of houses.filter((h) => h.edge === k).sort((p, q) => p.t[0] - q.t[0])) {
        free.push([from, h.t[0]])
        from = Math.max(from, h.t[1])
      }
      free.push([from, t1])
      for (const [s0, s1] of free) {
        if (s1 - s0 < 4) continue
        const f = split(s1 - s0)
        if (!f) continue
        const ts = f.t.map((v) => s0 + v)
        const count = ts.length - 1
        for (let n = 0; n < count; n++) {
          const [ta, tb] = [ts[n], ts[n + 1]]
          const inLot = mine.filter((i) => T[i] >= ta - 0.01 && T[i] <= tb + 0.01)
          if (!inLot.length) continue
          const deepest = (near: (t: number) => boolean) => {
            const d = inLot.filter((i) => near(T[i])).map((i) => Dp[i])
            return (
              (d.length ? Math.max(...d) : Math.max(...inLot.map((i) => Dp[i]))) + CELL / 2
            )
          }
          const dA = deepest((t) => t <= ta + 2.5)
          const dB = deepest((t) => t >= tb - 2.5)
          const quad = plot(e, ta, tb, dA, dB)
          if (great.wedges) {
            if (n === 0 && ta < WEDGE.near) lean(quad, 0, e, edges[prev], dA)
            if (n === count - 1 && tb > e.L - WEDGE.near) lean(quad, 1, e, edges[nxt], dB)
          }
          if (polygonArea(quad) < 12 || !convex(quad) || slender(quad)) continue
          // Nothing thinner than a room and a wall: a plot squeezed by a narrow block is
          // left as yard rather than built as a skinny range.
          if (depthOf(quad) < MIN_DEPTH_M) continue
          const first = n === 0 && ts[0] === t0
          const last = n === count - 1 && ts[count] > t1 - 0.01
          out.push({
            quad,
            kind: f.kinds[n],
            edge: k,
            u: e.u,
            corner: first || last,
            sides: [first, last],
          })
        }
      }
    }
  // Where plots meet in the middle of the block or cross at a cramped corner, the
  // one laid first keeps the ground and the other is cut back from its street's
  // side until it clears; one that cannot keep a room's depth is yard.
  const kept: StripLot[] = [...houses]
  for (const e of out) {
    let quad = e.quad
    for (let k = 0.95; kept.some((o) => overlaps(o.quad, quad)); k -= 0.05) {
      quad = truncate(e.quad, depthOf(e.quad) * k)
      if (depthOf(quad) < MIN_DEPTH_M) {
        quad = null as never
        break
      }
    }
    if (quad) kept.push({ ...e, quad })
  }
  return kept
}

/** Whether two convex lots overlap by more than a wall's thickness (separating axes). */
export function overlaps(a: Pt[], b: Pt[]) {
  const shrink = (q: Pt[]) => {
    const c = centroid(q)
    return q.map((p) => {
      const d = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1
      const k = Math.max(0, (d - 0.6) / d)
      return [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k] as Pt
    })
  }
  const [p, q] = [shrink(a), shrink(b)]
  for (const poly of [p, q])
    for (let i = 0; i < poly.length; i++) {
      const [u, v] = [poly[i], poly[(i + 1) % poly.length]]
      const ax: Pt = [-(v[1] - u[1]), v[0] - u[0]]
      const proj = (r: Pt[]) => r.map((w) => w[0] * ax[0] + w[1] * ax[1])
      const [pa, pb] = [proj(p), proj(q)]
      if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa))
        return false
    }
  return true
}

/**
 * Cuts a strip `L` long into lots of the widths `next` draws; the last takes what
 * is left when that is less than half a lot, or 4 m, the narrowest shop.
 */
function splitFrontage(L: number, next: () => { w: number; kind: number }): Frontage {
  const t = [0]
  const kinds: number[] = []
  let pos = 0
  while (pos < L) {
    const { w, kind } = next()
    let end = pos + w
    if (L - end < Math.max(4, w * 0.5)) end = L
    t.push(end)
    kinds.push(kind)
    pos = end
  }
  return { t, kinds }
}

/**
 * A great house on its plot, as the houses of Pompeii are laid out: a range of two
 * storeys on the street, with shops either side of the door; behind it the atrium, a
 * hall roofed and falling inward to the opening over its pool, between lower wings of
 * rooms; the range of the tablinum across its back; and, where the plot is deep
 * enough, a garden with a colonnaded walk on three sides. The atrium is up to half
 * as long again as it is wide, and its opening a third of its width (Vitruvius
 * 6.3.3–6). A shallower plot has a small garden, or none; one too small for an
 * atrium is one house under one roof, a yard behind. Which rooms stood where is generated.
 */
function greatHouse(quad: [Pt, Pt, Pt, Pt], rand: () => number) {
  const tone = rand()
  const W = widthOf(quad)
  const D = depthOf(quad)
  const P = within(quad)
  const lots: Lot[] = []
  const trees: Pt[] = []
  const add = (pts: [Pt, Pt, Pt, Pt], h: number, kind: number, roof: number) =>
    lots.push({ pts, h, kind, roof, tone, whole: quad })
  if (W < 14 || D < 16) {
    if (W >= 9 && D >= SMALL_HOUSE_L_M) {
      // A range on the street and a lower wing behind it, round a small court.
      const [side, wing] = [rand() < 0.5 ? 0 : 1, Math.max(WING_M[0], W * 0.42)]
      const back = Math.min(D, SMALL_HOUSE_M + YARD_MIN_M)
      add(truncate(quad, 6.5), GROUND_FLOOR + FLOOR, LOT_KIND.house, ROOF.along)
      const pts = wingAt(P, W, 6.5, back, side, wing / W, false)
      add(pts, GROUND_FLOOR, LOT_KIND.house, ROOF.across)
      return { lots, trees }
    }
    const built = D > SMALL_HOUSE_M + YARD_MIN_M ? truncate(quad, SMALL_HOUSE_M) : quad
    add(built, GROUND_FLOOR + FLOOR, LOT_KIND.house, ROOF.along)
    return { lots, trees }
  }
  const box = (s0: number, s1: number, t0: number, t1: number): [Pt, Pt, Pt, Pt] => [
    P(s0, t0),
    P(s1, t0),
    P(s1, t1),
    P(s0, t1),
  ]
  /** The same box with its front on its `n`th side: where a single slope is highest. */
  const turned = (q: [Pt, Pt, Pt, Pt], n: number) =>
    [0, 1, 2, 3].map((i) => q[(i + n) % 4]) as [Pt, Pt, Pt, Pt]
  const wing = Math.max(DOMUS.wing, W * 0.2)
  const a = wing / W
  const hall = W - 2 * wing
  const ends = DOMUS.street + DOMUS.tablinum
  // The atrium takes its full length unless that would cost the house its garden.
  const spare = D - ends
  const garden = spare - hall >= DOMUS.garden
  const long = garden
    ? Math.min(hall * 1.5, spare - DOMUS.garden)
    : spare - hall * 1.5 >= 4
      ? hall * 1.5
      : spare
  const t1 = DOMUS.street
  const t2 = t1 + long
  const t3 = t2 + DOMUS.tablinum

  add(box(0, 1, 0, t1), GROUND_FLOOR + FLOOR, LOT_KIND.house, ROOF.along)
  add(turned(box(0, a, t1, t2), 1), 3.9, LOT_KIND.wing, ROOF.lean)
  add(turned(box(1 - a, 1, t1, t2), 3), 3.9, LOT_KIND.wing, ROOF.lean)
  // The hall's roof: four slopes from its walls down to the opening in the middle.
  const outer = box(a, 1 - a, t1, t2)
  // All four run as far in, so they meet along the hall's valleys.
  const run = (hall * (1 - OPENING)) / 2
  const inner = box(a + run / W, 1 - a - run / W, t1 + run, t2 - run)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    add([outer[i], outer[j], inner[j], inner[i]], 4.9, LOT_KIND.wing, ROOF.lean)
  }
  // The tablinum's range, sometimes with dining rooms over it.
  const upper = rand() < 0.35 ? FLOOR : 1.6
  add(box(0, 1, t2, t3), GROUND_FLOOR + upper, LOT_KIND.wing, ROOF.along)

  if (garden) {
    const [w, t4] = [DOMUS.walk / W, D - DOMUS.walk]
    // Mitred at the corners, so their outer walls close round the garden.
    const walk = (...q: [Pt, Pt, Pt, Pt]) => add(q, 3, LOT_KIND.walk, ROOF.lean)
    walk(P(0, D), P(0, t3), P(w, t3), P(w, t4))
    walk(P(1, t3), P(1, D), P(1 - w, t4), P(1 - w, t3))
    walk(P(1, D), P(0, D), P(w, t4), P(1 - w, t4))
    add(box(w, 1 - w, t3, t4), 0.3, LOT_KIND.court, ROOF.flat)
    trees.push(P(0.33, t3 + (t4 - t3) * 0.6))
    if (W > 21) trees.push(P(0.68, t3 + (t4 - t3) * 0.45))
  } else if (D - t3 > 3) {
    add(box(0, 1, t3, D), 0.3, LOT_KIND.court, ROOF.flat)
    trees.push(P(0.3 + rand() * 0.4, (t3 + D) / 2))
  }
  return { lots, trees }
}

/**
 * A building cut into steps up or down its slope (`STEP_M`): at most three, each
 * with the storeys the fall of the ground gives or takes, in whole storeys. A step
 * behind the first has its front on its back edge, over its yard and not the roof
 * below, and so no shops (`inner`).
 */
function stepped(l: Lot, at: (x: number, y: number) => number): Lot[] {
  const [f0, f1, b1, b0] = l.pts
  const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const front = at(...mid(f0, f1))
  const rise = at(...mid(b0, b1)) - front
  const k = Math.min(3, Math.ceil(Math.abs(rise) / STEP_M))
  if (k < 2) return [l]
  const lerp = (a: Pt, b: Pt, t: number): Pt => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ]
  const storeys = Math.round((l.h - GROUND_FLOOR) / FLOOR)
  const noise = l.h - GROUND_FLOOR - storeys * FLOOR
  const out: Lot[] = []
  for (let j = 0; j < k; j++) {
    const [t0, t1] = [j / k, (j + 1) / k]
    const band: [Pt, Pt, Pt, Pt] = [
      lerp(f0, b0, t0),
      lerp(f1, b1, t0),
      lerp(f1, b1, t1),
      lerp(f0, b0, t1),
    ]
    const ground = at(...centroid(band))
    const n = Math.max(
      0,
      Math.min(
        storeys + 2,
        Math.round(storeys - ((ground - front) * STEP_STOREYS) / FLOOR),
      ),
    )
    const pts: [Pt, Pt, Pt, Pt] = j === 0 ? band : [band[2], band[3], band[0], band[1]]
    out.push({ ...l, pts, h: GROUND_FLOOR + n * FLOOR + noise, inner: l.inner || j > 0 })
  }
  return out
}

/** A lot quad's width, metres: the lesser of its front and its back. */
function widthOf(q: [Pt, Pt, Pt, Pt]) {
  const len = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1])
  return Math.min(len(q[0], q[1]), len(q[3], q[2]))
}

/** Points in a plot: `s` of the way across it, `t` metres in from its street. */
function within(quad: [Pt, Pt, Pt, Pt]) {
  const D = depthOf(quad)
  return (s: number, t: number): Pt => {
    const side = (f: Pt, b: Pt): Pt => {
      const k = Math.min(1, t / D)
      return [f[0] + (b[0] - f[0]) * k, f[1] + (b[1] - f[1]) * k]
    }
    const [l, r] = [side(quad[0], quad[3]), side(quad[1], quad[2])]
    return [l[0] + (r[0] - l[0]) * s, l[1] + (r[1] - l[1]) * s]
  }
}

/** The roof of a range along the street, hipped at the ends that stand free. */
function hipped(left: boolean, right: boolean) {
  return left && right ? ROOF.hip : left ? ROOF.hipLeft : right ? ROOF.hipRight : ROOF.along
}

/**
 * A wing behind a range, `t0` to `t1` metres from the street, on the plot's left
 * (`side` 0) or right, taking `share` of its width. One as high as the range runs on
 * into it (`joined`) by half its own width, where two roofs of one pitch meet in a
 * valley. Its outer wall stands a hand inside the range's, so the two are not one plane.
 */
function wingAt(
  at: (s: number, t: number) => Pt,
  width: number,
  t0: number,
  t1: number,
  side: number,
  share: number,
  joined: boolean,
): [Pt, Pt, Pt, Pt] {
  const inset = 0.08 / width
  const [a, b] = side === 0 ? [inset, share] : [1 - share, 1 - inset]
  const from = joined ? t0 - Math.min((share * width) / 2, t0 / 2) : t0
  return [at(a, from), at(b, from), at(b, t1), at(a, t1)]
}

/** How deep a lot quad is: the nearer of its back corners to the line of its front. */
function depthOf(q: [Pt, Pt, Pt, Pt]) {
  const L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) || 1
  const n: Pt = [-(q[1][1] - q[0][1]) / L, (q[1][0] - q[0][0]) / L]
  const d = (p: Pt) => Math.abs((p[0] - q[0][0]) * n[0] + (p[1] - q[0][1]) * n[1])
  return Math.min(d(q[2]), d(q[3]))
}

/** What lies behind the front `d` metres of a lot quad, measured along its sides. */
function behind(q: [Pt, Pt, Pt, Pt], d: number): [Pt, Pt, Pt, Pt] {
  const cut = (f: Pt, b: Pt): Pt => {
    const l = Math.hypot(b[0] - f[0], b[1] - f[1])
    const k = Math.min(1, d / l)
    return [f[0] + (b[0] - f[0]) * k, f[1] + (b[1] - f[1]) * k]
  }
  return [cut(q[0], q[3]), cut(q[1], q[2]), q[2], q[3]]
}

function centroid(q: Pt[]): Pt {
  return [
    q.reduce((s, p) => s + p[0], 0) / q.length,
    q.reduce((s, p) => s + p[1], 0) / q.length,
  ]
}

/** The front `d` metres of a lot quad. */
function truncate(q: [Pt, Pt, Pt, Pt], d: number): [Pt, Pt, Pt, Pt] {
  const cut = (f: Pt, b: Pt): Pt => {
    const l = Math.hypot(b[0] - f[0], b[1] - f[1])
    const k = Math.min(1, d / l)
    return [f[0] + (b[0] - f[0]) * k, f[1] + (b[1] - f[1]) * k]
  }
  return [q[0], q[1], cut(q[1], q[2]), cut(q[0], q[3])]
}

// --- raster helpers ---------------------------------------------------------------------------

/** Calls `set` with every cell whose centre is inside the ring (even-odd). */
function fillRing(
  ring: Pt[],
  x0: number,
  y0: number,
  nx: number,
  ny: number,
  set: (k: number) => void,
) {
  const ys = ring.map((p) => p[1])
  const j0 = Math.max(0, Math.floor((Math.min(...ys) - y0) / CELL))
  const j1 = Math.min(ny - 1, Math.ceil((Math.max(...ys) - y0) / CELL))
  for (let j = j0; j <= j1; j++) {
    const y = y0 + (j + 0.5) * CELL
    const hits: number[] = []
    for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
      const [p, q] = [ring[a], ring[b]]
      if (p[1] > y !== q[1] > y)
        hits.push(p[0] + ((y - p[1]) * (q[0] - p[0])) / (q[1] - p[1]))
    }
    hits.sort((u, v) => u - v)
    for (let h = 0; h + 1 < hits.length; h += 2) {
      const i0 = Math.max(0, Math.ceil((hits[h] - x0) / CELL - 0.5))
      const i1 = Math.min(nx - 1, Math.floor((hits[h + 1] - x0) / CELL - 0.5))
      for (let i = i0; i <= i1; i++) set(j * nx + i)
    }
  }
}

function dilate(m: Uint8Array, nx: number, ny: number) {
  const src = m.slice()
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      if (src[k]) continue
      if (
        (i > 0 && src[k - 1]) ||
        (i < nx - 1 && src[k + 1]) ||
        (j > 0 && src[k - nx]) ||
        (j < ny - 1 && src[k + nx])
      )
        m[k] = 1
    }
}

/** Centre, long axis and extents of a set of cells. */
function pca(
  cells: number[],
  nx: number,
  cx: (i: number) => number,
  cy: (j: number) => number,
) {
  let [sx, sy] = [0, 0]
  for (const k of cells) {
    sx += cx(k % nx)
    sy += cy(Math.floor(k / nx))
  }
  const c: Pt = [sx / cells.length, sy / cells.length]
  let [xx, xy, yy] = [0, 0, 0]
  for (const k of cells) {
    const dx = cx(k % nx) - c[0]
    const dy = cy(Math.floor(k / nx)) - c[1]
    xx += dx * dx
    xy += dx * dy
    yy += dy * dy
  }
  const angle = 0.5 * Math.atan2(2 * xy, xx - yy)
  const axis: Pt = [Math.cos(angle), Math.sin(angle)]
  let [lo, hi, lo2, hi2] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const k of cells) {
    const dx = cx(k % nx) - c[0]
    const dy = cy(Math.floor(k / nx)) - c[1]
    const s = dx * axis[0] + dy * axis[1]
    const t = -dx * axis[1] + dy * axis[0]
    lo = Math.min(lo, s)
    hi = Math.max(hi, s)
    lo2 = Math.min(lo2, t)
    hi2 = Math.max(hi2, t)
  }
  return { c, axis, long: hi - lo + CELL, short: hi2 - lo2 + CELL }
}

/**
 * The boundary rings of a set of cells, in plane metres, each with the set on its
 * left: the outline counter-clockwise, holes clockwise. At a vertex where the set
 * touches only diagonally, the ring turns to keep hugging the cell it follows.
 */
function traceRings(
  cells: number[],
  own: (k: number) => boolean,
  nx: number,
  x0: number,
  y0: number,
) {
  // Directed edges between cell corners (i, j), keyed by their start.
  const out = new Map<number, number[]>()
  const W = nx + 1
  const key = (i: number, j: number) => j * W + i
  const add = (a: number, b: number) => {
    const l = out.get(a)
    if (l) l.push(b)
    else out.set(a, [b])
  }
  for (const k of cells) {
    const i = k % nx
    const j = Math.floor(k / nx)
    if (i === 0 || !own(k - 1)) add(key(i, j + 1), key(i, j))
    if (i === nx - 1 || !own(k + 1)) add(key(i + 1, j), key(i + 1, j + 1))
    if (!own(k - nx)) add(key(i, j), key(i + 1, j))
    if (!own(k + nx)) add(key(i + 1, j + 1), key(i, j + 1))
  }
  const dir = (a: number, b: number) => {
    const [di, dj] = [(b % W) - (a % W), Math.floor(b / W) - Math.floor(a / W)]
    return di === 1 ? 0 : dj === 1 ? 1 : di === -1 ? 2 : 3
  }
  const rings: Pt[][] = []
  for (const [start, ends] of out) {
    while (ends.length) {
      const ring: Pt[] = []
      let a = start
      let b = ends.pop()!
      const first = a
      for (let guard = 0; guard < 1e6; guard++) {
        ring.push([x0 + (a % W) * CELL, y0 + Math.floor(a / W) * CELL])
        if (b === first) break
        const d = dir(a, b)
        const next = out.get(b)
        if (!next?.length) break
        // Left, straight, right.
        let pickIdx = 0
        for (const want of [(d + 1) % 4, d, (d + 3) % 4]) {
          const idx = next.findIndex((e) => dir(b, e) === want)
          if (idx >= 0) {
            pickIdx = idx
            break
          }
        }
        const e = next.splice(pickIdx, 1)[0]
        a = b
        b = e
      }
      if (ring.length > 3) rings.push(ring)
    }
  }
  return rings
}

// --- geometry helpers -------------------------------------------------------------------------

/** A closed ring simplified by Douglas–Peucker (no repeated last point). */
function simplifyRing(ring: Pt[], tol: number): Pt[] {
  let far = 0
  let fd = 0
  for (let i = 1; i < ring.length; i++) {
    const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1])
    if (d > fd) [far, fd] = [i, d]
  }
  const a = simplifyLine(ring.slice(0, far + 1), tol)
  const b = simplifyLine([...ring.slice(far), ring[0]], tol)
  return [...a.slice(0, -1), ...b.slice(0, -1)]
}

function simplifyLine(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3) return pts
  let idx = 0
  let md = 0
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i], pts[0], pts[pts.length - 1])
    if (d > md) [idx, md] = [i, d]
  }
  if (md <= tol) return [pts[0], pts[pts.length - 1]]
  return [
    ...simplifyLine(pts.slice(0, idx + 1), tol).slice(0, -1),
    ...simplifyLine(pts.slice(idx), tol),
  ]
}

function chaikin(pts: Pt[], iterations: number): Pt[] {
  let p = pts
  for (let n = 0; n < iterations; n++) {
    const q: Pt[] = [p[0]]
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = [p[i], p[i + 1]]
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25])
      q.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75])
    }
    q.push(p[p.length - 1])
    p = q
  }
  return p
}

function segDist(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
  )
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1])
}

function polygonArea(r: Pt[]) {
  let s = 0
  for (let i = 0; i < r.length; i++) {
    const [p, q] = [r[i], r[(i + 1) % r.length]]
    s += p[0] * q[1] - q[0] * p[1]
  }
  return s / 2
}

/** A sliver: a lot with a corner sharper than 25°, which no one would build. */
function slender(q: Pt[]) {
  const p = q.filter(
    (v, i) => i === 0 || Math.hypot(v[0] - q[i - 1][0], v[1] - q[i - 1][1]) > 0.01,
  )
  for (let i = 0; i < p.length; i++) {
    const [a, b, c] = [p[(i - 1 + p.length) % p.length], p[i], p[(i + 1) % p.length]]
    const u = [a[0] - b[0], a[1] - b[1]]
    const v = [c[0] - b[0], c[1] - b[1]]
    const cos =
      (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]) || 1)
    if (cos > Math.cos((25 * Math.PI) / 180)) return true
  }
  return false
}

function convex(q: Pt[]) {
  for (let i = 0; i < q.length; i++) {
    const [a, b, c] = [q[i], q[(i + 1) % q.length], q[(i + 2) % q.length]]
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -1e-6) return false
  }
  return true
}

function nearRing(p: Pt, ring: Pt[], d: number) {
  for (let i = 0; i < ring.length; i++)
    if (segDist(p, ring[i], ring[(i + 1) % ring.length]) < d) return true
  return false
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

/** A binary min-heap of (index, priority). */
class Heap {
  private k: number[] = []
  private p: number[] = []
  get size() {
    return this.k.length
  }
  push(k: number, p: number) {
    this.k.push(k)
    this.p.push(p)
    let i = this.k.length - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (this.p[up] <= this.p[i]) break
      this.swap(i, up)
      i = up
    }
  }
  pop(): [number, number] {
    const top: [number, number] = [this.k[0], this.p[0]]
    const lk = this.k.pop()!
    const lp = this.p.pop()!
    if (this.k.length) {
      this.k[0] = lk
      this.p[0] = lp
      let i = 0
      for (;;) {
        const [l, r] = [2 * i + 1, 2 * i + 2]
        let m = i
        if (l < this.k.length && this.p[l] < this.p[m]) m = l
        if (r < this.k.length && this.p[r] < this.p[m]) m = r
        if (m === i) break
        this.swap(i, m)
        i = m
      }
    }
    return top
  }
  private swap(a: number, b: number) {
    ;[this.k[a], this.k[b]] = [this.k[b], this.k[a]]
    ;[this.p[a], this.p[b]] = [this.p[b], this.p[a]]
  }
}
