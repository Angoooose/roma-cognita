import * as THREE from 'three/webgpu'
import {
  abs,
  Fn,
  If,
  Loop,
  attribute,
  cameraPosition,
  clamp,
  cos,
  cross,
  dFdx,
  dFdy,
  dot,
  faceDirection,
  float,
  floor,
  fract,
  fwidth as acrossPixel,
  hash,
  length,
  max,
  min,
  mix,
  mx_noise_float,
  mx_worley_noise_vec2,
  normalView,
  positionGeometry,
  positionLocal,
  positionView,
  positionWorld,
  select,
  sign,
  sin,
  smoothstep,
  sqrt,
  step,
  texture,
  transformNormalToView,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { poolMesh } from './basin.ts'
import { layPaths, pathMesh, type Ribbon, streamMesh } from './campus.ts'
import { Grass } from './grass.ts'
import { TILE_DROP, terrainUniforms } from '../terrain/material.ts'
import type { Ground } from './PlanLayer.ts'
import { FINISH_SALT, FINISH_TO } from './finish.ts'
import { LEVEL, paled, plaster } from './evidence.ts'
import {
  BASALT,
  FADES_FROM_M,
  groundAt,
  groundShadowed,
  planUniforms,
  plateMask,
  reliefWash,
  openness,
  setLanes,
  setWear,
  setShut,
  SLAB,
} from './shading.ts'
import { REEDS_M_PX, reedMesh, riverMesh, riverSurface } from './river.ts'
import { SHADE, SHADOW_DEPTH, SHUT_DEPTH, sun } from './sun.ts'
import { BLOCK, C, IN_FIELD, LEVELS, LIFT, ON_EARTH, SKIN, STONE } from './builder.ts'
import {
  BOX_STRIDE,
  DOOR_CLEAR_M,
  ON_GROUND,
  SHOP_FRONT_M,
  STORE,
  type StreetDetail,
} from './street.ts'
import { CAPITAL_STRIDE, type Capitals, type Carved, carving } from './capitals.ts'
import { COURSE } from './works.ts'
import {
  footOf,
  IN_EARTH,
  leafTexture,
  PART,
  treeShape,
  TREE_FLOATS,
  type Trees,
} from './trees.ts'
import { District, type HeldTile } from './district.ts'
import { upload } from './upload.ts'
import type { Unbuilt } from './baked.ts'
import type { BuiltModel } from './buildModel.ts'
import { cutOffIn, type MeshTile, passingIn, runIn, WHOLE_M } from './tiles.ts'
import { fieldsRevealAt, fieldUniforms, groundStanding, plotShown, turf } from './fields.ts'
import { seededNoise } from '../terrain/noise.ts'
import { CELLS_M } from './lod.ts'
import { finder } from './footprints.ts'
import { FRAME } from './miniature.ts'
import { breadth, extentOf, type Pickable, type Shapes, striker } from './shapes.ts'
import { portraitTexture, portraitUniforms } from './portrait.ts'
import { Ceiling } from './ceiling.ts'
import { type GridFrame, OCC_CELL_M } from './occlusionGrid.ts'
import type { OcclusionJob, OcclusionResult } from './occlusionWorker.ts'

/**
 * The model of Rome (DESIGN.md §7.7): the city as a museum model, raised out of the
 * plate when the map is zoomed right into it, from what `npm run rome -w pipeline`
 * baked (pipeline/src/rome/model.ts says what is known and what is generated).
 *
 * It is lit as a model on a table is: a low sun from the north-west, the same
 * direction as the terrain's light, casting real shadows across the roofs and the
 * streets (a shadow map fitted to the view each frame), and a soft sky. The
 * materials are matte: the known monuments in the stone they were faced with that
 * year (`STONE`), the generated houses plainer and more muted under terracotta, so
 * they read as the backdrop, the wall tufa, the trees muted green. Walls darken a
 * little where they meet the ground, as a model's do. The model stands on the map's
 * own terrain, laid on the smoothed relief, which takes its shadows (sun.ts).
 *
 * Heights are ground metres (the base) plus metres above it. The vertex shader scales
 * the first by the terrain's vertical exaggeration, so the city sits on the relief
 * exactly, and leaves what stands on it at its true height (builder.ts
 * `Builder.drawn`); the second it scales by `grow`, so the city rises out of the plate as
 * the zoom comes in and sinks back into it going out.
 *
 * The timeline moves the known buildings: one not yet built, or gone, is sunk out of
 * sight; one being built rises through its years (works.ts); one burnt stands a
 * roofless shell; the generated city and the wall stand throughout.
 */
export const modelUniforms = {
  /** 0 flat into the ground … 1 standing. Set per frame from the scale. */
  grow: uniform(0),
  /** The year shown, astronomical. */
  year: uniform(-62),
  /**
   * 1 while the city is drawn from overhead (`paint`), with no terrain: a building
   * not standing that year, sunk out of sight under the ground otherwise, would show
   * through, so it is not drawn at all.
   */
  overhead: uniform(0),
  /** 0 no detail in the streets … 1 all of it, standing (street.ts). Set from the scale. */
  street: uniform(0),
}

/** How far a building reaches each way from where its name hangs, metres, where it can. */
const SEAT_M = 3

/** How near another building may stand to where a name hangs, metres, before it moves. */
const SEAT_CLEAR_M = 8

/** Lit buildings are marked once the city and its lettering are drawn, and before its names. */
const LIT_ORDER = 10.5

/** What the distance fades the model towards: the warm, pale air of a summer day. */
const HAZE = new THREE.Color('#DCCFB8')

/**
 * The scale (m per CSS px) the model rises between: flat at the first, standing by
 * the second. Further out the city is its portrait (`paint`, portrait.ts), which it
 * rises out of, so the model is only drawn once its buildings are a few pixels high.
 * It starts after the terrain is laid smooth (18 m/px, RomeMap), so it always
 * has the terrain's own ground just under it.
 */
export const MODEL_MPP: [number, number] = [14, 8]

/**
 * The scale (m per CSS px) the streets' detail comes in between (street.ts): none at
 * the first, all by the second. Further out a kerb or a beam is less than a pixel.
 */
const STREET_MPP: [number, number] = [0.75, 0.5]

/**
 * The scales (m per CSS px, where a tile of trees stands) under which its trees have
 * their leaves, and under which they have a trunk and a crown of boughs; coarser they
 * are a few faces (trees.ts `treeShape`).
 */
const TREE_MPP: [number, number] = [0.24, 0.6]
/** The scale (m per CSS px) from which a crown is only a few pixels across (`treeShape` 3). */
const SPECK_MPP = 1.5

/**
 * The scales (m per CSS px, where they stand) under which the columns' capitals have their
 * carving in full, and under which in fewer faces (capitals.ts): coarser, its relief is a
 * pixel or two.
 */
const CAPITAL_MPP: [number, number] = [0.035, 0.12]

const TRUNK = C.trunk
/** What the leaves' colours are drawn by: a little dusty, as a dry summer's are. */
const LEAF = vec3(1.16, 1.02, 1.04)

/**
 * The model is drawn before the terrain, and its buildings, nearest first, before the
 * rest of it: what one of them hides is then never shaded. (`renderOrder`; a building's
 * tile is given its place up to one before this, `cull`.)
 */
const BEFORE_GROUND = -1
/** A step of the plate's reach (pipeline plate.ts), as fine as it says where a point is, metres. */
const REACH_STEP_M = 12

/** What of the city is drawn from files (`load`): the district there are any of, or nothing else. */
export type Files = 'district' | 'only' | null

/** A tile of the city's mesh. */
interface CityRun {
  mesh: THREE.Mesh
  tile: MeshTile
  /** Whether all of it lies where the plan does not fade out. */
  inside: boolean
  /** Whether a pixel covers over `FAR_PX_M` metres of all of it. */
  far: boolean
  /** Which of its meshes it is drawn from: 0 the whole, or one of `coarser`. */
  level: number
  /** For a tile drawn from files: what there is of it. */
  files?: HeldTile
}
/**
 * The metres a pixel covers from which the finest paint of the buildings has all faded
 * away: the last of it, of the shops and the weather of the walls (`wallPaint`), by 1.2.
 */
const FAR_PX_M = 1.25
/** The most of a pixel the cells of a tile's mesh may be (lod.ts), at rest and as the camera moves. */
const CELL_PX = { rest: 0.5, moving: 2 }

/** How far off the nearest corner of a tile's box is, along the way the camera looks. */
function depthOf({ mesh }: CityRun, eye: THREE.Vector3, ahead: THREE.Vector3) {
  const { min, max } = mesh.geometry.boundingBox!
  const { x, y, z } = mesh.position
  return (
    (ahead.x > 0 ? min.x : max.x) * ahead.x +
    (ahead.y > 0 ? min.y : max.y) * ahead.y +
    (ahead.z > 0 ? min.z : max.z) * ahead.z +
    (x - eye.x) * ahead.x +
    (y - eye.y) * ahead.y +
    (z - eye.z) * ahead.z
  )
}

/** Towards the sun: north-west, 36° up. */
const SUN = new THREE.Vector3(-0.572, 0.572, 0.588).normalize()
/** How soft a shadow's edge is: metres across the ground, and texels of its map at the least. */
const SOFT_M = 0.5
const SOFT_TEXELS = 3
/** The depth a surface is let off its own shadow by: a share of a soft edge's width, and metres at the most. */
const SHADOW_OFF = { soft: 0.8, most: 3.2 }
/** How many frames of a moving camera one drawing of the shadows serves. */
const SHADOW_FRAMES = 4
/** The portrait's ground mesh: its grid, metres, and how far past the model it reaches. */
const GROUND_STEP_M = 10
const GROUND_PAD_M = 700
/** The grid is drawn in squares of this many cells a side, those in view. */
const GROUND_CELLS = 64
/** The portrait (`paint`): how far past the model it reaches, and its finest texel, metres. */
const PORTRAIT_PAD_M = 60
const PORTRAIT_TEXEL_M = 2
const PORTRAIT_MAX_TEXELS = 2048

/** The colours of the model's stones for its legend, as hex. */
export const MODEL_KEY = {
  marble: `#${STONE.marble.face.getHexString()}`,
  stucco: `#${STONE.stucco.face.getHexString()}`,
  travertine: `#${STONE.travertine.face.getHexString()}`,
  basalt: `#${BASALT.getHexString()}`,
}

/**
 * How far something of a `level` has turned to plaster (evidence.ts), as the camera sees
 * it: the city's portrait (`paint`), seen from further out, keeps its colours.
 */
const paledNear = (level: F) => paled(level).mul(float(1).sub(modelUniforms.overhead))

/** How far round a monument's point its marker looks for the top of its building, metres. */
const ANCHOR_REACH_M = 6
/** How far over it a marker hangs, metres, so it does not cover a statue it names. */
const ANCHOR_CLEAR_M = 1.5

/**
 * How much the model overshadows itself, for its soft shading: a grid over the city
 * of the height of whatever stands in each cell, over its ground, blurred at two
 * reaches (about 10 m and 30 m across). A point lower than the blurred height round
 * it — a narrow street, a courtyard, the foot of a wall under a taller neighbour —
 * sees less of the sky and is darker (`occlusion`). Built again for each year, as
 * buildings come and go.
 */
class Occlusion {
  readonly tex: THREE.DataTexture
  readonly origin = uniform(new THREE.Vector2())
  readonly size = uniform(new THREE.Vector2())
  private worker = new Worker(new URL('./occlusionWorker.ts', import.meta.url), {
    type: 'module',
  })
  private job = 0
  private pending = new Map<number, (shown: boolean) => void>()
  private nx: number
  private ny: number
  private x0: number
  private y0: number
  private year = NaN
  /** The height of what stands in each cell, unblurred, metres over its ground. */
  private raw: Float16Array | null = null
  /** Called with the heights that stand in a year, once they are known. */
  private reader?: (raw: Float16Array, nx: number, ny: number) => void
  onHeights(read: (raw: Float16Array, nx: number, ny: number) => void) {
    this.reader = read
    if (this.raw) read(this.raw, this.nx, this.ny)
  }
  /** The grid's extent, plane metres: x0, y0, x1, y1. */
  readonly bounds: [number, number, number, number]

  constructor(tops: Float32Array, frame: GridFrame) {
    this.x0 = frame.x0
    this.y0 = frame.y0
    this.nx = frame.nx
    this.ny = frame.ny
    this.tex = new THREE.DataTexture(
      new Uint8Array(this.nx * this.ny * 2),
      this.nx,
      this.ny,
      THREE.RGFormat,
      THREE.UnsignedByteType,
    )
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter
    this.tex.wrapS = this.tex.wrapT = THREE.ClampToEdgeWrapping
    this.bounds = [
      this.x0,
      this.y0,
      this.x0 + this.nx * OCC_CELL_M,
      this.y0 + this.ny * OCC_CELL_M,
    ]
    this.origin.value.set(this.x0, this.y0)
    this.size.value.set(this.nx * OCC_CELL_M, this.ny * OCC_CELL_M)
    this.worker.postMessage({ tops, frame } satisfies OcclusionJob, [tops.buffer])
    this.worker.onmessage = (e: MessageEvent<OcclusionResult>) => this.onResult(e.data)
  }

  /**
   * Builds the grid for a year, in the worker (occlusionWorker.ts): true once it is
   * shown, false if it already was, or a later year was asked for meanwhile.
   */
  build(year: number): Promise<boolean> {
    if (year === this.year) return Promise.resolve(false)
    this.year = year
    const id = ++this.job
    this.worker.postMessage({ id, year } satisfies OcclusionJob)
    return new Promise((done) => this.pending.set(id, done))
  }

  private onResult({ id, year, raw, data }: OcclusionResult) {
    const done = this.pending.get(id)
    this.pending.delete(id)
    if (year !== this.year) return done?.(false)
    this.raw = raw
    this.reader?.(raw, this.nx, this.ny)
    this.tex.image.data = data
    this.tex.needsUpdate = true
    done?.(true)
  }

  dispose() {
    this.worker.terminate()
    this.tex.dispose()
  }

  /**
   * The top of whatever stands within `r` metres of a point, metres over its ground;
   * only where `keep` holds, if given.
   */
  topNear(x: number, y: number, r: number, keep?: (x: number, y: number) => boolean) {
    if (!this.raw) return 0
    const [ci, cj] = [(x - this.x0) / OCC_CELL_M, (y - this.y0) / OCC_CELL_M]
    const n = Math.ceil(r / OCC_CELL_M)
    let top = 0
    for (let j = Math.floor(cj) - n; j <= Math.floor(cj) + n; j++)
      for (let i = Math.floor(ci) - n; i <= Math.floor(ci) + n; i++)
        if (
          i >= 0 &&
          j >= 0 &&
          i < this.nx &&
          j < this.ny &&
          (!keep ||
            keep(this.x0 + (i + 0.5) * OCC_CELL_M, this.y0 + (j + 0.5) * OCC_CELL_M))
        )
          top = Math.max(top, this.raw[j * this.nx + i])
    return top
  }

  /**
   * How open to the sky a point is, `up` metres over its ground: 1 open, less below
   * its neighbours, by `near` for the houses close round it and `far` for those
   * further off.
   */
  at(
    x: THREE.Node<'float'>,
    y: THREE.Node<'float'>,
    up: THREE.Node<'float'>,
    near = 0.35,
    far = 0.3,
  ) {
    const uv = vec2(x, y).sub(this.origin).div(this.size)
    return openness(texture(this.tex, uv), up, near, far)
  }
}

export class ModelLayer {
  readonly group = new THREE.Group()
  private loaded = false
  // A bright room: a warm sun sets the shadows, a paler sky and its bounce keep the
  // shaded walls light, as a model under a window. Level ground takes a little over half
  // its light from the sun, and comes out at its own colour: the terrain beside it is
  // drawn unlit, and the legend shows the stones so. Change one light with the other.
  // (The sun itself is sun.ts's: the terrain takes its shadow too.)
  private sky = new THREE.HemisphereLight('#E2E8EE', '#D6C09C', 1.52)
  /**
   * The model's lights, for the scene to have from the start and whether or not the model
   * shows: three builds every shader again, the terrain's too, when the lights change.
   */
  readonly lights = new THREE.Group()
  /** The model's extent, plane metres: x0, y0, x1, y1. */
  private extent: [number, number, number, number] = [0, 0, 0, 0]
  /** Where any of its vertices lie, plane metres: x0, y0, x1, y1. */
  private bounds: [number, number, number, number] = [0, 0, 0, 0]
  private origin: [number, number] = [0, 0]
  private waterLevel = 0
  /** The river's course, and its surface (river.ts), laid once the ground is known. */
  private course: [number, number][] = []
  private river?: THREE.Mesh
  private reeds?: THREE.Mesh
  private ribbonLines: Ribbon[] = []
  /** The water of its basins, each shown in its years (basin.ts). */
  private pools: THREE.Mesh[] = []
  /** The streams and the paths over the Campus (campus.ts), and its grass (grass.ts). */
  private ribbons: THREE.Mesh[] = []
  private grass = new Grass()
  private occlusion: Occlusion | null = null
  private ground: ((x: number, y: number) => number) | null = null
  private ceiling: Ceiling | null = null
  /** Finds which known building stands at a point in a year (footprints.ts). */
  private known: ReturnType<typeof finder> | null = null
  /** Called when a year's buildings have been shaded: what stands where has changed. */
  onShaded?: () => void
  private occlusionTimer = 0
  private occlusionBuilt = false
  /** How far the view reaches, metres (`fit`), which the model's haze is measured by. */
  private viewM = uniform(1000)
  /** Round everything the model draws, plane metres, heights well past its own (`cull`). */
  private box = new THREE.Box3()
  private tileBox = new THREE.Box3()
  private frustum = new THREE.Frustum()
  /** The city from overhead (`paint`), and what it is drawn with. */
  private portrait: THREE.RenderTarget | null = null
  private portraitScene = new THREE.Scene()
  private portraitCamera = new THREE.OrthographicCamera()
  private viewProjection = new THREE.Matrix4()
  /** The view that sets the sun's camera and the rise of its casters. */
  private shadowView = new THREE.Vector4()
  private shadowDirty = true
  /** Frames drawn since they were, while they are left as they are (`fit`). */
  private shadowAge = 0
  /** The shadow map's two sides, as the sun sees them (`fit`). */
  private sunAcross = new THREE.Vector3()
  private sunAlong = new THREE.Vector3()
  /** The buildings, trees and walls: the mesh `release` lets go of the data of. */
  private buildings: THREE.BufferGeometry | null = null
  /**
   * Those as they are drawn: a mesh a tile, each only while it is in view, with
   * the runs of its index for the year shown.
   */
  private city = new THREE.Group()
  private cityRuns: CityRun[] = []
  /** The triangles of the known buildings (shapes.ts), and what finds one by a ray. */
  private shapes: Shapes | null = null
  private strike: ReturnType<typeof striker> | null = null
  /** The light on the building pointed at, and on the one open in the app. */
  private lit: THREE.Mesh[] = []
  private litGroup = new THREE.Group()
  private ahead = new THREE.Vector3()
  /** What the city is drawn with, and where none of a tile is cut off or fades out. */
  private cityMaterials: Record<'cut' | 'whole' | 'far', THREE.Material> | null = null
  /** Whether the city is being drawn for its portrait (`paint`). */
  private painting = false
  /** Whether the others' shaders are built (`citySamples`): `cut` draws until then. */
  private cityBuilt = false
  /** What the ground's shade is drawn on where there is no terrain: in its portrait (`paint`). */
  private sheets = new THREE.Group()
  /** The streets' detail, a mesh a tile, each drawn only while it is in view. */
  private street = new THREE.Group()
  /** The carving of the capitals, a mesh a tile, each drawn only close in. */
  private capitals = new THREE.Group()
  /** The trees, and each of their tiles: from afar one mesh, closer in its parts' two. */
  private trees = new THREE.Group()
  private treeTiles: {
    far: THREE.Mesh
    speck: THREE.Mesh
    parts: [THREE.Mesh, THREE.Mesh][]
  }[] = []

  /** Whether the model has loaded. */
  get ready() {
    return this.loaded
  }

  constructor() {
    // The sun casts; the shadow camera is fitted to the view (`fit`).
    sun.castShadow = true
    sun.shadow.mapSize.set(4096, 4096)
    sun.shadow.normalBias = 0.6
    sun.shadow.radius = SOFT_TEXELS
    sun.shadow.autoUpdate = false
    // The sky is brightest overhead and towards the sun, so what faces away from it is
    // lit by the ground's warm bounce, and a column in the shade is still round.
    this.sky.position.set(-0.4, 0.4, 1)
    this.lights.add(sun, sun.target, this.sky)
  }

  /** The part of the city drawn from files, if any is. */
  district: District | null = null
  /** Whether the view calls for more of the district than there is yet. */
  get fetching() {
    return this.group.visible && !!this.district?.fetching
  }
  /** Called when more of the district has come. */
  onTile?: () => void

  /**
   * Builds the model, and puts it on the GPU of the renderer once that is `drawing`. With
   * `files`, the district there are files of (baked.ts) is drawn from them, and either the
   * rest is built or, for `only`, none of it.
   */
  async load(drawing: Promise<THREE.WebGPURenderer>, files: Files = null) {
    this.district = files && (await District.open())
    // Built in a worker (buildModel.ts), which fetches the model too.
    const worker = new Worker(new URL('./modelWorker.ts', import.meta.url), {
      type: 'module',
    })
    const area = this.district?.list.area ?? null
    const building = new Promise<BuiltModel | Unbuilt | null>((done) => {
      if (files === 'only' && this.district) return void this.district.city().then(done)
      worker.onmessage = (e: MessageEvent<BuiltModel | null>) => done(e.data)
      worker.onerror = () => done(null)
      worker.postMessage(area)
    })
    const opened = drawing.then((renderer) => this.district?.start(renderer))
    const built = await building
    worker.terminate()
    if (!built) return
    const [ox, oy] = built.origin
    this.occlusion = new Occlusion(built.tops, built.frame)
    const shaded = this.occlusion.build(modelUniforms.year.value)
    const geometry = new THREE.BufferGeometry()
    for (const [name, a] of Object.entries(built.mesh.attributes))
      geometry.setAttribute(
        name,
        // three's types do not list Float16Array yet, though it draws from one.
        new THREE.BufferAttribute(a.array as THREE.TypedArray, a.itemSize, a.normalized),
      )
    const index = new THREE.BufferAttribute(built.mesh.index, 1)
    geometry.setIndex(index)
    const lit = new THREE.BufferAttribute(built.shapes.index, 1)
    await upload(
      await drawing,
      Object.values(geometry.attributes) as THREE.BufferAttribute[],
      [index, lit],
    )
    this.cityMaterials = {
      cut: material(this.occlusion, this.viewM),
      whole: material(this.occlusion, this.viewM, { whole: true }),
      far: material(this.occlusion, this.viewM, { whole: true, far: true }),
    }
    for (const t of built.tiles) {
      const box = new THREE.Box3(
        new THREE.Vector3(t.min[0], t.min[1], t.min[2]),
        new THREE.Vector3(t.max[0], t.max[1], t.max[2]),
      )
      // One set of vertices, and each tile's runs of the index.
      const g = new THREE.BufferGeometry()
      for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a)
      g.setIndex(geometry.index)
      g.boundingBox = box
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
      const mesh = new THREE.Mesh(g, this.cityMaterials.cut)
      mesh.position.set(ox, oy, 0)
      mesh.renderOrder = BEFORE_GROUND
      mesh.castShadow = true
      mesh.receiveShadow = true
      this.city.add(mesh)
      this.cityRuns.push({ mesh, tile: t, inside: false, far: false, level: 0 })
    }
    await opened
    this.layDistrict([ox, oy])
    this.drawYear(modelUniforms.year.value)
    this.group.add(this.city)
    this.buildings = geometry
    this.buildStreet(built.street, this.occlusion, [ox, oy])
    this.buildCapitals(built.capitals, this.occlusion, [ox, oy])
    this.buildTrees(built.trees, this.occlusion, [ox, oy])
    // These tiles stay fixed in plane space in both the scene and the portrait.
    for (const group of [this.city, this.street, this.trees, this.capitals]) {
      group.updateMatrixWorld(true)
      for (const mesh of group.children) {
        mesh.matrixAutoUpdate = false
        mesh.matrixWorldAutoUpdate = false
      }
    }
    setLanes(built.lanes)
    setWear(built.wear)
    this.known = finder(built.footprints)
    this.shapes = built.shapes
    const finds = (pick: Pickable | null) => {
      if (pick) this.strike = striker(pick.shapes, pick.attributes)
    }
    if (built.pick) finds(built.pick)
    else void this.district?.pick().then(finds)
    this.buildLit(geometry, lit, [ox, oy])
    const shut = this.occlusion
    setShut(shut.tex, shut.origin.value, shut.size.value)

    this.extent = built.extent
    this.bounds = built.bounds
    this.origin = [ox, oy]
    this.waterLevel = built.waterLevel
    this.course = built.riverCourse
    this.ribbonLines = built.ribbons
    this.pools = built.pools.map(poolMesh)
    this.group.add(...this.pools)
    this.reeds = reedMesh(built.reeds, this.origin)
    this.group.add(this.reeds)
    // Its buildings, and its ground (`buildGround`) round its extent.
    const [bx0, by0, bx1, by1] = built.bounds
    const [ex0, ey0, ex1, ey1] = built.extent
    this.box.min.set(
      Math.min(bx0, ex0 - GROUND_PAD_M),
      Math.min(by0, ey0 - GROUND_PAD_M),
      -2000,
    )
    this.box.max.set(
      Math.max(bx1, ex1 + GROUND_PAD_M),
      Math.max(by1, ey1 + GROUND_PAD_M),
      4000,
    )

    this.group.visible = false
    await shaded
    this.loaded = true
  }

  /** Has the district's tiles drawn beside the city's own. */
  private layDistrict([ox, oy]: [number, number]) {
    if (!this.district || !this.cityMaterials) return
    for (const files of this.district.tiles) {
      const { min, max, works } = files.of
      const held = files.nearest(files.of.levels.length - 1)
      if (!held) continue
      const mesh = new THREE.Mesh(held.geometry, this.cityMaterials.cut)
      mesh.position.set(ox, oy, 0)
      mesh.castShadow = true
      mesh.receiveShadow = true
      this.city.add(mesh)
      const tile = { ...held.tile, min, max, works }
      this.cityRuns.push({ mesh, tile, inside: false, far: false, level: 0, files })
    }
    this.district.onHeld = () => {
      this.district!.fetch()
      this.onTile?.()
    }
  }

  /** What lights a known building: its own triangles again, each mesh a run of `shapes`. */
  private buildLit(
    city: THREE.BufferGeometry,
    own: THREE.BufferAttribute,
    [ox, oy]: number[],
  ) {
    // What contains any of them: they are never left out for being out of view.
    const all = new THREE.Sphere(new THREE.Vector3(), 1e5)
    this.lit = (['hovered', 'open'] as const).map((which) => {
      const g = new THREE.BufferGeometry()
      for (const name of ['position', 'ground', 'years', 'skin', 'part'])
        g.setAttribute(name, city.getAttribute(name))
      g.setIndex(own)
      g.setDrawRange(0, 0)
      g.boundingSphere = all
      const mesh = new THREE.Mesh(g, litMaterial(which))
      mesh.position.set(ox, oy, 0)
      mesh.frustumCulled = false
      mesh.visible = false
      mesh.renderOrder = LIT_ORDER + 0.1
      this.litGroup.add(mesh)
      return mesh
    })
    const sheet = unlitSheet()
    sheet.renderOrder = LIT_ORDER
    this.litGroup.add(sheet)
    this.litGroup.visible = false
    this.group.add(this.litGroup)
  }

  /** What lights the known buildings of the district, from the level each tile is drawn at. */
  private litTiles: THREE.Mesh[] = []
  private litIds: (string | null)[] = []
  private lightDistrict() {
    this.litGroup.remove(...this.litTiles)
    this.litTiles = []
    this.lit.forEach((like, i) => {
      const id = this.litIds[i]
      if (!id) return
      for (const { files, mesh: of } of this.cityRuns) {
        const held = files?.drawn
        const k = held ? held.own.ids.indexOf(id) : -1
        if (!held || k < 0) continue
        const g = new THREE.BufferGeometry()
        for (const name of ['position', 'ground', 'years', 'skin', 'part'])
          g.setAttribute(name, held.geometry.getAttribute(name))
        g.setIndex(held.own.index)
        g.setDrawRange(held.own.starts[k], held.own.starts[k + 1] - held.own.starts[k])
        g.boundingSphere = held.geometry.boundingSphere
        const mesh = new THREE.Mesh(g, like.material)
        mesh.position.copy(of.position)
        mesh.renderOrder = like.renderOrder
        this.litTiles.push(mesh)
      }
    })
    if (this.litTiles.length) this.litGroup.add(...this.litTiles)
  }

  /** Whether a building is drawn lit. */
  get lighting() {
    return this.group.visible && this.litGroup.visible
  }

  /** The ground the lit buildings stand on, in the mesh's own metres: x0, y0, x1, y1. */
  private litOver: number[] | null = null

  /** Lights the known building pointed at and, more faintly, the one open in the app. */
  light(...ids: [hovered: string | null, open: string | null]) {
    // One both pointed at and open is lit once.
    this.litIds = ids.map((id, i) => (ids.indexOf(id) === i ? id : null))
    this.lit.forEach((mesh, i) => {
      const id = this.litIds[i]
      const k = id ? this.shapes!.ids.indexOf(id) : -1
      const { starts } = this.shapes!
      mesh.visible = k >= 0 && starts[k + 1] > starts[k]
      if (!mesh.visible) return
      mesh.geometry.setDrawRange(starts[k], starts[k + 1] - starts[k])
    })
    this.lightDistrict()
    this.litGroup.visible = this.litTiles.length > 0 || this.lit.some((m) => m.visible)
    const over = ids.flatMap((id) => (id && this.shapes && extentOf(this.shapes, id)) || [])
    this.litOver = over.length
      ? [0, 1, 2, 3].map((c) =>
          over
            .filter((_, i) => i % 4 === c)
            .reduce((a, b) => (c < 2 ? Math.min(a, b) : Math.max(a, b))),
        )
      : null
  }

  /** The known building a ray from the eye meets first, and how far off, metres. */
  struckBy({ origin: o, direction: d }: THREE.Ray) {
    const [ox, oy] = this.origin
    return (
      this.strike?.([o.x - ox, o.y - oy, o.z], [d.x, d.y, d.z], {
        year: modelUniforms.year.value,
        grow: modelUniforms.grow.value,
        vex: terrainUniforms.verticalExaggeration.value,
      }) ?? null
    )
  }

  /** The longer side of the ground a known building takes up, metres; null if it is not drawn. */
  breadthOf(id: string) {
    return this.shapes && breadth(this.shapes, id)
  }

  /**
   * Where on a known building its name hangs: its recorded point, or, where another
   * building stands there or close by (a temple within its colonnade), the part of its own roofs
   * nearest its middle, and broad enough to be seen as its own.
   */
  seatOf(id: string, x: number, y: number): [number, number] {
    const year = modelUniforms.year.value
    const known = this.known
    if (!known) return [x, y]
    const clear = (px: number, py: number, r: number, allowEmpty: boolean) => {
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const at = known.at(px + i * r, py + j * r, year)
          if (at !== id && !(allowEmpty && at === null)) return false
        }
      return true
    }
    if (clear(x, y, SEAT_CLEAR_M, true)) return [x, y]
    const own = known.squaresOf(id, year)
    if (!own.length) return [x, y]
    const tops = own.map(([px, py]) => this.occlusion!.topNear(px, py, 0))
    const least = tops.reduce((a, b) => Math.max(a, b), 0) / 2
    const [xs, ys] = [own.map((p) => p[0]), own.map((p) => p[1])]
    const middle = (v: number[]) =>
      (v.reduce((a, b) => Math.min(a, b)) + v.reduce((a, b) => Math.max(a, b))) / 2
    const [mx, my] = [middle(xs), middle(ys)]
    // Only test the neighbours of a roof that could beat the best broad
    // one. Keep the nearest high roof as a fallback for narrow buildings.
    let high = own[0]
    let broad: [number, number] | undefined
    let nearest = Infinity
    let best = Infinity
    for (let i = 0; i < own.length; i++) {
      if (tops[i] < least) continue
      const [px, py] = own[i]
      const d = Math.hypot(px - mx, py - my)
      if (d < nearest) {
        nearest = d
        high = own[i]
      }
      if (d < best && clear(px, py, SEAT_M, false)) {
        best = d
        broad = own[i]
      }
    }
    return broad ?? high
  }

  /** The streets' detail (street.ts): copies of one box, in tiles. */
  private buildStreet(s: StreetDetail, occlusion: Occlusion, [ox, oy]: [number, number]) {
    const box = new THREE.BoxGeometry(2, 1, 1)
    const mat = streetMaterial(occlusion, this.viewM, new THREE.Vector2(ox, oy))
    const n = s.boxes.length / BOX_STRIDE
    // Each value the shader reads, a run of the box's numbers.
    const parts: [string, number, number][] = [
      ['boxAt', 0, 4],
      ['boxSize', 4, 4],
      ['boxColour', 8, 3],
      ['boxYears', 11, 3],
    ]
    for (const t of s.tiles) {
      const g = new THREE.InstancedBufferGeometry()
      g.setIndex(box.index)
      g.setAttribute('position', box.getAttribute('position'))
      g.setAttribute('normal', box.getAttribute('normal'))
      for (const [name, from, size] of parts) {
        const a = new Float32Array(t.count * size)
        for (let i = 0; i < t.count && t.start + i < n; i++)
          for (let c = 0; c < size; c++)
            a[i * size + c] = s.boxes[(t.start + i) * BOX_STRIDE + from + c]
        g.setAttribute(name, new THREE.InstancedBufferAttribute(a, size))
      }
      g.instanceCount = t.count
      // The tile's radius is horizontal. Allow 150 m vertically for the exaggerated ground.
      g.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(t.x, t.y, 60),
        Math.hypot(t.r, 150),
      )
      const mesh = new THREE.Mesh(g, mat)
      mesh.position.set(ox, oy, 0)
      mesh.renderOrder = BEFORE_GROUND
      mesh.castShadow = true
      mesh.receiveShadow = true
      this.street.add(mesh)
    }
    this.street.visible = false
    this.group.add(this.street)
  }

  /** The capitals' carving (capitals.ts): copies of one for each order, in tiles, each in full and in fewer faces. */
  private buildCapitals(
    { data, tiles }: Capitals,
    occlusion: Occlusion,
    [ox, oy]: [number, number],
  ) {
    const mat = capitalMaterial(occlusion, this.viewM)
    const parts: [string, number, number][] = [
      ['capitalAt', 0, 4],
      ['capitalAcross', 4, 4],
      ['capitalLook', 8, 4],
    ]
    const shapes = new Map<string, [string, THREE.BufferAttribute][]>()
    const shape = (order: Carved, fine: boolean) => {
      const key = `${order} ${fine}`
      if (!shapes.has(key)) {
        const c = carving(order, fine)
        shapes.set(key, [
          ['position', new THREE.BufferAttribute(c.position, 3)],
          ['normal', new THREE.BufferAttribute(c.normal, 3)],
          ['shade', new THREE.BufferAttribute(c.shade, 1)],
        ])
      }
      return shapes.get(key)!
    }
    for (const t of tiles) {
      const copies: [string, THREE.InstancedBufferAttribute][] = []
      for (const [name, from, size] of parts) {
        const a = new Float32Array(t.count * size)
        for (let i = 0; i < t.count; i++)
          for (let c = 0; c < size; c++)
            a[i * size + c] = data[(t.start + i) * CAPITAL_STRIDE + from + c]
        copies.push([name, new THREE.InstancedBufferAttribute(a, size)])
      }
      const vex = terrainUniforms.verticalExaggeration.value
      let [low, high] = [Infinity, -Infinity]
      for (let i = 0; i < t.count; i++) {
        const k = (t.start + i) * CAPITAL_STRIDE
        const z = data[k + 2] + data[k + 3] * vex
        low = Math.min(low, z)
        high = Math.max(high, z)
      }
      const round = new THREE.Sphere(
        new THREE.Vector3(t.x, t.y, (low + high) / 2),
        t.r + (high - low) / 2 + 3,
      )
      for (const fine of [true, false]) {
        const g = new THREE.InstancedBufferGeometry()
        for (const [name, a] of [...shape(t.order, fine), ...copies])
          g.setAttribute(name, a)
        g.instanceCount = t.count
        g.boundingSphere = round
        const mesh = new THREE.Mesh(g, mat)
        mesh.position.set(ox, oy, 0)
        mesh.renderOrder = BEFORE_GROUND
        // Its column's plain form casts for it.
        mesh.receiveShadow = true
        mesh.visible = false
        mesh.userData.fine = fine
        this.capitals.add(mesh)
      }
    }
    this.group.add(this.capitals)
  }

  /** The trees (trees.ts): copies of one, at a level of detail for each tile. */
  private buildTrees(
    { data, tiles }: Trees,
    occlusion: Occlusion,
    [ox, oy]: [number, number],
  ) {
    const vex = terrainUniforms.verticalExaggeration.value
    const origin = new THREE.Vector2(ox, oy)
    const plain = treeMaterial(occlusion, this.viewM, origin, null)
    const leafy = treeMaterial(occlusion, this.viewM, origin, leafTexture())
    const specks = treeMaterial(occlusion, this.viewM, origin, null, true)
    const shapes = ([0, 1, 2, 3] as const).map((level) => {
      const s = treeShape(level)
      return {
        index: new THREE.BufferAttribute(new Uint16Array(s.index), 1),
        attributes: {
          position: new THREE.Float32BufferAttribute(s.position, 3),
          normal: new THREE.Float32BufferAttribute(s.normal, 3),
          corner: new THREE.Float32BufferAttribute(s.corner, 4),
          leaf: new THREE.Float32BufferAttribute(s.leaf, 3),
        },
      }
    })
    const names = ['treeAt', 'treeForm', 'treeTint', 'treeYears']
    /** The meshes of one run of trees at `levels`, sharing its numbers. */
    const meshes = (
      { start, count }: { start: number; count: number },
      levels: number[],
    ) => {
      const run = data.subarray(start * TREE_FLOATS, (start + count) * TREE_FLOATS)
      const box = new THREE.Box3()
      for (let i = 0; i < run.length; i += TREE_FLOATS) {
        const [x, y, z, , R, H, Z] = run.subarray(i, i + 7)
        const up = footOf(run[i + 14])
        box.expandByPoint(new THREE.Vector3(x - R * 1.5, y - R * 1.5, (z - 1) * vex))
        box.expandByPoint(
          new THREE.Vector3(x + R * 1.5, y + R * 1.5, z * vex + up + Z + H * 1.4),
        )
      }
      const own = names.map((_, k) => {
        const a = new Float32Array(count * 4)
        for (let i = 0; i < count; i++)
          a.set(run.subarray(i * TREE_FLOATS + k * 4, i * TREE_FLOATS + k * 4 + 4), i * 4)
        return new THREE.InstancedBufferAttribute(a, 4)
      })
      return levels.map((level) => {
        const g = new THREE.InstancedBufferGeometry()
        g.setIndex(shapes[level].index)
        for (const [name, a] of Object.entries(shapes[level].attributes))
          g.setAttribute(name, a)
        names.forEach((name, k) => g.setAttribute(name, own[k]))
        g.instanceCount = count
        g.boundingBox = box
        g.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
        const mesh = new THREE.Mesh(g, level === 0 ? leafy : level === 3 ? specks : plain)
        mesh.position.set(ox, oy, 0)
        mesh.renderOrder = BEFORE_GROUND
        mesh.castShadow = true
        mesh.receiveShadow = true
        this.trees.add(mesh)
        return mesh
      })
    }
    for (const t of tiles)
      this.treeTiles.push({
        ...(([far, speck]) => ({ far, speck }))(meshes(t, [2, 3])),
        parts: t.parts.map((q) => {
          const [near, mid] = meshes(q, [0, 1])
          return [near, mid]
        }),
      })
    this.group.add(this.trees)
  }

  /**
   * Picks each tile of trees' level of detail, and which capitals have their carving, by
   * their scale from `eye`; none: from afar.
   */
  private levelTiles(eye: THREE.Vector3 | null, mppAt1: number) {
    const mpp = (m: THREE.Mesh) => {
      if (!eye) return Infinity
      const s = m.geometry.boundingSphere!
      const d = Math.hypot(
        s.center.x + m.position.x - eye.x,
        s.center.y + m.position.y - eye.y,
        s.center.z - eye.z,
      )
      return Math.max(0, d - s.radius) * mppAt1
    }
    for (const m of this.capitals.children as THREE.Mesh[]) {
      const at = mpp(m)
      m.visible = m.userData.fine
        ? at < CAPITAL_MPP[0]
        : at >= CAPITAL_MPP[0] && at < CAPITAL_MPP[1]
    }
    // Only a change within the sun's view can alter an otherwise stationary shadow.
    const show = (mesh: THREE.Mesh, visible: boolean) => {
      if (visible === mesh.visible) return
      mesh.visible = visible
      if (!this.shadowDirty && sun.shadow.getFrustum().intersectsObject(mesh))
        this.shadowDirty = true
    }
    for (const { far, speck, parts } of this.treeTiles) {
      const at = mpp(far)
      // The portrait is drawn finer than it is seen: with the fuller of the two.
      show(speck, !!eye && at > SPECK_MPP)
      show(far, at > TREE_MPP[1] && !speck.visible)
      for (const [near, mid] of parts) {
        show(near, at <= TREE_MPP[1] && mpp(near) < TREE_MPP[0])
        show(mid, at <= TREE_MPP[1] && !near.visible)
      }
    }
  }

  /** Lays the paths on the ground as it has become in `year`. */
  groundMoved(year: number) {
    const paths = this.ribbons[1]
    if (paths && this.ground)
      layPaths(paths, this.ribbonLines, this.ground, this.origin, year)
  }

  /**
   * The model's ground: its heights, and for its portrait (`paint`), drawn with no
   * terrain under it, a mesh over them that draws nothing but the model's shadows. On
   * the map the terrain takes them itself (sun.ts).
   */
  buildGround(g: Ground) {
    if (!this.loaded) return
    const [ex0, ey0, ex1, ey1] = this.extent
    const [x0, y0] = [ex0 - GROUND_PAD_M, ey0 - GROUND_PAD_M]
    const nx = Math.ceil((ex1 - ex0 + 2 * GROUND_PAD_M) / GROUND_STEP_M) + 1
    const ny = Math.ceil((ey1 - ey0 + 2 * GROUND_PAD_M) / GROUND_STEP_M) + 1
    const { heights, width, height } = g
    const heightAt = (x: number, y: number) => {
      const fx = (x - g.x0) / g.texel - 0.5
      const fy = (g.y1 - y) / g.texel - 0.5
      const i = Math.max(0, Math.min(width - 2, Math.floor(fx)))
      const j = Math.max(0, Math.min(height - 2, Math.floor(fy)))
      const u = Math.min(1, Math.max(0, fx - i))
      const v = Math.min(1, Math.max(0, fy - j))
      const k = j * width + i
      return (
        (heights[k] * (1 - u) + heights[k + 1] * u) * (1 - v) +
        (heights[k + width] * (1 - u) + heights[k + width + 1] * u) * v
      )
    }
    this.ground = (x, y) => Math.max(this.waterLevel, heightAt(x, y))
    this.river = riverMesh(
      riverSurface(g, this.course, this.waterLevel, this.origin),
      this.origin,
    )
    this.river.frustumCulled = false
    this.group.add(this.river)
    const ground = this.ground
    this.ribbons = [
      streamMesh(this.ribbonLines, ground, this.origin),
      pathMesh(this.ribbonLines, ground, this.origin, modelUniforms.year.value),
    ]
    this.group.add(...this.ribbons, this.grass.mesh)
    if (this.occlusion) {
      const ceiling = new Ceiling(this.occlusion.bounds, g, this.waterLevel)
      this.known?.eachBase((x, y, base) => ceiling.raise(x, y, base))
      this.occlusion.onHeights((raw, nx, ny) => ceiling.stand(raw, nx, ny, OCC_CELL_M))
      this.ceiling = ceiling
    }
    const vex = terrainUniforms.verticalExaggeration.value
    const pos = new Float32Array(nx * ny * 3)
    const nrm = new Float32Array(nx * ny * 3)
    const [ox, oy] = this.origin
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const x = x0 + i * GROUND_STEP_M
        const y = y0 + j * GROUND_STEP_M
        const k = (j * nx + i) * 3
        pos[k] = x - ox
        pos[k + 1] = y - oy
        // The river lies flat at its surface, its ground laid level there (model.ts).
        const z = heightAt(x, y)
        const wet = z < this.waterLevel + 0.05
        pos[k + 2] = wet ? this.waterLevel : z
        if (wet) {
          nrm[k + 2] = 1
          continue
        }
        const gx = (heightAt(x + 5, y) - heightAt(x - 5, y)) * vex
        const gy = (heightAt(x, y + 5) - heightAt(x, y - 5)) * vex
        // As THREE.Vector3's normalize() works it out.
        const s = 1 / (Math.sqrt(-gx * -gx + -gy * -gy + 10 * 10) || 1)
        nrm[k] = -gx * s
        nrm[k + 1] = -gy * s
        nrm[k + 2] = 10 * s
      }
    const attributes = {
      position: new THREE.Float32BufferAttribute(pos, 3),
      normal: new THREE.Float32BufferAttribute(nrm, 3),
    }
    /** The grid's cells from i0, j0 to i1, j1, a mesh to each `GROUND_CELLS` square of them. */
    const sheet = (
      [i0, j0, i1, j1]: number[],
      mat: THREE.Material,
      set: (m: THREE.Mesh) => void,
    ) => {
      for (let tj = j0; tj < j1; tj += GROUND_CELLS)
        for (let ti = i0; ti < i1; ti += GROUND_CELLS) {
          const [ei, ej] = [
            Math.min(i1, ti + GROUND_CELLS),
            Math.min(j1, tj + GROUND_CELLS),
          ]
          const index = new Uint32Array((ei - ti) * (ej - tj) * 6)
          const box = new THREE.Box3()
          let o = 0
          for (let j = tj; j < ej; j++)
            for (let i = ti; i < ei; i++, o += 6) {
              const a = j * nx + i
              // Number by number: there are a million cells, and arrays or vectors for
              // each are hundreds of megabytes to collect.
              index[o] = index[o + 3] = a
              index[o + 1] = a + 1
              index[o + 2] = index[o + 4] = a + nx + 1
              index[o + 5] = a + nx
              for (let k = a * 3; k <= (a + nx + 1) * 3; k += (nx + 1) * 3) {
                const z = pos[k + 2] * vex
                box.min.x = Math.min(box.min.x, pos[k])
                box.min.y = Math.min(box.min.y, pos[k + 1])
                box.min.z = Math.min(box.min.z, z)
                box.max.x = Math.max(box.max.x, pos[k])
                box.max.y = Math.max(box.max.y, pos[k + 1])
                box.max.z = Math.max(box.max.z, z)
              }
            }
          const g = new THREE.BufferGeometry()
          g.setAttribute('position', attributes.position)
          g.setAttribute('normal', attributes.normal)
          g.setIndex(new THREE.BufferAttribute(index, 1))
          g.boundingBox = box.expandByScalar(5)
          g.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
          const mesh = new THREE.Mesh(g, mat)
          mesh.position.set(ox, oy, 0)
          set(mesh)
          this.sheets.add(mesh)
        }
    }
    this.sheets.visible = false
    this.group.add(this.sheets)
    // Only the shadows: the map's own ground shows through it.
    const mat = new THREE.ShadowNodeMaterial({ color: SHADE })
    mat.positionNode = vec3(
      positionLocal.x,
      positionLocal.y,
      positionLocal.z.mul(terrainUniforms.verticalExaggeration).add(0.25),
    )
    const pxM = fwidth(positionWorld.x)
    // Faded out before the terrain rises back to its own heights; the terrain draws
    // the model's baked shadows beyond.
    mat.opacityNode = float(SHADOW_DEPTH)
      .mul(groundShadowed(positionWorld.x, positionWorld.y))
      .mul(plateMask(positionWorld.x, positionWorld.y, pxM))
    mat.depthWrite = false
    sheet([0, 0, nx - 1, ny - 1], mat, (m) => (m.receiveShadow = true))

    // The streets and courtyards in the shade of the houses round them (`Occlusion`):
    // the same ground, darkened where it sees less of the sky.
    if (!this.occlusion) return
    // Over the city only: the same ground's points, fewer of its cells.
    const [bx0, by0, bx1, by1] = this.occlusion.bounds
    const cells = [
      Math.max(0, Math.floor((bx0 - x0) / GROUND_STEP_M)),
      Math.max(0, Math.floor((by0 - y0) / GROUND_STEP_M)),
      Math.min(nx - 1, Math.ceil((bx1 - x0) / GROUND_STEP_M)),
      Math.min(ny - 1, Math.ceil((by1 - y0) / GROUND_STEP_M)),
    ]
    const dim = new THREE.MeshBasicNodeMaterial({ color: SHADE, transparent: true })
    dim.positionNode = mat.positionNode
    // Mostly the narrow streets and the feet of walls; open courtyards only a little.
    const shut = float(1).sub(
      this.occlusion.at(positionWorld.x, positionWorld.y, float(0), 0.3, 0.1),
    )
    dim.opacityNode = shut
      .mul(SHUT_DEPTH)
      .mul(modelUniforms.grow)
      .mul(groundShadowed(positionWorld.x, positionWorld.y))
      .mul(plateMask(positionWorld.x, positionWorld.y, pxM))
    dim.depthWrite = false
    sheet(cells, dim, (m) => (m.renderOrder = 4))
  }

  /**
   * Draws the city from straight overhead into its portrait (portrait.ts), standing,
   * lit and shadowed as it is when zoomed in, for the map to show further out; called
   * once its ground is built, and again each time a year's buildings are shaded.
   */
  paint(renderer: THREE.WebGPURenderer) {
    if (!this.loaded || !this.ground) return
    // Round everything it draws: its trees reach past the extent of its buildings.
    const [ex0, ey0, ex1, ey1] = [
      Math.min(this.extent[0], this.bounds[0]),
      Math.min(this.extent[1], this.bounds[1]),
      Math.max(this.extent[2], this.bounds[2]),
      Math.max(this.extent[3], this.bounds[3]),
    ]
    const [x0, y0] = [ex0 - PORTRAIT_PAD_M, ey0 - PORTRAIT_PAD_M]
    const [w, h] = [ex1 - ex0 + 2 * PORTRAIT_PAD_M, ey1 - ey0 + 2 * PORTRAIT_PAD_M]
    const texel = Math.max(PORTRAIT_TEXEL_M, Math.max(w, h) / PORTRAIT_MAX_TEXELS)
    const [nx, ny] = [Math.ceil(w / texel), Math.ceil(h / texel)]
    // Multisampled only under WebGPU: WebGL2's fallback drew a multisampled target
    // all but empty to the terrain.
    const webgpu = !!(renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend
    if (!this.portrait || this.portrait.width !== nx || this.portrait.height !== ny) {
      this.portrait?.dispose()
      this.portrait = new THREE.RenderTarget(nx, ny, {
        type: THREE.HalfFloatType,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        samples: webgpu ? 4 : 0,
      })
    }
    const [cw, ch] = [nx * texel, ny * texel]
    const [cx, cy] = [x0 + cw / 2, y0 + ch / 2]
    const cam = this.portraitCamera
    cam.left = -cw / 2
    cam.right = cw / 2
    cam.bottom = -ch / 2
    cam.top = ch / 2
    cam.near = 10
    cam.far = 8000
    cam.position.set(cx, cy, 4000)
    cam.up.set(0, 1, 0)
    cam.lookAt(cx, cy, 0)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()

    // Standing, every mesh drawn, the sun's shadow over the whole city, no haze, and
    // at a scale the model's own fades (`plateMask`) take for close in.
    const parent = this.group.parent
    const was = {
      grow: modelUniforms.grow.value,
      meshShown: planUniforms.meshShown.value,
      pixelRatio: planUniforms.pixelRatio.value,
      fineness: fineness.value,
      reveal: fieldUniforms.reveal.value,
      viewM: this.viewM.value,
      visible: this.group.visible,
      shown: this.group.children.map((c) => c.visible),
      autoUpdate: sun.shadow.autoUpdate,
      target: renderer.getRenderTarget(),
      clear: renderer.getClearColor(new THREE.Color()),
      alpha: renderer.getClearAlpha(),
    }
    modelUniforms.grow.value = 1
    modelUniforms.overhead.value = 1
    planUniforms.meshShown.value = 1
    planUniforms.pixelRatio.value = 1
    fineness.value = 1
    fieldUniforms.reveal.value = 0
    this.viewM.value = 1e6
    this.group.visible = true
    this.painting = true
    this.paintCity()
    this.shadowDirty = true
    sun.shadow.autoUpdate = true
    for (const c of this.group.children)
      c.visible =
        c !== this.street &&
        c !== this.river &&
        !this.ribbons.includes(c as THREE.Mesh) &&
        (!this.pools.includes(c as THREE.Mesh) || this.filled(c)) &&
        c !== this.grass.mesh &&
        c !== this.reeds &&
        c !== this.litGroup
    this.levelTiles(null, 0)
    // `fit` sets the shadow back to the view on the next frame.
    sun.shadow.radius = SOFT_TEXELS
    const half = Math.max(cw, ch) * 0.75
    const reach = half * 1.5 + 1000
    const shadow = sun.shadow.camera
    shadow.left = shadow.bottom = -half
    shadow.right = shadow.top = half
    shadow.near = 10
    shadow.far = reach * 2
    sun.shadow.bias = -SHADOW_OFF.most / (shadow.far - shadow.near)
    shadow.updateProjectionMatrix()
    sun.target.position.set(cx, cy, 0)
    sun.position.set(cx + SUN.x * reach, cy + SUN.y * reach, SUN.z * reach)
    sun.target.updateMatrixWorld()
    const lit = this.lights.parent
    this.portraitScene.add(this.group, this.lights)
    renderer.setRenderTarget(this.portrait)
    renderer.setClearColor(0x000000, 0)
    renderer.clear()
    renderer.render(this.portraitScene, cam)
    this.release(renderer)

    renderer.setRenderTarget(was.target)
    renderer.setClearColor(was.clear, was.alpha)
    parent?.add(this.group)
    lit?.add(this.lights)
    this.painting = false
    this.paintCity()
    modelUniforms.grow.value = was.grow
    modelUniforms.overhead.value = 0
    planUniforms.meshShown.value = was.meshShown
    planUniforms.pixelRatio.value = was.pixelRatio
    fineness.value = was.fineness
    fieldUniforms.reveal.value = was.reveal
    this.viewM.value = was.viewM
    this.group.visible = was.visible
    sun.shadow.autoUpdate = was.autoUpdate
    this.group.children.forEach((c, i) => (c.visible = was.shown[i]))

    portraitTexture.value = this.portrait.texture
    portraitUniforms.origin.value.set(x0, y0)
    portraitUniforms.size.value.set(cw, ch)
    portraitUniforms.texel.value = texel
    portraitUniforms.ready.value = 1
  }

  /**
   * Where a monument's marker and name hang (labels/PlaceLayer.ts `Anchor`): on the
   * model's ground, lifted to the top of its building while the model stands — or,
   * where its building is not drawn, of the roofs round it. With `own`, only its own
   * outline is looked in, so a basin's name does not climb its neighbour's roof. Null
   * outside the model.
   */
  anchor(x: number, y: number, own?: (x: number, y: number) => boolean) {
    if (!this.ground || !this.occlusion) return null
    return {
      ground: this.levelAt(x, y),
      lift: this.occlusion.topNear(x, y, ANCHOR_REACH_M, own) + ANCHOR_CLEAR_M,
    }
  }

  /**
   * The level what stands at a plane point is raised from this year, metres: a known
   * building's own, which on a slope is over the ground at its foot, or the ground's.
   */
  private levelAt(x: number, y: number) {
    return this.known?.baseAt(x, y, modelUniforms.year.value) ?? this.ground!(x, y)
  }

  /**
   * The world height of the top of whatever stands at a plane point this year, as
   * far as the model has risen — or of its ground where nothing does. Null outside
   * the model.
   */
  surfaceAt(x: number, y: number) {
    if (!this.ground || !this.occlusion) return null
    const top = this.occlusion.topNear(x, y, 0) * modelUniforms.grow.value
    return this.levelAt(x, y) * terrainUniforms.verticalExaggeration.value + top
  }

  /** Whether a pool holds water in the year shown. */
  private filled({ userData: { years } }: THREE.Object3D) {
    const year = modelUniforms.year.value
    return years[0] <= year && year <= years[1]
  }

  /** How far on from `p`, going `d`, nothing of the model or its ground can be met. */
  clearFrom(p: THREE.Vector3, d: THREE.Vector3) {
    const grow = modelUniforms.grow.value
    const vex = terrainUniforms.verticalExaggeration.value
    return this.ceiling?.clear(p.x, p.y, p.z, d.x, d.y, d.z, grow, vex) ?? 0
  }

  /** The id of the known building drawn at a plane point in `year`, if one is. */
  buildingAt(x: number, y: number, year: number) {
    return this.known?.at(x, y, year) ?? null
  }

  /** Whether a known building is drawn at a plane point in `year`; undefined if it is not in the model. */
  drawnAt(id: string, x: number, y: number, year: number) {
    return this.known?.covers(id, x, y, year)
  }

  /** Whether anything stands over its ground at a point. */
  standsAt(x: number, y: number) {
    return (this.occlusion?.topNear(x, y, 0) ?? 0) > 2
  }

  /**
   * Shows a year: the buildings of that year stand, and the shading of the ones round
   * them is built again for it, a moment after the year stops changing.
   */
  setYear(year: number) {
    this.shadowDirty = true
    modelUniforms.year.value = year
    this.drawYear(year)
    planUniforms.year.value = year
    if (!this.occlusion) return
    clearTimeout(this.occlusionTimer)
    this.occlusionTimer = window.setTimeout(async () => {
      if (await this.occlusion?.build(year)) {
        this.occlusionBuilt = true
        this.onShaded?.()
      }
    }, 150)
  }

  /** Draws of the buildings only the runs that hold what stands in `year` (tiles.ts). */
  private drawYear(year: number) {
    for (const r of this.cityRuns) this.layRuns(r, year)
    this.paintCity()
  }

  /** Has one of the city's tiles draw what stands in it in `year`, from its mesh at its `level`. */
  private layRuns({ mesh, tile: whole, level, files }: CityRun, year: number) {
    const held = files?.nearest(level)
    if (files && held) {
      mesh.geometry = held.geometry
      files.drawn = held
    }
    const tile = held?.tile ?? (level ? whole.coarser![level - 1] : whole)
    const [start, count] = runIn(tile, year)
    const spans = passingIn(tile, year)
    const g = mesh.geometry
    g.clearGroups()
    mesh.visible = count > 0 || spans.length > 0
    if (!spans.length) {
      g.setDrawRange(start, count)
      return
    }
    g.setDrawRange(tile.start, tile.count)
    if (count) g.addGroup(start, count, 0)
    for (const [at, length] of spans) g.addGroup(at, length, 0)
  }

  /** Gives each tile of the city the lighter of its materials that draws all of it right. */
  private paintCity() {
    if (!this.cityMaterials) return
    const { cut, whole, far } = this.cityMaterials
    const year = modelUniforms.year.value
    for (const r of this.cityRuns) {
      const material =
        !this.cityBuilt || this.painting || !r.inside || cutOffIn(r.tile, year)
          ? cut
          : r.far
            ? far
            : whole
      r.mesh.material = r.mesh.geometry.groups.length ? [material] : material
    }
  }

  /** A sample of each material the first view may miss, for the shader compiler. */
  citySamples(): THREE.Object3D[] {
    const run = this.cityRuns[0]
    if (!run || !this.cityMaterials) return []
    const { whole, far } = this.cityMaterials
    const samples: THREE.Object3D[] = [
      whole,
      far,
      ...this.lit.map((l) => l.material as THREE.Material),
    ].map((m) => {
      const mesh = new THREE.Mesh(run.mesh.geometry, m)
      mesh.position.copy(run.mesh.position)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.frustumCulled = false
      return mesh
    })
    // Zooming in brings these into view for the first time. Their materials
    // need the attributes of their own geometry, including the per-instance ones.
    const near = this.treeTiles.find((t) => t.parts.length)?.parts[0][0]
    for (const source of [
      this.street.children[0],
      this.capitals.children[0],
      near,
      this.treeTiles[0]?.speck,
      this.grass.mesh,
      this.reeds,
    ]) {
      if (!source) continue
      const mesh = source.clone(false)
      mesh.visible = true
      mesh.frustumCulled = false
      samples.push(mesh)
    }
    return samples
  }

  /** From now on each tile is drawn in the lightest of them, their shaders being built. */
  useAll() {
    this.shadowDirty = true
    this.cityBuilt = true
    this.paintCity()
  }

  /**
   * Takes up how far a plane point lies beyond everything on the plan (PlanLayer
   * `beyond`), which says what part of the city fades out at its edge.
   */
  setBeyond(beyond: (x: number, y: number) => number) {
    if (!this.cityMaterials) return
    this.shadowDirty = true
    const [ox, oy] = this.origin
    // The distance from something convex is greatest at a corner.
    for (const r of this.cityRuns) {
      const { min, max } = r.tile
      r.inside = [min[0], max[0]].every((x) =>
        [min[1], max[1]].every((y) => beyond(x + ox, y + oy) < FADES_FROM_M - REACH_STEP_M),
      )
    }
    this.paintCity()
  }

  /**
   * Lets go of the buildings' vertex data once it is on the GPU, which `paint` has
   * just put it on: a quarter of a gigabyte the page would otherwise hold for nothing,
   * since nothing reads it back. What is not on the GPU yet is kept.
   */
  private release(renderer: THREE.WebGPURenderer) {
    const g = this.buildings
    if (!g) return
    const backend = renderer.backend as unknown as { has(o: object): boolean }
    for (const a of [...Object.values(g.attributes), g.index]) {
      // `count` stays as it was: three draws by it, not by the array's length. (The
      // array is typed read-only, but three reassigns it itself when it pads one.)
      if (a && a.array.length > 0 && backend.has(a))
        (a as { array: THREE.TypedArray }).array = a.array.slice(0, 0)
    }
  }

  /**
   * Fits the sun's shadow to what the camera sees round `target` (plane metres), so
   * its texels stay near a metre however close the view; called per frame while the
   * model shows. False if they are left as they were for now, `moving`, and are to be drawn
   * again once the camera rests.
   */
  fit(target: THREE.Vector3, viewM: number, mpp: number, moving = false) {
    this.grass.follow(target.x, target.y, mpp)
    this.viewM.value = viewM
    const half = Math.min(3200, Math.max(250, viewM * 0.75))
    // Beyond the full shadow extent, zoom changes the haze but leaves the sun
    // fixed. The buildings, fields and streets each have their own growth range.
    const v = this.shadowView
    const stable =
      modelUniforms.grow.value === 1 &&
      fieldUniforms.reveal.value === 1 &&
      modelUniforms.street.value === 0
    const scale = stable ? -1 : mpp
    if (
      !this.shadowDirty &&
      v.x === target.x &&
      v.y === target.y &&
      v.z === half &&
      v.w === scale
    )
      return true
    // As the camera moves, the shadows are drawn again every few frames: they lie on the
    // ground, so between two of them they move with it, and the map of them reaches far
    // enough past the view for what comes into it meanwhile. The sun stays as they were
    // drawn from, or they would be looked up out of place.
    if (moving && !this.shadowDirty && ++this.shadowAge < SHADOW_FRAMES) return false
    this.shadowAge = 0
    sun.shadow.needsUpdate = true
    this.shadowDirty = false
    v.set(target.x, target.y, half, scale)
    const cam = sun.shadow.camera
    cam.left = cam.bottom = -half
    cam.right = cam.top = half
    cam.near = 10
    cam.far = 8000
    cam.updateProjectionMatrix()
    // As far as a few of its texels, so a doorstep keeps its shadow close in.
    sun.shadow.normalBias = Math.min(0.6, half / 1000)
    // Moved by whole texels only, across the sun's rays: by less, every shadow's edge
    // would crawl as the map is dragged.
    const texel = (2 * half) / sun.shadow.mapSize.x
    sun.shadow.radius = Math.max(SOFT_TEXELS, SOFT_M / texel)
    // The depth a surface is let off by, or its own soft edge would speckle it: as far as
    // that edge reaches, in metres, and no more, since a shadow starts that far from the
    // foot of what casts it.
    sun.shadow.bias =
      -Math.min(SHADOW_OFF.most, sun.shadow.radius * texel * SHADOW_OFF.soft) /
      (cam.far - cam.near)
    const across = this.sunAcross.crossVectors(cam.up, SUN).normalize()
    const along = this.sunAlong.crossVectors(SUN, across)
    const at = sun.target.position.set(target.x, target.y, 0)
    for (const axis of [across, along]) {
      const d = at.dot(axis)
      at.addScaledVector(axis, Math.round(d / texel) * texel - d)
    }
    sun.position.copy(at).addScaledVector(SUN, 3000)
    sun.target.updateMatrixWorld()
    return true
  }

  dispose() {
    clearTimeout(this.occlusionTimer)
    this.portrait?.dispose()
    this.district?.dispose()
    this.occlusion?.dispose()
  }

  /**
   * Draws the model's meshes only while some of it is in `camera`'s view. It stands
   * whenever the map is zoomed in far enough (`update`), anywhere: zoomed in over
   * Athens it would otherwise be drawn, and its shadows cast, out of sight.
   */
  cull(camera: THREE.PerspectiveCamera, heightPx: number, moving = false) {
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.viewProjection)
    const seen = this.frustum.intersectsBox(this.box)
    if (this.city.visible !== seen) this.shadowDirty = true
    for (const c of this.group.children)
      if (
        (c as THREE.Mesh).isMesh ||
        c === this.city ||
        c === this.trees ||
        c === this.capitals
      )
        c.visible = seen && (!this.pools.includes(c as THREE.Mesh) || this.filled(c))
    // Metres a pixel covers, a metre from the eye.
    const scale = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, heightPx)
    if (!seen) return
    this.levelTiles(camera.position, scale)
    // From further out the sedge painted on the banks stands for them.
    if (this.reeds) this.reeds.visible = camera.position.z * scale < REEDS_M_PX
    const eye = camera.position
    // What is off to the side is seen aslant, where a pixel covers a little less than its
    // depth says: at most this share of it, in the picture's corners.
    const halfTan = Math.tan((camera.fov * Math.PI) / 360)
    const aslant = 1 / Math.hypot(1, halfTan, halfTan * camera.aspect)
    const pxAt1 = (scale / planUniforms.pixelRatio.value) * aslant
    const ahead = camera.getWorldDirection(this.ahead)
    let changed = false
    let relit = false
    for (const r of this.cityRuns) {
      const { mesh } = r
      const { center } = mesh.geometry.boundingSphere!
      const pxM = depthOf(r, eye, ahead) * pxAt1
      const far = pxM > FAR_PX_M
      if (far !== r.far) [r.far, changed] = [far, true]
      const level = this.levelOf(r, pxM * (moving ? CELL_PX.moving : CELL_PX.rest))
      const { files } = r
      if (files) {
        const box = this.tileBox.copy(mesh.geometry.boundingBox!).translate(mesh.position)
        files.wants = this.frustum.intersectsBox(box) ? level : null
        files.away = box.distanceToPoint(eye)
        if (files.wants !== null && files.drawn) files.drawn.used = performance.now()
      }
      if (level !== r.level || (files && files.nearest(level) !== files.drawn)) {
        r.level = level
        this.layRuns(r, modelUniforms.year.value)
        changed = true
        if (files) [this.shadowDirty, relit] = [true, true]
      }
      const away = Math.hypot(
        center.x + mesh.position.x - eye.x,
        center.y + mesh.position.y - eye.y,
        center.z - eye.z,
      )
      mesh.renderOrder = BEFORE_GROUND - 1 / (1 + away / 1000)
    }
    if (changed) this.paintCity()
    if (relit && this.litOver) this.lightDistrict()
    this.district?.fetch()
  }

  /**
   * Which of a tile's meshes to draw it from: the coarsest whose cells are within `most`
   * metres. The whole of it under a lit building,
   * which is marked on the frame by its own triangles where they meet the city's.
   */
  private levelOf({ tile, level }: CityRun, most: number) {
    const lit = this.litOver
    if (
      lit &&
      tile.min[0] <= lit[2] &&
      tile.max[0] >= lit[0] &&
      tile.min[1] <= lit[3] &&
      tile.max[1] >= lit[1]
    )
      return 0
    let to = 0
    // A little past where it would change for it to change back, so none flickers between two.
    while (to < CELLS_M.length && CELLS_M[to] <= most * (to < level ? 1.1 : 1)) to++
    return to
  }

  /** Called per frame with the scale; true while the city is rising or sinking. */
  update(mpp: number) {
    // The country's fields come in after it has risen, with its trees (fields.ts).
    fieldUniforms.reveal.value = fieldsRevealAt(mpp)
    if (!this.loaded) return false
    const [flat, full] = MODEL_MPP
    const t = Math.min(1, Math.max(0, (flat - mpp) / (flat - full)))
    const grow = t * t * (3 - 2 * t)
    const changed = grow !== modelUniforms.grow.value || this.occlusionBuilt
    this.occlusionBuilt = false
    modelUniforms.grow.value = grow
    this.group.visible = grow > 0.001
    if (!this.group.visible) {
      this.shadowDirty = true
      sun.shadow.needsUpdate = false
    }
    const [none, whole] = STREET_MPP
    modelUniforms.street.value = Math.min(1, Math.max(0, (none - mpp) / (none - whole)))
    this.street.visible = modelUniforms.street.value > 0
    planUniforms.under.value = 1 - 0.9 * modelUniforms.street.value
    return changed
  }
}

