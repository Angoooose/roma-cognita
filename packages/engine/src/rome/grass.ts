import * as THREE from 'three/webgpu'
import {
  attribute,
  clamp,
  cos,
  dot,
  float,
  floor,
  fract,
  fwidth,
  int,
  ivec2,
  length,
  max,
  mix,
  positionGeometry,
  positionWorld,
  select,
  sin,
  smoothstep,
  textureLoad,
  uniform,
  varying,
  vec2,
  vec3,
} from 'three/tsl'
import { terrainUniforms } from '../terrain/material.ts'
import { fieldUniforms, LAND, GRASS } from './fields.ts'
import { mulberry32 } from './random.ts'
import { groundAt, planTextures, planUniforms, plateUV } from './shading.ts'
import { groundShade, SHADE } from './sun.ts'

/**
 * The grass standing on the Campus Martius (DESIGN.md §7.7): tufts round the point looked
 * at, one to each square of a lattice fixed to the ground, so they stay where they are as
 * the map moves. Each reads what the pipeline says of its spot (plate-2): whether grass
 * stands there, how wet it lies, and how worn. The horses and the drilling kept the dry
 * ground short; in the wet, rushes stand in clumps. Strabo has the plain "covered with
 * herbage all the year round" (5.3.8); how high it stood, and where, is illustrative.
 */

/** Tufts along each side of the square they stand in. */
const SIDE = 280
/** The blades of a tuft. */
const BLADES = 5
/** The lattice's squares, metres, from closest in to farthest out, each twice the last. */
const STEPS = [0.7, 1.4, 2.8]
/** Drawn from this scale in, metres per CSS pixel, all of it by the second. */
const GRASS_MPP = [0.62, 0.42]

type F = THREE.Node<'float'>

export class Grass {
  readonly mesh: THREE.Mesh
  private middle = uniform(new THREE.Vector2())
  private step = uniform(STEPS[0])
  private shown = uniform(0)

