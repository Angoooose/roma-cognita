/**
 * The board the model of Rome stands on (DESIGN.md §7.7): build/rome/plate-0.png,
 * plate-1.png, ground.png and names.json, on a 4 m grid a little wider than the city,
 * and the model itself (model.ts), which needs the same ground.
 *
 * - **Ground.** The Mapterhorn heights the terrain uses, smoothed over ~SMOOTH_M so
 *   the modern buildings the surface model carries do not show: the hills as they
 *   are now; the ancient ground lay a few metres lower in the valleys.
 * - **The walled city**, inside the Servian Wall's course (servian.ts, SITAR's), for
 *   the model's wall and the generated city inside it.
 * - **The Tiber**, a signed distance to OpenStreetMap's outline of its water, so the
 *   board can draw the river on its real course in place of the coarse HydroRIVERS
 *   line.
 * - **Streets and roads** (streets.ts), paved on the board.
 * - **Names** of the hills (on their highest ground near their location), quarters
 *   and the river, as lettering placements for the label layer.
 *
 * plate-0: R the model's shadow on the board (model.ts), G signed distance to the
 * Forum's square (negative inside), B distance to the nearest
 * street or road, A what it is: 255 a street, 223 a generated main street, 191 a
 * street of less certain line, 159 a road, 143 a road of less certain line, under 128 a
 * way of earth and how far off the nearest paving is (`EARTH`).
 * plate-1: R signed distance to the circuit or, outside it, to an open square of trodden
 * earth (the Circus Flaminius), whichever is nearer, G signed distance to the river,
 * B the distance to the hull of the circuit and everything on the plan, out to
 * REACH_CLAMP_M, for the board's edge; A signed distance to the edge of a block of
 * the country's plots, where it is a hedge rather than a lane (fields.ts).
 * plate-2: the country outside the wall, its farmland and gardens (fields.ts).
 * The fields are loaded without premultiplication, so alpha is data like the rest.
 */
import { COURSES as PATHS, layRibbons, toRibbons, wetness } from './campus.ts'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import polygonClipping, { type Polygon } from 'polygon-clipping'
import sharp from 'sharp'
import { projection, WINDOW } from '@roma-cognita/world'
import type { Place } from '@roma-cognita/schema'
import { servianCourse } from './servian.ts'
import {
  type Ground,
  itinere,
  overGround,
  cutByWall,
  onRoads,
  streetLines,
  TAKEN_UP,
  trimEnd,
  waysOut,
} from './streets.ts'
import {
  distToRing,
  EDGE_CLAMP_M,
  FIELDS_REACH_M,
  LANE_CLAMP_M,
  layFields,
  recordedGrounds,
} from './fields.ts'
import { ancientGround, capRidges } from './ground.ts'
import { ISLAND, islandAt, islandRing, shipShore } from './island.ts'
import { dockWays, layWharves, troddenBehind } from './wharf.ts'
import { bankOf, endsOf, fitRiver, landings, placeBridges } from './bridges.ts'
import { COURSES } from './aqueducts.ts'
import { courseOver } from './riverside.ts'
import { DESIGNS, designFootprints } from './designs.ts'
import {
  aggerDitches,
  ditchRoad,
  bakeModel,
  builtGround,
  gardenedGround,
  greenGround,
  marketGround,
  RIVER_LOW_M,
  writeGround,
} from './model.ts'
import { CACHE_DIR } from '../load.ts'
import { cityName } from '../names.ts'

const CACHE = join(CACHE_DIR, 'mapterhorn-rome')
const TEXEL_M = 4
/**
 * A bank an ancient quay held, where the river's outline today wanders over its line,
 * lon/lat: the ground behind its wall (`ring`), filled to `level`, and the water at its
 * foot (`front`). The Forum Boarium's embankment was a wall 200 m long whose line is not
 * published in detail, so it is drawn straight (designs/south.ts).
 */
const BANKED: {
  ring: [number, number][]
  front: [number, number][]
  level: number
}[] = [
  {
    ring: [
      [12.4799, 41.88928],
      [12.4801, 41.88759],
      [12.4806, 41.88762],
      [12.4804, 41.8893],
    ],
    front: [
      [12.4799, 41.88928],
      [12.4801, 41.88759],
      [12.4798, 41.88757],
      [12.4796, 41.88926],
    ],
    level: 12,
  },
  // Before the villa under the Farnesina, whose garden the river has since cut away: the bank
  // where Lanciani drew it (Forma Urbis Romae, sheet 20), about 28 m out from the villa's bow.
  {
    ring: [
      [12.465999, 41.895411],
      [12.466411, 41.895354],
      [12.467374, 41.894929],
      [12.467433, 41.894592],
      [12.467162, 41.894441],
      [12.465865, 41.895117],
    ],
    front: [
      [12.466411, 41.895354],
      [12.467374, 41.894929],
      [12.467463, 41.895035],
      [12.4665, 41.89546],
    ],
    level: 12,
  },
]
/** Holes in the river's outline smaller than this, m², are not islands (the Tiber Island is 28,000). */
const MIN_ISLET_M2 = 2000
/**
 * The grid, lon/lat: the city, the Campus Martius and the Janiculum across the river,
 * the Marcia's arcade out to Capannelle (aqueducts.ts),
 * with room for the country round them, which the shader thins out towards its edge
 * (rome/fields.ts `thinAt`).
 */
const LON = [12.447, 12.585]
const LAT = [41.826, 41.924]
const DEM_ZOOM = 13
const SMOOTH_M = 45
/** The Capitol's ground is smoothed over this instead, out to `r` from its middle (lon/lat). */
const SHARP_M = 14
const CAPITOL = { at: [12.4826, 41.8937] as [number, number], r: 260 }
const CITY_CLAMP_M = 48
/** How far off the wall's middle a street or a plot keeps, metres: a reasonable guess, its foot kept open. */
const WALL_FOOT_M = 13
/** The line that far outside the wall, taken in chords and rounded, so it runs clean and its bends do not fold. */
function footOf(circuit: Pt[]): Pt[] {
  const n = circuit.length
  const foot: Pt[] = []
  for (let i = 0; i < n; i += 4) {
    const [p, q] = [circuit[(i + n - 5) % n], circuit[(i + 5) % n]]
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    foot.push([
      circuit[i][0] + ((q[1] - p[1]) / l) * WALL_FOOT_M,
      circuit[i][1] - ((q[0] - p[0]) / l) * WALL_FOOT_M,
    ])
  }
  const m = foot.length
  const round = foot.map(([x, y], i): Pt => {
    const [p, q] = [foot[(i + m - 1) % m], foot[(i + 1) % m]]
    return [(p[0] + 2 * x + q[0]) / 4, (p[1] + 2 * y + q[1]) / 4]
  })
  return [...round, round[0]]
}
/** The river's level is read from the ground under it this near everything on the plan, metres. */
const PLATE_REACH_M = 420
/** The plate's edge is measured from the circuit, out to this. */
const REACH_CLAMP_M = 1400
/**
 * The river's signed distance is clamped at this: past the top of its bank on land
 * (fields.ts `RIVERSIDE_M`), and nearly to its middle in the water, for its depth.
 */
const RIVER_CLAMP_M = 40
/** From how far off the river the excavated valleys take their ground whole, metres. */
const ANCIENT_FROM_RIVER_M = 16
const STREET_CLAMP_M = 12
/** The Forum's square's signed distance field is clamped at this. */
const SQUARE_CLAMP_M = 16
/** The roads' distance field, for the plots that front them (fields.ts), is clamped at this. */
const ROAD_CLAMP_M = 40
/**
 * The open ground of the Campus Martius, lon/lat: the plain between the Via Flaminia
 * and the river, from the Capitol's foot and the Circus Flaminius (the Prata
 * Flaminia) north, "consecrated to Mars as a meadow for horses and the most suitable
 * drill-field for the youth", where a crop once sown was thrown into the river as
 * accursed (Dionysius 5.13.2–3; Platner & Ashby, Campus Martius, pp. 91–94, Circus
 * Flaminius, p. 111). Public land, left open, not farmed; the monuments built on it
 * stand in its grass. The outline is loose: it is drawn over the river's bend on the
 * west, since the Campus was all the level ground to the Tiber, and the open ground
 * stops at the river and the wall; its east edge runs along the Via Flaminia's line
 * (which ends short of its north edge), and its north edge wanders.
 */
