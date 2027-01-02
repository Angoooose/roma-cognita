import * as THREE from 'three/webgpu'
import {
  abs,
  clamp,
  cos,
  float,
  floor,
  fract,
  Fn,
  hash,
  If,
  int,
  ivec2,
  length,
  max,
  min,
  mix,
  select,
  sin,
  smoothstep,
  step,
  texture,
  textureLoad,
  uniform,
  uniformArray,
  vec2,
  vec3,
} from 'three/tsl'
import { seededNoise } from '../terrain/noise.ts'
import { css, planTextures, planUniforms, plateUV, reachAt } from './shading.ts'

/**
 * The country round the model of Rome (DESIGN.md §7.7), painted onto the terrain
 * when the map is zoomed right into the city: the farmland outside the wall, its
 * lanes and hedges, and the recorded gardens, groves and burial ground, from the
 * land-use field the pipeline bakes (pipeline/src/rome/fields.ts, plate-2).
 *
 * It is set in summer, as the model is: the grain ripe or cut, the fallow ploughed,
 * the pasture dry, and the watered gardens, vines and meadows green. Like the
 * generated houses it is illustrative, and plainer than what is recorded. It is
 * painted under the rivers and roads, and reaches beyond the board (`fieldsMask`),
 * fading out into the map's own ground.
 *
 * It comes in only once the model stands and the view is well inside the city
 * (`FIELDS_MPP`): further out it would be a patch of country unlike the rest of
 * Italy's. Its plots are drawn as the map's own ground there, lighter or darker,
 * yellower or greener (`REFERENCE`), so where they thin out towards the edge the one
 * runs into the other, plot by plot (`keepPlot`); and zooming in, they come up out
 * of it all together (`reveal`).
 */
/**
 * Rough turf, uneven from a plain's scale to a tussock's: how uneven at a point, and its
 * colour. `mottle` is noise over so many metres, by a seed.
 */
export function turf(mottle: (scale: number, seed: number) => F) {
  const uneven = mottle(120, 60)
    .mul(0.55)
    .add(mottle(34, 54).mul(0.55))
    .add(mottle(9, 57).mul(0.4))
  return {
    uneven,
    grass: mix(P.meadow, P.open, clamp(float(0.3).add(uneven.mul(0.9)), 0, 1)),
  }
}

export const fieldUniforms = {
  /** How far beyond everything on the plan the country is drawn, metres. */
  reach: uniform(1350),
  /**
   * How far the fields have come in, 0 … 1: set per frame from the view's scale
   * (`fieldsRevealAt`), one for the whole view, as the model's rise is, so on a
   * tilted view the fields and the trees standing in them come in together.
   */
  reveal: uniform(0),
  /** plate-2's clamps, metres: the distance to a plot's edge, and to a lane. */
  edgeClamp: uniform(6),
  laneClamp: uniform(10),
  /**
   * The recorded grounds, by index (from 1): first year, last year, the index of a
   * ground it was laid out over (0 for none), and its kind (`GROUND`).
   */
  grounds: uniformArray(
    Array.from({ length: 16 }, () => new THREE.Vector4(1, 0, 0, 0)),
    'vec4',
  ),
  /** Each recorded ground's own lie, radians, by the same index: its walks' or pits'. */
  groundAngles: uniformArray(new Array(16).fill(0), 'float'),
}

/** What the land is used for (pipeline fields.ts `LAND`). */
export const LAND = {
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
}
/** How wet the turf lies in a recorded ground on the Campus: pipeline campus.ts `EDGE_WET`. */
const TURF_WET = 0.58
/** The turf beside a road of trodden earth, which the lanes cross to it: pipeline fields.ts `WAYSIDE`. */
const WAYSIDE = { tone: 1, wet: 130 }
/** A recorded ground's kind (PlanLayer sets `grounds` from plan.json). */
export const GROUND = { garden: 0, grove: 1, burial: 2, marsh: 3 }
/** The rows of olives and orchard trees, metres (pipeline fields.ts `ROWS_M`). */
const ROWS_M = { olives: 9, orchard: 7 }
/**
 * A garden's walks, this far apart, metres, and what the quarters between them are
 * (pipeline fields.ts, which plants each quarter's trees by the same rule).
 */
const GARDEN_WALK_M = 45
/** How deep in from the outline of a ground with no plots plate-2's blue measures (pipeline fields.ts), metres. */
const SOFT_DEPTH_M = 60
const QUARTER = { planes: 0, beds: 1, laurels: 2, orchard: 3, lawn: 4 }
const QUARTERS = [0, 4, 0, 1, 4, 3, 0, 2, 4, 3, 4]

type F = THREE.Node<'float'>
type V3 = THREE.Node<'vec3'>
const hex = (h: string) => {
  const c = new THREE.Color(h)
  return vec3(c.r, c.g, c.b)
}

