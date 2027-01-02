import * as THREE from 'three/webgpu'
import './branches.ts'
import { MapCamera, type CameraState } from './camera/MapCamera.ts'
import { freeOnceUploaded } from './uploaded.ts'
import { PLAN_SHOWS_MPP, TerrainTiles } from './terrain/TerrainTiles.ts'
import { terrainTextures, terrainUniforms } from './terrain/material.ts'
import { PaperLayer } from './edge/PaperLayer.ts'
import { PAPER_HEX } from './edge/paper.ts'
import {
  PoliticalLayer,
  politicsUniforms,
  type PoliticalHit,
} from './politics/PoliticalLayer.ts'
import { LabelLayer, labelUniforms, setKnockouts } from './labels/LabelLayer.ts'
import {
  type Box,
  PlaceLayer,
  placeUniforms,
  SEAT_MPP,
  type PlaceHit,
} from './labels/PlaceLayer.ts'
import { ROAD_MPP, roadUniforms } from './roads/shading.ts'
import type { ClaimKind } from './politics/PoliticalLayer.ts'
import { type Evidence, showEvidence, tickEvidence } from './rome/evidence.ts'
import { PlanLayer, PLAN_MPP } from './rome/PlanLayer.ts'
import { firstMet } from './rome/ceiling.ts'
import { type Files, MODEL_MPP, ModelLayer, modelUniforms } from './rome/ModelLayer.ts'
import { SHOW_MPP } from './rome/portrait.ts'
import { Pace } from './pace.ts'
import { planUniforms } from './rome/shading.ts'
import { Miniature } from './rome/miniature.ts'
import { entries, frame, hitFor, type MapRef } from './find.ts'

/** The screen's right in the world, reused each frame. */
const SCREEN_RIGHT = new THREE.Vector3()
/** How long the map has been still for before `finish` takes the page up, ms. */
const QUIET_MS = 2000
/**
 * Where the zoom in on Rome is held until the city is ready (`holdAtRome`), m per CSS px:
 * a little before any of it shows, whose first draw would otherwise freeze the page.
 */
const HOLD_MPP = PLAN_SHOWS_MPP * 1.08
/** How near the zoom goes on to by itself: the whole city, standing. */
const HOLD_TO_MPP = 8
/** How long a hold lasts at most, ms, should the city never come. */
const HOLD_MAX_MS = 8000
/** How long after a hold begins the page may be taken up, ms: what tells of it is set off. */
const HOLD_SHOWN_MS = 150
/** Higher than anything in the model of Rome stands over the sea, metres. */
const MODEL_TOP_M = 140
/** How finely what is drawn behind a name is looked for, metres (`met`). */
const LABEL_STEP_M = 1.5
/** How long between looks at what is under the cursor, ms. */
const HOVER_MS = 50
/** How far beside the cursor a building is still found, px, and which ways it is looked for. */
const BESIDE_PX = 6
const BESIDE = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
]
/** The most frames given to the GPU and not finished before another is drawn. */
const MOST_WAITING = 2
/** How much nearer the eye a generated building is, metres, to be what is pointed at. */
const IN_FRONT_M = 4
/** How strongly fills cover the ground, at least, while the legend shows one kind. */
const HELD_FILL = 0.72
/** Which marks are drawn at this zoom, of those that are not drawn at every zoom. */
export interface MarksShown {
  /** Kingdoms drawn by their seat. */
  seats: boolean
  roads: boolean
}

export interface RomeMapOptions {
  camera: CameraState
  /** Force the WebGL2 backend, to check the fallback renders the same picture. */
  forceWebGL?: boolean
  /** What of Rome is drawn from files made ahead of time (rome/baked.ts). */
  files?: Files
  /**
   * Called as the data the first frame needs arrives, with the share of it loaded, 0
   * to 1. The terrain comes after; `coverage` follows that.
   */
  onProgress?: (loaded: number) => void
}

export interface FrameStats {
  /** Smoothed CPU+submit time per frame, ms. */
  frameMs: number
  fps: number
  drawCalls: number
  triangles: number
}

/**
 * Whether the browser is one of WebKit's (Safari, and every browser on an iPhone) with
 * WebGPU. It takes some ten times as long as others to draw the city into a multisampled
 * target, so its edges are smoothed by adding frames up instead (rome/miniature.ts).
 */
const SLOW_SAMPLES = 'GestureEvent' in globalThis && !!globalThis.navigator?.gpu

/**
 * The map. Framework-free: it owns a canvas inside the container it is given, and
 * apps drive it through methods and events (DESIGN.md §9). The spike exposes only
 * the camera and the stats the debug panel needs.
 */