const CAMPUS_OPEN: [number, number][] = [
  [12.468, 41.891],
  [12.4795, 41.8895],
  [12.4838, 41.8935],
  [12.483, 41.896],
  [12.4823, 41.8978],
  [12.4758, 41.9115],
  [12.4715, 41.9115],
  [12.461, 41.905],
  [12.461, 41.897],
]
/**
 * The south of it, lon/lat, worn earth rather than turf: "a zone of urban grandeur" by
 * the 2nd century BCE (Digital Augustan Rome, Campus Flaminius). The Largo Argentina
 * stood on "terra battuta e ghiaia" before its paving (Sovrintendenza Capitolina), and
 * the Circus Flaminius was beaten earth until Augustus (Montalbano, p. 145 n. 714); that
 * the ground between them was too is inferred. Its north edge runs just north of the
 * Largo's temples and by the south wall of the later Diribitorium, under the Corso
 * Vittorio Emanuele; no source draws the line. Its west edge is a guess: nothing is
 * known of the ground there before Pompey.
 */
const CAMPUS_WORN: [number, number][] = [
  [12.4722, 41.8915],
  [12.4722, 41.8952],
  [12.4745, 41.8958],
  [12.4768, 41.8962],
  [12.479, 41.8964],
  [12.4835, 41.8966],
  [12.4845, 41.8885],
  [12.475, 41.8885],
]
/**
 * The ground outside the Porta Flumentana, lon/lat, trodden bare like the rest: Varro takes it as
 * known that people had their buildings there (Res Rusticae 3.2.6). From the river harbour to
 * the city wall, and up to the Forum Holitorium; its edge is a guess.
 */
const FLUMENTANA_TRODDEN: [number, number][] = [
  [12.4796, 41.8908],
  [12.48094, 41.89085],
  [12.48104, 41.8896],
  [12.4801, 41.8894],
  [12.47975, 41.8898],
]
/**
 * The streets, yards and markets round the Circus Flaminius and the Forum Holitorium, lon/lat,
 * trodden bare as the walled city's are: the ground between the Capitol, the Forum Boarium and
 * the Tiber was mostly built up by the middle Republic (LaboratorioRoma, Teatro di Marcello). Its
 * edge is that of the quarters there (model.ts `QUARTERS`), and as much a guess.
 */
const CIRCUS_TRODDEN: [number, number][] = [
  [12.48099, 41.89105],
  [12.48079, 41.89139],
  [12.48073, 41.89172],
  [12.48054, 41.89237],
  [12.48077, 41.89298],
  [12.4808, 41.89328],
  [12.47975, 41.89362],
  [12.47881, 41.89381],
  [12.47844, 41.894],
  [12.47666, 41.89396],
  [12.47597, 41.89371],
  [12.47584, 41.8929],
  [12.47558, 41.89254],
  [12.47566, 41.89184],
  [12.47667, 41.89181],
  [12.4777, 41.8917],
  [12.47827, 41.89158],
  [12.4786, 41.89141],
  [12.47883, 41.89121],
  [12.47955, 41.89075],
  [12.48029, 41.89076],
]
/** Where the Campus Martius is (Platner & Ashby's point): its open ground is on this side of the river. */
const CAMPUS_AT: [number, number] = [12.4755, 41.9005]
/** The street field's code for a generated main street (plate-0 alpha). */
const MAIN_STREET = 223
/** Half a paved street's width, metres: a way of earth stops as far again from it, so that it gives way at its edge. */
const STREET_HALF_M = 3.5
/** A road's code, its line known; and a street's or a road's taken off it where the line is a guess. */
const ROAD = 159
const STREET = 255
const GUESSED_ROAD = 16
const GUESSED_STREET = 64
/**
 * The street field's codes for a way of trodden earth, under 128 (rome/shading.ts reads
 * them): in 32 steps up to 8 m how far off the nearest paving is, the last for farther;
 * 32 more where that paving is a road's, which is wider; and 64 more for a way to a
 * bridge built within the years shown, which is not there before it. The two fields meet
 * wherever a way joins a street, and a texel is too coarse to draw their edge by.
 */
const EARTH = { steps: 32, reach: 8, road: 32, later: 64 }
const earthCode = (toPaving: number, road: boolean, later: boolean) =>
  Math.round(Math.min(1, toPaving / EARTH.reach) * (EARTH.steps - 1)) +
  (road ? EARTH.road : 0) +
  (later ? EARTH.later : 0)
/**
 * The same for a narrow one (`WAY_HALF_M`), from here up: its last step is never used, which
 * leaves the codes of the paved streets between free.
 */
const NARROW_EARTH = 160
const narrowCode = (toPaving: number, road: boolean) =>
  NARROW_EARTH +
  Math.min(EARTH.steps - 2, earthCode(toPaving, false, false)) +
  (road ? EARTH.road : 0)
/** Half a road's width as it is drawn, or a way's of earth, metres (rome/shading.ts). */
const ROAD_HALF_M = 5
/**
 * Half the width of a way of earth that no source gives, where a road must have run but its
 * course is not recorded: out of a gate, and along the agger's ditch. A guess: room for two
 * carts to pass, where the roads the sources know are drawn `ROAD_HALF_M` (the engine's
 * shading.ts has it too).
 */
const WAY_HALF_M = 2.4
/** The grass left along a road of earth before the plots begin, metres. */
const VERGE_M = 2.5
/**
 * How far out an open square's worn ground is drawn, metres: the shading fades it over
 * its last 24 (shading.ts `walled`), so it is whole to near the square's edge.
 */
const SQUARE_WORN_M = 14
/** A hill's name goes on its highest ground within this of its location. */
const SUMMIT_SEARCH_M = 150
/**
 * How each hill's name lies, as an engraver sets it along the hill: turned from level
 * (degrees, anticlockwise) to its long axis, and bowed up in the middle by this much
 * of its length. Set by hand from the hills' shapes, since the smoothed modern ground
 * runs the Quirinal, Viminal and Esquiline together into one tableland. Kept within
 * about 30° of level so that no name reads steeply; the Janiculum's ridge runs nearer
 * north to south than that.
 */
const HILL_COURSE: Record<string, [number, number]> = {
  'mons-capitolinus': [0, 0.03],
  'mons-palatinus': [-15, 0.04],
  'mons-aventinus': [-30, 0.05],
  'mons-caelius': [-10, 0.04],
  esquiliae: [0, 0.04],
  'collis-viminalis': [30, 0.03],
  'collis-quirinalis': [32, 0.05],
  ianiculum: [-28, 0.04],
  'mons-oppius': [15, 0.03],
  'mons-cispius': [10, 0.03],
  'velia-roma': [25, 0],
}
/**
 * The Tiber's name is lettered along a course placed by hand, as the sea names' are
 * (labels/seas.ts): the near-level reach below the Ponte Umberto, lon/lat, west to
 * east. The build checks it lies on the water.
 */
const TIBER_COURSE: [number, number][] = [
  [12.4662, 41.9018],
  [12.47, 41.9023],
]
/** Spurs of a larger hill are lettered smaller than the hills themselves. */
const SPURS = new Set(['mons-oppius', 'mons-cispius', 'velia-roma'])
/**
 * Hills lettered at their record's location, not their summit: the Velia is a saddle,
 * and the Esquiline's name covers its two spurs, so it goes where they meet.
 */
const FIXED = new Set(['velia-roma', 'esquiliae'])
/**
 * Where a name is set somewhere other than its record's location, lon/lat. The
 * Capitol's goes on the Arx, its northern summit, as engraved plans often set it,
 * leaving the southern summit to the temple of Jupiter and the Tabularium below it.
 */
