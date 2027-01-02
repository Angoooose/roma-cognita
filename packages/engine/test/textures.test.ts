import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { createTerrainMaterial } from '../src/terrain/material.ts'

/** The most textures a shader may read on every device: WebGPU's default, WebGL2's least. */
const MOST = 16

/** What three builds a material's shaders into for WebGPU, which takes no GPU to do. */
interface Built {
  scene: THREE.Scene
  camera: THREE.Camera
  material: THREE.Material
  context: { material?: THREE.Material }
  build(): void
  vertexShader: string
  fragmentShader: string
}

function shadersOf(material: THREE.Material) {
  const canvas = { style: {}, addEventListener() {} } as unknown as HTMLCanvasElement
  const renderer = new THREE.WebGPURenderer({ canvas })
  renderer.shadowMap.enabled = true
  // What it would ask the GPU: no extras, and shadow maps compared as all of WebGPU can.
  renderer.hasFeature = () => false
  renderer.hasCompatibility = () => true
  // None until it is given a GPU, which three takes `undefined` for, and not `null`.
  ;(renderer as unknown as { _bindings: unknown })._bindings = undefined
  const { backend } = renderer as unknown as {
    backend: { createNodeBuilder(o: THREE.Object3D, r: THREE.WebGPURenderer): Built }
  }
  const b = backend.createNodeBuilder(
    new THREE.Mesh(new THREE.PlaneGeometry(), material),
    renderer,
  )
  b.scene = new THREE.Scene()
  b.camera = new THREE.PerspectiveCamera()
  b.material = b.context.material = material
  b.build()
  return { vertex: b.vertexShader, fragment: b.fragmentShader }
}

const texturesIn = (wgsl: string) =>
  [...wgsl.matchAll(/var (\w+) : texture_\w+/g)].map((m) => m[1])

it.each([
  ['over Rome', true],
  ['everywhere else', false],
])(
  'draws the ground %s with no more textures than every device allows',
  (_, rome) => {
    const { vertex, fragment } = shadersOf(createTerrainMaterial(257, rome).material)
    // Its own four, at least: fewer, and it is not the ground's shader that was built.
    expect(texturesIn(fragment).length).toBeGreaterThanOrEqual(4)
    expect(texturesIn(fragment).length).toBeLessThanOrEqual(MOST)
    expect(texturesIn(vertex).length).toBeLessThanOrEqual(MOST)
  },
  30_000,
)
