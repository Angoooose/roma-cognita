import { expect, it } from 'vitest'
import { miresOf } from '../src/rome/boarium.ts'
import { FIRST, LAST } from '../src/rome/tiles.ts'
import { GREEN_M, WEAR_TEXEL_M, wearField, type WearField } from '../src/rome/wear.ts'

const always: [number, number] = [FIRST, LAST]
const quarter = [
  [0, 0],
  [100, 0],
  [100, 100],
  [0, 100],
]
const at = (f: WearField, x: number, y: number) => {
  const [i, j] = [
    Math.floor((x - f.x0) / WEAR_TEXEL_M),
    Math.floor((y - f.y0) / WEAR_TEXEL_M),
  ]
  if (i < 0 || j < 0 || i >= f.nx || j >= f.ny)
    return { bare: 0, mud: 0, stands: () => false }
  const [from, to, bare, mud] = f.data.subarray((j * f.nx + i) * 4)
  return {
    bare: bare / 255,
    mud: mud / 255,
    stands: (year: number) => from + FIRST <= year && year <= to + FIRST,
  }
}

it('is bare by a house of a quarter, in its years, and green beyond', () => {
  const f = wearField(
    [
      [
        [20, 50],
        [40, 50],
        [-60, LAST],
      ],
      [[300, 50], [320, 50], always],
    ],
    [quarter],
  )
  expect(at(f, 30, 52).bare).toBe(1)
  expect(at(f, 30, 50 + GREEN_M + 2).bare).toBe(0)
  expect(at(f, 30, 52).stands(-61)).toBe(false)
  expect(at(f, 30, 52).stands(-60)).toBe(true)
  // A house outside every quarter keeps its grass.
  expect(at(f, 310, 52).bare).toBe(0)
})

it('goes on being bare from one house to the next', () => {
  const f = wearField(
    [
      [
        [20, 50],
        [40, 50],
        [-100, -50],
      ],
      [
        [20, 54],
        [40, 54],
        [-60, LAST],
      ],
    ],
    [quarter],
  )
  for (const year of [-100, -55, LAST]) expect(at(f, 30, 52).stands(year)).toBe(true)
  expect(at(f, 30, 52).stands(-101)).toBe(false)
})

it('is muddy at a trough and dry away from it, whichever way the market lies', () => {
  const market = {
    pens: [],
    troughs: [{ at: [10, 0] as [number, number], long: 4, along: true }],
    awnings: [],
    carts: [],
  }
  const f = wearField([], [], miresOf(market, [500, 500], Math.PI / 2))
  // Its right is south when it faces east.
  expect(at(f, 500, 490).mud).toBeGreaterThan(0.8)
  expect(at(f, 500, 500).mud).toBe(0)
  expect(at(f, 500, 490).bare).toBe(0)
})

it('is one dry, green texel where nothing is worn', () => {
  const f = wearField([], [])
  expect([f.nx, f.ny, f.data[2], f.data[3]]).toEqual([1, 1, 0, 0])
})
