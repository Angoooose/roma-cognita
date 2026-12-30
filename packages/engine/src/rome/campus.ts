import * as THREE from 'three/webgpu'
import {
  abs,
  attribute,
  clamp,
  dFdx,
  dFdy,
  dot,
  float,
  Fn,
  fwidth,
  length,
  max,
  mix,
  positionGeometry,
  positionLocal,
  positionWorld,
  select,
  sign,
  smoothstep,
  sqrt,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { terrainUniforms } from '../terrain/material.ts'
import { seededNoise } from '../terrain/noise.ts'
import { fieldUniforms } from './fields.ts'
import { riverWater } from './river.ts'
import { css, planUniforms } from './shading.ts'
import { groundShade, SHADE } from './sun.ts'

/**
 * The streams of the Campus Martius, the paths trodden over its turf and the walks of the
 * Mausoleum's grove (DESIGN.md §7.7), along the lines the pipeline draws (pipeline
 * campus.ts, where the evidence for each is). They are finer than the plates' texels, so
 * they are meshes of their own. A stream's has its water, the Tiber's own (river.ts) at a
 * stream's size, and its banks up to the land, over a bed the pipeline cuts deeper; the
 * rest lie on the ground.
 */
export interface Ribbon {
  kind: 'stream' | 'hollow' | 'path' | 'walk'
  /** A canal between two walls (euripus.ts): the first year of its works. */
  walled?: { from: number }
  /** The first and last years it is there. */
  years: [number, number]
  /**
   * x, y in plane metres, how much of it shows there, 0 to 1, half its width, and the
   * level of a stream's water.
   */
  pts: [number, number, number, number, number][]
}

type F = THREE.Node<'float'>
type V2 = THREE.Node<'vec2'>
type Ground = (x: number, y: number) => number
const rgb = (hex: string) => {
  const c = new THREE.Color(hex)
  return vec3(c.r, c.g, c.b)
}
const PAINT = {
  earth: rgb('#B3A078'),
  hard: rgb('#C9B992'),
  gravel: rgb('#CDC09D'),
  /** Under the grass at a stream's edge: wet earth, and dry on the face of the bank. */
  mud: rgb('#5F5338'),
  cut: rgb('#8C7C5A'),
  lush: rgb('#828C58'),
  grass: rgb('#989C6A'),
}
/** What lies beside a path that it wears into, metres. */
const MARGIN = { path: 2.6, walk: 1 }
/** Points across a path, so it lies on ground that slopes across it. */
const ACROSS = 5
/** How far a path lies over the ground, so neither shows through the other, metres. */
const OVER = 0.12

/**
 * A stream's banks, metres out from the edge of its water: the foot of the bank, its lip,
 * and where it meets the land again, inside where the pipeline's cut does (`CUT_M`).
 */
const BANK = { foot: 0.25, lip: 1.3, land: 8.2 }
/** How high the lip stands over the water at most, metres. */
const LIP_M = 0.75

/**
 * The height of a stream's surface or bank `out` metres from the edge of its water, where
 * its water lies at `level` and the ground at the bank's end at `land`.
 */
export function bankAt(out: number, level: number, land: number) {
  if (out <= BANK.foot) return level
  const lip = level + Math.min(LIP_M, Math.max(0.12, (land - level) * 0.85))
  if (out <= BANK.lip) {
    const t = (out - BANK.foot) / (BANK.lip - BANK.foot)
    return level + (lip - level) * Math.sqrt(t)
  }
  const t = Math.min(1, (out - BANK.lip) / (BANK.land - BANK.lip))
  return lip + (land - lip) * t
}

interface Surface {
  position: Float32Array
  /** Metres along it, metres left of its middle, half its width, and how much shows. */
  lie: Float32Array
  /** A stream's: its direction, and how it bends. A path's: its years, and 1 for a walk. */
  more: Float32Array
  /** The first and last years it is there. */
  years: Float32Array
  index: Uint32Array
}

/** Points along `lines`, each with those across it that `across` gives, as triangles. */
function sheet(
  lines: Ribbon[],
  across: (
    r: Ribbon,
    i: number,
  ) => { offs: number[]; z: (off: number) => number; more: number[] },
  [ox, oy]: [number, number],
): Surface {
  const position: number[] = []
  const lie: number[] = []
  const more: number[] = []
  const years: number[] = []
  const index: number[] = []
  for (const r of lines) {
    let along = 0
    r.pts.forEach(([x, y, shown, half], i) => {
      const [nx, ny] = leftOf(r, i)
      if (i) along += Math.hypot(x - r.pts[i - 1][0], y - r.pts[i - 1][1])
      const { offs, z, more: own } = across(r, i)
      const first = position.length / 3
      for (const off of offs) {
        position.push(x + nx * off - ox, y + ny * off - oy, z(off))
        lie.push(along, off, half, shown)
        more.push(...own)
        years.push(...r.years)
      }
      if (!i) return
      const n = offs.length
      for (let k = 0; k + 1 < n; k++) {
        const [p, q] = [first - n + k, first + k]
        // Its left is the higher k, so this winds counterclockwise from above.
        index.push(p, q, q + 1, p, q + 1, p + 1)
      }
    })
  }
  return {
    position: new Float32Array(position),
    lie: new Float32Array(lie),
    more: new Float32Array(more),
    years: new Float32Array(years),
    index: new Uint32Array(index),
  }
}

/** The way left of a ribbon at its `i`th point. */
function leftOf(r: Ribbon, i: number): [number, number] {
  const [a, b] = [r.pts[Math.max(0, i - 1)], r.pts[Math.min(r.pts.length - 1, i + 1)]]
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
}

/** The streams' water and banks. */
export function streamSurface(ribbons: Ribbon[], ground: Ground, origin: [number, number]) {
  return sheet(
    ribbons.filter((r) => r.kind === 'stream'),
    (r, i) => {
      const [x, y, , half, level] = r.pts[i]
      const [nx, ny] = leftOf(r, i)
      const reach = half + BANK.land
      const land = [-1, 1].map((s) => ground(x + nx * reach * s, y + ny * reach * s))
      const side = [
        half * 0.5,
        half + BANK.foot,
        half + (BANK.foot + BANK.lip) / 2,
        half + BANK.lip,
        half + 4.2,
        reach,
      ]
      const [p, q] = [
        leftOf(r, Math.max(0, i - 3)),
        leftOf(r, Math.min(r.pts.length - 1, i + 3)),
      ]
      const turn = Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1])
      return {
        offs: [...side.map((o) => -o).reverse(), 0, ...side],
        z: (off) => bankAt(Math.abs(off) - half, level, land[off < 0 ? 0 : 1]),
        more: [ny, -nx, turn / 18],
      }
    },
    origin,
  )
}

