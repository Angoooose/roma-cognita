import * as THREE from 'three/webgpu'
import { DATA_RECT, ROOT, TILE_TEXELS } from '@roma-cognita/world'
import {
  createTerrainMaterial,
  noRoads,
  ROME_FROM_LEVEL,
  terrainUniforms,
  type TileTextures,
} from './material.ts'
import { evidenceUniforms } from '../rome/evidence.ts'
import { portraitUniforms } from '../rome/portrait.ts'
import { planUniforms } from '../rome/shading.ts'
import type { TileJob, TileResult } from './heightWorker.ts'
import type { MeshJob, MeshResult, PlateFrame } from './meshWorker.ts'
import { edgeOf, PATCH_INDICES } from './adaptive.ts'
import { fromHalf } from './half.ts'
import { free, freeOnceUploaded } from '../uploaded.ts'

/**
 * A quadtree of terrain tiles over the Albers plane.
 *
 * Selection is by screen-space texel size: a tile splits while one of its texels would
 * cover more than about a pixel. That keeps texel density roughly constant on screen at
 * every zoom and tilt, which is what makes the relief read the same at any scale.
 *
 * While a tile is loading, its nearest loaded ancestor stands in for it. Detail
 * therefore only ever arrives — the map never goes blank while zooming — which is the
 * "zooming in adds detail, never removes it" rule applied to loading.
 */

const TEXELS = TILE_TEXELS
/** Mesh segments per side. Lighting is per-texel, so the mesh can be coarser. */
const SEGMENTS = 64
/**
 * Over the model of Rome the mesh must follow the model's ground closely, which the
 * vertex shader lays at 4 m (rome/shading.ts `groundLift`), or the ground's big
 * triangles cut through the buildings. Tiles from this level that overlap its board
 * are drawn on a denser grid: 512 segments, about 7 m at the deepest level.
 */
const FINE_SEGMENTS = 512
const FINE_FROM_LEVEL = 9
/** That grid's stand-in, whole, until a tile's own mesh has been worked out. */
const FINE_AT_FIRST = 128
/**
 * How far, in device pixels, a tile's mesh may stand off its grid (adaptive.ts). Where
 * the ground is flatter than this shows, its quads are drawn as few large triangles.
 */
const MESH_ERROR_PX = 0.5
const MAX_LEVEL = 11
/** Split while a texel would cover more than this many device pixels. */
const SPLIT_TEXEL_PX = 1.25
const WORKERS = 4
const MAX_IN_FLIGHT = 12
/** How long after the last tile the workers that build them are kept, ms. */
const REST_MS = 10_000
const GPU_TILE_LIMIT = 220
/** How many levels below a missing tile to look for ready descendants to stand in. */
const STAND_IN_DEPTH = 3

/**
 * The scale, m per CSS px, that nothing of the plan of Rome shows beyond (its portrait
 * comes in last, rome/portrait.ts `SHOW_MPP`), and the most its ground stands over the
 * sea, metres as drawn.
 */
export const PLAN_SHOWS_MPP = 75
const ROME_TOP_M = 1000

type State = 'idle' | 'loading' | 'ready'

/** A tile's own mesh. */
interface TileMesh {
  patches?: MeshResult['patches']
  node: Node
  /** Its grid's vertices a side. */
  size: number
  geometry?: THREE.BufferGeometry
  /** What it was last asked for as: its limit and its ground. */
  mesh: string
  /** The number of that asking, until it is answered. */
  asked: number
}

interface Node {
  key: string
  level: number
  i: number
  j: number
  x0: number
  y0: number
  size: number
  state: State
  mesh?: THREE.Mesh
  textures?: TileTextures
  /** Whether the GPU has its heights. */
  uploaded?: boolean
  minHeight: number
  maxHeight: number
  lastUsed: number
  /** Device pixels one of its texels covered when last selected. */
  texelPx: number
  parent?: Node
  children?: Node[]
}

export interface TerrainStats {
  drawn: number
  ready: number
  loading: number
  queued: number
  maxLevelDrawn: number
}

