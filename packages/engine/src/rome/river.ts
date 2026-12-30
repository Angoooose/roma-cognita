import * as THREE from 'three/webgpu'
import {
  abs,
  attribute,
  cameraPosition,
  clamp,
  cos,
  dFdx,
  dFdy,
  dot,
  float,
  Fn,
  fract,
  fwidth,
  length,
  max,
  mix,
  normalize,
  positionGeometry,
  positionLocal,
  positionWorld,
  pow,
  reflect,
  select,
  sin,
  smoothstep,
  sqrt,
  texture,
  uniform,
  varying,
  vec2,
  vec3,
} from 'three/tsl'
import { terrainUniforms } from '../terrain/material.ts'
import { seededNoise } from '../terrain/noise.ts'
import { bakedNoise } from '../terrain/water.ts'
import type { Ground } from './PlanLayer.ts'
import { css, groundShadowed, planTextures, planUniforms } from './shading.ts'
import { fieldUniforms } from './fields.ts'
import { mulberry32 } from './random.ts'
import { groundShade, SHADE } from './sun.ts'

/**
 * The Tiber through the model of Rome (DESIGN.md §7.7): its water, a level surface of
 * its own over the bed the pipeline sinks for it (model.ts `BED`), and its banks, painted
 * on the ground.
 *
 * What the sources say of it is cited on its record (`tiberis`, data/places/rome.yaml):
 * a yellow river, "with swirling eddies full of golden sand" (Vergil, _Aeneid_ 7.31),
 * reeds and poplars beside it, and a bank that runs from where the ground first slopes
 * down to the water (Digest 43.12.3). How strong its colour was, how it ran and how wide
 * its banks were are judgements, and the eddies are only how water looks: none is a claim.
 *
 * It does not move, as nothing on the map does (terrain/water.ts).
 */

type F = THREE.Node<'float'>
type V2 = THREE.Node<'vec2'>
type V3 = THREE.Node<'vec3'>

const rgb = (hex: string) => {
  const c = new THREE.Color(hex)
  return vec3(c.r, c.g, c.b)
}

/** Its colour over the deep channel, over most of it, and where silt lies shallow. */
const DEEP = rgb('#56694A')
const BODY = rgb('#757D55')
const SILT = rgb('#998C60')
/** The bed seen through the last of the water, and mud wet and dry beside it. */
export const BED = rgb('#8A7A58')
const MUD = rgb('#7F6D4D')
const SAND = rgb('#B3A077')
/** What grows on the bank: rough grass, greener down by the water, and sedge. */
const GRASS = rgb('#9C9F69')
const LUSH = rgb('#858C56')
const SEDGE = rgb('#6E7547')
/** What the water mirrors: the sky low down and overhead, and the green of the far bank. */
const HAZE = rgb('#D3D6C8')
const ZENITH = rgb('#93AFBC')
const SHORE = rgb('#4F5B3A')
const GLINT = rgb('#FFF3D6')
const LIGHT = new THREE.Vector3(-0.5, 0.5, 0.707).normalize()

/** The top of the bank, metres from the water, before it wanders (pipeline fields.ts `RIVERSIDE_M`). */
const BANK_TOP_M = 19

/** The sizes of its ripples, metres, with how steep each stands and how it lies to the current. */
const RIPPLES = [
  { across: 11, steep: 0.05, turn: 0.35, seed: 5 },
  { across: 4.4, steep: 0.075, turn: -0.3, seed: 11 },
  { across: 1.7, steep: 0.085, turn: 0.2, seed: 17 },
  { across: 0.7, steep: 0.07, turn: -0.15, seed: 23 },
]

/** The current at a point: its direction, metres down the river and to the left of its middle, and how it bends there. */
interface Flow {
  way: V2
  along: F
  across: F
  /** 1 / the bend's radius, metres: positive where it turns left. */
  bend: F
}

/** Water like the river's, but a stream's. */
interface Brook {
  /** How many times smaller than the river's its ripples, streaks and shallows are. */
  times: number
  /** How far from its water, metres, a step off the point drawn is: negative in it. */
  shore: (step: V2) => F
  /** How much of the river's ripple it has, where it does not run: a share. */
  still?: number
}