/** The paths and walks, over the ground and the banks of the streams running in `year`. */
export function pathSurface(
  ribbons: Ribbon[],
  ground: Ground,
  origin: [number, number],
  year: number,
) {
  const wet = ribbons
    .filter((r) => r.kind === 'stream' && r.years[0] <= year && year <= r.years[1])
    .flatMap((r) => r.pts)
  const over = (x: number, y: number) => {
    const z = ground(x, y)
    let [best, near] = [Infinity, wet[0]]
    for (const q of wet) {
      const d = (q[0] - x) ** 2 + (q[1] - y) ** 2
      if (d < best) [best, near] = [d, q]
    }
    if (!near || best > (near[3] + BANK.land) ** 2) return z
    return Math.max(z, bankAt(Math.sqrt(best) - near[3], near[4], near[4] + LIP_M / 0.85))
  }
  return sheet(
    ribbons.filter((r) => r.kind === 'path' || r.kind === 'walk'),
    (r, i) => {
      const [x, y, , half] = r.pts[i]
      const [nx, ny] = leftOf(r, i)
      const wide = half + MARGIN[r.kind as 'path' | 'walk']
      return {
        offs: Array.from({ length: ACROSS }, (_, k) => ((2 * k) / (ACROSS - 1) - 1) * wide),
        z: (off) => over(x + nx * off, y + ny * off),
        more: [r.years[0], r.years[1], r.kind === 'walk' ? 1 : 0],
      }
    },
    origin,
  )
}

