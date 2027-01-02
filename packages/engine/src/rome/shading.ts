import * as THREE from 'three/webgpu'
import {
  abs,
  clamp,
  dot,
  float,
  floor,
  Fn,
  fract,
  length,
  sin,
  If,
  int,
  ivec2,
  max,
  min,
  mix,
  normalize,
  select,
  smoothstep,
  texture,
  textureLoad,
  uniform,
  vec2,
  vec3,
} from 'three/tsl'

// fields.ts imports this file too; each only calls the other's functions when a
// shader is built, by when both are loaded.
import { fieldUniforms, groundStanding, plotShown } from './fields.ts'
import { C } from './builder.ts'
import { LAID_TO_M, OWN_FROM_M } from './lift.ts'
import { evidenceUniforms, LEVEL, paled, plasterGround } from './evidence.ts'
import { LANE_CLAMP_M, LANE_TEXEL_M, type LaneField } from './lanes.ts'
import { WEAR_TEXEL_M, type WearField } from './wear.ts'
import { OCC_STEP_M } from './occlusionGrid.ts'
import { BED, riverBank, riverWater, surfaced } from './river.ts'
import { FIRST } from './tiles.ts'
import { seededNoise } from '../terrain/noise.ts'

/**
 * The ground the model of Rome stands on (DESIGN.md §7.7), printed onto the terrain
 * when the map is zoomed right into the city. The buildings are ModelLayer's; this is
 * the ground under them:
 *
 * - **The ground** keeps the terrain's own colour, laid on and lit by the smoothed
 *   relief (`groundLift`, `smoothGradient`), not the surface model the rest of the
 *   map uses, whose modern buildings would show through.
 * - **The Tiber** on its real course, in place of the coarse river line, across
 *   the whole grid (see `riverSwap`).
 * - **Streets and roads** (streets.ts) as paved ways between the houses, paler than
 *   the ground; roads wider.
 * - **The Forum's square**, paved across in tufa and then travertine, its worn slabs
 *   drawn close in (`forumPaving`).
 *
 * - **The walled city's ground** as trodden earth, where it is not paved.
 * - **The model's shadows**, baked, where the ground does not take the real ones
 *   (sun.ts).
 */
export const planUniforms = {
  enabled: uniform(1),
  /** Device pixels per CSS pixel: line widths are CSS px. */
  pixelRatio: uniform(1),
  /**
   * How large a pixel is taken to be by what is painted on the ground and the city, of those
   * drawn. Under 1 as the map moves, when each frame is drawn at fewer pixels and many add up
   * to the screen's (miniature.ts): furrows, windows and tiles show as they do at rest, not
   * only once it stops.
   */
  fineness: uniform(1),
  /** The plate's grid: north-west corner (plane metres), extent in metres and texels. */
  plateOrigin: uniform(new THREE.Vector2(0, 0)),
  plateSize: uniform(new THREE.Vector2(1, 1)),
  plateTexels: uniform(new THREE.Vector2(1, 1)),
  /** Clamps of the plate's fields, metres: (unused), circuit, river, reach. */
  plateClamps: uniform(new THREE.Vector4(12, 48, 16, 1400)),
  /** The street field's clamp, metres. */
  streetClamp: uniform(12),
  /** The lanes' field (lanes.ts): its south-west corner, plane metres, and its size in metres. */
  laneOrigin: uniform(new THREE.Vector2(0, 0)),
  laneSize: uniform(new THREE.Vector2(1, 1)),
  /** The same of the field of its worn ground (wear.ts). */
  wearOrigin: uniform(new THREE.Vector2(0, 0)),
  wearSize: uniform(new THREE.Vector2(1, 1)),
  /** The model's own overshadowing (ModelLayer `Occlusion`): its grid's corner and size, metres. */
  shutOrigin: uniform(new THREE.Vector2(0, 0)),
  shutSize: uniform(new THREE.Vector2(1, 1)),
  /** The Forum's square: its field's clamp, metres (0 until loaded), and its length's direction. */
  squareClamp: uniform(0),
  squareAxis: uniform(new THREE.Vector2(1, 0)),
  /** The year its travertine was laid (pipeline model.ts `FORUM_PAVING`); tufa before. */
  travertineFrom: uniform(-43),
  /** The first year of the ways to a bridge built within the years shown (pipeline plate.ts). */
  laterWaysFrom: uniform(-45),
  /** How much the terrain is laid on the smoothed ground: set per frame from the scale. */
  flatten: uniform(0),
  /** 0 until the plate has loaded. */
  loaded: uniform(0),
  /** How far the model stands (ModelLayer's `grow`). */
  meshShown: uniform(0),
  /**
   * How much the relief under the city is drawn up, so the hills read from above:
   * the smoothed slope's light is exaggerated this many times, on the ground and in
   * the wash over the model (`reliefWash`). Twice, with the valley floors at their
   * ancient depth (pipeline ground.ts): more, and a real slope falls muddy.
   */
  relief: uniform(2),
  /**
   * How far the terrain lies under the ground the model stands on, metres. The model's
   * pavings and yards lie a few centimetres over that ground, and the terrain's mesh
   * is coarser than it: from afar a metre keeps them the ones seen; close in that would
   * stand every doorstep in the air. ModelLayer sets it from the scale.
   */
  under: uniform(1),
  /** The year shown, astronomical (ModelLayer sets it with the model's). */
  year: uniform(-62),
}

