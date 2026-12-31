import * as THREE from 'three/webgpu'
import {
  abs,
  clamp,
  Fn,
  If,
  max,
  min,
  vec2,
  vec4,
  dot,
  exp,
  select,
  sqrt,
  float,
  ivec2,
  mix,
  screenUV,
  smoothstep,
  texture,
  uniform,
  uv,
  vec3,
} from 'three/tsl'
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js'

/**
 * What the alpha of a frame says while a building is lit (ModelLayer `light`): the one
 * pointed at, the one open in the app, everything else, and, towards 1, the names drawn
 * over them all, which no outline crosses.
 */
export const FRAME = { hovered: 0, open: 0.25, unlit: 0.5 }

/**
 * A lit building's outline: its gold line, and the dark one round that, without which it
 * is lost on pale stone. How far out each reaches, CSS px, and how strong it is.
 */
const OUTLINE = {
  line: { colour: new THREE.Color('#FFC637'), reach: 2, strength: 1 },
  edge: { colour: new THREE.Color('#3A2408'), reach: 3.25, strength: 0.5 },
}
/**
 * The light on the building pointed at: how much brighter its red, green and blue are, its
 * outline marking it. It brightens what is there, so that soot stays black. It is laid on
 * the finished frame, once a pixel: drawn over the building's own faces it would double, as
 * lines, wherever two of them meet.
 */
const GLOW = [1.14, 1.11, 1.05] as const
/** How many ways round a pixel a lit building is looked for. */
const WAYS = 12
/**
 * How far off, CSS px, it is looked for on both sides at once: what is between them, the
 * carving of a capital or the gap between two columns, is within the building.
 */
const CHINK_PX = 5

type F = THREE.Node<'float'>

/**
 * Draws each frame of the map: the scene into a target, and that to the canvas, through the
 * miniature look while there is any. The target is multisampled, but where the renderer is
 * not: there a map at rest is drawn several times over, each a little off its place, and
 * those are added up as a moving one's are.
 *
 * The miniature look for the model of Rome (DESIGN.md §7.7) is a tilt-shift — the top
 * and bottom of the frame out of focus, as a photograph of a model is at close
 * range — and a touch more contrast and colour. It is a pass over the whole frame,
 * so it only runs while the model stands and the view is tilted (`amount` > 0).
 */
export class Miniature {
  /** 0 off … 1 full. Set per frame by RomeMap from the model's rise and the tilt. */
  readonly amount = uniform(0)
  /** 1 while a building is lit, and so outlined. */
  readonly lit = uniform(0)
  /**
   * The share of the screen's pixels a side the scene is drawn at (pace.ts): under 1, into
   * a corner of its target, which is then drawn up to the whole. Set per frame by RomeMap.
   */
  scale = 1
  /**
   * Whether the map is on the move, and each frame is added to those before it: set per frame
   * by RomeMap.
   */
  moving = false
  /** The scene's target, or the frames of a move added up: what the look reads. */
  private frame: THREE.TextureNode
  /** The frames added up so far, and those with the one being drawn, by turns. */
  private sums = [0, 1].map(() => new THREE.RenderTarget(1, 1, { depthBuffer: false }))
  private sum: THREE.TextureNode
  private add?: THREE.QuadMesh
  private keep: THREE.QuadMesh
  private adding = {
    /** The corner of its target the scene is drawn in, as a share of it, and a texel of that. */
    corner: uniform(new THREE.Vector2(1, 1)),
    texel: uniform(new THREE.Vector2(1, 1)),
    /** How far the scene is drawn off its place, texels, right and down. */
    off: uniform(new THREE.Vector2()),
    /** Where what is at a place and depth in this frame was in the last. */
    back: uniform(new THREE.Matrix4()),
    /** The least a frame counts for in the sum. */
    least: uniform(1),
    /** How far from the colours about it now what was drawn before may be, in their spreads. */
    hold: uniform(HOLD),
    /** How closely a pixel of the screen keeps to the nearest drawn. */
    tight: uniform(TIGHT),
    /** How far the sum is sharpened as it is shown. */
    crisp: uniform(CRISP),
  }
  /**
   * The frame with its names over it, which are drawn on last and whole: they keep their size
   * on the screen as the map moves under them, and would smear if they were added up with it.
   */
  private named = new THREE.RenderTarget(1, 1, { depthBuffer: false })
  /** The frame without them, and the last of a move it is still to take over from, how far. */
  private bare: THREE.TextureNode
  private moved: THREE.TextureNode
  private left = uniform(0)
  /** When the last move ended, ms. */
  private endedAt = -Infinity
  /** The last frame's view of the scene, how many frames have been added, and if any are. */
  private lastView = new THREE.Matrix4()
  private turn = 0
  private added = false
  /** Whether a map at rest is added up too, and how many frames of it are still to come. */
  private always = false
  private due = 0
  /** A CSS pixel, of the frame's width and height. */
  private px = uniform(new THREE.Vector2())
  private pipeline: THREE.RenderPipeline
  private plain: THREE.RenderPipeline
  private target: THREE.RenderTarget
  private size = new THREE.Vector2()

