import * as THREE from 'three/webgpu'
import { C } from './builder.ts'
import { LEVEL } from './evidence.ts'
import { inRing } from './lanes.ts'
import { mulberry32 } from './random.ts'

/**
 * The trees of the model of Rome (pipeline fields.ts, model.ts lay them out): copies of
 * one shape, a crown on a trunk, which each tree's own numbers (`TREE_FLOATS`) make a
 * pine, an oak, an olive, a fruit tree, a cypress, a willow or a
 * poplar. The shape is built at three levels of detail (`treeShape`): with foliage close in, a lumpy crown further out, and a few
 * faces from afar. Which trees stand where is generated, except in the recorded gardens
 * and groves, whose planting is too.
 *
 * Their habits are the ancient authors': the pine bare of branches but at its top
 * (Pliny, Natural History 16.17), "a very tall trunk, which spread itself out at the
 * top" (Pliny the Younger, Letters 6.16); the cypress of two kinds, one tapering, one
 * spreading its branches (Natural History 16.60); the olive of one stem and many
 * branches (16.53). The poplar is the broad black or white one of the river's banks, not
 * the narrow Lombardy poplar, a later garden tree. Their sizes are illustrative.
 */
export const TREE = {
  mixed: 0,
  olive: 1,
  fruit: 2,
  oak: 3,
  cypress: 4,
  pine: 5,
  willow: 6,
  poplar: 7,
  /** Not a tree: a clump of reeds, drawn by river.ts (`reedMesh`). */
  reeds: 8,
  /** A bush of a hedge (plots.ts `boundary`): leaves to the ground, on no trunk to speak of. */
  shrub: 9,
}

/**
 * A tree's numbers: x, y, its ground and its turn; its crown's half-width, half-height
 * and middle over the ground, and its trunk's half-width; its colour, and how far its
 * crown tapers; the years it stands, how flat its crown is beneath (its fraction) with how
 * high over the ground its foot is, in tenths of a metre (`footOf`), and, in one number, whether its leaves are needles (1) and how it is known (2 × its `LEVEL`).
 */
export const TREE_FLOATS = 16
/** The sides of the tiles trees are drawn in, metres: close in, and from afar. */
const NEAR_M = 150
const FAR_M = 600

/** A run of trees, and the middle of its tile, local plane metres. */
export interface TreeTile {
  start: number
  count: number
  x: number
  y: number
  /** The tiles it is made of, when drawn closer in. */
  parts: TreeTile[]
}

export interface Trees {
  data: Float32Array
  tiles: TreeTile[]
}

/** The share of cypresses of the spreading kind: Pliny gives none. */
const SPREADING = 0.18

/**
 * One tree's numbers, `r` the size the pipeline gave it. They follow from where it
 * stands, so a tree is the same in every phase of the building whose ground it is in.
 */