const LETTER_AT: Record<string, [number, number]> = {
  'mons-capitolinus': [12.4818, 41.8943],
}
/** Placement order: hills, spurs, quarters. */
const rank = (p: Place) => (p.kind === 'hill' ? (SPURS.has(p.id) ? 1 : 0) : 2)

type Pt = [number, number]

export async function bakePlate(
  out: string,
  river: Pt[][][],
  /** The river's course, downstream, lon/lat. */
  riverLine: Pt[],
  streetGeometry: Map<string, [number, number][][]>,
  places: Map<string, Place>,
  outlines: { id: string; kind: string; polys: Pt[][][] }[],
  groundOutlines: Map<string, Pt[][][]>,
) {
  const corners = [
    projection.forward(LON[0], LAT[0]),
    projection.forward(LON[1], LAT[0]),
    projection.forward(LON[0], LAT[1]),
    projection.forward(LON[1], LAT[1]),
  ]
  const x0 = Math.floor(Math.min(...corners.map((c) => c[0])) / TEXEL_M) * TEXEL_M
  const y0 = Math.floor(Math.min(...corners.map((c) => c[1])) / TEXEL_M) * TEXEL_M
  const width = Math.ceil((Math.max(...corners.map((c) => c[0])) - x0) / TEXEL_M)
  const height = Math.ceil((Math.max(...corners.map((c) => c[1])) - y0) / TEXEL_M)
  const y1 = y0 + height * TEXEL_M
  /** Plane position of a texel centre; row 0 is the north edge. */
  const at = (c: number, r: number): Pt => [
    x0 + (c + 0.5) * TEXEL_M,
    y1 - (r + 0.5) * TEXEL_M,
  ]

  // --- relief ---------------------------------------------------------------------
  // The plane rectangle reaches a little past the lon/lat box at its corners.
  const reach = [
    at(0, 0),
    at(width - 1, 0),
    at(0, height - 1),
    at(width - 1, height - 1),
  ].map((q) => projection.inverse(...q))
  const dem = await demSampler(
    [Math.min(...reach.map((q) => q[0])), Math.max(...reach.map((q) => q[0]))],
    [Math.min(...reach.map((q) => q[1])), Math.max(...reach.map((q) => q[1]))],
  )
  const h = new Float32Array(width * height)
  for (let r = 0; r < height; r++)
    for (let c = 0; c < width; c++) {
      const [lon, lat] = projection.inverse(...at(c, r))
      h[r * width + c] = dem(lon, lat)
    }
  const smooth = blur(h, width, height, SMOOTH_M / TEXEL_M)
  // The Capitol smoothed less: its cliffs were steep, and over it the modern
  // buildings the smoothing hides are few; smoothed over SMOOTH_M its summits stand
  // several metres short and its brows spread far down its slopes.
  {
    const sharp = blur(h, width, height, SHARP_M / TEXEL_M)
    const [cx, cy] = projection.forward(...CAPITOL.at)
    for (let r = 0; r < height; r++)
      for (let c = 0; c < width; c++) {
        const [x, y] = at(c, r)
        const d = Math.hypot(x - cx, y - cy)
        if (d > CAPITOL.r) continue
        const t = 1 - Math.min(1, Math.max(0, (d - CAPITOL.r * 0.6) / (CAPITOL.r * 0.4)))
        const k = r * width + c
        smooth[k] += (Math.max(smooth[k], sharp[k]) - smooth[k]) * t * t * (3 - 2 * t)
      }
  }

  // --- the walled city and the river ------------------------------------------------
  // Without the small holes in the modern river's outline: the piers of today's
  // bridges, the islet under the Pons Fabricius and the Ponte Rotto's ruin, which
  // were none of them dry ground in the Republic.
  let riverPolys = river
    .map((poly) =>
      poly
        .map((ring) => ring.map(([lon, lat]) => projection.forward(lon, lat)))
        .filter((ring) => Math.abs(ringArea(ring)) >= MIN_ISLET_M2),
    )
    .filter((poly) => poly.length > 0)
  // The Tiber Island's shore as the ship's sides, not the modern embankment's steps
  // (island.ts).
  const island = places.get(ISLAND)
  if (island) {
    for (const poly of riverPolys) {
      const i = islandRing(poly, islandAt(island.location))
      if (i > 0) poly[i] = shipShore(poly[i], island.location)
    }
  }
  // The bridges at their sourced size, and the river's banks moved to meet them
  // (bridges.ts).
  const wetIn = (rings: Pt[][]) => (p: Pt) =>
    rings.filter((r) => inRing(p, r)).length % 2 === 1
  const bridges = placeBridges(places, outlines, wetIn(riverPolys.flat()))
  const isles = island
    ? riverPolys.flatMap((poly) => {
        const i = islandRing(poly, islandAt(island.location))
        return i > 0 ? [poly[i]] : []
      })
    : []
  riverPolys = fitRiver(riverPolys, bridges, (id) => DESIGNS[id].size?.[0] ?? 8, isles)
  // The bank where an ancient quay held it: water to the wall's foot, ground behind it.
  const banked = BANKED.map((b) => ({
    level: b.level,
    pts: b.ring.map(([lon, lat]) => projection.forward(lon, lat)),
    front: b.front.map(([lon, lat]) => projection.forward(lon, lat)),
  }))
  for (const { pts, front } of banked)
    riverPolys = polygonClipping.difference(
      polygonClipping.union(riverPolys as Polygon[], [front] as Polygon),
      [pts] as Polygon,
    ) as Pt[][][]
  for (const b of bridges)
    if (Math.abs(b.moved) > 0.5)
      console.log(
        `model: ${b.id}: its banks moved ${Math.abs(b.moved).toFixed(1)} m ${b.moved > 0 ? 'back' : 'out'} on each side to meet its ${b.water.toFixed(1)} m of arches and piers`,
      )
  const riverRings = riverPolys.flat()
  // The quays along the river port, and the ways worn round its docks (wharf.ts).
  const wharves = layWharves(riverRings)
  const ways = dockWays(wharves)
  // The wall's course, SITAR's (servian.ts): the walled city is what it encloses.
  const course = servianCourse()
  const circuitRing = course.ring
  const circuit = circuitRing.slice(0, -1)
  const gateAt = new Map(course.gates.map((g) => [g.name, g]))

  const grid = { x0, y1, width, height, texel: TEXEL_M }
  const water = signedField(grid, riverRings, RIVER_CLAMP_M)

  // The ground behind those quays filled to their strip's level.
  for (const { pts, level } of banked)
    for (let r = 0; r < height; r++)
      for (let c = 0; c < width; c++) {
        const p: Pt = [x0 + (c + 0.5) * TEXEL_M, y1 - (r + 0.5) * TEXEL_M]
        if (!inRing(p, pts)) continue
        const k = r * width + c
        h[k] = Math.max(h[k], level)
        smooth[k] = Math.max(smooth[k], level)
      }

  // --- the ancient ground ------------------------------------------------------------
  // The valley floors set to the ground the excavations found walked on in the late
  // Republic (ground.ts); the terrain as it is elsewhere, and in the river, whose
  // level is its own.
  // Whole on land from ANCIENT_FROM_RIVER_M off the water, and
  // fading to nothing 4 m off it.
  const ancient = ancientGround(grid, smooth)
  for (let i = 0; i < h.length; i++) {
    const k =
      ancient.change[i] *
      Math.min(1, Math.max(0, (water[i] - 4) / (ANCIENT_FROM_RIVER_M - 4)))
    h[i] += k
    smooth[i] += k
  }
  // The ridges capped on the valleys' ground, on land.
  const ridges = capRidges(grid, smooth, water)
  for (let i = 0; i < h.length; i++) {
    if (water[i] <= 4) continue
    h[i] += ridges.change[i]
    smooth[i] += ridges.change[i]
  }
  for (const f of [...ancient.found, ...ridges.found])
    console.log(
      `  ground: ${f.what.split(':')[0]}: ${f.floor.toFixed(1)} m today, ${f.level.toFixed(1)} m then (${f.change.toFixed(1)} m)`,
    )
  // A street drawn from the evidence keeps to the ground and off the monuments: their
  // outlines, the temples placed by a point (about as far round as one stands), and
  // the river.
  const outlined = new Set(outlines.map((o) => o.id))
  const pointTemples = [...places.values()]
    .filter((p) => p.kind === 'temple' && p.within === 'roma' && !outlined.has(p.id))
    .map((p) => projection.forward(...p.location))
  // The designed buildings with a size of their own keep the streets off them too
  // (designs.ts), and the plate reaches round them.
  const designed = designFootprints(places).filter(
    // Not a basin's, whose ground was the country's before it.
    (d) => places.get(d.id)!.kind !== 'bridge' && !DESIGNS[d.id]?.pool,
  )
  const monumentRings = [
    ...outlines.flatMap((o) => o.polys.map((poly) => poly[0])),
    ...designed.map((d) => d.ring),
  ]
  // Those the country keeps open ground round (fields.ts): not the city's wall, which
  // has a strip of its own (`foot`).
  const cleared = [
    ...outlines
      .filter((o) => o.kind !== 'city-wall')
      .flatMap((o) => o.polys.map((poly) => poly[0])),
    ...designed.map((d) => d.ring),
  ]
  // The roads out of the city are routed over kilometres, so what they keep off is
  // looked up in bands rather than tested against every ring's every edge.
  const inMonument = insideAny(monumentRings)
  const inRiver = insideAny(riverRings)
  const [gx1, gy0] = [x0 + width * TEXEL_M, y0]
  /** On the board, or near enough that the plots on it face a road there. */
  const onGrid = (q: Pt) =>
    q[0] > x0 - 2000 && q[0] < gx1 + 2000 && q[1] > gy0 - 2000 && q[1] < y1 + 2000
  /** In the river, or on its sloping bank. */
  const onBank = (x: number, y: number) => {
    const c = Math.floor((x - x0) / TEXEL_M)
    const r = Math.floor((y1 - y) / TEXEL_M)
    return c >= 0 && r >= 0 && c < width && r < height
      ? water[r * width + c] < BANK_M
      : inRiver(x, y)
  }
  const city = signedField(grid, [circuitRing], CITY_CLAMP_M)
  /** On the wall or at its foot, where a street comes only at a gate. */
  const atWall = (x: number, y: number) => {
    const c = Math.floor((x - x0) / TEXEL_M)
    const r = Math.floor((y1 - y) / TEXEL_M)
    return (
      c >= 0 &&
      r >= 0 &&
      c < width &&
      r < height &&
      Math.abs(city[r * width + c]) < WALL_FOOT_M
    )
  }
  const streetGround: Ground = {
    onBoard: onGrid,
    height: (x, y) => {
      const c = Math.min(width - 1, Math.max(0, Math.round((x - x0) / TEXEL_M - 0.5)))
      const r = Math.min(height - 1, Math.max(0, Math.round((y1 - y) / TEXEL_M - 0.5)))
      return smooth[r * width + c]
    },
    keepOff: (x, y) =>
      pointTemples.some((q) => Math.hypot(q[0] - x, q[1] - y) < 14) ||
      inMonument(x, y) ||
      atWall(x, y) ||
      onBank(x, y),
  }
  // The plate reaches round everything on the plan, not just the walled city: the
  // Campus Martius, the Janiculum and the Mausoleum lie well outside the wall.
  // An aqueduct's record stands where its remains are, which may be far out; its
  // course near the city is what the plate reaches round.
  const planned = [
    ...[...places.values()]
      .filter((p) => p.within === 'roma' && p.kind !== 'aqueduct')
      .map((p) => projection.forward(...p.location)),
    ...COURSES.flatMap((c) => c.pts.map((q) => projection.forward(...q.at))),
    // With room round each, so the Tiber hands over to the map's river line beyond
    // them, not under them (rome/shading.ts `tiberReach`).
    ...designed.flatMap((d) => {
      const [cx, cy] = [d.ring[0][0] + d.ring[2][0], d.ring[0][1] + d.ring[2][1]].map(
        (v) => v / 2,
      )
      return d.ring.map(([x, y]) => {
        const l = Math.hypot(x - cx, y - cy) || 1
        return [x + ((x - cx) / l) * 250, y + ((y - cy) / l) * 250] as [number, number]
      })
    }),
  ]
  const hull = convexHull([...circuit, ...planned])
  const reachField = signedField(grid, [[...hull, hull[0]]], REACH_CLAMP_M)
  // The river's level, as the model takes it: the lowest tenth of the ground under it
  // within the plan, where the model stands (the board carries it kilometres beyond).
  const onRiver = [
    ...h.filter((_, i) => water[i] < -4 && reachField[i] < PLATE_REACH_M),
  ].sort((a, b) => a - b)
  const riverHigh = onRiver[Math.floor(onRiver.length * 0.1)] ?? 8
  const bridgeEnds = bridges
    .filter((b) => !b.after)
    .flatMap((b) =>
      endsOf(b, DESIGNS[b.id], (s) =>
        Math.max(
          1,
          bankOf(b, s, ([x, y]) => streetGround.height(x, y)) - (riverHigh - RIVER_LOW_M),
        ),
      ).map((e) => ({ id: b.id, ...e })),
    )
  const streets = streetLines(
    streetGeometry,
    places,
    circuitRing,
    gateAt,
    streetGround,
    bridgeEnds,
  )
  // The open squares outside the wall that were trodden earth (designs.ts `square`):
  // the ground there is drawn as the walled city's, worn at its edges into the grass.
  const squares = designed
    .filter(({ id }) => {
      const d = DESIGNS[id] as { model: string; paving?: string }
      return d.model === 'square' && d.paving === 'earth'
    })
    .map((d) => d.ring)
  const worn = [
    ...designed.flatMap((d) => (d.worn ? [d.worn] : [])),
    ...wharves.map(troddenBehind),
    ways.trodden,
    CIRCUS_TRODDEN.map(([lon, lat]) => projection.forward(lon, lat)),
    FLUMENTANA_TRODDEN.map(([lon, lat]) => projection.forward(lon, lat)),
  ]
  // The ways from the bridges' ends, and the docks', to the streets nearest them
  // (bridges.ts `landings`).
  const isle = places.get(ISLAND)
  const isleShore = isle ? islandRing(riverRings, islandAt(isle.location)) : -1
  // They cross the open squares, and the bridges' own ramps.
  const inBuilding = insideAny([
    ...outlines
      .filter((o) => o.kind !== 'bridge')
      .flatMap((o) => o.polys.map((poly) => poly[0])),
    ...designed
      .filter(({ id }) => (DESIGNS[id] as { model: string }).model !== 'square')
      .map((d) => d.ring),
  ])
  const landingGround: Ground = {
    ...streetGround,
    keepOff: (x, y) =>
      pointTemples.some((q) => Math.hypot(q[0] - x, q[1] - y) < 14) ||
      inBuilding(x, y) ||
      atWall(x, y) ||
      onBank(x, y),
  }
  const firstYear = (id: string) => places.get(id)?.from.year ?? -Infinity
  const ends = landings(
    [
      // A bridge the Campus' own paths lead to has them (campus.ts).
      ...bridgeEnds.filter(
        ({ id }) => !PATHS.some((c) => c.kind === 'path' && c.id === id),
      ),
      ...ways.ends.map((end) => ({ end, id: 'a dock' })),
    ],
    streets.map((l) => l.pts),
    (p) => inRiver(...p) || (isleShore >= 0 && inRing(p, riverRings[isleShore])),
    ([x, y]) => landingGround.keepOff(x, y),
    (a, b) => overGround(a, b, landingGround),
  ).map(({ id, pts }) => ({ id, pts: trimEnd(pts, 2 * STREET_HALF_M) }))
  // The ways to a bridge built within the years shown are worn from its first year on.
  const laterWays = ends.filter(({ id }) => firstYear(id) > WINDOW[0])
  const laterFrom = [...new Set(laterWays.map(({ id }) => firstYear(id)))]
  if (laterFrom.length > 1)
    throw new Error('plate: ways to bridges of two years; the shading takes one')
  const later = new Set(laterWays.map(({ pts }) => pts))
  const landed = ends.map(({ pts }) => pts)
  for (const { id, pts: l } of ends)
    console.log(
      `  a way from ${id} to the nearest street, ${l
        .slice(1)
        .reduce((m, q, i) => m + Math.hypot(q[0] - l[i][0], q[1] - l[i][1]), 0)
        .toFixed(0)} m`,
    )
  // The docks' own, but where a road or a street already runs: goods went by it.
  const pavedLines = streets.filter((l) => !l.earth).map((l) => l.pts)
  landed.push(...ways.lines.flatMap((l) => clearOfRoads(l, pavedLines)))
  // The road along the outer brink of the agger's ditch, and a way out of each gate
  // that no recorded road leaves by.
  const outside = (p: Pt) => !inRing(p, circuitRing)
  const outer = streets.filter((l) => l.pts.some(outside)).map((l) => l.pts)
  const brink = onRoads(ditchRoad(course), outer)
  const narrow = [trimEnd(trimEnd(brink, 2 * STREET_HALF_M).reverse(), 2 * STREET_HALF_M)]
  const clearOfWall = (p: Pt) => outside(p) && !atWall(...p)
  for (const w of waysOut(course.gates, [...outer, brink], clearOfWall, (a, b) =>
    overGround(a, b, landingGround),
  )) {
    console.log(`  a way from the ${w.gate} to the nearest road outside`)
    narrow.push(trimEnd(w.pts, STREET_HALF_M))
  }
  landed.push(...narrow)
  const isNarrow = new Set(narrow)
  const cut = cutByWall(
    [...streets, ...landed.map((pts) => ({ id: 'a way', pts }))],
    circuitRing,
    course.gates,
  )
  if (cut.length) throw new Error(`plate: ${cut.join('; ')}`)
  const overRiver = builtGround().flatMap((ring) =>
    overTiber(ring, riverPolys, circuitRing),
  )
  const built = builtGround().flatMap((ring) =>
    (
      polygonClipping.difference(
        [[...ring, ring[0]]] as Polygon,
        overRiver.map((r) => [r]) as Polygon[],
      ) as Pt[][][]
    ).map((poly) => poly[0]),
  )
  // The Emporium's streets and yards are trodden earth too.
  const trodden = signedField(grid, [...squares, ...worn, ...built], CITY_CLAMP_M, true)
  // --- the country ---------------------------------------------------------------------
  // The roads the plots face: the plan's, and the map's own (Itiner-e) across the grid,
  // but for those the plan takes up (streets.ts TAKEN_UP) and Itiner-e's lines into the
  // middle of the city, which are no road anyone surveyed.
  const forum = projection.forward(12.48628, 41.89202)
  const roads = [
    // (No plots face the roads of earth across the Campus' open ground.)
    ...streets.filter((l) => l.road && !l.earth).map((l) => l.pts),
    ...[...itinere()]
      .filter(([name]) => !TAKEN_UP.has(name))
      .flatMap(([, lines]) => lines.map((l) => l.pts))
      .filter((l) => l.some(onGrid))
      .filter((l) => !l.some((q) => Math.hypot(q[0] - forum[0], q[1] - forum[1]) < 150)),
  ]
  const roadField = unsignedField(
    grid,
    roads.flatMap((l) => l.slice(1).map((q, i) => [l[i], q] as [Pt, Pt])),
    ROAD_CLAMP_M,
  ).d
  const grounds = recordedGrounds(places, groundOutlines)
  // The streams and paths of the Campus, and how wet its grass lies (campus.ts).
  const pavedSegs = streets
    .filter((l) => !l.earth)
    .flatMap((l) => l.pts.slice(1).map((q, i) => [l.pts[i], q] as [Pt, Pt]))
  const waysSegs = [...streets.filter((l) => l.earth).map((l) => l.pts), ...landed].flatMap(
    (l) => l.slice(1).map((q, i) => [l[i], q] as [Pt, Pt]),
  )
  const toPaved = unsignedField(grid, pavedSegs, STREET_CLAMP_M).d
  const toEarthWay = unsignedField(grid, waysSegs, STREET_CLAMP_M).d
  const texel = ([x, y]: Pt) =>
    Math.floor((y1 - y) / TEXEL_M) * width + Math.floor((x - x0) / TEXEL_M)
  const ribbons = layRibbons(
    places,
    (p) => water[texel(p)],
    (p) => toPaved[texel(p)],
  )
  const wet = wetness(
    ribbons,
    grounds
      .filter((gr) => gr.kind === 'marsh' || gr.id === 'silvae-mausolei-augusti')
      .map((gr) => gr.ring),
  )
  const toRibbon = toRibbons(ribbons, (r) => r.kind !== 'hollow')
  const covered = insideAny(designed.flatMap((d) => (d.covers ? [d.covers] : [])))
  const fields = layFields({
    turf: {
      wet,
      grown: (p) =>
        toRibbon(p) > 3 &&
        toPaved[texel(p)] > 7 &&
        toEarthWay[texel(p)] > 6 &&
        !covered(p[0], p[1]),
    },
    grid,
    smooth,
    water,
    city,
    reach: reachField,
    roadDist: roadField,
    roads,
    circuit: circuitRing,
    riverRings,
    waterLevel: riverHigh,
    monuments: [...cleared, ...bridgeEnds.map((e) => e.ramp)],
    built,
    green: greenGround(),
    gardened: gardenedGround(),
    markets: [
      ...marketGround(places),
      ...built,
      ...squares,
      ...wharves.map(troddenBehind),
      ways.trodden,
    ],
    open: [
      {
        ring: CAMPUS_OPEN.map(([lon, lat]) => projection.forward(lon, lat)),
        at: projection.forward(...CAMPUS_AT),
        wobble: 30,
      },
      // The agger's ditch, turf down its sides.
      ...aggerDitches(course).map((d) => ({ ...d, wobble: 0, across: true })),
    ],
    ways: [...streets.filter((l) => l.earth).map((l) => l.pts), ...landed].map((line) => ({
      line,
      half: (isNarrow.has(line) ? WAY_HALF_M : ROAD_HALF_M) + VERGE_M,
    })),
    rock: designed.flatMap((d) => d.crag ?? []),
    foot: footOf(circuit),
    island: isleShore >= 0 ? riverRings[isleShore] : undefined,
    worn: [CAMPUS_WORN.map(([lon, lat]) => projection.forward(lon, lat))],
    grounds,
  })

  // --- the model --------------------------------------------------------------------
  const model = bakeModel({
    out,
    grid,
    raw: h,
    smooth,
    circuit: circuitRing,
    course,
    streets,
    riverRings,
    overRiver,
    riverCourse: courseOver(
      riverLine.map((q) => projection.forward(...q)),
      grid,
    ),
    bridges,
    landings: landed,
    wharves,
    water,
    reach: reachField,
    reachM: PLATE_REACH_M,
    outlines,
    places,
    fields,
    grounds,
    ribbons,
  })
  const shadowAt = (i: number) => model.shadow[i]

  // The paved ways: the recorded streets and roads, and the generated main streets,
  // which were paved in basalt as the city's streets were from 174 BCE (Livy 41.27);
  // the lanes between are trodden earth.
  const fieldOf = (lines: { pts: Pt[]; code: number }[]) => {
    const segs = lines.flatMap(({ pts, code }) =>
      pts.slice(1).map((q, i) => ({ seg: [pts[i], q] as [Pt, Pt], code })),
    )
    return unsignedField(
      grid,
      segs.map((x) => x.seg),
      STREET_CLAMP_M,
      segs.map((x) => x.code),
    )
  }
  const pavedField = fieldOf([
    ...streets
      .filter((l) => !l.earth)
      .map((l) => ({
        pts: l.pts,
        code: l.road
          ? ROAD - (l.known ? 0 : GUESSED_ROAD)
          : STREET - (l.known ? 0 : GUESSED_STREET),
      })),
    ...model.mains.map((pts) => ({ pts, code: MAIN_STREET })),
  ])
  const earthField = fieldOf([
    ...streets.filter((l) => l.earth).map((l) => ({ pts: l.pts, code: 0 })),
    ...landed
      .filter((l) => !isNarrow.has(l))
      .map((pts) => ({ pts, code: later.has(pts) ? 1 : 0 })),
  ])
  const narrowField = fieldOf(narrow.map((pts) => ({ pts, code: 0 })))

  // Where the evidence for a road of earth gives out in the open, it is lost in the
  // grass by degrees: a square end would say it stopped there.
  const others = (own: Pt[]) =>
    [...streets.map((l) => l.pts), ...landed].filter((l) => l !== own)
  for (const { pts } of streets.filter((l) => l.earth))
    for (const end of [pts[0], pts[pts.length - 1]]) {
      const joined = others(pts).some((l) =>
        l.slice(1).some((q, i) => segDist(end, l[i], q) < 2 * ROAD_HALF_M),
      )
      if (joined || inRing(end, circuitRing)) continue
      const n = Math.ceil(LOST_M / TEXEL_M)
      const [c, r] = [(end[0] - x0) / TEXEL_M, (y1 - end[1]) / TEXEL_M].map(Math.floor)
      for (let j = Math.max(0, r - n); j <= Math.min(height - 1, r + n); j++)
        for (let i = Math.max(0, c - n); i <= Math.min(width - 1, c + n); i++) {
          const away = Math.hypot(i - c, j - r) * TEXEL_M
          const k = j * width + i
          earthField.d[k] = Math.min(
            STREET_CLAMP_M,
            earthField.d[k] + Math.max(0, 1 - away / LOST_M) * 2 * ROAD_HALF_M,
          )
        }
    }

  // Where a narrow way's edge is the nearer, the texel is that way's.
  const narrowAt = new Uint8Array(width * height)
  for (let i = 0; i < width * height; i++) {
    const d = narrowField.d[i]
    if (d < STREET_CLAMP_M && d - WAY_HALF_M < earthField.d[i] - ROAD_HALF_M)
      ((earthField.d[i] = d), (narrowAt[i] = 1))
  }

  const img0 = new Uint8Array(width * height * 4)
  const img1 = new Uint8Array(width * height * 4)
  const unsigned = (d: number, clamp: number) => Math.round(Math.min(1, d / clamp) * 255)
  const signed = (d: number, clamp: number) =>
    Math.round(128 + Math.max(-1, Math.min(1, d / clamp)) * 127)
  // No street is painted under a building: where a recorded street's line or a main
  // street's runs across a monument's footprint, it stops at its edge (DESIGN.md §7.7).
  const offStreet = (i: number) => {
    pavedField.d[i] = earthField.d[i] = STREET_CLAMP_M
  }
  for (const ring of model.covered) {
    const xs = ring.map((q) => q[0])
    const ys = ring.map((q) => q[1])
    const c0 = Math.max(0, Math.floor((Math.min(...xs) - x0) / TEXEL_M))
    const c1 = Math.min(width - 1, Math.ceil((Math.max(...xs) - x0) / TEXEL_M))
    const r0 = Math.max(0, Math.floor((y1 - Math.max(...ys)) / TEXEL_M))
    const r1 = Math.min(height - 1, Math.ceil((y1 - Math.min(...ys)) / TEXEL_M))
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const p: Pt = [x0 + (c + 0.5) * TEXEL_M, y1 - (r + 0.5) * TEXEL_M]
        if (inRing(p, ring)) offStreet(r * width + c)
      }
  }
  // The Forum's square is paved across (model.ts), so the streets that cross it run
  // on its paving rather than being drawn over it.
  const square = model.square
    ? signedField(grid, [model.square.ring], SQUARE_CLAMP_M)
    : new Float32Array(width * height).fill(SQUARE_CLAMP_M)
  for (let i = 0; i < width * height; i++) if (square[i] < 0) offStreet(i)
  for (let i = 0; i < width * height; i++) {
    img0[i * 4] = Math.round(shadowAt(i) * 255)
    img0[i * 4 + 1] = signed(square[i], SQUARE_CLAMP_M)
    const [toPaving, toEarth] = [pavedField.d[i], earthField.d[i]]
    const paving = pavedField.flag[i]
    // Earth where it is the nearer, or shows beside the paving's edge.
    const earth = toEarth < toPaving || toEarth < ROAD_HALF_M || !paving
    img0[i * 4 + 2] = unsigned(Math.min(toPaving, toEarth), STREET_CLAMP_M)
    img0[i * 4 + 3] = earth
      ? narrowAt[i]
        ? narrowCode(toPaving, paving > 0 && paving <= ROAD)
        : earthCode(toPaving, paving > 0 && paving <= ROAD, earthField.flag[i] > 0)
      : paving
    img1[i * 4] = signed(Math.min(city[i], trodden[i] - SQUARE_WORN_M), CITY_CLAMP_M)
    img1[i * 4 + 1] = signed(water[i], RIVER_CLAMP_M)
    img1[i * 4 + 2] = signed(reachField[i], REACH_CLAMP_M)
    img1[i * 4 + 3] = signed(fields.blockEdge[i], EDGE_CLAMP_M)
  }
  mkdirSync(out, { recursive: true })
  for (const [i, img] of [img0, img1, fields.rgba].entries())
    await sharp(img, { raw: { width, height, channels: 4 } })
      .png({ compressionLevel: 9 })
      .toFile(join(out, `plate-${i}.png`))

  await writeGround(out, model.png, width, height)

  // --- names ----------------------------------------------------------------------
  const names = []
  // Hills first, then their spurs, then the quarters; each tries its own place, then
  // a step to either side, and is left off rather than set over another name. A hill's
  // name lies along the hill (HILL_COURSE), as on the engraved plans; the quarters'
  // run level. A box is the name's rough extent: Cinzel capitals run ~1 em a letter,
  // Garamond italic ~0.6, plus tracking.
  const lettered = [...places.values()]
    .filter((p) => p.within === 'roma' && (p.kind === 'hill' || p.kind === 'district'))
    .sort((a, b) => rank(a) - rank(b))
  const boxes: [number, number, number, number][] = []
  for (const p of lettered) {
    const text = cityName(p.names)
    const hill = p.kind === 'hill'
    let [x, y] = projection.forward(...(LETTER_AT[p.id] ?? p.location))
    if (hill && !FIXED.has(p.id) && !LETTER_AT[p.id]) [x, y] = summit(smooth, grid, x, y)
    const cap = hill ? (SPURS.has(p.id) ? 30 : 46) : 20
    const tracking = hill ? 0.3 : 0.08
    const w = text.length * cap * ((hill ? 1.0 : 0.62) + tracking)
    const h = cap * 1.5
    const course: Pt[] =
      hill && HILL_COURSE[p.id]
        ? hillCourse(x, y, w, HILL_COURSE[p.id])
        : [
            [x - w / 2, y],
            [x + w / 2, y],
          ]
    // The course's normal at its middle: the direction a crowded name steps aside in.
    const [a, b] = [course[0], course[course.length - 1]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const normal: Pt = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len]
    const boxOf = (k: number): [number, number, number, number] => {
      const q = course.map(([qx, qy]): Pt => [qx + normal[0] * k, qy + normal[1] * k])
      const xs = q.map((v) => v[0])
      const ys = q.map((v) => v[1])
      return [
        Math.min(...xs) - h / 2,
        Math.min(...ys) - h / 2,
        Math.max(...xs) + h / 2,
        Math.max(...ys) + h / 2,
      ]
    }
    const step = [0, 1, -1, 2, -2]
      .map((k) => k * h)
      .find((k) => {
        const [bx0, by0, bx1, by1] = boxOf(k)
        return !boxes.some((o) => bx0 < o[2] && bx1 > o[0] && by0 < o[3] && by1 > o[1])
      })
    if (step === undefined) {
      console.log(`  plate: no room to letter ${p.id}`)
      continue
    }
    boxes.push(boxOf(step))
    names.push({
      kind: 'plan',
      id: p.id,
      font: hill ? 'cinzel' : 'garamond-italic',
      style: hill ? 'plan-hill' : 'plan-district',
      text: hill ? text.toUpperCase() : text,
      years: [[p.from.year, p.to.year]],
      path: course.map(([qx, qy]) => [
        Math.round(qx + normal[0] * step),
        Math.round(qy + normal[1] * step),
      ]),
      capHeight: cap,
      tracking,
    })
  }
  // Streets and roads are not lettered: on the model the names would crowd the roofs.
  const tiber = places.get('tiberis')
  if (tiber) {
    const path = TIBER_COURSE.map(([lon, lat]) => projection.forward(lon, lat))
    for (let k = 0; k <= 10; k++) {
      const q: Pt = [
        path[0][0] + ((path[1][0] - path[0][0]) * k) / 10,
        path[0][1] + ((path[1][1] - path[0][1]) * k) / 10,
      ]
      const c = Math.floor((q[0] - x0) / TEXEL_M)
      const r = Math.floor((y1 - q[1]) / TEXEL_M)
      if (water[r * width + c] > 0)
        throw new Error("plate: the Tiber's lettering course leaves the water")
    }
    names.push({
      kind: 'plan',
      id: 'tiberis',
      font: 'garamond-italic',
      style: 'plan-water',
      text: cityName(tiber.names),
      years: [[tiber.from.year, tiber.to.year]],
      path: path.map(([x, y]) => [Math.round(x), Math.round(y)]),
      capHeight: 26,
      tracking: 0.25,
    })
  }
  writeFileSync(
    join(out, 'names.json'),
    JSON.stringify({
      _comment:
        'Lettering for the plan of Rome: hills and quarters, in the label layer’s placement format. Plane metres; years astronomical.',
      labels: names,
    }),
  )

  console.log(
    `plate: ${width}×${height} texels of ${TEXEL_M} m, the wall's course ${(course.lengths.all / 1000).toFixed(2)} km (${(course.lengths.surveyed / 1000).toFixed(2)} km along surveyed stretches) with ${course.gates.length} gates, ${streets.length} street and road lines, ${names.length} names`,
  )
  return {
    /** Footprints the model drew for monuments with no outline (build.ts picks by them). */
    drawn: model.drawn,
    x0,
    y0,
    texel: TEXEL_M,
    width,
    height,
    streetClamp: STREET_CLAMP_M,
    laterWaysFrom: laterFrom[0],
    square: model.square && {
      clamp: SQUARE_CLAMP_M,
      axis: model.square.axis.map((v) => Math.round(v * 1e4) / 1e4),
      paving: model.square.paving,
    },
    cityClamp: CITY_CLAMP_M,
    /** The ground dug or filled inside the map's years (dug.ts), the earliest first. */
    changes: model.changes.sort((a, b) => a.years[0] - b.years[0]),
    reachClamp: REACH_CLAMP_M,
    riverClamp: RIVER_CLAMP_M,
    fields: {
      reach: FIELDS_REACH_M,
      edgeClamp: EDGE_CLAMP_M,
      laneClamp: LANE_CLAMP_M,
      grounds: grounds.map((gr) => ({
        id: gr.id,
        kind: gr.kind,
        years: gr.years,
        prior: gr.prior,
        angle: gr.angle,
      })),
    },
  }
}

