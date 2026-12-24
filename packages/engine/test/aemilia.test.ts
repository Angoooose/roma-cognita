import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { buildDesign, type Design } from '../src/rome/monuments.ts'
import { Works } from '../src/rome/works.ts'

const DESIGN = {
  model: 'basilica',
  storeys: [
    { h: 9, order: 'doric', open: true, deep: 1.7 },
    { h: 7, order: 'ionic', open: true, deep: 1.7 },
  ],
  bay: 6.27,
  depth: 7.5,
  tabernae: { n: 12, depth: 10.5, passages: [1, 7, 13], top: 'terrace' },
  nave: [12, 78],
  paired: true,
  hallH: 18,
  naveH: 23.5,
  platform: 1.8,
  ownWorks: 'basilica-aemilia',
  centre: [0, 0],
  size: [94, 44],
  bearing: 0,
  drop: 4.8,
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

const [FIRST, LAST] = [-54, -34]
const works = drawn(new Works(FIRST, LAST, FIRST, LAST), [FIRST, LAST])
const whole = drawn(null, [-33, -33]).get(-33)!

/** The highest thing drawn in a box of its plan. */
const top = (at: number[][], u0: number, u1: number, v0: number, v1: number) =>
  at.reduce(
    (z, p) =>
      p[0] >= u0 && p[0] <= u1 && p[1] >= v0 && p[1] <= v1 ? Math.max(z, p[2]) : z,
    -Infinity,
  )

describe("Paullus's basilica going up", () => {
  it('is drawn in each of its years, in no more than a great building takes', () => {
    for (let y = FIRST; y <= LAST; y++) {
      const n = (works.get(y)?.length ?? 0) / 3
      expect(n, `${y}`).toBeGreaterThan(4000)
      expect(n, `${y}`).toBeLessThan(40000)
    }
  })

  it('has its nave roofed in 54 but for the last bays, as Cicero saw it', () => {
    const ridge = (y: number, u0: number, u1: number) =>
      top(works.get(y)!, u0, u1, -9.4, -8.6)
    expect(ridge(-54, 10, 38)).toBeLessThan(20)
    expect(ridge(-53, 10, 38)).toBeGreaterThan(25)
  })

  it('stands still from the flight of Paullus until his son takes it up', () => {
    for (let y = -41; y <= -37; y++) expect(works.get(y)).toEqual(works.get(-41))
    expect(works.get(-36)!.length).not.toBe(works.get(-37)!.length)
  })

  it('leads to the lines of the finished building', () => {
    const last = works.get(LAST)!
    // The hall behind, clear of scaffolds, and the terrace over the front.
    for (const r of [
      [-20, 20, -14, -4],
      [-46, 46, 5, 21.9],
    ] as const)
      expect(top(last, ...r)).toBeCloseTo(top(whole, ...r), 1)
  })
})
