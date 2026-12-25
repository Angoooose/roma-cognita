import * as THREE from 'three/webgpu'
import { PART } from './architecture.ts'
import { Builder, C, type Pt } from './builder.ts'

/**
 * What stands round the generated farmhouses outside Rome (pipeline farms.ts, where the
 * evidence for each is): the trodden earth and the track to the lane, the walled yard with
 * its pond, the threshing floor and the straw stacked by it. The houses are lots, like the
 * city's. All plane metres, heights over the sea.
 */
export interface FarmGround {
  /** The first and last years it stands. */
  from: number
  to: number
  /** The level of its yards. */
  base: number
  tone: number
  /** Yard floors, corner by corner, and walls: x and y of each end, and the height. */
  floors: Pt[][]
  walls: number[][]
  /** x, y, radius. */
  pond?: number[]
  /** x, y, ground, radius. */
  threshing?: number[]
  stacks?: number[][]
  /**
   * Patches of trodden ground: the middle, x, y, z, then two rings of as many points, the
   * inner first, each from the middle.
   */
  earth?: number[][]
  /** The track's two edges in turn, x, y, z. */
  track?: number[]
}

const EARTH = new THREE.Color('#B5A27C')
const TRACK = new THREE.Color('#B9A67F')
/** Beaten clay, swept (Varro 1.51). */
const FLOOR = new THREE.Color('#CDBB95')
const STRAW = new THREE.Color('#D6BE84')
const WALLS = [new THREE.Color('#C9B894'), new THREE.Color('#BDAA88')]
/** How far the trodden ground lies over the ground, so neither shows through the other, metres. */
const OVER = 0.12
/** Half a yard wall's thickness: a foot and a half in all (Cato, On Agriculture 15). */
const HALF_WALL = 0.22
/** Sides to a straw stack. */
const STACK_SIDES = 12
/** How far its foot goes down, where the yard stands over lower ground. */
const DEEP = 3

export function farmGround(b: Builder, f: FarmGround) {
  // Draped: each corner stands over its own ground.
  type Corner = { at: number[]; ground: number }
  const tri = (p: Corner, q: Corner, r: Corner, colour: THREE.Color) =>
    b.tri(p.at, q.at, r.at, [p.ground, q.ground, r.ground], colour)
  const quad = (p: Corner, q: Corner, r: Corner, s: Corner, colour: THREE.Color) => {
    tri(p, q, r, colour)
    tri(p, r, s, colour)
  }
  for (const [x, y, z, ...ring] of f.earth ?? []) {
    // Two rings of points, the outer one sunk a little, so its edge wears out into the
    // grass and does not stand over it.
    const n = ring.length / 6
    const at = (i: number, k: number): Corner => {
      const o = (i * n + (k % n)) * 3
      return {
        at: [x + ring[o], y + ring[o + 1], i ? -0.12 : OVER],
        ground: z + ring[o + 2],
      }
    }
    const mid: Corner = { at: [x, y, OVER], ground: z }
    for (let k = 0; k < n; k++) {
      tri(mid, at(0, k), at(0, k + 1), EARTH)
      quad(at(0, k), at(1, k), at(1, k + 1), at(0, k + 1), EARTH)
    }
  }
  const t = f.track ?? []
  for (let i = 0; i + 11 < t.length; i += 6) {
    const at = (k: number): Corner => ({
      at: [t[i + k], t[i + k + 1], OVER - 0.03],
      ground: t[i + k + 2],
    })
    quad(at(0), at(3), at(9), at(6), TRACK)
  }
  for (const [p, q, r, s] of f.floors) {
    const at = ([x, y]: Pt) => [x, y, 0.1]
    b.quad(at(p), at(q), at(r), at(s), f.base, C.yard)
  }
  const wall = WALLS[Math.floor(f.tone * WALLS.length) % WALLS.length]
  for (const [ax, ay, cx, cy, h] of f.walls) {
    const L = Math.hypot(cx - ax, cy - ay) || 1
    const [ux, uy] = [(cx - ax) / L, (cy - ay) / L]
    const at = (d: number, o: number, z: number) => [
      ax + ux * d + uy * o,
      ay + uy * d - ux * o,
      z,
    ]
    const T = HALF_WALL
    const corners: Pt[] = [
      [0, T],
      [L, T],
      [L, -T],
      [0, -T],
    ]
    corners.forEach(([d, o], k) => {
      const [e, p] = corners[(k + 1) % 4]
      b.quad(at(d, o, -DEEP), at(e, p, -DEEP), at(e, p, h), at(d, o, h), f.base, wall)
    })
    // Its coping: two slopes to a ridge, against the rain.
    const ridge = h + 0.28
    b.quad(at(0, T, h), at(L, T, h), at(L, 0, ridge), at(0, 0, ridge), f.base, C.yardWall)
    b.quad(at(L, -T, h), at(0, -T, h), at(0, 0, ridge), at(L, 0, ridge), f.base, C.yardWall)
    for (const [d, s] of [
      [0, 1],
      [L, -1],
    ])
      b.tri(at(d, -T * s, h), at(d, T * s, h), at(d, 0, ridge), f.base, C.yardWall)
  }
  if (f.pond) {
    const [x, y, r] = f.pond
    b.prism(x, y, r + 0.3, 0, 0.35, 12, f.base, wall)
    b.prism(x, y, r, 0.3, 0.37, 12, f.base, PART.water)
  }
  if (f.threshing) {
    const [x, y, z, r] = f.threshing
    b.prism(x, y, r + 0.25, -1, 0.26, 20, z, wall)
    b.prism(x, y, r, 0.1, 0.3, 20, z, FLOOR)
  }
  for (const [x, y, z, r] of f.stacks ?? []) {
    // Rounded shoulders to a point, as straw sheds rain when it is stacked.
    const profile = [
      [0.86, -0.6],
      [1, 0.35],
      [0.96, 0.75],
      [0.68, 1.12],
      [0.3, 1.4],
      [0.05, 1.52],
    ]
    const at = (i: number, k: number) => {
      const a = (k / STACK_SIDES) * Math.PI * 2
      const [w, h] = profile[i]
      return [x + Math.cos(a) * w * r, y + Math.sin(a) * w * r, i ? h * r : h]
    }
    for (let i = 0; i + 1 < profile.length; i++)
      for (let k = 0; k < STACK_SIDES; k++)
        b.quad(at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k), z, STRAW)
  }
}