function blank(bytes = [255, 0, 255, 255]) {
  const t = new THREE.DataTexture(new Uint8Array(bytes), 1, 1)
  // As the plan's own: a shader built while this stands in is written to read it so.
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

/**
 * The texture nodes the shaders read, their values swapped in once loaded: the
 * plate's fields (plate-0 streets, plate-1 the river and the reach, plate-2 the
 * country, fields.ts), and the smoothed ground heights (ground.png, decoded to metres
 * by PlanLayer). The explicit UV keeps three from attaching a texture matrix to
 * every lookup. Each read supplies its own coordinates in the plate's grid.
 */
export const planTextures = {
  plate: [
    texture(blank([255, 0, 255, 255]), vec2(0)),
    texture(blank([255, 255, 0, 255]), vec2(0)),
    texture(blank([0, 0, 255, 255]), vec2(0)),
  ],
  ground: texture(blank([0, 0, 0, 255]), vec2(0)),
  lanes: texture(blank([255, 255, 255, 255]), vec2(0)),
  wear: texture(blank([255, 0, 0, 0]), vec2(0)),
  shut: texture(blank([0, 0, 0, 255]), vec2(0)),
}

/** Takes up the grid of what stands round each point, for the ground's shade (sun.ts). */
export function setShut(tex: THREE.Texture, origin: THREE.Vector2, size: THREE.Vector2) {
  planTextures.shut.value = tex
  planUniforms.shutOrigin.value.copy(origin)
  planUniforms.shutSize.value.copy(size)
}

/**
 * How open to the sky a point is, `up` metres over its ground, from the grid's `heights`
 * there: 1 open, less below its neighbours, by `near` for the houses close round it and
 * `far` for those further off.
 */
export function openness(heights: THREE.Node<'vec4'>, up: F, near: number, far: number) {
  const hs = heights.xy.mul(255 * OCC_STEP_M)
  const close = hs.x.sub(up).div(6).clamp(0, 1)
  const round = hs.y.sub(up).div(12).clamp(0, 1)
  return float(1).sub(close.mul(near)).sub(round.mul(far))
}

/** Takes up the model's lanes, once it is built (ModelLayer `load`). */
export function setLanes({ data, x0, y0, nx, ny }: LaneField) {
  const t = new THREE.DataTexture(data, nx, ny)
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  planTextures.lanes.value = t
  planUniforms.laneOrigin.value.set(x0, y0)
  planUniforms.laneSize.value.set(nx * LANE_TEXEL_M, ny * LANE_TEXEL_M)
}

/** Takes up the ground worn round the model's houses, once it is built (ModelLayer `load`). */
export function setWear({ data, x0, y0, nx, ny }: WearField) {
  const t = new THREE.DataTexture(data, nx, ny)
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  planTextures.wear.value = t
  planUniforms.wearOrigin.value.set(x0, y0)
  planUniforms.wearSize.value.set(nx * WEAR_TEXEL_M, ny * WEAR_TEXEL_M)
}

/** The trodden ground of the walled city. */
const EARTH = new THREE.Color('#B59D78')
/** That ground packed hard along a lane, swept and trodden to dust, lying damp, and where grass has come up in it. */
const LANE = new THREE.Color('#E2CFAE')
const DUST = new THREE.Color('#D3BF9D')
const DAMP = new THREE.Color('#87704F')
const TUFTS = new THREE.Color('#8B8E5C')
/** Churned by beasts and wetted, and bleached where it dries hard in the sun. */
const MIRE = new THREE.Color('#765F43')
const BLEACHED = new THREE.Color('#C9B28C')
/** A road of trodden earth, paler than the worn ground it crosses. */
const TRACK = new THREE.Color('#CDBE9C')
/** The squares its gravel lies in, one stone at most to each, metres. */
const GRAVEL_M = 0.45
/**
 * The Forum's slabs, metres, on average: in rows along its length, each row's joints
 * staggered. Their size is illustrative, not a survey's.
 */
export const SLAB = { row: 1.5, length: 3 }
/** The joints between them, metres: worn wide and filled with dirt. */
const JOINT_M = 0.09
/**
 * The square's tufa (Monte Verde's, a warm grey-brown), greyer than the earth round it so
 * that it reads as stone; where it is stained and trodden dark; and a slab newly laid.
 */
const FORUM_TUFA = new THREE.Color('#C6B699')
const FORUM_TUFA_STAIN = new THREE.Color('#A79474')
const FORUM_TUFA_FRESH = new THREE.Color('#D8CAAE')
/** The same of its travertine. */
const TRAVERTINE_STAIN = new THREE.Color('#BDAF93')
const TRAVERTINE_FRESH = new THREE.Color('#EEE4CB')
/**
 * The paved streets and roads: basalt, as the censors of 174 BCE had the city's
 * streets paved (Livy 41.27.5, "vias sternendas silice in urbe"), and the Via Appia
 * from the temple of Mars to Bovillae in 293 BCE (Livy 10.47.4). A warm grey, the lava weathered
 * and dusty, not black, so the city stays light.
 */
export const BASALT = C.basalt
/**
 * The basalt's blocks, metres across: polygonal, fitted to each other. Their size is
 * illustrative, not a survey's.
 */
const BLOCK_M = 0.7
/** The basalt where feet have polished it and dust lies in its joints, and where it is stained. */
const BASALT_WORN = new THREE.Color('#ADA490')
const BASALT_STAIN = new THREE.Color('#8B8272')
/**
 * The stones set along a paved way's edge, as the Appia's by the Porta Appia had them
 * (SITAR 12079), and the Praenestina's, of travertine, by the Porta Maggiore (SITAR 3582;
 * pipeline roads.ts). On the other ways they are a guess, as is their width everywhere.
 */
const KERB = new THREE.Color('#D2C7AF')
const KERB_M = 0.5
/** The joints between the blocks, metres across, with the dust and shade along them. */
const BLOCK_JOINT_M = 0.07
/** How far the trodden verge reaches into the grass beside a paved way, metres. */
const VERGE_M = 1.7
/**
 * The street field's codes (pipeline plate.ts): a way of earth's lie below `EARTH_BELOW`,
 * in four kinds of `EARTH_STEPS`, the steps how far off the nearest paving is, up to
 * `EARTH_PAVING_M`; a road's from there to `ROAD_BELOW`; a street's over that.
 */
const EARTH_BELOW = 128
const EARTH_STEPS = 32
const EARTH_PAVING_M = 8
const ROAD_BELOW = 175
/** A narrow way of earth's, in two kinds of `EARTH_STEPS` from here, the last of each a paved street's own. */
const NARROW_FROM = 160
/** Half its width, metres (pipeline plate.ts `WAY_HALF_M`). */
const NARROW_HALF_M = 2.4
/** The river: the map's own river colour (terrain/material.ts). */
const WATER = new THREE.Color('#3D7A8E')
const INK = new THREE.Color('#2A241E')
const LIGHT = new THREE.Vector3(-0.5, 0.5, 0.707).normalize()

type F = THREE.Node<'float'>
/**
 * A point in metres from the plate's corner, and how it changes over a pixel across and
 * down the screen, taken outside any branch. Plane metres themselves are too big for
 * float32 to hold finer than some centimetres, which shows in anything drawn that finely.
 */
export interface Here {
  at: THREE.Node<'vec2'>
  dx: THREE.Node<'vec2'>
  dy: THREE.Node<'vec2'>
}
/** Two numbers in [0, 1) for a lattice square: a sine hash, for keys under 289. */
const jitter = (k: THREE.Node<'vec2'>) =>
  fract(sin(vec2(dot(k, vec2(127.1, 311.7)), dot(k, vec2(269.5, 183.3)))).mul(43758.5453))
const rgb = (c: THREE.Color) => vec3(c.r, c.g, c.b)

/** Metres per CSS pixel from metres per device pixel. */
export const css = (pxM: F) => pxM.mul(planUniforms.pixelRatio)

/** How far the board reaches beyond everything on the plan, metres, before its wobble. */
const REACH_M = 1000
/** Where the plan begins to fade out towards that (`plateMask`), metres. */
export const FADES_FROM_M = REACH_M - 120

export const plateUV = (mx: F, my: F) =>
  vec2(
    mx.sub(planUniforms.plateOrigin.x).div(planUniforms.plateSize.x),
    planUniforms.plateOrigin.y.sub(my).div(planUniforms.plateSize.y),
  )

/** The distance beyond the hull of the plan, metres (plate-1 blue), at a level safe anywhere. */
export const reachAt = (mx: F, my: F) =>
  texture(planTextures.plate[1], plateUV(mx, my))
    .level(float(0))
    .b.mul(255)
    .sub(128)
    .div(127)
    .mul(planUniforms.plateClamps.w)

/** Smoothed ground height at a plane point, metres (a half-float texture, PlanLayer). */
export function groundAt(mx: F, my: F) {
  return texture(planTextures.ground, plateUV(mx, my)).level(float(0)).r
}

/**
 * For the terrain's vertex shader: the smoothed height the ground takes under the
 * model, and how much it takes it — all of it well inside the board, easing back to
 * the terrain's own over 300 m, and only while the board shows.
 */
export function groundLift(mx: F, my: F) {
  const inside = float(1).sub(smoothstep(LAID_TO_M, OWN_FROM_M, reachAt(mx, my)))
  return {
    height: groundAt(mx, my),
    weight: inside
      .mul(planUniforms.flatten)
      .mul(planUniforms.loaded)
      .mul(planUniforms.enabled),
  }
}

/**
 * How much the ground takes the model's real shadows (sun.ts): all of them well inside
 * the laid-smooth ground, fading out before the terrain starts to rise back to its own
 * heights, off which the model stands. Past it the terrain has them baked.
 */
export function groundShadowed(mx: F, my: F) {
  return float(1).sub(smoothstep(LAID_TO_M - 90, LAID_TO_M - 20, reachAt(mx, my)))
}

/**
 * How much of the plan shows at a plane point: all of it within ~900 m of everything
 * on it, from 18 m/px in, none from 26 out. The terrain uses it to hold back the
 * coarse river line and the map's roads where the plan draws the Tiber and the
 * streets. `pxM` must be taken outside a branch.
 */
export function plateMask(mx: F, my: F, pxM: F) {
  return planZoom(pxM).mul(float(1).sub(smoothstep(FADES_FROM_M, REACH_M, reachAt(mx, my))))
}

/** How much of the plan shows at a scale: all of it from 18 m/px in, none from 26 out. */
function planZoom(pxM: F) {
  return float(1)
    .sub(smoothstep(18, 26, css(pxM)))
    .mul(planUniforms.enabled)
    .mul(planUniforms.loaded)
}

/** How much the terrain is lit by the smoothed relief (`smoothGradient`) at a point. */
export function smoothWeight(mx: F, my: F) {
  return groundLift(mx, my).weight.mul(planUniforms.meshShown)
}

/**
 * The wash of relief laid over the model, as an illustrated map shades its hills:
 * the smoothed ground lit from the north-west with its slope drawn up
 * (`planUniforms.relief`), so slopes turned from the light fall darker, and the
 * hilltops a little lighter than the valleys. 1 on flat ground at the valleys' mean.
 */
export function reliefWash(mx: F, my: F) {
  // Taken across 12 m, so it follows the hills and not the sharp steps a building's
  // site was levelled with, which would print as blotches on its roof.
  const g = smoothGradient(mx, my, 12).mul(planUniforms.relief)
  const n = normalize(vec3(g.x.negate(), g.y.negate(), 1))
  const lit = dot(n, vec3(LIGHT.x, LIGHT.y, LIGHT.z)).div(LIGHT.z)
  const high = smoothstep(18, 55, groundAt(mx, my))
  return clamp(lit, 0.7, 1.3).mul(mix(float(0.9), float(1.07), high))
}

/**
 * How much the map's river line gives way to the plan's Tiber, and so how much of the
 * plan's Tiber is drawn: all of it across the plate's grid, not only the board, so
 * the farmland beside it (fields.ts) always has its river; crossfading to the map's
 * line before the grid's edge. The two follow the same course (OpenStreetMap's), so
 * the one hands over to the other without a break.
 */
export function riverSwap(mx: F, my: F, pxM: F) {
  return planZoom(pxM).mul(smoothstep(TIBER_EDGE_M, TIBER_EDGE_M * 3, insideGrid(mx, my)))
}

/** The plan's Tiber fades into the map's line from this far inside the grid's edge, metres. */
const TIBER_EDGE_M = 150

/** How far a plane point lies inside the plate's grid, metres. */
function insideGrid(mx: F, my: F) {
  const uv = plateUV(mx, my)
  return min(
    min(uv.x, float(1).sub(uv.x)).mul(planUniforms.plateSize.x),
    min(uv.y, float(1).sub(uv.y)).mul(planUniforms.plateSize.y),
  )
}

/**
 * How much the plan's streets show at a scale: all of them while a road's line fits
 * well inside the street field's clamp, none once it would reach it — every texel
 * would then read as street. Coarser than that the map's own roads draw instead.
 * `pxM` is metres per device pixel.
 */
export function streetsShow(pxM: F) {
  const roadHalf = max(planUniforms.pixelRatio.mul(pxM).mul(2), 5)
  return float(1).sub(smoothstep(0.45, 0.8, roadHalf.div(planUniforms.streetClamp)))
}

/**
 * The smoothed ground's gradient at a plane point, metres per metre, x east and y
 * north as the terrain's own: under the model the terrain is lit and coloured by it,
 * so the surface model's modern buildings do not show as relief or rock.
 */
export function smoothGradient(mx: F, my: F, across = 4) {
  // Taken up as the model rises (`smoothWeight`); coarser, the surface model's
  // buildings are below a texel anyway.
  const step = float(across)
  return vec2(
    groundAt(mx.add(step), my).sub(groundAt(mx.sub(step), my)),
    groundAt(mx, my.add(step)).sub(groundAt(mx, my.sub(step))),
  ).div(step.mul(2))
}

/**
 * The plan over the terrain's colour at a plane point: the model's baked shadows
 * where its own cannot fall, the paved streets and roads, and the Tiber. `lit` is
 * the light the paving is shaded by. `pxM` is metres per device pixel, taken
 * outside any branch. Everything is drawn as far as the board reaches (`plate`), but
 * the roads, which run on as far as the country does (`roads`), and the Tiber, as far
 * as the grid (`tiber`).
 */
function planOver(
  colour: THREE.Node<'vec3'>,
  mx: F,
  my: F,
  pxM: F,
  lit: F,
  plate: F,
  roads: F,
  tiber: F,
  evidence: boolean,
  here: Here,
) {
  const aa = pxM.mul(0.6)
  const px = planUniforms.pixelRatio.mul(pxM)
  const line = (d: F, widthPx: number) =>
    float(1).sub(smoothstep(px.mul(widthPx / 2).sub(aa), px.mul(widthPx / 2).add(aa), d))
  const ex = here.at
  const uv2 = ex.div(planUniforms.plateSize).mul(vec2(1, -1))
  const p0 = texture(planTextures.plate[0], uv2).level(float(0))
  const p1 = texture(planTextures.plate[1], uv2).level(float(0))
  const river = p1.g.mul(255).sub(128).div(127).mul(planUniforms.plateClamps.z)
  const out = vec3(colour).toVar()

  // Inside the walls the ground between the houses is trodden earth, not grass: the
  // terrain's colour pulled most of the way to it, its relief kept.
  const city = p1.r.mul(255).sub(128).div(127).mul(planUniforms.plateClamps.y)
  // A recorded garden standing inside the wall keeps its own ground (fields.ts).
  const walled = float(1)
    .sub(smoothstep(-24, 8, city))
    .toVar()
  // Outside them it is bare round the houses of the quarters, in the years they stand: the
  // grass comes back by tongues and not along a line.
  const worn = ex.add(planUniforms.plateOrigin.sub(planUniforms.wearOrigin))
  const wear = texture(planTextures.wear, worn.div(planUniforms.wearSize)).level(float(0))
  const bare = wear.b.toVar()
  If(bare.greaterThan(0).and(walled.lessThan(1)), () => {
    const by = inYear(
      planTextures.wear,
      wear,
      worn.div(WEAR_TEXEL_M),
      planUniforms.wearSize.div(WEAR_TEXEL_M),
      (t) => ({ years: t.rg, value: t.b, none: 0 }),
    ).toVar()
    const tongues = roughness(ex, 5.5, 40, css(pxM)).mul(0.45)
    bare.assign(smoothstep(0.2, 0.75, by.add(tongues)).mul(smoothstep(0, 0.1, by)))
    walled.assign(max(walled, bare))
  })
  If(walled.greaterThan(0), () => {
    walled.mulAssign(float(1).sub(groundStanding(mx, my)))
  })
  out.assign(
    mix(out, rgb(EARTH).mul(lit), walled.mul(0.8).mul(planUniforms.meshShown).mul(plate)),
  )
  const near = float(1).sub(smoothstep(1.2, 3, css(pxM)))
  const shown = near.mul(plate).mul(planUniforms.meshShown)
  If(shown.greaterThan(0.01), () => {
    const past = p0.b.mul(planUniforms.streetClamp).sub(3)
    const at = ex
      .add(planUniforms.plateOrigin.sub(planUniforms.laneOrigin))
      .div(planUniforms.laneSize)
    // The lanes worn in every year, and the nearest worn in some, if the year shown is one.
    const lanes = texture(planTextures.lanes, at).level(float(0))
    const texels = planUniforms.laneSize.div(LANE_TEXEL_M)
    const nearest = lanes.r.toVar()
    // One worn in some years counts only where it is the nearer, wherever it is worn.
    If(lanes.g.lessThan(nearest), () => {
      const some = inYear(planTextures.lanes, lanes, at.mul(texels), texels, (t) => ({
        years: t.ba,
        value: t.g,
        none: 1,
      }))
      nearest.assign(min(nearest, some))
    })
    const lane = nearest.mul(LANE_CLAMP_M)
    // Outside the walls only the lanes are earth, the turf coming in along their edges.
    const edge = lane.add(roughness(ex, 3.4, 38, css(pxM)).mul(1.1))
    const grown = roughness(ex, 5, 39, css(pxM)).mul(0.25)
    const track = float(1)
      .sub(smoothstep(1.2, 2.8, edge))
      .mul(clamp(float(0.78).sub(grown), 0.5, 0.95))
    const cover = max(walled, track)
    If(cover.greaterThan(0), () => {
      const earth = troddenEarth(ex, past, lane, wear.a, css(pxM)).mul(lit)
      out.assign(mix(out, earth, cover.mul(shown).mul(0.85)))
    })
  })

  // The river's bank over the edges of the fields, outside the wall.
  const onBank = smoothstep(-24, 8, city)
    .mul(float(1).sub(smoothstep(5, 16, css(pxM))))
    .mul(tiber)
    .toVar()
  If(onBank.greaterThan(0).and(river.lessThan(36)), () => {
    onBank.mulAssign(float(1).sub(troddenAt(uv2)))
    out.assign(mix(out, riverBank(out, ex, river, lit, css(pxM)), onBank))
  })

  // Baked shadows, as the model rises, where the ground does not take its real ones:
  // out in the country, as its fields come in, since most there are its trees'
  // (fields.ts `plotShown`).
  const baked = p0.r
    .mul(0.3)
    .mul(planUniforms.meshShown)
    .mul(float(1).sub(groundShadowed(mx, my)))
    .mul(plate)
    .toVar()
  If(baked.greaterThan(0), () => {
    out.assign(out.mul(float(1).sub(baked.mul(plotShown(mx, my)))))
  })

  // The Forum's square, paved: tufa, then Caesar's travertine. Its edge is worn, not
  // ruled: it wanders a little, and earth from the ground round it lies over it.
  const toSquare = p0.g.mul(255).sub(128).div(127).mul(planUniforms.squareClamp)
  const hasSquare = select(planUniforms.squareClamp.greaterThan(0), float(1), float(0))
    .mul(planUniforms.meshShown)
    .mul(plate)
  const onSquare = float(0).toVar()
  If(hasSquare.greaterThan(0).and(toSquare.lessThan(aa.add(2))), () => {
    const mpp = css(pxM)
    const { stone, loose } = forumPaving(here, mpp)
    const ragged = toSquare.add(loose.mul(1.5)).add(roughness(ex, 1.7, 42, mpp).mul(0.5))
    const soft = max(aa, 0.12)
    onSquare.assign(
      float(1)
        .sub(smoothstep(soft.negate(), soft, ragged))
        .mul(hasSquare),
    )
    const drift = smoothstep(-8, 0.5, toSquare).mul(
      smoothstep(-0.5, 0.4, roughness(ex, 3.3, 43, mpp).add(smoothstep(-4, 0, toSquare))),
    )
    const surface = mix(stone, rgb(EARTH), drift.mul(0.75)).mul(lit)
    out.assign(mix(out, surface, onSquare))
  })

  // Paved streets and roads, and ways of trodden earth.
  const toStreet = p0.b.mul(planUniforms.streetClamp)
  /** How much of a pixel is street, and how sure its line is (`LEVEL`). */
  const onStreet = float(0).toVar()
  const streetLevel = float(0).toVar()
  // As far from one as the widest is drawn, with its edge.
  const widest = max(px.mul(2), 5).add(max(aa, 1.8)).add(px.mul(0.3))
  If(toStreet.lessThan(widest).and(max(plate, roads).greaterThan(0)), () => {
    // What a line is differs from texel to texel, so how far past the paving's edge a
    // point is, and past the earth's, are worked out at the four texels round it and
    // drawn between them: where the two meet, each keeps a straight edge.
    const texel = uv2.mul(planUniforms.plateTexels).sub(0.5)
    const corner = floor(texel)
    const part = texel.sub(corner)
    const roadHalf = max(px.mul(2), 5).toVar()
    const streetHalf = max(px.mul(1.4), 3).toVar()
    const pastPaving = float(0).toVar()
    const pastEarth = float(0).toVar()
    const most = float(0).toVar()
    const pavedCode = float(0).toVar()
    // How far the line of a narrow way is from each texel, and whether all four are one's.
    const offs: F[] = []
    const allNarrow = float(1).toVar()
    const later = planUniforms.year.lessThan(planUniforms.laterWaysFrom)
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      const cell = clamp(corner.add(vec2(i, j)), vec2(0), planUniforms.plateTexels.sub(1))
      const read = textureLoad(
        planTextures.plate[0],
        ivec2(int(cell.x), int(cell.y)),
      ) as unknown as THREE.Node<'vec4'>
      const stored = read.toVar()
      const share = (i ? part.x : float(1).sub(part.x)).mul(
        j ? part.y : float(1).sub(part.y),
      )
      const code = floor(stored.a.mul(255).add(0.5)).toVar()
      const far = stored.b.mul(planUniforms.streetClamp).toVar()
      // A way of earth's code (pipeline plate.ts `earthCode`): how far the nearest
      // paving is, whether that is a road's, and whether the way is a later bridge's.
      const over = code.sub(NARROW_FROM)
      const nth = over.sub(floor(over.div(EARTH_STEPS)).mul(EARTH_STEPS))
      const isNarrow = over
        .greaterThan(-0.5)
        .and(over.lessThan(EARTH_STEPS * 2))
        .and(nth.lessThan(EARTH_STEPS - 1.5))
      const isEarth = code.lessThan(EARTH_BELOW).or(isNarrow)
      allNarrow.mulAssign(select(isNarrow, float(1), float(0)))
      offs.push(far)
      const kind = floor(select(isNarrow, over, code).div(EARTH_STEPS)).toVar()
      const step = select(isNarrow, over, code).sub(kind.mul(EARTH_STEPS))
      const toPaving = select(
        step.greaterThan(
          select(isNarrow, float(EARTH_STEPS - 2.5), float(EARTH_STEPS - 1.5)),
        ),
        planUniforms.streetClamp,
        step.mul(EARTH_PAVING_M / (EARTH_STEPS - 1)),
      )
      const byRoad = fract(kind.div(2)).greaterThan(0.25)
      const notYet = kind.greaterThan(1.5).and(later)
      const isRoad = select(isEarth, byRoad, code.lessThan(ROAD_BELOW))
      pastPaving.addAssign(
        select(isEarth, toPaving, far)
          .sub(select(isRoad, roadHalf, streetHalf))
          .mul(share),
      )
      pastEarth.addAssign(
        select(isEarth.and(notYet.not()), far, planUniforms.streetClamp)
          .sub(select(isNarrow, roadHalf.sub(5 - NARROW_HALF_M), roadHalf))
          .mul(share),
      )
      If(isEarth.not().and(share.greaterThan(most)), () => {
        most.assign(share)
        pavedCode.assign(code)
      })
    }
    // A narrow way is hardly wider than a texel, and its distances, drawn between texels
    // either side of its line, never fall to nothing on it: it would break into beads. Each
    // is given the side of the line it is on, as the four of a straight line's must lie:
    // on a plane, and rising a metre in a metre.
    If(allNarrow.greaterThan(0.5), () => {
      const wide = planUniforms.plateSize.x.div(planUniforms.plateTexels.x)
      const least = float(1e6).toVar()
      const off = float(0).toVar()
      for (const a of [1, -1])
        for (const b of [1, -1])
          for (const c of [1, -1]) {
            const [d0, d1, d2, d3] = [
              offs[0],
              offs[1].mul(a),
              offs[2].mul(b),
              offs[3].mul(c),
            ]
            const bent = d0.add(d3).sub(d1).sub(d2)
            const east = d1.sub(d0).add(d3).sub(d2).mul(0.5)
            const south = d2.sub(d0).add(d3).sub(d1).mul(0.5)
            const steep = length(vec2(east, south)).sub(wide)
            const wrong = bent.mul(bent).add(steep.mul(steep)).toVar()
            If(wrong.lessThan(least), () => {
              least.assign(wrong)
              off.assign(mix(mix(d0, d1, part.x), mix(d2, d3, part.x), part.y))
            })
          }
      pastEarth.assign(abs(off).sub(roadHalf.sub(5 - NARROW_HALF_M)))
    })
    const soft = max(aa, 1.8)
    const paved = float(1).sub(smoothstep(aa.negate(), aa, pastPaving))
    const trodden = float(1)
      .sub(smoothstep(soft.negate(), soft, pastEarth))
      .toVar()
    const show = streetsShow(pxM).mul(max(plate, roads))
    // A pixel's size on the ground whichever way the map is turned and tilted: seen from
    // the side it covers far more ground away from the eye than across.
    const across = length(here.dx).toVar()
    const away = length(here.dy).toVar()
    const mpp = css(max(across.mul(away).sqrt(), 1e-4)).toVar()
    // The paving's own look, while its edge is where it was laid and not widened to be seen.
    const laid = float(1)
      .sub(smoothstep(0.8, 2.2, mpp))
      .mul(show)
      .toVar()
    const broad = float(0).toVar()
    const fine = float(0).toVar()
    If(laid.greaterThan(0.001).and(min(pastPaving, pastEarth).lessThan(VERGE_M)), () => {
      broad.assign(roughness(ex, 17, 48, mpp))
      fine.assign(roughness(ex, 3.7, 49, mpp))
    })
    const lie = broad.add(fine.mul(0.6)).toVar()

    // A road of earth: packed hard and pale where most walk, looser and darker to its
    // sides, where the grass comes in over its edge.
    const track = rgb(TRACK).toVar()
    const cover = float(0.75).toVar()
    If(laid.greaterThan(0.001).and(pastEarth.lessThan(VERGE_M)), () => {
      const past = pastEarth
        .add(fine.mul(1.3))
        .add(roughness(ex, 1.3, 50, mpp).mul(0.35))
        .toVar()
      const rim = max(aa, 0.7)
      const ragged = float(1).sub(smoothstep(rim.negate(), rim, past))
      const packed = smoothstep(0.2, 2.2, past.negate())
      const earth = mix(
        mix(rgb(EARTH), rgb(TUFTS), 0.25),
        rgb(LANE),
        packed.mul(0.62),
      ).toVar()
      earth.assign(mix(earth, rgb(DAMP), smoothstep(0.05, 0.6, lie.negate()).mul(0.3)))
      earth.assign(mix(earth, rgb(DUST), smoothstep(0, 0.6, lie).mul(0.5)))
      // Gravel, each stone in its own square of a lattice, till they are too fine to draw.
      const stones = float(1).sub(
        smoothstep(GRAVEL_M * 0.25, GRAVEL_M * 0.6, max(across, away)),
      )
      If(stones.greaterThan(0.001).and(ragged.greaterThan(0)), () => {
        const q = ex.div(GRAVEL_M)
        const base = floor(q)
        const h = jitter(base.sub(floor(base.div(289)).mul(289)))
        const off = length(q.sub(base).sub(h.mul(0.4).add(0.3))).mul(GRAVEL_M)
        const size = fract(h.x.mul(13.7)).mul(0.16).add(0.1).mul(GRAVEL_M)
        const wide = max(across.mul(away).sqrt(), 0.004)
        const stone = clamp(size.sub(off).div(wide).add(0.5), 0, 1)
          .mul(select(h.y.greaterThan(0.55), float(1), float(0)))
          .mul(stones)
        earth.mulAssign(float(1).add(stone.mul(fract(h.y.mul(29.3)).sub(0.6).mul(0.5))))
      })
      track.assign(mix(track, earth, laid))
      cover.assign(mix(cover, float(0.96), laid))
      trodden.assign(mix(trodden, ragged, laid))
    })
    out.assign(mix(out, track.mul(lit), trodden.mul(cover).mul(show)))
    // Its dust warms the grey, seen close.
    const basalt = mix(rgb(BASALT), rgb(DUST), laid.mul(0.16)).toVar()
    If(laid.greaterThan(0.001).and(pastPaving.lessThan(VERGE_M)), () => {
      // Beside it the turf is trodden away, by more here and less there.
      const verge = float(1)
        .sub(smoothstep(0, VERGE_M, pastPaving.add(lie.mul(1.3)).add(0.3)))
        .mul(smoothstep(-0.3, 0, pastPaving))
      out.assign(
        mix(out, mix(rgb(EARTH), rgb(DUST), 0.45).mul(lit), verge.mul(laid).mul(0.8)),
      )

      If(paved.greaterThan(0), () => {
        // Worn pale in broad patches and stained in others, which show from farther off
        // than its blocks do.
        basalt.assign(
          mix(basalt, rgb(BASALT_WORN), smoothstep(-0.05, 0.6, lie).mul(0.75).mul(laid)),
        )
        basalt.assign(
          mix(
            basalt,
            rgb(BASALT_STAIN),
            smoothstep(0.05, 0.65, lie.negate()).mul(0.5).mul(laid),
          ),
        )
        // Close in, the joints between its polygonal blocks: the edges of cells round a
        // jittered point in each square of a lattice, each block a shade apart.
        const blocks = float(1)
          .sub(smoothstep(BLOCK_M * 0.45, BLOCK_M, max(across, away)))
          .toVar()
        const seam = float(0).toVar()
        const tone = float(0.5).toVar()
        If(blocks.greaterThan(0.001), () => {
          const q = ex.div(BLOCK_M)
          const base = floor(q)
          const f = q.sub(base)
          const near = float(8).toVar()
          const next = float(8).toVar()
          const toNear = vec2(0).toVar()
          const toNext = vec2(0).toVar()
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const n = vec2(dx, dy)
              const k = base.add(n)
              const h = jitter(k.sub(floor(k.div(289)).mul(289)))
              const to = n.add(h.mul(0.9).add(0.05)).sub(f).toVar()
              const d = dot(to, to).toVar()
              If(d.lessThan(near), () => {
                next.assign(near)
                toNext.assign(toNear)
                near.assign(d)
                toNear.assign(to)
                tone.assign(h.x)
              }).ElseIf(d.lessThan(next), () => {
                next.assign(d)
                toNext.assign(to)
              })
            }
          // How far off the joint is, and how wide a pixel is across it: a joint running
          // away from the eye stays sharp where one lying across the view has blurred.
          const apart = toNext.sub(toNear)
          const gap = max(length(apart), 1e-3)
          const way = apart.div(gap)
          const edge = next.sub(near).div(gap.mul(2)).mul(BLOCK_M)
          const wide = max(
            abs(dot(here.dx, way)).add(abs(dot(here.dy, way))),
            0.004,
          ).toVar()
          seam.assign(
            clamp(float(BLOCK_JOINT_M).add(wide).mul(0.5).sub(edge).div(wide), 0, 1)
              .mul(min(float(BLOCK_JOINT_M).div(wide), 1))
              .mul(blocks),
          )
        })
        // The kerb's stones break where the blocks beside them do.
        const kerb = smoothstep(aa.negate(), aa, pastPaving.add(KERB_M))
          .mul(float(1).sub(smoothstep(0.25, 0.6, mpp)))
          .toVar()
        basalt.assign(mix(basalt, rgb(KERB), kerb.mul(0.9)))
        basalt.mulAssign(float(1).add(tone.sub(0.5).mul(0.2).mul(blocks)))
        basalt.mulAssign(float(1).sub(seam.mul(0.4)))
        // Earth trodden and washed in over the edges, in places over the kerb.
        const drift = smoothstep(-2.2, 0.3, pastPaving.add(lie.mul(2.4)).sub(0.5))
        basalt.assign(mix(basalt, rgb(DUST), drift.mul(0.4).mul(laid)))
      })
    })
    out.assign(mix(out, basalt.mul(lit), paved.mul(0.9).mul(show)))
    out.assign(mix(out, rgb(INK), line(abs(pastPaving), 0.6).mul(0.12).mul(show)))
    onStreet.assign(max(paved, trodden).mul(show))
    const code = pavedCode
    const isGenerated = code.greaterThan(207).and(code.lessThan(239))
    const isSure = code
      .greaterThan(239)
      .or(code.greaterThan(151).and(code.lessThan(ROAD_BELOW)))
      .and(paved.greaterThan(0))
    streetLevel.assign(
      select(
        isGenerated.and(paved.greaterThan(0)),
        float(LEVEL.generated),
        select(isSure, float(LEVEL.known), float(LEVEL.guessed)),
      ),
    )
  })

  // Where one kind of evidence is shown alone (evidence.ts), the rest of the ground
  // turns to plaster: the streets and roads by how sure their line is, the Forum's
  // square as known, the recorded gardens as guessed; what lies between is the generated city's.
  const [, known, guessed, generated] = evidenceUniforms.paled
  if (evidence)
    If(known.add(guessed).add(generated).greaterThan(0), () => {
      const between = mix(
        paled(float(LEVEL.generated)),
        paled(float(LEVEL.guessed)),
        groundStanding(mx, my),
      )
      const pale = mix(
        mix(between, paled(float(LEVEL.known)), onSquare),
        paled(streetLevel),
        onStreet,
      )
      // It turns with the fields' coming in: farther out the country is the map's own
      // terrain, which is no part of the model, and the plate's edge would show on it.
      const mine = max(plate, roads).mul(planUniforms.meshShown).mul(fieldUniforms.reveal)
      out.assign(plasterGround(out, pale.mul(mine)))
    })

  // The Tiber, with a soft darker bank. Where its own surface lies over it (river.ts), only
  // its bed, which shows through the water's edge.
  const water = float(1)
    .sub(smoothstep(aa.negate(), aa, river))
    .mul(tiber)
  // Close in, its own colour.
  const close = float(1).sub(smoothstep(5, 16, css(pxM)))
  If(water.greaterThan(0), () => {
    const seen = rgb(WATER).toVar()
    const under = smoothstep(0.9, 1, surfaced(mx, my)).toVar()
    If(close.greaterThan(0).and(under.lessThan(1)), () =>
      seen.assign(mix(seen, riverWater(ex, river, css(pxM)), close)),
    )
    seen.assign(mix(seen, BED.mul(lit), under))
    out.assign(mix(out, seen, water))
  })
  // The bank only while its line fits well inside the river field's clamp; coarser,
  // every texel near the water would read as bank.
  const bank = float(1).sub(
    smoothstep(0.3, 0.6, px.mul(0.7).div(planUniforms.plateClamps.z)),
  )
  out.assign(
    mix(
      out,
      mix(rgb(WATER).mul(0.75), BED.mul(0.72), close),
      line(abs(river), 1.4)
        .mul(mix(float(0.6), float(0.12), close))
        .mul(bank)
        .mul(tiber),
    ),
  )
  return out
}