/** The river's signed distance at `at`, metres from the plate's corner: negative in the water. */
const shoreAt = (at: V2) =>
  texture(
    planTextures.plate[1],
    vec2(at.x.div(planUniforms.plateSize.x), at.y.negate().div(planUniforms.plateSize.y)),
  )
    .level(float(0))
    .g.mul(255)
    .sub(128)
    .div(127)
    .mul(planUniforms.plateClamps.z)

/**
 * The water's colour at `at`, metres from the plate's corner, `river` metres from its
 * shore (negative in the water). Deep and green down its channel, which lies towards the
 * outside of each bend; tawny with silt in the shallows and on the insides, where it is
 * laid down; drawn out along the current in streaks. Its face is broken by ripples of
 * several sizes, rougher in some reaches than others, that catch the light and mirror the
 * sky and the bank beyond. Each size goes as it gets too fine to draw at `mpp`, metres
 * per CSS pixel. A `brook` is the same water so many times smaller, with its own banks.
 */
export function riverWater(at: V2, river: F, mpp: F, flow?: Flow, brook?: Brook): V3 {
  const times = brook?.times ?? 1
  const px = mpp.mul(times).toVar()
  const out = river.negate().mul(times).toVar()
  const way = flow ? normalize(flow.way) : vec2(1, 0)
  const s = (flow ? flow.along : at.x).mul(times).toVar()
  const n = (flow ? flow.across : at.y).mul(times).toVar()
  const fine = (across: number) => float(1).sub(smoothstep(across * 0.15, across * 0.5, px))
  const field = (long: number, wide: number, seed: number) =>
    bakedNoise(
      vec2(s.div(long), n.div(wide)).add(vec2(seed * 7.13, seed * 3.71)),
      wide / 1000,
      px,
    )
      .value.sub(0.5)
      .mul(2)

  // --- its depth and colour ------------------------------------------------------------
  const drift = field(75, 24, 1).toVar()
  /** 1 on the inside of a sharp bend, −1 on the outside. */
  const inside = flow ? clamp(flow.bend.mul(n).mul(7 / times), -1, 1) : float(0)
  const depth = smoothstep(0, 32, out.sub(inside.mul(7)).add(drift.mul(6))).toVar()
  const streaks = flow
    ? field(110, 6.5, 2)
        .mul(0.6)
        .add(field(46, 2.6, 3).mul(0.4).mul(fine(2.6)))
        .mul(smoothstep(1, 9, out))
        .toVar()
    : float(0)
  const load = clamp(
    float(1)
      .sub(depth)
      .mul(0.74)
      .add(streaks.mul(0.24))
      .add(drift.mul(0.1))
      .add(inside.mul(0.08)),
    0,
    1,
  )
  const body = mix(
    mix(DEEP, BODY, smoothstep(0, 0.45, load.add(0.12))),
    SILT,
    smoothstep(0.35, 1, load),
  )
  const colour = mix(
    body,
    BED,
    float(1)
      .sub(smoothstep(0, 3.5, out))
      .mul(0.55),
  ).toVar()

  // --- its face ------------------------------------------------------------------------
  // Slick in some reaches, ruffled in others, and quiet along the banks.
  const rough = smoothstep(-0.45, 0.5, field(130, 28, 4))
    .mul(0.85)
    .add(0.25)
    .mul(smoothstep(0, 9, out).mul(0.7).add(0.3))
    .toVar()
  const slope = vec2(0, 0).toVar()
  const warp = vec2(0, 0).toVar()
  for (const { across, steep, turn, seed } of RIPPLES) {
    const [c, k] = [Math.cos(turn), Math.sin(turn)]
    // Longer across the current than along it, as wavelets lie.
    const p = vec2(
      s.mul(c).add(n.mul(k)).div(across),
      n
        .mul(c)
        .sub(s.mul(k))
        .div(across * 1.8),
    )
    const g = bakedNoise(
      p.add(warp).add(vec2(seed * 7.13, seed * 3.71)),
      across / 1000,
      px,
    ).grad.toVar()
    warp.assign(g.mul(0.35))
    slope.addAssign(
      vec2(g.x.mul(c).sub(g.y.mul(k)), g.x.mul(k).add(g.y.mul(c))).mul(
        fine(across).mul(steep),
      ),
    )
  }
  slope.mulAssign(rough.mul(brook?.still ?? 1))
  // From the current's own axes to the map's.
  const tilt = vec2(
    slope.x.mul(way.x).sub(slope.y.mul(way.y)),
    slope.x.mul(way.y).add(slope.y.mul(way.x)),
  )
  const N = normalize(vec3(tilt.x.negate(), tilt.y.negate(), 1)).toVar()
  const V = normalize(cameraPosition.sub(positionWorld)).toVar()
  const L = vec3(LIGHT.x, LIGHT.y, LIGHT.z)
  colour.mulAssign(clamp(dot(N, L).div(LIGHT.z).sub(1).mul(0.8).add(1), 0.84, 1.16))

  // --- what it mirrors -----------------------------------------------------------------
  const facing = clamp(dot(N, V), 0, 1)
  const mirror = pow(float(1).sub(facing), 3).mul(0.8).add(0.05).toVar()
  const R = reflect(V.negate(), N).toVar()
  const sky = mix(HAZE, ZENITH, smoothstep(0.05, 0.85, R.z))
  // The ray off the water meets the bank if, by the height of what grows on it, it has
  // passed over the shore.
  const tall = field(30, 30, 6)
    .mul(2.5)
    .add(6.5)
    .div(brook ? 7 : 1)
  // Its line in the water is drawn from a calmer face: from the ripples' own, it would
  // break into specks.
  const calm = reflect(
    V.negate(),
    normalize(vec3(tilt.x.mul(-0.35), tilt.y.mul(-0.35), 1)),
  ).toVar()
  const past = calm.xy.div(max(calm.z, 0.12)).mul(tall)
  const seen = brook ? brook.shore(past as unknown as V2).mul(times) : shoreAt(at.add(past))
  const bank = smoothstep(-3, 7, seen)
  colour.assign(mix(colour, mix(sky, SHORE, bank.mul(0.8)), mirror))
  const glint = pow(clamp(dot(N, normalize(L.add(V))), 0, 1), 110)
  return mix(colour, GLINT, glint.mul(fine(6)).mul(0.2))
}

