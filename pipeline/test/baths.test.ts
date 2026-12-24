import { describe, expect, it } from 'vitest'
import { AREAS } from '../src/rome/areas.ts'
import { layCity, LOT_KIND } from '../src/rome/city.ts'

type Pt = [number, number]
/** A generator of its own, so the city laid is the same every run. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}
const lay = (extras?: () => number) =>
  layCity({
    circuit: [
      [0, 0],
      [480, 0],
      [480, 480],
      [0, 480],
    ],
    gates: [],
    streets: [],
    forum: [[240, 240]],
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
    extras,
    rand: seeded(7),
  })
const len = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1])
const area = (r: Pt[]) =>
  Math.abs(
    r.reduce((s, a, i) => {
      const b = r[(i + 1) % r.length]
      return s + a[0] * b[1] - b[0] * a[1]
    }, 0),
  ) / 2
const inQuad = (p: Pt, q: Pt[]) => {
  const side = q.map((a, i) => {
    const b = q[(i + 1) % 4]
    return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0
  })
  return side.every((s) => s === side[0])
}

describe('the small baths and the work yards', () => {
  const city = lay(seeded(3))
  const plain = lay()
  const baths = city.lots.filter((l) => l.kind === LOT_KIND.bath)

  it('are laid on plots of a small bath’s size, well apart', () => {
    expect(baths.length).toBeGreaterThan(1)
    expect(baths.length).toBe(city.baths.length)
    for (const { pts } of baths) {
      expect(len(pts[0], pts[1])).toBeGreaterThan(16)
      expect(len(pts[0], pts[1])).toBeLessThan(28)
      expect(len(pts[0], pts[3])).toBeGreaterThan(15)
    }
    for (const [i, a] of city.baths.entries())
      for (const b of city.baths.slice(i + 1)) expect(len(a, b)).toBeGreaterThan(200)
  })

  it('have nothing else built on their plots', () => {
    for (const { pts } of baths) {
      const mid: Pt = [
        pts.reduce((s, p) => s + p[0], 0) / 4,
        pts.reduce((s, p) => s + p[1], 0) / 4,
      ]
      expect(city.lots.filter((l) => inQuad(mid, l.pts))).toHaveLength(1)
    }
  })

  it('open the blocks a little, and none come without their own chances', () => {
    expect(plain.lots.some((l) => l.kind === LOT_KIND.bath)).toBe(false)
    const built = (c: typeof city) => c.lots.reduce((s, l) => s + area(l.pts), 0)
    expect(built(city)).toBeLessThan(built(plain))
    expect(built(city)).toBeGreaterThan(built(plain) * 0.85)
  })
})
