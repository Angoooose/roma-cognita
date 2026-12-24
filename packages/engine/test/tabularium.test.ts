import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Frame } from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'
import { type Tabularium, tabularium } from '../src/rome/tabularium.ts'
import { Works } from '../src/rome/works.ts'

const DESIGN: Tabularium = {
  gallery: { h: 10, order: 'doric', open: true, pier: 2.9 },
  bays: 11,
  windows: 6,
  upper: { order: 'ionic', h: 6.5, set: 1.5 },
  notch: [8, 36, -22.5, -4],
}
const YEARS = Array.from({ length: 13 }, (_, i) => -77 + i)

/** Every corner it draws, by the year it is drawn for; all under one, finished. */
function built(works: Works | null) {
  const b = new Builder(0, 0)
  b.works = works
  const by = new Map<number, number[][]>()
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    const [from, to] = works ? b.dates : [0, 0]
    for (let y = from; y <= to; y++) {
      if (!by.has(y)) by.set(y, [])
      by.get(y)!.push(t[0], t[1], t[2])
    }
    tri(...t)
  }
  const F = new Frame(b, 0, 0, 0, 35.8)
  F.deep = 16.8
  tabularium(F, DESIGN, 72, 45, new THREE.Color('#ddd'))
  return by
}

describe('the Tabularium going up', () => {
  const by = built(new Works(-77, -65, -77, -65))
  const done = built(null).get(0)!

  it('has a state for each year from 78 to 66 BCE', () => {
    expect([...by.keys()].sort((a, b) => a - b)).toEqual(YEARS)
    for (const at of by.values()) expect(at.flat().every(Number.isFinite)).toBe(true)
  })

  it('stands finished after its works, in the same build', () => {
    const on = built(new Works(-77, -65, -77, -26))
    expect(on.get(-64)!.length).toBe(done.length)
    expect(on.get(-26)!.length).toBe(done.length)
    expect(on.get(-65)!.length).toBe(by.get(-65)!.length)
  })

  it('raises its Forum front from year to year, to the height it was finished at', () => {
    const { max } = Math
    const top = (at: number[][]) => {
      // At the middle of its end pier, clear of the cranes that lean over it.
      const face = at.filter((p) => Math.abs(p[0]) > 35.7 && Math.abs(p[0]) < 36.1)
      return max(-99, ...face.filter((p) => p[1] > 15 && p[1] < 22.7).map((p) => p[2]))
    }
    const tops = YEARS.map((y) => top(by.get(y)!))
    for (let i = 1; i < tops.length; i++)
      expect(tops[i], `${1 - YEARS[i]} BCE`).toBeGreaterThanOrEqual(tops[i - 1] - 0.01)
    expect(tops[0]).toBeLessThan(-10)
    expect(Math.abs(tops[12] - top(done))).toBeLessThan(0.3)
  })

  it('keeps to its budget of triangles in every year', () => {
    for (const y of YEARS) expect(by.get(y)!.length / 3, `${1 - y} BCE`).toBeLessThan(18000)
  })
})