  private renderer: THREE.WebGPURenderer
  private scene: THREE.Scene
  private camera: THREE.Camera
  /** The names, all drawn over everything else. */
  private names: THREE.Object3D[]

  constructor(
    renderer: THREE.WebGPURenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    names: THREE.Object3D[],
  ) {
    this.names = names
    this.renderer = renderer
    this.scene = scene
    this.camera = camera
    this.target = new THREE.RenderTarget(1, 1, {
      type: renderer.getOutputBufferType(),
      samples: renderer.samples,
    })
    // Each pixel's samples are only needed until they are resolved into it, on the GPU's
    // own tile memory: writing them out was a quarter of a gigabyte a frame on a Retina
    // screen.
    Object.assign(this.target, {
      storeMultisampledColorBuffer: false,
      storeMultisampledDepthBuffer: false,
      storeMultisampledStencilBuffer: false,
    })
    for (const t of [...this.sums, this.named]) t.texture.type = this.target.texture.type
    const colour = (this.frame = texture(this.target.texture) as THREE.TextureNode)
    const quad = (fragment: THREE.Node) => {
      const m = new THREE.NodeMaterial()
      m.depthTest = m.depthWrite = false
      m.fragmentNode = fragment
      return new THREE.QuadMesh(m)
    }
    this.sum = texture(this.sums[0].texture) as THREE.TextureNode
    // Only WebGPU says when it falls behind, and so draws a move this way (RomeMap).
    if ((renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend) {
      const depths = (this.target.depthTexture = new THREE.DepthTexture(1, 1))
      this.target.storeMultisampledDepthBuffer = true
      this.always = !renderer.samples
      this.add = quad(
        added(texture(this.target.texture), texture(depths), this.sum, this.adding),
      )
    }
    this.bare = texture(this.target.texture) as THREE.TextureNode
    this.moved = texture(this.sums[0].texture) as THREE.TextureNode
    this.keep = quad(taken(this.bare, this.moved, this.left, this.adding))
    // How far a pixel is lit, by its alpha, and how far it is lettered over.
    const litBy = (alpha: F) => clamp(alpha.mul(-2).add(1), 0, 1)
    const letteredBy = (alpha: F) => clamp(alpha.mul(2).sub(1), 0, 1)
    /** The alpha `reach` px off, the `i`th way round. */
    const beside = (i: number, reach: number) => {
      const a = (i / WAYS) * Math.PI * 2
      const way = vec2(Math.cos(a) * reach, Math.sin(a) * reach).mul(this.px)
      return colour.sample(screenUV.add(way)).a
    }
    const outlined = Fn(([c]: [THREE.Node<'vec3'>]) => {
      const out = c.toVar()
      If(this.lit.greaterThan(0.5), () => {
        const own = colour.sample(screenUV).a.toVar()
        const lettered = letteredBy(own).toVar()
        // The one pointed at alone: one open in the app is lit half as far (`FRAME`).
        const pointedAt = clamp(litBy(own).mul(2).sub(1), 0, 1)
        out.mulAssign(mix(vec3(1), vec3(...GLOW), pointedAt))
        // Between two sides of the building: a chink in it, not its edge.
        const chink = float(0).toVar()
        for (let i = 0; i < WAYS / 2; i++)
          chink.assign(
            max(
              chink,
              min(litBy(beside(i, CHINK_PX)), litBy(beside(i + WAYS / 2, CHINK_PX))),
            ),
          )
        const lines = [OUTLINE.edge, OUTLINE.line].map(
          ({ colour: ink, reach, strength }) => {
            const near = float(0).toVar()
            for (let i = 0; i < WAYS; i++) {
              const alpha = beside(i, reach).toVar()
              near.assign(max(near, litBy(alpha)))
              lettered.assign(max(lettered, letteredBy(alpha)))
            }
            return { ink, line: clamp(near.sub(litBy(own)), 0, 1).mul(strength) }
          },
        )
        const clear = float(1).sub(lettered).mul(float(1).sub(chink))
        for (const { ink, line } of lines)
          out.assign(mix(out, vec3(ink.r, ink.g, ink.b), line.mul(clear)))
      })
      return out
    })
    this.plain = new THREE.RenderPipeline(renderer, vec4(outlined(colour.rgb), 1))
    this.pipeline = new THREE.RenderPipeline(renderer)
    const blurred = gaussianBlur(colour, float(0.9), 4, { resolutionScale: 0.5 })
    // In focus across a band a little below the middle, where the eye rests on a
    // tilted view; soft towards the top (far) and bottom (near) of the frame.
    const off = smoothstep(0.22, 0.56, abs(screenUV.y.sub(0.54)))
      .mul(this.amount)
      .mul(0.7)
    const c = mix(colour.rgb, blurred.rgb, off)
    const luma = dot(c, vec3(0.2126, 0.7152, 0.0722))
    const graded = mix(vec3(luma), c, float(1).add(this.amount.mul(0.1)))
      .sub(0.5)
      .mul(float(1).add(this.amount.mul(0.06)))
      .add(0.5)
    this.pipeline.outputNode = vec4(outlined(graded), 1)
  }

  /** Draws the map; `again` if nothing has changed since it last was (`gathering`). */
  render(again = false) {
    const { renderer, adding } = this
    const adds = this.moving || this.always
    this.due = this.moving || !this.always ? 0 : again ? this.due - 1 : GATHERED
    const camera = this.camera as THREE.PerspectiveCamera
    renderer.getDrawingBufferSize(this.size)
    const { x: width, y: height } = this.size
    const resized = this.target.width !== width || this.target.height !== height
    const before = renderer.getRenderTarget()
    // A move starts from the map as it lay at rest, whole.
    let from = this.added && !resized
    if (adds && !from && !resized) {
      for (const t of this.sums) t.setSize(width, height)
      this.blend()
      this.bare.value = this.target.texture
      renderer.setRenderTarget(this.sums[++this.turn % 2])
      this.keep.render(renderer)
      from = true
    }
    this.target.setSize(width, height)
    const w = Math.round(width * this.scale)
    const h = Math.round(height * this.scale)
    this.target.viewport.set(0, 0, w, h)
    this.px.value.set(1, 1).divide(this.size).multiplyScalar(renderer.getPixelRatio())
    const view = new THREE.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    )
    const e = camera.projectionMatrix.elements
    const [e8, e9] = [e[8], e[9]]
    if (adds) {
      const at = (this.turn % OFFSETS) + 1
      adding.off.value.set(halton(at, 2) - 0.5, halton(at, 3) - 0.5)
      e[8] -= (2 * adding.off.value.x) / w
      e[9] += (2 * adding.off.value.y) / h
    }
    // Drawn on its own, and not as a `pass` of the pipeline's: three draws one from inside
    // the pipeline's own draw, and builds apart the shaders of a draw within another, so
    // none could be built ahead of it (`compile`).
    renderer.setRenderTarget(this.target)
    const names = this.add ? this.names.filter((n) => n.visible) : []
    for (const n of names) n.visible = false
    renderer.render(this.scene, this.camera)
    for (const n of names) n.visible = true
    ;[e[8], e[9]] = [e8, e9]
    let bare = this.target.texture
    if (adds) {
      const [last, next] = [this.sums[this.turn % 2], this.sums[++this.turn % 2]]
      for (const t of this.sums) t.setSize(width, height)
      adding.corner.value.set(w, h).divide(this.size)
      adding.texel.value.set(1, 1).divide(this.size)
      // From the eye, not the plane's far origin: the numbers left are small enough to subtract.
      const eye = new THREE.Matrix4().setPosition(camera.position)
      const lastFrom = new THREE.Matrix4().multiplyMatrices(this.lastView, eye)
      adding.back.value.multiplyMatrices(view, eye).invert().premultiply(lastFrom)
      adding.least.value = from ? LEAST_ADDED : 1
      this.sum.value = last.texture
      renderer.setRenderTarget(next)
      this.add?.render(renderer)
      bare = next.texture
    }
    if (adds || resized || !view.equals(this.lastView)) this.endedAt = -Infinity
    else if (this.added) this.endedAt = performance.now()
    this.added = adds
    this.lastView.copy(view)
    this.bare.value = bare
    renderer.setRenderTarget(before)
    this.show()
  }