/**
 * The river's bank over the ground's `colour`, at `at`, metres from the plate's corner,
 * `river` metres from the water: mud and sand at its edge, sedge, then rough grass up to
 * its top, where the fields begin. `lit` is the light on the ground.
 */
export function riverBank(colour: V3, at: V2, river: F, lit: F, mpp: F): V3 {
  const mottle = (across: number, seed: number) =>
    seededNoise(at.div(across), seed).mul(
      float(1).sub(smoothstep(across * 0.3, across, mpp)),
    )
  const slow = seededNoise(at.div(60), 91).toVar()
  const mid = mottle(13, 92).toVar()
  const small = mottle(3.1, 93).toVar()
  // Its top wanders, but as one line the fields all stop at.
  const top = float(BANK_TOP_M)
    .add(slow.mul(9))
    .add(seededNoise(at.div(26), 94).mul(3))
  const soft = max(mpp, 1.1)
  const on = float(1).sub(smoothstep(top.sub(soft), top.add(soft), river))
  const height = clamp(river.div(BANK_TOP_M), 0, 1)

  const grass = mix(LUSH, GRASS, clamp(height.add(mid.mul(0.7)).add(slow.mul(0.4)), 0, 1))
  const sedge = smoothstep(
    0.02,
    0.3,
    mid.mul(0.8).add(slow.mul(0.7)).add(small.mul(0.35)).add(float(0.3).sub(height)),
  )
  const green = mix(grass, SEDGE, sedge.mul(0.55)).mul(
    float(1).add(small.mul(0.16)).add(mottle(0.9, 95).mul(0.14)),
  )
  // A margin of mud, wider where the bank shelves, drying to sand above.
  const shelf = float(2.6).add(slow.mul(5)).add(mid.mul(2.2)).max(0.5)
  const bare = float(1).sub(smoothstep(shelf.mul(0.7), shelf.add(1.6), river.add(small)))
  const earth = mix(MUD, SAND, smoothstep(0.4, 3.2, river.add(small.mul(1.2)))).mul(
    float(1).add(small.mul(0.1)),
  )
  // A darker brow along its top, where it falls from the level of the fields.
  const brow = float(1)
    .sub(smoothstep(0, 3, abs(river.sub(top.sub(1.5)))))
    .mul(0.13)
  const ground = mix(green, earth, bare).mul(float(1).sub(brow)).mul(lit)
  return mix(colour, ground, on)
}

