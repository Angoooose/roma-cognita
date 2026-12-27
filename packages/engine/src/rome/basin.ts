import * as THREE from 'three/webgpu'
import { abs, Fn, max, min, positionGeometry, vec2, vec4 } from 'three/tsl'
import { EXAGGERATION } from '@roma-cognita/world'
import { type Frame, PART } from './architecture.ts'
import { RAW } from './builder.ts'
import { laid, metresPerPixel, shadedBy } from './campus.ts'
import { riverWater } from './river.ts'
import { css } from './shading.ts'
import { COL, flat, heap, stack } from './stuffs.ts'
import { beam, lag, SITE_COLOURS as SITE } from './works.ts'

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
 *
 * Augustus's Naumachia is the same kind of thing at three times the size, 1,800 by 1,200 feet
 * (Res Gestae 23), with an island and a bridge (Digital Augustan Rome, Naumachia). Guessed:
 * their size and place, the timber bridge, the wall, and how the ships of 2 BCE were built and
 * drawn up; that there were "thirty beaked triremes or biremes and still more smaller vessels"
 * is his own count.
 */
export interface BasinDesign {
  pool: { depth: number; quay: number; walk: number }
  /** How high its wall stands over the water, and how thick it is, metres. */
  wall: { h: number; thick: number }
  /** The steps on its north side: how many, and how wide the flight is. */
  steps: { n: number; w: number }
  /** An island in its middle, and the timber bridge out to it from its right side. */
  island?: { w: number; l: number }
  bridge?: { w: number }
  /** How wide the gravel is round it, where trees were planted on the rest of its walk (`grove`). */
  path?: number
  grove?: { from: number }
  /** The ships on it, in the years of a show: how many large, how many small. */
  fleet?: { years: [number, number]; large: number; small: number }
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
  const { depth, quay } = d.pool
  const walk = d.path ?? d.pool.walk
  islandOf(F, d, w)
  groveOf(F, d, w, l)
  fleetOf(F, d, w, l)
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

/** The island, walled like the basin, and its bridge on piles. */
function islandOf(F: Frame, d: BasinDesign, w: number) {
  if (!d.island) return
  const { depth, quay } = d.pool
  const [a, b] = [d.island.w / 2, d.island.l / 2]
  F.box(-a, a, -b, b, -depth - 0.4, quay - 0.25, PEPERINO, COL.earth)
  F.box(-a - 0.4, a + 0.4, -b - 0.4, b + 0.4, quay - 0.3, quay - 0.24, COPING, null)
  round(d.island.w, d.island.l, -1, 0.1, (u0, u1, v0, v1) =>
    F.box(u0, u1, v0, v1, quay - 0.4, quay, COPING, COPING),
  )
  // Its floor, and low benches down both long sides for those who watched.
  F.box(-a + 1, a - 1, -b + 1, b - 1, quay - 0.3, quay - 0.05, COPING, GRAVEL)
  for (const s of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const [p, q] = [a - 9 + k * 1.1, a - 9 + (k + 1) * 1.1]
      const z = quay + 0.45 * (4 - k)
      for (const [v0, v1] of [
        [-b + 6, -5],
        [5, b - 6],
      ])
        F.box(s > 0 ? p : -q, s > 0 ? q : -p, v0, v1, quay - 0.1, z, COPING)
    }
  if (!d.bridge) return
  const half = d.bridge.w / 2
  const [u0, u1] = [a - 0.5, w / 2 + d.wall.thick + 0.5]
  const n = Math.round((u1 - u0) / 9)
  // It rises to its middle, so that ships' boats could pass under it.
  const z = (t: number) => quay + 2.6 * Math.sin(Math.PI * t)
  for (let k = 0; k <= n; k++) {
    const t = k / n
    const u = u0 + (u1 - u0) * t
    for (const v of [-half + 0.3, half - 0.3])
      beam(F, [u, v, -depth - 0.4], [u, v, z(t)], 0.4, SITE.timber)
    beam(F, [u, -half - 0.2, z(t) - 0.25], [u, half + 0.2, z(t) - 0.25], 0.4, SITE.timber)
    if (k === n) continue
    const [t1, p] = [(k + 1) / n, u0 + (u1 - u0) * ((k + 1) / n)]
    F.quad(
      [u, -half, z(t)],
      [p, -half, z(t1)],
      [p, half, z(t1)],
      [u, half, z(t)],
      SITE.timber,
    )
    for (const v of [-half, half]) {
      beam(F, [u, v, z(t) - 0.15], [p, v, z(t1) - 0.15], 0.36, SITE.timber)
      beam(F, [u, v, z(t)], [u, v, z(t) + 1.05], 0.12, SITE.pole)
      beam(F, [u, v, z(t) + 1.05], [p, v, z(t1) + 1.05], 0.1, SITE.pole)
    }
  }
}

/** Trees round it, past the gravel, two deep, open before its steps and its bridge. */
function groveOf(F: Frame, d: BasinDesign, w: number, l: number) {
  if (!d.grove || d.path === undefined) return
  const b = F.b
  const was = b.dates
  b.dates = [Math.max(was[0], d.grove.from), was[1], 1, 0]
  const [near, far] = [d.path + 3.5, d.pool.walk - 3.5]
  for (const [j, off] of [near, (near + far) / 2, far].entries()) {
    const [u, v] = [w / 2 + off, l / 2 + off]
    const side = (len: number, at: (s: number) => [number, number]) => {
      const n = Math.round(len / 9)
      for (let k = 0; k < n; k++) {
        const s = -len / 2 + ((k + 0.5 + (j % 2) * 0.4) * len) / n
        const [x, y] = at(s)
        const t = lag(k * 7 + j * 31 + len)
        if (t < 0.12) continue
        F.tree(
          x + (t - 0.5) * 3,
          y + (lag(k + j) - 0.5) * 3,
          2.1 + t * 1.3,
          j === 1 ? 'pine' : 'oak',
          d.pool.quay - 0.3,
        )
      }
    }
    side(2 * v, (s) => [-u, s])
    side(2 * v, (s) => [u, Math.abs(s) < 9 ? 9 * Math.sign(s || 1) : s])
    side(2 * u, (s) => [s, -v])
    side(2 * u, (s) => [
      Math.abs(s) < d.steps.w / 2 + 3 ? (d.steps.w / 2 + 4) * Math.sign(s || 1) : s,
      v,
    ])
  }
  b.dates = was
}

/** Two fleets drawn up either side of the island: galleys, and small craft between them. */
function fleetOf(F: Frame, d: BasinDesign, w: number, l: number) {
  if (!d.fleet || !d.island) return
  const b = F.b
  const was = b.dates
  const [a, z] = d.fleet.years
  b.dates = [Math.max(was[0], a), Math.min(was[1], z), 1, 0]
  if (b.dates[0] <= b.dates[1]) {
    const { large, small } = d.fleet
    for (let k = 0; k < large; k++) {
      const s = k % 2 ? 1 : -1
      const j = Math.floor(k / 2)
      const per = Math.ceil(large / 2)
      const u = -w * 0.44 + (w * 0.88 * (j + 0.5)) / per + (lag(k) - 0.5) * 6
      const v = s * (d.island.l / 2 + l * (0.12 + 0.13 * lag(k + 50)))
      galley(
        F.sub(u, v, (s > 0 ? Math.PI : 0) + (lag(k + 9) - 0.5) * 0.5),
        k % 3 ? 33 : 26,
        k,
      )
    }
    for (let k = 0; k < small; k++) {
      const s = k % 2 ? 1 : -1
      const u = (lag(k + 100) - 0.5) * w * 0.86
      const v = s * (d.island.l / 2 + l * (0.27 + 0.08 * lag(k + 140)))
      galley(F.sub(u, v, (s > 0 ? Math.PI : 0) + (lag(k + 70) - 0.5)), 11, k)
    }
  }
  b.dates = was
}

const HULLS = ['#6E4F36', '#7A4A35', '#5D5A48'].map((c) => new THREE.Color(c))

/** A galley `len` long afloat, its beak to +v, its oars out. */
function galley(F: Frame, len: number, seed: number) {
  const beamW = len > 15 ? len * 0.145 : len * 0.2
  const col = HULLS[seed % 3]
  const deck = SITE.timber
  const N = 7
  const side = Array.from({ length: N + 1 }, (_, k) => {
    const t = k / N
    const half = (beamW / 2) * Math.sin(Math.PI * (0.07 + t * 0.9)) ** 0.55
    const lift = len * 0.045 + len * 0.055 * (2 * t - 1) ** 4
    return [half, -len / 2 + len * t, lift] as const
  })
  for (let k = 0; k < N; k++) {
    const [p, q] = [side[k], side[k + 1]]
    for (const s of [-1, 1])
      F.quad(
        [s * p[0] * 0.75, p[1], -0.15],
        [s * q[0] * 0.75, q[1], -0.15],
        [s * q[0], q[1], q[2]],
        [s * p[0], p[1], p[2]],
        col,
      )
    F.quad(
      [-p[0], p[1], p[2] - 0.3],
      [p[0], p[1], p[2] - 0.3],
      [q[0], q[1], q[2] - 0.3],
      [-q[0], q[1], q[2] - 0.3],
      deck,
    )
  }
  const [bow, stern] = [side[N], side[0]]
  // The curled stern, and the bronze beak at the water.
  beam(
    F,
    [0, stern[1], stern[2] - 0.2],
    [0, stern[1] - len * 0.03, stern[2] + len * 0.07],
    len * 0.014,
    col,
  )
  beam(
    F,
    [0, stern[1] - len * 0.03, stern[2] + len * 0.07],
    [0, stern[1] + len * 0.03, stern[2] + len * 0.1],
    len * 0.011,
    col,
  )
  if (len > 15)
    beam(
      F,
      [0, bow[1] - 0.6, 0.3],
      [0, bow[1] + len * 0.055, 0.2],
      len * 0.018,
      PART.bronze,
    )
  const oars = len > 15 ? 13 : 4
  for (let k = 0; k < oars; k++) {
    const v = -len * 0.34 + (len * 0.66 * k) / (oars - 1)
    for (const s of [-1, 1])
      F.quad(
        [s * beamW * 0.46, v, len * 0.035],
        [s * beamW * 0.46, v + 0.16, len * 0.035],
        [s * (beamW * 0.46 + len * 0.1), v - 0.5, 0.05],
        [s * (beamW * 0.46 + len * 0.1), v - 0.75, 0.05],
        deck,
      )
  }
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
    if (t > 0.4) islandOf(F, t < 1 ? { ...d, bridge: undefined } : d, w)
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
