import { describe, expect, it } from 'vitest'
import { mulberry32 } from '../src/rome/random.ts'
import { growStreets, type GrowthInput } from '../src/rome/growth.ts'

type Pt = [number, number]
/** Flat ground 300 m square, a street along two of its sides. */
const ground = (over: Partial<GrowthInput>): GrowthInput => ({
  fixed: [
    [
      [0, 0],
      [300, 0],
    ],
    [
      [0, 0],
      [0, 300],
    ],
  ],
  pieces: [],
  open: ([x, y]: Pt) => x > -1 && y > -1 && x < 300 && y < 300,
  height: () => 0,
  block: () => ({ depth: 36, length: 60 }),
  centre: [0, 0],
  rand: mulberry32(7),
  ...over,
})
/** How far each lane leaves off the square, degrees. */
const slants = (g: GrowthInput) =>
  growStreets(g).map(({ pts: [a, b] }) => {
    const t = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
    const off = ((t % 90) + 90) % 90
    return Math.min(off, 90 - off)
  })

describe('lanes grown from the streets', () => {
  it('lie square to them, or near it', () => {
    const off = slants(ground({}))
    expect(off.length).toBeGreaterThan(8)
    expect(Math.max(...off)).toBeLessThan(15)
  })

  it('lie as often at a slant in a quarter that is askew', () => {
    const askew = { share: 0.6, by: [0.3, 0.65] as [number, number] }
    const off = slants(ground({ askew, sharpest: 0.6 }))
    expect(off.length).toBeGreaterThan(8)
    expect(off.filter((d) => d > 15).length / off.length).toBeGreaterThan(0.3)
  })
})
