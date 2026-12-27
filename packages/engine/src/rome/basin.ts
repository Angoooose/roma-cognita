import * as THREE from 'three/webgpu'
import { abs, Fn, max, min, positionGeometry, vec2, vec4 } from 'three/tsl'
import { EXAGGERATION } from '@roma-cognita/world'
import { type Frame, PART } from './architecture.ts'
import { RAW } from './builder.ts'
import { laid, metresPerPixel, shadedBy } from './campus.ts'
import { riverWater } from './river.ts'
import { css } from './shading.ts'
import { COL, flat, heap, stack } from './stuffs.ts'

/**
 * A basin of still water dug in the ground (Agrippa's Stagnum): a low wall round it, a
 * quay outside that, and in the middle of one side marble steps down to the water. Its
 * frame's level is the water's. The ground under it is dug by the pipeline (dug.ts), and
 * its heights are the ground's, drawn out with it.
 *
 * Digital Augustan Rome (Stagnum Agrippae) gives the wall, "at least 1.5 m above the
 * water level on the N side", of peperino; the "flight of three marble steps", its top
 * step at the highest the water can have come; and quays, from Tacitus' _crepidines_
 * (Ann. 15.37). How wide the quays were and what they were paved with is not known, nor
 * how deep the water was, only that it floated a barge; nor how it was dug.
 */
export interface BasinDesign {
  pool: { depth: number; quay: number; walk: number }
  /** How high its wall stands over the water, and how thick it is, metres. */
  wall: { h: number; thick: number }
  /** The steps on its north side: how many, and how wide the flight is. */
  steps: { n: number; w: number }
}

/** Its wall's stone, peperino, and the coping's. */
const PEPERINO = new THREE.Color('#A79E8C')
const COPING = new THREE.Color('#BDB4A1')
const GRAVEL = new THREE.Color('#CDC09D')
/** A step's rise and tread, metres. */
const STEP = { rise: 0.24, tread: 0.42 }

/** Four strips round a rectangle `w` by `l`, from `a` metres out from its edge to `b`. */
function round(
  w: number,
  l: number,
  a: number,
  b: number,
  each: (u0: number, u1: number, v0: number, v1: number) => void,
) {
  const [u, v] = [w / 2, l / 2]
  each(-u - b, u + b, v + a, v + b)
  each(-u - b, u + b, -v - b, -v - a)
  each(-u - b, -u - a, -v - a, v + a)
  each(u + a, u + b, -v - a, v + a)
}

export function basin(F: Frame, d: BasinDesign, w: number, l: number) {
  const { depth, quay, walk } = d.pool
  const { h, thick } = d.wall
  const half = d.steps.w / 2
  const [u, v] = [w / 2, l / 2]
  round(w, l, thick, walk, (u0, u1, v0, v1) =>
    F.box(u0, u1, v0, v1, quay - 1.2, quay, PEPERINO, GRAVEL),
  )
  // The wall, open where the steps come down through it on the north.
  const wall = (u0: number, u1: number, v0: number, v1: number) => {
    F.box(u0, u1, v0, v1, -depth - 0.4, h - 0.22, PEPERINO, null)
    F.box(u0 - 0.06, u1 + 0.06, v0 - 0.06, v1 + 0.06, h - 0.22, h, COPING, COPING, true)
  }
  wall(-u - thick, u + thick, -v - thick, -v)
  wall(-u - thick, -u, -v, v)
  wall(u, u + thick, -v, v)
  for (const s of [-1, 1])
    wall(
      Math.min(s * half, s * (u + thick)),
      Math.max(s * half, s * (u + thick)),
      v,
      v + thick,
    )
  // From the quay down to the top step, which the water reaches at its highest, and on.
  const { rise, tread } = STEP
  const down = Math.max(1, Math.round((quay - 0.06) / rise))
  for (let i = 0; i < down; i++)
    F.box(
      -half,
      half,
      v,
      v + thick + 0.02 + tread * i,
      -depth,
      0.06 + rise * i,
      PART.statue,
    )
  for (let i = 1; i < d.steps.n; i++)
    F.box(-half, half, v - tread * i, v, -depth, 0.06 - rise * i, PART.statue)
}

/**
 * The basin while it is dug and walled, year by year. No source describes the works: the
 * order, dug first and walled from the south round, and what lies about are inferred from
 * what any such basin needed.
 */