function shapeOf(s: Surface) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(s.position, 3))
  g.setAttribute('lie', new THREE.BufferAttribute(s.lie, 4))
  g.setAttribute('more', new THREE.BufferAttribute(s.more, 3))
  g.setAttribute('years', new THREE.BufferAttribute(s.years, 2))
  g.setIndex(new THREE.BufferAttribute(s.index, 1))
  return g
}

/** Lays the paths again, over the ground as it is in `year` (dug.ts). */
export function layPaths(
  mesh: THREE.Mesh,
  ribbons: Ribbon[],
  ground: Ground,
  origin: [number, number],
  year: number,
) {
  mesh.geometry.dispose()
  mesh.geometry = shapeOf(pathSurface(ribbons, ground, origin, year))
}

function meshOf(s: Surface, mat: THREE.MeshBasicNodeMaterial, origin: [number, number]) {
  const mesh = new THREE.Mesh(shapeOf(s), mat)
  mesh.position.set(origin[0], origin[1], 0)
  mesh.frustumCulled = false
  return mesh
}

/** A see-through material laid `over` metres over its own heights. */
export function laid(over: number) {
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true })
  mat.depthWrite = false
  // The terrain's cells are coarser than its heights here, so it stands a little nearer
  // the eye than the ground it lies on.
  mat.polygonOffset = true
  mat.polygonOffsetFactor = -2
  mat.polygonOffsetUnits = -16
  mat.positionNode = vec3(
    positionLocal.x,
    positionLocal.y,
    positionLocal.z.add(over).mul(terrainUniforms.verticalExaggeration),
  )
  return mat
}

const lie = attribute<'vec4'>('lie', 'vec4')
const more = attribute<'vec3'>('more', 'vec3')
const at = positionGeometry.xy as unknown as V2
export const metresPerPixel = () =>
  max(sqrt(length(dFdx(at)).mul(length(dFdy(at)))).mul(planUniforms.fineness), 1e-4) as F
const noiseAt = (pxM: F) => (scale: number, seed: number) =>
  seededNoise(at.div(scale), seed).mul(float(1).sub(smoothstep(scale * 0.3, scale, pxM)))
export const shadedBy = (colour: THREE.Node<'vec3'>, share: number) =>
  mix(
    colour,
    vec3(SHADE.r, SHADE.g, SHADE.b),
    groundShade(
      positionWorld.x,
      positionWorld.y,
      max(fwidth(positionWorld.x).mul(planUniforms.fineness), 1e-3) as F,
    ).mul(share),
  )
/** The way of the light across the ground, as the river's and the map's relief have it. */
const LIGHT = vec2(-0.707, 0.707)

/** 1 in the years a stream is there, 0 in the rest. */
const standing = () => {
  const years = attribute<'vec2'>('years', 'vec2')
  const y = planUniforms.year
  return select(y.greaterThanEqual(years.x).and(y.lessThanEqual(years.y)), float(1), 0)
}

