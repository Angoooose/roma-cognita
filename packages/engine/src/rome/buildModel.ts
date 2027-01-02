import type { Ribbon } from './campus.ts'
import type { Pool } from './basin.ts'
import * as THREE from 'three/webgpu'
import {
  ALWAYS,
  type Aqueduct,
  Builder,
  C,
  FABRIC_STRIDE,
  LOT,
  MOUND_FADE_M,
  MOUND_H_M,
  MOUND_R_M,
  joined,
  type Mesh,
  type Pt,
  ROOF,
  STONE,
  BLOCKS,
  type Stone,
} from './builder.ts'
import { buildDesign, type Design, hasRuin, ownRuin } from './monuments.ts'
import { free } from './free.ts'
import { type Area, leftOf } from './baked.ts'
import { Frame, PART } from './architecture.ts'
import { LEVEL } from './evidence.ts'
import { type Footprints, footprinter, joinedFootprints } from './footprints.ts'
import { gridOver, type GridFrame, thinTops } from './occlusionGrid.ts'
import { mulberry32 } from './random.ts'
import { crag, type Patch } from './crag.ts'
import { type Boarium, miresOf } from './boarium.ts'
import { builtLanes, laneField, wornLanes, type LaneField } from './lanes.ts'
import { wearField, type WearField } from './wear.ts'
import { joinedShapes, type Pickable, pickable, type Shapes, shapesOf } from './shapes.ts'
import { type Built, type Capitals, gather } from './capitals.ts'
import { StreetBuilder, type StreetDetail } from './street.ts'
import { type MeshTile, sortedInto } from './tiles.ts'
import { inOrder, laid, type Level, levelsOf } from './lod.ts'
import { farmGround, type FarmGround } from './farms.ts'
import { wharf, type WharfLine } from './harbour.ts'
import { roadTomb, type RoadTomb } from './tombs.ts'
import {
  footOf,
  IN_EARTH,
  inOpenEarth,
  tileTrees,
  TREE,
  treeForm,
  type Trees,
} from './trees.ts'
import { COURSE, type Kept, Works } from './works.ts'
import {
  curtain,
  cutEnd,
  engineBay,
  type Engines,
  type Gate,
  gatehouse,
  nearestOn,
  type Tower,
  tower,
  type WallBuild,
} from './wall.ts'
import { bath } from './bath.ts'
import {
  type Boundary,
  boundary,
  type Field,
  field,
  type Gateway,
  gateway,
  goods,
  type Plot,
  plot,
} from './plots.ts'
import { castellum, virgo, virgoWorks } from './virgo.ts'
import { canal } from './euripus.ts'
import { FINISH, finishOf } from './finish.ts'
import { type Shrine, shrine } from './shrines.ts'

/** Floats per tree in model.bin: x, y, radius, ground, kind, first and last year (pipeline model.ts). */
const TREE_STRIDE = 7
/** The share of the taller blocks of flats with a balcony on the street: illustrative. */
const BALCONIES = 0.3
/**
 * The share of flats whose upper floors stand out over the street, as at Pompeii's House
 * of the Hanging Balcony (Mau 1902), and how far, metres: illustrative. Rome's censors had
 * what "projected into public ground" pulled down in 184 BCE (Livy 39.44).
 */
const OVERHANGS = 0.14
const OVERHANG_M = 0.75
/**
 * The model of Rome's mesh, raised from what the pipeline baked (model.json and
 * model.bin): the known buildings in the forms and stones of their years, the
 * aqueducts, the wall and its gates, the generated city and its trees. Pure, so it is
 * built off the main thread (modelWorker.ts); ModelLayer draws it.
 */
export interface BuiltModel {
  /** The mesh: its attributes and its triangles' index (Builder `mesh`). */
  mesh: Mesh
  /** The index cut into tiles, each drawn only while it is in view (tiles.ts). */
  tiles: MeshTile[]
  /** What overshadows its neighbours, for the shading, and the grid it is for (occlusionGrid.ts). */
  tops: Float32Array
  frame: GridFrame
  /** The ground its known buildings stand on (footprints.ts). */
  footprints: Footprints
  /** The triangles of each of its known buildings (shapes.ts). */
  shapes: Shapes
  /** The same, plainer, for finding the one pointed at. */
  pick: Pickable
  /** Where the mesh's local coordinates are centred, plane metres. */
  origin: [number, number]
  /** The model's extent, plane metres: x0, y0, x1, y1. */
  extent: [number, number, number, number]
  /** Where any of its vertices lie, plane metres: x0, y0, x1, y1. */
  bounds: [number, number, number, number]
  waterLevel: number
  /** The river's course, downstream, plane metres (pipeline riverside.ts). */
  riverCourse: [number, number][]
  /** The streams, paths and walks of the Campus Martius (campus.ts). */
  ribbons: Ribbon[]
  /** The clumps of reeds on its banks, by the stream and in the marsh: x, y round `origin`, the ground, their size and their years. */
  reeds: Float32Array
  /** The water of its basins (basin.ts). */
  pools: Pool[]
  /** The detail of its streets, drawn close in (street.ts). */
  street: StreetDetail
  /** Its columns' capitals, whose carving is drawn close in (capitals.ts). */
  capitals: Capitals
  /** Its trees, drawn as copies of one (trees.ts). */
  trees: Trees
  /** Where its lanes run (lanes.ts). */
  lanes: LaneField
  /** Where the ground is trodden bare round its houses, and muddy (wear.ts). */
  wear: WearField
}