  /** Whether the map at rest is to be drawn again, to be added to what there is of it. */
  get gathering() {
    return this.due > 0
  }

  /** Whether the frame of the map at rest is still taking over from the last of a move. */
  get settling() {
    return this.left.value > 0 && !this.added
  }

  /** Says how much of the last move's frame is left in the one shown now. */
  private blend() {
    const t = Math.min(1, (performance.now() - this.endedAt) / SETTLE_MS)
    this.left.value = this.added ? 1 : 1 - t * t * (3 - 2 * t)
    this.moved.value = this.sums[this.turn % 2].texture
  }

  /**
   * Shows the scene as it was last drawn, with its names. A map come to rest is drawn once,
   * whole, and shown a few times over as it takes the place of the last frame of the move:
   * what sharpens then does so gently, and not in one step.
   */
  show() {
    const { renderer } = this
    this.blend()
    const names = this.add ? this.names.filter((n) => n.visible) : []
    if (names.length || this.left.value > 0) {
      const before = renderer.getRenderTarget()
      this.named.setSize(this.size.x, this.size.y)
      renderer.setRenderTarget(this.named)
      this.keep.render(renderer)
      const { autoClear } = renderer
      renderer.autoClear = false
      for (const n of names) renderer.render(n, this.camera)
      renderer.autoClear = autoClear
      renderer.setRenderTarget(before)
      this.frame.value = this.named.texture
    } else this.frame.value = this.bare.value
    const pipeline = this.amount.value > 0.01 ? this.pipeline : this.plain
    pipeline.render()
  }

