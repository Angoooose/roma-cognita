import { describe, expect, it } from 'vitest'
import type { CourseGate } from '../src/rome/servian.ts'
import { cutByWall, onRoads, waysOut } from '../src/rome/streets.ts'

type Pt = [number, number]

/** A square city 200 m a side, its wall counter-clockwise, with one gate in the middle of its south side. */
const wall: Pt[] = [
  [0, 0],
  [200, 0],
  [200, 200],
  [0, 200],
  [0, 0],
]
const gate: CourseGate = {
  name: 'Porta Australis',
  i: 0,
  at: [100, 0],
  out: [0, -1],
  inner: [100, 20],
  outer: [100, -16],
  openings: 1,
  bronze: false,
  surveyed: false,
  what: 'a gate',
}
const straight = (a: Pt, b: Pt): Pt[] => [a, b]
const outside = ([, y]: Pt) => y < 0

describe('cutByWall', () => {
  it('lets a street through a gate', () => {
    const pts: Pt[] = [
      [100, 60],
      [100, -60],
    ]
    expect(cutByWall([{ id: 'via', pts }], wall, [gate])).toEqual([])
  })

  it('finds a street that crosses the wall anywhere else', () => {
    const pts: Pt[] = [
      [40, 60],
      [40, -60],
      [60, -60],
      [60, 60],
    ]
    const cut = cutByWall([{ id: 'via', pts }], wall, [gate])
    expect(cut).toHaveLength(2)
    expect(cut[0]).toContain('via')
  })
})

describe('waysOut', () => {
  const road: Pt[] = [
    [-100, -80],
    [300, -80],
  ]

  it('leads a gate no road leaves by to the nearest road outside', () => {
    const [way] = waysOut([gate], [road], outside, straight)
    expect(way.gate).toBe('Porta Australis')
    expect(way.pts[0]).toEqual(gate.at)
    expect(way.pts.at(-1)).toEqual([100, -80])
    expect(cutByWall([{ id: 'way', pts: way.pts }], wall, [gate])).toEqual([])
  })

  it('runs by the way a source gives, and on to the nearest road', () => {
    const way: Pt[] = [
      [60, -30],
      [20, -50],
    ]
    const [out] = waysOut([{ ...gate, way }], [road], outside, straight)
    expect(out.pts[0]).toEqual(gate.at)
    expect(out.pts).toContainEqual([20, -50])
    expect(out.pts.at(-1)).toEqual([20, -80])
  })

  it('leaves a gate that has its road alone', () => {
    const own: Pt[] = [gate.at, gate.outer, [100, -80]]
    expect(waysOut([gate], [road, own], outside, straight)).toEqual([])
  })
})

it('carries a line on to the roads at both ends', () => {
  const roads: Pt[][] = [
    [
      [0, -50],
      [0, 50],
    ],
    [
      [100, -50],
      [100, 50],
    ],
  ]
  const line = onRoads(
    [
      [10, 0],
      [90, 0],
    ],
    roads,
  )
  expect(line[0]).toEqual([0, 0])
  expect(line.at(-1)).toEqual([100, 0])
})