/** The streams' water and banks as a mesh. */
export function streamMesh(ribbons: Ribbon[], ground: Ground, origin: [number, number]) {
  const mat = laid(0)
  const pxM = metresPerPixel()
  mat.colorNode = Fn(() => {
    const noise = noiseAt(pxM)
    const [off, half] = [lie.y, lie.z]
    const way = more.xy as unknown as V2
    // The edge of the water: in and out by a hand or two, never a drawn line.
    const shore = abs(off)
      .sub(half)
      .add(noise(2.6, 111).mul(0.34))
      .add(noise(0.8, 112).mul(0.16))
      .toVar()
    const left = vec2(way.y.negate(), way.x)
    // It deepens faster than the river does, or all of it would be the river's shallows.
    const water = riverWater(
      at,
      shore.mul(2.4),
      css(pxM),
      { way, along: lie.x, across: off, bend: more.z },
      {
        times: 5,
        shore: (step) => abs(off.add(dot(step, left))).sub(half),
      },
    )
    // The bank: wet mud, a face of cut earth where it is steep, then long grass over it.
    const broken = noise(5, 113).toVar()
    const lip = float(BANK.lip - 0.35)
      .add(broken.mul(1.5))
      .add(noise(1.1, 114).mul(0.3))
    const facing = dot(left.mul(sign(off)).negate(), LIGHT)
    const earth = mix(PAINT.mud, PAINT.cut, smoothstep(0.1, 0.8, shore)).mul(
      float(1).add(facing.mul(0.22)).add(noise(0.7, 115).mul(0.12)),
    )
    const grass = mix(
      PAINT.lush,
      PAINT.grass,
      smoothstep(BANK.lip, BANK.land - 1, abs(off).sub(half).add(broken.mul(1.6))),
    ).mul(
      float(1)
        .add(noise(1.4, 116).mul(0.2))
        .add(noise(0.6, 117).mul(0.16))
        .add(noise(6, 118).mul(0.1)),
    )
    const grown = smoothstep(-0.16, 0.16, shore.sub(lip))
    const bank = mix(earth, grass, grown)
    const soft = pxM.mul(0.6).add(0.06)
    const wet = float(1).sub(smoothstep(soft.negate(), soft, shore))
    // Its grass runs on into the land's.
    const out = float(1).sub(
      smoothstep(4.2, BANK.land - 0.4, abs(off).sub(half).add(broken.mul(1.5))),
    )
    return vec4(
      shadedBy(mix(bank, water, wet), 0.75),
      out
        .mul(smoothstep(0, 0.7, lie.w))
        .mul(fieldUniforms.reveal)
        .mul(standing()),
    )
  })()
  return meshOf(streamSurface(ribbons, ground, origin), mat, origin)
}

/** The paths and walks as a mesh. */
export function pathMesh(
  ribbons: Ribbon[],
  ground: Ground,
  origin: [number, number],
  shown: number,
) {
  const mat = laid(OVER)
  const year = planUniforms.year
  const stands = varying(
    select(year.greaterThanEqual(more.x).and(year.lessThanEqual(more.y)), float(1), 0),
  )
  const pxM = metresPerPixel()
  mat.colorNode = Fn(() => {
    const noise = noiseAt(pxM)
    const [off, half] = [abs(lie.y), lie.z]
    const soft = pxM.mul(0.7)
    const walk = more.z
    // Bare along its middle, and worn into the grass in tongues at its edges.
    const ragged = noise(6, 119)
      .mul(0.8)
      .add(noise(1.6, 120).mul(0.75))
      .mul(mix(float(1), float(0.3), walk))
    const edge = off.sub(half).add(ragged)
    const bare = float(1).sub(
      smoothstep(
        soft.add(0.45).negate(),
        soft.add(mix(float(0.7), float(0.3), walk)),
        edge,
      ),
    )
    const middle = float(1).sub(smoothstep(0, 1, off.div(half)))
    const trodden = mix(
      PAINT.earth,
      PAINT.hard,
      middle.mul(0.7).add(noise(4, 121).mul(0.4)),
    )
    const colour = mix(trodden, PAINT.gravel, walk.mul(0.8)).mul(
      float(1).add(noise(0.8, 122).mul(0.14)),
    )
    const kept = clamp(noise(16, 123).add(0.8), 0.45, 0.88)
    return vec4(
      shadedBy(colour, 0.8),
      bare
        .mul(mix(kept, float(0.85), walk))
        .mul(lie.w)
        .mul(stands)
        .mul(fieldUniforms.reveal),
    )
  })()
  const mesh = meshOf(pathSurface(ribbons, ground, origin, shown), mat, origin)
  // Over the streams it fords.
  mesh.renderOrder = 1
  return mesh
}
