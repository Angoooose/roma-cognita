import { expect, it } from 'vitest'
import { leastOn, Pace } from '../src/pace.ts'

/** Draws `frames` as the camera moves, on a GPU that takes `cost` ms at a scale. */
function move(pace: Pace, frames: number, cost: (scale: number) => number, ratio = 2) {
  let now = 1000
  let scale = 1
  const scales: number[] = []
  for (let i = 0; i < frames; i++) {
    pace.moved(now)
    scale = pace.scale(now, ratio)
    scales.push(scale)
    pace.drawn(scale, now, now + cost(scale))
    now += Math.max(1000 / 60, cost(scale))
  }
  return { now, scale, scales }
}

it('draws a map at rest whole, however slow the GPU', () => {
  const pace = new Pace()
  expect(pace.scale(0, 2)).toBe(1)
  const { now } = move(pace, 60, (s) => 10 + 40 * s * s)
  expect(pace.scale(now, 2)).toBeLessThan(1)
  expect(pace.scale(now + 1000, 2)).toBe(1)
})

it('finds a size the GPU keeps up with, and keeps to it', () => {
  const pace = new Pace()
  const cost = (s: number) => 4 + 20 * s * s
  const { scale, scales } = move(pace, 200, cost)
  expect(cost(scale)).toBeLessThan(1000 / 60)
  expect(scale).toBeGreaterThan(0.55)
  expect(new Set(scales.slice(-150)).size).toBe(1)
})

it('draws moving frames whole where the GPU can', () => {
  expect(move(new Pace(), 200, () => 5).scale).toBe(1)
})

it('goes no coarser than the screen allows', () => {
  expect(move(new Pace(), 200, () => 90, 2).scale).toBe(0.5)
  expect(move(new Pace(), 200, () => 90, 1).scale).toBe(0.75)
  expect(leastOn(3)).toBe(0.5)
})