interface Monument {
  id: string
  kind: string
  rings: Pt[][]
  base: number
  body: number
  roof: string
  podium: number
  years: [number, number]
  /** False if houses and lanes stand within its outline, as on the Tiber Island. */
  clear?: boolean
  /**
   * The spans of its years when it was building or lay burnt, in order; for works
   * rebuilding it, what they kept of it (pipeline model.ts `dates`).
   */
  spans?: { kind: 'burnt' | 'works' | 'finishing'; years: [number, number]; kept?: Kept }[]
  /**
   * The last year on record of works nobody has read the end of (pipeline load.ts
   * `carryOn`): it stands as it was then to the end of its years.
   */
  held?: number
  /** The point it faces: a temple's front is the end nearer it. */
  faces: Pt
  /** What it was faced with, from the year given; stucco when not recorded. */
  stone?: { from: number; stone: Stone }[]
  /** How it is built, where it is built as itself (monuments.ts). */
  design?: Design
}

/** What a building was faced with, from each year: stucco until the first on record. */
export function stonesOf(recorded: Monument['stone'] = []) {
  return [{ from: ALWAYS[0], stone: 'stucco' as Stone }, ...recorded]
}

/**
 * A part of the city, built on its own: in a worker beside others (modelWorker.ts), and
 * then put together with them (`assemble`).
 */
export interface Part {
  mesh: Mesh
  levels: Level[]
  /** What overshadows its neighbours (Builder `allTops`), and the extent it lies in. */
  tops: Float32Array[]
  over: [number, number, number, number]
  /** Its known buildings; `shapes` has no index: their triangles are the first of the mesh's. */
  footprints: Footprints
  shapes: Shapes
  pick: Pickable
  trees: number[][]
  capitals: Built[]
}

/** The generated city, with its streets and trees. */
export interface City extends Part {
  street: StreetDetail
  reeds: number[]
  lanes: LaneField
  wear: WearField
}

/** The city's middle: local coordinates round it keep float32 precise. */
function middle(meta: any) {
  const all = meta.wall.flatMap((w: { pts: number[][] }) => w.pts) as number[][]
  const mean = (k: number) => Math.round(all.reduce((s, p) => s + p[k], 0) / all.length)
  return { all, ox: mean(0), oy: mean(1) }
}

type Known = { id: string; from: number; to: number }

/**
 * What was built, packed, with all that can be worked out without the other parts. Its
 * mesh leaves out what stands `without`: that is drawn from files (baked.ts).
 */
function partOf(
  b: Builder,
  known: Known[],
  ground: ReturnType<typeof footprinter>,
  without?: Area,
): Part {
  const { runs: tops, over } = b.allTops()
  let mesh = b.mesh()
  const shapes = shapesOf(known, mesh)
  const pick = pickable(shapes, mesh)
  free(shapes.index)
  shapes.index = new Uint32Array(0)
  if (without) mesh = leftOf(mesh, shapes.starts, without)
  const levels = levelsOf(mesh)
  const { trees, capitals } = b
  return {
    mesh,
    levels,
    tops,
    over,
    footprints: ground.done(),
    shapes,
    pick,
    trees,
    capitals,
  }
}

/** The model from model.json, as parsed (`meta`), and model.bin (`bin`), in tiles of a `side`. */
export function buildModel(meta: any, bin: ArrayBuffer, side?: number): BuiltModel {
  return assemble(
    meta,
    [buildKnown(meta, 0, meta.monuments.length), buildCountry(meta)],
    buildCity(meta, bin),
    side,
  )
}

/** The known buildings from one to another of model.json's `monuments`. */
export function buildKnown(meta: any, first: number, end: number, without?: Area): Part {
  const { ox, oy } = middle(meta)
  const b = new Builder(ox, oy)
  // A building refaced or rebuilt within its years is built once for each stone and
  // each form of its design, each standing for its own years; each span of works or
  // fire within them as itself (`raise`).
  const known: Known[] = []
  const ground = footprinter()
  for (const whole of (meta.monuments as Monument[]).slice(first, end)) {
    const m = whole.held
      ? { ...whole, years: [whole.years[0], whole.held] as [number, number] }
      : whole
    b.held = whole.held ? { from: whole.held, to: whole.years[1] } : null
    const stones = stonesOf(m.stone)
    const cuts = [
      ...new Set([
        m.years[0],
        ...stones.map((s) => s.from),
        ...(m.design?.phases ?? []).map((ph) => ph.from),
      ]),
    ]
      .filter((y) => y >= m.years[0] && y <= m.years[1])
      .sort((a, c) => a - c)
    const start = b.mark()
    const top = b.topped
    cuts.forEach((from, i) => {
      const to = Math.min(m.years[1], (cuts[i + 1] ?? ALWAYS[1] + 1) - 1)
      const stone = stones.filter((s) => s.from <= from).pop()!
      b.face = STONE[stone.stone].face
      b.shade = STONE[stone.stone].shade
      b.blocks = BLOCKS[stone.stone]
      b.level = guessedIn(m.design, from) ? LEVEL.guessed : LEVEL.known
      // Each span of works or fire within these years is built on its own, from its
      // first year until the next begins; the first also stands for the years before it.
      const spans = (m.spans ?? []).filter((sp) => sp.years[0] <= to && sp.years[1] >= from)
      if (!spans.length) {
        b.dates = [from, to, 1, 0]
        monument(b, m, from)
      }
      spans.forEach((sp, k) => {
        const a = k === 0 ? from : Math.max(from, sp.years[0])
        const z = k + 1 < spans.length ? Math.min(to, spans[k + 1].years[0] - 1) : to
        raise(b, m, from, a, z, sp)
      })
    })
    b.mergeForms(start)
    b.held = null
    const base = spansGround(m) ? undefined : m.base
    ground.add({ id: m.id, start: top, end: b.topped, base }, b.topsNow)
    known.push({ id: m.id, from: start, to: b.mark() })
    b.settle()
  }
  return partOf(b, known, ground, without)
}

