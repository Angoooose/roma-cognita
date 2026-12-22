import { beforeEach, expect, it } from 'vitest'
import { LEVEL, paledNow, showEvidence, tickEvidence } from '../src/rome/evidence.ts'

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

it('never jumps, however quickly another kind is asked for', () => {
  const levels = [0, ...Object.values(LEVEL)]
  let before = levels.map(paledNow)
  const asked = ['known', 'guessed', 'generated', null, 'guessed', 'known'] as const
  for (let i = 0; i < 90; i++) {
    if (i % 5 === 0) showEvidence(asked[(i / 5) % asked.length])
    tickEvidence((now += 16))
    const at = levels.map(paledNow)
    at.forEach((v, k) => expect(Math.abs(v - before[k])).toBeLessThan(0.09))
    before = at
  }
})

it('keeps a kind plaster that neither the old choice nor the new one shows', () => {
  showEvidence('known')
  settle()
  showEvidence('guessed')
  for (let i = 0; i < 40; i++) {
    tickEvidence((now += 16))
    expect(paledNow(LEVEL.generated)).toBe(1)
  }
})
