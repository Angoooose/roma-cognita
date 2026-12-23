import * as THREE from 'three/webgpu'
import {
  abs,
  cameraPosition,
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
  positionWorld,
  pow,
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
import { OCC_STEP_M } from './occlusionGrid.ts'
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
 * - **The Forum's square**, paved across in tufa and then travertine, its slabs'
 *   joints drawn close in.
 *
 * - **The walled city's ground** as trodden earth, where it is not paved.
 * - **The model's shadows**, baked, where the ground does not take the real ones
 *   (sun.ts).
 */
export const planUniforms = {
  enabled: uniform(1),
  /** Device pixels per CSS pixel: line widths are CSS px. */
  pixelRatio: uniform(1),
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
  /** The model's own overshadowing (ModelLayer `Occlusion`): its grid's corner and size, metres. */
  shutOrigin: uniform(new THREE.Vector2(0, 0)),
  shutSize: uniform(new THREE.Vector2(1, 1)),
  /** The Forum's square: its field's clamp, metres (0 until loaded), and its length's direction. */
  squareClamp: uniform(0),
  squareAxis: uniform(new THREE.Vector2(1, 0)),
  /** The year its travertine was laid (pipeline model.ts `FORUM_PAVING`); tufa before. */
  travertineFrom: uniform(-43),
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
  t.needsUpdate = true
  return t
}

/**
 * The texture nodes the shaders read, their values swapped in once loaded: the
 * plate's fields (plate-0 streets, plate-1 the river and the reach, plate-2 the
 * country, fields.ts), and the smoothed ground heights (ground.png, decoded to metres
 * by PlanLayer).
 */
export const planTextures = {
  plate: [
    texture(blank([255, 0, 255, 255])),
    texture(blank([255, 255, 0, 255])),
    texture(blank([0, 0, 255, 255])),
  ],
  ground: texture(blank([0, 0, 0, 255])),
  lanes: texture(blank([255, 255, 255, 255])),
  shut: texture(blank([0, 0, 0, 255])),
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

/** The trodden ground of the walled city. */
const EARTH = new THREE.Color('#B59D78')
/** That ground packed hard along a lane, swept and trodden to dust, lying damp, and where grass has come up in it. */
const LANE = new THREE.Color('#E2CFAE')
const DUST = new THREE.Color('#D3BF9D')
const DAMP = new THREE.Color('#87704F')
const TUFTS = new THREE.Color('#8B8E5C')
/** A road of trodden earth, paler than the worn ground it crosses. */
const TRACK = new THREE.Color('#CDBE9C')
/**
 * The Forum's slabs, metres: in rows along its length, each row's joints staggered.
 * Their size is illustrative, not a survey's.
 */
export const SLAB = { row: 1.5, length: 3 }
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
/** The river: the map's own river colour (terrain/material.ts). */
const WATER = new THREE.Color('#3D7A8E')
/**
 * The Tiber seen close: green over its channel and tawny with silt along its banks.
 * Horace calls it "flavus", the yellow Tiber (Odes 1.2.13, 1.8.8, 2.3.18); how strongly
 * is a judgement.
 */
const CHANNEL = new THREE.Color('#4B7873')
const SILT = new THREE.Color('#8E8A63')
const SKY = new THREE.Color('#B9CBD0')
const INK = new THREE.Color('#2A241E')
const LIGHT = new THREE.Vector3(-0.5, 0.5, 0.707).normalize()

type F = THREE.Node<'float'>
/** Two numbers in [0, 1) for a lattice square: a sine hash, for keys under 289. */
const jitter = (k: THREE.Node<'vec2'>) =>
  fract(sin(vec2(dot(k, vec2(127.1, 311.7)), dot(k, vec2(269.5, 183.3)))).mul(43758.5453))
const rgb = (c: THREE.Color) => vec3(c.r, c.g, c.b)

/** Metres per CSS pixel from metres per device pixel. */
export const css = (pxM: F) => pxM.mul(planUniforms.pixelRatio)

/** How far the board reaches beyond everything on the plan, metres, before its wobble. */
const REACH_M = 420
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
 * the terrain's own over its last 300 m, and only while the board shows.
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
  return float(1).sub(smoothstep(REACH_M - 470, REACH_M - 400, reachAt(mx, my)))
}

/**
 * How much of the plan shows at a plane point: all of it within ~420 m of everything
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
) {
  const aa = pxM.mul(0.6)
  const px = planUniforms.pixelRatio.mul(pxM)
  const line = (d: F, widthPx: number) =>
    float(1).sub(smoothstep(px.mul(widthPx / 2).sub(aa), px.mul(widthPx / 2).add(aa), d))
  const uv2 = plateUV(mx, my)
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
  If(walled.greaterThan(0), () => {
    walled.mulAssign(float(1).sub(groundStanding(mx, my)))
  })
  out.assign(
    mix(out, rgb(EARTH).mul(lit), walled.mul(0.8).mul(planUniforms.meshShown).mul(plate)),
  )
  const ex = vec2(mx.sub(planUniforms.plateOrigin.x), my.sub(planUniforms.plateOrigin.y))
  const near = float(1).sub(smoothstep(1.2, 3, css(pxM)))
  const worn = walled.mul(near).mul(plate).mul(planUniforms.meshShown)
  If(worn.greaterThan(0.01), () => {
    const past = p0.b.mul(planUniforms.streetClamp).sub(3)
    const at = vec2(mx, my).sub(planUniforms.laneOrigin).div(planUniforms.laneSize)
    // The lanes worn in every year, and the nearest worn in some, if the year shown is one.
    const lanes = texture(planTextures.lanes, at).level(float(0))
    const texels = planUniforms.laneSize.div(LANE_TEXEL_M)
    const cell = clamp(floor(at.mul(texels)), vec2(0), texels.sub(1))
    const years = textureLoad(planTextures.lanes, ivec2(int(cell.x), int(cell.y)))
      .ba.mul(255)
      .add(FIRST)
    const stands = planUniforms.year
      .greaterThan(years.x.sub(0.5))
      .and(planUniforms.year.lessThan(years.y.add(0.5)))
    const lane = min(lanes.r, select(stands, lanes.g, 1)).mul(LANE_CLAMP_M)
    out.assign(mix(out, troddenEarth(ex, past, lane, css(pxM)).mul(lit), worn.mul(0.85)))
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

  // The Forum's square, paved: tufa, then Caesar's travertine. Close in, the joints
  // between its slabs, in rows along its length, and each slab a shade apart.
  const toSquare = p0.g.mul(255).sub(128).div(127).mul(planUniforms.squareClamp)
  const hasSquare = select(planUniforms.squareClamp.greaterThan(0), float(1), float(0))
    .mul(planUniforms.meshShown)
    .mul(plate)
  const onSquare = float(1)
    .sub(smoothstep(aa.negate(), aa, toSquare))
    .mul(hasSquare)
  const sx = ex.x
  const sy = ex.y
  If(hasSquare.greaterThan(0).and(toSquare.lessThan(px.mul(0.3).add(aa))), () => {
    const ax = planUniforms.squareAxis
    const along = sx.mul(ax.x).add(sy.mul(ax.y))
    const across = sy.mul(ax.x).sub(sx.mul(ax.y)).div(SLAB.row)
    const row = floor(across)
    const stagger = fract(row.mul(0.618)).mul(SLAB.length)
    const slabU = along.add(stagger).div(SLAB.length)
    const joint = min(
      float(0.5)
        .sub(abs(fract(slabU).sub(0.5)))
        .mul(SLAB.length),
      float(0.5)
        .sub(abs(fract(across).sub(0.5)))
        .mul(SLAB.row),
    )
    // Drawn while a row is several pixels wide; coarser, the square is one stone.
    const close = float(1).sub(smoothstep(SLAB.row / 8, SLAB.row / 4, css(pxM)))
    const seam = float(1)
      .sub(smoothstep(max(px.mul(0.35), 0.04), max(px.mul(0.35), 0.04).add(aa), joint))
      .mul(close)
    const shade = seededNoise(vec2(row, floor(slabU)).add(0.5), 7)
      .mul(0.05)
      .mul(close)
    const stone = select(
      planUniforms.year.greaterThanEqual(planUniforms.travertineFrom),
      rgb(C.travertine),
      rgb(C.tufa),
    )
    const slab = stone
      .mul(lit)
      .mul(float(1).add(shade))
      .mul(float(1).sub(seam.mul(0.14)))
    out.assign(mix(out, slab, onSquare))
    out.assign(mix(out, rgb(INK), line(abs(toSquare), 0.6).mul(0.12).mul(hasSquare)))
  })

  // Paved streets and roads. What a line is comes from the nearest texel.
  const toStreet = p0.b.mul(planUniforms.streetClamp)
  /** How much of a pixel is street, and how sure its line is (`LEVEL`). */
  const onStreet = float(0).toVar()
  const streetLevel = float(0).toVar()
  // As far from one as the widest is drawn, with its edge.
  const widest = max(px.mul(2), 5).add(max(aa, 1.8)).add(px.mul(0.3))
  If(toStreet.lessThan(widest).and(max(plate, roads).greaterThan(0)), () => {
    const cell = min(
      floor(uv2.mul(planUniforms.plateTexels)),
      planUniforms.plateTexels.sub(1),
    )
    const code = floor(
      (
        textureLoad(
          planTextures.plate[0],
          ivec2(int(cell.x), int(cell.y)),
        ) as unknown as THREE.Node<'vec4'>
      ).a
        .mul(255)
        .add(0.5),
    )
    const isRoad = code.lessThan(160)
    /** Trodden earth, not paved (pipeline plate.ts `EARTH_ROAD`): no blocks, no kerb, a soft edge. */
    const isEarth = code.lessThan(47)
    const half = select(isRoad, max(px.mul(2), 5), max(px.mul(1.4), 3))
    const soft = select(isEarth, max(aa, 1.8), aa)
    const paved = float(1).sub(smoothstep(half.sub(soft), half.add(soft), toStreet))
    const show = streetsShow(pxM).mul(select(isRoad, max(plate, roads), plate))
    // Close in, the joints between the basalt's polygonal blocks: the edges of cells
    // round a jittered point in each square of a lattice, each block a shade apart.
    const blocks = float(1).sub(smoothstep(BLOCK_M / 8, BLOCK_M / 4, css(pxM)))
    const basalt = rgb(BASALT).mul(lit).toVar()
    If(paved.mul(show).mul(blocks).greaterThan(0.001).and(isEarth.not()), () => {
      const q = vec2(sx, sy).div(BLOCK_M)
      const base = floor(q)
      const f = q.sub(base)
      const near = float(8).toVar()
      const next = float(8).toVar()
      const tone = float(0).toVar()
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const n = vec2(dx, dy)
          const k = base.add(n)
          const h = jitter(k.sub(floor(k.div(289)).mul(289)))
          const d = length(n.add(h.mul(0.8).add(0.1)).sub(f))
          If(d.lessThan(near), () => {
            next.assign(near)
            near.assign(d)
            tone.assign(h.x)
          }).ElseIf(d.lessThan(next), () => {
            next.assign(d)
          })
        }
      const edge = next.sub(near).mul(0.5 * BLOCK_M)
      const w = max(px.mul(0.35), 0.03)
      const seam = float(1)
        .sub(smoothstep(w, w.add(aa), edge))
        .mul(blocks)
      basalt.assign(
        basalt
          .mul(float(1).add(tone.sub(0.5).mul(0.08).mul(blocks)))
          .mul(float(1).sub(seam.mul(0.18))),
      )
    })
    const surface = select(isEarth, rgb(TRACK).mul(lit), basalt)
    out.assign(mix(out, surface, paved.mul(select(isEarth, 0.75, 0.9)).mul(show)))
    out.assign(
      mix(
        out,
        rgb(INK),
        line(abs(toStreet.sub(half)), 0.6)
          .mul(select(isEarth, 0, 0.12))
          .mul(show),
      ),
    )
    onStreet.assign(paved.mul(show))
    const isGenerated = code.greaterThan(207).and(code.lessThan(239))
    const isSure = code.greaterThan(239).or(code.greaterThan(95).and(code.lessThan(160)))
    streetLevel.assign(
      select(
        isGenerated,
        float(LEVEL.generated),
        select(isSure, float(LEVEL.known), float(LEVEL.guessed)),
      ),
    )
  })

  // Where one kind of evidence is shown alone (evidence.ts), the rest of the ground
  // turns to plaster: the streets and roads by how sure their line is, the Forum's
  // square as known, the recorded gardens as guessed; what lies between is the generated city's.
  const [, known, guessed, generated] = evidenceUniforms.paled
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

  // The Tiber, with a soft darker bank.
  const water = float(1)
    .sub(smoothstep(aa.negate(), aa, river))
    .mul(tiber)
  // Close in, its own colour.
  const close = float(1).sub(smoothstep(5, 16, css(pxM)))
  If(water.greaterThan(0), () => {
    const seen = rgb(WATER).toVar()
    If(close.greaterThan(0), () =>
      seen.assign(mix(seen, riverWater(ex, river, css(pxM)), close)),
    )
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
      mix(rgb(WATER).mul(0.75), rgb(SILT).mul(0.7), close),
      line(abs(river), 1.4).mul(0.6).mul(bank).mul(tiber),
    ),
  )
  return out
}