/** The tombs and farms round the city, its quays, its aqueducts and its walls. */
export function buildCountry(meta: any, without?: Area): Part {
  const { ox, oy } = middle(meta)
  const b = new Builder(ox, oy)
  b.level = LEVEL.generated
  // The tombs along the roads (pipeline tombs.ts): generated, each as a type found there,
  // its bare walls showing their blocks.
  b.blocks = BLOCKS.travertine
  for (const t of (meta.roadTombs ?? []) as (Design &
    RoadTomb & { base: number; from?: number })[]) {
    // Each from the year it was built (pipeline model.ts `GROWN.tombs`).
    b.dates = [t.from ?? ALWAYS[0], ALWAYS[1], 1, 0]
    b.face = b.shade = STONE.travertine.face
    roadTomb(
      new Frame(b, t.centre[0], t.centre[1], t.bearing, t.base),
      t.size[0],
      t.size[1],
      t,
    )
  }
  b.blocks = null
  // The ground of the farms, their yards and what stands in them (pipeline farms.ts).
  for (const f of (meta.farms ?? []) as FarmGround[]) {
    b.dates = [f.from, f.to, 1, 0]
    farmGround(b, f)
  }
  b.dates = ALWAYS

  // The quays along the river port, either side of the Emporium (pipeline wharf.ts).
  b.level = LEVEL.guessed
  b.blocks = BLOCKS.tufa
  for (const w of (meta.wharves ?? []) as (WharfLine & { years: [number, number] })[]) {
    b.dates = [w.years[0], w.years[1], 1, 0]
    wharf(b, w, meta.waterLevel as number)
  }
  b.blocks = null
  b.dates = ALWAYS

  // The aqueducts (pipeline aqueducts.ts): arcades of tufa and peperino striding
  // over the low ground, solid walls where the ground rises under them, and over
  // the underground stretches only the heads of the shafts down to the channel. Each
  // channel stands for its own years, stacked on those below it, so the arcade
  // grows when a new aqueduct is carried on it.
  // Their channels run level over ground that does not, so they are drawn out with it.
  b.occludes = false
  b.spansGround = true
  b.level = LEVEL.known
  for (const aq of (meta.aqueducts ?? []) as Aqueduct[]) {
    const [first, ...above] = aq.channels
    // One whose works are drawn year by year stands from the year after them.
    const built = aq.staged && first.unfinished ? first.unfinished[1] + 1 : null
    const dated = (c: Aqueduct['channels'][number]) =>
      built !== null
        ? [built, c.years[1], 1, 0]
        : [c.years[0], c.years[1], ...(c.unfinished ?? [1, 0])]
    if (aq.staged) {
      b.dates = dated(first)
      virgo(b, aq)
      castellum(b, aq)
      if (first.unfinished) virgoWorks(b, aq, first.unfinished)
      continue
    }
    for (const [r, run] of aq.runs.entries()) {
      const pts = run.pts
      const meetsGround = (k: number) => !aq.runs[k] || aq.runs[k].kind === 'shafts'
      // Where the channel meets the ground — going under it, coming out of it, or at
      // the end of the course — it does not stop in a cut face: the masonry slopes
      // down into a bank of earth over the channel's end.
      if (run.kind !== 'shafts') {
        const ends: [number[], number[]][] = [
          ...(meetsGround(r - 1) ? [[pts[0], pts[1]] as [number[], number[]]] : []),
          ...(meetsGround(r + 1)
            ? [[pts[pts.length - 1], pts[pts.length - 2]] as [number[], number[]]]
            : []),
        ]
        const stackH = aq.channels.reduce((h, c) => h + c.h + 0.25, 0)
        for (const [end, next] of ends) {
          if (!next) continue
          b.dates = dated(first)
          b.bank(end, next, aq.size.width + 1, end[3] - end[2] + stackH)
        }
      }
      if (run.kind === 'shafts') {
        // Over the channel underground, the low grassy mound of spoil round each
        // shaft, fading out within a couple of hundred metres of where the masonry
        // goes into the ground, so the line is hinted at and no more.
        b.dates = dated(first)
        const from = [
          ...(aq.runs[r - 1] && aq.runs[r - 1].kind !== 'shafts' ? [pts[0]] : []),
          ...(aq.runs[r + 1] && aq.runs[r + 1].kind !== 'shafts'
            ? [pts[pts.length - 1]]
            : []),
        ]
        for (const [x, y, g] of pts) {
          const d = Math.min(...from.map((e) => Math.hypot(e[0] - x, e[1] - y)))
          const k = 1 - d / MOUND_FADE_M
          if (k <= 0.15) continue
          b.mound(x, y, g, MOUND_R_M * (0.6 + 0.4 * k), MOUND_H_M * k)
        }
        continue
      }
      for (let i = 0; i + 1 < pts.length; i++) {
        const [p, q] = [pts[i], pts[i + 1]]
        const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
        const u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L]
        const base = Math.min(p[2], q[2])
        b.dates = dated(first)
        // The bay over a road, until an arch of its own took its place.
        const gone = aq.replaced?.find(
          (x) =>
            Math.hypot((p[0] + q[0]) / 2 - x.at[0], (p[1] + q[1]) / 2 - x.at[1]) < x.half,
        )
        if (gone) b.dates = [b.dates[0], gone.until, b.dates[2], b.dates[3]]
        if (run.kind === 'arcade') {
          b.pier(p, u, aq.size, p[3])
          if (i + 2 === pts.length) b.pier(q, u, aq.size, q[3])
          b.arch(p, q, aq.size, base)
        } else {
          // A solid wall carrying the channel where the ground is too high for arches.
          const angle = Math.atan2(u[1], u[0]) - Math.PI / 2
          b.block(
            (p[0] + q[0]) / 2,
            (p[1] + q[1]) / 2,
            angle,
            aq.size.width,
            L + 0.05,
            -3,
            Math.max(p[3], q[3]) - base,
            'flat',
            base,
            C.tufaPier,
            C.tufaPier,
          )
        }
        // The channels, one on another, each in its own years.
        let z = 0
        for (const c of [first, ...above]) {
          b.dates = dated(c)
          b.channel(
            p,
            q,
            aq.size.width - 0.4,
            z,
            c.h,
            base,
            c === first ? C.marciaChannel : C.aqueductLater,
            C.aqueductCap,
          )
          z += c.h + 0.25
        }
      }
    }
  }
  b.dates = ALWAYS
  for (const r of (meta.ribbons ?? []) as Ribbon[]) if (r.walled) canal(b, r)
  b.dates = ALWAYS

  // Retaining walls where a levelled site is cut into rising ground (pipeline
  // model.ts): squared tufa from the site's level to a little over the ground
  // behind, standing while its monument does.
  b.blocks = BLOCKS.tufa
  for (const r of (meta.retaining ?? []) as {
    base: number
    pts: number[][]
    years: [number, number]
  }[]) {
    b.dates = [r.years[0], r.years[1], 1, 0]
    b.retainer(r.pts, 1.4, r.base, C.retaining, C.retainingTop)
  }
  b.blocks = null
  b.spansGround = false
  b.dates = ALWAYS
  for (const p of (meta.crags ?? []) as Patch[]) crag(b, p)
  // The Servian Wall (wall.ts): the curtain in its runs between the gates, the
  // agger's towers, the openings for engines on the Aventine, and a gatehouse at each gate.
  const W = meta.wallBuild as WallBuild
  const towers = (meta.towers ?? []) as Tower[]
  const engines = meta.engines as Engines
  for (const [k, w] of (
    meta.wall as { pts: number[][]; agger: boolean; until?: number }[]
  ).entries()) {
    if (w.until !== undefined) b.dates = [ALWAYS[0], w.until, 1, 0]
    curtain(b, w.pts, W, k * 97.3, { agger: w.agger, towers, engines })
    if (w.until === undefined) continue
    // Once it was cut through, the ends it left.
    b.dates = [w.until + 1, ALWAYS[1], 1, 0]
    for (const e of [0, w.pts.length - 1]) cutEnd(b, w.pts, e, W)
    b.dates = ALWAYS
  }
  for (const [k, t] of towers.entries())
    tower(b, t, nearestOn(meta.wall, t.at), W, k * 0.37)
  const ons = engines.bays.map((e) => nearestOn(meta.wall, e.at))
  for (const k of ons.keys()) engineBay(b, engines, k, ons, W, k * 0.23)
  for (const [k, g] of ((meta.gates ?? []) as Gate[]).entries()) {
    if (g.until !== undefined) b.dates = [ALWAYS[0], g.until, 1, 0]
    gatehouse(b, g, nearestOn(meta.wall, g.at), W, k * 0.61)
    b.dates = ALWAYS
  }

  return partOf(b, [], footprinter(), without)
}

