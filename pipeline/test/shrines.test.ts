import { describe, expect, it } from 'vitest'
import { layShrines, renewed, type Shrine, SHRINE, type Wall } from '../src/rome/shrines.ts'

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

describe('the marble shrines of Augustus', () => {
  const old = Array.from({ length: 200 }, (_, i): Shrine => [i, 0, 0, i % 4, 20])
  let n = 0
  const made = renewed(old, () => ((n = (n * 137 + 29) % 997), n / 997))

  it('stand where the old ones did, in their form', () => {
    expect(made.map((s) => s.slice(0, 5))).toEqual(old)
  })

  it('come from 7 BCE to 3 CE, and leave some as they were', () => {
    const years = made.flatMap((s) => (s[5] === undefined ? [] : [s[5]]))
    expect(Math.min(...years)).toBeGreaterThanOrEqual(-6)
    expect(Math.max(...years)).toBeLessThanOrEqual(3)
    expect(years.length).toBeGreaterThan(60)
    expect(years.length).toBeLessThan(180)
  })
})