type F = THREE.Node<'float'>
type V3 = THREE.Node<'vec3'>

const { fineness } = planUniforms
const fwidth = (v: F) => acrossPixel(v).mul(fineness)

/** 1 inside [a, b], 0 outside, with edges a pixel `px` soft. */
function band(v: F, a: F | number, b: F | number, px: F) {
  const [lo, hi] = [
    typeof a === 'number' ? float(a) : a,
    typeof b === 'number' ? float(b) : b,
  ]
  return smoothstep(lo.sub(px), lo.add(px), v).mul(
    float(1).sub(smoothstep(hi.sub(px), hi.add(px), v)),
  )
}

/**
 * What `f` works out where `on`, and `off` everywhere else, without working it out there:
 * for what has faded away to `off`, or is hidden, over much of the picture.
 */
function shownWhere(on: THREE.Node<'bool'>, off: V3, f: () => V3): V3 {
  return Fn(() => {
    const v = off.toVar()
    If(on, () => v.assign(f()))
    return v
  })() as unknown as V3
}

/**
 * One, more or less `f`, by how far it is drawn (`shown`): worked out only on the faces
 * it is `on`, and only where it shows, since noise is most of what a wall costs.
 */
function noiseWhere(on: THREE.Node<'bool'>, shown: F, f: () => F): F {
  return Fn(() => {
    const v = float(1).toVar()
    If(on.and(shown.greaterThan(0.01)), () => {
      v.addAssign(f().mul(shown))
    })
    return v
  })() as unknown as F
}

