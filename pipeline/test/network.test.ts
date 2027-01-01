import { describe, expect, it } from 'vitest'
import { fords, joined, wornLanes, zeroLines, type WornLane } from '../src/rome/network.ts'

type Pt = [number, number]
const road: Pt[] = [
  [0, 0],
  [200, 0],
]
/** A lane north from the road, and another east from its end. */
const up: Pt[] = [
  [50, 0],
  [50, 100],
]
const across: Pt[] = [
  [50, 100],
  [150, 100],
]
const house = (x: number, y: number, from: number) => ({
  ring: [
    [x, y],
    [x + 8, y],
    [x + 8, y + 8],
    [x, y + 8],
  ] as Pt[],
  years: [from, 100000] as [number, number],
})
const length = (l: WornLane[], year: number) =>
  l
    .filter((w) => w.years[0] <= year && year <= w.years[1])
    .flatMap((w) => w.pts.slice(1).map((q, i) => [w.pts[i], q]))
    .reduce((t, [a, b]) => t + Math.hypot(a[0] - b[0], a[1] - b[1]), 0)

describe('lanes worn from the houses to a road', () => {
  it('wears a lane only as far as its last house, from the year of the first', () => {
    const w = wornLanes([up, across], [road], [house(54, 40, -80), house(100, 104, -20)])
    expect(length(w, -100)).toBe(0)
    // From the road's edge to the first house, and none of the lane beyond it.
    expect(length(w, -80)).toBeGreaterThan(30)
    expect(length(w, -80)).toBeLessThan(55)
    // To the second, by way of the first, and not on to the lane's end.
    expect(length(w, -20)).toBeGreaterThan(140)
    expect(length(w, -20)).toBeLessThan(165)
  })

  it('is broader the more houses go by it', () => {
    const many = Array.from({ length: 40 }, (_, i) => house(60 + 2 * i, 104, -50))
    const w = wornLanes([up, across], [road], many)
    const at = (p: Pt) =>
      w.find((l) => l.pts.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 3))!
    expect(at([50, 50]).wide).toBeGreaterThan(at([135, 100]).wide)
  })

  it('joins two stretches in use only over a gap as short as it is told', () => {
    const roads: Pt[][] = [
      road,
      [
        [0, 160],
        [200, 160],
      ],
    ]
    const lane: Pt[] = [
      [50, 0],
      [50, 160],
    ]
    const houses = [house(54, 42, -80), house(54, 108, -80)]
    const all = length(wornLanes([lane], roads, houses), 0)
    const few = length(wornLanes([lane], roads, houses, undefined, 40), 0)
    expect(all).toBeGreaterThan(140)
    expect(few).toBeLessThan(120)
    expect(few).toBeGreaterThan(40)
  })

  it('wears none that lead to no road', () => {
    const astray: Pt[] = [
      [50, 300],
      [150, 300],
    ]
    expect(wornLanes([astray], [road], [house(80, 304, -80)])).toHaveLength(0)
  })
})

describe('lanes joined to the roads', () => {
  const astray: Pt[] = [
    [50, 90],
    [150, 90],
  ]
  it('gives lanes that lead nowhere a way round what stands between', () => {
    // A long building between the lane and the road, open at its east end.
    const inside = ([x, y]: Pt) => y > 30 && y < 60 && x < 170
    const l = joined([astray], [road], (p) => (inside(p) ? Infinity : 1))
    expect(l.length).toBeGreaterThan(1)
    expect(l.flat().some(inside)).toBe(false)
    expect(length(wornLanes(l, [road], [house(60, 94, -80)]), 0)).toBeGreaterThan(150)
  })

  it('leaves them where there is no way', () => {
    expect(joined([astray], [road], ([, y]) => (y > 40 && y < 60 ? Infinity : 1))).toEqual([
      astray,
    ])
  })
})

it('finds the line a signed field changes sign on, whole', () => {
  const lines = zeroLines(([x, y]) => y - 20 - x / 10, [0, 0, 100, 60], 5, 10)
  expect(lines).toHaveLength(1)
  for (const [x, y] of lines[0]) expect(Math.abs(y - 20 - x / 10)).toBeLessThan(0.01)
  expect(Math.abs(lines[0][0][0] - lines[0][lines[0].length - 1][0])).toBeGreaterThan(90)
})

it('takes a way down through a stream, in the years both are there', () => {
  const stream = {
    kind: 'stream',
    years: [-60, 100000] as [number, number],
    pts: [
      [-50, 50, 1, 1, 10],
      [150, 50, 1, 1, 10],
    ],
  }
  const [ford, ...rest] = fords([{ pts: up, years: [-132, 13], half: 2 }], [stream])
  expect(rest).toHaveLength(0)
  expect(ford.years).toEqual([-60, 13])
  const ys = ford.pts.map((p) => p[1])
  expect(Math.min(...ys)).toBeLessThan(42)
  expect(Math.max(...ys)).toBeGreaterThan(58)
  expect(fords([{ pts: across, years: [-132, 13], half: 2 }], [stream])).toHaveLength(0)
})