/**
 * How far the open ground at `uv` on the plate is trodden bare (plate-2, pipeline
 * fields.ts), 0 to 1: a market's or a quay's, where nothing grows on the river's bank.
 */
function troddenAt(uv: THREE.Node<'vec2'>) {
  const at = uv.mul(planUniforms.plateTexels).sub(0.5)
  const base = floor(at).toVar()
  const f = at.sub(base).toVar()
  const bare = (dx: number, dy: number) => {
    const cell = clamp(base.add(vec2(dx, dy)), vec2(0), planUniforms.plateTexels.sub(1))
    const raw = textureLoad(
      planTextures.plate[2],
      ivec2(int(cell.x), int(cell.y)),
    ) as unknown as THREE.Node<'vec4'>
    // Open ground is 11 × 16 plus how worn it is, of 15.
    const worn = raw.r.mul(255).sub(11 * 16)
    return select(worn.greaterThan(9.5).and(worn.lessThan(15.5)), float(1), float(0))
  }
  return mix(mix(bare(0, 0), bare(1, 0), f.x), mix(bare(0, 1), bare(1, 1), f.x), f.y)
}

/**
 * A field's value at `spot`, in texels from its corner, in the year shown: `none` where the
 * texel's years, counted from `FIRST`, are others. `blended` is the field sampled there.
 * Where the four texels round it have the same years, that is the answer; where they do not,
 * each is asked for its years before they are blended, since asked after, the ground would
 * change at the texels' square edges.
 */