/** The generated city, with its streets, and all that grows. */
export function buildCity(meta: any, bin: ArrayBuffer, without?: Area): City {
  const f = new Float32Array(bin)
  const { ox, oy } = middle(meta)
  const b = new Builder(ox, oy)
  // The generated city (pipeline city.ts): stucco in a narrow range, or bare rubble
  // (finish.ts), under one terracotta, varied a little lot by lot. A building on the site of a later
  // monument goes when it comes; one the city grew into comes in its year (`since`).
  b.occludes = true
  b.level = LEVEL.generated
  /**
   * A suburban yard or garden (pipeline model.ts): its floor, trodden earth or garden
   * beds, over the fields' paint, and a low plastered wall round it `h` high, open in
   * the middle of its front (`q`'s first side) for a gate.
   */
  const yard = (q: Pt[], h: number, ground: number, garden: boolean) => {
    const look = b.look
    if (garden) b.beds(q, 0.1, ground)
    else {
      const [p0, p1, p2, p3] = q.map(([x, y]) => [x, y, 0.1])
      b.look = 0
      b.quad(p0, p1, p2, p3, ground, C.yard)
    }
    // A court has the buildings round it for its walls.
    if (h <= 0) return void (b.look = look)
    const T = 0.45
    const wall = (a: Pt, c: Pt) => {
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1
      const [nx, ny] = [(-(c[1] - a[1]) / L) * (T / 2), ((c[0] - a[0]) / L) * (T / 2)]
      // Its kind, so it takes no shops or windows (ModelLayer `wallPaint`); each time,
      // since a lot leaves none behind it.
      b.look = LOT.yard + 0.3
      b.lot(
        [
          [a[0] - nx, a[1] - ny],
          [c[0] - nx, c[1] - ny],
          [c[0] + nx, c[1] + ny],
          [a[0] + nx, a[1] + ny],
        ],
        h,
        ground,
        C.yardWall,
        C.yardWall,
        ROOF.flat,
      )
    }
    const [f0, f1, b1, b0] = q
    const mid = (t: number): Pt => [
      f0[0] + (f1[0] - f0[0]) * t,
      f0[1] + (f1[1] - f0[1]) * t,
    ]
    const flen = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]) || 1
    const gap = Math.min(0.4, 1.6 / flen)
    wall(f0, mid(0.5 - gap))
    wall(mid(0.5 + gap), f1)
    wall(f1, b1)
    wall(b1, b0)
    wall(b0, f0)
    b.look = look
  }
  const nF = meta.fabricCount
  const street = new StreetBuilder(ox, oy)
  if (meta.furniture) street.furniture(meta.furniture)
  const pickOf = (from: THREE.Color[], r: () => number) =>
    from[Math.floor(r() * from.length)]
  const shade = (c: THREE.Color, k: number, r: () => number) =>
    c.clone().multiplyScalar(1 - k + r() * k * 2)
  /** The walls of its buildings, corner to corner, and the years they stand. */
  const houses: [Pt, Pt, [number, number]][] = []
  /** The yards and gardens within walls, whose ground is the house's own, and their years. */
  const yards: { ring: Pt[]; years: [number, number] }[] = []
  for (let i = 0; i < nF; i++) {
    const v = f.subarray(i * FABRIC_STRIDE, (i + 1) * FABRIC_STRIDE)
    const q: Pt[] = [0, 2, 4, 6].map((k) => [v[k], v[k + 1]])
    const [h, ground, until, kind, roof, tone, since] = [
      v[8],
      v[9],
      v[10],
      v[11],
      v[12],
      v[13],
      v[14],
    ]
    b.settle()
    b.dates = [since, until, 1, 0]
    if (kind === LOT.yard || kind === LOT.garden || kind === LOT.court)
      yards.push({ ring: q, years: [since, until] })
    if (kind === LOT.yard || kind === LOT.garden) {
      yard(q, h, ground, kind === LOT.garden)
      goods(b, q, ground, roof, Math.floor(tone * 1e4) + i)
      continue
    }
    if (kind === LOT.court) {
      // A house's garden: planted ground, level with its walks.
      b.look = 0
      b.beds(q, 0.12, ground)
      continue
    }
    // One building's lots share its render and its roof's weathering (`tone`).
    const own = mulberry32(Math.floor(tone * 1000) + 7)
    const wall =
      kind === LOT.house || kind === LOT.wing || kind === LOT.walk
        ? shade(C.house, 0.03, own)
        : kind === LOT.warehouse
          ? shade(C.warehouse, 0.03, own)
          : pickOf(finishOf(tone) === FINISH.rubble ? C.rubble : C.stucco, own)
    const tiles = roof === ROOF.flat ? shade(C.terrace, 0.04, own) : weathered(C.roof, own)
    if (kind === LOT.bath) {
      q.forEach((p, k) => houses.push([p, q[(k + 1) % 4], [since, until]]))
      bath(b, q, h, ground, tone, tiles)
      continue
    }
    // The lot's kind and its building's seed for its doors and windows, for the shader.
    // A lean-to's front is inside, and has no shops.
    const look = roof === ROOF.lean && kind === LOT.flats ? LOT.back : kind
    q.forEach((p, k) => houses.push([p, q[(k + 1) % 4], [since, until]]))
    if (kind === LOT.hut) {
      // Clay walls under a steep roof of thatch.
      b.look = LOT.yard
      b.lot(
        q,
        h,
        ground,
        shade(C.hut, 0.05, own),
        shade(C.thatch, 0.08, own),
        roof,
        0.95,
        0.55,
        true,
      )
      // Its door, a hand's breadth out from the wall.
      b.look = 0
      const L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) || 1
      const [ux, uy] = [(q[1][0] - q[0][0]) / L, (q[1][1] - q[0][1]) / L]
      const jamb = (d: number, z: number) => [
        q[0][0] + ux * d + uy * 0.06,
        q[0][1] + uy * d - ux * 0.06,
        z,
      ]
      const [d0, d1] = [L / 2 - 0.5, L / 2 + 0.5]
      b.quad(
        jamb(d0, -0.3),
        jamb(d1, -0.3),
        jamb(d1, 1.6),
        jamb(d0, 1.6),
        ground,
        PART.door,
      )
      continue
    }
    b.look = look + Math.floor(tone * 900) / 1000
    if (kind === LOT.walk) {
      // One before a warehouse's rooms has travertine columns, as the Horrea Galbana's had.
      const open = roof === ROOF.across
      b.walk(q, h, ground, wall, tiles, open ? C.travertine : STONE.stucco.face, !open)
      continue
    }
    b.lot(q, h, ground, wall, tiles, roof)
    street.years = [since, until]
    street.front(q, ground, kind, roof, tone, own)
    // Balconies over the street on the taller flats, a building's all at one height;
    // they and their neighbours' differ, as private additions do. Which has one is generated.
    if (kind === LOT.flats && roof === ROOF.along && h > 6.5 && own() < OVERHANGS) {
      b.overhang(q[0], q[1], OVERHANG_M, 3.6, h, ground, wall, tiles)
      street.joists(q[0], q[1], OVERHANG_M, 3.6, ground)
    } else if (kind === LOT.flats && h > 9 && own() < BALCONIES) {
      b.look = 0
      const at = (t: number): Pt => [
        q[0][0] + (q[1][0] - q[0][0]) * t,
        q[0][1] + (q[1][1] - q[0][1]) * t,
      ]
      const storey = 1 + Math.floor(own() * Math.floor((h - 6.8) / 3))
      b.balcony(at(0.06), at(0.94), 3.8 + (storey - 1) * 3, 0.9, ground, C.timber)
      street.joists(at(0.06), at(0.94), 0.75, 3.6 + (storey - 1) * 3, ground)
    }
  }
  for (const p of (meta.plots ?? []) as Plot[]) {
    plot(b, street, p)
    b.settle()
  }
  for (const f of (meta.fields ?? []) as Field[]) {
    field(b, street, f)
    b.settle()
  }
  for (const l of (meta.bounds ?? []) as Boundary[]) boundary(b, street, l)
  for (const g of (meta.gateways ?? []) as Gateway[]) gateway(b, g)
  b.dates = ALWAYS
  b.look = 0
  for (const s of (meta.shrines ?? []) as Shrine[]) shrine(b, s)
  // Trees (pipeline fields.ts `TREE`): the olives and fruit trees of the country's
  // groves and orchards, holm oaks and cypresses on its scrub and in the sacred
  // groves, and in the gardens and courtyards a mix of them, with an umbrella pine
  // here and there. The pine skyline that says "Rome" now is mostly later planting.
  const reeds: number[] = []
  const grown: number[][] = []
  for (let i = 0; i < meta.treeCount; i++) {
    const [x, y, r, ground, kind, from, to] = f.subarray(
      nF * FABRIC_STRIDE + i * TREE_STRIDE,
      nF * FABRIC_STRIDE + (i + 1) * TREE_STRIDE,
    )
    if (kind === TREE.reeds) {
      reeds.push(x - ox, y - oy, ground, r, from, to)
      continue
    }
    grown.push([kind, x, y, r, ground, from, to])
  }
  const inEarth = inOpenEarth(
    grown.map(([, x, y, , , from, to]) => ({ at: [x, y], years: [from, to] })),
    yards,
  )
  grown.forEach(([kind, x, y, r, ground, from, to], i) => {
    b.dates = [from, to, 1, 0]
    b.tree(kind, x, y, r, ground, inEarth[i] ? IN_EARTH : 0)
  })
  b.dates = ALWAYS
  // The Tiber Island's outline is its whole ground, lanes and all.
  const sites = (meta.monuments as Monument[])
    .filter((m) => m.clear !== false)
    .flatMap((m) => m.rings.map((ring) => ({ ring, years: m.years })))
  const lanes = laneField([
    ...builtLanes(meta.streets?.local ?? [], houses, sites),
    ...wornLanes(meta.streets?.worn ?? []),
  ])
  const wear = wearField(
    houses,
    meta.streets?.packed ?? [],
    (meta.monuments as Monument[]).flatMap(({ design: d }) =>
      d?.model === 'boarium' ? miresOf(d as unknown as Boarium, d.centre, d.bearing) : [],
    ),
  )
  return {
    ...partOf(b, [], footprinter(), without),
    street: street.done(),
    reeds,
    lanes,
    wear,
  }
}