interface Grid {
  x0: number
  y1: number
  width: number
  height: number
  texel: number
}

const segDist = (p: Pt, a: Pt, b: Pt) => {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
  )
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1])
}

/** Distance to the nearest segment, within `clamp`; `flags` marks which segment was nearest (a byte). */
function unsignedField(
  g: Grid,
  segs: [Pt, Pt][],
  clamp: number,
  flags?: (boolean | number)[],
) {
  const d = new Float32Array(g.width * g.height).fill(clamp)
  const flag = new Uint8Array(g.width * g.height)
  segs.forEach(([a, b], k) => {
    const c0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - clamp - g.x0) / g.texel))
    const c1 = Math.min(
      g.width - 1,
      Math.ceil((Math.max(a[0], b[0]) + clamp - g.x0) / g.texel),
    )
    const r0 = Math.max(0, Math.floor((g.y1 - Math.max(a[1], b[1]) - clamp) / g.texel))
    const r1 = Math.min(
      g.height - 1,
      Math.ceil((g.y1 - Math.min(a[1], b[1]) + clamp) / g.texel),
    )
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const p: Pt = [g.x0 + (c + 0.5) * g.texel, g.y1 - (r + 0.5) * g.texel]
        const dd = segDist(p, a, b)
        const i = r * g.width + c
        if (dd < d[i]) {
          d[i] = dd
          flag[i] = Number(flags?.[k] ?? 0)
        }
      }
  })
  return { d, flag }
}