function inYear(
  field: THREE.TextureNode<'vec4'>,
  blended: THREE.Node<'vec4'>,
  spot: THREE.Node<'vec2'>,
  size: THREE.Node<'vec2'>,
  read: (t: THREE.Node<'vec4'>) => { years: THREE.Node<'vec2'>; value: F; none: number },
) {
  const stood = (t: THREE.Node<'vec4'>) => {
    const { years, value, none } = read(t)
    const span = years.mul(255).add(FIRST)
    const stands = planUniforms.year
      .greaterThan(span.x.sub(0.5))
      .and(planUniforms.year.lessThan(span.y.add(0.5)))
    return select(stands, value, float(none))
  }
  const texel = (at: THREE.Node<'vec2'>) => {
    const cell = clamp(at, vec2(0), size.sub(1))
    return textureLoad(
      field,
      ivec2(int(cell.x), int(cell.y)),
    ).toVar() as unknown as THREE.Node<'vec4'>
  }
  const out = stood(blended).toVar()
  const apart = abs(read(texel(floor(spot))).years.sub(read(blended).years))
  If(max(apart.x, apart.y).greaterThan(0.1 / 255), () => {
    const base = floor(spot.sub(0.5)).toVar()
    const f = spot.sub(0.5).sub(base).toVar()
    const one = (dx: number, dy: number) => stood(texel(base.add(vec2(dx, dy))))
    out.assign(mix(mix(one(0, 0), one(1, 0), f.x), mix(one(0, 1), one(1, 1), f.x), f.y))
  })
  return out
}

