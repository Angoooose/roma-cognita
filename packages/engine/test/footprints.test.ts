import { expect, it } from 'vitest'
import { finder, footprints } from '../src/rome/footprints.ts'

/** A flat roof from x0 to x1 and y0 to y1, `h` up, from year `from` to `to`, as two triangles. */
const roof = (x0: number, x1: number, y0: number, y1: number, from: number, to: number) => {
  const [a, b, c, d] = [
    [x0, y0, 9],
    [x1, y0, 9],
    [x1, y1, 9],
    [x0, y1, 9],
  ]
  return [...a, ...b, ...c, from, to, ...a, ...c, ...d, from, to]
}

// As far from the plane's middle as Rome is.
const [X, Y] = [-611000, 239000]
const basilica = [
  ...roof(X, X + 90, Y, Y + 30, -178, -56),
  ...roof(X, X + 90, Y - 14, Y + 30, -55, 100000),
]
const shrine = roof(X + 10, X + 14, Y + 4, Y + 8, -100000, 100000)
const {
  at: find,
  covers,
  baseAt,
  eachBase,
  squaresOf,
} = finder(
  footprints(
    [
      { id: 'basilica', start: 0, end: basilica.length, base: 30 },
      { id: 'shrine', start: basilica.length, end: basilica.length + shrine.length },
    ],
    [...basilica, ...shrine],
  ),
)

it('finds a building wherever it is drawn, and nothing off it', () => {
  expect(find(X + 1, Y + 1, -100)).toBe('basilica')
  expect(find(X + 80, Y + 29, -100)).toBe('basilica')
  expect(find(X + 45, Y + 40, -100)).toBeNull()
})

it('finds its forms in their own years', () => {
  expect(find(X + 45, Y - 8, -100)).toBeNull()
  expect(find(X + 45, Y - 8, -40)).toBe('basilica')
  expect(find(X + 45, Y + 10, -200)).toBeNull()
})

it('finds the smaller of two on one spot', () => {
  expect(find(X + 12, Y + 6, -100)).toBe('shrine')
})

it('knows a building where another stands on it too', () => {
  expect(covers('basilica', X + 12, Y + 6, -100)).toBe(true)
  expect(covers('basilica', X + 45, Y - 8, -100)).toBe(false)
  expect(covers('curia', X, Y, -100)).toBeUndefined()
})

it('knows the level a building is raised from, in its years', () => {
  expect(baseAt(X + 45, Y + 10, -100)).toBe(30)
  expect(baseAt(X + 45, Y + 10, -200)).toBeNull()
  // One whose heights are the ground's has none of its own.
  expect(baseAt(X + 12, Y + 6, -200)).toBeNull()
})

it('gives back each square where it lies', () => {
  let n = 0
  eachBase((x, y, base) => {
    n++
    expect(base).toBe(30)
    expect(x).toBeGreaterThan(X - 2)
    expect(x).toBeLessThan(X + 92)
    expect(y).toBeGreaterThan(Y - 16)
    expect(y).toBeLessThan(Y + 32)
  })
  expect(n).toBeGreaterThan(0)
})

it('keeps roof anchors on the building in its year and off smaller neighbours', () => {
  const early = squaresOf('basilica', -100)
  const late = squaresOf('basilica', -40)
  expect(early.length).toBeGreaterThan(0)
  expect(late.length).toBeGreaterThan(early.length)
  expect(early.every(([x, y]) => find(x, y, -100) === 'basilica')).toBe(true)
  expect(squaresOf('shrine', -100)).toContainEqual([X + 11, Y + 5])
  expect(squaresOf('basilica', -200)).toEqual([])
  expect(squaresOf('curia', -100)).toEqual([])
})