/** Over how far a road of earth is lost in the grass where its evidence ends, metres. */
const LOST_M = 60

/** The least of a way worth drawing between one road and the next, metres. */
const WAY_LEAST_M = 15
/** `line` in the parts of it that no road runs along, each up to the road's edge. */
function clearOfRoads(line: Pt[], roads: Pt[][]): Pt[][] {
  const near = (p: Pt) =>
    roads.some((l) =>
      l.slice(1).some((q, i) => segDist(p, l[i], q) < ROAD_HALF_M + STREET_HALF_M),
    )
  const parts: Pt[][] = [[]]
  line.forEach((a, i) => {
    const b = line[i + 1] ?? a
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2))
    for (let k = 0; k < n; k++) {
      const p: Pt = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
      if (near(p)) parts.push([])
      else parts[parts.length - 1].push(p)
    }
  })
  const length = (l: Pt[]) =>
    l.slice(1).reduce((m, q, i) => m + Math.hypot(q[0] - l[i][0], q[1] - l[i][1]), 0)
  return parts.filter((l) => l.length > 1 && length(l) >= WAY_LEAST_M)
}

/** How far from the water's edge a street or road keeps, off its sloping bank, metres. */
const BANK_M = 14

/** How tall a band of `insideAny`'s index is, metres. */
const BAND_M = 8

