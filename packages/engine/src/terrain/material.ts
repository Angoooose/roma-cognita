import * as THREE from 'three/webgpu'
import { EXAGGERATION } from '@roma-cognita/world'
import {
  abs,
  clamp,
  dFdx,
  dFdy,
  dot,
  float,
  Fn,
  fract,
  fwidth,
  If,
  length,
  max,
  min,
  mix,
  normalize,
  positionLocal,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl'
import { DATA_RECT, ROOT } from '@roma-cognita/world'
import { rgb } from '../color.ts'
import { politicsUniforms } from '../politics/PoliticalLayer.ts'
import { type PoliticalNodes, politicalShading } from '../politics/shading.ts'
import { roadShading } from '../roads/shading.ts'
import { countryMask, fieldShading } from '../rome/fields.ts'
import { portraitCover, portraitShading } from '../rome/portrait.ts'
import {
  groundLift,
  planShading,
  planUniforms,
  plateMask,
  riverSwap,
  smoothGradient,
  smoothWeight,
  streetsShow,
} from '../rome/shading.ts'
import { groundShade, SHADE } from '../rome/sun.ts'
import { GRATICULE_INK, graticuleNode } from '../edge/graticule.ts'
import { knownDistanceKm, noise2, paperNode } from '../edge/paper.ts'
import { toHalf } from './half.ts'
import { seededNoise } from './noise.ts'
import { waterLattice, waterShading } from './water.ts'

/**
 * Terrain shading: ground colour from climate and terrain, multi-directional light, and
 * water from the coast mask and the baked depth (water.ts).
 *
 * Ground is built only from physical data (DESIGN.md §7.1): the climate texture picks
 * the colour family, slope and height decide rock and snow, and noise breaks up flat
 * colour at three scales. Nothing here draws a field, a forest or a settlement — those
 * would be claims, and claims need evidence. Colours are the tokens in §8.1.
 */

/** How far under its heights a tile is drawn, as a share of its size, so that a finer one wins (`bind`). */
export const TILE_DROP = 0.001

/** Shared by every tile, so one write re-lights the whole map. */
export const terrainUniforms = {
  /** Geometric vertical exaggeration; only visible when the camera tilts. */
  verticalExaggeration: uniform(EXAGGERATION),
  /**
   * Exaggeration applied to the gradient before lighting. Relief at the overview is
   * sampled from coarse texels whose slopes are nearly flat, so it has to be pushed
   * harder the further out the camera is — the controls set this from metres/pixel.
   */
  shadeExaggeration: uniform(1),
}

/**
 * Textures every tile shares. The climate texture is baked by `npm run biome -w
 * pipeline`; until it loads (or if it was never built) every texel reads as humid
 * temperate, which is the colour the spike used.
 */
export const terrainTextures = {
  biome: (() => {
    const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1)
    t.needsUpdate = true
    return t
  })() as THREE.Texture,
  /**
   * Distance to the edge of the known world (`npm run known -w pipeline`; decoded by
   * edge/paper.ts `knownDistanceKm`). Until it loads, or if it was never built, all of
   * it reads as known and the colour runs to the edge of the data.
   */
  known: (() => {
    const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
    t.needsUpdate = true
    return t
  })() as THREE.Texture,
}

// Ground colour families, one per climate channel of the biome texture.
const GROUND_TEMPERATE = rgb('#7F8757')
const GROUND_DESERT = rgb('#CDB28A')
const GROUND_DESERT_ROCK = rgb('#B08C68')
const GROUND_STEPPE = rgb('#B8A77C')
const GROUND_DRY_SUMMER = rgb('#939260')
const GROUND_COLD = rgb('#7C8264')
const GROUND_FLOODPLAIN = rgb('#738049')
const ROCK = rgb('#8C8378')
/** The steep banks of Rome's hills and of its wall's ditch: tufa and the earth over it. */
const ROCK_ROME = rgb('#989365')
const SNOW = rgb('#E9E6E0')

const RIVER = rgb('#3D7A8E')
export const INK = rgb('#2A241E')
/** The outline of a focused polity: paper-white, so it reads on any fill. */
const FOCUS_LINE = rgb('#FFF6E0')

/** Light directions: azimuth clockwise from north, altitude, weight. NW carries it. */
const LIGHTS: [number, number, number][] = [
  [315, 45, 0.6],
  [270, 40, 0.2],
  [0, 40, 0.2],
]

function lightVector(azDeg: number, altDeg: number) {
  const az = (azDeg * Math.PI) / 180
  const alt = (altDeg * Math.PI) / 180
  return new THREE.Vector3(
    Math.sin(az) * Math.cos(alt),
    Math.cos(az) * Math.cos(alt),
    Math.sin(alt),
  )
}

