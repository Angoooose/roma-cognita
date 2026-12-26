import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { buildDesign, type Design } from '../src/rome/monuments.ts'

const DECK = { u: [-14, 14], out: 17, shops: 4, street: { wide: 4.4, z: [-6, -12] } }
const DESIGN = {
  model: 'terrace',
  paving: 'tufa',
  deck: DECK,
  stair: { u: [-19, -15], v: [4, 22], fall: 5 },
  centre: [0, 0],
  size: [40, 40],
  bearing: 0,
  drop: 14,
} as unknown as Design

/** Every triangle of a terrace on vaults, 40 m square, its old edge at y = 20. */
const triangles: THREE.Triangle[] = []
{
  const b = new Builder(0, 0)
  b.face = new THREE.Color('white')
  b.shade = b.face
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    const [p, q, r] = [t[0], t[1], t[2]].map((c) => new THREE.Vector3(c[0], c[1], c[2]))
    triangles.push(new THREE.Triangle(p, q, r))
    tri(...t)
  }
  buildDesign(b, DESIGN, 0)
}

/** Whether nothing stands between two points. */
const clear = (from: [number, number, number], to: [number, number, number]) => {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
  const ray = new THREE.Ray(a, b.clone().sub(a).normalize())
  const at = new THREE.Vector3()
  return triangles.every((t) => {
    const hit = ray.intersectTriangle(t.a, t.b, t.c, false, at)
    return !hit || hit.distanceTo(a) > a.distanceTo(b)
  })
}

it('leaves the street under a terrace open from end to end', () => {
  // A man's height over the ground, down the middle of it.
  expect(clear([-16, 24.1, -4], [16, 24.1, -10.4])).toBe(true)
  // But not beside it, through the masonry.
  expect(clear([-16, 21, -4], [16, 21, -10.4])).toBe(false)
})

it('brings its stair down through it to the street, and leaves the way up open', () => {
  expect(clear([-17, 26, -3.4], [-17, 3, 1.6])).toBe(true)
  // Its foot, at the height it falls to.
  expect(clear([-17, 21.9, -4], [-17, 21.9, -4.8])).toBe(true)
  expect(clear([-17, 21.9, -4], [-17, 21.9, -5.2])).toBe(false)
})

it('opens each shop under it in front, and by a door onto the street', () => {
  for (const k of [0, 1, 2, 3]) {
    const x = -14 + 7 * (k + 0.5)
    const floor = -6 - 1.5 * k + 0.3
    expect(clear([x, 39, floor + 1.5], [x, 25, floor + 1.5])).toBe(true)
  }
})
