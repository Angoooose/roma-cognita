import { expect, it } from 'vitest'
import { stonesOf } from '../src/rome/buildModel.ts'

it('faces a building in stucco until the first stone on record', () => {
  const at = (year: number, recorded?: Parameters<typeof stonesOf>[0]) =>
    stonesOf(recorded)
      .filter((s) => s.from <= year)
      .pop()!.stone
  const regia: Parameters<typeof stonesOf>[0] = [{ from: -35, stone: 'marble' }]
  expect(at(-62, regia)).toBe('stucco')
  expect(at(-35, regia)).toBe('marble')
  expect(at(-62)).toBe('stucco')
})