export class RomeMap {
  readonly renderer: THREE.WebGPURenderer
  readonly scene = new THREE.Scene()
  readonly view: MapCamera
  readonly terrain = new TerrainTiles()
  readonly politics = new PoliticalLayer()
  readonly labels = new LabelLayer()
  readonly places = new PlaceLayer()
  readonly plan = new PlanLayer()
  readonly model = new ModelLayer()
  private miniature: Miniature
  /**
   * Called when the model of Rome comes up out of the board, or goes back into it,
   * so the legend can key it (DESIGN.md §7.7).
   */
  onModel?: (shown: boolean) => void
  /** Called when the zoom in on Rome is held until the city is ready, and when it goes on. */
  onHold?: (held: boolean) => void
  /** Called when the zoom brings in or drops a kind of mark, so the legend can key it. */
  onMarks?: (marks: MarksShown) => void
  marks: MarksShown = { seats: false, roads: false }
  private cameraListeners = new Set<() => void>()
  private modelShown = false
  /** Built in `create`, once the known-world texture it browns from has loaded. */
  private paper?: PaperLayer
  frame: FrameStats = { frameMs: 0, fps: 0, drawCalls: 0, triangles: 0 }
  private resizeObserver: ResizeObserver
  private lastTime = performance.now()
  private dirty = true

  static async create(container: HTMLElement, opts: RomeMapOptions) {
    const map = new RomeMap(container, opts)
    // The model of Rome is built in the background (rome/modelWorker.ts), unless the
    // first view is close enough in to show it.
    const drawing = map.renderer.init()
    const model = map.model.load(
      drawing.then(() => map.renderer),
      opts.files,
    )
    const close = opts.camera.distance < map.view.distanceFor(MODEL_MPP[0])
    const loads: Promise<unknown>[] = [
      drawing,
      loadDataTextures(),
      map.politics.load(),
      map.labels.load(),
      map.places.load(),
      map.plan.load(),
    ]
    map.preloadTerrain()
    let loaded = 0
    opts.onProgress?.(0)
    const needed = close ? [...loads, model] : loads
    for (const l of needed) l.then(() => opts.onProgress?.(++loaded / needed.length))
    await Promise.all(loads)
    // The plan lets the camera closer than the terrain alone would: the view asked for
    // was clamped before it loaded, so it is asked for again.
    map.view.state.distance = opts.camera.distance
    map.view.apply()
    if (map.plan.frame) map.terrain.setPlan(map.plan.frame)
    if (close) {
      // The ground's shaders take the page a second or so, which it has to spare while
      // the model is built. `open` finds them ready.
      map.updateTerrain()
      map.compile(map.terrain.samples('view'))
      await model
    }
    map.holdAtRome()
    // Rome's monuments hang on the model's ground, and on their roofs while it stands.
    const anchorOf = map.places.anchorOf
    map.places.anchorOf = (p) => {
      if (p.within !== 'roma') return anchorOf(p)
      // Its own roof's, not a taller neighbour's: by where it is drawn, or its outline.
      const own =
        map.model.drawnAt(p.id, p.x, p.y, map.year) !== undefined
          ? (x: number, y: number) => !!map.model.drawnAt(p.id, x, y, map.year)
          : map.plan.covers(p.id, p.x, p.y) === undefined
            ? undefined
            : (x: number, y: number) => !!map.plan.covers(p.id, x, y)
      const on = map.model.seatOf(p.id, p.x, p.y)
      const anchor = map.model.anchor(...on, own)
      return anchor ? { ...anchor, on } : anchorOf(p)
    }
    map.places.breadthOf = (id) => map.model.breadthOf(id)
    map.places.seenAt = (x, y) => {
      if (!map.modelShown) return null
      const at = map.met(map.view.rayThrough(x, y), LABEL_STEP_M)
      if (!at || !map.model.standsAt(at.x, at.y)) return null
      const id = map.model.buildingAt(at.x, at.y, map.year)
      return { id, away: at.distanceTo(map.view.camera.position) }
    }
    // The city from overhead, for the map further out (rome/portrait.ts), drawn again
    // for each year's buildings.
    map.model.onTile = () => (map.dirty = true)
    map.model.onShaded = () => {
      map.portraitDue = true
      map.places.invalidate()
      map.dirty = true
    }
    model.then(() => {
      if (map.plan.ground) map.model.buildGround(map.plan.ground)
      map.model.setBeyond((x, y) => map.plan.beyond(x, y))
      map.portraitDue = true
      map.places.invalidate()
      map.dirty = true
    })
    map.paper = new PaperLayer()
    map.scene.add(map.paper.mesh)
    map.labels.setYear(map.politics.year, false)
    if (map.plan.setYear(map.politics.year)) map.model.groundMoved(map.politics.year)
    map.model.setYear(map.politics.year)
    map.renderer.setAnimationLoop(() => map.tick())
    return map
  }

  /**
   * Builds, in the background, the shaders the map needs over Rome: the ground's, and the
   * model's own. Otherwise the first frame there stalls for a second or more to build
   * them. Done once the first view has settled, when the terrain's material exists.
   */
  private prewarmed = false
  private async prewarm() {
    this.prewarmed = true
    await this.compileForModel([
      ...this.terrain.samples('any'),
      ...this.model.citySamples(),
    ])
    this.model.useAll()
    this.warm = true
    this.dirty = true
  }
  /** Once all of `prewarm`'s shaders are built. */
  private warm = false

