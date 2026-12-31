import { expect, it } from 'vitest'
import {
  builtLanes,
  LANE_CLAMP_M,
  LANE_TEXEL_M,
  laneField,
  type LaneField,
} from '../src/rome/lanes.ts'
import { FIRST, LAST } from '../src/rome/tiles.ts'

const always: [number, number] = [FIRST, LAST]
/** Metres to the nearest lane worn in a year, as the shader reads it from one texel. */
const toLane = (f: LaneField, x: number, y: number, year = LAST) => {
  const i =
    Math.floor((y - f.y0) / LANE_TEXEL_M) * f.nx + Math.floor((x - f.x0) / LANE_TEXEL_M)
  const [every, some, from, to] = f.data.subarray(i * 4, i * 4 + 4)
  const stands = from + FIRST <= year && year <= to + FIRST
  return (Math.min(every, stands ? some : 255) / 255) * LANE_CLAMP_M
}

it('measures the ground from the middle of the nearest lane', () => {
  const f = laneField([
    {
      pts: [
        [100, 200],
        [160, 200],
      ],
      years: always,
    },
    {
      pts: [
        [130, 200],
        [130, 260],
      ],
      years: always,
    },
  ])
  const at = (x: number, y: number) => toLane(f, x, y)
  expect(at(110, 200)).toBeLessThan(1.5)
  expect(at(130, 240)).toBeLessThan(1.5)
  expect(Math.abs(at(110, 208) - 8)).toBeLessThan(1.5)
  expect(at(150, 240)).toBe(LANE_CLAMP_M)
  // Out of every lane's reach all round its edge.
  for (let i = 0; i < f.nx; i++) expect(f.data[i * 4]).toBe(255)
})

it('is out of reach everywhere without lanes', () => {
  expect(toLane(laneField([]), 0, 0)).toBe(LANE_CLAMP_M)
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
const ends = ({ pts }: { pts: number[][] }) => [pts[0][0], pts[pts.length - 1][0]]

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

/** The same houses, standing only from one year to another. */
const during = (
  [a, b]: [number[], number[]],
  from: number,
  to: number,
): [number[], number[], [number, number]] => [a, b, [from, to]]

it('wears a lane only while the houses beside it stand', () => {
  const pieces = builtLanes(
    [lane],
    [row(0, 60), during(row(60, 200), -100000, -32), during(row(150, 200), -29, 100000)],
  )
  const at = (year: number) =>
    pieces
      .filter(({ years: [from, to] }) => from <= year && year <= to)
      .map(ends)
      .sort((a, b) => a[0] - b[0])
  expect(at(FIRST)[0][0]).toBe(0)
  expect(Math.max(...at(-32).flat())).toBe(200)
  expect(Math.max(...at(-31).flat())).toBeLessThan(74)
  // No house stands for two years at the far end, and then some do again.
  expect(at(-29).some(([a, b]) => a > 140 && b === 200)).toBe(true)
  expect(at(-29).some(([a, b]) => a < 100 && b > 100)).toBe(false)
})

it('crosses a gap only in years with houses at both its ends', () => {
  const pieces = builtLanes([lane], [row(0, 60), during(row(78, 200), -100000, -50)])
  const over = pieces.filter((p) => ends(p)[0] <= 69 && ends(p)[1] >= 72)
  expect(over.map((p) => p.years)).toEqual([[FIRST, -50]])
})

it('wears none over the ground of a known building while it stands', () => {
  // Houses all along, and a temple on the lane from 31 BCE.
  const ring = [
    [90, -10],
    [110, -10],
    [110, 10],
    [90, 10],
  ]
  const f = laneField(builtLanes([lane], [row(0, 200)], [{ ring, years: [-30, 100000] }]))
  expect(toLane(f, 100, 0.5, -31)).toBeLessThan(1.5)
  expect(toLane(f, 100, 0.5, -30)).toBeGreaterThan(5)
  for (const year of [FIRST, -31, -30, LAST])
    for (const x of [10, 80, 120, 190]) expect(toLane(f, x, 0.5, year)).toBeLessThan(1.5)
})

it('is unbroken where the years of a lane change along it', () => {
  const pts = [
    [0, 0],
    [30, 0],
  ]
  // Worn by one row of houses and then by the next, in whichever order they come.
  const spans: [number, number][] = [
    [FIRST, -40],
    [-39, LAST],
  ]
  for (const order of [spans, [...spans].reverse()]) {
    const f = laneField(order.map((years) => ({ pts, years })))
    for (const year of [FIRST, -40, -39, LAST])
      expect(toLane(f, 15, 0.5, year)).toBeLessThan(2)
  }
  // Two spans with years between them are not joined over those years.
  const apart = laneField([
    { pts, years: [FIRST, -80] },
    { pts, years: [-20, LAST] },
  ])
  expect(toLane(apart, 15, 0.5, -50)).toBe(LANE_CLAMP_M)
})