/** The way `v`, painted on a face, grows across it: its gradient in the camera's space. */
function gradientOf(v: F): V3 {
  const [dx, dy] = [dFdx(positionView), dFdy(positionView)]
  const n = faceNormal
  const [a, b] = [cross(dy, n), cross(n, dx)]
  const det = dot(dx, a)
  const safe = select(det.abs().lessThan(1e-9), float(1e-9), det)
  return a
    .mul(dFdx(v))
    .add(b.mul(dFdy(v)))
    .div(safe)
}

/** The face's own flat normal, towards the eye, in the camera's space. */
const faceNormal = cross(dFdx(positionView), dFdy(positionView))
  .normalize()
  .mul(sign(dot(cross(dFdx(positionView), dFdy(positionView)), positionView)).negate())

/**
 * An opening cut into a wall, seen into from where the eye is: from `x`, `z` on the
 * wall's face, inside `x0`–`x1` by `z0`–`z1`, the line of sight goes in `into` metres
 * of `x` and `z` for each metre deep, and meets the back, `deep` metres in, or a side,
 * the foot or the head first. `far` is how deep it is met, 0–1; `back`, `foot` and
 * `head` which is met.
 */
function recess(x: F, x0: F, x1: F, z: F, z0: F, z1: F, deep: number, into: [F, F]) {
  const [ix, iz] = into
  const side = select(ix.greaterThan(0), x1.sub(x), x0.sub(x)).div(
    select(ix.abs().lessThan(1e-4), float(1e-4), ix),
  )
  const flat = select(iz.greaterThan(0), z1.sub(z), z0.sub(z)).div(
    select(iz.abs().lessThan(1e-4), float(1e-4), iz),
  )
  const met = min(min(side.abs(), flat.abs()), deep)
  const back = step(deep, met)
  const level = step(flat.abs(), side.abs()).mul(float(1).sub(back))
  return {
    far: met.div(deep),
    back,
    foot: level.mul(step(iz, 0)),
    head: level.mul(step(0, iz)),
    // How far in it is met, metres, and where across and up.
    met,
    x: x.add(ix.mul(met)),
    z: z.add(iz.mul(met)),
  }
}

