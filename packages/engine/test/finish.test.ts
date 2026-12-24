import { describe, expect, it } from 'vitest'
import { FINISH, finishOf } from '../src/rome/finish.ts'

const tones = Array.from({ length: 900 }, (_, i) => (i + 0.5) / 900)
const share = (finish: number, h = 12.8) =>
  tones.filter((t) => finishOf(t, h) === finish).length / tones.length

describe('the finishes of the generated walls', () => {
  it('are stucco more than anything else, with some of each of the rest', () => {
    for (const f of [FINISH.worn, FINISH.rubble, FINISH.framed]) {
      expect(share(f)).toBeGreaterThan(0.08)
      expect(share(f)).toBeLessThan(share(FINISH.stucco))
    }
  })

  it('have timber framing only where there is an upper floor', () => {
    expect(share(FINISH.framed, 3.8)).toBe(0)
  })
})
