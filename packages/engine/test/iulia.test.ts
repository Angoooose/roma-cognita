import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { buildDesign, type Design } from '../src/rome/monuments.ts'
import { Works } from '../src/rome/works.ts'

const DESIGN = {
  model: 'basilica',
  storeys: [
    { h: 9, order: 'tuscan', open: true },
    { h: 8, order: 'tuscan', open: true },
  ],
  bay: 5.6,
  nave: [16, 82],
  naveH: 24,
  flatAisles: true,
  paired: true,
  depth: 7.5,
  platform: 1.8,
  ownWorks: 'basilica-iulia',
  centre: [0, 0],
  size: [101, 49],
  bearing: 0,
  drop: 0,
} as unknown as Design

/** Every corner the basilica draws, by the year it is drawn for. */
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
  buildDesign(b, DESIGN, 0)
  return by
}

const [FIRST, LAST] = [-53, -46]
const works = drawn(new Works(FIRST, LAST, FIRST, LAST), [FIRST, LAST])
const whole = drawn(null, [-45, -45]).get(-45)!

/** The highest thing drawn in a box of its plan. */
const top = (at: number[][], u0: number, u1: number, v0: number, v1: number) =>
  at.reduce(
    (z, p) =>
      p[0] >= u0 && p[0] <= u1 && p[1] >= v0 && p[1] <= v1 ? Math.max(z, p[2]) : z,
    -Infinity,
  )

describe("Caesar's basilica going up", () => {
  it('is drawn in each of its years, in no more than a great building takes', () => {
    for (let y = FIRST; y <= LAST; y++) {
      const n = (works.get(y)?.length ?? 0) / 3
      expect(n, `${y}`).toBeGreaterThan(3000)
      expect(n, `${y}`).toBeLessThan(45000)
    }
  })

  it('rises to the roof of its nave from footings laid in 52', () => {
    const inside = [-40, 40, -20, 20] as const
    expect(top(works.get(-49)!, ...inside)).toBeGreaterThan(9)
    expect(top(works.get(-46)!, ...inside)).toBeGreaterThan(25)
  })

  it('leads to the lines of the finished building', () => {
    const last = works.get(LAST)!
    // The nave's roof where it is tiled, and the terrace over the back aisle.
    for (const r of [
      [-41, -20, -1, 1],
      [-40, -10, -20, -12],
    ] as const)
      expect(Math.abs(top(last, ...r) - top(whole, ...r))).toBeLessThan(1)
  })
})
