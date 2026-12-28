import { describe, expect, it } from 'vitest'
import { layPlot, orchardRows, USE, useOf, vineRows } from '../src/rome/plots.ts'

type Pt = [number, number]
const ring: Pt[] = [
  [0, 0],
  [20, 0],
  [20, 30],
  [0, 30],
]

describe('the open ground of the city', () => {
  it('has a use for every draw, food before grass, and never a laid-out garden', () => {
    const draws = Array.from({ length: 1000 }, (_, i) => i / 1000)
    for (const open of [false, true]) {
      const uses = draws.map((d) => useOf(d, open))
      expect(uses).not.toContain(USE.beds)
      const share = (use: number) => uses.filter((u) => u === use).length / 1000
      expect(share(USE.vegetables)).toBeGreaterThan(share(USE.rough))
      expect(new Set(uses).size).toBe(open ? 4 : 5)
    }
  })

  it('lays a plot over its ground, no point far from the next', () => {
    const p = layPlot(ring, USE.vines, [-100, 13], 0.5, (x, y) => x + y)
    expect(p.pts.length % (p.across * 3)).toBe(0)
    for (let k = 0; k < p.pts.length; k += 3)
      expect(p.pts[k + 2]).toBeCloseTo(p.pts[k] + p.pts[k + 1], 1)
    expect(20 / (p.across - 1)).toBeLessThanOrEqual(4)
  })

  it('keeps vines and fruit trees inside the plot, and none where there is no room', () => {
    for (const rows of [orchardRows(ring), vineRows(ring)]) {
      expect(rows.length).toBeGreaterThan(10)
      for (const [x, y] of rows) {
        expect(x > 1 && x < 19).toBe(true)
        expect(y > 1 && y < 29).toBe(true)
      }
    }
    expect(orchardRows(ring.map(([x, y]) => [x / 10, y / 10]))).toEqual([])
  })
})
