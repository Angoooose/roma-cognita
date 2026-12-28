import { describe, expect, it } from 'vitest'
import {
  areaOf,
  boundaries,
  inPoly,
  openGround,
  type Pt,
  rowsIn,
  shareOut,
  sizeOf,
  squaresOf,
  toSegment,
  without,
} from '../src/rome/holdings.ts'

/** A block of 220 by 160 m with a lane up its middle, and a pond in one half. */
const lane: Pt[] = [
  [110, -20],
  [110, 120],
]
const rim: Pt[] = [
  [0, 0],
  [220, 0],
  [220, 160],
  [0, 160],
]
const clear = (p: Pt) =>
  Math.min(
    toSegment(p, lane[0], lane[1]) - 2.7,
    Math.hypot(p[0] - 40, p[1] - 80) - 12,
    inPoly(p, [rim]) ? 9 : -1.5,
  )
const house: Pt[] = [
  [114, 40],
  [126, 40],
  [126, 52],
  [114, 52],
]
const [edges, ground] = openGround(clear, [-10, -10, 230, 170], [0, 0.65])
const shared = shareOut(ground, [lane], [house], 0)
const whole = edges.reduce((t, q) => t + sizeOf(q), 0)

describe('the ground between the lanes', () => {
  it('is found whole, with a hole where something stands in it', () => {
    expect(edges).toHaveLength(1)
    expect(edges[0]).toHaveLength(2)
    const lanes = 2 * 2.7 * 120
    expect(whole).toBeGreaterThan(0.96 * (220 * 160 - lanes - Math.PI * 144))
    expect(whole).toBeLessThan(1.02 * (220 * 160 - lanes - Math.PI * 144))
  })

  it('is shared out edge to edge, no plot over another or over the lane', () => {
    const worked = shared.plots.reduce((t, p) => t + sizeOf(p.poly), 0)
    expect(worked / whole).toBeGreaterThan(0.85)
    for (let x = 1; x < 220; x += 3.1)
      for (let y = 1; y < 160; y += 3.1) {
        const on = shared.plots.filter((p) => inPoly([x, y], p.poly))
        expect(on.length).toBeLessThanOrEqual(1)
        if (toSegment([x, y], lane[0], lane[1]) < 2) expect(on).toHaveLength(0)
      }
  })

  it('makes plots of a size to work, several to a holding', () => {
    const sizes = shared.plots.map((p) => sizeOf(p.poly))
    expect(Math.max(...sizes)).toBeLessThan(1500)
    const holdings = new Set(shared.plots.map((p) => p.holding))
    expect(shared.plots.length / holdings.size).toBeGreaterThan(2)
  })

  it('is bounded, with a gate to each holding, and opens for a house from its year', () => {
    const { bounds, trees } = boundaries(edges, shared, [{ ring: house, from: -49 }], 13)
    const long = bounds.reduce((t, b) => t + b.pts.length, 0)
    // Some of the lines are bounded, and most are left open.
    const lines = [...edges.flat(), ...shared.lines.map((l) => [l.a, l.b])]
    const all = lines.reduce(
      (t, r) =>
        t +
        r.reduce(
          (s, p, i) => s + (i ? Math.hypot(p[0] - r[i - 1][0], p[1] - r[i - 1][1]) : 0),
          0,
        ),
      0,
    )
    expect(long).toBeGreaterThan(all * 0.1)
    expect(long).toBeLessThan(all * 0.6)
    expect(trees.length).toBeGreaterThan(5)
    for (const { pts, to } of bounds)
      for (const p of pts.slice(1, -1)) if (inPoly(p, [house])) expect(to).toBe(-50)
  })

  it('leaves a plot whole but for the house on it, its rows inside it', () => {
    const plot = shared.plots.find((p) => inPoly([120, 46], p.poly))!
    const left = without(plot.poly, [house])
    const over = sizeOf(plot.poly) - left.reduce((t, q) => t + sizeOf(q), 0)
    expect(over).toBeGreaterThan(80)
    expect(over).toBeLessThanOrEqual(144.1)
    for (const p of rowsIn(plot, 2, 2.6, 1)) expect(inPoly(p, plot.poly)).toBe(true)
    for (const q of left) {
      const pieces = squaresOf(q, plot.angle, plot.poly[0], 6)
      const laid = pieces.reduce((t, r) => t + Math.abs(areaOf(r)), 0)
      expect(laid).toBeCloseTo(sizeOf(q), 0)
    }
  })
})