export class TerrainTiles {
  readonly group = new THREE.Group()
  private root: Node
  private geometry = createGridGeometry(SEGMENTS)
  private fineAtFirst?: THREE.BufferGeometry
  /** Each grid's vertices, its tiles' meshes' in common: they differ in their index. */
  private grids = new Map<number, THREE.BufferGeometry>()
  private meshes = new Map<string, TileMesh>()
  private meshWorker: Worker
  private nextMesh = 1
  /** Set as a tile's mesh changes, until the next `update`. */
  private meshed = false
  /** The rectangle, plane metres, where tiles take the fine grid: the model's board. */
  private fineRect: [number, number, number, number] | null = null
  /** Built with the first tile, once the shared textures they read have loaded. */
  private materials?: ReturnType<typeof createMaterials>
  /** Whether the view is close enough for anything of the plan of Rome to show. */
  private planShows = false
  private workers: (Worker | undefined)[] = []
  private jobs = new Map<number, Node>()
  private nextJob = 1
  private queue: Node[] = []
  private frame = 0
  private frustum = new THREE.Frustum()
  private box = new THREE.Box3()
  private projScreen = new THREE.Matrix4()
  stats: TerrainStats = { drawn: 0, ready: 0, loading: 0, queued: 0, maxLevelDrawn: 0 }

  constructor() {
    this.root = makeNode(0, 0, 0, undefined)
    for (let i = 0; i < WORKERS; i++) this.worker(i)
    this.meshWorker = new Worker(new URL('./meshWorker.ts', import.meta.url), {
      type: 'module',
    })
    this.meshWorker.onmessage = (e: MessageEvent<MeshResult>) => this.onMesh(e.data)
  }

  /**
   * Nothing loading, nothing queued, and every selected tile drawn at its own level, on
   * its own mesh.
   */
  get idle() {
    return (
      this.jobs.size === 0 &&
      this.queue.length === 0 &&
      this.settled &&
      !this.meshed &&
      [...this.drawn].every((n) => !this.meshes.get(n.key)?.asked)
    )
  }
  private settled = false
  /**
   * How many levels the coarsest tile on screen is below the detail it is wanted at: 0
   * when every tile is drawn at its own, 1 when some stand-in is magnified twice, and so
   * on. Infinity while some part of the view has nothing loaded to draw at all.
   */
  lag = Infinity
  /** Each selected tile's lag, as `lag` is for the worst of them. */
  private lags: number[] = []

  /** The share of the selected tiles drawn no more than `levels` coarser than their own. */
  coverage(levels: number) {
    if (!this.lags.length) return 0
    return this.lags.filter((l) => l <= levels).length / this.lags.length
  }
  private drawn = new Set<Node>()
  /** The tiles the view calls for, loaded or not. */
  private selected: Node[] = []

  /**
   * Starts loading the tiles for a view that cannot be drawn yet, for the map's first to
   * come in along with the rest of its data and not after it.
   */
  preload(camera: THREE.PerspectiveCamera, viewportPx: number) {
    const selected: Node[] = []
    this.queue = []
    this.updateFrustum(camera)
    this.select(this.root, camera.position, focalOf(camera, viewportPx), selected)
    for (const node of selected) this.enqueue(node)
    this.pump(camera.position)
  }

