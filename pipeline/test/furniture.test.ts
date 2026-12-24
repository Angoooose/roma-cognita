import { describe, expect, it } from 'vitest'
import { layFurniture } from '../src/rome/furniture.ts'

type Pt = [number, number]
/** A street along x, 7 m wide, crossed by a lane at x = 100; houses along both sides. */
const main = { pts: [[0, 0], [200, 0]] as Pt[], half: 3.5 } // prettier-ignore
const lane: Pt[] = [[100, 0], [100, 80]] // prettier-ignore
const built = ([x, y]: Pt) => Math.abs(y) > 3.6 && Math.abs(x - 100) > 3
const lay = () =>
  layFurniture(
    [main],
    [lane],
    (p) => !built(p),
    () => 0.6,
  )

describe('the furniture of the generated streets', () => {
  it('stands a basin by the corner, in the street, from Agrippa’s year', () => {
    const { basins } = lay()
    expect(basins).toHaveLength(1)
    const [x, y, , from] = basins[0]
    expect(Math.abs(x - 100)).toBeLessThan(10)
    expect(Math.abs(y)).toBeLessThan(3.5)
    expect(from).toBe(-32)
  })
})