/** The known buildings from one to another, or one of the parts there is one of. */
export type What = [number, number] | 'country' | 'city'

export const buildPart = (meta: any, bin: ArrayBuffer, what: What, without?: Area): Part =>
  what === 'city'
    ? buildCity(meta, bin, without)
    : what === 'country'
      ? buildCountry(meta, without)
      : buildKnown(meta, ...what, without)

/** The model of its parts: the known buildings', in their order, the country and the city. */
export function assemble(meta: any, others: Part[], city: City, side?: number): BuiltModel {
  const { all, ox, oy } = middle(meta)
  const parts: Part[] = [...others, city]
  // The trees, with those the known buildings have in their grounds.
  const forms = parts.flatMap((p) => p.trees).map((t) => treeForm(t))
  const shade = new Builder(ox, oy)
  for (const [x, y, , , R, , Z, , , , , , from, to, flat] of forms)
    shade.overshadow(x, y, R, Z + footOf(flat), from, to)
  const under = shade.allTops()
  const trees = tileTrees(forms.map(([x, y, ...rest]) => [x - ox, y - oy, ...rest]))

  // The model's ground reaches round the aqueducts too.
  const reach = [
    ...all,
    ...((meta.aqueducts ?? []) as Aqueduct[]).flatMap((aq) =>
      aq.runs.flatMap((r) => r.pts),
    ),
  ]
  const xs = reach.map((p: number[]) => p[0])
  const ys = reach.map((p: number[]) => p[1])
  const extent: [number, number, number, number] = [
    Math.min(...xs),
    Math.min(...ys),
    Math.max(...xs),
    Math.max(...ys),
  ]
  // Made and let go of before the mesh is put together, which takes the most room.
  const overs = [...parts.map((p) => p.over), under.over]
  const frame = gridOver([
    Math.min(...overs.map((o) => o[0])),
    Math.min(...overs.map((o) => o[1])),
    Math.max(...overs.map((o) => o[2])),
    Math.max(...overs.map((o) => o[3])),
  ])
  const runs = [...parts.flatMap((p) => p.tops), ...under.runs]
  const tops = thinTops(runs, frame)
  free(...runs)
  const sized = parts.map((p) => ({
    ...p,
    vertices: p.mesh.attributes.ground.array.length,
    triangles: p.mesh.index.length / 3,
  }))
  const mesh = joined(parts.map((p) => p.mesh))
  // The known buildings are first in the mesh, and nothing stands between them, so its
  // index is theirs as it is.
  const shapes = joinedShapes(sized)
  shapes.index = mesh.index.slice(0, shapes.starts[shapes.ids.length])
  const { tiles, place } = sortedInto(mesh, side)
  const whole = mesh.index
  mesh.index = laid(whole, tiles, sized, place)
  free(whole, place)
  inOrder(mesh, tiles, shapes.index)
  const pick = joinedPicks(parts.map((p) => p.pick))
  const bounds: [number, number, number, number] = [
    Infinity,
    Infinity,
    -Infinity,
    -Infinity,
  ]
  const pos = mesh.attributes.position.array
  for (let i = 0; i < pos.length; i += 3) {
    bounds[0] = Math.min(bounds[0], pos[i] + ox)
    bounds[1] = Math.min(bounds[1], pos[i + 1] + oy)
    bounds[2] = Math.max(bounds[2], pos[i] + ox)
    bounds[3] = Math.max(bounds[3], pos[i + 1] + oy)
  }
  for (const [x, y, , , R] of forms) {
    bounds[0] = Math.min(bounds[0], x - R)
    bounds[1] = Math.min(bounds[1], y - R)
    bounds[2] = Math.max(bounds[2], x + R)
    bounds[3] = Math.max(bounds[3], y + R)
  }
  return {
    mesh,
    tiles,
    tops,
    frame,
    footprints: joinedFootprints(parts.map((p) => p.footprints)),
    shapes,
    pick,
    origin: [ox, oy],
    extent,
    bounds,
    waterLevel: meta.waterLevel,
    riverCourse: meta.riverCourse ?? [],
    ribbons: meta.ribbons ?? [],
    reeds: new Float32Array(city.reeds),
    pools: poolsOf(meta.monuments),
    street: city.street,
    capitals: gather(
      parts.flatMap((p) => p.capitals),
      ox,
      oy,
      COURSE,
    ),
    trees,
    lanes: city.lanes,
    wear: city.wear,
  }
}