/**
 * Jars standing in a row on a line at height 0: `x` along it and `z` over it, each in
 * its own `cell` metres, up to `high`; some places are empty. `on` is where there is
 * one, `tone` its clay, turned to the light.
 */
function jars(x: F, z: F, cell: number, high: number, seed: F) {
  const n = floor(x.div(cell))
  const own = hash(n.add(seed.mul(17)).add(400))
  const h = own.mul(0.35).add(0.65).mul(high)
  // Narrow at the foot, broad at the shoulder, with a neck.
  const v = z.div(h)
  const w = mix(
    float(0.27).add(smoothstep(0, 0.55, v).mul(0.17)),
    float(0.17),
    smoothstep(0.7, 0.86, v),
  ).mul(cell)
  const off = x.sub(n.add(0.5).mul(cell)).div(w)
  return {
    on: step(off.abs(), 1)
      .mul(step(0, z))
      .mul(step(z, h))
      .mul(step(0.22, fract(own.mul(37)))),
    tone: vec3(0.8, 0.58, 0.45)
      .mul(fract(own.mul(91)).mul(0.35).add(0.75))
      .mul(float(1).sub(off.mul(off).mul(0.45))),
  }
}

/**
 * Inside a shop, where the line of sight meets it (`room`): the wall's thickness and a
 * threshold; a floor of mortar in the light of the street; plastered walls with a
 * darker dado; at the back a doorway to the room behind, as in Mau's plan of a shop,
 * and beside it jars on the floor and shelves of them, which run along the side walls
 * too. `n` is the shop's own number, `s0`–`s1` its opening, `into` the line of sight.
 * What a shop holds, and which, is illustrative. Finer than a few pixels it fades.
 */
function shopPaint(
  room: ReturnType<typeof recess>,
  n: F,
  [x, z]: [F, F],
  [s0, s1]: [F, F],
  into: [F, F],
  px: F,
) {
  const shown = float(1).sub(smoothstep(0.05, 0.14, px))
  const flat = room.foot.add(room.head)
  const side = float(1).sub(flat).sub(room.back)
  const reveal = step(room.met, WALL_M)
  // The light of the street falls off inward; the ceiling has least of it.
  const light = mix(float(0.95), float(0.42), smoothstep(0, 1, room.far))
    .mul(mix(float(1), float(0.45), room.head))
    .mul(mix(float(1), float(0.8), side))
  const red = step(0.5, hash(n.add(51)))
  const dado = mix(vec3(0.84, 0.76, 0.66), vec3(0.82, 0.58, 0.48), red)
  const walls = mix(vec3(1, 0.97, 0.92), dado, step(room.z, 1).mul(shown))
  const floorCol = mix(vec3(0.86, 0.81, 0.74), vec3(1.05, 1.03, 0.98), reveal)
  const col = mix(mix(walls, vec3(0.98), reveal), floorCol, room.foot).toVar()
  col.assign(mix(col, vec3(0.55, 0.42, 0.32), room.head))

  // The doorway, to one side of the back wall; the shelves on the rest of it.
  const wide = s1.sub(s0)
  const left = step(0.5, hash(n.add(77))) // 1: the shelves to the left, the doorway to the right
  const from = mix(room.x.sub(s0), s1.sub(room.x), left)
  const door = band(from, float(0.3), float(1.1), px).mul(step(room.z, 1.95)).mul(room.back)
  const frame = band(from, float(0.2), float(1.2), px)
    .mul(step(room.z, 2.05))
    .mul(room.back)
  col.assign(mix(col, vec3(0.5, 0.37, 0.27), frame.mul(shown)))
  col.assign(mix(col, vec3(0.27, 0.235, 0.21), door))
  const stocked = step(0.25, hash(n.add(93)))
  const beside = room.back.mul(step(1.35, from))
  const onRight = step(0, into[0])
  const along = side
    .mul(step(0.7, room.met))
    .mul(left.sub(float(1).sub(onRight)).abs().oneMinus())
  const run = mix(room.x, room.met, side)
  const over = room.z.sub(1.05)
  const shelf = floor(over.div(0.5))
  const onShelf = over.sub(shelf.mul(0.5))
  const wall = beside.add(along).mul(stocked).mul(shown).mul(step(-0.06, over))
  const pots = jars(run, onShelf, 0.24, 0.36, n.add(shelf.mul(5)))
  col.assign(
    mix(col, pots.tone, pots.on.mul(wall).mul(step(shelf, 1.5)).mul(step(0, shelf))),
  )
  col.assign(
    mix(col, vec3(0.6, 0.44, 0.31), step(0.44, onShelf).mul(wall).mul(step(shelf, 0.5))),
  )
  const lit = col.mul(light).toVar()

  // Large jars standing on the floor before the back wall, beside the doorway.
  const [ax, az] = [x.add(into[0].mul(STOCK_M)), z.add(into[1].mul(STOCK_M))]
  const aside = mix(ax.sub(s0), s1.sub(ax), left)
  const big = jars(ax, az.sub(0.15), 0.56, 0.72, n.add(9))
  const row = big.on
    .mul(step(STOCK_M, room.met))
    .mul(step(1.25, aside))
    .mul(step(aside, wide.sub(0.1)))
    .mul(step(hash(n.add(31)), 0.7))
    .mul(shown)
  lit.assign(mix(lit, big.tone.mul(0.62), row))
  return lit
}

/** How deep the openings are, metres: a wall's thickness, and what is seen of a shop. */
const REVEAL_M = 0.32
const SHOP_M = 2.9
/** A shop's wall's thickness, and how far in its large jars stand. */
const WALL_M = 0.4
const STOCK_M = 2.4

/** The share of the fronts with shops whose piers are of squared stone: a guess. */
const STONE_PIERS = 0.4

/** The rough coat of lime and sand under stucco, bared where its finish has gone: a share of the wall's colour. */
const ROUGH_COAT = [0.88, 0.87, 0.86] as const

/** The metres a pixel covers as the stones of a rubble wall fade out. */
const RUBBLE_FADES: [number, number] = [0.05, 0.16]

/**
 * A wall of small irregular stones set in mortar ("opus incertum", Vitruvius 2.8.1), as a
 * share of its colour: stones a hand or so across, each its own shade and lit on its
 * crown, with the mortar sunk between them. `at` is metres along and up the wall. Fades to
 * its average as the stones get too fine to draw.
 */
