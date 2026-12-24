import { describe, expect, it } from 'vitest'
import { FINISH, finishOf } from '../src/rome/finish.ts'

const tones = Array.from({ length: 900 }, (_, i) => (i + 0.5) / 900)
const share = (finish: number) =>
  tones.filter((t) => finishOf(t) === finish).length / tones.length

describe('the finishes of the generated walls', () => {
  it('are stucco more than anything else, with some of each of the rest', () => {
    for (const f of [FINISH.worn, FINISH.rubble]) {
      expect(share(f)).toBeGreaterThan(0.08)
      expect(share(f)).toBeLessThan(share(FINISH.stucco))
    }
  })
})