/**
 * The Tiber's surface at `at`, metres from the plate's corner, `river` metres from its
 * shore (negative in the water): shallow and silty by the banks, drawn out in streaks
 * along them by the current, its face broken by ripples that catch the light and, seen
 * low, the sky. Each size of ripple goes as it gets too fine to draw at `mpp`, metres
 * per CSS pixel.
 */
function riverWater(at: THREE.Node<'vec2'>, river: F, mpp: F) {
  const fine = (across: number) =>
    float(1).sub(smoothstep(across * 0.12, across * 0.4, mpp))
  const out = river.negate()
  // Broken a little, so the shallows do not keep one width.
  const drift = seededNoise(at.div(34), 51).toVar()
  const shallow = float(1).sub(smoothstep(0, 12, out.add(drift.mul(5))))
  const streak = seededNoise(vec2(out.div(2.6), at.x.add(at.y).div(38)), 52)
    .mul(fine(5))
    .mul(float(1).sub(smoothstep(9, 15, out)))
  const cloud = drift.mul(0.5).add(seededNoise(at.div(vec2(11, 15)), 53).mul(0.5))
  const silt = clamp(
    shallow.mul(0.6).add(cloud.mul(0.16)).add(streak.mul(0.14)).add(0.12),
    0,
    0.85,
  )
  const colour = mix(rgb(CHANNEL), rgb(SILT), silt).toVar()
  // The surface's slope, from two sizes of ripple.
  const ripple = (across: number, seed: number, amp: number) => {
    const p = at.div(across)
    const e = 0.35
    const h = seededNoise(p, seed)
    return vec2(
      seededNoise(p.add(vec2(e, 0)), seed).sub(h),
      seededNoise(p.add(vec2(0, e)), seed).sub(h),
    )
      .div(e)
      .mul(fine(across))
      .mul(amp)
  }
  const g = ripple(4.2, 54, 0.12)
    .add(ripple(1.5, 55, 0.13))
    .toVar()
  const n = normalize(vec3(g.x.negate(), g.y.negate(), 1))
  const V = normalize(cameraPosition.sub(positionWorld))
  const L = vec3(LIGHT.x, LIGHT.y, LIGHT.z)
  colour.mulAssign(clamp(dot(n, L).div(LIGHT.z).sub(1).mul(0.9).add(1), 0.88, 1.12))
  const sky = pow(float(1).sub(clamp(dot(n, V), 0, 1)), 4)
  colour.assign(mix(colour, rgb(SKY), sky.mul(0.6)))
  const glint = pow(clamp(dot(n, normalize(L.add(V))), 0, 1), 220)
  return mix(colour, rgb(SKY), glint.mul(0.45))
}