function rubblePaint(at: THREE.Node<'vec2'>, px: F): V3 {
  return shownWhere(px.lessThan(RUBBLE_FADES[1]), vec3(1), () => rubbleStones(at, px))
}
function rubbleStones(at: THREE.Node<'vec2'>, px: F): V3 {
  const p = vec2(at.x.mul(5.2), at.y.mul(6.6))
  const cell = floor(p).toVar()
  const f = fract(p).toVar()
  const nearest = float(8).toVar()
  const second = float(8).toVar()
  const which = float(0).toVar()
  // A loop of the shader's own, not one written out nine times over: the longer a shader
  // is the slower it draws, even where it skips most of it.
  Loop(9, ({ i }) => {
    const n = float(i)
    const di = floor(n.div(3).add(0.01)).sub(1).toVar()
    const dj = n.sub(di.add(1).mul(3)).sub(1).toVar()
    const own = cell.x.add(di).mul(57).add(cell.y.add(dj).mul(131)).abs().toVar()
    const off = vec2(hash(own), hash(own.add(7919)))
      .mul(0.76)
      .add(vec2(di.add(0.12), dj.add(0.12)))
      .sub(f)
    const d = off.length().toVar()
    second.assign(second.min(nearest.max(d)))
    which.assign(select(d.lessThan(nearest), own, which))
    nearest.assign(nearest.min(d))
  })
  const fine = float(1).sub(smoothstep(...RUBBLE_FADES, px))
  const soft = px.mul(3)
  const joint = float(1).sub(smoothstep(0.03, soft.add(0.15), second.sub(nearest)))
  const shade = hash(which.add(31)).sub(0.5).mul(0.26)
  const warm = hash(which.add(67)).sub(0.5).mul(0.07)
  const crown = float(0.4).sub(nearest).mul(0.16)
  const stone = vec3(warm, 0, warm.negate()).add(shade.add(crown).add(1.04))
  return mix(vec3(1), mix(stone, vec3(0.76, 0.75, 0.73), joint), fine)
}

/** No splash of the street reaches higher up a wall than this, metres (`wallPaint`). */
const SPLASH_TOP_M = 1.2

/**
 * The walls of the generated houses, painted on (`SKIN`), after the street fronts of
 * Pompeii and Herculaneum (Wallace-Hadrill 1994; Ellis 2018; DESIGN.md §7.7): on the
 * street front a ground floor of shops, each a single room open to the street across
 * most of its width (the flats'), or a house's door with shops either side of it;
 * small windows on the floors above, few on a house's front, which looked in on its
 * atrium; a darker dado of plaster along the foot of the wall; and the shade of the
 * eaves along the top. Close in, each opening has its depth (`recess`), and the
 * wall its finish (finish.ts) and its weather: mottled, streaked under the eaves,
 * splashed at its foot.
 * Illustrative, not of any known building: where the doors and windows fall is
 * generated. Returns what the wall's colour is multiplied by, and fades to its
 * average as the pattern gets too fine to draw.
 */
function wallPaint(
  surface: F,
  kind: F,
  seed: F,
  along: F,
  len: F,
  top: F,
  up: F,
  far: boolean,
): V3 {
  const px = max(fwidth(along), fwidth(up)).max(0.02)
  // The whole number the seed was made from (buildModel.ts), rounded, so that a pixel's
  // error never changes it, and street.ts `frontBays` finds the same shops.
  const id = floor(seed.mul(900).add(0.5))
  // The dado, a warmer, darker plaster to about a metre; now and then painted red.
  const red = step(0.6, hash(id.add(3)))
  const dadoCol = mix(vec3(0.92, 0.9, 0.87), vec3(0.93, 0.76, 0.68), red)
  const dado = float(1).sub(smoothstep(float(0.95).sub(px), float(0.95).add(px), up))
  // The shade under the eaves, only below them (not on a gable).
  const eaves = smoothstep(top.sub(0.9), top.sub(0.05), up).mul(step(up, top.add(0.05)))
  const shade = mix(float(1), float(0.8), eaves)
  const flats = step(kind, 0.5)
  const store = step(1.5, kind).mul(step(kind, 2.5))
  const country = step(2.5, kind).mul(step(kind, 3.5))
  // Its finish, the same draw as `finishOf`; a house round a court is always stuccoed.
  const lots = flats.add(country).add(step(5.5, kind).mul(step(kind, 6.5)))
  const finish = hash(id.add(FINISH_SALT))
  const upTo = (to: number) => step(finish, to)
  const rubble = lots.mul(upTo(FINISH_TO.rubble)).add(store)
  // What is left of it all once `broad` and `detail`, below, are nothing.
  if (far)
    return mix(vec3(1), dadoCol, dado.mul(0.5).mul(float(1).sub(rubble)))
      .mul(shade)
      .mul(0.95)
  // Each drawn while it is a few pixels across: windows close in, shops further out.
  const detail = float(1).sub(smoothstep(0.12, 0.45, px))
  const broad = float(1).sub(smoothstep(0.4, 1.2, px))
  // How far along and up the wall the line of sight moves for each metre in.
  const sight = positionView.normalize()
  const inward = dot(sight, faceNormal).negate().max(0.05)
  const into: [F, F] = [
    dot(sight, gradientOf(along)).div(inward),
    dot(sight, gradientOf(up)).div(inward),
  ]
  const front = step(0.5, surface).mul(step(surface, 1.5))
  const house = step(0.5, kind).mul(step(kind, 1.5))
  const inside = band(along, 0.5, len.sub(0.5), px)
  // Shops: bays of 3–4 m along the front, most of them open.
  const bayW = len.div(max(float(1), floor(len.div(seed.mul(0.9).add(3.2)))))
  const bay = floor(along.div(bayW))
  const inBay = along.sub(bay.mul(bayW))
  const open = step(0.25, hash(id.add(bay.mul(7)).add(1)))
  const [s0, s1, sz0, sz1] = [float(0.45), bayW.sub(0.45), float(0.15), float(2.7)]
  const shop = band(inBay, s0, s1, px)
    .mul(band(up, sz0, sz1, px))
    .mul(open)
  // Between the shops, a street door to the stairs of the floors above (Livy 39.14).
  const mid = bayW.mul(0.5)
  const stair = band(inBay, mid.sub(0.45), mid.add(0.45), px)
    .mul(band(up, 0.15, 2.3, px))
    .mul(float(1).sub(open))
  // A house's door in the middle of its front, with shops either side of a wide front.
  const door = band(along, len.mul(0.5).sub(0.75), len.mul(0.5).add(0.75), px).mul(
    band(up, 0, 2.9, px),
  )
  // Whole ones only, clear of the door, as `frontBays` has them.
  const clear = bay.add(0.5).mul(bayW).sub(len.mul(0.5)).abs().sub(bayW.mul(0.5))
  const houseShops = shop.mul(step(12, len)).mul(step(DOOR_CLEAR_M, clear))
  // A warehouse's storerooms, a door to each (street.ts `STORE`), and high up over it the slit
  // that gives it light: too small and high to climb in by. Its other walls have fewer.
  const roomW = len.div(max(float(1), floor(len.div(STORE.bay))))
  const room = floor(along.div(roomW))
  const inRoom = along.sub(room.add(0.5).mul(roomW)).abs()
  const gate = float(1)
    .sub(smoothstep(float(STORE.half).sub(px), float(STORE.half).add(px), inRoom))
    .mul(band(up, 0.12, STORE.high, px))
  const lightAt = (z: F) => band(up, z, z.add(0.55), px)
  const slit = float(1)
    .sub(smoothstep(float(0.3).sub(px), float(0.3).add(px), inRoom))
    .mul(max(lightAt(min(top.sub(1.35), float(3.7))), lightAt(top.sub(1.35))))
    .mul(store)
    .mul(max(front, step(0.55, hash(id.add(room.mul(11)).add(surface.mul(5))))))
    .mul(step(0.5, surface).mul(step(surface, 2.5)))
    .mul(detail)
  // A house outside the wall has a plain door towards one end of its front, and a long
  // one a second by the other: the farmhouse on the Monte Forco ridge, 11 m long, had two
  // (Rathbone 2008).
  const end = seed.mul(0.14).add(0.2)
  const leafAt = (share: F) =>
    band(along, len.mul(share).sub(0.6), len.mul(share).add(0.6), px)
  const plain = max(leafAt(end), leafAt(float(1).sub(end)).mul(step(8.5, len)))
  const farmDoor = front
    .mul(country)
    .mul(plain)
    .mul(band(up, 0, 2.05, px))
  const rooms = front.mul(
    flats.mul(shop).mul(step(SHOP_FRONT_M, len)).add(house.mul(houseShops)),
  )
  const doors = front
    .mul(flats.mul(stair).add(house.mul(door)).add(store.mul(gate)))
    .add(farmDoor)
  const roomShade = Fn(() => {
    const v = vec3(0.45).toVar()
    If(rooms.greaterThan(0.01), () => {
      const room = recess(inBay, s0, s1, up, sz0, sz1, SHOP_M, into)
      v.assign(shopPaint(room, id.add(bay.mul(23)), [inBay, up], [s0, s1], into, px))
    })
    return v
  })() as unknown as V3
  // Windows: storeys over the tall ground floor (city.ts), one every 2.4–3 m.
  // Outside the wall the rooms on the ground have them too, small and high up.
  const sz = up.sub(country.greaterThan(0.5).select(float(0.35), float(3.8)))
  const storey = floor(sz.div(3))
  const inStorey = sz.sub(storey.mul(3))
  const winW = seed.mul(0.6).add(2.4)
  const col = floor(along.div(winW))
  const inCol = along.sub(col.mul(winW))
  const keep = select(
    front.greaterThan(0.5),
    select(house.greaterThan(0.5), float(0.8), float(0.3)),
    float(0.65),
  )
  const half = country.greaterThan(0.5).select(float(0.27), float(0.38))
  const [w0, w1] = [winW.mul(0.5).sub(half), winW.mul(0.5).add(half)]
  const [wz0, wz1] = [
    country.greaterThan(0.5).select(float(1.35), float(0.95)),
    select(
      store.add(country).greaterThan(0.5),
      float(1.5).add(country.mul(0.4)),
      float(2.0),
    ),
  ]
  const win = band(inCol, w0, w1, px)
    .mul(band(inStorey, wz0, wz1, px))
    .mul(step(0, sz))
    .mul(step(up, top.sub(0.7)))
    // A bath's rooms have only the chinks built into them (bath.ts).
    .mul(float(1).sub(step(3.5, kind).mul(step(kind, 4.5))))
    .mul(float(1).sub(store))
    .mul(float(1).sub(front.mul(country).mul(plain).mul(step(up, 3))))
    .mul(step(keep, hash(id.add(col.mul(13)).add(storey.mul(101)).add(surface.mul(7)))))
    .mul(detail)
  // Some closed by wooden shutters, as windows ordinarily were (Mau 1902, on
  // walls, floors and windows): two leaves of upright boards.
  const closed = step(
    0.6,
    hash(id.add(col.mul(29)).add(storey.mul(211)).add(surface.mul(17)).add(5)),
  )
  const isWindow = win.mul(inside).greaterThan(0).toVar()
  const glazed = () => {
    const reveal = recess(inCol, w0, w1, inStorey, wz0, wz1, REVEAL_M, into)
    const seenX = inCol.add(into[0].mul(reveal.far).mul(REVEAL_M)).sub(w0)
    const joint = float(1)
      .sub(
        smoothstep(0.012, float(0.02).add(px.mul(0.5)), fract(seenX.div(0.19)).mul(0.19)),
      )
      .mul(float(1).sub(smoothstep(0.02, 0.08, px)))
    const boards = vec3(0.5, 0.38, 0.28).mul(mix(float(1), float(0.55), joint))
    return mix(
      // The wall's thickness: its sill in the light, its head in the shade.
      vec3(float(0.72).add(reveal.foot.mul(0.25)).sub(reveal.head.mul(0.27))),
      mix(vec3(0.14, 0.13, 0.13), boards, closed),
      reveal.back,
    )
  }
  const pane = shownWhere(isWindow, vec3(0), glazed)
  // Its weather: broad patches, fine ones, streaks run down from the eaves, and the
  // splash of the street along its foot.
  const at = vec2(along.add(id.mul(3.7)), up.add(id.mul(1.3)))
  const weather = noiseWhere(
    surface.greaterThan(0.5).and(surface.lessThan(2.5)),
    broad,
    () => {
      const v = mx_noise_float(at.mul(0.55)).mul(0.07).toVar()
      // Each only where it is not nothing.
      If(detail.greaterThan(0), () => {
        v.addAssign(mx_noise_float(at.mul(3.1)).mul(0.045).mul(detail))
      })
      If(up.greaterThan(top.sub(4.5)).and(up.lessThanEqual(top.add(0.05))), () => {
        v.subAssign(
          smoothstep(0.05, 0.6, mx_noise_float(vec2(at.x.mul(2.3), at.y.mul(0.22))))
            .mul(smoothstep(top.sub(4.5), top.sub(0.4), up))
            .mul(0.13),
        )
      })
      If(up.lessThan(SPLASH_TOP_M), () => {
        v.subAssign(
          float(1)
            .sub(smoothstep(0.05, mx_noise_float(at.mul(1.4)).mul(0.35).add(0.75), up))
            .mul(0.1),
        )
      })
      return v
    },
  )
  const worn = lots.mul(upTo(FINISH_TO.worn)).mul(float(1).sub(upTo(FINISH_TO.rubble)))
  // What shows of it: the wall's paint, and in w how much of it is bare stone, which
  // takes neither the plaster's colour nor its dado.
  const face = Fn(() => {
    const v = vec4(1, 1, 1, 0).toVar()
    const wall = surface.greaterThan(0.5).and(surface.lessThan(2.5))
    If(wall.and(broad.greaterThan(0.01)), () => {
      // Its own, ahead of the branches: first worked out in one, it is lost to the others.
      const at = vec2(along.add(id.mul(3.7)), up.add(id.mul(1.3))).toVar()
      // Drawn while a patch is many pixels across: smaller, it would be a stain.
      const near = float(1)
        .sub(smoothstep(0.08, 0.24, px))
        .toVar()
      const isRubble = rubble.greaterThan(0.5).toVar()
      const isWorn = worn.greaterThan(0.5).and(near.greaterThan(0.01)).toVar()
      const stones = shownWhere(isRubble.or(isWorn), vec3(1), () =>
        rubblePaint(at, px),
      ).toVar()
      If(isRubble, () => {
        const beds = mx_noise_float(vec2(at.x.mul(0.5), at.y.mul(2.1)))
        v.assign(vec4(stones.mul(beds.mul(0.09).add(1)).mul(broad), 1))
        v.xyz.addAssign(float(1).sub(broad))
      })
      If(isWorn, () => {
        // How far gone the stucco is: most at the wall's foot, where the damp rises, at its
        // corners and under its eaves; elsewhere seldom, in one broad piece.
        const goneAt = (z: F) => {
          const q = vec2(at.x, at.y.add(z))
          const h = up.add(z)
          return mx_noise_float(q.mul(0.42))
            .add(mx_noise_float(q.mul(2.3)).mul(0.13))
            .add(mx_noise_float(q.mul(7.5)).mul(0.05))
            .add(
              float(1)
                .sub(smoothstep(0.2, 2.6, h))
                .mul(0.42),
            )
            .add(
              float(1)
                .sub(smoothstep(0, 1.5, along.min(len.sub(along))))
                .mul(0.2),
            )
            .add(smoothstep(top.sub(1.3), top, h).mul(0.14))
        }
        const soft = px.mul(0.45).add(0.006)
        const past = (gone: F, to: number) =>
          smoothstep(float(to).sub(soft), float(to).add(soft), gone)
        const gone = goneAt(float(0))
        // The finishing coat goes first, and the rough one under it farther in.
        const [coat, bare] = [past(gone, 0.52), past(gone, 0.58)]
        const base = attribute('colour', 'vec4').xyz
        const rough = vec3(...ROUGH_COAT)
        const stone = rgbOf(C.rubble[1]).div(base).mul(stones)
        // The coats stand out from the stone, and shade it under their upper edge.
        const lip = float(0).toVar()
        If(px.lessThan(0.09).and(bare.greaterThan(0)), () => {
          lip.assign(
            bare
              .mul(float(1).sub(past(goneAt(float(0.07)), 0.58)))
              .mul(float(1).sub(smoothstep(0.03, 0.09, px))),
          )
        })
        const under = mix(rough, stone.mul(float(1).sub(lip.mul(0.42))), bare)
        v.assign(vec4(under, coat.mul(near)))
      })
    })
    return v
  })() as unknown as THREE.Node<'vec4'>
  // The piers between the shops, squared stone on some fronts ("piers of stone",
  // Vitruvius 2.8.17): a block about half a metre high to each course.
  const piers = front
    .mul(flats)
    .mul(step(SHOP_FRONT_M, len))
    .mul(step(hash(id.add(FINISH_SALT + 1)), STONE_PIERS))
    .mul(float(1).sub(band(inBay, s0, s1, px)))
    .mul(band(up, 0, 2.95, px))
    .mul(broad)
  const course = fract(up.div(0.49)).mul(0.49)
  const bed = float(1)
    .sub(smoothstep(0.012, float(0.03).add(px), course))
    .mul(detail)
  const pier = vec3(0.86, 0.82, 0.74).mul(float(1).sub(bed.mul(0.3)))
  const coat = mix(vec3(1), dadoCol, dado.mul(mix(0.5, 1, broad)).mul(float(1).sub(rubble)))
  // A worn wall's stucco is dull as its rough coat where it is whole (`face`, w 0); where
  // it is gone the stone shows instead.
  const stuccoed = coat.mul(mix(face.xyz, vec3(1), step(1e-4, face.w)))
  const plaster = mix(mix(stuccoed, face.xyz, face.w), pier, piers)
    .mul(weather)
    .mul(shade)
    .mul(mix(float(0.95), float(1), broad))
  const leaf = vec3(0.3, 0.22, 0.17)
  // A storeroom's leaves are plain oak, the boards showing, and a few stand open on the dark.
  const ajar = step(0.82, hash(id.add(room.mul(19)).add(surface)))
  const board = fract(inRoom.div(0.25)).sub(0.5).abs()
  const oak = float(1.75).sub(smoothstep(0.38, 0.5, board).mul(0.7).mul(detail))
  const boarded = mix(
    float(1),
    mix(oak, float(0.55), max(ajar, step(STORE.high, up))),
    store.mul(front),
  )
  return mix(
    mix(
      mix(plaster, roomShade, rooms.mul(broad).mul(inside)),
      leaf.mul(boarded),
      max(doors.mul(broad), slit).mul(inside),
    ),
    pane,
    win.mul(inside),
  )
}

/**
 * The tiled roofs, painted on — Rome was roofed with tiles, not shingles, from the war
 * with Pyrrhus (Pliny, Natural History 16.36): the rows of round cover tiles over the
 * joints of the flat ones, running down the slope about half a metre apart, each
 * turned to the light as it is round (`roofRelief`), the foot of each course of tiles
 * a thin shadow on the next; tiles lighter or darker one by one, as a roof is patched,
 * and weathered in broader stains; the ridge tiles along the top and the shade of the
 * eaves' edge. The spacing is illustrative (flat tiles vary, roughly 0.3–0.5 m wide).
 * Each pixel has the mean of the rows it covers (`rowsMean`), so that they soften into
 * the plain roof's own shade as they get too fine to draw, with no stripes of a pixel's
 * making and no change in how light the roof is.
 */
const ROW_M = 0.48
/** How much of a row its cover tile takes. */
const COVER = 0.36
/** How far the shade of a cover tile reaches over the flat one beside it, in rows. */
const GUTTER = 0.16
/** How dark that shade is. */
const GUTTER_SHADE = 0.35
/** What a roof keeps of its light over its round tiles, turned from it either way. */
const ROUND_LIGHT = 0.95

/** The metres a pixel covers at this point on a surface square to the eye. */
const squarePx = positionView.z
  .abs()
  .mul(length(dFdx(positionView.xy.div(positionView.z))))
  .mul(fineness)

/**
 * The metres of `v`, painted on a face, that a pixel covers, however the face is turned
 * on the screen. Never much less than on one square to the eye, so that roofs side by
 * side come into their tiles together, whichever way each slopes.
 */
const pxOf = (v: F) =>
  length(vec2(dFdx(v), dFdy(v)))
    .mul(fineness)
    .max(squarePx.mul(1.25))
    .max(0.004)

/**
 * The mean, over the `wide` rows about `x`, of something that repeats each row, from its
 * integral `sum` from the first row's start.
 */
const rowsMean = (sum: (x: F) => F, x: F, wide: F) =>
  sum(x.add(wide.mul(0.5)))
    .sub(sum(x.sub(wide.mul(0.5))))
    .div(wide)
