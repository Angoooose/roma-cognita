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
  float,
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
 * Draws each frame of the map: the scene into a multisampled target, and that to the
 * canvas, through the miniature look while there is any.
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
  /** The scene's target, or the whole frame drawn up from its corner: what the look reads. */
  private frame: THREE.TextureNode
  private whole = new THREE.RenderTarget(1, 1, { depthBuffer: false })
  private drawUp: THREE.QuadMesh
  /** That corner, as a share of the target, and a texel of it. */
  private corner = uniform(new THREE.Vector2(1, 1))
  private texel = uniform(new THREE.Vector2(1, 1))
  /** A CSS pixel, of the frame's width and height. */
  private px = uniform(new THREE.Vector2())
  private pipeline: THREE.RenderPipeline
  private plain: THREE.RenderPipeline
  private target: THREE.RenderTarget
  private size = new THREE.Vector2()

  private renderer: THREE.WebGPURenderer
  private scene: THREE.Scene
  private camera: THREE.Camera

  constructor(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.Camera) {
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
    this.whole.texture.type = this.target.texture.type
    const colour = (this.frame = texture(this.target.texture) as THREE.TextureNode)
    const up = new THREE.NodeMaterial()
    up.depthTest = up.depthWrite = false
    up.fragmentNode = drawnUp(texture(this.target.texture), this.corner, this.texel)
    this.drawUp = new THREE.QuadMesh(up)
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

  render() {
    const { renderer } = this
    renderer.getDrawingBufferSize(this.size)
    this.target.setSize(this.size.x, this.size.y)
    const w = Math.round(this.size.x * this.scale)
    const h = Math.round(this.size.y * this.scale)
    this.target.viewport.set(0, 0, w, h)
    this.px.value.set(1, 1).divide(this.size).multiplyScalar(renderer.getPixelRatio())
    // Drawn on its own, and not as a `pass` of the pipeline's: three draws one from inside
    // the pipeline's own draw, and builds apart the shaders of a draw within another, so
    // none could be built ahead of it (`compile`).
    const before = renderer.getRenderTarget()
    renderer.setRenderTarget(this.target)
    renderer.render(this.scene, this.camera)
    if (this.scale < 1) {
      this.whole.setSize(this.size.x, this.size.y)
      this.corner.value.set(w, h).divide(this.size)
      this.texel.value.set(1, 1).divide(this.size)
      renderer.setRenderTarget(this.whole)
      this.drawUp.render(renderer)
    }
    this.frame.value = this.scale < 1 ? this.whole.texture : this.target.texture
    renderer.setRenderTarget(before)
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
    const built = renderer.compileAsync(this.scene, this.camera)
    renderer.setRenderTarget(before)
    return built
  }

  dispose() {
    this.target.dispose()
    this.whole.dispose()
    ;(this.drawUp.material as THREE.Material).dispose()
  }
}

/**
 * A picture in the `corner` of a texture, drawn up to the whole of what it is drawn into: by
 * a Catmull-Rom curve through its texels, which keeps the edge of a roof as sharp as the
 * texels hold it, where a straight line between them would blur it. In five reads, each
 * between texels, for the curve's sixteen, its four faint corners left out.
 */
function drawnUp(
  from: THREE.TextureNode,
  corner: THREE.Node<'vec2'>,
  texel: THREE.Node<'vec2'>,
) {
  return Fn(() => {
    const at = uv().mul(corner).div(texel).toVar()
    const middle = at.sub(0.5).floor().add(0.5).toVar()
    const f = at.sub(middle).toVar()
    const w0 = f.mul(f.mul(float(1).sub(f.mul(0.5))).sub(0.5)).toVar()
    const w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1).toVar()
    const w2 = f.mul(f.mul(float(2).sub(f.mul(1.5))).add(0.5)).toVar()
    const w3 = f.mul(f).mul(f.mul(0.5).sub(0.5)).toVar()
    const w12 = w1.add(w2).toVar()
    // No read reaches past the corner, where the target is empty.
    const last = corner.sub(texel.mul(0.5))
    const read = (x: F, y: F) =>
      from.sample(clamp(vec2(x, y).mul(texel), texel.mul(0.5), last)).level(float(0))
    const near = middle.sub(1).toVar()
    const mid = middle.add(w2.div(w12)).toVar()
    const far = middle.add(2).toVar()
    const centre = read(mid.x, mid.y).toVar()
    const cross = [
      [read(mid.x, near.y), w12.x.mul(w0.y)],
      [read(near.x, mid.y), w0.x.mul(w12.y)],
      [read(far.x, mid.y), w3.x.mul(w12.y)],
      [read(mid.x, far.y), w12.x.mul(w3.y)],
    ] as const
    const sum = centre.rgb.mul(w12.x.mul(w12.y)).toVar()
    const weight = w12.x.mul(w12.y).toVar()
    for (const [c, w] of cross) {
      sum.addAssign(c.rgb.mul(w))
      weight.addAssign(w)
    }
    // What a lit building is marked by (`FRAME`) is only ever between its neighbours.
    return vec4(max(sum.div(weight), 0), centre.a)
  })()
}