/** The map's ground round Rome, as the terrain draws it: what the colours below are lit against. */
const REFERENCE = new THREE.Color('#9D9964')
/** The summer palette, muted towards the map's ground so the model stays the subject. */
const P = {
  gardenGreen: hex('#76884C'),
  gardenBlue: hex('#6C8058'),
  gardenEarth: hex('#8F7B5A'),
  vineEarth: hex('#AD9E72'),
  vine: hex('#6E7C45'),
  dryGrass: hex('#AEA476'),
  olive: hex('#838B69'),
  orchardGrass: hex('#9DA269'),
  fruit: hex('#5F7545'),
  grain: hex('#C8B67C'),
  grainGreen: hex('#BDB477'),
  stubble: hex('#CEC196'),
  fallow: hex('#A8926F'),
  furrow: hex('#978062'),
  pasture: hex('#ABA671'),
  meadow: hex('#97A266'),
  scrub: hex('#8E8D5E'),
  scrubBush: hex('#6D7148'),
  open: hex('#B0A97A'),
  damp: hex('#7F9455'),
  tussock: hex('#6F7E48'),
  worn: hex('#B9A985'),
  lawn: hex('#90A064'),
  walk: hex('#CBBE9A'),
  laurel: hex('#6F7D4B'),
  violets: hex('#8D7C8E'),
  groveFloor: hex('#7F8A58'),
  litter: hex('#8E8159'),
  burial: hex('#A89B7E'),
  sedge: hex('#6F7F4C'),
  mire: hex('#6B6A4C'),
  pool: hex('#4C5F5A'),
  poolSky: hex('#8FA5A3'),
  shallows: hex('#5E5B43'),
  pit: hex('#5F5442'),
  spoil: hex('#C0B08C'),
  bone: hex('#E6DDC4'),
  hedge: hex('#6F6F49'),
  lane: hex('#C8BA93'),
}

/** The grass standing on the Campus (grass.ts): at its foot, dry, green, and rushes. */
export const GRASS = {
  foot: hex('#66743F'),
  straw: hex('#B5AC74'),
  blade: hex('#94A25C'),
  rush: hex('#71803F'),
}

/**
 * The scale (m per CSS px) the fields come in between: none at the first, where the
 * model has just come to stand (ModelLayer `MODEL_MPP`), all of them by the second.
 */
const FIELDS_MPP: [number, number] = [8, 4]

/** How far the fields have come in at a scale, m per CSS px (`fieldUniforms.reveal`). */
export function fieldsRevealAt(mpp: number) {
  const [none, all] = FIELDS_MPP
  const t = Math.min(1, Math.max(0, (none - mpp) / (none - all)))
  return t * t * (3 - 2 * t)
}
/**
 * How the country thins out towards its edge (`thinAt`), metres: over the last
 * stretch of its reach, and of the plate's grid.
 */
const THIN_REACH_M: [number, number] = [640, 60]
const THIN_PLATE_M: [number, number] = [700, 60]
/** How soft one plot's own fade is, as a share of the thinning (`keepPlot`). */
const PLOT_SOFT = 0.12

/** Metres from a plane point to the nearest edge of the plate's grid. */
function toPlateEdge(mx: F, my: F) {
  const uv = plateUV(mx, my)
  return min(
    min(uv.x, float(1).sub(uv.x)).mul(planUniforms.plateSize.x),
    min(uv.y, float(1).sub(uv.y)).mul(planUniforms.plateSize.y),
  )
}

/**
 * How far out the country reaches at a plane point, at any zoom from the board's in:
 * out to `reach` beyond everything on the plan, fading over its last 450 m and at the
 * edges of the plate's grid. The plan's roads out of the gates run on as far
 * (shading.ts `planShading`), so they hand over to the map's where it ends. `pxM`
 * must be taken outside a branch.
 */
export function countryMask(mx: F, my: F, pxM: F) {
  const zoom = float(1)
    .sub(smoothstep(18, 26, css(pxM)))
    .mul(planUniforms.enabled)
    .mul(planUniforms.loaded)
  const far = float(1).sub(
    smoothstep(fieldUniforms.reach.sub(450), fieldUniforms.reach.sub(50), reachAt(mx, my)),
  )
  return zoom.mul(far).mul(smoothstep(0, 300, toPlateEdge(mx, my)))
}

/** 0 well inside the country … 1 at its edge, by its reach and the plate's grid. */
function thinAt(mx: F, my: F) {
  const r = fieldUniforms.reach
  return max(
    smoothstep(r.sub(THIN_REACH_M[0]), r.sub(THIN_REACH_M[1]), reachAt(mx, my)),
    smoothstep(THIN_PLATE_M[0], THIN_PLATE_M[1], toPlateEdge(mx, my)),
  )
}

/**
 * How much of the country is drawn at a plane point: from `FIELDS_MPP` in, out to
 * where it has thinned away (`thinAt`), plot by plot (`keepPlot`).
 */
export function fieldsMask(mx: F, my: F) {
  const shown = fieldUniforms.reveal.greaterThan(0).and(thinAt(mx, my).lessThan(1))
  return select(shown, float(1), float(0))
    .mul(planUniforms.enabled)
    .mul(planUniforms.loaded)
}