  /** Builds the shaders of all that is visible in the scene, for this to draw. */
  compile() {
    const { renderer } = this
    // The target is only read as the compile starts; the frames drawn while it goes on
    // need their own.
    const before = renderer.getRenderTarget()
    renderer.setRenderTarget(this.target)
    const built = [renderer.compileAsync(this.scene, this.camera)]
    renderer.setRenderTarget(this.named)
    if (this.add)
      for (const n of this.names) built.push(renderer.compileAsync(n, this.camera))
    renderer.setRenderTarget(before)
    return Promise.all(built)
  }

  dispose() {
    this.target.dispose()
    for (const t of [...this.sums, this.named]) t.dispose()
    for (const q of [this.add, this.keep])
      (q?.material as THREE.Material | undefined)?.dispose()
  }
}

/** How many places within a pixel a moving frame is drawn at, by turns. */
const OFFSETS = 16
/** How many frames of a map at rest are added up: every place within a pixel. */
const GATHERED = OFFSETS
/** How long a map come to rest takes to take over from the last frame of the move, ms. */
const SETTLE_MS = 280
/** Tuned, with `CRISP`, for the least change as the map comes to rest. */
const TIGHT = 5
const CRISP = 1.5
/** The least a new frame counts for among those before it. */
const LEAST_ADDED = 0.06
/** Wide enough that a window between two pixels of one frame is kept from the last. */
const HOLD = 2.5