/** Unevenness `across` metres in size, about -0.6 to 0.6, gone where it is too fine to draw. */
const roughness = (at: THREE.Node<'vec2'>, across: number, seed: number, mpp: F) =>
  Fn(() => {
    const fade = float(1).sub(smoothstep(across * 0.25, across * 0.7, mpp))
    const value = float(0).toVar()
    If(fade.greaterThan(0), () => {
      value.assign(seededNoise(at.div(across), seed).mul(fade))
    })
    return value
  })()

/**
 * The Forum's paving: worn slabs in rows along the square, no two rows or slabs quite of
 * a size, each its own shade, some patched with newer stone, stained in broad patches
 * that show from farther off than the slabs do. Its stone and its years are recorded
 * (pipeline model.ts `FORUM_PAVING`); how the slabs lie and wear is illustrative.
 *
 * Each part is averaged over the ground a pixel covers, along and across the rows apart,
 * and comes to its own mean as it gets too fine to draw, so nothing beats against the
 * screen's pixels, however the ground is tilted.
 */
function forumPaving({ at, dx, dy }: Here, mpp: F) {
  const ax = planUniforms.squareAxis
  const side = vec2(ax.y.negate(), ax.x)
  const covers = (way: THREE.Node<'vec2'>) =>
    max(abs(dot(dx, way)).add(abs(dot(dy, way))), 0.004)
  const [pxAlong, pxAcross] = [covers(ax), covers(side)]
  const key = (x: F, y: F) => {
    const k = vec2(x, y)
    return jitter(k.sub(floor(k.div(289)).mul(289)))
  }
  /** The cell `v` lies in, their edges set off the whole numbers, and how far off the nearest edge is. */
  const cellOf = (v: F, edgeAt: (i: F) => F) => {
    const i = floor(v)
    const low = i.add(edgeAt(i))
    const high = i.add(1).add(edgeAt(i.add(1)))
    const cell = select(
      v.lessThan(low),
      i.sub(1),
      select(v.greaterThanEqual(high), i.add(1), i),
    )
    return { cell, off: min(abs(v.sub(low)), abs(v.sub(high))) }
  }
  /** How much of a pixel `px` wide is joint, `off` metres from the middle of one, of joints `every` metres. */
  const joint = (off: F, px: F, every: number) =>
    mix(
      clamp(float(JOINT_M).add(px).mul(0.5).sub(off).div(px), 0, 1).mul(
        min(float(JOINT_M).div(px), 1),
      ),
      float(JOINT_M / every),
      smoothstep(every * 0.3, every * 0.6, px),
    )
  const rows = cellOf(dot(at, side).div(SLAB.row), (i) => key(i, float(3)).x.mul(0.35))
  const row = rows.cell.toVar()
  const slabs = cellOf(
    dot(at, ax)
      .div(SLAB.length)
      .add(key(row, float(7)).x),
    (i) => key(i, row).x.mul(0.45),
  )
  const seam = max(
    joint(rows.off.mul(SLAB.row), pxAcross, SLAB.row),
    joint(slabs.off.mul(SLAB.length), pxAlong, SLAB.length),
  )
  const each = key(slabs.cell.add(101), row)
  const told = float(1)
    .sub(smoothstep(SLAB.row * 0.35, SLAB.row * 0.9, pxAcross))
    .mul(float(1).sub(smoothstep(SLAB.length * 0.35, SLAB.length * 0.9, pxAlong)))

  const travertine = planUniforms.year.greaterThanEqual(planUniforms.travertineFrom)
  const laid = select(travertine, rgb(C.travertine), rgb(FORUM_TUFA))
  const stained = select(travertine, rgb(TRAVERTINE_STAIN), rgb(FORUM_TUFA_STAIN))
  const fresh = select(travertine, rgb(TRAVERTINE_FRESH), rgb(FORUM_TUFA_FRESH))
  const stains = roughness(at, 23, 44, mpp)
    .mul(0.9)
    .add(roughness(at, 8, 45, mpp).mul(0.6))
    .add(roughness(at, 2.6, 46, mpp).mul(0.35))
  const stone = mix(laid, stained, smoothstep(-0.6, 0.7, stains).mul(0.6)).toVar()
  stone.assign(mix(stone, fresh, smoothstep(0.91, 0.94, each.y).mul(told).mul(0.45)))
  const tone = each.x.sub(0.5).mul(0.14).mul(told)
  const grain = roughness(at, 0.5, 47, mpp).mul(0.07)
  return {
    stone: stone.mul(float(1).add(tone).add(grain)).mul(float(1).sub(seam.mul(0.36))),
    /** How far short of the square's edge this slab stops, or runs over it, -0.5 to 0.5. */
    loose: fract(each.x.mul(7.3)).sub(0.5).mul(told),
  }
}