function joinedPicks(parts: Pickable[]): Pickable {
  const sized = parts.map(({ shapes, attributes }) => ({
    shapes,
    vertices: attributes.ground.array.length,
  }))
  const shapes = joinedShapes(sized)
  const none = new Uint32Array(0)
  const { attributes } = joined(
    parts.map((p) => ({ attributes: p.attributes, index: none.slice() })),
  )
  return { shapes, attributes }
}

/**
 * A monument for years a–z, which begin with (or run into) a span of works or fire.
 * A temple, basilica or senate house going up rises through its works, each part in
 * its years, with its scaffold, crane and yard round it, on what a rebuilding kept
 * (works.ts); before them it stands as it was. Any other building being built stands
 * cut off at about
 * two-fifths of its height, or as far as its design says its works had got
 * (`progress`); a burnt one is a roofless shell, or the ruin its design has of its own. `phase` is the year its design's
 * form is taken from.
 */
export function raise(
  b: Builder,
  m: Monument,
  phase: number,
  a: number,
  z: number,
  sp: NonNullable<Monument['spans']>[number],
) {
  const [w0, w1] = sp.years
  // Being finished after its dedication: a temple stands whole in its scaffold;
  // any other building simply stands.
  const model = m.design?.model ?? ''
  const staged = STAGED.has(model) || (!!m.design && !UNRISEN.has(model))
  if (sp.kind === 'finishing') {
    if (!staged) {
      b.dates = [a, z, 1, 0]
      monument(b, m, phase)
      return
    }
    if (a < w0) {
      b.dates = [a, w0 - 1, 1, 0]
      monument(b, m, phase)
    }
    b.works = new Works(w0, w1, Math.max(a, w0), z, 'finishing')
    monument(b, m, phase)
    b.works = null
    b.rise = null
    return
  }
  if (sp.kind === 'works' && staged) {
    if (a < w0) {
      b.dates = [a, w0 - 1, 1, 0]
      monument(b, m, phase)
    }
    // Works straight after a fire rebuild a burnt ruin.
    const afterFire = (m.spans ?? []).some(
      (x) => x.kind === 'burnt' && x.years[1] < w0 && x.years[1] >= w0 - 1,
    )
    b.works = new Works(w0, w1, Math.max(a, w0), z, sp.kept ?? null, afterFire)
    // How far works still going on at the end of the map had got (`progress`).
    if (STAGED.has(model)) b.works.reach = reached(m, phase)
    monument(b, m, phase)
    b.works = null
    b.rise = null
    return
  }
  const burnt = sp.kind === 'burnt'
  if (burnt && m.design && hasRuin(m.design)) {
    // The building itself stands until the fire, and again after a ruin that ends.
    for (const [from, to] of [
      [a, w0 - 1],
      [Math.max(a, w0), Math.min(z, w1)],
      [w1 + 1, z],
    ]) {
      if (from > to) continue
      b.dates = [from, to, 1, 0]
      if (from >= w0 && to <= w1) ownRuin(b, inPhase(m.design, phase), m.base)
      else monument(b, m, phase)
    }
    return
  }
  b.dates = [a, z, w0, w1]
  const start = b.mark()
  monument(b, m, phase)
  // The Circus draws what its fire left itself; the shell's soot still darkens it.
  const left = model === 'circus' ? 1 : 0.72
  b.finish(start, burnt ? left : (reached(m, phase, 0.4) ?? 0.4), burnt)
}