/**
 * What of a suburb's outline lies over the Tiber from the city: the outline is drawn
 * loosely across the water, and only its piece nearest the wall was built on.
 */
function overTiber(ring: Pt[], river: Pt[][][], wall: Pt[]): Pt[][] {
  const toWall = (poly: Pt[][]) => Math.min(...poly[0].map((p) => distToRing(p, wall)))
  const pieces = polygonClipping.difference(
    [[...ring, ring[0]]] as Polygon,
    river as Polygon[],
  ) as Pt[][][]
  return pieces
    .sort((a, b) => toWall(a) - toWall(b))
    .slice(1)
    .map((poly) => poly[0])
}

/**
 * Whether a point is inside any of some rings, each even-odd, as `inRing` says of
 * each: the rings' edges are indexed by the horizontal bands they cross, so a point
 * is tested only against the edges in its own band.
 */
function insideAny(rings: Pt[][]): (x: number, y: number) => boolean {
  const bands = new Map<number, { ring: number; a: Pt; b: Pt }[]>()
  rings.forEach((ring, k) => {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [a, b] = [ring[i], ring[j]]
      const lo = Math.floor(Math.min(a[1], b[1]) / BAND_M)
      const hi = Math.floor(Math.max(a[1], b[1]) / BAND_M)
      for (let n = lo; n <= hi; n++) {
        const list = bands.get(n) ?? []
        list.push({ ring: k, a, b })
        bands.set(n, list)
      }
    }
  })
  return (x, y) => {
    const odd = new Set<number>()
    for (const { ring, a, b } of bands.get(Math.floor(y / BAND_M)) ?? [])
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0])
        if (!odd.delete(ring)) odd.add(ring)
    return odd.size > 0
  }
}

