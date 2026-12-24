import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Frame } from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'
import { buildDesign, type Design } from '../src/rome/monuments.ts'
import { Works } from '../src/rome/works.ts'

const DESIGN = {
  model: 'temple',
  plan: 'sine-postico',
  front: 6,
  flank: 7,
  porch: 3,
  fullPorch: true,
  porchGap: 8.89,
  order: 'tuscan',
  column: 13.5,
  podium: 4.5,
  stairs: 'front',
  cellae: 3,
  covering: 'gilt',
  sculpture: 'jupiter',
  quadriga: true,
  altar: 12,
  ownWorks: 'jupiter-capitolinus',
  centre: [0, 0],
  size: [54, 62],
  bearing: 0,
  drop: 10.6,
} as unknown as Design

/** Every corner the temple draws, by the year it is drawn for. */
function drawn(works: Works | null, years: [number, number]) {
  const by = new Map<number, number[][]>()
  const b = new Builder(0, 0)
  b.face = new THREE.Color('white')
  b.shade = b.face
  b.works = works
  b.dates = [...years, 1, 0]
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    for (let y = b.dates[0]; y <= Math.min(b.dates[1], years[1]); y++)
      (by.get(y) ?? by.set(y, []).get(y)!).push(t[0], t[1], t[2])
    tri(...t)
  }
  buildDesign(b, DESIGN, 42.6)
  return by
}

const range = (a: number, z: number) => Array.from({ length: z - a + 1 }, (_, i) => a + i)
const works = drawn(new Works(-80, -69, -80, -69, 'podium', true), [-80, -69])
const finishing = drawn(new Works(-67, -61, -67, -61, 'finishing'), [-67, -61])
const whole = drawn(null, [-68, -68]).get(-68)!

/** The highest thing drawn within `r` metres of a point of its plan. */
const top = (at: number[][], u: number, v: number, r: number) =>
  at.reduce(
    (z, p) => (Math.hypot(p[0] - u, p[1] - v) < r ? Math.max(z, p[2]) : z),
    -Infinity,
  )
const peak = (at: number[][]) => at.reduce((z, p) => Math.max(z, p[2]), -Infinity)

describe("Catulus's temple of Jupiter going up", () => {
  it('stands in every year of its works, and of its finishing', () => {
    expect([...works.keys()].sort((a, b) => a - b)).toEqual(range(-80, -69))
    expect([...finishing.keys()].sort((a, b) => a - b)).toEqual(range(-67, -61))
    for (const by of [works, finishing])
      for (const at of by.values()) expect(at.flat().every(Number.isFinite)).toBe(true)
  })

  it('stands whole while it is being finished', () => {
    for (const at of finishing.values()) expect(at.length).toBeGreaterThan(whole.length)
  })

  it('leads to the lines of the finished temple', () => {
    // The corner columns of its front and the ridge of its gable, in its last year.
    const last = works.get(-69)!
    const F = new Frame(new Builder(0, 0), 0, 0, 0, 0)
    for (const e of [-1, 1]) {
      const [x, y] = F.p(e * 25.36, 23.96)
      expect(top(last, x, y, 1.6)).toBeCloseTo(top(whole, x, y, 1.6), 1)
    }
    const [x, y] = F.p(0, -30.7)
    // All but the block for an ornament on its peak, which goes on last.
    expect(Math.abs(top(last, x, y, 1.5) - top(whole, x, y, 1.5))).toBeLessThan(0.8)
    expect(peak(works.get(-78)!)).toBeLessThan(peak(last) - 10)
  })

  it('keeps to its budget of triangles in every year', () => {
    for (const by of [works, finishing])
      for (const [y, at] of by) expect(at.length / 3, `${1 - y} BCE`).toBeLessThan(36000)
  })
})