/** How much of the water is its own surface at a plane point, rather than painted on the ground. */
export const surfaced = (mx: F, my: F) => planUniforms.meshShown.mul(groundShadowed(mx, my))

/** The surface's cells, metres a side, in whole texels of the ground's grid. */
const CELL_TEXELS = 4
/** No water is looked for further than this from the river's course, metres. */
const NEAR_COURSE_M = 260
/** The bends are measured over this many of the course's points either way. */
const BEND_POINTS = 5

export interface RiverSurface {
  /** Three numbers a corner, round `origin`. */
  position: Float32Array
  /** The current there: its direction (x, y), and metres down the river and left of it. */
  flow: Float32Array
  /** 1 / the bend's radius, positive turning left. */
  bend: Float32Array
  index: Uint32Array
}

/**
 * The river's surface: a level sheet at `level` over every part of the ground that lies
 * no higher and is near its `course` (downstream, plane metres), each corner carrying the
 * current there.
 */
export function riverSurface(
  g: Pick<Ground, 'heights' | 'width' | 'height' | 'x0' | 'y1' | 'texel'>,
  course: [number, number][],
  level: number,
  [ox, oy]: [number, number],
): RiverSurface {
  const far = [0]
  for (let k = 1; k < course.length; k++)
    far.push(
      far[k - 1] +
        Math.hypot(course[k][0] - course[k - 1][0], course[k][1] - course[k - 1][1]),
    )
  const bends = course.map((_, k) => {
    const a = course[Math.max(0, k - BEND_POINTS)]
    const b = course[k]
    const c = course[Math.min(course.length - 1, k + BEND_POINTS)]
    const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]]
    const run = (Math.hypot(ux, uy) + Math.hypot(vx, vy)) / 2
    return run ? Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) / run : 0
  })
  const nearest = (x: number, y: number) => {
    let best = Infinity
    let at = 0
    let t = 0
    // Run millions of times: it makes no arrays.
    for (let k = 0; k + 1 < course.length; k++) {
      const ax = course[k][0]
      const ay = course[k][1]
      const dx = course[k + 1][0] - ax
      const dy = course[k + 1][1] - ay
      const u = Math.max(
        0,
        Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)),
      )
      const d = (x - ax - dx * u) ** 2 + (y - ay - dy * u) ** 2
      if (d < best) {
        best = d
        at = k
        t = u
      }
    }
    return { d: Math.sqrt(best), at, t }
  }
  const position: number[] = []
  const flow: number[] = []
  const bend: number[] = []
  const index: number[] = []
  if (course.length < 2)
    return {
      position: new Float32Array(),
      flow: new Float32Array(),
      bend: new Float32Array(),
      index: new Uint32Array(),
    }
  const S = CELL_TEXELS
  const nx = Math.ceil(g.width / S) + 1
  /** A corner's number, or −1 where it is too far from the river; made when first met. */
  const corners = new Map<number, number>()
  const corner = (i: number, j: number) => {
    const key = j * nx + i
    const had = corners.get(key)
    if (had !== undefined) return had
    const [x, y] = [g.x0 + i * S * g.texel, g.y1 - j * S * g.texel]
    const { d, at, t } = nearest(x, y)
    if (d > NEAR_COURSE_M) {
      corners.set(key, -1)
      return -1
    }
    // The way is read between the middles of the course's steps, so it turns evenly.
    const wayOf = (k: number) => {
      const [p, q] = [
        course[Math.max(0, k - 1)],
        course[Math.min(course.length - 1, k + 1)],
      ]
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
      return [(q[0] - p[0]) / L, (q[1] - p[1]) / L]
    }
    const [w0, w1] = [wayOf(at), wayOf(at + 1)]
    const [wx, wy] = [w0[0] + (w1[0] - w0[0]) * t, w0[1] + (w1[1] - w0[1]) * t]
    const [ax, ay] = course[at]
    const [dx, dy] = [course[at + 1][0] - ax, course[at + 1][1] - ay]
    const left = Math.sign(dx * (y - ay) - dy * (x - ax)) || 1
    const id = position.length / 3
    position.push(x - ox, y - oy, level)
    flow.push(wx, wy, far[at] + (far[at + 1] - far[at]) * t, left * d)
    bend.push(bends[at] + (bends[at + 1] - bends[at]) * t)
    corners.set(key, id)
    return id
  }
  for (let j = 0; j * S < g.height; j++)
    for (let i = 0; i * S < g.width; i++) {
      let wet = false
      for (let r = j * S; r < Math.min(g.height, (j + 1) * S) && !wet; r++)
        for (let c = i * S; c < Math.min(g.width, (i + 1) * S) && !wet; c++)
          wet = g.heights[r * g.width + c] <= level
      if (!wet) continue
      const [a, b, c, d] = [
        corner(i, j),
        corner(i + 1, j),
        corner(i + 1, j + 1),
        corner(i, j + 1),
      ]
      if (a < 0 || b < 0 || c < 0 || d < 0) continue
      // Rows run south, so this winds counterclockwise from above.
      index.push(a, d, c, a, c, b)
    }
  return {
    position: new Float32Array(position),
    flow: new Float32Array(flow),
    bend: new Float32Array(bend),
    index: new Uint32Array(index),
  }
}