/** How many rows a pixel's mean is taken over: half as wide again as it, against moiré. */
const rowsWide = (across: F) => pxOf(across).mul(1.5 / ROW_M)

/** `rowsMean`'s sum of the gutter's shade: a ramp from the cover tile at either side. */
function gutterSum(x: F): F {
  const ramp = (d: F) => d.sub(d.mul(d).div(2 * GUTTER))
  const flat = fract(x).sub(COVER).max(0)
  return floor(x)
    .mul(GUTTER)
    .add(ramp(flat.min(GUTTER)))
    .add(GUTTER / 2)
    .sub(
      ramp(
        float(1 - COVER)
          .sub(flat)
          .min(GUTTER),
      ),
    )
}
/** Its sum of a cover tile's tilt, -1 at one side to 1 at the other: none over a row. */
function tiltSum(x: F): F {
  const s = fract(x).div(COVER).min(1).mul(2).sub(1)
  return s
    .mul(s)
    .sub(1)
    .mul(COVER / 4)
}

function roofPaint(surface: F, seed: F, across: F, down: F, run: F, far: boolean) {
  const px = max(pxOf(across), pxOf(down))
  const wide = rowsWide(across)
  // The flat tile in the shade of the cover tiles either side.
  const gutter = rowsMean(gutterSum, across.div(ROW_M), wide)
  const round = mix(float(1), float(ROUND_LIGHT), smoothstep(0.15, 0.9, wide))
  const at = vec2(across.add(seed.mul(71)), down.mul(0.6).add(seed.mul(37)))
  // A great roof, a monument's, in broader stains too, which show from further off.
  const great = noiseWhere(
    surface.greaterThan(2.5).and(surface.lessThan(3.5)).and(run.greaterThan(6)),
    float(1).sub(smoothstep(0.5, 1.8, px)),
    () => mx_noise_float(at.mul(0.12)).mul(0.13),
  )
  // The roof's colour is what it comes to from afar.
  const plain = float(1)
    .sub(gutter.mul(GUTTER_SHADE))
    .mul(round)
    .div((1 - GUTTER * GUTTER_SHADE) * ROUND_LIGHT)
    .mul(great)
  // The rest of it is nothing by then.
  if (far) return plain
  // A tile's own shade, and the foot of its course, are gone before they are a pixel's.
  const tiles = float(1).sub(smoothstep(0.05, 0.17, px))
  const stains = float(1).sub(smoothstep(0.15, 0.6, px))
  const lines = float(1).sub(smoothstep(0.12, 0.5, px))
  const fine = float(1).sub(smoothstep(0.04, 0.14, px))
  const onCover = step(fract(across.div(ROW_M)), COVER)
  // The courses, those of the cover tiles half a tile off the flat ones'.
  const course = down.div(0.45).add(onCover.mul(0.5))
  const foot = smoothstep(float(0.86).sub(px), 0.97, fract(course))
  const cell = floor(across.div(ROW_M))
    .mul(17)
    .add(floor(course).mul(131))
    .add(onCover.mul(53))
    .add(floor(seed.mul(1000)).mul(7919))
  const patch = float(1).add(hash(cell.abs()).sub(0.5).mul(0.2))
  const stain = noiseWhere(
    surface.greaterThan(2.5).and(surface.lessThan(3.5)),
    stains,
    () =>
      mx_noise_float(at.mul(0.35))
        .mul(0.1)
        .add(mx_noise_float(at.mul(1.3)).mul(0.07)),
  )
  const ridge = float(1).sub(smoothstep(0.2, 0.35, down))
  const eave = smoothstep(run.sub(0.3), run.sub(0.1), down)
  return plain
    .mul(mix(float(1), patch, tiles))
    .mul(float(1).sub(foot.mul(0.22).mul(fine)))
    .mul(stain)
    .mul(mix(float(1), float(0.82), ridge.mul(lines)))
    .mul(mix(float(1), float(0.78), eave.mul(lines)))
}

/** A roof's normal in the camera's space, turned over each round cover tile. */
function roofRelief(across: F): V3 {
  const tilt = rowsMean(tiltSum, across.div(ROW_M), rowsWide(across))
  return normalView.add(gradientOf(across).mul(tilt.mul(1.1))).normalize()
}

/** Plain stone, stucco and the floors of terraces: a little uneven, close in. */
function stonePaint(surface: F) {
  const p = positionGeometry
  const px = fwidth(p.x).max(fwidth(p.y))
  const near = float(1).sub(smoothstep(0.15, 0.6, px))
  return noiseWhere(surface.lessThan(0.5), near, () =>
    mx_noise_float(p.mul(0.45))
      .mul(0.06)
      .add(mx_noise_float(p.mul(2.3)).mul(0.04)),
  )
}

/**
 * A known building's walls and podium in the blocks of its stone (`SKIN.blocks`): level
 * courses two Roman feet high, each block's joints over the middles of those under it.
 * How they show is the stone's (`BLOCKS`): bare tufa rough and uneven, travertine less
 * so, marble closely fitted; and stucco over tufa ruled faintly into blocks, as some at
 * Pompeii was, outdoors and in, to look like marble (Mau 1902, on the altar of Zeus
 * Milichius, of the 2nd century BCE, and on the tombs). That Rome's stuccoed temples
 * were ruled so, and every block's size, is illustrative. Over it its weather, as the
 * houses' (`wallPaint`). `height` is metres over its ground.
 */
function blocksPaint(surface: F, kind: F, height: F) {
  const on = surface.greaterThan(6.5).and(surface.lessThan(7.5))
  const n = attribute('normal', 'vec3')
  const along = positionGeometry.y.mul(n.x).sub(positionGeometry.x.mul(n.y))
  const px = max(fwidth(along), fwidth(height)).max(0.005)
  const of = (stucco: number, marble: number, travertine: number, tufa: number) =>
    select(
      kind.lessThan(0.5),
      float(stucco),
      select(
        kind.lessThan(1.5),
        float(marble),
        select(kind.lessThan(2.5), float(travertine), float(tufa)),
      ),
    )
  const lines = float(1).sub(smoothstep(0.07, 0.28, px))
  const [course, len] = [0.592, 1.32]
  const row = floor(height.div(course))
  const inRow = height.sub(row.mul(course))
  const shifted = along.add(fract(row.mul(0.5)).mul(len))
  const col = floor(shifted.div(len))
  const inCol = shifted.sub(col.mul(len))
  const w = px.mul(0.6).max(0.02)
  const joint = float(1).sub(
    band(inRow, w, float(course).sub(w), px).mul(band(inCol, w, float(len).sub(w), px)),
  )
  const id = row.mul(131).add(col.mul(17))
  const tone = hash(id.abs())
    .sub(0.5)
    .mul(of(0.025, 0.06, 0.1, 0.17))
  const broad = float(1).sub(smoothstep(0.25, 0.9, px))
  const weather = noiseWhere(on, broad, () => {
    const at = vec2(along, height)
    const patches = mx_noise_float(at.mul(0.4)).mul(of(0.07, 0.05, 0.07, 0.09))
    const grain = mx_noise_float(at.mul(3.1))
      .mul(of(0.03, 0.02, 0.07, 0.08))
      .mul(lines)
    const runs = smoothstep(0.05, 0.6, mx_noise_float(vec2(at.x.mul(0.9), at.y.mul(0.13))))
    const splash = float(1).sub(smoothstep(0.1, 1.1, height))
    return patches
      .add(grain)
      .sub(runs.mul(of(0.06, 0.04, 0.08, 0.08)))
      .sub(splash.mul(0.07))
  })
  return float(1)
    .add(tone.mul(lines))
    .mul(float(1).sub(joint.mul(lines).mul(of(0.11, 0.15, 0.22, 0.3))))
    .mul(weather)
}

/**
 * A court's paving (`SKIN.paving`): slabs in rows along it, each row's joints staggered
 * and each slab a shade apart, of the size of the Forum's (shading.ts `SLAB`); past
 * where a row is a few pixels wide, one stone. The slabs' size is illustrative.
 */
function pavingPaint(across: F, along: F) {
  const px = max(fwidth(across), fwidth(along)).max(0.005)
  const row = floor(across.div(SLAB.row))
  const at = along.add(fract(row.mul(0.618)).mul(SLAB.length)).div(SLAB.length)
  const inRow = across.sub(row.mul(SLAB.row))
  const inSlab = fract(at).mul(SLAB.length)
  const w = px.mul(0.5).max(0.03)
  const joint = float(1).sub(
    band(inRow, w, float(SLAB.row).sub(w), px).mul(
      band(inSlab, w, float(SLAB.length).sub(w), px),
    ),
  )
  const close = float(1).sub(smoothstep(SLAB.row / 8, SLAB.row / 4, px))
  const tone = hash(row.mul(131).add(floor(at).mul(17)).abs())
    .sub(0.5)
    .mul(0.07)
  return float(1)
    .add(tone.mul(close))
    .mul(float(1).sub(joint.mul(close).mul(0.14)))
}

/** A shaft's flutes shown (`pxOf` its flutes), fading out as they get too fine to draw. */
const flutesShown = (round: F) => float(1).sub(smoothstep(0.3, 0.75, fwidth(round)))
/** Within a shaft's length, clear of the plain bands at its foot and head. */
const flutedAt = (up: F, tall: F, px: F) => band(up, 0.12, tall.sub(0.1), px.max(0.01))

/**
 * Carved stone (`SKIN.carved`), painted as it would shade: the flutes of a shaft, darkest
 * in their hollows (their curve is `fluteRelief`'s); the bands of an architrave; the
 * Doric's triglyphs, with the pegs under them; and dentils. Each comes to its own mean
 * from afar.
 */
function carvedPaint(kind: F, along: F, up: F, tall: F) {
  const px = max(fwidth(up), 0.004)
  const shown = float(1).sub(smoothstep(0.05, 0.16, px))
  // Flutes: `along` counts them.
  const f = fract(along).sub(0.5).abs().mul(2)
  const edge = select(kind.lessThan(0.5), float(0.8), float(1))
  const hollow = float(1).sub(f.div(edge).clamp(0, 1).pow(2))
  const flutes = mix(
    float(0.93),
    float(1).sub(hollow.mul(0.2)).add(0.03),
    flutesShown(along).mul(flutedAt(up, tall, px)),
  )
  const at = up.div(tall)
  const p = px.div(tall)
  const line = (h: number, w: number) => band(at, h - w, h, p)
  // Three bands, each a little out over the one below, and a moulding on top.
  const bands = float(1)
    .sub(line(0.27, 0.05).mul(0.2))
    .sub(line(0.56, 0.05).mul(0.2))
    .sub(line(0.87, 0.06).mul(0.24))
  // Triglyphs: `along` is whole at the middle of each.
  const ax = fwidth(along).max(0.002)
  const t = fract(along.add(0.5)).sub(0.5).abs()
  const on = float(1).sub(smoothstep(float(0.2).sub(ax), float(0.2).add(ax), t))
  const grooves = band(t, 0.045, 0.085, ax).add(band(t, 0.17, 0.22, ax))
  const below = float(1).sub(smoothstep(float(0.86).sub(p), float(0.86).add(p), at))
  const triglyphs = float(1)
    .sub(float(1).sub(on).mul(0.1).mul(below))
    .sub(grooves.mul(on).mul(below).mul(0.36))
    .sub(line(0.88, 0.04).mul(0.18))
  // The ledge along the architrave's top, and under each triglyph a strip and its pegs.
  const drops = step(0.42, fract(t.div(0.2).mul(3)))
  const pegs = float(1)
    .sub(line(0.86, 0.05).mul(0.24))
    .sub(band(at, 0.7, 0.81, p).mul(on).mul(drops).mul(0.26))
  // Dentils on the upper part of the frieze, two parts wide to one apart.
  const pitch = tall.mul(0.36)
  const d = fract(along.div(pitch))
  const dx = fwidth(along).div(pitch)
  const gap = band(d, 0.64, 1, dx)
  const dentils = float(1)
    .sub(
      band(at, 0.68, 0.96, p)
        .mul(mix(float(0.36), gap, float(1).sub(smoothstep(0.3, 0.8, dx))))
        .mul(0.45),
    )
    .sub(line(0.67, 0.05).mul(0.2))
  const course = select(
    kind.lessThan(2.5),
    bands,
    select(kind.lessThan(3.5), pegs, select(kind.lessThan(4.5), triglyphs, dentils)),
  )
  return select(kind.lessThan(1.5), flutes, mix(float(0.95), course, shown))
}

/** A shaft's normal in the camera's space, turned across each of its flutes. */
function fluteRelief(kind: F, along: F, up: F, tall: F): V3 {
  const f = fract(along).sub(0.5).mul(2)
  const edge = select(kind.lessThan(0.5), float(0.8), float(1))
  const tilt = select(f.abs().lessThan(edge), f.div(edge), float(0))
  const way = gradientOf(along)
  const shown = flutesShown(along).mul(flutedAt(up, tall, fwidth(up)))
  return normalView.sub(way.normalize().mul(tilt.mul(shown).mul(0.75))).normalize()
}

/** A garden's earth, its low hedges, its plants light and dark, and its paths. */
const BED = {
  earth: new THREE.Color('#86704E'),
  hedge: new THREE.Color('#4F6238'),
  plants: [new THREE.Color('#6B7F45'), new THREE.Color('#8E9B5E')],
  path: new THREE.Color('#C6B78F'),
  crops: [new THREE.Color('#75854A'), new THREE.Color('#8C9658')],
  dug: new THREE.Color('#A18862'),
  sand: new THREE.Color('#B9A47E'),
  grass: new THREE.Color('#929A5E'),
  dry: new THREE.Color('#B3A873'),
  /** The trodden earth between the houses, as the ground there is drawn (shading.ts). */
  trodden: new THREE.Color('#BCA682'),
}

/**
 * A house's garden (`Builder.beds`), over `C.garden`: a path round its edge and, where
 * there is room, two across it, with beds between them edged by a low hedge and set
 * with shrubs, as the garden of the house of the Vettii was found to be (Mau 1902).
 * What grows where is illustrative.
 */
function bedsPaint(surface: F, use: F, u: F, v: F, size: F) {
  const col = ({ r, g, b }: THREE.Color) => vec3(r, g, b)
  const px = fwidth(u).max(fwidth(v)).max(0.001)
  return Fn(() => {
    const out = vec3(1).toVar()
    If(surface.greaterThan(4.5).and(surface.lessThan(5.5)), () => {
      const W = floor(size).div(10)
      const D = fract(size).mul(100)
      const edge = min(min(u, W.sub(u)), min(v, D.sub(v)))
      const cross = min(abs(u.sub(W.div(2))), abs(v.sub(D.div(2))))
      const roomy = min(W, D).greaterThan(8)
      // Metres in from the nearest path.
      const inside = min(edge.sub(0.8), select(roomy, cross.sub(0.5), float(1e3)))
      const p = vec3(positionGeometry.xy, 0)
      const fine = float(1).sub(smoothstep(0.12, 0.45, px))
      const clump = mx_noise_float(p.mul(0.9)).add(mx_noise_float(p.mul(2.7)).mul(0.6))
      const green = mix(
        col(BED.plants[0]),
        col(BED.plants[1]),
        smoothstep(-0.4, 0.4, mx_noise_float(p.mul(1.7).add(9))),
      )
      const grown = mix(float(0.7), smoothstep(-0.25, 0.1, clump), fine)
      const bed = mix(col(BED.earth), green, grown)
      const hedge = float(1).sub(
        smoothstep(float(0.35).sub(px), float(0.35).add(px), inside),
      )
      const planted = mix(bed, col(BED.hedge), hedge.mul(0.8))
      const onBed = smoothstep(px.mul(-0.7), px.mul(0.7), inside)
      out.assign(mix(col(BED.path), planted, onBed))
      // A plot worked or let go (plots.ts), its edges trodden into the ground round it.
      If(use.greaterThan(0.5), () => {
        const is = (n: number) => step(n - 0.5, use).mul(step(use, n + 0.5))
        const broadly = mx_noise_float(p.mul(0.35).add(4))
        // Rows, `every` metres from one to the next, blurred out as they get too fine to draw.
        const rows = (at: F, every: number, wide: number) => {
          const off = fract(at.div(every)).sub(0.5).abs().mul(every)
          const drawn = float(1).sub(smoothstep(every * 0.18, every * 0.5, px))
          const row = float(1).sub(
            smoothstep(float(wide).sub(px), float(wide).add(px), off.add(clump.mul(0.1))),
          )
          return mix(float((2 * wide) / every), row, drawn)
        }
        // Vegetables: beds some 4 m long, each its own crop, a few of them dug and bare.
        const bedAt = floor(v.div(4.2))
        const crop = hash(bedAt.mul(3).add(floor(size)).add(1))
        const between = float(1).sub(
          smoothstep(0.2, float(0.35).add(px), fract(v.div(4.2)).mul(4.2)),
        )
        const crops = mix(col(BED.crops[0]), col(BED.crops[1]), smoothstep(0.3, 0.7, crop))
        const kitchen = mix(
          mix(col(BED.dug), crops, rows(u, 0.9, 0.27).mul(step(0.22, crop))),
          col(BED.path),
          between.mul(0.7),
        )
        const vineyard = mix(
          mix(col(BED.dug), col(BED.grass), smoothstep(-0.2, 0.5, clump).mul(0.55)),
          col(BED.crops[1]),
          rows(v, 2.6, 0.3).mul(0.5),
        )
        const grass = mix(
          col(BED.grass),
          col(BED.dry),
          smoothstep(-0.7, 0.8, broadly.add(clump.mul(0.35))),
        )
        const worn = mix(
          col(BED.trodden),
          col(BED.dry),
          smoothstep(0.15, 0.6, clump).mul(0.45),
        )
        // Sand dug over: pale, its hollows darker, weeds here and there.
        const dug = mix(
          mix(col(BED.sand), col(BED.dug), smoothstep(-0.1, 0.55, broadly).mul(0.8)),
          col(BED.dry),
          smoothstep(0.35, 0.7, clump).mul(0.5),
        )
        const ground = kitchen
          .mul(is(1))
          .add(vineyard.mul(is(2)))
          .add(grass.mul(is(3).add(is(5))))
          .add(worn.mul(is(4)))
          .add(dug.mul(is(7)))
        const ragged = smoothstep(0, 0.9, edge.add(clump.mul(0.45)))
        out.assign(mix(col(BED.trodden), ground, ragged))
      })
      // The top of the Servian Wall (wall.ts `WALL_TOP`): slabs, bare while they were kept
      // clear; from the year they were left (`size`) weeds in the joints, then earth and thin
      // dry grass in ragged patches, most along the edges, where dust gathers. How fast it
      // spreads is a guess.
      If(use.greaterThan(5.5).and(use.lessThan(6.5)), () => {
        const cover = clamp(modelUniforms.year.sub(size).div(80), 0, 1)
        const row = floor(v.div(0.62))
        const far = u.add(row.mul(0.47))
        const slab = floor(far.div(1.25))
        const toEnd = float(0.5)
          .sub(fract(far.div(1.25)).sub(0.5).abs())
          .mul(1.25)
        const toSide = float(0.5)
          .sub(fract(v.div(0.62)).sub(0.5).abs())
          .mul(0.62)
        const joint = min(toEnd, toSide)
        const near = float(1).sub(smoothstep(0.08, 0.3, px))
        const seam = (wide: F) =>
          float(1)
            .sub(smoothstep(wide, wide.add(px).add(0.015), joint))
            .mul(near)
        const tone = hash(slab.mul(17).add(row.mul(5)).add(400))
        const stain = mx_noise_float(p.mul(0.8).add(3)).mul(0.07)
        const stone = col(C.wallWalk)
          .mul(tone.sub(0.5).mul(0.13).mul(near).add(1).add(stain))
          .mul(float(1).sub(seam(float(0.012)).mul(0.3)))
        const tufted = mx_noise_float(p.mul(5.5).add(7)).mul(near)
        const where = mx_noise_float(p.mul(0.42).add(1))
          .mul(0.55)
          .add(mx_noise_float(p.mul(1.5).add(5)).mul(0.5))
          .add(tufted.mul(0.28))
          .add(smoothstep(0.7, 1.9, v.sub(-0.3).abs()).mul(0.3))
          .add(seam(cover.mul(0.07).add(0.02)).mul(0.3))
        const from = mix(float(1), float(0.02), cover)
        const rooted = step(0.001, cover)
        const soil = smoothstep(from.sub(0.24), from.sub(0.04), where).mul(rooted)
        const turf = smoothstep(from, from.add(0.16), where).mul(rooted)
        const blade = mix(
          col(BED.dry),
          col(BED.grass),
          smoothstep(-0.35, 0.5, mx_noise_float(p.mul(1.1).add(13)).add(tufted.mul(0.6))),
        ).mul(tufted.mul(0.22).add(0.94))
        out.assign(
          mix(mix(stone, col(BED.earth).mul(1.18), soil.mul(0.6)), blade, turf.mul(0.88)),
        )
      })
      out.assign(out.div(col(C.garden)))
    })
    return out
  })()
}