/**
 * A bound on the ground noise's magnitude, for skipping it where no value could matter.
 * Perlin noise on a plane stays within about ±1; this leaves a factor of two.
 */
const NOISE_BOUND = 2

export interface TileFrame {
  x0: number
  y0: number
  size: number
}

/**
 * The coarsest level of tile drawn with the plan of Rome on it. From here down, a tile
 * over Rome lies wholly inside the known world, so it never needs the sketch past its
 * edge; coarser ones are only ever drawn too far out for the plan to show.
 */
export const ROME_FROM_LEVEL = 4

/** A tile's own data textures, in the order the worker builds them. */
export interface TileTextures {
  terrain: THREE.DataTexture
  water: THREE.DataTexture
  politics: THREE.DataTexture
  roads: THREE.DataTexture
}

/**
 * What a material for the tiles over Rome has in it besides the plan and its fields: the
 * city drawn from overhead (rome/portrait.ts), and the ground turned to plaster where one
 * kind of evidence is shown alone. Most views have neither, and a shader without them
 * draws those sooner: even paint whose branch is never taken slows the rest.
 */
export interface RomeParts {
  portrait?: boolean
  evidence?: boolean
}

/**
 * The terrain material: those for the tiles over the plan of Rome (`rome`), and one for
 * all the rest. Building a node material's shader is the expensive part — some 30 ms of
 * the main thread for this graph — and three rebuilds it for every material it has not
 * seen, even when the WGSL comes out the same. So there are only the few graphs, and what
 * differs per tile (its textures and where it sits) is swapped in by `bind` just before
 * the tile draws: three keeps each object's bindings apart.
 *
 * Not one with branches: a GPU sets registers aside for the longest path through
 * a shader whether a pixel takes it or not, so the plan's cost was felt all over the map;
 * and together they read more textures than the sixteen every device allows.
 */
