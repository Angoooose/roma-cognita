import * as THREE from 'three/webgpu'
import {
  abs,
  dot,
  float,
  mix,
  screenUV,
  smoothstep,
  texture,
  uniform,
  vec3,
} from 'three/tsl'
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js'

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
    const colour = texture(this.target.texture)
    this.plain = new THREE.RenderPipeline(renderer, colour)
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
    this.pipeline.outputNode = graded
  }

  render() {
    const { renderer } = this
    renderer.getDrawingBufferSize(this.size)
    this.target.setSize(this.size.x, this.size.y)
    // Drawn on its own, and not as a `pass` of the pipeline's: three draws one from inside
    // the pipeline's own draw, and builds apart the shaders of a draw within another, so
    // none could be built ahead of it (`compile`).
    const before = renderer.getRenderTarget()
    renderer.setRenderTarget(this.target)
    renderer.render(this.scene, this.camera)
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
  }
}
