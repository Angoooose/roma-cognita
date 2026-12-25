import { expect, it } from 'vitest'
import { EXAGGERATION } from '@roma-cognita/world'
import { Builder } from '../src/rome/builder.ts'
import { farmGround } from '../src/rome/farms.ts'

const Z = 40
/** A ring of `n` points `r` metres out, each on ground `fall` metres under the middle's. */
const ring = (n: number, r: number, fall: number) =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2
    return [Math.cos(a) * r, Math.sin(a) * r, -fall]
  }).flat()

const laid = () => {
  const b = new Builder(0, 0)
  farmGround(b, {
    from: -200,
    to: 0,
    base: Z,
    tone: 0.5,
    floors: [],
    walls: [],
    earth: [[0, 0, Z, ...ring(8, 10, 0.5), ...ring(8, 12, 1)]],
    track: [0, -1, Z, 0, 1, Z, 9, -1, Z + 2, 9, 1, Z + 2],
  })
  return b
}

it('drapes the trodden earth and the track over the ground as it is drawn', () => {
  const { position, ground } = laid().mesh().attributes
  const over = Array.from(ground.array, (_, i) => position.array[i * 3 + 2])
  expect(Math.max(...over)).toBeLessThan(0.2)
  const drawn = Array.from(ground.array, (g, i) => g * EXAGGERATION + over[i])
  expect(Math.min(...drawn)).toBeGreaterThan((Z - 1.2) * EXAGGERATION)
  expect(Math.max(...drawn)).toBeCloseTo((Z + 2) * EXAGGERATION + 0.09, 1)
})

it('shades nothing round the farm by the ground it lies on', () => {
  const tops = laid().tops
  for (let i = 0; i < tops.length; i += 11)
    for (const k of [2, 5, 8]) expect(tops[i + k]).toBeLessThan(0.2)
})
