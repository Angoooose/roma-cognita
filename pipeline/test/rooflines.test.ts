import { describe, expect, it } from 'vitest'
import { AREAS } from '../src/rome/areas.ts'
import { layCity, LOT_KIND, ROOF } from '../src/rome/city.ts'

/** A generator of its own, so the city laid is the same every run. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

describe('the rooflines of a street of flats', () => {
  const city = layCity({
    circuit: [
      [0, 0],
      [400, 0],
      [400, 400],
      [0, 400],
    ],
    gates: [],
    streets: [],
    forum: [[200, 200]],
    squares: [],
    pieces: [],
    monuments: [],
    at: () => 40,
    slopeAt: () => 0,
    wet: () => false,
    profileAt: () => ({
      ...AREAS.find((a) => a.id === 'subura')!,
      great: undefined,
      small: 0,
    }),
    rand: seeded(7),
  })
  // The ranges on the street, each building's together.
  const buildings = new Map<number, number>()
  for (const l of city.lots) {
    if (l.kind !== LOT_KIND.flats || l.inner) continue
    if (l.roof === ROOF.lean || l.roof === ROOF.across) continue
    const [a, b] = l.pts
    const w = Math.hypot(b[0] - a[0], b[1] - a[1])
    buildings.set(l.tone, (buildings.get(l.tone) ?? 0) + w)
  }
  const lengths = [...buildings.values()]

  it('stop at the longest a building may run', () => {
    expect(lengths.length).toBeGreaterThan(50)
    expect(Math.max(...lengths)).toBeLessThan(37)
  })

  it('are mostly short', () => {
    expect(lengths.filter((l) => l < 25).length / lengths.length).toBeGreaterThan(0.75)
  })
})