/** A plot's draw for `keepPlot`: one for all open ground, whose second byte is how wet it lies. */
const plotId = (code: F, g8: F) =>
  code
    .mul(256)
    .add(select(floor(code.div(16)).equal(LAND.open), float(0), g8))
    .add(7)

/**
 * Whether a plot is drawn, 0 … 1: each has its own draw (`id`, from what it is and
 * the lie of its rows, which neighbours rarely share), and drops out once the
 * thinning passes it. So towards its edge the country trails off plot by plot, as an
 * engraved map's does towards its margin, rather than ending in a soft outline. And
 * all of it as far as the fields have come in (`reveal`).
 */
function keepPlot(id: F, mx: F, my: F) {
  const thin = thinAt(mx, my)
  const drop = hash(id).mul(1 - PLOT_SOFT)
  return float(1)
    .sub(smoothstep(drop, drop.add(PLOT_SOFT), thin))
    .mul(fieldUniforms.reveal)
}

/**
 * The country over the terrain's `colour` at plane position (`mx`, `my`), metres,
 * under the rivers and roads. `pxM` is metres per device pixel, taken outside any
 * branch.
 */
export function fieldShading(colour: V3, mx: F, my: F, pxM: F) {
  const mask = fieldsMask(mx, my)
  return Fn(() => {
    const out = vec3(colour).toVar()
    If(mask.greaterThan(0), () => {
      out.assign(mix(out, fieldsOver(out, mx, my, pxM), mask))
    })
    return out
  })()
}

/**
 * How much a tree of the model's standing on the country at a plane point shows: its
 * plot's own (`keepPlot`), so the olives and orchards come in with the fields they
 * stand in, rather than drawing the plots on the map's plain ground before them. Those
 * inside the wall and in the recorded gardens and groves always stand.
 */
export function plotShown(mx: F, my: F) {
  const uv = plateUV(mx, my)
  const cell = clamp(
    floor(uv.mul(planUniforms.plateTexels)),
    vec2(0),
    planUniforms.plateTexels.sub(1),
  )
  const raw = textureLoad(
    planTextures.plate[2],
    ivec2(int(cell.x), int(cell.y)),
  ) as unknown as THREE.Node<'vec4'>
  const code = floor(raw.r.mul(255).add(0.5))
  const use = floor(code.div(16))
  const g8 = floor(raw.g.mul(255).add(0.5))
  const keep = keepPlot(plotId(code, g8), mx, my)
  return select(use.equal(0).or(use.equal(LAND.recorded)), float(1), keep)
}

/**
 * 1 where a recorded ground stands in the year shown: the plan keeps its trodden
 * earth off it inside the wall (Maecenas' gardens over the rampart).
 */
export function groundStanding(mx: F, my: F) {
  const uv = plateUV(mx, my)
  const cell = min(floor(uv.mul(planUniforms.plateTexels)), planUniforms.plateTexels.sub(1))
  const raw = textureLoad(
    planTextures.plate[2],
    ivec2(int(cell.x), int(cell.y)),
  ) as unknown as THREE.Node<'vec4'>
  const code = floor(raw.r.mul(255).add(0.5))
  const use = floor(code.div(16))
  const g = fieldUniforms.grounds.element(
    int(code.sub(use.mul(16))),
  ) as unknown as THREE.Node<'vec4'>
  const year = planUniforms.year
  return select(
    use.equal(LAND.recorded).and(year.greaterThanEqual(g.x)).and(year.lessThanEqual(g.y)),
    float(1),
    float(0),
  )
}

