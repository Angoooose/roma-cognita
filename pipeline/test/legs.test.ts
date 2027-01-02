import { describe, expect, it } from 'vitest'
import { resolveEdge } from '../src/atoms/legs.ts'

describe('resolveEdge', () => {
  it('ends a curve on its last vertex and leaves the next leg to its own kind', async () => {
    // Vertices whose curve, computed, misses them by a rounding error or hits them exactly.
    for (const dx of [0, 0.1, 0.2, 0.37, 0.53, 0.71]) {
      const last: [number, number] = [2.3 + dx, 1.17]
      const next: [number, number] = [3.1 + dx, 0.2]
      const ring = await resolveEdge(
        [
          [0, 0],
          { at: [0.7 + dx, 1.1], via: 'curve' },
          { at: [1.45 + dx, 1.62], via: 'curve' },
          { at: last, via: 'curve' },
          next,
        ],
        'test',
      )
      const i = ring.findIndex((p) => p[0] === last[0] && p[1] === last[1])
      expect(i).toBeGreaterThan(0)
      expect(ring[i + 1]).toEqual(next)
    }
  })
})