/**
 * A stuccoed wall over courses that each stand back a little from the one under it
 * (`SKIN.courses`), as the Tabularium's Forum face: 25 courses over its 15.3 m
 * (Delbrück 1907, p. 29), each one's foot a faint line of shadow under the thin
 * stucco. `height` is metres above the sea, so the courses run level. Fades to plain
 * as they get too fine to draw.
 */
function coursesPaint(height: F) {
  const px = fwidth(height).max(0.005)
  const lines = float(1).sub(smoothstep(0.05, 0.16, px))
  const course = float(15.32 / 25)
  const inRow = height.sub(floor(height.div(course)).mul(course))
  const w = px.mul(0.8).max(0.03)
  const line = float(1).sub(band(inRow, w, course, px))
  return mix(float(1), float(0.88), line.mul(lines))
}

/**
 * Squared stone laid dry in courses (`SKIN.ashlar`), as the Servian Wall's is: courses
 * of two Roman feet (0.59 m), blocks laid alternately end-out and side-out course by
 * course (Platner & Ashby, Murus Servii Tullii; Middleton 1892), each a little lighter
 * or darker; the joints a thin shadow, there being no mortar; and here and there a
 * stretch of darker, redder blocks, the Anio tufa of the repairs of the first century
 * BCE (Frank, AJA 1918), from 87 BCE. `along` is how far along the face, `height` metres above the sea,
 * so the courses run level. Close in, each block's top edge catches the light and its foot is in
 * shade, "worked to a sort of bossy surface, in some cases with a smooth band or draught
 * round the joints" (Middleton 1892, vol. 1, p. 137). `up` is 10 and its height over
 * its ground, where the wall gives it (wall.ts `UP`): the foot is darker with damp, and
 * rain has streaked the face below its string-course. Fades to its average as it gets too fine to draw.
 */
function ashlarPaint(seed: F, along: F, height: F, up: F, far: boolean): V3 {
  // The weather: damp at the foot.
  const weathered = step(5, up)
  const over = up.sub(10)
  const damp = float(1)
    .sub(smoothstep(0.2, 2.6, over))
    .mul(0.13)
  // The rest of it is nothing by then.
  if (far) return vec3(float(1).sub(damp.mul(weathered)))
  const px = max(fwidth(along), fwidth(height)).max(0.005)
  const joints = float(1).sub(smoothstep(0.06, 0.22, px))
  const blocks = float(1).sub(smoothstep(0.2, 0.8, px))
  const course = float(0.59)
  const row = floor(height.div(course))
  const inRow = height.sub(row.mul(course))
  // End-out courses show the blocks' short ends, side-out ones their long sides.
  const ends = step(0.5, fract(row.mul(0.5)))
  const len = mix(float(1.2), float(0.6), ends)
  const shift = hash(row.add(floor(seed.mul(1000)))).mul(len)
  const col = floor(along.add(shift).div(len))
  const inCol = along.add(shift).sub(col.mul(len))
  const w = px.mul(0.7).max(0.025)
  const joint = float(1).sub(
    band(inRow, w, course.sub(w), px).mul(band(inCol, w, len.sub(w), px)),
  )
  const id = row
    .mul(131)
    .add(col.mul(17))
    .add(floor(seed.mul(997)))
  const tone = float(1).add(hash(id.abs()).sub(0.5).mul(0.17))
  // The repairs, in patches some 20–40 m along and a few courses high, made when the
  // consuls "repaired the walls, and planted engines on them" in 87 BCE (Appian, Civil
  // Wars 1.66): from then only.
  const repaired = step(float(-86.5), modelUniforms.year)
  const patch = step(
    0.88,
    hash(
      floor(along.div(31))
        .add(floor(height.div(3.5)).mul(7))
        .add(floor(seed.mul(53))),
    ),
  )
    .mul(step(0.45, hash(id.abs().add(11))))
    .mul(repaired)
  const repair = mix(vec3(1), vec3(0.93, 0.86, 0.8), patch.mul(blocks))
  // The boss: its upper edge lit, its lower one shaded.
  const boss = smoothstep(0.62, 0.8, inRow.div(course))
    .mul(0.07)
    .sub(
      float(1)
        .sub(smoothstep(0.12, 0.34, inRow.div(course)))
        .mul(0.1),
    )
    .mul(joints)
  // Streaks a metre or so apart running down the face.
  const across = along.div(0.9)
  const cell = floor(across)
  const f = fract(across)
  const ease = f.mul(f).mul(float(3).sub(f.mul(2)))
  const from = floor(seed.mul(613))
  const streak = mix(hash(cell.add(from).abs()), hash(cell.add(1).add(from).abs()), ease)
  const run = smoothstep(0.55, 0.95, streak)
    .mul(smoothstep(1, 7.5, over))
    .mul(0.13)
  const weather = float(1).sub(damp.add(run.mul(blocks)).mul(weathered))
  return repair
    .mul(mix(float(1), tone, blocks))
    .mul(boss.add(1))
    .mul(weather)
    .mul(mix(float(1), float(0.68), joint.mul(joints)))
}

/** What the streets' detail is drawn with (street.ts): each box placed by its own numbers. */
/** The side of the terrain's tiles under Rome close in, its deepest (TerrainTiles), metres. */
const TILE_M = 3453
/**
 * How far under the model's ground the open earth and the streets are drawn, in metres of
 * the ground's own height: `under`, and by a share of its tile's size (terrain/material.ts).
 */
const earthDrop = () =>
  planUniforms.under.mul(
    float(1).add(float(TILE_M * TILE_DROP).div(terrainUniforms.verticalExaggeration)),
  )

/**
 * How far what grows on the open earth goes down with it: a little less, so that the
 * terrain's coarse mesh, far off, does not come up through a plot.
 */
const fieldDrop = () => earthDrop().mul(0.85)

function streetMaterial(occlusion: Occlusion, viewM: F, origin: THREE.Vector2) {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 })
  const at = attribute('boxAt', 'vec4')
  const size = attribute('boxSize', 'vec4')
  const years = attribute('boxYears', 'vec3')
  const y = modelUniforms.year
  const stands = y.greaterThanEqual(years.x).and(y.lessThanEqual(years.y))
  const len = max(at.zw.length(), float(0.001))
  const u = at.zw.div(len)
  const p = positionGeometry
  const x = at.x.add(at.z.mul(p.x)).sub(u.y.mul(size.x).mul(p.y))
  const north = at.y.add(at.w.mul(p.x)).add(u.x.mul(size.x).mul(p.y))
  const up = mix(size.y, size.z, p.z.add(0.5))
  // On its building's ground, or on the street's own under each corner, as low as it is drawn.
  const ground = select(
    size.w.lessThan(ON_GROUND + 1),
    groundAt(x.add(origin.x), north.add(origin.y)).sub(earthDrop()),
    size.w,
  )
  // Its foot goes down as far as the ground it is let into, drawn out, falls away.
  const drawn = max(up, 0).add(min(up, 0).mul(terrainUniforms.verticalExaggeration))
  const rise = drawn.mul(modelUniforms.grow).mul(modelUniforms.street)
  const sink = select(stands, float(0), float(40))
  mat.positionNode = vec3(
    x,
    north,
    ground.sub(sink).mul(terrainUniforms.verticalExaggeration).add(rise),
  )
  const n = attribute('normal', 'vec3')
  mat.normalNode = transformNormalToView(
    vec3(u.x.mul(n.x).sub(u.y.mul(n.y)), u.y.mul(n.x).add(u.x.mul(n.y)), n.z),
  )
    .normalize()
    .toVarying()
  const over = up.toVarying()
  const open = occlusion.at(positionWorld.x, positionWorld.y, over)
  mat.aoNode = open
  // The mouths of the jars set in a counter, evenly along its slab: a rim of clay
  // round the dark.
  const inTop = years.z.mul(step(0.5, n.z)).toVarying()
  const s = p.x.mul(len).toVarying()
  const across = p.y.mul(size.x).toVarying()
  const each = len
    .mul(2)
    .div(max(float(1), floor(len.mul(2).div(0.42))))
    .toVarying()
  const cell = fract(s.add(len.toVarying()).div(each)).sub(0.5).mul(each)
  const r = vec2(cell, across).length()
  const px = max(fwidth(s), fwidth(across))
  const disc = (to: number) =>
    float(1).sub(smoothstep(float(to).sub(px), float(to).add(px), r))
  const slab = mix(
    attribute('boxColour', 'vec3'),
    vec3(0.42, 0.22, 0.14),
    disc(0.15).mul(inTop),
  )
  const lit = mix(slab, vec3(0.05, 0.04, 0.035), disc(0.115).mul(inTop)).mul(
    mix(float(1), open, 0.5),
  )
  const far = smoothstep(1.2, 3.5, cameraPosition.sub(positionWorld).length().div(viewM))
  const hazed = mix(lit, vec3(HAZE.r, HAZE.g, HAZE.b), far.mul(0.25))
  mat.colorNode = plaster(hazed, paledNear(float(LEVEL.generated)), float(1))
  return mat
}

/** What the capitals' carving is drawn with (capitals.ts): each placed by its own numbers. */
function capitalMaterial(occlusion: Occlusion, viewM: F) {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 })
  // Leaves and scrolls are drawn without a thickness.
  mat.side = THREE.DoubleSide
  const at = attribute('capitalAt', 'vec4')
  const across = attribute('capitalAcross', 'vec4')
  const look = attribute('capitalLook', 'vec4')
  const y = modelUniforms.year
  const stands = y.greaterThanEqual(look.z).and(y.lessThanEqual(look.w))
  // Of no size in the years it does not stand.
  const size = select(stands, across.xy.length(), float(0))
  const u = across.xy.normalize()
  const turned = (p: V3) =>
    vec3(u.x.mul(p.x).sub(u.y.mul(p.y)), u.y.mul(p.x).add(u.x.mul(p.y)), p.z)
  const placed = turned(positionGeometry).mul(size)
  const over = at.z.add(placed.z)
  mat.positionNode = vec3(
    at.xy.add(placed.xy),
    at.w.mul(terrainUniforms.verticalExaggeration).add(over.mul(modelUniforms.grow)),
  )
  mat.normalNode = transformNormalToView(turned(attribute('normal', 'vec3')))
    .normalize()
    .toVarying()
    .mul(faceDirection)
  const open = occlusion.at(positionWorld.x, positionWorld.y, over.toVarying())
  mat.aoNode = open
  const lit = vec3(across.z, across.w, look.x)
    .mul(attribute('shade', 'float'))
    .mul(mix(float(1), open, 0.25))
  const far = smoothstep(1.2, 3.5, cameraPosition.sub(positionWorld).length().div(viewM))
  const hazed = mix(lit, vec3(HAZE.r, HAZE.g, HAZE.b), far.mul(0.25))
  mat.colorNode = plaster(hazed, paledNear(look.y.toVarying()), mix(float(1), open, 0.3))
  return mat
}

/**
 * What the trees are drawn with (trees.ts): the one shape made each tree by its own
 * numbers; with `leaves`, their sprigs cut out of it.
 */
function treeMaterial(
  occlusion: Occlusion,
  viewM: F,
  origin: THREE.Vector2,
  leaves: THREE.Texture | null,
  speck = false,
) {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 })
  if (leaves) mat.side = THREE.DoubleSide
  const vex = terrainUniforms.verticalExaggeration
  const at = attribute('treeAt', 'vec4')
  const form = attribute('treeForm', 'vec4')
  const tint = attribute('treeTint', 'vec4')
  const years = attribute('treeYears', 'vec4')
  const corner = attribute('corner', 'vec4').xyz
  const part = attribute('corner', 'vec4').w
  const [wide, tall, middle, trunk] = [form.x, form.y, form.z, form.w]
  const y = modelUniforms.year
  // The country's trees grow up out of the ground with the fields they stand in
  // (fields.ts `plotShown`), so neither they nor their shadows draw the plots on the
  // map's plain ground before them; and the portrait (`paint`), shown before them,
  // is drawn without them.
  const planted = plotShown(at.x.add(origin.x), at.y.add(origin.y))
  const shows = y
    .greaterThanEqual(years.x)
    .and(y.lessThanEqual(years.y))
    .and(planted.greaterThan(0.01))

  // Each crown its own: a bough longer here and shorter there.
  const uneven = speck
    ? float(1)
    : float(1).add(
        mx_noise_float(positionGeometry.mul(1.5).add(vec3(at.w.mul(7), at.w.mul(3), 0)))
          .mul(0.42)
          .mul(float(1).sub(tint.w.mul(0.6))),
      )
  const isWood = part.greaterThan(PART.wood - 0.5).and(part.lessThan(PART.wood + 0.5))
  const isLeaves = part.greaterThan(PART.leaves - 0.5)
  const p = positionGeometry.mul(select(isWood, float(1), uneven))
  // The crown narrows upwards as far as it tapers, and is flat beneath as far as it is.
  const up01 = clamp(p.z.add(1).mul(0.5), 0, 1)
  const narrow = float(1).sub(tint.w.mul(up01).mul(0.72))
  const pz = select(p.z.lessThan(0), p.z.mul(float(1).sub(fract(years.z))), p.z)
  // How high over the ground it is planted (trees.ts `footOf`).
  const up = floor(years.z).div(10)
  const sprig = sqrt(wide.mul(tall)).mul(0.25).max(0.36)
  const crown = vec3(p.xy.mul(wide).mul(narrow), middle.add(pz.mul(tall))).add(
    corner.mul(select(isLeaves, sprig, float(0))),
  )
  const wood = vec3(p.xy.mul(wide).add(corner.xy.mul(trunk)), p.z.mul(middle))
  const local = select(isWood, wood, crown)
  const [c, s] = [cos(at.w), sin(at.w)]
  const turned = (v: V3) =>
    vec3(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)), v.z)
  const stood = turned(local).mul(select(shows, planted, float(0)))
  const sink = select(shows, float(0), float(40))
  mat.positionNode = vec3(
    at.xy.add(stood.xy),
    at.z
      .sub(sink)
      // Down with the open earth, if it grows in that.
      .sub(select(up.lessThan(IN_EARTH / 2), fieldDrop(), float(0)))
      .mul(vex)
      .add(stood.z.add(select(shows, up, float(0))).mul(modelUniforms.grow)),
  )
  // The crown's own roundness lights its leaves, whichever way each faces.
  const n = attribute('normal', 'vec3')
  const round = vec3(
    n.xy.div(wide),
    select(n.z.lessThan(0), n.z.mul(1.4), n.z).div(tall).add(tint.w.mul(0.12).div(wide)),
  )
  // Made whole again at each pixel, and `deep` held to its range: where a pixel's middle is
  // off the edge of a face it only touches, both run on past their corners' values, and the
  // smallest crowns would glint.
  mat.normalNode = transformNormalToView(turned(select(isWood, n, round)))
    .normalize()
    .toVarying()
    .normalize()

  const shown = select(shows, float(1), float(0)).toVarying()
  // Those in the recorded gardens and groves are planted there by inference.
  const own = floor(years.w.div(2))
  const inGarden = groundStanding(at.x.add(origin.x), at.y.add(origin.y)).greaterThan(0.5)
  const level = select(
    own.greaterThan(LEVEL.generated - 0.5).and(inGarden),
    float(LEVEL.guessed),
    own,
  ).toVarying()
  const height = local.z.add(up).toVarying()
  // Deep in the crown, and under it, little of the sky is seen.
  const out = clamp(length(positionGeometry).sub(0.6).div(0.42), 0, 1)
  const deepAt = select(isWood, float(0.75), mix(float(0.5), float(1), out))
    .mul(select(isWood, float(1), mix(float(0.62), float(1.06), smoothstep(0, 0.8, up01))))
    .toVarying()
  const deep = clamp(deepAt, 0.3, 1.06)
  const bark = select(isWood, float(1), float(0)).toVarying()
  // Clumps of leaves catching the light, within a crown and from sprig to sprig.
  const spot = vec3(local.mul(1.1))
    .add(vec3(at.w.mul(9)))
    .toVarying()
  const leaf = attribute('leaf', 'vec3')
  let green: F = speck
    ? float(1)
    : float(1).add(mx_noise_float(spot).mul(leaves ? 0.16 : 0.3))
  let mask: THREE.Node<'bool'> = shown
    .greaterThan(0.5)
    .or(modelUniforms.overhead.lessThan(0.5))
  if (leaves) {
    const onSprig = select(isLeaves, float(1), float(0)).toVarying()
    const cell = years.w.mod(2).mul(0.5).toVarying()
    const sprite = texture(leaves, vec2(leaf.x.mul(0.5).add(cell), leaf.y))
    mask = mask.and(onSprig.lessThan(0.5).or(sprite.a.greaterThan(0.4)))
    const own = float(0.86).add(leaf.z.mul(0.28))
    green = green.mul(mix(float(0.62), sprite.r.mul(0.75).add(0.5).mul(own), onSprig))
  }
  // Hidden trees collapse to a point in the vertex shader. Only the leaves
  // need a fragment mask for the holes in their sprites.
  if (leaves) mat.maskNode = mask
  const open = occlusion.at(positionWorld.x, positionWorld.y, height)
  mat.aoNode = open
  const washed = reliefWash(positionWorld.x, positionWorld.y)
  const wash = mix(float(1), speck ? clamp(washed.toVarying(), 0.6, 1.4) : washed, 0.5)
  const lit = mix(tint.xyz.mul(LEAF).mul(green), vec3(TRUNK.r, TRUNK.g, TRUNK.b), bark)
    .mul(deep)
    .mul(mix(float(1), open, 0.25))
    .mul(wash)
  const far = smoothstep(1.2, 3.5, cameraPosition.sub(positionWorld).length().div(viewM))
  const hazed = mix(lit, vec3(HAZE.r, HAZE.g, HAZE.b), far.mul(0.25))
  mat.colorNode = opaque(plaster(hazed, paledNear(level), deep))
  return mat
}

/**
 * A colour with no alpha of its own. A shadow is drawn with a material's colour for its
 * alpha alone, and three takes that from the whole of it: told that it is 1, the shadow's
 * shader has none of the colour in it.
 */
function opaque(colour: V3): V3 {
  return Object.defineProperty(colour, 'a', { value: float(1) })
}

/** Weathered tufa, in the lie of its beds, and what stains it. */
const ROCK = {
  pale: new THREE.Color('#B9A580'),
  dark: new THREE.Color('#988464'),
  stain: new THREE.Color('#77705A'),
}
/** How steep the ground is where turf gives way to rock, metres a metre: first here and there, then all. */
const BARE: [number, number] = [0.85, 1.35]
/**
 * Sculpted ground (`SKIN.crag`, pipeline crag.ts): turf as the open country's round it
 * (fields.ts), and rock where it is too steep for turf: tufa in uneven level beds, streaked
 * down its face, broken by cracks. `slope` is its steepness, `height` metres over the sea,
 * `along` metres along its face.
 * Each scale of it fades out as it gets too fine to draw.
 */