function fieldsOver(colour: V3, mx: F, my: F, pxM: F) {
  const uv = plateUV(mx, my)
  const lin = texture(planTextures.plate[2], uv).level(float(0))
  // The distances are stored signed by side (pipeline fields.ts), so interpolated
  // they cross zero on the line itself and it draws unbroken; their size is the
  // distance.
  const signed = (v: F) => v.mul(255).sub(128).div(127)
  // A hedge is a plot's edge (plate-2 blue) or a block's where no lane runs (plate-1
  // alpha), each in a field of its own.
  const block = texture(planTextures.plate[1], uv).level(float(0)).a
  const toPlotEdge = abs(signed(lin.b)).mul(fieldUniforms.edgeClamp).toVar()
  const toBlockEdge = abs(signed(block)).mul(fieldUniforms.edgeClamp).toVar()
  const toEdge = min(toPlotEdge, toBlockEdge)
  const toLane = abs(signed(lin.a)).mul(fieldUniforms.laneClamp)
  // What the land is comes from the nearest texel, looked up a step inside the plot
  // from its nearest edge — down the slope of the interpolated distance — so a plot's
  // edge runs straight across the texels rather than stepping along them. The edge is
  // the nearer hedge's, or the lane field's, which along a block edge that is not a
  // lane stands `NOT_A_LANE_M` (pipeline fields.ts) further out.
  const at = (k: number, dx: number, dy: number) =>
    texture(planTextures.plate[k], plateUV(mx.add(dx), my.add(dy))).level(float(0))
  const around = (k: number) => [
    at(k, 1.5, 0),
    at(k, -1.5, 0),
    at(k, 0, 1.5),
    at(k, 0, -1.5),
  ]
  const [e0, e1, e2, e3] = around(2)
  const [f0, f1, f2, f3] = around(1)
  const slope = (pick: (v: THREE.Node<'vec4'>) => F, [a, b, c, d] = [e0, e1, e2, e3]) =>
    vec2(
      abs(signed(pick(a))).sub(abs(signed(pick(b)))),
      abs(signed(pick(c))).sub(abs(signed(pick(d)))),
    )
  const toward = (g: THREE.Node<'vec2'>) => g.div(max(length(g), 1e-4))
  const byHedge = float(3.2).sub(toEdge)
  const byBlock = clamp(float(3.2 + 4).sub(toLane), 0, 3.2)
  const inward = select(
    byHedge.greaterThan(0),
    select(
      toPlotEdge.lessThan(toBlockEdge),
      toward(slope((v) => v.b)),
      toward(slope((v) => v.a, [f0, f1, f2, f3])),
    ).mul(byHedge),
    toward(slope((v) => v.a)).mul(byBlock),
  )
  const cell = min(
    floor(plateUV(mx.add(inward.x), my.add(inward.y)).mul(planUniforms.plateTexels)),
    planUniforms.plateTexels.sub(1),
  )
  const raw = textureLoad(
    planTextures.plate[2],
    ivec2(int(cell.x), int(cell.y)),
  ) as unknown as THREE.Node<'vec4'>
  const code = floor(raw.r.mul(255).add(0.5))
  const use = floor(code.div(16))
  const tone = code.sub(use.mul(16))

  // The rows' frame, in metres from the grid's north-west corner (the pipeline's). A
  // recorded ground carries the farmland it was laid out over, and its rows' direction
  // in 16 steps.
  const g8 = floor(raw.g.mul(255).add(0.5))
  const keep = keepPlot(plotId(code, g8), mx, my).toVar()
  const isRecorded = use.equal(LAND.recorded)
  const a = select(isRecorded, g8.sub(floor(g8.div(16)).mul(16)).div(16), g8.div(256)).mul(
    Math.PI,
  )
  // Taken into variables before the branches below: a node first built inside one
  // branch is out of scope in the next.
  const px = mx.sub(planUniforms.plateOrigin.x).toVar()
  const py = my.sub(planUniforms.plateOrigin.y).toVar()
  const ru = px
    .mul(cos(a))
    .add(py.mul(sin(a)))
    .toVar()
  const rv = px
    .mul(sin(a))
    .negate()
    .add(py.mul(cos(a)))
    .toVar()
  const aa = pxM.mul(0.7).toVar()
  const t = tone.div(15).toVar()

  /** Bands `duty` of each `spacing` wide across `q`, fading to their share when too fine to draw. */
  const stripes = (q: F, spacing: number, duty: number) => {
    const d = abs(fract(q.div(spacing)).sub(0.5)).mul(spacing)
    const band = float(1).sub(
      smoothstep(
        float((duty * spacing) / 2).sub(aa),
        float((duty * spacing) / 2).add(aa),
        d,
      ),
    )
    return mix(
      float(duty),
      band,
      float(1).sub(smoothstep(spacing * 0.2, spacing * 0.55, pxM)),
    )
  }
  /**
   * The crowns of trees of radius about `r` on a lattice `spacing` apart, each its own
   * size and uneven round its edge, fading to their share.
   */
  const spots = (spacing: number, r: number) => {
    const d = length(
      vec2(fract(ru.div(spacing)).sub(0.5), fract(rv.div(spacing)).sub(0.5)),
    ).mul(spacing)
    const tree = vec2(floor(ru.div(spacing)), floor(rv.div(spacing)))
    const own = seededNoise(tree.mul(0.73), 62).mul(0.5 * r)
    const edge = d.add(own).add(seededNoise(vec2(px, py).div(1.3), 63).mul(0.55 * r))
    const spot = float(1).sub(
      smoothstep(float(r * 0.7).sub(aa), float(r * 1.15).add(aa), edge),
    )
    const share = (Math.PI * r * r) / (spacing * spacing)
    return mix(float(share), spot, float(1).sub(smoothstep(r * 0.4, r * 1.2, pxM)))
  }
  /** A soft mottle, to take the flatness off a field, fading out when too fine. */
  const mottle = (scale: number, seed: number) =>
    Fn(() => {
      const fade = float(1)
        .sub(smoothstep(scale * 0.3, scale, pxM))
        .toVar()
      const v = float(0).toVar()
      If(fade.greaterThan(0), () => {
        v.assign(seededNoise(vec2(px, py).div(scale), seed).mul(fade))
      })
      return v
    })()

  /**
   * Graves and pits dug by hand over the years, no two alike (the Esquiline's cemetery
   * held "nearly every type of tomb": Lanciani, _Pagan and Christian Rome_, ch. 6),
   * over a lattice `spacing` apart. In up to a `share` of its cells, and in few or none
   * where the ground was little used, each is set off its cell's middle, turned its own
   * way, longer than it is wide, its edge ragged, with the earth thrown out of it heaped
   * along one side. Some lie open and dark; most have sunk and grown over. x the hole's
   * darkness, y the spoil's; both fade to their share when too fine.
   */
  const pits = (spacing: number, r0: number, r1: number, share: number, seed: number) => {
    const p = vec2(px, py)
    const ragged = vec2(mottle(2.6, seed), mottle(2.6, seed + 1)).mul(r0 * 0.9)
    const cell = floor(p.div(spacing)).toVar()
    const roll = (k: number) =>
      fract(
        sin(cell.dot(vec2(12.9898 + seed * 0.13 + k, 78.233 + k * 1.7))).mul(43758.5453),
      )
    const at = cell
      .add(0.5)
      .add(vec2(roll(1), roll(2)).sub(0.5).mul(0.6))
      .mul(spacing)
    const turn = roll(5).mul(Math.PI)
    const d = p.sub(at).add(ragged).toVar()
    const [ct, st] = [cos(turn), sin(turn)]
    const r = mix(float(r0), float(r1), roll(3).mul(roll(3))).toVar()
    const long = mix(float(1), float(1.9), roll(6))
    const q = vec2(d.x.mul(ct).add(d.y.mul(st)).div(long), d.y.mul(ct).sub(d.x.mul(st)))
    // Where the ground was much dug, and where hardly at all.
    const used = smoothstep(-0.25, 0.4, seededNoise(at.div(75), 58))
    const dug = step(roll(4), used.mul(share))
    const age = mix(float(0.25), float(1), roll(7).mul(roll(7)))
    const soft = aa.add(0.35)
    const hole = float(1).sub(smoothstep(r.sub(soft), r.add(soft), length(q)))
    const heap = float(1)
      .sub(smoothstep(r.mul(0.5), r.mul(1.25), length(q.sub(vec2(0, r.mul(0.95))))))
      .mul(float(1).sub(hole))
    const mean = (share * 0.5 * Math.PI * r0 * r0 * 1.4) / (spacing * spacing)
    const fine = smoothstep(r0 * 0.5, r1 * 1.2, pxM)
    return mix(vec2(hole, heap).mul(dug).mul(age), vec2(mean * 0.5, mean * 0.4), fine)
  }
  /**
   * The Campus Martius, "a meadow for horses" (Dionysius 5.13.2), "the turf covered
   * with herbage all the year round" (Strabo 5.3.8, of Augustus' day), so greener than
   * the dry pasture round it. Uneven at every scale from the plain's to a tussock's, so
   * it reads as grass and not as a flat patch.
   */
  const campusTurf = () => {
    const { uneven, grass } = turf(mottle)
    // The built-up south is trodden to earth and gravel, with grass left in patches
    // (pipeline plate.ts `CAMPUS_WORN`); a recorded ground there is a marsh, all turf.
    const wear = select(use.equal(LAND.open), tone.div(15), float(0))
    const bare = smoothstep(0.3, 0.95, wear.mul(0.85).add(uneven.mul(0.75)))
    // Where it lies low the grass stays damp and green, and on the rises it is dry and
    // grazed thin, worn through to earth in places (plate-2's green, pipeline campus.ts).
    const ragged = mottle(11, 62).mul(0.13).add(mottle(3.4, 63).mul(0.09))
    const wet = select(use.equal(LAND.open), lin.g, float(TURF_WET)).add(ragged).toVar()
    const damp = smoothstep(0.52, 0.74, wet)
    const dry = float(1).sub(smoothstep(0.24, 0.46, wet))
    const scuffed = smoothstep(0.1, 0.26, mottle(6, 86).add(mottle(1.9, 94).mul(0.5))).mul(
      dry,
    )
    const sward = mix(mix(grass, P.damp, damp.mul(0.75)), P.open, dry.mul(0.7))
    // Tussocks, close in: tufts left by the grazing, each darker on its shaded side.
    const tuft = smoothstep(0.06, 0.24, mottle(2.1, 87).add(mottle(0.8, 95).mul(0.5))).mul(
      float(0.45).add(damp.mul(0.55)),
    )
    const grazed = mix(mix(sward, P.worn, scuffed.mul(0.7)), P.tussock, tuft.mul(0.42))
    const turfed = mix(grazed, P.worn, bare.mul(0.85)).mul(
      float(1).add(mottle(3.2, 61).mul(0.12)).add(mottle(0.6, 88).mul(0.14)),
    )
    // Water stands in the lowest of the old channels, mud round it.
    const low = wet.add(mottle(24, 96).mul(0.3)).add(mottle(4, 97).mul(0.1))
    const muddy = smoothstep(0.98, 1.06, low)
    const pool = smoothstep(1.06, 1.09, low)
    const sky = clamp(float(0.45).add(mottle(9, 98)), 0, 1)
    return mix(
      mix(turfed, P.shallows, muddy.mul(0.55)),
      mix(P.pool, P.poolSky, sky),
      pool.mul(0.9),
    )
  }
  const drawn = vec3(colour).toVar()
  // Inside the wall, and where the plots have thinned out, it is the ground as it was.
  If(use.greaterThan(0).and(keep.greaterThan(0)), () => {
    const look = vec3(0, 0, 0).toVar()
    const kind = use.toVar()
    // A recorded ground in a year it does not stand shows the ground it was laid out
    // over, if that stood then, or pasture.
    const groundKind = float(-1).toVar()
    If(use.equal(LAND.recorded), () => {
      const slot = (k: THREE.Node<'int'>) =>
        fieldUniforms.grounds.element(k) as unknown as THREE.Node<'vec4'>
      const g = slot(int(tone))
      const year = planUniforms.year
      const now = year.greaterThanEqual(g.x).and(year.lessThanEqual(g.y))
      const p = slot(int(g.z))
      const then = g.z
        .greaterThan(0)
        .and(year.greaterThanEqual(p.x))
        .and(year.lessThanEqual(p.y))
      groundKind.assign(select(now, g.w, select(then, p.w, float(-1))))
      // While it stands, its walks or pits lie its own way, not the way of the plots
      // under it, which change at every block.
      If(groundKind.greaterThanEqual(0), () => {
        const lie = (k: THREE.Node<'int'>) =>
          fieldUniforms.groundAngles.element(k) as unknown as THREE.Node<'float'>
        const b = select(now, lie(int(tone)), lie(int(g.z)))
        ru.assign(px.mul(cos(b)).add(py.mul(sin(b))))
        rv.assign(
          px
            .mul(sin(b))
            .negate()
            .add(py.mul(cos(b))),
        )
      })
      // Outside its years, the farmland it was laid out over, before and after (the
      // burial ground, cleared by about 35 BCE, goes back to the country round it).
      kind.assign(select(groundKind.lessThan(0), floor(g8.div(16)), float(LAND.recorded)))
    })

    If(kind.equal(LAND.garden), () => {
      // Beds a little over a metre and a half wide, green between paths of earth; the
      // crops vary plot by plot.
      const green = mix(P.gardenGreen, P.gardenBlue, t)
      look.assign(mix(mix(P.gardenEarth, green, 0.55), green, stripes(rv, 3.2, 0.62)))
    })
      .ElseIf(kind.equal(LAND.vines), () => {
        // Rows of vines about two metres apart, trained low, the earth between them bare.
        look.assign(mix(P.vineEarth, P.vine, stripes(rv, 2.2, 0.32).mul(0.7)))
      })
      .ElseIf(kind.equal(LAND.olives), () => {
        // The shade of each tree's crown on the dry grass: under the model's own trees
        // close in, and the trees themselves further out.
        look.assign(mix(P.dryGrass, P.olive, spots(ROWS_M.olives, 2.7).mul(0.6)))
      })
      .ElseIf(kind.equal(LAND.orchard), () => {
        look.assign(mix(P.orchardGrass, P.fruit, spots(ROWS_M.orchard, 2.2).mul(0.6)))
      })
      .ElseIf(kind.equal(LAND.grain), () => {
        // Ripe, or a little behind; sown broadcast, so no rows, only the wind's mottle.
        const base = mix(P.grain, P.grainGreen, t.mul(0.6))
        look.assign(base.mul(float(1).add(mottle(14, 51).mul(0.035))))
      })
      .ElseIf(kind.equal(LAND.stubble), () => {
        look.assign(mix(P.stubble, P.grain, stripes(ru, 1.6, 0.25).mul(0.35)))
      })
      .ElseIf(kind.equal(LAND.fallow), () => {
        look.assign(mix(P.fallow, P.furrow, stripes(rv, 0.9, 0.35).mul(0.6)))
      })
      .ElseIf(kind.equal(LAND.pasture), () => {
        look.assign(P.pasture.mul(float(1).add(mottle(9, 52).mul(0.05))))
      })
      .ElseIf(kind.equal(LAND.meadow), () => {
        // Mown in swathes.
        look.assign(mix(P.meadow, P.pasture, stripes(ru, 5, 0.5).mul(0.3)))
      })
      .ElseIf(kind.equal(LAND.scrub), () => {
        const bush = smoothstep(0.25, 0.45, mottle(4, 53))
        look.assign(mix(P.scrub, P.scrubBush, bush))
      })
      .ElseIf(kind.equal(LAND.open), () => {
        look.assign(campusTurf())
      })
      .Else(() => {
        If(groundKind.equal(GROUND.burial), () => {
          // The burial ground, as Horace has it: "ground frightful with white bones", the
          // "common sepulcher" of the poor (_Satires_ 1.8.10–16), where witches came for
          // bones and noxious herbs (1.8.22). Rough grass, bare earth where it was dug and
          // weeds where it was not, small graves and here and there a big common pit.
          const bare = mottle(48, 55).mul(0.7).add(mottle(13, 65).mul(0.6)).toVar()
          const rough = mix(P.pasture, P.burial, smoothstep(-0.4, 0.45, bare).mul(0.85))
          const weeds = smoothstep(0.12, 0.45, mottle(22, 66).add(mottle(4, 67).mul(0.6)))
          const floor_ = mix(rough, P.scrub, weeds.mul(0.55)).mul(
            float(1).add(mottle(2.8, 68).mul(0.1)),
          )
          const small = pits(9, 0.7, 1.7, 0.55, 70)
          const big = pits(31, 2, 4.6, 0.6, 74)
          const hole = max(small.x, big.x)
          const heap = max(small.y, big.y).mul(float(1).sub(hole))
          const earth = mix(floor_, P.spoil, heap.mul(0.6))
          const bones = smoothstep(0.42, 0.52, mottle(1.3, 78))
            .mul(smoothstep(0.05, 0.3, bare))
            .mul(0.55)
          look.assign(mix(mix(earth, P.pit, hole.mul(0.75)), P.bone, bones))
        })
          .ElseIf(groundKind.equal(GROUND.marsh), () => {
            // The She-goat's Marsh in the Campus' turf (Ovid, _Fasti_ 2.491): sedge, mire
            // and shallow pools. Nobody recorded where it ended, so it has no edge, only
            // ground wetter towards the middle.
            const depth = abs(signed(lin.b)).mul(SOFT_DEPTH_M).toVar()
            const wet = smoothstep(
              4,
              44,
              depth.add(mottle(30, 81).mul(24)).add(mottle(9, 82).mul(9)),
            )
              .mul(smoothstep(0, 14, depth))
              .toVar()
            const lie = mottle(38, 83).mul(0.6).add(mottle(11, 84).mul(0.5)).toVar()
            const sedge = mix(P.sedge, P.mire, smoothstep(-0.15, 0.3, lie)).mul(
              float(1).add(mottle(2.6, 85).mul(0.12)),
            )
            // Pools in its lowest places, ragged with tufts, wet mud round them, dark where
            // the reeds shade them and pale where they give back the sky.
            const low = lie
              .add(mottle(3.4, 89).mul(0.14))
              .add(mottle(1.1, 90).mul(0.06))
              .toVar()
            const deep = smoothstep(0.5, 0.9, wet)
            const muddy = smoothstep(0.06, 0.2, low).mul(deep)
            const pool = smoothstep(0.17, 0.215, low).mul(deep)
            const sky = clamp(float(0.4).add(mottle(17, 91).mul(0.9)), 0, 1)
            const water = mix(P.pool, P.poolSky, sky.mul(smoothstep(0.2, 0.34, low)))
            look.assign(
              mix(
                mix(mix(campusTurf(), sedge, wet.mul(0.85)), P.shallows, muddy.mul(0.6)),
                water,
                pool.mul(0.92),
              ),
            )
          })
          .ElseIf(groundKind.equal(GROUND.grove), () => {
            // A grove's shaded floor: grass in the glades, dead leaves under the trees.
            const litter = smoothstep(
              -0.2,
              0.35,
              mottle(18, 71).add(mottle(5, 72).mul(0.5)),
            )
            look.assign(
              mix(P.groveFloor, P.litter, litter.mul(0.5)).mul(
                float(1).add(mottle(2.8, 73).mul(0.09)),
              ),
            )
            // One laid out on the Campus has no field's edge: its floor runs out raggedly
            // into the turf, as a marsh does.
            If(floor(g8.div(16)).equal(LAND.open), () => {
              const depth = abs(signed(lin.b)).mul(SOFT_DEPTH_M)
              const under = smoothstep(
                2,
                16,
                depth.add(mottle(16, 92).mul(9)).add(mottle(4, 93).mul(3)),
              ).mul(smoothstep(0, 5, depth))
              look.assign(mix(campusTurf(), look, under))
            })
          })
          .Else(() => {
            // A garden, quarter by quarter between its gravel walks (`QUARTER`): `u`, `v`
            // metres from the quarter's corner, where the walks cross.
            const W = GARDEN_WALK_M
            const cu = floor(ru.div(W).sub(0.5)).toVar()
            const cv = floor(rv.div(W).sub(0.5)).toVar()
            const u = ru.sub(cu.add(0.5).mul(W)).toVar()
            const v = rv.sub(cv.add(0.5).mul(W)).toVar()
            const mod = (x: F, m: number) => x.sub(floor(x.div(m)).mul(m))
            const n = floor(
              mod(
                cu
                  .mul(cu)
                  .mul(3)
                  .add(cv.mul(cv).mul(7))
                  .add(cu.mul(cv).mul(5))
                  .add(cu)
                  .add(cv.mul(4)),
                11,
              ).add(0.5),
            ).toVar()
            const quarter = QUARTERS.reduce<F>(
              (q, kind, k) => select(n.equal(k), float(kind), q),
              float(QUARTER.lawn),
            ).toVar()
            /** Metres in from the quarter's edge. */
            const inside = min(min(u, float(W).sub(u)), min(v, float(W).sub(v))).toVar()
            const mu = u.sub(W / 2).toVar()
            const turf = float(1)
              .add(mottle(14, 56).mul(0.09))
              .add(mottle(3, 75).mul(0.07))
              .toVar()
            const lawn = P.lawn.mul(turf).toVar()
            const q = vec3(lawn).toVar()
            // What lies under trees thins out into the lawn unevenly, not along a square.
            const under = smoothstep(1, 6, inside.add(mottle(7, 80).mul(5))).toVar()
            If(quarter.equal(QUARTER.planes), () => {
              const litter = smoothstep(-0.25, 0.3, mottle(11, 76))
              q.assign(
                mix(lawn, mix(P.groveFloor, P.litter, litter.mul(0.4)).mul(turf), under),
              )
            })
              .ElseIf(quarter.equal(QUARTER.beds), () => {
                // Long beds of violets and greens, a path down the middle.
                const row = stripes(v.sub(1.5), 3, 0.62)
                const which = fract(floor(v.sub(1.5).div(3)).mul(0.381))
                const crop = mix(
                  mix(P.gardenGreen, P.gardenBlue, which),
                  P.violets,
                  step(0.62, which).mul(0.4),
                )
                const bed = mix(P.gardenEarth, crop, row).mul(turf)
                const within = smoothstep(3.5, 4, inside).mul(smoothstep(0.9, 1.3, abs(mu)))
                q.assign(mix(P.walk, bed, within.mul(0.85).add(0.15)))
              })
              .ElseIf(quarter.equal(QUARTER.laurels), () => {
                const thick = smoothstep(-0.3, 0.2, mottle(9, 79))
                q.assign(mix(lawn, P.laurel, thick.mul(0.6).mul(under)))
              })
              .ElseIf(quarter.equal(QUARTER.orchard), () => {
                q.assign(P.orchardGrass.mul(turf))
              })
              .Else(() => {
                // Rougher grass, left longer in drifts.
                q.assign(
                  mix(lawn, P.meadow, smoothstep(-0.1, 0.35, mottle(16, 77)).mul(0.6)),
                )
              })
            // The beds and orchards have a walk all round. Lawns, planes and
            // laurels run on into each other, but for the garden's long walks: every other
            // one along it, the avenues the pipeline plants, and every third across.
            const formal = quarter.equal(QUARTER.beds).or(quarter.equal(QUARTER.orchard))
            const across = mod(cu, 3).toVar()
            const toLong = min(
              select(mod(cv, 2).lessThan(0.5), v, float(W).sub(v)),
              select(
                across.lessThan(0.5),
                u,
                select(across.greaterThan(1.5), float(W).sub(u), float(W)),
              ),
            )
            const toWalk = select(formal, inside, toLong)
            const walk = float(1).sub(
              smoothstep(float(1.6).sub(aa), float(1.6).add(aa), toWalk),
            )
            look.assign(mix(q, P.walk, walk.mul(0.75)))
          })
      })

    // Each plot a shade its own, muted a quarter of the way to the map's ground so the
    // patchwork stays quiet under the model. It is drawn as the map's ground, lit as it
    // is, taken from `REFERENCE` towards the plot's own colour: where the terrain is
    // greener or darker, so are the fields, and they thin out into it without an edge.
    const ref = vec3(REFERENCE.r, REFERENCE.g, REFERENCE.b)
    look.assign(mix(look, ref, 0.25))
    const shade = float(0.975).add(t.mul(0.05))
    const lit = clamp(vec3(colour).div(ref), 0.5, 1.6).toVar()
    // Close in, the soil and the growth on it are uneven underfoot.
    const grain = float(1).add(mottle(5, 64).mul(0.07)).add(mottle(1.2, 69).mul(0.1))
    const ground = look.mul(shade).mul(grain).mul(lit).toVar()

    // Hedges and walls between plots, a metre wide; lanes of trodden earth three wide,
    // fading to a hint when narrower than a pixel or two.
    const hedgeW = max(float(0.55), pxM.mul(0.6))
    const hedge = float(1)
      .sub(smoothstep(hedgeW.sub(aa), hedgeW.add(aa), toEdge))
      .mul(mix(float(0.55), float(0.15), smoothstep(0.6, 3, pxM)))
    // Neither on open ground nor in a recorded one while it stands, whose edge the
    // lane field carries only to keep it smooth (pipeline fields.ts); out of its years
    // its plots' hedges and lanes show.
    const plotted = select(kind.equal(LAND.open).or(kind.equal(LAND.recorded)), 0, 1)
    ground.assign(mix(ground, P.hedge.mul(lit), hedge.mul(plotted)))
    // Never wider than the lane field's offset along block edges that are not lanes.
    const laneW = clamp(pxM.mul(0.8), 1.5, 3)
    const lane = float(1)
      .sub(smoothstep(laneW.sub(aa), laneW.add(aa), toLane))
      .mul(mix(float(0.85), float(0.35), smoothstep(1.5, 6, pxM)))
    const wayside = kind
      .equal(LAND.open)
      .and(tone.equal(WAYSIDE.tone))
      .and(g8.equal(WAYSIDE.wet))
    const crossed = select(wayside, 1, plotted)
    ground.assign(mix(ground, P.lane.mul(lit), lane.mul(crossed)))
    drawn.assign(mix(colour, ground, keep))
  })
  return drawn
}