  constructor() {
    const rand = mulberry32(71)
    const position: number[] = []
    for (let k = 0; k < BLADES; k++) {
      const [a, d] = [((k + rand()) / BLADES) * Math.PI * 2, 0.12 + rand() * 0.3]
      const turn = rand() * Math.PI
      const wide = 0.06 + rand() * 0.04
      const [x, y] = [Math.cos(a) * d, Math.sin(a) * d]
      const [wx, wy] = [Math.cos(turn) * wide, Math.sin(turn) * wide]
      const [lean, tall] = [0.08 + rand() * 0.2, 0.65 + rand() * 0.35]
      position.push(x - wx, y - wy, 0, x + wx, y + wy, 0)
      position.push(x + Math.cos(a) * lean, y + Math.sin(a) * lean, tall)
    }
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    const cells = new Float32Array(SIDE * SIDE * 2)
    for (let i = 0; i < SIDE * SIDE; i++)
      cells.set([(i % SIDE) - SIDE / 2, Math.floor(i / SIDE) - SIDE / 2], i * 2)
    g.setAttribute('cell', new THREE.InstancedBufferAttribute(cells, 2))
    g.instanceCount = SIDE * SIDE

    const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
    const own = attribute<'vec2'>('cell', 'vec2')
    // Its square, counted from the plate's corner, and its draws.
    const square = floor(this.middle.div(this.step)).add(own)
    const roll = (k: number) =>
      fract(
        sin(
          dot(
            square.sub(floor(square.div(289)).mul(289)),
            vec2(12.9898 + k * 3.17, 78.233 + k * 7.31),
          ),
        ).mul(43758.5453),
      ) as F
    const spot = square.add(vec2(roll(1), roll(2))).mul(this.step)
    const [mx, my] = [
      spot.x.add(planUniforms.plateOrigin.x),
      spot.y.add(planUniforms.plateOrigin.y),
    ] as [F, F]
    const cell = clamp(
      floor(plateUV(mx, my).mul(planUniforms.plateTexels)),
      vec2(0),
      planUniforms.plateTexels.sub(1),
    )
    const raw = textureLoad(
      planTextures.plate[2],
      ivec2(int(cell.x), int(cell.y)),
    ) as unknown as THREE.Node<'vec4'>
    const code = floor(raw.r.mul(255).add(0.5))
    const use = floor(code.div(16))
    const worn = code.sub(use.mul(16)).div(15)
    const g8 = floor(raw.g.mul(255).add(0.5))
    const wet = g8.div(255)
    const grows = use.equal(LAND.open).and(g8.sub(floor(g8.div(2)).mul(2)).greaterThan(0.5))
    // Thin on the dry and the worn, thick in the wet.
    const share = clamp(
      smoothstep(0.2, 0.65, wet).mul(0.62).add(0.34).sub(worn.mul(0.5)),
      0.02,
      0.9,
    )
    // The square's edge is never seen: they thin out before it.
    const away = length(own).div(SIDE / 2)
    const thinned = share.mul(float(1).sub(smoothstep(0.7, 0.98, away)))
    const up = select(grows.and(roll(3).lessThan(thinned)), float(1), float(0))
      .mul(this.shown)
      .mul(fieldUniforms.reveal)
    const rush = smoothstep(0.55, 0.85, wet.add(roll(4).sub(0.5).mul(0.25)))
    // Farther out each stands for several, so it is broader.
    const broad = this.step.div(STEPS[0]).pow(0.6)
    const size = mix(0.55, 1.15, roll(5))
      .mul(mix(0.8, 1.25, rush))
      .mul(broad)
    const tall = mix(0.24, 0.8, rush)
      .mul(mix(0.7, 1.3, roll(6)))
      .mul(broad.pow(0.5))
    const turn = roll(7).mul(Math.PI * 2)
    const p = positionGeometry
    mat.positionNode = vec3(
      spot.x.add(
        p.x
          .mul(cos(turn))
          .sub(p.y.mul(sin(turn)))
          .mul(size)
          .mul(up),
      ),
      spot.y.add(
        p.x
          .mul(sin(turn))
          .add(p.y.mul(cos(turn)))
          .mul(size)
          .mul(up),
      ),
      groundAt(mx, my)
        .sub(0.06)
        .mul(terrainUniforms.verticalExaggeration)
        .add(p.z.mul(tall).mul(up)),
    )
    const high = p.z
    const dry = mix(GRASS.straw, GRASS.blade, smoothstep(0.25, 0.6, wet))
    const tip = mix(dry, GRASS.rush, rush.mul(0.8))
    const colour = varying(
      mix(mix(GRASS.foot, tip, 0.55), tip, smoothstep(0, 0.8, high)).mul(
        roll(8).mul(0.26).add(0.88),
      ),
    )
    const shaded = groundShade(
      positionWorld.x,
      positionWorld.y,
      max(fwidth(positionWorld.x).mul(planUniforms.fineness), 1e-3) as F,
    )
    mat.colorNode = mix(colour, vec3(SHADE.r, SHADE.g, SHADE.b), shaded.mul(0.75))
    this.mesh = new THREE.Mesh(g, mat)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  /** Per frame: the point looked at, plane metres, and the scale there, metres per CSS pixel. */
  follow(x: number, y: number, mpp: number) {
    const [none, all] = GRASS_MPP
    const t = Math.min(1, Math.max(0, (none - mpp) / (none - all)))
    this.shown.value = t
    this.mesh.visible = t > 0
    const { x: ox, y: oy } = planUniforms.plateOrigin.value
    this.mesh.position.set(ox, oy, 0)
    this.middle.value.set(x - ox, y - oy)
    // As fine as fills the view: about 1,500 pixels of it, and more towards the horizon.
    this.step.value = STEPS.find((s) => s * SIDE > mpp * 1900) ?? STEPS[STEPS.length - 1]
  }
}
