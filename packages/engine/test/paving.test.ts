import { describe, expect, it } from 'vitest'
import { Frame } from '../src/rome/architecture.ts'
import { Builder, C } from '../src/rome/builder.ts'
import { frayedPaving, mixtilinearBasin } from '../src/rome/paving.ts'

/** Every corner drawn. */
const drawn = (draw: (F: Frame) => void) => {
  const at: number[][] = []
  const b = new Builder(0, 0)
  b.tri = (...t: Parameters<Builder['tri']>) => void at.push(t[0], t[1], t[2])
  draw(new Frame(b, 0, 0, 0, 0))
  return at
}

describe('paving with no known edge', () => {
  const at = drawn((F) => frayedPaving(F, 60, 50, { back: 16, right: 5 }, 0.1, C.tufa))
  const tops = at.filter((p) => p[2] > -0.05)
  const slabs = (from: number, to: number) =>
    tops.filter(([x, y]) => y >= from && y < to && x > -29.9 && x < 29.9).length

  it('thins out towards its back, and never stands over its whole part', () => {
    expect(slabs(-13, -9)).toBeGreaterThan(slabs(-19, -15))
    expect(slabs(-19, -15)).toBeGreaterThan(slabs(-25, -21))
    expect(Math.max(...at.map((p) => p[2]))).toBeCloseTo(0.1, 5)
  })

  it('keeps between its front, its left side and how far it may fray', () => {
    for (const [x, y] of at) {
      expect(x).toBeGreaterThanOrEqual(-30.001)
      expect(x).toBeLessThanOrEqual(35.001)
      expect(y).toBeGreaterThanOrEqual(-25.001)
      expect(y).toBeLessThanOrEqual(25.001)
    }
  })
})

it('draws a basin with its apse on the one side', () => {
  const at = drawn((F) => mixtilinearBasin(F, { at: [0, 0], size: [6, 2], turn: 0 }))
  const ys = at.map((p) => p[1])
  expect(Math.min(...ys)).toBeCloseTo(-1.6, 5)
  expect(Math.max(...ys)).toBeCloseTo(1 + 1 + 0.6, 1)
  expect(Math.max(...at.map((p) => Math.abs(p[0])))).toBeCloseTo(3.6, 5)
})
