import { describe, expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { curtain, lostIn, type WallBuild } from '../src/rome/wall.ts'

const decay = {
  merlons: [
    [-81, 0],
    [13, 0.8],
  ],
  parapet: [
    [-81, 0],
    [13, 0.5],
  ],
  broken: [
    [-49, 0],
    [13, 0.14],
  ],
} as WallBuild['decay']
const W: WallBuild = {
  thick: 3.8,
  walk: 8.5,
  parapet: 1.8,
  merlon: 1.6,
  bay: 2.8,
  gate: { passage: 3, pier: 1, bastion: 5, proud: 3, court: 10 },
  buttress: { wide: 2, gap: 3, deep: 1 },
  decay,
}
const none = { agger: false, towers: [], engines: { from: -86, bay: 6, bays: [] } }
/** The years of every face of a run of the wall that wears at `wear`, and how high it reaches in one. */
const run = (wear: number) => {
  const b = new Builder(0, 0)
  curtain(
    b,
    Array.from({ length: 20 }, (_, i) => [i * 4, 0, 0, 0, 8.5, wear, 0]),
    W,
    0,
    none,
  )
  const { position, years } = b.mesh().attributes
  const [P, Y] = [position.array, years.array]
  return (year: number) => {
    let area = 0
    for (let v = 0; v < P.length / 3; v++)
      if (Y[v * 4] <= year && year <= Y[v * 4 + 1] && P[v * 3 + 2] > 9.4) area++
    return area
  }
}

describe('the wall falling out of repair', () => {
  it('loses a stone in the year its share is passed, and never one that lasts', () => {
    const curve: [number, number][] = [
      [-81, 0],
      [-41, 0.4],
    ]
    expect(lostIn(curve, 0)).toBe(-81)
    expect(lostIn(curve, 0.2)).toBe(-61)
    expect(lostIn(curve, 0.5)).toBeGreaterThan(1000)
    expect(lostIn(undefined, 0)).toBeGreaterThan(1000)
  })

  it('is whole while it is manned, and lower by degrees after', () => {
    const top = run(0.2)
    expect(top(-132)).toBe(top(-83))
    expect(top(-45)).toBeLessThan(top(-83))
    expect(top(13)).toBeLessThan(top(-45))
  })

  it('is closed at the end of a stretch still whole beside a broken one', () => {
    const b = new Builder(0, 0)
    const wear = (i: number) => (i < 10 ? 1 : 0)
    const pts = Array.from({ length: 20 }, (_, i) => [i * 4, 0, 0, 0, 8.5, wear(i), 0])
    curtain(b, pts, W, 0, none)
    const { attributes, index } = b.mesh()
    const [P, Y] = [attributes.position.array, attributes.years.array]
    // Triangles standing across the wall, its whole thickness wide, where the two meet.
    let facing = 0
    for (let t = 0; t < index.length; t += 3) {
      const at = [index[t], index[t + 1], index[t + 2]]
      const [x, y, z] = [0, 1, 2].map((k) => at.map((v) => P[v * 3 + k]))
      if (x.some((v) => Math.abs(v - 40) > 0.01)) continue
      if (Math.max(...y) - Math.min(...y) < 3.7 || Y[at[0] * 4 + 1] < 13) continue
      facing += (y[1] - y[0]) * (z[2] - z[0]) - (z[1] - z[0]) * (y[2] - y[0])
    }
    // Both halves of it, 3.8 m by 8.5 and its foot, facing the broken side.
    expect(facing).toBeCloseTo(2 * 3.8 * (8.5 + 2.25), 1)
  })

  it('stands whole where it lasts', () => {
    const top = run(1)
    expect(top(13)).toBe(top(-132))
  })
})