/** The water of each basin, from the year after its works. */
function poolsOf(monuments: Monument[]): Pool[] {
  return monuments
    .filter((m) => m.design?.model === 'basin')
    .map(({ design, base, years, spans }) => {
      const { centre, size, bearing } = design!
      const dug = (spans ?? []).filter((s) => s.kind === 'works').map((s) => s.years[1] + 1)
      return {
        centre: centre as Pt,
        size: size as Pt,
        bearing: bearing as number,
        level: base,
        years: [Math.max(years[0], ...dug), years[1]],
      }
    })
}

/** How far its works had got: its design's `progress`, or its phase's; `none` if neither says. */
function reached(m: Monument, phase: number, none = 1) {
  const now: Record<string, unknown>[] = [
    m.design ?? {},
    ...(m.design?.phases ?? []).filter((ph) => ph.from <= phase),
  ]
  return (now
    .map((d) => d.progress)
    .filter((v) => v !== undefined)
    .pop() ?? none) as number
}

/** The types of building that rise through their works stage by stage (works.ts). */
const STAGED = new Set([
  'temple',
  'tholos',
  'basilica',
  'curia',
  'theatre',
  'porticus',
  'mausoleum',
  'tabularium',
  'divus-iulius',
])
/**
 * The types whose works are too large or too slight to rise as a building
 * (monuments.ts `rising`): they keep the cut at two-fifths.
 */