/**
 * The walled city's trodden earth at `at`, metres from the plate's corner. The lanes
 * (`lane`, metres from the middle of the nearest) are packed hard, pale and even, most
 * of all down the middle, and the edges of the paved streets are dusty (`past`, metres
 * from the paving). Along the walls either side it is darker, and off them, in the
 * yards, it varies only a little, damp here and dry there, with thin grass where nobody
 * walks: the ground under a city, quieter than its houses. `mud`, 0 to 1, is how churned
 * it is (wear.ts). How it lies is illustrative. Each size of roughness goes as it gets too fine to draw at
 * `mpp`, metres per CSS pixel.
 */
function troddenEarth(at: THREE.Node<'vec2'>, past: F, lane: F, mud: F, mpp: F) {
  const rough = (across: number, seed: number) => roughness(at, across, seed, mpp)
  const broad = rough(9, 31).toVar()
  const fine = rough(3.1, 32).toVar()
  const lie = broad.mul(0.6).add(fine.mul(0.6)).toVar()
  // A lane has no kerb: its edge wanders, and feet stray from it over the ground beside.
  const to = lane.add(fine.mul(0.9)).add(broad.mul(0.5)).toVar()
  const packed = float(1).sub(smoothstep(0.9, 3.1, to))
  const strayed = float(1).sub(smoothstep(1.5, 6.5, to))
  const unwalked = smoothstep(6, 11, min(lane, past))
  // Damp in patches in the yards; on open ground the sun dries it more evenly.
  const damp = smoothstep(-0.1, 0.5, lie).mul(mix(float(0.35), float(0.12), unwalked))
  const earth = mix(rgb(EARTH), rgb(DAMP), damp).toVar()
  // Broad stretches bleached and others not, so a wide ground is not one colour from above.
  earth.assign(mix(earth, rgb(BLEACHED), smoothstep(-0.25, 0.55, rough(27, 36)).mul(0.45)))
  const dusty = float(1).sub(smoothstep(0, 4, past))
  earth.assign(mix(earth, rgb(DUST), dusty.mul(0.4)))
  const tufts = smoothstep(0, 0.45, rough(7, 33).mul(0.7).add(rough(1.7, 34).mul(0.6)))
  earth.assign(mix(earth, rgb(TUFTS), tufts.mul(unwalked).mul(0.28)))
  earth.assign(mix(earth, rgb(DUST), strayed.mul(0.4)))
  // Along the feet of the walls, where nobody treads, lies what is swept aside.
  const swept = smoothstep(1.6, 2.6, lane).mul(float(1).sub(smoothstep(2.8, 4.5, lane)))
  earth.assign(mix(earth, rgb(DAMP), swept.mul(0.3)))
  const grit = float(1).add(rough(1.1, 35).mul(0.05)).add(rough(0.4, 37).mul(0.06))
  const middle = float(1)
    .sub(smoothstep(0, 1.6, lane))
    .mul(0.04)
  earth.assign(
    mix(earth, rgb(LANE).mul(middle.add(1).add(lie.mul(0.05))), packed.mul(0.68)),
  )
  // Mud, in puddles and hoof-churned patches that run out into the dry.
  const wet = smoothstep(0.15, 0.7, mud.add(lie.mul(0.5)))
  earth.assign(mix(earth, rgb(MIRE), wet.mul(0.7)))
  return earth.mul(grit)
}