  private updateFrustum(camera: THREE.PerspectiveCamera) {
    this.projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.projScreen)
  }

  /**
   * Selects, loads and shows the tiles for this view. True when the set of tiles drawn
   * changed — a tile arrived or was swapped for another level — so the map knows the
   * picture needs drawing again.
   */
  update(camera: THREE.PerspectiveCamera, viewportPx: number, pixelRatio: number): boolean {
    this.frame++
    this.updateFrustum(camera)
    const focalPx = focalOf(camera, viewportPx)
    // No ground is nearer than the camera is high (that round Rome is low).
    const nearestMpp = ((camera.position.z - ROME_TOP_M) / focalPx) * pixelRatio
    this.planShows = nearestMpp < PLAN_SHOWS_MPP

    // The queue is rebuilt from the current view every frame. Keeping requests from
    // earlier frames loads every intermediate level passed through on a fast zoom, and
    // the tiles actually on screen wait behind them.
    this.queue = []
    const selected: Node[] = []
    this.select(this.root, camera.position, focalPx, selected)
    this.selected = selected

    // Stand-ins. A tile that is not ready yet is covered by whatever is loaded around it:
    // its ready descendants (what zooming out leaves behind — the sharpest thing we
    // have) and, underneath them, its nearest ready ancestor to fill any gaps. Taking
    // only the ancestor, as this once did, magnified a tile several levels too coarse
    // on every zoom-out: blurred terrain, rivers a kilometre wide.
    // Overlaps are settled by depth, not by hiding: coarser tiles sit a hair lower
    // (see `standInDrop` in material.ts), so wherever both are drawn the finer wins.
    const draw = new Set<Node>()
    let settled = true
    const lags: number[] = []
    for (const node of selected) {
      if (node.state === 'ready') {
        draw.add(node)
        lags.push(0)
        continue
      }
      settled = false
      this.enqueue(node)
      let a: Node | undefined = node.parent
      while (a && a.state !== 'ready') a = a.parent
      if (a) draw.add(a)
      lags.push(a ? node.level - a.level : Infinity)
      collectReady(node, STAND_IN_DEPTH, draw)
    }
    this.settled = settled
    this.lags = lags
    this.lag = Math.max(0, ...lags)

    const changed =
      this.meshed ||
      draw.size !== this.drawn.size ||
      [...draw].some((n) => !this.drawn.has(n))
    this.meshed = false
    this.drawn = draw

    let maxLevelDrawn = 0
    for (const child of this.group.children) child.visible = false
    for (const node of draw) {
      node.mesh!.visible = true
      node.mesh!.geometry = this.geometryFor(node)
      const material = this.materialFor(node).material
      const patches = this.meshes.get(node.key)?.patches
      if (patches && this.isFine(node)) {
        this.drawPatches(node, patches)
        node.mesh!.material = [material]
      } else node.mesh!.material = material
      node.lastUsed = this.frame
      maxLevelDrawn = Math.max(maxLevelDrawn, node.level)
    }

    this.pump(camera.position)
    this.evict()

    let ready = 0
    for (const child of this.group.children) if (child.userData.ready) ready++
    this.stats = {
      drawn: draw.size,
      ready,
      loading: this.jobs.size,
      queued: this.queue.length,
      maxLevelDrawn,
    }
    return changed
  }

  /** Tiles over the plan of Rome's plate take the fine grid from now on, those loaded too. */
  setPlan(plate: PlateFrame) {
    const { x0, y1, texel, width, height } = plate
    this.fineRect = [x0, y1 - height * texel, x0 + width * texel, y1]
    this.askMesh({ do: 'plate', plate })
    for (const [key, m] of this.meshes)
      if (this.isFine(m.node)) {
        this.meshes.delete(key)
        this.askMesh({ do: 'drop', key })
      }
  }

  /** Whether the tile overlaps the plan of Rome, the fine rectangle. */
  private overlapsPlan(node: Node) {
    const r = this.fineRect
    return (
      !!r &&
      node.x0 < r[2] &&
      node.x0 + node.size > r[0] &&
      node.y0 < r[3] &&
      node.y0 + node.size > r[1]
    )
  }

  /** The material with the plan of Rome in it only where some of it is to be drawn. */
  private materialFor(node: Node) {
    const m = (this.materials ??= createMaterials())
    return this.planShows && node.level >= ROME_FROM_LEVEL && this.overlapsPlan(node)
      ? m[this.standingBuilt ? romeMaterial() : 'rome']
      : m.plain
  }

  /**
   * Whether the shader of `standing` is built. Taken to be until the first view's are
   * (`samples`), which it is among if that calls for it: nothing is drawn before then.
   */
  private standingBuilt = true

  /**
   * A mesh in each material that a shader is to be built for: those the view last given to
   * `update` calls for, before anything is drawn; those that any other may, as soon as the
   * map has settled; and the one over Rome that is left, which only makes the map quicker
   * or a filter's first use smoother, in its own time. Each takes the page about a second.
   */
  samples(which: 'view' | 'any' | 'left'): THREE.Object3D[] {
    const { plain, standing, rome } = (this.materials ??= createMaterials())
    const used =
      which === 'view'
        ? [...new Set(this.selected.map((n) => this.materialFor(n)))]
        : which === 'any'
          ? // The first view's among them, which cost nothing again.
            [plain, this.standingBuilt ? standing : rome]
          : [this.standingBuilt ? rome : standing]
    if (which === 'view') this.standingBuilt = used.includes(standing)
    return used.map(({ material }) => {
      const mesh = new THREE.Mesh(this.geometry, material)
      mesh.frustumCulled = false
      return mesh
    })
  }

  /** From now on Rome is drawn with `standing` where it can be, its shader being built. */
  useStanding() {
    this.standingBuilt = true
  }

  private worker(i: number) {
    let w = this.workers[i]
    if (!w) {
      w = new Worker(new URL('./heightWorker.ts', import.meta.url), { type: 'module' })
      w.onmessage = (e: MessageEvent<TileResult>) => this.onResult(e.data)
      this.workers[i] = w
    }
    return w
  }

  /**
   * Lets the workers go once no tile has been wanted in a while. What they decode piles up
   * in each until it is collected, which a worker with nothing to do never comes to.
   */
  private rest() {
    clearTimeout(this.resting)
    this.resting = setTimeout(() => {
      if (this.jobs.size) return
      for (const w of this.workers.splice(0)) w?.terminate()
    }, REST_MS)
  }
  private resting: ReturnType<typeof setTimeout> | undefined

  private isFine(node: Node) {
    return node.level >= FINE_FROM_LEVEL && this.overlapsPlan(node)
  }

  private askMesh(job: MeshJob) {
    this.meshWorker.postMessage(
      job,
      job.do === 'tile' ? { transfer: [job.heights.buffer] } : {},
    )
  }

  /**
   * The tile's mesh as it stands, asking for the one its scale calls for if it is
   * another. Until its first has come, it is drawn on the whole grid.
   */
  private geometryFor(node: Node) {
    const fine = this.isFine(node)
    let m = this.meshes.get(node.key)
    if (!m) {
      this.meshes.set(node.key, (m = { node, size: 0, mesh: '', asked: 0 }))
      m.size = (fine ? FINE_SEGMENTS : SEGMENTS) + 1
      const texture = node.textures!.terrain.image.data as unknown as Uint16Array
      const heights = new Float32Array(TEXELS * TEXELS)
      for (let k = 0; k < heights.length; k++) heights[k] = fromHalf(texture[k * 4])
      if (node.uploaded) free(node.textures!.terrain)
      this.askMesh({
        do: 'tile',
        key: node.key,
        x0: node.x0,
        y0: node.y0,
        side: node.size,
        heights,
        texels: TEXELS,
        size: m.size,
        laid: fine,
      })
    }
    if (!m.asked) {
      // In whole steps of twice as much, so a mesh lasts while the view moves a little.
      const mpp = node.size / (TEXELS - 1) / Math.max(node.texelPx, 1e-6)
      const step = Math.floor(
        Math.log2((MESH_ERROR_PX * mpp) / terrainUniforms.verticalExaggeration.value),
      )
      const flatten = planUniforms.flatten.value
      const ground = !fine || flatten === 0 ? 'own' : flatten === 1 ? 'laid' : 'between'
      const mesh = `${step} ${ground}`
      if (mesh !== m.mesh) {
        m.mesh = mesh
        m.asked = this.nextMesh++
        const [key, id] = [node.key, m.asked]
        this.askMesh({ do: 'mesh', key, limit: 2 ** step, ground, id })
      }
    }
    if (m.geometry) return m.geometry
    return fine ? (this.fineAtFirst ??= createGridGeometry(FINE_AT_FIRST)) : this.geometry
  }

  private onMesh({ key, id, index, patches }: MeshResult) {
    const m = this.meshes.get(key)
    if (!m || m.asked !== id) return
    m.asked = 0
    this.meshed = true
    if (!index) return
    if (!m.geometry) {
      let grid = this.grids.get(m.size)
      if (!grid) this.grids.set(m.size, (grid = createGridGeometry(m.size - 1)))
      m.geometry = new THREE.BufferGeometry()
      for (const [name, a] of Object.entries(grid.attributes))
        m.geometry.setAttribute(name, a)
    }
    // Its buffer is kept while the next mesh fits it: three only lets go of one with
    // its whole geometry, whose vertices all the others share.
    const held = m.geometry.index
    if (held && held.array.length >= index.length) {
      held.array.set(index)
      held.clearUpdateRanges()
      held.addUpdateRange(0, index.length)
      held.needsUpdate = true
    } else {
      const roomy = new (index.constructor as typeof Uint32Array)(
        Math.ceil(index.length * 1.5),
      )
      roomy.set(index)
      m.geometry.setIndex(new THREE.BufferAttribute(roomy, 1))
    }
    m.patches = patches
    m.geometry.setDrawRange(0, index.length)
  }

  /** Combine adjacent visible patches into one draw. Include the full skirt depth
   * and every height the plate can encode, including ground altered by year. */
  private drawPatches(node: Node, patches: NonNullable<MeshResult['patches']>) {
    const { x0, y0, size } = node
    const geometry = node.mesh!.geometry
    geometry.clearGroups()
    const low = Math.min(0, node.minHeight * 1.5) - size * 0.04 - 10
    const high = Math.max(ROME_TOP_M, node.maxHeight * 1.5 + 10)
    let start = -1
    let end = 0
    for (const p of patches) {
      this.box.min.set(x0 + p.x0 * size - 1, y0 + p.y0 * size - 1, low)
      this.box.max.set(x0 + p.x1 * size + 1, y0 + p.y1 * size + 1, high)
      if (!this.frustum.intersectsBox(this.box)) continue
      // Draw through short gaps to avoid another draw call for a patch or two.
      if (start < 0 || p.start - end > 2 * PATCH_INDICES) {
        if (start >= 0) geometry.addGroup(start, end - start, 0)
        start = p.start
      }
      end = p.end
    }
    if (start >= 0) geometry.addGroup(start, end - start, 0)
  }

  private select(node: Node, eye: THREE.Vector3, focalPx: number, out: Node[]) {
    if (!intersectsData(node)) return
    const zMax = node.state === 'ready' ? node.maxHeight * 1.5 + 10 : 6000
    const zMin =
      node.state === 'ready' ? Math.min(node.minHeight * 1.5, 0) - node.size * 0.01 : -500
    this.box.min.set(node.x0, node.y0, zMin)
    this.box.max.set(node.x0 + node.size, node.y0 + node.size, zMax)
    if (!this.frustum.intersectsBox(this.box)) return

    const dist = Math.max(1, this.box.distanceToPoint(eye))
    const texelPx = (node.size / (TEXELS - 1) / dist) * focalPx
    node.texelPx = texelPx
    if (texelPx > SPLIT_TEXEL_PX && node.level < MAX_LEVEL) {
      // Ancestors on the view's path are in use even when not drawn: they are the
      // stand-ins in waiting. Left to age, eviction would drop them and the next frame
      // load them again, so a view needing near the limit would never stop loading.
      node.lastUsed = this.frame
      node.children ??= split(node)
      for (const child of node.children) this.select(child, eye, focalPx, out)
      // Ancestors on the path to the view load first (the queue is coarse-first), so a
      // fast zoom gets a sharper stand-in at every step instead of one long blur.
      this.enqueue(node)
      return
    }
    out.push(node)
  }

  private enqueue(node: Node) {
    if (node.state === 'idle') this.queue.push(node)
  }

  private pump(eye: THREE.Vector3) {
    if (this.queue.length === 0) return
    // Coarse first, so there is always something to stand in; then nearest first.
    this.queue.sort((a, b) => a.level - b.level || distTo(a, eye) - distTo(b, eye))
    while (this.jobs.size < MAX_IN_FLIGHT && this.queue.length) {
      const node = this.queue.shift()!
      const id = this.nextJob++
      node.state = 'loading'
      this.jobs.set(id, node)
      const job: TileJob = { id, level: node.level, i: node.i, j: node.j }
      // Route neighbours to the same worker so they share its source-tile cache.
      const w = hash(
        node.level,
        Math.floor(node.x0 / (node.size * 4)),
        Math.floor(node.y0 / (node.size * 4)),
      )
      this.worker(w % WORKERS).postMessage(job)
    }
  }

  private onResult(r: TileResult) {
    const node = this.jobs.get(r.id)
    if (!node) return
    this.jobs.delete(r.id)
    if (!this.jobs.size) this.rest()
    const textures: TileTextures = {
      terrain: dataTexture(r.terrain, THREE.RGBAFormat),
      water: dataTexture(r.water, THREE.RGBAFormat),
      politics: dataTexture(r.politics, THREE.RGBAFormat),
      roads: r.roads ? dataTexture(r.roads, THREE.RGFormat) : noRoads,
    }
    for (const t of [textures.water, textures.politics]) freeOnceUploaded(t)
    if (r.roads) freeOnceUploaded(textures.roads)
    // The tile's mesh is worked out from its heights too (`geometryFor`).
    node.uploaded = false
    freeOnceUploaded(textures.terrain, () => {
      node.uploaded = true
      if (this.meshes.has(node.key)) free(textures.terrain)
    })
    node.textures = textures
    // Given its material as it is drawn: that reads textures which may yet be loading.
    const mesh = new THREE.Mesh(this.geometry)
    node.mesh = mesh
    mesh.onBeforeRender = () => this.materialFor(node).bind(node, textures)
    mesh.position.set(node.x0, node.y0, 0)
    mesh.scale.set(node.size, node.size, 1)
    mesh.frustumCulled = false
    mesh.visible = false
    mesh.userData.ready = true
    this.group.add(mesh)

    node.minHeight = r.minHeight
    node.maxHeight = r.maxHeight
    node.state = 'ready'
    node.lastUsed = this.frame
  }

  private evict() {
    const ready: Node[] = []
    walk(this.root, (n) => {
      if (n.state === 'ready') ready.push(n)
    })
    if (ready.length <= GPU_TILE_LIMIT) return
    ready.sort((a, b) => a.lastUsed - b.lastUsed)
    for (const n of ready.slice(0, ready.length - GPU_TILE_LIMIT)) {
      // Never evict the top of the tree: it is the stand-in of last resort.
      if (n.level <= 2 || n.lastUsed === this.frame) continue
      this.group.remove(n.mesh!)
      for (const t of Object.values(n.textures!)) if (t !== noRoads) t.dispose()
      n.mesh = n.textures = undefined
      n.state = 'idle'
      if (this.meshes.delete(n.key)) this.askMesh({ do: 'drop', key: n.key })
    }
  }

  dispose() {
    clearTimeout(this.resting)
    for (const w of this.workers) w?.terminate()
    walk(this.root, (n) => {
      for (const t of Object.values(n.textures ?? {})) if (t !== noRoads) t.dispose()
    })
    for (const m of Object.values(this.materials ?? {})) m.material.dispose()
    this.geometry.dispose()
    this.meshWorker.terminate()
    this.fineAtFirst?.dispose()
    for (const g of this.grids.values()) g.dispose()
  }
}

