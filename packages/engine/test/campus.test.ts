import { expect, it } from 'vitest'
import { bankAt, pathSurface, type Ribbon, streamSurface } from '../src/rome/campus.ts'

const stream: Ribbon = {
  kind: 'stream',
  years: [-132, -26],
  pts: Array.from({ length: 41 }, (_, i) => [1000 + i * 3, 2000, 1, 1.5, 14 - i * 0.01]),
}
const path: Ribbon = {
  kind: 'path',
  years: [-54, 100000],
  pts: Array.from({ length: 41 }, (_, i) => [1060, 1940 + i * 3, 1, i < 20 ? 1.5 : 3, 0]),
}
const origin: [number, number] = [1000, 2000]
const LAND = 15

const facesUp = (s: ReturnType<typeof streamSurface>) => {
  const at = (i: number) => s.position.subarray(i * 3, i * 3 + 3)
  for (let k = 0; k < s.index.length; k += 3) {
    const [a, b, c] = [0, 1, 2].map((j) => at(s.index[k + j]))
    const up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    expect(up).toBeGreaterThan(0)
  }
}

it('raises a bank from the water to the land, never dipping', () => {
  expect(bankAt(-1, 14, LAND)).toBe(14)
  expect(bankAt(8.2, 14, LAND)).toBeCloseTo(LAND)
  for (let d = 0; d < 8.2; d += 0.1)
    expect(bankAt(d + 0.1, 14, LAND)).toBeGreaterThanOrEqual(bankAt(d, 14, LAND))
})

it("lays a stream's water level across, under its banks, facing up", () => {
  const s = streamSurface([stream, path], () => LAND, origin)
  facesUp(s)
  for (let i = 0; i < s.position.length / 3; i++) {
    const [off, half] = [Math.abs(s.lie[i * 4 + 1]), s.lie[i * 4 + 2]]
    const z = s.position[i * 3 + 2]
    if (off <= half) expect(z).toBeCloseTo(14 - Math.floor(s.lie[i * 4] / 3) * 0.01, 3)
    else expect(z).toBeGreaterThan(13.5)
    expect(z).toBeLessThanOrEqual(LAND)
  }
})

it('lays a path on the ground and down over the banks of a stream it fords', () => {
  // The bed is cut deeper than the water, and the path must not lie on it.
  const bed = (_x: number, y: number) => (Math.abs(y - 2000) < 6 ? 13 : LAND)
  const s = pathSurface([stream, path], bed, origin, -40)
  facesUp(s)
  for (let i = 0; i < s.position.length / 3; i++) {
    const [y, z] = [s.position[i * 3 + 1], s.position[i * 3 + 2]]
    if (Math.abs(y) > 10) expect(z).toBe(LAND)
    else expect(z).toBeGreaterThan(13.7)
  }
})

it('lays a path straight over where a stream ran, once it is gone', () => {
  const s = pathSurface([stream, path], () => LAND - 2, origin, 0)
  for (let i = 0; i < s.position.length / 3; i++)
    expect(s.position[i * 3 + 2]).toBe(LAND - 2)
})