/**
 * The walled city's trodden earth at `at`, metres from the plate's corner. The lanes
 * (`lane`, metres from the middle of the nearest) are packed hard, pale and even, most
 * of all down the middle, and the edges of the paved streets are dusty (`past`, metres
 * from the paving). Along the walls either side it is darker, and off them, in the
 * yards, it varies only a little, damp here and dry there, with thin grass where nobody
 * walks: the ground under a city, quieter than its houses. How
 * it lies is illustrative. Each size of roughness goes as it gets too fine to draw at
 * `mpp`, metres per CSS pixel.
 */
function troddenEarth(at: THREE.Node<'vec2'>, past: F, lane: F, mpp: F) {
  const rough = (across: number, seed: number) =>
    seededNoise(at.div(across), seed).mul(
      float(1).sub(smoothstep(across * 0.25, across * 0.7, mpp)),
    )
  const packed = float(1).sub(smoothstep(1.4, 2.5, lane))
  const lie = rough(9, 31).mul(0.6).add(rough(3.1, 32).mul(0.6)).toVar()
  const unwalked = smoothstep(6, 11, min(lane, past))
  // Damp in patches in the yards; on open ground the sun dries it more evenly.
  const damp = smoothstep(-0.1, 0.5, lie).mul(mix(float(0.35), float(0.12), unwalked))
  const earth = mix(rgb(EARTH), rgb(DAMP), damp).toVar()
  const dusty = float(1).sub(smoothstep(0, 4, past))
  earth.assign(mix(earth, rgb(DUST), dusty.mul(0.4)))
  const tufts = smoothstep(0, 0.45, rough(7, 33).mul(0.7).add(rough(1.7, 34).mul(0.6)))
  earth.assign(mix(earth, rgb(TUFTS), tufts.mul(unwalked).mul(0.28)))
  // Along the feet of the walls, where nobody treads, lies what is swept aside.
  const swept = smoothstep(1.6, 2.6, lane).mul(float(1).sub(smoothstep(2.8, 4.5, lane)))
  earth.assign(mix(earth, rgb(DAMP), swept.mul(0.3)))
  const grit = float(1).add(rough(1.1, 35).mul(0.05)).add(rough(0.4, 37).mul(0.06))
  const middle = float(1)
    .sub(smoothstep(0, 1.6, lane))
    .mul(0.04)
  earth.assign(mix(earth, rgb(LANE).mul(middle.add(1)), packed.mul(0.9)))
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
 * `countryMask`), so a road out of a gate does not stop short in the fields.
 */
export function planShading(colour: THREE.Node<'vec3'>, mx: F, my: F, pxM: F, roads: F) {
  const plate = plateMask(mx, my, pxM)
  const tiber = riverSwap(mx, my, pxM)
  return Fn(() => {
    const out = vec3(colour).toVar()
    If(max(plate, roads, tiber).greaterThan(0), () => {
      out.assign(planOver(out, mx, my, pxM, slopeLight(mx, my), plate, roads, tiber))
    })
    return out
  })()
}