const createMaterials = () => ({
  plain: createTerrainMaterial(TEXELS, null),
  // Over Rome: once its model stands, and whatever is shown.
  standing: createTerrainMaterial(TEXELS, {}),
  rome: createTerrainMaterial(TEXELS, { portrait: true, evidence: true }),
})

/** The lighter of the materials over Rome that has all that shows in this frame's view. */
function romeMaterial() {
  const portrait = portraitUniforms.ready.value > 0 && planUniforms.meshShown.value < 1
  const plaster = evidenceUniforms.paled.some((u) => u.value > 0)
  return portrait || plaster ? 'rome' : 'standing'
}

/** The camera's focal length in the viewport's pixels. */
const focalOf = (camera: THREE.PerspectiveCamera, viewportPx: number) =>
  viewportPx / (2 * Math.tan((camera.fov * Math.PI) / 360))

function makeNode(level: number, i: number, j: number, parent: Node | undefined): Node {
  const size = ROOT.size / 2 ** level
  return {
    key: `${level}/${i}/${j}`,
    level,
    i,
    j,
    x0: ROOT.x + i * size,
    y0: ROOT.y + j * size,
    size,
    state: 'idle',
    minHeight: 0,
    maxHeight: 0,
    lastUsed: 0,
    texelPx: 0,
    parent,
  }
}