/** Signed distance to some rings (negative inside, even-odd), clamped. */
function signedField(g: Grid, rings: Pt[][], clamp: number, union = false) {
  const edges = rings.flatMap((r) =>
    r.slice(0, -1).map((p, i) => [p, r[i + 1]] as [Pt, Pt]),
  )
  const { d } = unsignedField(g, edges, clamp)
  // Grounds that overlap: inside any of them is inside.
  if (union) {
    const inside = new Uint8Array(d.length)
    for (const ring of rings) {
      const ys = ring.map((q) => q[1])
      const r0 = Math.max(0, Math.floor((g.y1 - Math.max(...ys)) / g.texel))
      const r1 = Math.min(g.height - 1, Math.ceil((g.y1 - Math.min(...ys)) / g.texel))
      for (let r = r0; r <= r1; r++) {
        const y = g.y1 - (r + 0.5) * g.texel
        const xs: number[] = []
        ring.forEach((a, k) => {
          const b = ring[(k + 1) % ring.length]
          if (a[1] > y !== b[1] > y)
            xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]))
        })
        xs.sort((p, q) => p - q)
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const c0 = Math.max(0, Math.ceil((xs[k] - g.x0) / g.texel - 0.5))
          const c1 = Math.min(g.width - 1, Math.floor((xs[k + 1] - g.x0) / g.texel - 0.5))
          for (let c = c0; c <= c1; c++) inside[r * g.width + c] = 1
        }
      }
    }
    for (let i = 0; i < d.length; i++) if (inside[i]) d[i] = -d[i]
    return d
  }
  for (let r = 0; r < g.height; r++) {
    const y = g.y1 - (r + 0.5) * g.texel
    const xs: number[] = []
    for (const [a, b] of edges)
      if (a[1] > y !== b[1] > y)
        xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]))
    xs.sort((p, q) => p - q)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c0 = Math.max(0, Math.ceil((xs[k] - g.x0) / g.texel - 0.5))
      const c1 = Math.min(g.width - 1, Math.floor((xs[k + 1] - g.x0) / g.texel - 0.5))
      for (let c = c0; c <= c1; c++) d[r * g.width + c] = -d[r * g.width + c]
    }
  }
  return d
}