  /**
   * The shader left over (TerrainTiles `samples`), once nothing has moved for a while: the
   * page is held up as it is put together, which is not to be in the middle of a zoom.
   */
  private finished = false
  /** Once that is built too. */
  private complete = false
  private async finish() {
    this.finished = true
    await this.compile(this.terrain.samples('left'))
    this.terrain.useStanding()
    this.complete = true
    this.dirty = true
  }

  /** `compile` with the model's own shaders among them. */
  private compileForModel(samples: THREE.Object3D[]) {
    const g = this.model.group
    const shown = g.visible
    g.visible = true
    const built = this.compile(samples)
    g.visible = shown
    return built
  }

  /** Builds the shaders of all that is visible, and of `samples`, off the main thread. */
  private compile(samples: THREE.Object3D[]) {
    this.scene.add(...samples)
    const built = this.miniature.compile()
    this.scene.remove(...samples)
    return built.catch(() => {})
  }

  /**
   * The first view's shaders: nothing is drawn until they are built, but the terrain goes
   * on loading. Built as they are first drawn with, they would hold up the whole page.
   */
  private opening: 'due' | 'building' | 'done' = 'due'
  private async open() {
    this.opening = 'building'
    await this.compile(this.terrain.samples('view'))
    this.opening = 'done'
    this.dirty = true
  }

  /**
   * Builds the next of the two shaders of the ground over Rome, if the first view had none
   * of it. Each takes the page up for a second or so: to be called while nothing on it
   * moves, as under the frontispiece, or that second is taken from the way in to the city.
   */
  async prepare() {
    if (this.opening !== 'done' || !this.view.hold || this.finished) return
    if (this.groundBuilt) return this.finish()
    await this.compile(this.terrain.samples('any'))
    this.groundBuilt = true
  }
  /** Whether what is left for `prewarm` is only the model's own shaders, which are light. */
  private groundBuilt = false

  /** Whether the tiles drawn changed (TerrainTiles `update`). */
  private updateTerrain() {
    const ratio = this.renderer.getPixelRatio()
    return this.terrain.update(this.view.camera, this.container.clientHeight * ratio, ratio)
  }

  /** Loads the first view's terrain while there is nothing yet to draw it with. */
  private preloadTerrain() {
    const vpPx = this.container.clientHeight * this.renderer.getPixelRatio()
    const more = () => {
      if (this.opening !== 'due') return
      this.terrain.preload(this.view.camera, vpPx)
      setTimeout(more, 30)
    }
    more()
  }

  /**
   * Whether the city's portrait (rome/portrait.ts) is to be drawn, for the first time or
   * again: when the view comes to where it shows, or else once the map has settled.
   */
  private portraitDue = false
  private portraitShows(mpp: number) {
    return mpp < SHOW_MPP[0] && modelUniforms.grow.value < 1
  }

  /**
   * Holds the zoom in on Rome until the city's shaders are built and its portrait drawn,
   * for a reader who opens the map farther out and goes straight there.
   */
  private holdAtRome() {
    const { frame } = this.plan
    if (!frame) return
    const [across, down] = [frame.width * frame.texel, frame.height * frame.texel]
    const [cx, cy] = [frame.x0 + across / 2, frame.y1 - down / 2]
    const at = (x: number, y: number) => {
      const pitch = (this.view.state.pitch * Math.PI) / 180
      const floor = this.view.distanceFor(HOLD_MPP) / Math.cos(pitch)
      // As far off as Rome can be in view from there; past that, let down as gently.
      const off = Math.hypot(x - cx, y - cy) - Math.hypot(across, down) / 2 - floor * 0.6
      return floor * Math.min(1, Math.max(0, 1 - off / floor))
    }
    if (this.view.state.distance > at(this.view.state.x, this.view.state.y))
      this.view.hold = { at, to: this.view.distanceFor(HOLD_TO_MPP) }
  }

  /** When the zoom came to be held, or null. */
  private heldSince: number | null = null
  /** Lifts the hold once Rome is ready. Whether the page may be taken up for that now. */
  private holding(now: number) {
    if (this.view.isHeld !== (this.heldSince !== null)) {
      this.heldSince = this.view.isHeld ? now : null
      this.onHold?.(this.view.isHeld)
    }
    const held = this.heldSince === null ? Infinity : now - this.heldSince
    // One who waits already waits for the last shader too: built a little later, it would
    // hold up the page just as they look round the city.
    const waiting = this.heldSince !== null && held > HOLD_SHOWN_MS
    if (waiting && this.warm && !this.finished) this.finish()
    const ready =
      this.warm && !this.portraitDue && (this.heldSince === null || this.complete)
    const over = held > HOLD_MAX_MS && this.heldSince !== null
    if (this.view.hold && (ready || over)) {
      this.view.release()
      if (this.heldSince !== null) this.onHold?.(false)
      this.heldSince = null
    }
    return waiting && this.heldSince !== null
  }

