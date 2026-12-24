import { describe, expect, it } from 'vitest'
import { layShrines, SHRINE, type Wall } from '../src/rome/shrines.ts'

type Pt = [number, number]
/** A street along x, 7 m wide, and a lane north from it at x = 100, 5 m wide. */
const main = { pts: [[0, 0], [200, 0]] as Pt[], half: 3.5 } // prettier-ignore
const lane: Pt[] = [[100, 0], [100, 80]] // prettier-ignore
/** The houses' walls on the lane, facing it; shops open on the main street. */
const walls = (x0: number, x1: number): Wall[] => [
  { a: [x0, 4], b: [x0, 40], h: 9 },
  { a: [x1, 40], b: [x1, 4], h: 9 },
  { a: [0, 4], b: [x0, 4], h: 0, opens: true },
]
const lay = (half: number, corner = 0) => {
  let n = 0
  return layShrines(
    [main],
    [lane],
    [],
    ([x, y]) =>
      Math.abs(y) < 4 ||
      (y > 0 && Math.abs(x - 100) < half) ||
      (corner > 0 && y < 0 && y > -corner && Math.abs(x - 100) < corner),
    () => walls(100 - half, 100 + half),
    () => 20,
    [],
    () => ((n = (n * 7 + 3) % 10), n / 10),
  )
}

describe('the shrines of the crossroads', () => {
  it('stand an altar against the wall of a lane with room to pass it', () => {
    const [s] = lay(2.5)
    expect([SHRINE.painted, SHRINE.niche]).toContain(s[3])
    expect(Math.abs(Math.abs(s[0] - 100) - 2.5)).toBeLessThan(0.1)
    // Down the lane, off the main street, and facing across the lane.
    expect(s[1]).toBeGreaterThan(4)
    expect(Math.sign(Math.sin(s[2]))).toBe(-Math.sign(s[0] - 100))
  })

  it('leave a lane too narrow to pass one without', () => {
    expect(lay(1.5)).toEqual([])
  })

  it('keep those standing free off the street, the lane and the shop fronts', () => {
    const [s] = lay(1.5, 16)
    expect([SHRINE.altar, SHRINE.chapel]).toContain(s[3])
    expect(Math.abs(s[1])).toBeGreaterThan(3.5 + 1.2)
  })
})