/** The `i`th of a run of numbers from 0 to 1 that fills it evenly, however many are taken. */
function halton(i: number, base: number) {
  let [f, r] = [1, 0]
  for (; i > 0; i = Math.floor(i / base)) r += (f /= base) * (i % base)
  return r
}

/**
 * A frame of a moving map, added to those before it. Each is drawn at fewer pixels than the
 * screen's, a little off its place and by another way each time, so that together they see
 * all of what one alone would miss: a window or a row of tiles thinner than its pixels would
 * come and go as they passed over it.
 *
 * What was drawn before is moved to where it is now by how far off it is; and held to the
 * colours that the new frame has thereabouts, so that what has gone, or come out from behind
 * something, leaves no ghost.
 */
function added(
  from: THREE.TextureNode,
  depths: THREE.TextureNode,
  sum: THREE.TextureNode,
  {
    corner,
    texel,
    off,
    back,
    least,
    hold,
    tight,
  }: {
    corner: THREE.Node<'vec2'>
    texel: THREE.Node<'vec2'>
    off: THREE.Node<'vec2'>
    back: THREE.Node<'mat4'>
    least: F
    hold: F
    tight: F
  },
) {
  return Fn(() => {
    const at = uv().mul(corner).div(texel).add(off).toVar()
    const middle = at.floor().add(0.5).toVar()
    const f = at.sub(middle).toVar()
    // No read reaches past the corner, where the target is empty.
    const last = corner.sub(texel.mul(0.5))
    const mean = vec3(0).toVar()
    const square = vec3(0).toVar()
    const now = vec3(0).toVar()
    const weight = float(0).toVar()
    const lit = float(0).toVar()
    for (let y = -1; y <= 1; y++)
      for (let x = -1; x <= 1; x++) {
        const c = from
          .sample(clamp(middle.add(vec2(x, y)).mul(texel), texel.mul(0.5), last))
          .level(float(0))
          .toVar()
        const d = vec2(x, y).sub(f).toVar()
        const w = exp(dot(d, d).mul(tight).negate()).toVar()
        now.addAssign(c.rgb.mul(w))
        weight.addAssign(w)
        mean.addAssign(c.rgb)
        square.addAssign(c.rgb.mul(c.rgb))
        if (x === 0 && y === 0) lit.assign(c.a)
      }
    now.divAssign(weight)
    mean.divAssign(9)
    const spread = sqrt(max(square.div(9).sub(mean.mul(mean)), 0)).mul(hold)
    // By the nearest thing about it, so that an edge moves with what it is the edge of.
    const depth = float(1).toVar()
    for (const [x, y] of [
      [0, 0],
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const place = clamp(middle.add(vec2(x, y)), vec2(0.5), last.div(texel))
      depth.assign(min(depth, depths.load(ivec2(place)).x))
    }
    const was = back
      .mul(vec4(uv().x.mul(2).sub(1), float(1).sub(uv().y.mul(2)), depth, 1))
      .toVar()
    const wasAt = vec2(
      was.x.div(was.w).add(1).mul(0.5),
      float(1).sub(was.y.div(was.w)).mul(0.5),
    )
    const p = wasAt.toVar()
    const seen = was.w
      .greaterThan(0)
      .and(p.x.greaterThan(0))
      .and(p.x.lessThan(1))
      .and(p.y.greaterThan(0))
      .and(p.y.lessThan(1))
    const old = clamp(sharply(sum, p, texel), mean.sub(spread), mean.add(spread))
    // A pixel of the screen near the middle of one drawn learns most from it.
    const d = f.div(corner)
    const share = least.add(exp(dot(d, d).mul(-2.3)).mul(least.mul(1.5))).min(1)
    return vec4(mix(old, now, select(seen, share, float(1))), lit)
  })()
}

/**
 * The frame of the map at rest, `left` of it still that of the move before. A sum of many
 * frames is smoother than the one drawn whole, so it is sharpened to look like it: each pixel
 * drawn away from those about it, though never past them, so that nothing gets a halo.
 */
function taken(
  bare: THREE.TextureNode,
  moved: THREE.TextureNode,
  left: F,
  { texel, crisp }: { texel: THREE.Node<'vec2'>; crisp: F },
) {
  return Fn(() => {
    const out = bare.sample(uv()).level(float(0)).toVar()
    If(left.greaterThan(0), () => {
      const c = moved.sample(uv()).level(float(0)).toVar()
      const [low, high, sum] = [c.rgb.toVar(), c.rgb.toVar(), vec3(0).toVar()]
      for (const [x, y] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const n = moved
          .sample(uv().add(vec2(x, y).mul(texel)))
          .level(float(0))
          .rgb.toVar()
        low.assign(min(low, n))
        high.assign(max(high, n))
        sum.addAssign(n)
      }
      const sharp = clamp(c.rgb.add(c.rgb.sub(sum.mul(0.25)).mul(crisp)), low, high)
      out.assign(mix(out, vec4(sharp, c.a), left))
    })
    return out
  })()
}

/**
 * A texture read between its texels by a Catmull-Rom curve through them, which keeps an edge
 * as sharp as they hold it, where a straight line would blur it a little more each frame. In
 * five reads, each between texels, for the curve's sixteen, its four faint corners left out.
 */
function sharply(
  from: THREE.TextureNode,
  uvAt: THREE.Node<'vec2'>,
  texel: THREE.Node<'vec2'>,
) {
  const at = uvAt.div(texel).toVar()
  const middle = at.sub(0.5).floor().add(0.5).toVar()
  const f = at.sub(middle).toVar()
  const w0 = f.mul(f.mul(float(1).sub(f.mul(0.5))).sub(0.5)).toVar()
  const w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1).toVar()
  const w2 = f.mul(f.mul(float(2).sub(f.mul(1.5))).add(0.5)).toVar()
  const w3 = f.mul(f).mul(f.mul(0.5).sub(0.5)).toVar()
  const w12 = w1.add(w2).toVar()
  const read = (x: F, y: F) => from.sample(vec2(x, y).mul(texel)).level(float(0)).rgb
  const near = middle.sub(1).toVar()
  const mid = middle.add(w2.div(w12)).toVar()
  const far = middle.add(2).toVar()
  const sum = read(mid.x, mid.y).mul(w12.x.mul(w12.y)).toVar()
  const weight = w12.x.mul(w12.y).toVar()
  for (const [c, w] of [
    [read(mid.x, near.y), w12.x.mul(w0.y)],
    [read(near.x, mid.y), w0.x.mul(w12.y)],
    [read(far.x, mid.y), w3.x.mul(w12.y)],
    [read(mid.x, far.y), w12.x.mul(w3.y)],
  ] as const) {
    sum.addAssign(c.mul(w))
    weight.addAssign(w)
  }
  return max(sum.div(weight), 0)
}