const UNRISEN = new Set(['circus', 'square', 'island', 'quay', 'enclosure'])

/** Whether a design's form is a guess in `year` (pipeline designs.ts `guessed`). */
function guessedIn(d: Design | undefined, year: number) {
  const now = (d?.phases ?? []).filter((ph) => ph.from <= year && 'guessed' in ph).pop()
  return !!(now ?? d)?.guessed
}

/**
 * The types of building whose heights are the ground's: a bridge's from its river to its
 * banks, the island's from the water to its shore, a basin's from its floor to its quay. So are those of a
 * tomb whose front was the rock itself (`form: 'rock'`); one built against a cliff stands
 * at its own height, and the design gives the cliff's.
 */
const SPANS_GROUND = new Set(['bridge', 'island', 'basin'])
const spansGround = ({ design }: Monument) =>
  !!design &&
  (SPANS_GROUND.has(design.model) || (design as { form?: string }).form === 'rock')

/** One known building, raised from its design as it stood in `year` (monuments.ts). */
function monument(b: Builder, m: Monument, year: number) {
  // Every monument the bake writes has a design (pipeline model.ts says if one has not).
  if (!m.design) return
  b.spansGround = spansGround(m)
  const built = buildDesign(b, inPhase(m.design, year), m.base)
  b.spansGround = false
  return built
}

/** A design as it is in `year`, its phases until then laid over it. */
function inPhase({ phases, ...d }: Design, year: number): Design {
  return Object.assign({}, d, ...(phases ?? []).filter((ph) => ph.from <= year))
}

/** A tiled roof, weathered: lighter or darker, and now and then browner or redder. */
function weathered(c: THREE.Color, rand: () => number) {
  const out = c.clone().multiplyScalar(0.84 + rand() * 0.28)
  const hsl = { h: 0, s: 0, l: 0 }
  out.getHSL(hsl)
  return out.setHSL(hsl.h + (rand() - 0.5) * 0.03, hsl.s * (0.7 + rand() * 0.45), hsl.l)
}