export function createTerrainMaterial(n: number, rome: RomeParts | null) {
  // The reads supply their own UVs. An explicit UV on the node they clone
  // keeps three from applying an identity matrix to every texel address.
  const slots = {
    terrain: texture(blankTile(THREE.RGBAFormat), vec2(0)),
    water: texture(blankTile(THREE.RGBAFormat), vec2(0)),
    politics: texture(blankTile(THREE.RGBAFormat), vec2(0)),
    roads: texture(noRoads, vec2(0)),
  }
  // Uniforms, not literals: a number baked into the graph makes a distinct shader per
  // tile size. Set per tile by `bind`.
  const skirtDepth = uniform(0)
  const standInDrop = uniform(0)
  const origin = uniform(new THREE.Vector2())
  const extent = uniform(1)
  /** The tile's corner from the plate of Rome's, metres. */
  const fromPlate = uniform(new THREE.Vector2())
  const texelM = uniform(1)
  const lattice = waterLattice(uv().mul(extent))
  /** `plan()` on the tiles over the plan of Rome; elsewhere `off`, what it comes to there. */
  const nearRomeOnly = <T extends 'float' | 'vec2' | 'vec3'>(
    off: THREE.Node<T>,
    plan: () => THREE.Node<T>,
  ): THREE.Node<T> => (rome ? plan() : off)

  const mat = new THREE.MeshBasicNodeMaterial()
  // Skirts face every way; culling them by winding would open the cracks they hide.
  mat.side = THREE.DoubleSide

  // Texels are vertex-aligned: uv 0 and 1 land on the centres of the edge texels, which
  // is what lets neighbouring tiles agree exactly along their shared edge.
  const texUV = uv()
    .mul((n - 1) / n)
    .add(0.5 / n)
  const raw = texture(slots.terrain, texUV).level(float(0)).r
  // Under the model of Rome the ground is laid on its smoothed relief, which the
  // model stands on exactly (rome/shading.ts `groundLift`).
  const vm = origin.add(uv().mul(extent)).mul(1000)
  const lift = rome ? groundLift(vm.x, vm.y) : null
  // A little under it, so the model's pavings and yards are the ones seen.
  const h = lift ? mix(raw, lift.height.sub(planUniforms.under), lift.weight) : raw
  mat.positionNode = vec3(
    positionLocal.x,
    positionLocal.y,
    h
      .mul(terrainUniforms.verticalExaggeration)
      .add(positionLocal.z.mul(skirtDepth))
      // Under the model close in, only as far as the ground itself is let down.
      .sub(
        lift
          ? standInDrop.mul(mix(float(1), planUniforms.under, lift.weight))
          : standInDrop,
      ),
  )

  const s = texture(slots.terrain, texUV)
  const height = s.r
  // Under the model of Rome the ground is lit by, and takes its rock from, the
  // smoothed relief it is laid on (rome/shading.ts).
  const pm = origin.add(uv().mul(extent)).mul(1000)
  const under = nearRomeOnly(float(0), () => smoothWeight(pm.x, pm.y))
  const smooth = nearRomeOnly(vec2(0, 0), () => smoothGradient(pm.x, pm.y))
  const gradient = mix(vec2(s.g, s.b), smooth, under)
  // The light takes the smoothed slope drawn up, so the hills read under the city.
  const grad = mix(vec2(s.g, s.b), smooth.mul(planUniforms.relief), under).mul(
    terrainUniforms.shadeExaggeration,
  )
  const normal = normalize(vec3(grad.x.negate(), grad.y.negate(), 1))

  let shade: THREE.Node<'float'> = float(0)
  for (const [az, alt, w] of LIGHTS) {
    const L = lightVector(az, alt)
    // Normalised so flat ground reads 1 and only slopes move away from the base colour.
    shade = shade.add(max(dot(normal, vec3(L.x, L.y, L.z)), 0).mul(w / L.z))
  }

  // --- ground ------------------------------------------------------------------------
  // World position in km, for noise that runs continuously across tiles. Kilometres
  // rather than metres keep the noise lattice small enough for float32 at every zoom.
  const km = origin.add(uv().mul(extent))
  // Kilometres per screen pixel: detail finer than about two pixels is faded out rather
  // than left to shimmer.
  // Taken within the tile: `km` is too big for float32 to hold to a pixel's size close in
  // (6 cm steps at Rome), and its derivative would flicker between none and a whole step.
  const pxKm = max(fwidth(uv().x.mul(extent)).mul(planUniforms.fineness), 1e-6)
  const pxM = pxKm.mul(1000)
  // Metres from the plate of Rome's corner, true to a millimetre, for what is drawn finely
  // there, and how they change over a pixel.
  const onPlate = fromPlate.add(uv().mul(extent.mul(1000)))
  const plateDx = dFdx(onPlate).mul(planUniforms.fineness)
  const plateDy = dFdy(onPlate).mul(planUniforms.fineness)
  const detail = (wavelengthKm: number) =>
    float(1).sub(smoothstep(wavelengthKm / 6, wavelengthKm / 2, pxKm))
  /**
   * `noise × amplitude × detail`, skipping the noise wherever the fade is 0 and
   * the product is nothing: most of the map, for the finer scales, at the overview —
   * and wherever `matters` says no value of it could change the result.
   */
  const detailNoise = (
    wavelengthKm: number,
    seed: number,
    amplitude: number,
    matters: THREE.Node<'bool'> | null = null,
  ) =>
    Fn(() => {
      const fade = detail(wavelengthKm).toVar()
      const v = float(0).toVar()
      const needed = fade.greaterThan(0)
      If(matters ? needed.and(matters) : needed, () => {
        v.assign(noise(wavelengthKm, seed).mul(amplitude).mul(fade))
      })
      return v
    })()
  const noise = (wavelengthKm: number, seed: number) =>
    seededNoise(km.div(wavelengthKm), seed)

  /**
   * Noise far broader than the triangles over Rome, worked out at their corners: at most
   * an eighth of a tile across (`gridIndex`), they are too small beside it for the line
   * between two corners to stray from it by a step of colour.
   */
  const broad = <T extends 'float' | 'vec2'>(v: THREE.Node<T>): THREE.Node<T> =>
    rome
      ? ((v as unknown as THREE.Node<'float'>).toVarying() as unknown as THREE.Node<T>)
      : v

  // Slope is the raw gradient — the real steepness, not the exaggerated one the lighting
  // uses — so it means the same at every zoom (coarse tiles smooth it, which is right:
  // cliffs are not visible there).
  const slope = length(gradient)

  // Climate. The biome texture spans the quadtree root; image row 0 is the north edge.
  const rootKm = ROOT.size / 1000
  const biomeUV = vec2(
    km.x.sub(ROOT.x / 1000).div(rootKm),
    float(1).sub(km.y.sub(ROOT.y / 1000).div(rootKm)),
  )
  // Climate zones never meet along a line on the ground, so their edges are warped by
  // ~25 km of low-frequency noise: the texture's 3.5 km texels otherwise draw the
  // boundary as a crisp contour at the overview.
  const warp = broad(vec2(noise(90, 11), noise(90, 12))).mul(25 / rootKm)
  const b = texture(terrainTextures.biome, biomeUV.add(warp))
  const temperate = clamp(float(1).sub(b.r).sub(b.g).sub(b.b).sub(b.a), 0, 1)
  let ground: THREE.Node<'vec3'> = GROUND_TEMPERATE.mul(temperate)
    .add(GROUND_DESERT.mul(b.r))
    .add(GROUND_STEPPE.mul(b.g))
    .add(GROUND_DRY_SUMMER.mul(b.b))
    .add(GROUND_COLD.mul(b.a))

  // Three scales of variation, so flat colour never reads as flat: regional drift
  // (~60 km), patchwork (~6 km) and grain (~600 m, only once it is resolvable). Each
  // moves lightness a few percent and nudges between the ground's own family and its
  // neighbours, never towards a colour the climate did not pick.
  const drift = broad(noise(60, 1)).mul(0.06)
  const patch = detailNoise(6, 2, 0.05)
  const grain = detailNoise(0.6, 3, 0.04)
  ground = ground.mul(float(1).add(drift).add(patch).add(grain))

  // Deserts are not one colour: sand seas are pale, rocky plateaus, escarpments and wadi
  // walls darker and redder. Only the terrain decides which is which — a noise field
  // here reads as camouflage, patches the ground does not have.
  const rough = smoothstep(0.02, 0.18, slope)
  const desertTone = mix(GROUND_DESERT.mul(1.04), GROUND_DESERT_ROCK, rough)
  ground = mix(ground, desertTone, b.r.mul(0.8))

  // Rock on steep ground and bare ground high up. The noise is within ±2 (NOISE_BOUND),
  // so below a slope of 0.05 it cannot lift the ground to the rock's threshold of 0.35.
  const rockBreak = detailNoise(1.5, 4, 0.15, slope.greaterThan(0.35 - 0.15 * NOISE_BOUND))
  const rock = max(
    smoothstep(0.35, 0.8, slope.add(rockBreak)),
    smoothstep(1700, 2600, height),
  )
  ground = mix(ground, mix(ROCK, ROCK_ROME, under), rock.mul(0.85))
  // Snow: permanent only on the highest ground, lower where the climate is cold.
  const snowLine = mix(float(3000), float(2400), b.a)
  // Its noise (±150 m × NOISE_BOUND) is only needed within reach of the snow line.
  const snowNoise = Fn(() => {
    const v = float(0).toVar()
    If(height.add(150 * NOISE_BOUND).greaterThan(snowLine), () => {
      v.assign(noise(2, 5).mul(150))
    })
    return v
  })()
  const snow = smoothstep(snowLine, snowLine.add(500), height.add(snowNoise))
  ground = mix(ground, SNOW, snow.mul(float(1).sub(smoothstep(0.9, 1.3, slope))))

  const litLand = ground.mul(clamp(shade, 0, 1.6).mul(0.7).add(0.3))

  // --- water -------------------------------------------------------------------------
  const w = texture(slots.water, texUV)
  const shore = w.r // metres to the shore, positive on land
  const depth = w.g // metres, ≤ 0
  // One screen pixel, in metres of shore distance: everything that should look the same
  // width at every zoom is measured in these.
  const px = max(fwidth(shore).mul(planUniforms.fineness), 1e-3)
  const isLand = smoothstep(px.mul(-0.5), px.mul(0.5), shore)

  const [kaz, kalt] = LIGHTS[0]
  const { water, wet } = waterShading({
    shore,
    isLand,
    depth,
    height,
    slope,
    lattice: lattice.at,
    pxM,
    detail,
    light: lightVector(kaz, kalt),
  })

  // Rivers, from the per-texel distance and discharge the worker computed (see
  // rivers.ts for the sizing, which this mirrors). A river is drawn at its real width
  // once that is more than a pixel or two, and at a width that grows with discharge
  // before then — so the Nile reads as the Nile at the overview without turning into a
  // kilometre-wide band when zoomed in. Whether it shows at all follows the same rule
  // the worker uses to choose which rivers a tile carries.
  const riverDist = w.b
  // Negative discharge marks a reconstructed course: our line between attested sites,
  // drawn thinner and paler so it never reads as a surveyed river.
  const reconstructed = smoothstep(0, -1e-3, w.a)
  const riverQ = max(abs(w.a), 1e-3)
  const qMin = pxM.div(30).pow(1.3)
  const visible = smoothstep(qMin, qMin.mul(2), riverQ)
  const screenWidth = clamp(float(0.8).add(riverQ.div(qMin).log2().mul(0.35)), 0.8, 3.2)
  // Never thinner than ~1.2 texels. The stored distance is bilinearly interpolated, and
  // on a line's centre that overestimates it by up to half a texel (more on the
  // diagonal); a line drawn thinner than that breaks into dashes wherever it runs
  // between texel centres — and where that happens shifts with every zoom step.
  // Capped in pixels, so a magnified stand-in tile cannot turn a river into a band.
  const texelFloor = texelM.mul(0.6).min(pxM.mul(1.5))
  const halfWidth = max(
    riverQ.sqrt().mul(3),
    screenWidth.mul(pxM).mul(0.5),
    texelFloor,
  ).mul(mix(float(1), float(0.7), reconstructed))
  const aa = max(pxM.mul(0.5), texelM.mul(0.3).min(pxM.mul(1.5)))
  const inRiver = float(1)
    .sub(smoothstep(halfWidth.sub(aa), halfWidth.add(aa), riverDist))
    .mul(visible)
    .mul(mix(float(1), float(0.45), reconstructed))
  // Floodplains: the irrigated land of the Nile, the Fayum and the Mesopotamian
  // alluvium, from authored and sourced `floodplain` records baked into the coast mask
  // (DESIGN.md §7.1). Edges are soft over a few hundred metres, and never narrower
  // than a pixel so they do not alias.
  const toFloodplain = s.a // metres to the floodplain edge, positive inside
  const edge = max(float(250), pxM)
  const floodplain = smoothstep(edge.negate(), edge, toFloodplain)
  const fertile = GROUND_FLOODPLAIN.mul(float(1).add(patch).add(grain))
  const litFertile = fertile.mul(clamp(shade, 0, 1.6).mul(0.7).add(0.3))
  // Wet sand along low, flat shores: darker and a touch cooler, as damp ground is.
  const ground0 = mix(litLand, litFertile, floodplain.mul(0.9)).mul(
    mix(vec3(1, 1, 1), vec3(0.72, 0.74, 0.76), wet),
  )

  // Politics (politics/shading.ts). The fill is lit by the same light as the ground, but
  // compressed towards flat, so relief still reads through it without muddying it; the
  // glow and the border are printed over the rivers, as ink would be.
  const lit = clamp(shade, 0, 1.6).mul(0.4).add(0.6)
  // On the plan of Rome the plate draws the Tiber's water, so the map's line of it
  // gives way there (rome/shading.ts `riverSwap`).
  const mx = km.x.mul(1000)
  const my = km.y.mul(1000)
  const landWithRivers = (pol: PoliticalNodes): THREE.Node<'vec3'> => {
    const litFill = pol.fill.mul(lit)
    // A focused polity keeps its colour at every zoom, where fills otherwise fade out.
    const tinted = mix(ground0, litFill, max(pol.fillAlpha, pol.focusInside.mul(0.55)))
    const glowed = mix(tinted, pol.glow.mul(lit), pol.glowAlpha)
    // The country round Rome, close in: its farmland and gardens, under the rivers and
    // roads (rome/fields.ts).
    const withFields = nearRomeOnly(glowed, () => fieldShading(glowed, mx, my, pxM))
    const withRivers = mix(
      withFields,
      RIVER,
      inRiver.mul(float(1).sub(nearRomeOnly(float(0), () => riverSwap(mx, my, pxM)))),
    )
    // Roads over the rivers they cross, under the borders.
    const road = roadShading(slots.roads, slots.politics, n, pxM)
    // The plan draws Rome's own streets and roads, so the map's give way there: to its
    // streets on the board, and to its roads out of the gates as far as the country
    // round the city reaches, where one road hands over to the other.
    const planRoads = nearRomeOnly(float(0), () => countryMask(mx, my, pxM))
    const withRoads = mix(
      withRivers,
      road.colour,
      road.alpha
        .mul(
          nearRomeOnly(float(1), () =>
            float(1).sub(max(plateMask(mx, my, pxM), planRoads).mul(streetsShow(pxM))),
          ),
        )
        .mul(rome?.portrait ? float(1).sub(portraitCover(mx, my, pxM)) : float(1)),
    )
    // The plan of Rome over them, close in: bridges on the river (rome/shading.ts).
    const withPlan = nearRomeOnly(withRoads, () =>
      planShading(withRoads, mx, my, pxM, planRoads, !!rome?.evidence, {
        at: onPlate,
        dx: plateDx,
        dy: plateDy,
      }),
    )
    // The city drawn from overhead over it, until its model rises (rome/portrait.ts).
    const withCity = rome?.portrait ? portraitShading(withPlan, mx, my, pxM, lit) : withPlan
    // A focused polity's outline: a bright line in a thin ink casing, over every border.
    const bordered = mix(withCity, pol.line, pol.lineAlpha)
    const cased = mix(bordered, INK, pol.focusCaseAlpha)
    return mix(cased, FOCUS_LINE, pol.focusLineAlpha)
  }

  // A hairline of ink on the shore, as on an engraved plate.
  const coastLine = float(1).sub(smoothstep(0, px.mul(0.9), abs(shore)))

  // The focused polity's own shore takes the outline too: its atoms reach out over the
  // water, so their edge is not the coast, and without this the outline would stop there.
  // Drawn on the water side, along the sea only (lakes sit above sea level): round every
  // lake and pond it would scatter the interior with specks.
  const seaSide = float(1)
    .sub(isLand)
    .mul(float(1).sub(smoothstep(1, 3, height)))
  const focusCoast = float(1)
    .sub(smoothstep(px, px.mul(2), abs(shore)))
    .mul(seaSide)
  const nearFocusCoast = politicsUniforms.focusAmount
    .greaterThan(0)
    .and(abs(shore).lessThan(px.mul(2)))

  // --- terra incognita: the unfinished sketch -----------------------------------------
  // Past the known world the map stops claiming anything. Colour drains away and leaves
  // only what a cartographer inks first: the coast, a few offshore lines along it, the
  // rivers, contours on the high ground and the graticule. Nothing here is invented —
  // every line is drawn from the same physical data as the coloured map, only not
  // filled in. Where it begins is the edge of the known world (data/known-world.yaml),
  // made to wander a little further so its straight segments never read as ruled.
  const knownKm = knownDistanceKm(terrainTextures.known, km)

  // How far inside the edge of the data rectangle this point is. The rectangle bounds
  // the frame plus 3° and is closest to it in the far north, where 3° of longitude is
  // only ~160 km; everywhere else the data reaches further.
  const toRectKm = min(
    min(km.x.sub(DATA_RECT.minX / 1000), float(DATA_RECT.maxX / 1000).sub(km.x)),
    min(km.y.sub(DATA_RECT.minY / 1000), float(DATA_RECT.maxY / 1000).sub(km.y)),
  )

  // Everything below costs some twenty noise lookups a pixel, and most of the map is
  // nowhere near the edge — so it is drawn only where it can show. The wash's wobble
  // (±175 km in toKnownKm, ±47 in its ragged edge) and the pooling inside it (at most
  // max(5 px, 14 km)) cannot reach further in than this bound; inside it the result is
  // exactly the coloured map.
  const nearEdge = max(knownKm, float(150).sub(toRectKm)).greaterThan(
    max(pxKm.mul(5), 14).add(260).negate(),
  )

  const sketchNoise = (wavelengthKm: number, seed: number) =>
    noise2(km.div(wavelengthKm), seed)
  const toKnownKm = knownKm
    .add(sketchNoise(650, 23).mul(130))
    .add(sketchNoise(180, 21).mul(45))

  // The colour stops the way a wash does: at a crisp, ragged edge, a little darker just
  // inside it where the pigment pooled — not a long blend, which over the sea went to
  // mud between navy and paper. It stops at the known world's edge, or 150 km short of
  // the data's if that comes first, leaving room for the sketch. `pastWash` is how far
  // past that edge a point is; `unknown` how much of the sketch shows there.
  const ragged = sketchNoise(40, 24)
    .mul(35)
    .add(sketchNoise(12, 25).mul(12).mul(detail(12)))
  const pastWash = max(toKnownKm, float(150).sub(toRectKm)).add(ragged)
  const washAA = max(pxKm.mul(1.2), 1.5)

  // The sketch, for the branch. Derivatives are undefined inside a branch (and WGSL
  // rejects them), so the ones it needs are taken outside and passed in: `kmDx` and
  // `kmDy` for the graticule, `hw` for the contours.
  const sketchAt = (
    pastWash: THREE.Node<'float'>,
    kmDx: THREE.Node<'vec2'>,
    kmDy: THREE.Node<'vec2'>,
    hw: THREE.Node<'float'>,
  ): THREE.Node<'vec3'> => {
    // Then the sketch trails off, as a drawing left unfinished does: each kind of line
    // gives out at its own distance past the wash — contours first, then rivers, the
    // offshore lines and the coast, and last the graticule, the construction lines drawn
    // before anything else. A line does not dim as it goes; it breaks, like a pen running
    // dry, into dashes and then nothing. Everything is gone before the edge of the data.
    const fadeNoise = sketchNoise(160, 22).mul(30)
    const past = pastWash.add(fadeNoise)
    const rectKeep = smoothstep(10, 70, toRectKm.add(fadeNoise))
    // Where along a line the pen gives out: broad gaps at the overview, finer breaks close
    // in, each faded by pixel size like the ground's noise.
    const breaks = sketchNoise(60, 31)
      .mul(0.6)
      .add(sketchNoise(14, 32).mul(0.4).mul(detail(14)))
      .mul(0.5)
      .add(0.5)
    const trail = (fromKm: number, toKm: number) => {
      const t = smoothstep(fromKm, toKm, past).mul(1.3).sub(0.15)
      return smoothstep(t.sub(0.12), t.add(0.12), breaks).mul(rectKeep)
    }
    // Pen pressure: a little heavier and lighter along every line.
    const pressure = float(0.82).add(sketchNoise(4, 33).mul(0.25).mul(detail(4)))
    const blank = max(smoothstep(400, 720, past), float(1).sub(rectKeep))

    // The paper (edge/paper.ts), land and sea alike. Near the wash it keeps a faint
    // mottle and a breath of relief from the ground beneath; both are gone by the blank,
    // where it must match the paper beneath the map (edge/PaperLayer.ts) exactly.
    const sheet = paperNode(km, pxKm, knownKm)

    // The graticule, every 5°, only in the sketch: the cartographer's construction lines.
    // Unlike the rest it does not trail off — it runs on at full strength past the edge
    // of the data, where the paper beneath the map (edge/PaperLayer.ts) carries it on.
    const graticule = graticuleNode(km, kmDx, kmDy).mul(GRATICULE_INK)

    // Past the blank that is all there is: every other line has trailed off by 600 km
    // and the mottle by 720. The lines are drawn only short of it.
    const sketch = mix(sheet, INK, graticule).toVar()
    If(past.lessThan(720).and(rectKeep.greaterThan(0)), () => {
      const mottle = float(1).add(drift.mul(0.5)).add(patch.mul(0.3))
      const relief = mix(float(1), clamp(shade, 0, 1.6).mul(0.14).add(0.86), isLand)
      const paper = mix(sheet.mul(mottle).mul(relief), sheet, blank)

      // Offshore lines: three hairlines following the coast a few pixels out, fainter as
      // they go, as on an engraved chart.
      const offPx = shore.negate().div(px)
      const ripple = (at: number, weight: number) =>
        float(1)
          .sub(smoothstep(0.3, 0.85, abs(offPx.sub(at))))
          .mul(weight)
      // Only along the sea: round every lake they turn the lake country into a scribble.
      const atSea = float(1).sub(smoothstep(1, 3, height))
      // And only where the shore distance is finer than the lines: from coarse texels they
      // trace the texel grid as a maze.
      const fineShore = float(1).sub(smoothstep(1.5, 3, texelM.div(pxM)))
      const ripples = max(max(ripple(4, 0.45), ripple(8.5, 0.3)), ripple(14, 0.18))
        .mul(atSea)
        .mul(fineShore)

      // Contours every 500 m on the high ground only, dropped where they would crowd
      // closer than a few pixels (mountains at the overview) and where the tile's texels
      // are big on screen — bilinear heights draw their grid as square contours.
      const hq = height.div(500)
      const contourPx = abs(fract(hq.add(0.5)).sub(0.5)).div(hw)
      const contour = float(1)
        .sub(smoothstep(0.35, 0.9, contourPx))
        .mul(float(1).sub(smoothstep(0.12, 0.3, hw)))
        .mul(float(1).sub(smoothstep(2, 4, texelM.div(pxM))))
        .mul(smoothstep(350, 500, height))
        .mul(isLand)

      const drawnInk = max(
        max(
          coastLine.mul(mix(float(0.4), float(0.75), atSea)).mul(trail(40, 600)),
          ripples.mul(trail(20, 300)),
        ),
        max(
          contour.mul(0.3).mul(trail(0, 200)),
          inRiver.mul(isLand).mul(0.45).mul(trail(10, 280)),
        ),
      )
      // Pen pressure varies the drawn lines only: the graticule must match the paper's.
      sketch.assign(mix(paper, INK, max(drawnInk.mul(pressure), graticule)))
    })
    return sketch
  }

  mat.colorNode = Fn(() => {
    // Derivatives first, and the samples they read, outside the branches below: inside
    // one, a derivative is undefined, and a value first worked out there is missing for
    // pixels that skip it. Three writes a value where it is first read, and leaves out
    // what nothing reads: so the pixel size and the height are read here for a test that
    // is always true, which the map below is drawn under.
    const read = pxKm.greaterThan(0).and(height.greaterThan(-1e6))
    const drawn = (
      rome ? read.and(length(plateDx).add(length(plateDy)).greaterThan(-1)) : read
    ).toVar()
    const kmDx = dFdx(km).toVar()
    const kmDy = dFdy(km).toVar()
    const hw = max(fwidth(height.div(500)), 1e-4).toVar()
    const landCover = isLand.toVar()

    // The shade of the model of Rome, while it stands (rome/sun.ts).
    const shaded = float(0).toVar()
    if (rome)
      If(planUniforms.meshShown.greaterThan(0), () => {
        shaded.assign(groundShade(mx, my, pxM))
      })

    // The coloured map.
    const coloured = () => {
      const sea = water.toVar()
      // Open sea is drawn from the water alone: the land's shading, most of the cost, is
      // mixed in by `isLand`, which is 0 there. So it is only worked out where it shows.
      const land = vec3(0).toVar()
      const focused = float(0).toVar()
      If(landCover.greaterThan(0).or(nearFocusCoast), () => {
        const pol = politicalShading(slots.politics, n, pxKm)
        focused.assign(pol.focusInside)
        If(landCover.greaterThan(0), () => {
          land.assign(landWithRivers(pol))
        })
      })
      const c = mix(mix(sea, land, landCover), INK, coastLine.mul(0.35)).toVar()
      If(nearFocusCoast, () => {
        c.assign(mix(c, FOCUS_LINE, focusCoast.mul(focused)))
      })
      return c
    }

    const colour = vec3(0).toVar()
    // Over Rome it is always the coloured map (`ROME_FROM_LEVEL`).
    if (rome) If(drawn, () => colour.assign(coloured()))
    else {
      // The wash, only near the known world's edge; everywhere else it is the map.
      const past = float(0).toVar()
      const unknown = float(0).toVar()
      const pooled = float(0).toVar()
      If(nearEdge, () => {
        past.assign(pastWash)
        unknown.assign(smoothstep(washAA.negate(), washAA, past))
        pooled.assign(smoothstep(max(pxKm.mul(5), 14).negate(), 0, past))
      })
      // The map, except where the sketch covers it entirely.
      If(unknown.lessThan(1).and(drawn), () => {
        colour.assign(coloured().mul(float(1).sub(pooled.mul(0.12))))
      })
      // The sketch, only where some of it shows.
      If(unknown.greaterThan(0), () => {
        colour.assign(mix(colour, sketchAt(past, kmDx, kmDy, hw), unknown))
      })
    }
    return mix(colour, vec3(SHADE.r, SHADE.g, SHADE.b), shaded)
  })()

  /** Points the material at one tile; called from the tile's `onBeforeRender`. */
  const bind = (tile: TileFrame, t: TileTextures) => {
    slots.terrain.value = t.terrain
    slots.water.value = t.water
    slots.politics.value = t.politics
    slots.roads.value = t.roads
    // Deep enough to hide the gap where a coarse stand-in meets fine tiles in the
    // mountains; 1% of the tile left dark cracks along tile edges on zoom-outs.
    skirtDepth.value = tile.size * 0.03
    // Coarser tiles sit slightly lower, so where a stand-in and the finer tiles over it
    // are both drawn the finer one wins the depth test. Invisible from above: 0.1% of the
    // tile's size, 7 m at level 10, 1.8 km for the whole-map level-2 tiles.
    standInDrop.value = tile.size * TILE_DROP
    origin.value.set(tile.x0 / 1000, tile.y0 / 1000)
    extent.value = tile.size / 1000
    const plate = planUniforms.plateOrigin.value
    fromPlate.value.set(tile.x0 - plate.x, tile.y0 - plate.y)
    texelM.value = tile.size / (n - 1)
    lattice.set(tile)
  }
  return { material: mat, bind }
}

/**
 * The roads texture of every tile with no road within reach (roadField in
 * heightWorker.ts), shared rather than one each: most tiles close in have none. One
 * texel, its offset far beyond any road's width. Never disposed with a tile.
 */
export const noRoads = (() => {
  const t = blankTile(THREE.RGFormat)
  ;(t.image.data as Uint16Array)[0] = toHalf(60000)
  return t
})()

/** Stands in for a tile's texture until the first tile binds its own: same format, same sampler. */
function blankTile(format: THREE.PixelFormat) {
  const channels = format === THREE.RGFormat ? 2 : 4
  const t = new THREE.DataTexture(
    new Uint16Array(channels),
    1,
    1,
    format,
    THREE.HalfFloatType,
  )
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  t.generateMipmaps = false
  t.colorSpace = THREE.NoColorSpace
  t.needsUpdate = true
  return t
}
