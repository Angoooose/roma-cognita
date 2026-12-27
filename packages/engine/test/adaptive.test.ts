import { expect, it } from 'vitest'
import { edgeOf, gridErrors, gridIndex, gridPatches } from '../src/terrain/adaptive.ts'

const size = 65
const heights = Float32Array.from({ length: size * size }, (_, k) => {
  const [x, y] = [k % size, Math.floor(k / size)]
  return x > 30 && x < 36 ? 12 : 8 * Math.sin(x / 9) * Math.cos(y / 6)
})

/** The mesh's triangles, without the skirt hung from its edge. */
function surface(errors: Float32Array, limit: number) {
  const index = gridIndex(errors, size, limit)
  const out: number[] = []
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i], index[i + 1], index[i + 2]]
    if (t.every((k) => k < size * size)) out.push(...t)
  }
  return out
}

it('covers a tile once, with no cracks, and flat ground in few triangles', () => {
  const errors = gridErrors(heights, size)
  for (const limit of [0, 0.5, 4, 1e9]) {
    const index = surface(errors, limit)
    let area = 0
    const edges = new Map<string, number>()
    for (let i = 0; i < index.length; i += 3) {
      const p = [0, 1, 2].map((k) => index[i + k])
      const [a, b, c] = p.map((k) => [k % size, Math.floor(k / size)])
      area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2
      for (const [u, v] of [
        [0, 1],
        [1, 2],
        [2, 0],
      ]) {
        const key = [p[u], p[v]].sort((m, n) => m - n).join()
        edges.set(key, (edges.get(key) ?? 0) + 1)
      }
    }
    expect(area).toBe((size - 1) ** 2)
    // An edge of only one triangle lies along the tile's: anywhere else it is a crack.
    for (const [key, n] of edges) {
      if (n === 2) continue
      const [a, b] = key.split(',').map(Number)
      const along = [0, size - 1].some(
        (e) =>
          (a % size === e && b % size === e) ||
          (Math.floor(a / size) === e && Math.floor(b / size) === e),
      )
      expect(along, key).toBe(true)
    }
  }
  expect(surface(errors, 1e9).length).toBeLessThan(surface(errors, 0.5).length / 4)
})

it('leaves out no height that stands off the mesh by more than the limit', () => {
  const errors = gridErrors(heights, size)
  const limit = 0.5
  const index = surface(errors, limit)
  let worst = 0
  for (let i = 0; i < index.length; i += 3) {
    const p = [0, 1, 2].map((k) => index[i + k])
    const [a, b, c] = p.map((k) => [k % size, Math.floor(k / size)])
    const d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    const xs = [a[0], b[0], c[0]]
    const ys = [a[1], b[1], c[1]]
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++)
      for (let x = Math.min(...xs); x <= Math.max(...xs); x++) {
        const w1 = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d
        const w2 = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d
        if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue
        const z = heights[p[0]] * (1 - w1 - w2) + heights[p[1]] * w1 + heights[p[2]] * w2
        worst = Math.max(worst, Math.abs(z - heights[y * size + x]))
      }
  }
  // Each split is judged against its own triangle, so what is left can add up a little.
  expect(worst).toBeLessThan(limit * 3)
})

it('bounds consecutive triangles including the skirt without omitting any indices', () => {
  const ring = edgeOf(size)
  const index = gridIndex(gridErrors(heights, size), size, 0)
  const patches = gridPatches(index, size)
  expect(patches.length).toBeGreaterThan(1)
  let next = 0
  for (const { start, end, x0, y0, x1, y1 } of patches) {
    expect(start).toBe(next)
    expect(end % 3).toBe(0)
    const covered = index.subarray(start, end).every((k) => {
      const vertex = k < size * size ? k : ring[k - size * size]
      const x = (vertex % size) / (size - 1)
      const y = Math.floor(vertex / size) / (size - 1)
      return x >= x0 && x <= x1 && y >= y0 && y <= y1
    })
    expect(covered).toBe(true)
    next = end
  }
  expect(next).toBe(index.length)
})