  private container: HTMLElement

  private constructor(container: HTMLElement, opts: RomeMapOptions) {
    this.container = container
    this.renderer = new THREE.WebGPURenderer({
      antialias: opts.forceWebGL || !SLOW_SAMPLES,
      forceWebGL: opts.forceWebGL,
    })
    // Rome lies six hundred kilometres from the plane's origin, where the GPU's numbers go
    // by steps of 6 cm, near half a pixel close in: were the shader to put the view and
    // each mesh's place together, the city would tremble as the camera glides.
    this.renderer.highPrecision = true
    this.renderer.setPixelRatio(window.devicePixelRatio)
    // Only the model of Rome casts and takes shadows (rome/ModelLayer.ts).
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    // Past the last terrain tile: the paper the terrain fades into at the far margin, so
    // the edge of the data never shows.
    this.renderer.setClearColor(PAPER_HEX)
    container.appendChild(this.renderer.domElement)
    Object.assign(this.renderer.domElement.style, {
      display: 'block',
      width: '100%',
      height: '100%',
    })

    this.view = new MapCamera(this.renderer.domElement, opts.camera)
    this.view.onChange = () => {
      this.pace.moved(performance.now())
      this.dirty = true
      this.hoverDue = true
      for (const listen of this.cameraListeners) listen()
    }
    this.bindHover(this.renderer.domElement)
    const normal = this.view.minDistanceAt(0, 0)
    this.view.minDistanceAt = (x, y) => this.plan.minDistanceAt(x, y, normal)
    this.scene.add(this.terrain.group)
    this.scene.add(this.labels.group)
    this.scene.add(this.places.group)
    this.scene.add(this.model.group, this.model.lights)
    this.miniature = new Miniature(this.renderer, this.scene, this.view.camera, [
      this.labels.group,
      this.places.group,
    ])
    this.places.formOf = (id, year) => this.plan.formOf(id, year)
    this.places.seatColour = (polity, year) => this.politics.colourOf(polity, year)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.resize()
  }

