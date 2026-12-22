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

it('wears no lane where no house stands by it', () => {
  const lane = [
    [0, 0],
    [200, 0],
  ]
  const kept = builtLanes([lane], [[20, 6]])
  expect(kept).toHaveLength(1)
  expect(Math.max(...kept[0].map((p) => p[0]))).toBeLessThan(50)
  expect(builtLanes([lane], [])).toEqual([])
})