export function basinWorks(F: Frame, d: BasinDesign, w: number, l: number) {
  const b = F.b
  const W = b.works
  if (!W) return
  b.works = null
  b.rise = null
  const { depth, quay, walk } = d.pool
  const { h, thick } = d.wall
  const [u, v] = [w / 2, l / 2]
  const floor = -depth + 0.12
  for (let y = W.first; y <= Math.min(W.last, W.to); y++) {
    b.dates = [y, y, 1, 0]
    const t = (y - W.from) / Math.max(1, W.years - 1)
    flat(
      F,
      [
        [-u, -v],
        [u, -v],
        [u, v],
        [-u, v],
      ],
      floor,
      RAW.earth,
      COL.pit,
    )
    // The earth thrown up where its quay will be, trodden level.
    round(w, l, 0, walk, (u0, u1, v0, v1) =>
      F.box(u0, u1, v0, v1, -depth, quay - 0.12, COL.earth, COL.earth),
    )
    // The wall's length, the south side first and then both flanks northwards.
    const built = Math.max(0, t * 1.25 - 0.25) * (w + 2 * l)
    const south = Math.min(w, built)
    if (south > 1) F.box(-u, -u + south, -v - thick, -v, -depth, h - 0.22, PEPERINO)
    const flank = Math.min(l, Math.max(0, built - w) / 2)
    if (flank > 1)
      for (const s of [-1, 1])
        F.box(
          Math.min(s * u, s * (u + thick)),
          Math.max(s * u, s * (u + thick)),
          -v,
          -v + flank,
          -depth,
          h - 0.22,
          PEPERINO,
        )
    // Spoil still to be carted, less each year, and blocks for the wall by where it has got to.
    for (let k = 0; k < Math.round(9 * (1 - t)); k++) {
      const [a, c] = [((k * 0.618) % 1) - 0.5, ((k * 0.382 + 0.2) % 1) - 0.5]
      heap(
        F.sub(a * w * 0.8, c * l * 0.8),
        5 + (k % 3) * 2,
        1.6 + (k % 2) * 0.6,
        COL.earth,
        k,
        floor,
      )
    }
    if (t < 1)
      for (const s of [-1, 1])
        stack(F.sub(s * (u - 7), -v + flank + 8, 0, floor), PEPERINO, 4, 3, y + s)
  }
  b.works = W
}

/** A basin's water: where it lies, and the years it is full (buildModel.ts). */
export interface Pool {
  centre: [number, number]
  size: [number, number]
  bearing: number
  /** Its surface over the sea, metres. */
  level: number
  years: [number, number]
}

type F = THREE.Node<'float'>
type V2 = THREE.Node<'vec2'>
/** How much of the river's ripple stands on it: a breeze's. */
const STILL = 0.35

/** A pool's water as a mesh: the river's own, with no current. */
export function poolMesh(p: Pool) {
  const [w, l] = p.size
  const g = new THREE.PlaneGeometry(w, l)
  const mat = laid(0)
  mat.transparent = false
  mat.depthWrite = true
  mat.positionNode = null
  const at = positionGeometry.xy
  const [c, k] = [Math.cos(p.bearing), Math.sin(p.bearing)]
  mat.colorNode = Fn(() => {
    const pxM = metresPerPixel()
    const shore = (x: F, y: F) => max(abs(x).sub(w / 2), abs(y).sub(l / 2))
    const face = {
      times: 1,
      still: STILL,
      // `past` is in the map's axes, the pool's own turned from them.
      shore: (past: V2) =>
        shore(
          at.x.add(past.x.mul(c)).sub(past.y.mul(k)),
          at.y.add(past.x.mul(k)).add(past.y.mul(c)),
        ),
    }
    // Kept clear by the aqueduct, so without the river's silt but at its very edge.
    const out = min(shore(at.x, at.y).mul(2.2), 0)
    const water = riverWater(vec2(at.x, at.y), out, css(pxM), undefined, face)
    return vec4(shadedBy(water, 0.75), 1)
  })()
  const mesh = new THREE.Mesh(g, mat)
  mesh.position.set(p.centre[0], p.centre[1], p.level * EXAGGERATION)
  mesh.rotation.z = -p.bearing
  mesh.frustumCulled = false
  mesh.userData.years = p.years
  return mesh
}