function split(n: Node): Node[] {
  const [l, i, j] = [n.level + 1, n.i * 2, n.j * 2]
  return [
    makeNode(l, i, j, n),
    makeNode(l, i + 1, j, n),
    makeNode(l, i, j + 1, n),
    makeNode(l, i + 1, j + 1, n),
  ]
}

function dataTexture(data: Uint16Array, format: THREE.PixelFormat) {
  const tex = new THREE.DataTexture(data, TEXELS, TEXELS, format, THREE.HalfFloatType)
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
  tex.generateMipmaps = false
  tex.colorSpace = THREE.NoColorSpace
  tex.needsUpdate = true
  return tex
}

function collectReady(n: Node, depth: number, out: Set<Node>) {
  if (!n.children || depth === 0) return
  for (const c of n.children) {
    if (c.state === 'ready') out.add(c)
    else collectReady(c, depth - 1, out)
  }
}

function walk(n: Node, fn: (n: Node) => void) {
  fn(n)
  if (n.children) for (const c of n.children) walk(c, fn)
}

function intersectsData(n: Node) {
  return (
    n.x0 < DATA_RECT.maxX &&
    n.x0 + n.size > DATA_RECT.minX &&
    n.y0 < DATA_RECT.maxY &&
    n.y0 + n.size > DATA_RECT.minY
  )
}

