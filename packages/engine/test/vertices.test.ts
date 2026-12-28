import { expect, it } from 'vitest'
import { Builder, C } from '../src/rome/builder.ts'

;(globalThis as { Float16Array?: unknown }).Float16Array ??= Float32Array

it('shares matching corners between strips while keeping dated faces distinct', () => {
  const b = new Builder(0, 0)
  const face = (x: number) => b.tri([x, 0, 1], [x + 1, 0, 1], [x, 1, 1], 20, C.yard)
  face(0)
  for (let i = 1; i <= 8; i++) face(i * 2)
  face(0)
  b.dates = [-60, 14, 1, 0]
  face(0)
  const { index, attributes } = b.mesh()
  expect(index.slice(27, 30)).toEqual(index.slice(0, 3))
  for (let k = 0; k < 3; k++) {
    expect(index[30 + k]).not.toBe(index[k])
    expect(attributes.years.array[index[30 + k] * 4]).toBe(-60)
  }
})

it('compares positions at full precision even when their leading bits agree', () => {
  const b = new Builder(0, 0)
  for (const x of [1, 1 + 2 ** -22]) b.tri([x, 0, 0], [2, 0, 0], [1, 1, 0], 0, C.yard)
  const { index, attributes } = b.mesh()
  expect(attributes.position.array[3 * index[0]]).toBe(1)
  expect(attributes.position.array[3 * index[3]]).toBe(1 + 2 ** -22)
})