/** The convex hull of some points, counter-clockwise (Andrew's monotone chain). */
function convexHull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: Pt, a: Pt, b: Pt) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: Pt[]) => {
    const out: Pt[] = []
    for (const q of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], q) <= 0)
        out.pop()
      out.push(q)
    }
    return out.slice(0, -1)
  }
  return [...half(p), ...half([...p].reverse())]
}

/** The highest smoothed ground within SUMMIT_SEARCH_M of a point. */
function summit(h: Float32Array, g: Grid, x: number, y: number): Pt {
  const n = Math.ceil(SUMMIT_SEARCH_M / g.texel)
  const c0 = Math.round((x - g.x0) / g.texel - 0.5)
  const r0 = Math.round((g.y1 - y) / g.texel - 0.5)
  let best: Pt = [x, y]
  let top = -Infinity
  for (let r = r0 - n; r <= r0 + n; r++)
    for (let c = c0 - n; c <= c0 + n; c++) {
      if (
        r < 0 ||
        c < 0 ||
        r >= g.height ||
        c >= g.width ||
        (r - r0) ** 2 + (c - c0) ** 2 > n * n
      )
        continue
      if (h[r * g.width + c] > top) {
        top = h[r * g.width + c]
        best = [g.x0 + (c + 0.5) * g.texel, g.y1 - (r + 0.5) * g.texel]
      }
    }
  return best
}

/**
 * The course a name `w` metres long follows, centred on (x, y): turned `tilt`
 * degrees from level and bowed up in the middle by `bow` of its length, a parabola.
 */
function hillCourse(x: number, y: number, w: number, [tilt, bow]: [number, number]): Pt[] {
  const t: Pt = [Math.cos((tilt * Math.PI) / 180), Math.sin((tilt * Math.PI) / 180)]
  const n: Pt = [-t[1], t[0]]
  // Lowered by two thirds of its rise, the bow's mean, so the name stays on the point.
  const rise = bow * w
  const course: Pt[] = []
  for (let i = 0; i <= 16; i++) {
    const u = i / 8 - 1
    const o = rise * (1 - u * u) - (rise * 2) / 3
    const s = (u * w) / 2
    course.push([x + t[0] * s + n[0] * o, y + t[1] * s + n[1] * o])
  }
  return course
}

/** A separable Gaussian blur, sigma in texels. */
function blur(src: Float32Array, w: number, hgt: number, sigma: number) {
  const rad = Math.ceil(sigma * 3)
  const k = Array.from({ length: 2 * rad + 1 }, (_, i) =>
    Math.exp(-((i - rad) ** 2) / (2 * sigma * sigma)),
  )
  const pass = (a: Float32Array, horizontal: boolean) => {
    const b = new Float32Array(a.length)
    for (let r = 0; r < hgt; r++)
      for (let c = 0; c < w; c++) {
        let s = 0
        let wsum = 0
        for (let i = -rad; i <= rad; i++) {
          const cc = horizontal ? c + i : c
          const rr = horizontal ? r : r + i
          if (cc < 0 || rr < 0 || cc >= w || rr >= hgt) continue
          s += a[rr * w + cc] * k[i + rad]
          wsum += k[i + rad]
        }
        b[r * w + c] = s / wsum
      }
    return b
  }
  return pass(pass(src, true), false)
}

/** Heights (m) at lon/lat from Mapterhorn's Terrarium tiles, cached under .cache. */
async function demSampler(lons: number[], lats: number[]) {
  mkdirSync(CACHE, { recursive: true })
  const tiles = new Map<string, { data: Buffer; size: number; channels: number }>()
  const n = 2 ** DEM_ZOOM
  const merc = (lon: number, lat: number) => {
    const s = Math.sin((lat * Math.PI) / 180)
    return [
      ((lon + 180) / 360) * n,
      (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n,
    ]
  }
  const [tx0, ty1] = merc(lons[0], lats[0]).map(Math.floor)
  const [tx1, ty0] = merc(lons[1], lats[1]).map(Math.floor)
  for (let tx = tx0; tx <= tx1; tx++)
    for (let ty = ty0; ty <= ty1; ty++) {
      const file = join(CACHE, `${DEM_ZOOM}-${tx}-${ty}.webp`)
      if (!existsSync(file)) {
        const res = await fetch(`https://tiles.mapterhorn.com/${DEM_ZOOM}/${tx}/${ty}.webp`)
        if (!res.ok) throw new Error(`Mapterhorn ${DEM_ZOOM}/${tx}/${ty}: ${res.status}`)
        writeFileSync(file, Buffer.from(await res.arrayBuffer()))
      }
      const { data, info } = await sharp(readFileSync(file))
        .raw()
        .toBuffer({ resolveWithObject: true })
      tiles.set(`${tx}/${ty}`, { data, size: info.width, channels: info.channels })
    }
  const px = (tx: number, ty: number, i: number, j: number) => {
    const t = tiles.get(`${tx}/${ty}`)!
    const k =
      (Math.min(t.size - 1, Math.max(0, j)) * t.size +
        Math.min(t.size - 1, Math.max(0, i))) *
      t.channels
    return t.data[k] * 256 + t.data[k + 1] + t.data[k + 2] / 256 - 32768
  }
  return (lon: number, lat: number) => {
    const [mx, my] = merc(lon, lat)
    const tx = Math.floor(mx)
    const ty = Math.floor(my)
    const size = tiles.get(`${tx}/${ty}`)!.size
    const fx = (mx - tx) * size - 0.5
    const fy = (my - ty) * size - 0.5
    const i = Math.floor(fx)
    const j = Math.floor(fy)
    const u = fx - i
    const v = fy - j
    return (
      (1 - u) * (1 - v) * px(tx, ty, i, j) +
      u * (1 - v) * px(tx, ty, i + 1, j) +
      (1 - u) * v * px(tx, ty, i, j + 1) +
      u * v * px(tx, ty, i + 1, j + 1)
    )
  }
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

function ringArea(r: Pt[]) {
  let s = 0
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1])
  return s / 2
}
