import { beforeEach, expect, it } from 'vitest'
import {
  evidenceUniforms,
  LEVEL,
  paledNow,
  showEvidence,
  tickEvidence,
} from '../src/rome/evidence.ts'

let now = 0
/** Runs the map's frames until the change is done. */
const settle = () => {
  for (let i = 0; i < 100; i++) if (!tickEvidence((now += 50))) return
}

beforeEach(() => {
  showEvidence(null)
  settle()
})

it('leaves everything in its colours until one kind is asked for', () => {
  for (const level of [0, ...Object.values(LEVEL)]) expect(paledNow(level)).toBe(0)
})

it('turns all but the kind shown to plaster, and back', () => {
  showEvidence('guessed')
  settle()
  expect(paledNow(LEVEL.guessed)).toBe(0)
  expect(paledNow(LEVEL.known)).toBe(1)
  expect(paledNow(LEVEL.generated)).toBe(1)
  expect(paledNow(0)).toBe(1)
  showEvidence(null)
  settle()
  expect(paledNow(LEVEL.known)).toBe(0)
})

it('goes on from where it had got when it is turned back part-way', () => {
  showEvidence('known')
  tickEvidence((now += 50))
  const part = paledNow(LEVEL.generated)
  expect(part).toBeGreaterThan(0)
  expect(part).toBeLessThan(1)
  showEvidence(null)
  expect(paledNow(LEVEL.generated)).toBeCloseTo(part)
  expect(evidenceUniforms.turn.value).toBeCloseTo(1 - part)
})
