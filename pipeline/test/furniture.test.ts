import { describe, expect, it } from 'vitest'
import { layFurniture } from '../src/rome/furniture.ts'

type Pt = [number, number]
/** A street along x, 7 m wide, crossed by a lane at x = 100; houses along both sides. */
const main = { pts: [[0, 0], [200, 0]] as Pt[], half: 3.5 } // prettier-ignore
const lane: Pt[] = [[100, 0], [100, 80]] // prettier-ignore
const built = ([x, y]: Pt) => Math.abs(y) > 3.6 && Math.abs(x - 100) > 3
const lay = (b = built) =>
  layFurniture(
    [main],
    [lane],
    (p) => !b(p),
    b,
    () => 0.6,
  )

describe('the furniture of the generated streets', () => {
  it('lays walks inside the street, breaking for the lane', () => {
    const { walks } = lay()
    expect(walks.length).toBeGreaterThan(0)
    for (let i = 0; i < walks.length; i += 5) {
      const [ax, ay, cx, cy, w] = walks.slice(i, i + 5)
      expect(Math.abs(ay) + w / 2).toBeLessThanOrEqual(3.51)
      expect(cy).toBe(ay)
      if (ay > 0) for (const x of [ax, cx]) expect(Math.abs(x - 100)).toBeGreaterThan(2.5)
    }
  })
  it('lays no walk where nothing is built', () => {
    expect(lay(() => false).walks).toEqual([])
  })
  it('stands a basin by the corner, in the street, from Agrippa’s year', () => {
    const { basins } = lay()
    expect(basins).toHaveLength(1)
    const [x, y, , from] = basins[0]
    expect(Math.abs(x - 100)).toBeLessThan(10)
    expect(Math.abs(y)).toBeLessThan(3.5)
    expect(from).toBe(-32)
  })
})