function cragPaint(on: THREE.Node<'bool'>, slope: F, height: F, along: F) {
  const at = positionWorld.xy
  // (Not from the plane's metres, which come in steps too coarse for it.)
  const px = max(fwidth(along), fwidth(height)).max(0.005)
  return Fn(() => {
    const out = vec3(1).toVar()
    If(on, () => {
      const faded = (p: THREE.Node<'vec2'>, scale: number, seed: number) =>
        seededNoise(p, seed).mul(float(1).sub(smoothstep(scale * 0.3, scale, px)))
      const mottle = (scale: number, seed: number) => faded(at.div(scale), scale, seed)
      const grass = turf(mottle).grass.mul(float(1).add(mottle(3.2, 61).mul(0.1)))
      // The beds are uneven, and pinch out.
      const lie = height.add(mottle(7, 97).mul(1.1)).add(mottle(1.8, 98).mul(0.3))
      const beds = faded(vec2(along.div(5), lie.div(0.9)), 0.9, 91)
      const thin = faded(vec2(along.div(1.6), lie.div(0.3)), 0.3, 92)
      const streaks = faded(vec2(along.div(0.9), height.div(3)), 0.9, 93)
      const blotch = mottle(4, 94)
      const pale = clamp(
        float(0.55).add(beds.mul(0.5)).add(thin.mul(0.35)).add(blotch.mul(0.6)),
        0,
        1,
      )
      const face = mix(rgbOf(ROCK.dark), rgbOf(ROCK.pale), pale).toVar()
      face.assign(
        mix(
          face,
          rgbOf(ROCK.stain),
          smoothstep(0.08, 0.5, streaks.add(blotch.mul(0.4))).mul(0.34),
        ),
      )
      // The shadowed undercut of a bed.
      face.mulAssign(float(1).sub(smoothstep(0.12, 0.4, beds.negate()).mul(0.16)))
      // Partings between the beds and upright cracks, each opening and closing along its
      // length: dark where a noise crosses nothing.
      const line = (n: F, wide: number, scale: number) =>
        float(1)
          .sub(smoothstep(0, wide, n.abs()))
          .mul(float(1).sub(smoothstep(scale * 0.08, scale * 0.3, px)))
      const opens = (scale: number, seed: number) =>
        smoothstep(-0.05, 0.3, faded(vec2(along, height).div(scale), scale, seed))
      const parting = line(
        seededNoise(vec2(along.div(4.5), lie.div(0.7)), 81),
        0.05,
        0.7,
      ).mul(opens(1.9, 86))
      const crack = line(
        seededNoise(
          vec2(
            along.add(faded(vec2(along, height).div(0.8), 0.8, 82).mul(0.3)).div(1.6),
            height.div(3.5),
          ),
          83,
        ),
        0.035,
        1.6,
      ).mul(opens(2.6, 87))
      face.mulAssign(float(1).sub(max(parting.mul(0.24), crack.mul(0.3))))
      // The grit of it, and the pits weathered out of the softer bands.
      const grit = faded(vec2(along.div(0.16), height.div(0.13)), 0.14, 84)
      const pits = smoothstep(
        0.2,
        0.5,
        faded(vec2(along.div(0.3), height.div(0.17)), 0.17, 85),
      )
      face.mulAssign(float(1).add(grit.mul(0.18)).sub(pits.mul(0.12)))
      const bare = smoothstep(
        BARE[0],
        BARE[1],
        slope.add(mottle(2.3, 95).mul(0.45)).add(mottle(0.8, 96).mul(0.25)),
      )
      out.assign(mix(grass, face, bare).mul(0.94))
    })
    return out
  })()
}
const rgbOf = (c: THREE.Color) => vec3(c.r, c.g, c.b)

/** The bare ground of a building site: dry earth, and where it is trodden hardest. */
const BARE_EARTH = {
  dry: new THREE.Color('#B59C74'),
  trodden: new THREE.Color('#A08863'),
}
/**
 * What a great building site is made of (`SKIN.raw`, builder.ts `RAW`): its ground, worn
 * from the turf round it; concrete, lumps of tufa bedded in mortar; tufa set in a net,
 * point down, with a level seam between one lift and the next, where "at each course there
 * was a slight pause in the work" (Cordingley and Richmond 1927, p. 34); thrown earth; and
 * travertine in courses, a row of headers over a row of stretchers. Each scale of it fades
 * out as it gets too fine to draw, and `far` leaves out what has faded by `FAR_PX_M`.
 */
function rawPaint(on: THREE.Node<'bool'>, kind: F, a: F, b: F, c: F, far: boolean) {
  const px = max(fwidth(a), fwidth(b)).max(0.004)
  return Fn(() => {
    const out = vec3(1).toVar()
    If(on, () => {
      const p = vec2(a, b)
      const shown = (scale: number) => float(1).sub(smoothstep(scale * 0.3, scale, px))
      const faded = (q: THREE.Node<'vec2'>, scale: number, seed: number) =>
        seededNoise(q.div(scale), seed).mul(shown(scale))
      If(kind.lessThan(0.5), () => {
        const at = positionWorld.xy
        const mottle = (scale: number, seed: number) =>
          seededNoise(at.div(scale), seed).mul(shown(scale))
        // Cropped and dusty, the dry earth showing through it.
        const grass = mix(turf(mottle).grass, rgbOf(BARE_EARTH.dry), 0.4).mul(
          float(1).add(mottle(3.2, 61).mul(0.1)),
        )
        const wear = faded(p, 9, 71)
          .mul(0.6)
          .add(faded(p, 2.6, 72).mul(0.4))
        const earth = mix(
          rgbOf(BARE_EARTH.dry),
          rgbOf(BARE_EARTH.trodden),
          clamp(float(0.45).add(wear), 0, 1),
        ).mul(float(1).add(faded(p, 0.5, 73).mul(0.1)))
        const bare = smoothstep(0.34, 0.66, c.add(wear.mul(0.5)))
        out.assign(mix(grass.mul(0.9), earth.mul(0.94), bare))
      })
      if (far) {
        If(kind.greaterThan(0.5), () => {
          const pick = (rubble: number, net: number, earth: number, blocks: number) =>
            select(
              kind.lessThan(1.5),
              float(rubble),
              select(
                kind.lessThan(2.5),
                float(net),
                select(kind.lessThan(3.5), float(earth), float(blocks)),
              ),
            )
          const scale = pick(3.4, 1.7, 5, 4.5)
          const mottled = seededNoise(p.div(scale), 75)
            .mul(float(1).sub(smoothstep(scale.mul(0.3), scale, px)))
            .mul(pick(0.12, 0.12, 0.34, 0.08))
          out.assign(vec3(pick(0.874, 1, 1, 1).add(mottled)))
        })
        return
      }
      If(kind.greaterThan(0.5), () => {
        If(kind.lessThan(1.5), () => {
          const cells = mx_worley_noise_vec2(p.div(0.26))
          const stone = smoothstep(0.06, 0.22, cells.y.sub(cells.x)).mul(shown(0.26))
          const tone = faded(p, 0.34, 74)
            .mul(0.3)
            .add(faded(p, 3.4, 75).mul(0.12))
          out.assign(vec3(float(0.97).add(stone.sub(0.6).mul(0.16)).add(tone)))
        })
          .ElseIf(kind.lessThan(2.5), () => {
            // Tufa cubes 9 cm across, set point down.
            const q = vec2(a.add(b), a.sub(b)).div(0.128)
            const near = float(1).sub(smoothstep(0.02, 0.05, px))
            const f = fract(q).sub(0.5).abs()
            const joint = smoothstep(0.38, 0.48, max(f.x, f.y)).mul(near)
            const cell = floor(q)
            const tone = hash(cell.x.mul(131).add(cell.y.mul(17)).abs())
              .sub(0.5)
              .mul(0.2)
              .mul(near)
            const up = fract(b.sub(1.8).div(LIFT)).mul(LIFT)
            const seam = float(1)
              .sub(band(up, 0.035, LIFT - 0.035, px))
              .mul(float(1).sub(smoothstep(0.08, 0.3, px)))
            out.assign(
              vec3(
                float(1)
                  .add(tone)
                  .add(faded(p, 1.7, 75).mul(0.12))
                  .add(joint.mul(0.1))
                  .add(seam.mul(0.16)),
              ),
            )
          })
          .ElseIf(kind.lessThan(3.5), () => {
            out.assign(
              vec3(
                float(1)
                  .add(faded(p, 5, 75).mul(0.34))
                  .add(faded(p, 1.3, 78).mul(0.3))
                  .add(faded(p, 0.3, 79).mul(0.16)),
              ),
            )
          })
          .Else(() => {
            const lines = float(1).sub(smoothstep(0.06, 0.24, px))
            const row = floor(b.sub(2.5).div(LIFT).add(1e-3))
            const inRow = b.sub(2.5).sub(row.mul(LIFT))
            const len = mix(float(BLOCK), float(BLOCK / 2), fract(row.mul(0.5)).mul(2))
            const shifted = a.add(fract(row.mul(0.5)).mul(BLOCK / 2))
            const col = floor(shifted.div(len))
            const inCol = shifted.sub(col.mul(len))
            const w = px.mul(0.6).max(0.018)
            const joint = float(1)
              .sub(
                band(inRow, w, float(LIFT).sub(w), px).mul(band(inCol, w, len.sub(w), px)),
              )
              .mul(lines)
            const tone = hash(row.mul(131).add(col.mul(17)).abs())
              .sub(0.5)
              .mul(0.13)
              .mul(float(1).sub(smoothstep(0.3, 1, px)))
            // The stone's own beds, pitted along them.
            const beds = faded(vec2(a.mul(0.18), b), 0.12, 80).mul(0.12)
            out.assign(
              vec3(
                float(1)
                  .add(tone)
                  .add(beds)
                  .add(faded(p, 4.5, 75).mul(0.08))
                  .mul(float(1).sub(joint.mul(0.3))),
              ),
            )
          })
      })
    })
    return out
  })()
}

/** Where a vertex of the buildings is this year, and the height its building is cut off at. */
function raised() {
  const vex = terrainUniforms.verticalExaggeration
  const ground = attribute('ground', 'float')
  const up = positionLocal.z
  // Whole years, rounded back to them: interpolated across a face they come out a hair
  // off, and in the very year a part begins that would decide pixel by pixel.
  const years = floor(attribute('years', 'vec4').add(0.5))
  const y = modelUniforms.year
  const stands = y.greaterThanEqual(years.x).and(y.lessThanEqual(years.y))
  const unfinished = y.greaterThanEqual(years.z).and(y.lessThanEqual(years.w))
  // What a face is painted with (`SKIN`, below).
  const skin = attribute('skin', 'vec4')
  // Nudged up: interpolated across a face, a whole number can come out a hair under
  // itself, and floor to the surface before it.
  const look = skin.x.add(1e-3)
  const surface = floor(look.div(10))
  // Not standing this year: sunk well under the ground, where the terrain hides it.
  const sink = select(stands, float(0), float(40))
  const inField = (s: number) =>
    surface
      .greaterThan(s - 0.5)
      .and(surface.lessThan(s + 0.5))
      .and(fract(look).greaterThan(IN_FIELD - 0.25))
  const isPlot = inField(SKIN.beds)
  // A square's paving goes down as far as the loose slabs at its edges.
  const onEarth = look
    .greaterThan(ON_EARTH - 0.5)
    .and(look.lessThan(10))
    .or(inField(SKIN.paving))
  const position = vec3(
    positionLocal.x,
    positionLocal.y,
    ground
      .sub(sink)
      // Sculpted ground lies with the terrain round it, which is let down a little.
      .sub(
        select(
          surface.greaterThan(9.5).and(surface.lessThan(10.5)),
          planUniforms.under,
          float(0),
        ),
      )
      // What stands on the open earth goes down with it as far as it is drawn: its tile
      // lies lower again by a share of its size (terrain/material.ts).
      .sub(select(onEarth, earthDrop(), float(0)))
      .sub(select(isPlot, fieldDrop(), float(0)))
      .mul(vex)
      .add(up.mul(modelUniforms.grow)),
  )
  // Heights over the ground as built, before the model rises.
  const built = positionGeometry.z
  // Part-built (`Builder.finish`, `Builder.rise`): works in progress, or a shell left
  // by fire, are cut off at the height they had reached — open to the sky, as a
  // building going up or burnt out is — and a burnt one is blackened towards its top.
  // Works rise year by year from the height of their first year to that of their
  // last, a course of blocks at a time (works.ts `COURSE`).
  const part = attribute('part', 'vec2')
  const burnt = part.y.lessThan(-0.5)
  const span = years.w.sub(years.z).add(1)
  const done = clamp(y.sub(years.z).add(1).div(span), 0, 1)
  const risen = part.x.add(
    floor(mix(part.x, part.y, done).sub(part.x).div(COURSE).add(1e-3)).mul(COURSE),
  )
  const reached = select(done.greaterThan(0.999), part.y, risen)
  const cut = select(
    unfinished.and(part.x.lessThan(WHOLE_M)),
    select(burnt, part.x, reached).add(0.02),
    float(1e5),
  )
  return {
    position,
    built,
    cut,
    part,
    burnt,
    unfinished,
    stands,
    ground,
    vex,
    skin,
    look,
    surface,
    isPlot,
  }
}

/**
 * Marks a lit building's surfaces, just where the city shows them, in the alpha of the
 * frame (`FRAME`), for its outline and its glow (miniature.ts).
 */
function litMaterial(which: 'hovered' | 'open') {
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  mat.side = THREE.DoubleSide
  // A hair nearer the eye than the same faces in the city's own shader.
  mat.polygonOffset = true
  mat.polygonOffsetFactor = -1
  mat.polygonOffsetUnits = -4
  const { position, built, cut, stands } = raised()
  mat.positionNode = position
  mat.maskNode = built.lessThanEqual(cut).and(stands)
  alphaOnly(mat, FRAME[which])
  return mat
}

/** Has a material set the alpha of the frame, and leave its colour. */
function alphaOnly(mat: THREE.MeshBasicNodeMaterial, alpha: number) {
  mat.colorNode = vec4(0, 0, 0, alpha)
  mat.blending = THREE.CustomBlending
  mat.blendSrc = THREE.ZeroFactor
  mat.blendDst = THREE.OneFactor
  mat.blendSrcAlpha = THREE.OneFactor
  mat.blendDstAlpha = THREE.ZeroFactor
}

/** The whole frame marked as neither lit nor lettered, before what is lit is marked. */
function unlitSheet() {
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  mat.depthTest = false
  mat.vertexNode = vec4(positionGeometry.xy, 0, 1)
  alphaOnly(mat, FRAME.unlit)
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
  sheet.frustumCulled = false
  return sheet
}

/**
 * What the buildings are drawn with. `whole` is for those that nothing of is cut off or
 * fades out: a GPU can only pass over what is hidden behind a surface before shading it
 * where the shader never leaves a pixel of that surface out. `far` is for those so far off
 * that a pixel covers over `FAR_PX_M` metres: without the paint that has faded away by
 * then, which would slow the shader though none of it shows.
 */
function material(occlusion: Occlusion, viewM: F, { whole = false, far = false } = {}) {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 })
  // Built by hand, the geometry's winding is not consistent: both faces are drawn,
  // and three turns each face's normal towards the eye.
  mat.side = THREE.DoubleSide
  const {
    position,
    built,
    cut,
    part,
    burnt,
    unfinished,
    stands,
    ground,
    vex,
    skin,
    look,
    surface,
    isPlot,
  } = raised()
  mat.positionNode = position
  // A plot is bare ground, and casts no shadow on the ground round it.
  mat.castShadowPositionNode = vec3(
    position.xy,
    position.z.sub(select(isPlot, float(40), float(0))),
  )
  // Overhead there is no terrain to hide what is sunk.
  if (!whole)
    mat.maskNode = built
      .lessThanEqual(cut)
      .and(stands.or(modelUniforms.overhead.lessThan(0.5)))
      // A building site's ground stops, raggedly, where it is all turf, and the land's own
      // shows.
      .and(
        surface
          .lessThan(10.5)
          .or(look.greaterThan(110.5))
          .or(
            skin.w.greaterThan(
              seededNoise(vec2(skin.y, skin.z).div(1.7), 91).max(0).mul(0.3).add(0.06),
            ),
          ),
      )
  const soot = select(
    unfinished.and(burnt),
    mix(float(0.8), float(0.45), smoothstep(0, part.x.max(1), built)),
    float(1),
  )
  // Where a wall meets the ground it darkens, as a model's does; and wherever the
  // model overshadows itself, less of the sky's light reaches. Both by its height
  // over the ground under it, which is over its own ground but for a building that
  // stands on a terrace and hangs its front over lower ground (the Tabularium).
  const over = built.max(
    ground.sub(groundAt(positionWorld.x, positionWorld.y)).mul(vex).add(built),
  )
  const rest = look.sub(surface.mul(10))
  const kind = floor(rest)
  // Sculpted ground is the ground itself, and so is a building site's.
  const sculpted = surface.greaterThan(9.5).and(surface.lessThan(10.5))
  const raw = surface.greaterThan(10.5)
  const siteGround = raw.and(kind.lessThan(0.5))
  const foot = select(
    sculpted.or(siteGround),
    float(1),
    mix(float(0.92), float(1), smoothstep(0, 3, over)),
  )
  const open = occlusion.at(positionWorld.x, positionWorld.y, over)
  mat.aoNode = open
  // The houses' walls and roofs, painted (`SKIN`).
  const seed = fract(rest).div(0.9)
  const paint = select(
    surface.greaterThan(5.5),
    select(
      surface.greaterThan(6.5),
      vec3(
        select(
          surface.greaterThan(8.5),
          carvedPaint(kind, skin.y, skin.z, skin.w),
          select(
            surface.greaterThan(7.5),
            pavingPaint(skin.y, skin.z),
            blocksPaint(surface, kind, built),
          ),
        ),
      ),
      vec3(coursesPaint(ground.mul(vex).add(built))),
    ),
    select(
      surface.greaterThan(4.5),
      // Its use from nodes of its own: `kind`, first read inside a branch there, would be
      // worked out only in that branch, and be nothing for every wall.
      bedsPaint(
        surface,
        floor(skin.x.add(1e-3).sub(SKIN.beds * 10)),
        skin.y,
        skin.z,
        skin.w,
      ),
      select(
        surface.greaterThan(3.5),
        ashlarPaint(seed, skin.y, skin.z, skin.w, far),
        select(
          surface.greaterThan(2.5),
          vec3(roofPaint(surface, seed, skin.y, skin.z, skin.w, far)),
          select(
            surface.greaterThan(0.5),
            wallPaint(surface, kind, seed, skin.y, skin.z, skin.w, built, far),
            far ? vec3(1) : vec3(stonePaint(surface)),
          ),
        ),
      ),
    ),
  )
  mat.normalNode = select(
    surface.greaterThan(2.5).and(surface.lessThan(3.5)),
    roofRelief(skin.y),
    select(
      surface.greaterThan(8.5).and(surface.lessThan(9.5)).and(kind.lessThan(1.5)),
      fluteRelief(kind, skin.y, skin.z, skin.w),
      normalView,
    ),
  )
  // The relief under the city, washed over it at half strength, so the hills read
  // from above while the buildings keep their own colour and their real shadows
  // show the slopes.
  const washed = mix(float(1), reliefWash(positionWorld.x, positionWorld.y), 0.5)
  // Sculpted ground shades by its own slopes: the ground under it is let down.
  const wash = select(sculpted.or(siteGround), float(1), washed)
  const stored = attribute('colour', 'vec4')
  const level = floor(stored.w.mul(LEVELS).add(0.5)).toVarying()
  const lit = stored.xyz
    .mul(
      select(
        surface.greaterThan(9.5),
        select(
          sculpted,
          cragPaint(sculpted, skin.y, ground, skin.z),
          rawPaint(raw, kind, skin.y, skin.z, skin.w, far),
        ),
        paint,
      ),
    )
    .mul(foot)
    .mul(mix(float(1), open, 0.25))
    .mul(wash)
    .mul(soot)
  // A little haze with distance, as over a real city: what is far off is paler and
  // flatter, so the near streets stand out from the roofs behind them.
  const away = smoothstep(1.2, 3.5, cameraPosition.sub(positionWorld).length().div(viewM))
  const hazed = mix(lit, vec3(HAZE.r, HAZE.g, HAZE.b), away.mul(0.25))
  mat.colorNode = opaque(
    plaster(hazed, paledNear(level), foot.mul(mix(float(1), open, 0.3))),
  )
  if (whole) return mat
  // Whatever runs out to the edge of the modelled ground (an aqueduct across the
  // Campagna) fades out with it, dithered, rather than stopping in a cut.
  mat.opacityNode = plateMask(positionWorld.x, positionWorld.y, fwidth(positionWorld.x))
  mat.alphaHash = true
  return mat
}