function distTo(n: Node, eye: THREE.Vector3) {
  const cx = n.x0 + n.size / 2 - eye.x
  const cy = n.y0 + n.size / 2 - eye.y
  return cx * cx + cy * cy
}

function hash(a: number, b: number, c: number) {
  return Math.abs((a * 73856093) ^ (b * 19349663) ^ (c * 83492791))
}

/**
 * A unit grid in (u, v) with a skirt: an extra ring of vertices along the edge whose z
 * is -1, which the material pushes down by the tile's skirt depth. Skirts hide the
 * hairline cracks where tiles of different levels meet, and with a mostly top-down
 * camera they are never seen side-on.
 */
function createGridGeometry(segments: number) {
  const n = segments + 1
  // Walked once, anticlockwise, dropping a skirt vertex under each.
  const ring = edgeOf(n)
  const base = n * n
  const count = base + ring.length
  const positions = new Float32Array(count * 3)
  const uvs = new Float32Array(count * 2)
  for (let v = 0; v < count; v++) {
    const on = v < base ? v : ring[v - base]
    positions[v * 3] = uvs[v * 2] = (on % n) / segments
    positions[v * 3 + 1] = uvs[v * 2 + 1] = Math.floor(on / n) / segments
    positions[v * 3 + 2] = v < base ? 0 : -1
  }
  const index = new (count > 65535 ? Uint32Array : Uint16Array)(
    (segments * segments + ring.length) * 6,
  )
  let o = 0
  const quad = (a: number, b: number, c: number, d: number, e: number, f: number) => {
    index[o++] = a
    index[o++] = b
    index[o++] = c
    index[o++] = d
    index[o++] = e
    index[o++] = f
  }
  for (let r = 0; r < segments; r++) {
    for (let c = 0; c < segments; c++) {
      const a = r * n + c
      quad(a, a + 1, a + n, a + 1, a + n + 1, a + n)
    }
  }
  for (let k = 0; k < ring.length; k++) {
    const a = ring[k]
    const b = ring[(k + 1) % ring.length]
    const sa = base + k
    const sb = base + ((k + 1) % ring.length)
    quad(a, sa, b, b, sa, sb)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  // Straight up: what the model of Rome's shadow is taken a little off the ground by
  // (rome/sun.ts). The relief is lit from its texels.
  const up = new Float32Array(positions.length)
  for (let k = 2; k < up.length; k += 3) up[k] = 1
  g.setAttribute('normal', new THREE.BufferAttribute(up, 3))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  return g
}
