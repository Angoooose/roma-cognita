import { describe, expect, it } from 'vitest'
import { type FarmKind, layFarm, PORCH_IN, rangeCorners } from '../src/rome/farms.ts'

const KINDS: FarmKind[] = ['hut', 'cottage', 'yard', 'court', 'villa']

/** A repeatable run of numbers from 0 to 1. */
const draws = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
const farms = KINDS.flatMap((kind) =>
  Array.from({ length: 200 }, (_, k) => layFarm(kind, draws(k + 1))),
)

describe('the farms round Rome', () => {
  it('have ranges that do not stand in one another', () => {
    for (const { ranges } of farms)
      ranges.forEach(({ box: a }, i) => {
        for (const { box: b } of ranges.slice(i + 1)) {
          const across = Math.min(a[1], b[1]) - Math.max(a[0], b[0])
          const along = Math.min(a[3], b[3]) - Math.max(a[2], b[2])
          expect(Math.min(across, along)).toBeLessThan(PORCH_IN + 1e-6)
        }
      })
  })

  it('have every range the right way round, so its roof slopes out', () => {
    for (const { ranges } of farms)
      for (const range of ranges) {
        const [a, b, c] = rangeCorners(range)
        const turn = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
        expect(turn).toBeGreaterThan(0)
      }
  })

  it('have their ponds in the yard and their threshing floors outside', () => {
    for (const { yard, pond, threshing, w } of farms) {
      if (pond && yard) {
        const [u, v, r] = pond
        expect(u - r).toBeGreaterThan(yard[0])
        expect(u + r).toBeLessThan(yard[1])
        expect(v - r).toBeGreaterThan(yard[2])
        expect(v + r).toBeLessThan(yard[3])
      }
      if (threshing) {
        const [u, , r] = threshing
        expect(u + r < 0 || u - r > w).toBe(true)
      }
    }
  })
})