export function treeForm([
  x,
  y,
  r,
  ground,
  kind,
  from,
  to,
  level = LEVEL.generated,
  up = 0,
]: number[]): number[] {
  const rand = mulberry32(Math.round(x * 10) * 73856093 + Math.round(y * 10) * 19349663)
  let k = kind
  if (k === TREE.mixed) {
    const t = rand()
    k = t < 0.45 ? TREE.cypress : t < 0.9 ? TREE.oak : TREE.pine
  }
  const [wide, tall] = [0.88 + rand() * 0.24, 0.88 + rand() * 0.24]
  // Half-width, half-height, middle, trunk; taper, flatness beneath, needles.
  const spreading = k === TREE.cypress && rand() < SPREADING
  const [R, H, Z, trunk, taper, flat, needle] =
    k === TREE.olive
      ? [r, r * 0.52, r * 0.86, 0.26, 0, 0.35, 0]
      : k === TREE.fruit
        ? [r, r * 0.66, r * 1, 0.16, 0.1, 0.2, 0]
        : k === TREE.oak
          ? [r * 1.05, r * 0.85, r * 1.35, 0.36, 0.1, 0.35, 0]
          : k === TREE.pine
            ? [r * 1.3, r * 0.5, r * 2.5, 0.38, 0, 0.7, 1]
            : k === TREE.willow
              ? [r * 1.2, r * 0.85, r * 1.1, 0.3, 0.05, 0.15, 0]
              : k === TREE.poplar
                ? [r * 0.85, r * 1.25, r * 1.6, 0.3, 0.3, 0.1, 0]
                : k === TREE.shrub
                  ? [r, r * 0.82, r * 0.7, 0.07, 0.15, 0.1, 0]
                  : spreading
                    ? [r * 0.72, r * 1.25, r * 1.4, 0.26, 0.6, 0, 1]
                    : [Math.max(0.9, r * 0.36), r * 1.7, r * 1.78, 0.2, 0.8, 0, 1]
  const base =
    k === TREE.olive
      ? C.olive
      : k === TREE.fruit
        ? C.fruit
        : k === TREE.cypress
          ? C.cypress
          : k === TREE.willow
            ? C.willow
            : k === TREE.poplar
              ? C.poplar
              : k === TREE.shrub
                ? C.shrub[Math.floor(rand() * C.shrub.length)]
                : C.tree[Math.floor(rand() * C.tree.length)]
  const light = 0.88 + rand() * 0.24
  const warm = (rand() - 0.5) * 0.1
  return [
    x,
    y,
    ground,
    rand() * Math.PI * 2,
    R * wide,
    H * tall,
    Z * tall,
    trunk,
    base.r * light * (1 + warm),
    base.g * light,
    base.b * light * (1 - warm),
    taper,
    from,
    to,
    flat + Math.round(up * 10),
    needle + 2 * level,
  ]
}

/**
 * The foot of a tree growing in the open earth, metres: a little under the ground, which
 * marks it to go down with the terrain as far as that is let down (ModelLayer
 * `fieldDrop`). One planted on anything built stays with what it is planted on.
 */
export const IN_EARTH = -0.1

/** Which of `trees` (x, y and the years each stands) grow in none of `yards` standing with them. */
export function inOpenEarth(
  trees: { at: number[]; years: number[] }[],
  yards: { ring: number[][]; years: number[] }[],
): boolean[] {
  const cell = 25
  const grid = new Map<string, typeof yards>()
  for (const yard of yards) {
    const [xs, ys] = [0, 1].map((k) => yard.ring.map((p) => Math.floor(p[k] / cell)))
    for (let i = Math.min(...xs); i <= Math.max(...xs); i++)
      for (let j = Math.min(...ys); j <= Math.max(...ys); j++) {
        const key = `${i},${j}`
        const has = grid.get(key)
        if (has) has.push(yard)
        else grid.set(key, [yard])
      }
  }
  return trees.map(({ at: [x, y], years }) => {
    const near = grid.get(`${Math.floor(x / cell)},${Math.floor(y / cell)}`) ?? []
    return !near.some(
      (yard) =>
        yard.years[0] <= years[1] && yard.years[1] >= years[0] && inRing(x, y, yard.ring),
    )
  })
}

/** How high over the ground a tree's foot is, metres, of a terrace or a mound, from its numbers. */
export const footOf = (flat: number) => Math.floor(flat) / 10

/** Sorts trees into tiles, and those into the larger tiles they are drawn by from afar. */
export function tileTrees(rows: number[][]): Trees {
  const by = <T>(list: T[], key: (t: T) => string) => {
    const m = new Map<string, T[]>()
    for (const t of list) {
      const k = key(t)
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(t)
    }
    return m
  }
  const cell = (side: number) => (r: number[]) =>
    `${Math.floor(r[0] / side)},${Math.floor(r[1] / side)}`
  const middle = (key: string, side: number) =>
    key.split(',').map((v) => (Number(v) + 0.5) * side)
  const data = new Float32Array(rows.length * TREE_FLOATS)
  let at = 0
  const tiles: TreeTile[] = []
  for (const [K, far] of by(rows, cell(FAR_M))) {
    const [x, y] = middle(K, FAR_M)
    const tile: TreeTile = { start: at, count: far.length, x, y, parts: [] }
    for (const [k, near] of by(far, cell(NEAR_M))) {
      const [nx, ny] = middle(k, NEAR_M)
      tile.parts.push({ start: at, count: near.length, x: nx, y: ny, parts: [] })
      for (const r of near) data.set(r, at++ * TREE_FLOATS)
    }
    tiles.push(tile)
  }
  return { data, tiles }
}

