import { expect, it } from 'vitest'
import { projection } from '@roma-cognita/world'
import {
  bandBehind,
  evenly,
  layWharves,
  leftOf,
  type Wharf,
  wharfGround,
} from '../src/rome/wharf.ts'

type Pt = [number, number]
const long = (l: number[][]) =>
  l.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - l[i][0], q[1] - l[i][1]), 0)

it('sets points evenly along a line, keeping its ends', () => {
  const line: Pt[] = [
    [0, 0],
    [10, 0],
    [10, 30],
  ]
  const out = evenly(line, 5)
  expect(out).toHaveLength(9)
  expect(out[0]).toEqual([0, 0])
  expect(out[8]).toEqual([10, 30])
  expect(out[4]).toEqual([10, 10])
})

/** Running east, the river to the north, its top at 14 m. */
const wharf: Wharf = {
  id: 'emporium',
  free: [true, true],
  line: [0, 50, 100].map((x) => [x, 0, 14]),
}

it('has the river on its left and its ground on its right', () => {
  expect(leftOf(wharf.line, 1)).toEqual([-0, 1])
  expect(Math.min(...bandBehind(wharf, 2, 20).map((p) => p[1]))).toBeCloseTo(-20)
  expect(Math.max(...bandBehind(wharf, 2, 20).map((p) => p[1]))).toBeCloseTo(-2)
})

it('levels the ground behind the wall, eases it back, and leaves the rest alone', () => {
  const at = (x: number, y: number) => wharfGround([wharf], [x, y], 20, 10)
  expect(at(50, 2)).toBe(10)
  expect(at(50, -5)).toBeCloseTo(13.65)
  expect(at(50, -30)).toBeGreaterThan(13.65)
  expect(at(50, -30)).toBeLessThan(20)
  expect(at(50, -60)).toBeNull()
  expect(at(50, 9)).toBeNull()
  expect(at(-5, -5)).toBeNull()
})

it("runs a kilometre from the Forum Boarium's embankment, meeting the Emporium both sides", () => {
  // A shore a few metres out from the Emporium's edge, from below it up to the embankment.
  const shore = [
    [12.4704, 41.8788],
    [12.47372, 41.88172],
    [12.47566, 41.88308],
    [12.4795, 41.8861],
    [12.48008, 41.88762],
    [12.47, 41.89],
  ].map(([x, y]) => projection.forward(x, y) as Pt)
  const ring = evenly([...shore, shore[0]], 10)
  const [up, down] = layWharves([ring])
  const across = Math.hypot(
    up.line[0][0] - down.line[down.line.length - 1][0],
    up.line[0][1] - down.line[down.line.length - 1][1],
  )
  expect(across).toBeCloseTo(165, 0)
  expect(Math.abs(long(up.line) + long(down.line) + across - 1000)).toBeLessThan(10)
  expect(down.free).toEqual([true, false])
  expect(down.line[0][2]).toBeLessThan(down.line[down.line.length - 1][2])
})
