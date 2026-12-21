import { expect, it } from 'vitest'
import { tileIndex } from '../src/rome/buildModel.ts'
import { frontBays } from '../src/rome/street.ts'

it('sorts triangles into tiles, keeping each one whole and inside its tile’s box', () => {
  const position: number[] = []
  const N = 60
  for (let t = 0; t < N; t++) {
    const [x, y] = [((t * 379) % 1500) - 700, ((t * 211) % 1100) - 500]
    position.push(x, y, 0, x + 4, y, 3, x, y + 4, 6)
  }
  const index = Uint32Array.from({ length: N * 3 }, (_, i) => i)
  const mesh = {
    attributes: {
      position: { array: Float32Array.from(position), itemSize: 3 },
      ground: { array: new Float32Array(N * 3).fill(20), itemSize: 1 },
    },
    index,
  } as unknown as Parameters<typeof tileIndex>[0]
  const tiles = tileIndex(mesh)
  expect(tiles.length).toBeGreaterThan(1)
  expect(tiles.reduce((n, t) => n + t.count, 0)).toBe(N * 3)
  expect([...index].sort((a, b) => a - b)).toEqual([...Array(N * 3).keys()])
  for (const t of tiles)
    for (let i = t.start; i < t.start + t.count; i++) {
      if (i % 3 === 0)
        expect([index[i + 1], index[i + 2]]).toEqual([index[i] + 1, index[i] + 2])
      const at = [0, 1, 2].map((a) => position[index[i] * 3 + a] + (a === 2 ? 20 : 0))
      at.forEach((v, a) => {
        expect(v).toBeGreaterThanOrEqual(t.min[a])
        expect(v).toBeLessThanOrEqual(t.max[a])
      })
    }
})

it('gives every bay of a block of flats a shop or a stair door', () => {
  const { bay, shops, stair } = frontBays(0, 0.4, 30)
  const n = Math.round(30 / bay)
  expect([...shops, ...stair].sort((a, b) => a - b)).toEqual([...Array(n).keys()])
})