/** What a corner of the shape belongs to. */
export const PART = { crown: 0, wood: 1, leaves: 2 }

/**
 * The shape at a level of detail: 0 close in, 1 further out, 2 from afar, 3 where a crown
 * is only a few pixels, in as few faces as have a top and a shaded side. A corner is at
 * `position`, in the crown's half-widths and half-heights from its middle (wood: its
 * height as a share of the crown's middle's), and off that by `corner`, in the trunk's
 * half-widths (wood) or the leaves' size; `corner`'s fourth number is what it is a
 * `PART` of. `leaf` is where it is on its sprig of leaves, and that sprig's own number.
 * With each tree's own numbers they make eight attributes, as many as WebGPU draws from.
 */
export function treeShape(level: 0 | 1 | 2 | 3) {
  const rand = mulberry32(41)
  const position: number[] = []
  const normal: number[] = []
  const corner: number[] = []
  const leaf: number[] = []
  const index: number[] = []
  const put = (p: V, n: V, c: V, l: V, kind: number) => {
    position.push(...p)
    normal.push(...n)
    corner.push(...c, kind)
    leaf.push(...l)
    return corner.length / 4 - 1
  }

  // The crown swells into boughs: how far out it reaches in a direction.
  const boughs = Array.from({ length: 11 }, () =>
    unit([rand() - 0.5, rand() - 0.5, rand() - 0.4]),
  )
  const reach = (d: V) =>
    0.7 + 0.36 * Math.max(...boughs.map((b) => Math.max(0, dot3(b, d) * 2.6 - 1.6)))

  // The crown itself; inside the leaves, close in, it is only the dark behind them.
  const ball =
    level === 3
      ? new THREE.OctahedronGeometry(1, 0)
      : new THREE.IcosahedronGeometry(1, level === 0 ? 1 : level === 1 ? 2 : 0)
  const bp = ball.getAttribute('position')
  const seen = new Map<string, number>()
  // So that each covers as much of the ground: the last is square from above.
  const swell = [0.8, 1.06, 1.12, 1.36][level]
  for (let i = 0; i < bp.count; i++) {
    const d = unit([bp.getX(i), bp.getY(i), bp.getZ(i)])
    const k = d.map((v) => v.toFixed(3)).join()
    if (!seen.has(k)) {
      const s = (level >= 2 ? 0.86 : reach(d)) * swell
      seen.set(k, put([d[0] * s, d[1] * s, d[2] * s], d, [0, 0, 0], [0, 0, 0], PART.crown))
    }
    index.push(seen.get(k)!)
  }
  ball.dispose()
  const built = () => ({ position, normal, corner, leaf, index })
  if (level >= 2) return built()

  // The trunk, and close in three limbs from it up into the crown.
  const sides = level === 0 ? 6 : 3
  const wood = (a: V, b: V, wa: number, wb: number) => {
    const ring = [a, b].map((p, e) =>
      Array.from({ length: sides }, (_, s) => {
        const t = (s / sides) * Math.PI * 2
        const n: V = [Math.cos(t), Math.sin(t), 0]
        const w = e ? wb : wa
        return put(p, n, [n[0] * w, n[1] * w, 0], [0, 0, 0], PART.wood)
      }),
    )
    for (let s = 0; s < sides; s++) {
      const [p, q, r, t] = [
        ring[0][s],
        ring[0][(s + 1) % sides],
        ring[1][(s + 1) % sides],
        ring[1][s],
      ]
      index.push(p, q, r, p, r, t)
    }
  }
  wood([0, 0, -0.3], [0, 0, 1], 1.15, 0.7)
  if (level === 1) return built()
  for (let l = 0; l < 3; l++) {
    const t = (l / 3) * Math.PI * 2 + rand()
    wood([0, 0, 0.62], [Math.cos(t) * 0.55, Math.sin(t) * 0.55, 1], 0.6, 0.3)
  }

  // Sprigs of leaves over the crown, each facing out from it, tipped a little.
  for (let s = 0; s < SPRIGS; s++) {
    // Evenly round the ball (a golden spiral), and a little uneven.
    const z = 1 - (2 * (s + 0.5)) / SPRIGS
    const a = s * 2.39996 + rand() * 0.3
    const w = Math.sqrt(1 - z * z)
    const d: V = [Math.cos(a) * w, Math.sin(a) * w, z]
    const out = reach(d) * (0.86 + rand() * 0.16)
    const face = unit([d[0] + rand() - 0.5, d[1] + rand() - 0.5, d[2] + rand() * 0.7 - 0.1])
    const u0 = unit(cross3(face, Math.abs(face[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]))
    const v0 = cross3(face, u0)
    const turn = rand() * Math.PI * 2
    const [ct, st] = [Math.cos(turn), Math.sin(turn)]
    const size = 0.8 + rand() * 0.45
    const own = rand()
    const c = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i, j]) => {
      const [p, q] = [(i * ct - j * st) * size, (i * st + j * ct) * size]
      return put(
        [d[0] * out, d[1] * out, d[2] * out],
        d,
        [u0[0] * p + v0[0] * q, u0[1] * p + v0[1] * q, u0[2] * p + v0[2] * q],
        [(i + 1) / 2, (j + 1) / 2, own],
        PART.leaves,
      )
    })
    index.push(c[0], c[1], c[2], c[0], c[2], c[3])
  }
  return built()
}