/** The river's surface as a mesh, standing with the model. */
export function riverMesh(surface: RiverSurface, [ox, oy]: [number, number]) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(surface.position, 3))
  geometry.setAttribute('current', new THREE.BufferAttribute(surface.flow, 4))
  geometry.setAttribute('bend', new THREE.BufferAttribute(surface.bend, 1))
  geometry.setIndex(new THREE.BufferAttribute(surface.index, 1))

  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true })
  mat.depthWrite = false
  mat.positionNode = vec3(
    positionLocal.x,
    positionLocal.y,
    positionLocal.z.mul(terrainUniforms.verticalExaggeration),
  )
  // Metres from the plate's corner, from the mesh's own small numbers: the plane's are
  // hundreds of kilometres, too large for a float to hold a ripple's place.
  const shift = uniform(new THREE.Vector2()).onRenderUpdate((_, self) =>
    (self as unknown as { value: THREE.Vector2 }).value.set(
      ox - planUniforms.plateOrigin.value.x,
      oy - planUniforms.plateOrigin.value.y,
    ),
  )
  const at = positionGeometry.xy.add(shift as unknown as V2) as unknown as V2
  const [mx, my] = [positionWorld.x, positionWorld.y]
  const across = positionGeometry.xy
  const pxM = max(
    sqrt(length(dFdx(across)).mul(length(dFdy(across)))).mul(planUniforms.fineness),
    1e-4,
  ) as F
  const current = attribute<'vec4'>('current', 'vec4')
  const river = shoreAt(at)
  const flow = {
    way: current.xy,
    along: current.z,
    across: current.w,
    bend: attribute<'float'>('bend', 'float'),
  }
  const water = Fn(() => riverWater(at, river, css(pxM), flow))()
  const shaded = groundShade(mx, my, max(fwidth(mx).mul(planUniforms.fineness), 1e-3) as F)
  mat.colorNode = mix(
    water,
    vec3(SHADE.r, SHADE.g, SHADE.b),
    // Water gives back some of the sky even in the shade.
    shaded.mul(0.7),
  )
  // It thins out over its last metre and a half, unevenly, onto the bed.
  const aa = max(fwidth(river).mul(planUniforms.fineness).mul(0.7), 0.05)
  const ragged = seededNoise(at.div(3.4), 96).mul(0.7)
  const edge = float(1).sub(
    smoothstep(aa.max(1.3).negate(), aa, river.add(ragged.mul(smoothstep(-6, 0, river)))),
  )
  mat.opacityNode = select(river.lessThan(aa), edge, float(0)).mul(surfaced(mx, my))

  const mesh = new THREE.Mesh(geometry, mat)
  mesh.position.set(ox, oy, 0)
  return mesh
}

