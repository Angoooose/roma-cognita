import { describe, expect, it } from 'vitest'
import { pathsFrom, type PathsInput } from '../src/rome/paths.ts'
import type { WornLane } from '../src/rome/network.ts'

type Pt = [number, number]
const box = (x: number, y: number, w: number, d: number): Pt[] => [
  [x, y],
  [x + w, y],
  [x + w, y + d],
  [x, y + d],
]
const always = 100000
const house = (ring: Pt[], from: number) => ({
  ring,
  years: [from, always] as [number, number],
})
const road: Pt[] = [
  [-100, 0],
  [300, 0],
]
const paths = (o: Partial<PathsInput> & Pick<PathsInput, 'houses'>) =>
  pathsFrom({
    lanes: [],
    roads: [road],
    walls: o.houses.map((h) => h.ring),
    ground: () => 1,
    ...o,
  })
const inYear = (l: WornLane[], year: number) =>
  l.filter((w) => w.years[0] <= year && year <= w.years[1])
const length = (l: WornLane[]) =>
  l
    .flatMap((w) => w.pts.slice(1).map((q, i) => [w.pts[i], q]))
    .reduce((t, [a, b]) => t + Math.hypot(a[0] - b[0], a[1] - b[1]), 0)
const nearest = (l: WornLane[], p: Pt) =>
  Math.min(...l.flatMap((w) => w.pts.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))))

describe('paths from the houses of a crowded quarter', () => {
  it('go straight to the road and not on round a lane that turns back to it', () => {
    // The lane runs on 60 m past the house, and then down to the road.
    const lane: Pt[] = [
      [0, 50],
      [70, 50],
      [70, 0],
    ]
    const w = paths({ houses: [house(box(-4, 53, 8, 8), -80)], lanes: [lane] })
    expect(nearest(w, [70, 50])).toBeGreaterThan(30)
    expect(length(w)).toBeLessThan(62)
  })

  it('keep to a lane that goes their way', () => {
    const lane: Pt[] = [
      [6, 60],
      [6, 0],
    ]
    const w = paths({ houses: [house(box(-6, 56, 8, 8), -80)], lanes: [lane] })
    for (const { pts } of w)
      // Within a square of the grid; it may slant the last of its way onto the road.
      for (const [x, y] of pts) if (y > 6) expect(Math.abs(x - 6)).toBeLessThan(2.5)
  })

  it('go round a house, whichever year it is built', () => {
    const between = box(-20, 20, 60, 12)
    const w = paths({ houses: [house(box(0, 50, 8, 8), -80), house(between, 5)] })
    const inside = w
      .flatMap((l) => l.pts)
      .some(([x, y]) => x > -20 && x < 40 && y > 20 && y < 32)
    expect(inside).toBe(false)
  })

  it('run together where two would lie side by side, and leave no sliver between', () => {
    const w = paths({
      houses: [house(box(0, 80, 8, 8), -80), house(box(12, 80, 8, 8), -60)],
    })
    // One way and a short branch: not two of 80 m.
    expect(length(w)).toBeLessThan(110)
  })

  it('stay where they are when a house is added', () => {
    const first = house(box(0, 80, 8, 8), -80)
    const later = house(box(40, 70, 8, 8), 8)
    const walls = [first.ring, later.ring]
    const before = inYear(paths({ houses: [first], walls }), 0)
    const after = inYear(paths({ houses: [later, first], walls }), 0)
    expect(length(after)).toBeCloseTo(length(before), 0)
  })

  it('take a lane that spares a long way round, and none that would spare little', () => {
    // Two rows up from the road, their ends joined by a lane 60 m long, and one near the road.
    const up = (x: number): Pt[] => [
      [x, 0],
      [x, 120],
    ]
    const over = (y: number): Pt[] => [
      [0, y],
      [60, y],
    ]
    const houses = [house(box(-12, 112, 8, 8), -80), house(box(64, 112, 8, 8), -80)]
    const w = paths({ houses, lanes: [up(0), up(60), over(110), over(14)] })
    expect(nearest(w, [30, 110])).toBeLessThan(3)
    expect(nearest(w, [30, 14])).toBeGreaterThan(8)
  })

  it('reach the road, however near it they fork', () => {
    // A bank along the road with one gap, to which they come from either side.
    const ground = ([x, y]: Pt) => (y > 1 && y < 5 && Math.abs(x) > 3 ? Infinity : 1)
    const w = paths({
      houses: [house(box(-40, 8, 8, 8), -80), house(box(32, 8, 8, 8), -80)],
      ground,
    })
    expect(Math.min(...w.flatMap((l) => l.pts.map((p) => p[1])))).toBeLessThan(2)
  })

  it('meet where two come to within a step of each other along a lane', () => {
    // A row 200 m long between two roads: half its houses go to each.
    const lane: Pt[] = [
      [0, 0],
      [0, 200],
    ]
    const houses = Array.from({ length: 18 }, (_, i) =>
      house(box(4, 6 + i * 10.5, 8, 8), -80),
    )
    const far: Pt[] = [
      [-100, 200],
      [300, 200],
    ]
    const w = paths({ houses, lanes: [lane], roads: [road, far] })
    for (let y = 4; y < 196; y += 2) expect(nearest(w, [0, y])).toBeLessThan(4)
  })

  it('do not double a path with a lane that keeps close beside it', () => {
    const lanes: Pt[][] = [
      [
        [0, 0],
        [0, 75],
      ],
      [
        [0, 2],
        [9, 10],
        [9, 65],
        [0, 73],
      ],
    ]
    const w = paths({ houses: [house(box(-10, 70, 8, 8), -80)], lanes })
    expect(nearest(w, [9, 40])).toBeGreaterThan(6)
  })

  it('do not go on round a lane that only comes back to the same road', () => {
    const lane: Pt[] = [
      [0, 0],
      [0, 34],
      [50, 34],
      [50, 0],
    ]
    const houses = [house(box(-10, 26, 8, 8), -80), house(box(52, 26, 8, 8), -80)]
    expect(nearest(paths({ houses, lanes: [lane] }), [25, 34])).toBeGreaterThan(8)
  })
})