  get backend(): 'WebGPU' | 'WebGL2' {
    // three exposes the backend class; WebGL is the fallback when WebGPU is unavailable.
    return (this.renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend
      ? 'WebGPU'
      : 'WebGL2'
  }

  private resize() {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    this.renderer.setSize(w, h, false)
    this.view.resize(w, h)
    this.dirty = true
  }

  private pace = new Pace()
  /** Whether the shadows were left behind by the last move (ModelLayer `fit`). */
  private unfitted = false
  /** Frames given to the GPU that it has not finished. */
  private waiting = 0

  /** WebGPU's queue, which says when the GPU has finished a frame; none on WebGL. */
  private get queue() {
    const { device } = this.renderer.backend as unknown as {
      device?: { queue: { onSubmittedWorkDone(): Promise<void> } }
    }
    return device?.queue
  }

  /** Times the frame just given to the GPU, for how finely to draw the next. */
  private timed(scale: number) {
    const given = performance.now()
    if (!this.queue) return
    this.waiting++
    const done = () => {
      this.waiting--
      this.pace.drawn(scale, given, performance.now())
    }
    this.queue.onSubmittedWorkDone().then(done, done)
  }

  /**
   * Runs every animation frame, but draws only when something changed: the camera, the
   * size, the year or its cross-fade, the settlements shown, or the tiles drawn. The map
   * is still — nothing on it animates on its own (DESIGN.md §7.2) — so at rest it
   * costs a few selection passes a second and no GPU work.
   */
  private tick() {
    const now = performance.now()
    this.view.step(now)
    // The WebGL fallback does not say when the GPU has finished: it always draws whole.
    const scale = this.queue ? this.pace.scale(now, this.renderer.getPixelRatio()) : 1
    // The camera has come to rest, and the last frame was drawn at less than the screen's.
    // Nor does a move end at once: its frames go on adding up until then.
    if (this.miniature.moving) this.dirty = true

    // Relief at the overview comes from coarse texels whose slopes are nearly flat, so
    // it is pushed harder the further out we are. Tuned by eye; a style-spec number.
    const mpp = this.view.metresPerPixel
    terrainUniforms.shadeExaggeration.value = Math.min(10, Math.max(1, (mpp / 30) ** 0.45))

    // Zoom tiers (DESIGN.md §7.6), continuous in log scale: flat political colour at the
    // overview, colour over the relief at regional scale, and close in the fill all but
    // gone, the border's glow carrying it instead.
    // The glow stays strong throughout; the contrast between it and a lighter interior
    // is what makes a border read as a border.
    // The fill holds through the regional scale, where a colour half gone to the ground
    // cannot be told from its neighbours', and while the legend shows one kind of ground.
    const tier = smoothstep(Math.log(100), Math.log(1400), Math.log(mpp))
    if (this.politics.tick(now)) this.dirty = true
    const fill = 0.1 + 0.72 * tier
    const hold = Math.max(0, HELD_FILL - fill) * this.politics.holdFills
    politicsUniforms.fill.value = fill + hold
    politicsUniforms.glow.value = 0.7
    const marks: MarksShown = {
      seats: mpp <= SEAT_MPP,
      roads: mpp <= ROAD_MPP,
    }
    const was = this.marks
    if (marks.seats !== was.seats || marks.roads !== was.roads) {
      this.marks = marks
      this.onMarks?.(marks)
    }
    if (tickEvidence(now)) {
      this.places.restate()
      this.dirty = true
    }
    if (this.labels.tick(now)) this.dirty = true
    labelUniforms.metresPerPixel.value = mpp
    // The screen's right on the ground, for the lettering to read left to right.
    const right = SCREEN_RIGHT.setFromMatrixColumn(this.view.camera.matrixWorld, 0)
    labelUniforms.right.value.set(right.x, right.y)
    roadUniforms.pixelRatio.value = this.renderer.getPixelRatio()
    planUniforms.pixelRatio.value = this.renderer.getPixelRatio()
    planUniforms.fineness.value = scale
    // The terrain lays itself smooth under the model as the board comes in (18–26 m/px),
    // and the model rises out of it (rome/ModelLayer.ts).
    const board = 1 - smoothstep(Math.log(18), Math.log(26), Math.log(mpp))
    if (board !== planUniforms.flatten.value) this.dirty = true
    planUniforms.flatten.value = board
    if (this.model.update(mpp)) this.dirty = true
    planUniforms.meshShown.value = this.model.group.visible ? modelUniforms.grow.value : 0
    placeUniforms.lift.value = this.model.group.visible ? modelUniforms.grow.value : 0
    const shown = modelUniforms.grow.value > 0.5
    if (shown !== this.modelShown) {
      this.modelShown = shown
      this.onModel?.(shown)
    }
    if (this.model.group.visible) {
      this.model.cull(this.view.camera, this.container.clientHeight, this.pace.moving(now))
      const target = new THREE.Vector3(this.view.state.x, this.view.state.y, 0)
      const moving = this.pace.moving(now)
      const fitted = this.model.fit(
        target,
        mpp * Math.max(this.container.clientWidth, this.container.clientHeight),
        mpp,
        moving,
      )
      if (!fitted) this.unfitted = true
      else if (this.unfitted) {
        this.unfitted = false
        this.dirty = true
      }
    }
    this.hover(now)
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    const cam = this.view.camera
    setKnockouts(this.places.knockouts(cam, w, h), w, h)
    if (
      this.places.update(
        cam,
        w,
        h,
        mpp,
        this.view.state.pitch,
        this.view.heading,
        this.politics.year,
        () => this.labels.obstacles(cam, w, h, mpp),
      )
    )
      this.dirty = true

    if (this.updateTerrain()) this.dirty = true
    if (this.opening === 'due') this.open()
    if (this.opening !== 'done') return
    // Whoever waits over Rome waits on these: they do not wait for the map to settle.
    const quiet = this.holding(now) || this.idle
    if (!this.prewarmed && (quiet || this.groundBuilt) && this.model.ready) this.prewarm()
    if (
      this.portraitDue &&
      (this.portraitShows(mpp) || (this.warm && (quiet || this.groundBuilt)))
    ) {
      this.portraitDue = false
      this.model.paint(this.renderer)
      // In a frame of its own: three works some of what a shader reads out once a frame,
      // and the map would be drawn with the portrait's sun and scale.
      this.dirty = true
      return
    }
    // Frames of a map at rest still to be added up, which nothing on it has changed for.
    const again = !this.dirty && this.miniature.gathering
    if (!this.dirty && !again && this.miniature.settling) {
      this.miniature.show()
      return
    }
    if (!this.dirty && !again) {
      if (this.warm && !this.finished && this.idle && now - this.lastTime > QUIET_MS)
        this.finish()
      return
    }

    // Frames the GPU has not come to yet only put more time between a hand and the map: with
    // one waiting behind the one it draws, the next is left for the next refresh.
    if (this.waiting >= MOST_WAITING) return

    const dt = now - this.lastTime
    this.lastTime = now
    const t0 = performance.now()
    // The model's tilt-shift, while it stands and the view is tilted.
    const tilt = this.model.group.visible
      ? modelUniforms.grow.value *
        smoothstep(
          Math.log(15),
          Math.log(45),
          Math.log(Math.max(1, this.view.state.pitch)),
        ) *
        // Close in the streets are there to be looked at, not a model on a table.
        (1 - 0.8 * modelUniforms.street.value)
      : 0
    this.miniature.amount.value = tilt
    this.miniature.lit.value = this.model.lighting ? 1 : 0
    this.miniature.scale = scale
    this.miniature.moving = !!this.queue && this.pace.moving(now)
    this.miniature.render(again)
    this.timed(scale)
    const renderMs = performance.now() - t0

    const info = this.renderer.info.render
    const a = 0.1
    this.frame = {
      frameMs: this.frame.frameMs * (1 - a) + renderMs * a,
      fps: this.frame.fps * (1 - a) + (1000 / Math.max(1, dt)) * a,
      drawCalls: info.drawCalls,
      triangles: info.triangles,
    }
    this.dirty = false
  }

  /**
   * Calls `listen` whenever the camera moves: every frame of a pan, a flight or a turn,
   * and when the window is resized. Returns the way to stop.
   */
  watchCamera(listen: () => void) {
    this.cameraListeners.add(listen)
    return () => {
      this.cameraListeners.delete(listen)
    }
  }

  /**
   * Where a point on the ground is on the container, CSS px from its top left; null
   * behind the camera. `z` is its height in metres, lifted as the terrain is.
   */
  project(x: number, y: number, z = 0): { x: number; y: number } | null {
    const v = this.projected.set(x, y, z * terrainUniforms.verticalExaggeration.value)
    v.project(this.view.camera)
    if (v.z > 1) return null
    return {
      x: ((v.x + 1) / 2) * this.container.clientWidth,
      y: ((1 - v.y) / 2) * this.container.clientHeight,
    }
  }
  private projected = new THREE.Vector3()

  /** Boxes on the container (CSS px, y down) of the places' marks and names in view. */
  placeBoxes(): Box[] {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    return this.places
      .boxes(this.view.camera, w, h)
      .map(([x0, y0, x1, y1]): Box => [x0, h - y1, x1, h - y0])
  }

  /** The year on the map, astronomical (1 BCE = 0). */
  get year() {
    return this.politics.year
  }

  /** Shows a year. `animate` cross-fades from the current one. */
  setYear(year: number, opts: { animate?: boolean } = {}) {
    const before = this.politics.year
    this.politics.setYear(year, opts)
    roadUniforms.year.value = this.politics.year
    if (this.plan.setYear(this.politics.year)) {
      this.places.invalidate()
      this.model.groundMoved(this.politics.year)
    }
    this.model.setYear(this.politics.year)
    if (this.politics.year !== before)
      this.labels.setYear(this.politics.year, !!opts.animate)
    this.dirty = true
  }

  /**
   * Brings a polity forward on the map, by id: outlined, its colour held at every zoom,
   * the rest dimmed. Null clears it. It holds across year changes.
   */
  setFocus(polity: string | null) {
    this.politics.setFocus(polity)
    this.dirty = true
  }

  /**
   * Shows one kind of ground alone, by who holds it or how well that is known, every other
   * claim thinned to a trace; null shows everything in its colours.
   */
  showKind(kind: ClaimKind | null) {
    this.politics.showKind(kind)
    this.dirty = true
  }

  /**
   * Shows only what is known in one way in the model of Rome, the rest turned to plaster
   * (rome/evidence.ts); null shows all of it in its colours.
   */
  showEvidence(kind: Evidence | null) {
    showEvidence(kind)
    this.dirty = true
  }

  /**
   * What is under a client (CSS pixel) position: a settlement if its marker or name is
   * there, otherwise the atom and the claim on it this year. In the model of Rome only
   * settlements, monuments and the generated city's buildings are found.
   */
  async pick(
    clientX: number,
    clientY: number,
  ): Promise<
    { place: PlaceHit } | { territory: PoliticalHit } | { generated: true } | null
  > {
    const p = this.view.ground(clientX, clientY)
    const { hit, at } = this.placeAt(clientX, clientY, p)
    if (hit) return { place: hit }
    // In the model of Rome the ground is the city's, not a territory to be opened, and
    // what stands on it but is on no record is generated.
    if (this.modelShown)
      return at && this.model.standsAt(at.x, at.y) ? { generated: true } : null
    const territory = p ? await this.politics.pick(p.x, p.y) : null
    return territory ? { territory } : null
  }

  /**
   * The place at a client position: whose name is there, or whose marker is near, or whose
   * building in the model or on the plan of Rome; and, close in on Rome, the point of the
   * city that is there. A marker comes before a building, since only what is too small to
   * be pointed at itself has one.
   */
  private placeAt(
    clientX: number,
    clientY: number,
    ground = this.view.ground(clientX, clientY),
  ): { hit: PlaceHit | null; at: { x: number; y: number } | null } {
    const labelled = (what: 'names' | 'markers') =>
      this.places.pick(this.view.camera, this.renderer.domElement, clientX, clientY, what)
    // The first thing the eye's ray meets, so a tall temple is found before the building
    // behind it.
    const at =
      this.view.metresPerPixel < PLAN_MPP ? (this.struck(clientX, clientY) ?? ground) : null
    const marked = labelled('names') ?? labelled('markers')
    if (marked) return { hit: marked, at }
    // What is drawn there, and otherwise whose surveyed ground it is.
    const drawn = at && this.modelShown ? this.buildingAt(clientX, clientY, at) : null
    const monument = drawn ?? (at ? this.plan.pick(at.x, at.y, this.year) : null)
    return { hit: monument ? this.places.hitFor(monument, this.year) : null, at }
  }

  /**
   * The known building drawn at a client position, or just beside it, so a column or a
   * statue need not be hit exactly. `met` is where the eye's ray meets the model by its
   * heights alone, which tells of a generated building in front.
   */
  private buildingAt(clientX: number, clientY: number, met: { x: number; y: number }) {
    const known = (dx: number, dy: number) =>
      this.model.struckBy(this.view.rayAt(clientX + dx, clientY + dy))
    const generated =
      this.model.standsAt(met.x, met.y) &&
      !this.model.buildingAt(met.x, met.y, this.year) &&
      met instanceof THREE.Vector3
        ? met.distanceTo(this.view.camera.position) + IN_FRONT_M
        : Infinity
    const hit = known(0, 0)
    if (hit) return hit.away < generated ? hit.id : null
    if (generated < Infinity) return null
    for (const [dx, dy] of BESIDE) {
      const near = known(dx * BESIDE_PX, dy * BESIDE_PX)
      if (near) return near.id
    }
    return null
  }

  /** Where a mouse rests over the map, client px; null off it, in a drag, or for touch. */
  private pointer: { x: number; y: number } | null = null
  /** Whether the pointer, or the map under it, has moved since `hover` last looked. */
  private hoverDue = false
  private hoveredAt = 0
  /** The monuments lit: the one under the cursor, and the one open in the app. */
  private hovered: string | null = null
  private selected: string | null = null

  private bindHover(el: HTMLElement) {
    const rest = (at: { x: number; y: number } | null) => {
      this.pointer = at
      this.hoverDue = true
    }
    el.addEventListener('pointermove', (e) =>
      rest(e.pointerType === 'touch' || e.buttons ? null : { x: e.clientX, y: e.clientY }),
    )
    el.addEventListener('pointerleave', () => rest(null))
  }

  /** Per frame: tags and lights the monument of Rome under the cursor, looking `HOVER_MS` apart. */
  private hover(now: number) {
    if (!this.hoverDue || now - this.hoveredAt < HOVER_MS) return
    this.hoverDue = false
    this.hoveredAt = now
    const at = this.pointer
    const place =
      at && this.view.metresPerPixel < PLAN_MPP ? this.placeAt(at.x, at.y).hit?.place : null
    const id = place?.within ? place.id : null
    if (id !== this.hovered) this.places.pointedAt = at && this.pointed(at)
    this.places.ask('hover', id)
    if (id !== this.hovered) {
      this.hovered = id
      this.model.light(id, this.selected)
      this.dirty = true
    }
    this.renderer.domElement.style.cursor = id ? 'pointer' : ''
  }

  /** Where the cursor meets a known building, and its place in the view, CSS px, y up. */
  private pointed({ x, y }: { x: number; y: number }) {
    const ray = this.view.rayAt(x, y)
    const hit = this.modelShown ? this.model.struckBy(ray) : null
    if (!hit) return null
    const r = this.renderer.domElement.getBoundingClientRect()
    const on = ray.at(hit.away, new THREE.Vector3())
    return { id: hit.id, on, x: x - r.left, y: r.bottom - y }
  }

  /** Keeps a monument of Rome tagged and lit while it is open in the app; null for none. */
  select(id: string | null) {
    this.places.ask('selected', id)
    this.selected = id
    this.model.light(this.hovered, id)
    this.dirty = true
  }

  /**
   * Where the eye's ray through a client position first meets the model — a roof, a
   * wall or the ground — stepping along it from the eye. Null without the model.
   */
  private struck(clientX: number, clientY: number) {
    if (!this.modelShown) return null
    return this.met(this.view.rayAt(clientX, clientY), 0.5)
  }

  /** Where a ray from the eye first meets the model, looked for every `step` metres at the least. */
  private met(ray: THREE.Ray, step: number) {
    const down = Math.max(0.05, -ray.direction.z)
    const far = this.view.camera.position.z / down + 50
    const q = new THREE.Vector3()
    // Nothing of the city stands higher than this, so it is met no sooner.
    const highest = MODEL_TOP_M * terrainUniforms.verticalExaggeration.value
    const near = Math.max(0, (this.view.camera.position.z - highest) / down)
    step = Math.max(step, (far - near) / 3000)
    const under = (t: number) => {
      ray.at(t, q)
      const top = this.model.surfaceAt(q.x, q.y)
      return top !== null && q.z <= top
    }
    const clear = (t: number) => this.model.clearFrom(ray.at(t, q), ray.direction)
    const t = firstMet(near, far, step, under, clear)
    return t === null ? null : ray.at(t, q)
  }

  /** Everything the reader can search for, named for the year shown. */
  async entries() {
    this.placeAtoms ??= this.readPlaceAtoms()
    return entries(this, this.year, await this.placeAtoms)
  }

  /** The atom under each settlement, read from the field once: it does not change by year. */
  private placeAtoms?: Promise<Map<string, string | null>>
  private async readPlaceAtoms() {
    const all = this.places.all
    const atoms = await Promise.all(all.map((p) => this.politics.atomAt(p.x, p.y)))
    return new Map(all.map((p, k) => [p.id, atoms[k]]))
  }

  /** Whether `ref` is on the map in `year`: a province is not drawn before it was one. */
  shows(ref: MapRef, year: number) {
    return hitFor(this, ref, year) !== null
  }

  /** What `pick` would report for `ref` in the year shown; null if it is not on the map. */
  inspectRef(ref: MapRef) {
    return hitFor(this, ref, this.year)
  }

  /**
   * Flies to `ref` as it is in the year shown. `inset` is the CSS px along the right
   * edge a panel covers: the view is framed on the rest. False if it is not on the map.
   */
  flyTo(ref: MapRef, opts: { inset?: number } = {}) {
    const inset = opts.inset ?? 0
    const w = Math.max(1, this.container.clientWidth - inset)
    const f = frame(this, ref, this.year, w, this.container.clientHeight)
    if (!f) return false
    // The target sits mid-view; shift it so the thing sits mid the uncovered part.
    this.view.flyTo({
      x: f.x + (inset / 2) * f.mpp,
      y: f.y,
      distance: this.view.distanceFor(f.mpp),
    })
    return true
  }

  /**
   * Flies to see all of some points on the plane at once, in the part of the view that
   * `inset` (CSS px along each edge) leaves clear. No closer than `closest` m per CSS px.
   */
  flyToAll(
    points: { x: number; y: number }[],
    opts: {
      inset: { top: number; right: number; bottom: number; left: number }
      closest: number
    },
  ) {
    if (!points.length) return
    const { top, right, bottom, left } = opts.inset
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)]
    const w = Math.max(1, this.container.clientWidth - left - right)
    const h = Math.max(1, this.container.clientHeight - top - bottom)
    const mpp = Math.max((x1 - x0) / w, (y1 - y0) / h, opts.closest)
    // The camera's target is mid-window; shift it so the points sit mid the clear part,
    // against the way the map is turned.
    const dx = ((right - left) / 2) * mpp
    const dy = ((top - bottom) / 2) * mpp
    const a = (this.view.heading * Math.PI) / 180
    this.view.flyTo({
      x: (x0 + x1) / 2 + dx * Math.cos(a) + dy * Math.sin(a),
      y: (y0 + y1) / 2 - dx * Math.sin(a) + dy * Math.cos(a),
      distance: this.view.distanceFor(mpp),
    })
  }

  /** True once every visible tile is drawn at its own detail — used by screenshots. */
  get idle() {
    const { moving, settling, gathering } = this.miniature
    const still = !moving && !settling && !gathering && !this.model.fetching
    return this.terrain.idle && !this.dirty && still && !this.unfitted
  }

  /**
   * True once every visible tile is drawn no more than `levels` coarser than its own
   * detail, each level doubling the stand-in's magnification. Zero is `idle` but for
   * tiles still loading that the view no longer needs.
   */
  drawnWithin(levels: number) {
    return this.terrain.lag <= levels && !this.dirty
  }

  /** The share of the visible tiles drawn no more than `levels` coarser than their own. */
  coverage(levels: number) {
    return this.terrain.coverage(levels)
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    this.resizeObserver.disconnect()
    this.terrain.dispose()
    this.opening = 'done'
    this.miniature.dispose()
    this.model.dispose()
    this.paper?.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/**
 * The climate and known-world textures, loaded before the first tile so every tile is
 * built with them. Their channels are data, not colours: no colour management, no
 * premultiplication. A missing file (the pipeline was not run) leaves the default.
 */
async function loadDataTextures() {
  await Promise.all([
    loadData('/biome/biome.png', (t) => (terrainTextures.biome = t)),
    loadData('/known/known.png', (t) => (terrainTextures.known = t)),
  ])
}

async function loadData(url: string, set: (t: THREE.Texture) => void) {
  try {
    const res = await fetch(url)
    if (!res.ok) return
    const bitmap = await createImageBitmap(await res.blob(), {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    })
    const tex = freeOnceUploaded(new THREE.Texture(bitmap))
    tex.colorSpace = THREE.NoColorSpace
    tex.flipY = false
    tex.premultiplyAlpha = false
    tex.minFilter = THREE.LinearFilter
    tex.magFilter = THREE.LinearFilter
    tex.generateMipmaps = false
    tex.needsUpdate = true
    set(tex)
  } catch {
    // Keep the default.
  }
}
