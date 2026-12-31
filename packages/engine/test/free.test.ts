import { expect, it } from 'vitest'
import { buffersOf, free } from '../src/rome/free.ts'

it('finds every large array, however deep, once', () => {
  const [a, b, c] = [0, 1, 2].map(() => new Float32Array(1 << 14))
  const value = {
    tops: [a, b],
    deep: { of: [{ c, again: a }] },
    rows: [[1, 2]],
    none: null,
  }
  expect(new Set(buffersOf(value))).toEqual(new Set([a.buffer, b.buffer, c.buffer]))
  expect(buffersOf(value)).toHaveLength(3)
  expect(buffersOf({ small: new Uint8Array(8) })).toEqual([])
})

it('empties what it lets go of', () => {
  const a = new Float32Array(100)
  free(a)
  expect(a).toHaveLength(0)
})