/** The light the paving is shaded by: the smoothed ground's own slope. */
function slopeLight(mx: F, my: F) {
  const step = float(4)
  const gx = groundAt(mx.add(step), my).sub(groundAt(mx.sub(step), my))
  const gy = groundAt(mx, my.add(step)).sub(groundAt(mx, my.sub(step)))
  const n = normalize(vec3(gx.negate().mul(1.5), gy.negate().mul(1.5), step.mul(2)))
  return clamp(
    float(0.62).add(max(dot(n, vec3(LIGHT.x, LIGHT.y, LIGHT.z)), 0).mul(0.45)),
    0.7,
    1.15,
  )
}

/**
 * The plan over the terrain's `colour` at plane position (`mx`, `my`), metres. `pxM`
 * is metres per device pixel, taken outside any branch. `roads` is how far the plan's
 * roads run on beyond the board: as far as the country round it (fields.ts
 * `countryMask`), so a road out of a gate does not stop short in the fields. `evidence`
 * is whether one kind of it may be shown alone. `here` is the same
 * position, finely.
 */
export function planShading(
  colour: THREE.Node<'vec3'>,
  mx: F,
  my: F,
  pxM: F,
  roads: F,
  evidence: boolean,
  here: Here,
) {
  const plate = plateMask(mx, my, pxM)
  const tiber = riverSwap(mx, my, pxM)
  return Fn(() => {
    const out = vec3(colour).toVar()
    If(max(plate, roads, tiber).greaterThan(0), () => {
      out.assign(
        planOver(out, mx, my, pxM, slopeLight(mx, my), plate, roads, tiber, evidence, here),
      )
    })
    return out
  })()
}
