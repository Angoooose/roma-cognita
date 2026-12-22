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
const { at: find, covers } = finder(
  footprints(
    [
      { id: 'basilica', start: 0, end: basilica.length },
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
