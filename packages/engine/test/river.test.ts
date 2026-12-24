import { expect, it } from 'vitest'
import { riverSurface } from '../src/rome/river.ts'

/** Ground at 20 m with a river 80 m wide sunk in it, running south down the middle. */
const heights = Float32Array.from({ length: 200 * 200 }, (_, i) =>
  Math.abs(((i % 200) + 0.5) * 4 - 400) < 40 ? 9 : 20,
)
const ground = { heights, width: 200, height: 200, x0: 0, y1: 800, texel: 4 }
const straight = Array.from(
  { length: 41 },
  (_, k) => [400, 800 - k * 20] as [number, number],
)

it('lies level over the water and nowhere else, facing up', () => {
  const s = riverSurface(ground, straight, 10, [400, 400])
  expect(s.index.length).toBeGreaterThan(0)
  for (let i = 0; i < s.position.length; i += 3) {
    expect(Math.abs(s.position[i])).toBeLessThan(40 + 16)
    expect(s.position[i + 2]).toBe(10)
  }
  const p = (k: number) => [s.position[s.index[k] * 3], s.position[s.index[k] * 3 + 1]]
  for (let k = 0; k < s.index.length; k += 3) {
    const [a, b, c] = [p(k), p(k + 1), p(k + 2)]
    expect((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])).toBeGreaterThan(0)
  }
})

it('carries the current: its way, how far down it is, and which side', () => {
  const s = riverSurface(ground, straight, 10, [400, 400])
  for (let i = 0; i < s.position.length / 3; i++) {
    const [wx, wy, along, across] = s.flow.subarray(i * 4, i * 4 + 4)
    expect([wx, wy]).toEqual([expect.closeTo(0), expect.closeTo(-1)])
    expect(along).toBeCloseTo(400 - s.position[i * 3 + 1], 3)
    // Going south, left is east.
    expect(across).toBeCloseTo(s.position[i * 3], 3)
    expect(s.bend[i]).toBeCloseTo(0)
  }
})

it('reads a bend by its radius, positive turning left', () => {
  // A quarter turn, 300 m in radius, from south to east.
  const round = Array.from({ length: 24 }, (_, k) => {
    const a = Math.PI + (k * 20) / 300
    return [700 + Math.cos(a) * 300, 700 + Math.sin(a) * 300] as [number, number]
  })
  const wet = { ...ground, heights: new Float32Array(200 * 200) }
  const s = riverSurface(wet, round, 10, [0, 0])
  const mid = [...s.bend].filter((_, i) => Math.abs(s.flow[i * 4 + 2] - 220) < 40)
  expect(mid.length).toBeGreaterThan(0)
  for (const b of mid) expect(b).toBeCloseTo(1 / 300, 3)
})

it('is nothing without a course', () => {
  expect(riverSurface(ground, [], 10, [0, 0]).index).toHaveLength(0)
})