/** Reeds are drawn while the ground under the eye is finer than this, metres per CSS pixel. */
export const REEDS_M_PX = 1.4
/** The blades of a clump, how tall one its size stands, and how broad each is, metres. */
const BLADES = 22
const BLADE = { tall: 2.3, wide: 0.13 }
/** A clump's numbers (`reedMesh`'s `at`). */
export const REED_FLOATS = 6
const REED_FOOT = rgb('#5F6A3A')
const REED = rgb('#8C9455')
const REED_TIP = rgb('#B5AC76')

/**
 * The reeds along the water: a tuft of blades, copied to each clump (`at`: x, y round the
 * origin, its ground, its size, and the first and last years it grows), turned and shaded its own way.
 */
export function reedMesh(at: Float32Array, [ox, oy]: [number, number]) {
  const rand = mulberry32(53)
  const position: number[] = []
  for (let k = 0; k < BLADES; k++) {
    const [a, d] = [rand() * Math.PI * 2, Math.sqrt(rand())]
    const [x, y] = [Math.cos(a) * d, Math.sin(a) * d]
    const turn = rand() * Math.PI
    const [wx, wy] = [(Math.cos(turn) * BLADE.wide) / 2, (Math.sin(turn) * BLADE.wide) / 2]
    const tall = BLADE.tall * (0.6 + rand() * 0.5)
    // Each leans out from the clump's middle a little.
    const lean = 0.15 + rand() * 0.35
    position.push(x - wx, y - wy, -0.3, x + wx, y + wy, -0.3)
    position.push(x + Math.cos(a) * lean, y + Math.sin(a) * lean, tall)
  }
  const clumps = new THREE.InstancedInterleavedBuffer(at, REED_FLOATS)
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('clump', new THREE.InterleavedBufferAttribute(clumps, 4, 0))
  g.setAttribute('grows', new THREE.InterleavedBufferAttribute(clumps, 2, 4))
  g.instanceCount = at.length / REED_FLOATS

  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  const clump = attribute<'vec4'>('clump', 'vec4')
  const own = fract(clump.x.mul(0.731).add(clump.y.mul(0.417)))
  const turn = own.mul(Math.PI * 2)
  const [c, s] = [cos(turn), sin(turn)]
  const p = positionGeometry
  // They come up with the fields (fields.ts `reveal`).
  const grows = attribute<'vec2'>('grows', 'vec2')
  const y = planUniforms.year
  const there = y.greaterThanEqual(grows.x).and(y.lessThanEqual(grows.y))
  // Of no size in the years it does not grow.
  const size = select(there, clump.w, 0)
  const up = p.z.mul(size).mul(fieldUniforms.reveal)
  mat.positionNode = vec3(
    clump.x.add(p.x.mul(c).sub(p.y.mul(s)).mul(size)),
    clump.y.add(p.x.mul(s).add(p.y.mul(c)).mul(size)),
    clump.z.mul(terrainUniforms.verticalExaggeration).add(up),
  )
  const high = clamp(p.z.div(BLADE.tall), 0, 1)
  mat.colorNode = mix(
    mix(REED_FOOT, REED, smoothstep(0, 0.6, high)),
    REED_TIP,
    smoothstep(0.55, 1, high).mul(0.8),
  ).mul(varying(own.mul(0.26).add(0.87)))
  const mesh = new THREE.Mesh(g, mat)
  mesh.position.set(ox, oy, 0)
  mesh.frustumCulled = false
  return mesh
}