/** How many sprigs of leaves a crown has close in. */
const SPRIGS = 210

/**
 * Two sprigs side by side, broad leaves and needles, each of its leaves lighter or
 * darker: red its lightness, alpha where there is leaf.
 */
export function leafTexture() {
  const S = 128
  const data = new Uint8Array(S * 2 * S * 4)
  const rand = mulberry32(7)
  for (let k = 0; k < 2; k++) {
    const [count, long, broad] = k === 0 ? [95, 0.1, 0.042] : [230, 0.105, 0.014]
    for (let n = 0; n < count; n++) {
      const a = rand() * Math.PI * 2
      const d = Math.sqrt(rand()) * 0.4
      const [cx, cy] = [0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d]
      // Each points outward, more or less.
      const t = a + (rand() - 0.5) * 1.8
      const [ct, st] = [Math.cos(t), Math.sin(t)]
      const tone = 120 + rand() * 135
      const reach = Math.ceil(long * S)
      const [px, py] = [Math.round(cx * S), Math.round(cy * S)]
      for (let j = -reach; j <= reach; j++)
        for (let i = -reach; i <= reach; i++) {
          const [x, y] = [px + i, py + j]
          if (x < 1 || y < 1 || x >= S - 1 || y >= S - 1) continue
          const u = (i * ct + j * st) / S / long
          const v = (-i * st + j * ct) / S / broad
          if (u * u + v * v > 1) continue
          const o = (y * S * 2 + x + k * S) * 4
          data[o] = data[o + 1] = data[o + 2] = tone * (Math.abs(v) < 0.18 ? 0.88 : 1)
          data[o + 3] = 255
        }
    }
    // Between the leaves their own lightness, so no dark rim is filtered in.
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const o = (y * S * 2 + x + k * S) * 4
        if (data[o + 3] === 0) data[o] = data[o + 1] = data[o + 2] = 180
      }
  }
  const tex = new THREE.DataTexture(data, S * 2, S)
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

type V = [number, number, number]
const dot3 = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross3 = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const unit = (a: V): V => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
