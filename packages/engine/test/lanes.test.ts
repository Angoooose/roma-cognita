import { expect, it } from 'vitest'
import { builtLanes, LANE_CLAMP_M, LANE_TEXEL_M, laneField } from '../src/rome/lanes.ts'

it('measures the ground from the middle of the nearest lane', () => {
  const f = laneField([
    [
      [100, 200],
      [160, 200],
    ],
    [
      [130, 200],
      [130, 260],
    ],
  ])
  const at = (x: number, y: number) =>
    (f.data[
      Math.floor((y - f.y0) / LANE_TEXEL_M) * f.nx + Math.floor((x - f.x0) / LANE_TEXEL_M)
    ] /
      255) *
    LANE_CLAMP_M
  expect(at(110, 200)).toBeLessThan(1.5)
  expect(at(130, 240)).toBeLessThan(1.5)
  expect(Math.abs(at(110, 208) - 8)).toBeLessThan(1.5)
  expect(at(150, 240)).toBe(LANE_CLAMP_M)
  // Out of every lane's reach all round its edge.
  for (let i = 0; i < f.nx; i++) expect(f.data[i]).toBe(255)
})

it('is out of reach everywhere without lanes', () => {
  expect([...laneField([]).data]).toEqual([255])
})

/** Houses along the north side of a lane that runs east from the origin, from x0 to x1. */
const row = (x0: number, x1: number): [number[], number[]] => [
  [x0, 4],
  [x1, 4],
]
const lane = [
  [0, 0],
  [200, 0],
]
const ends = (l: number[][]) => [l[0][0], l[l.length - 1][0]]

it('stops a lane at its last house, not out in the open', () => {
  const [run, ...rest] = builtLanes([lane], [row(0, 60)])
  expect(rest).toHaveLength(0)
  expect(ends(run)[0]).toBe(0)
  expect(ends(run)[1]).toBeGreaterThanOrEqual(60)
  expect(ends(run)[1]).toBeLessThan(74)
})

it('carries it past a yard between two houses, but not over a market', () => {
  expect(builtLanes([lane], [row(0, 60), row(78, 200)])).toHaveLength(1)
  expect(builtLanes([lane], [row(0, 60), row(130, 200)])).toHaveLength(2)
})

it('wears none where nothing is built', () => {
  expect(builtLanes([lane], [])).toHaveLength(0)
})
