import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { buildDesign, type Design } from '../src/rome/monuments.ts'
import { Works } from '../src/rome/works.ts'
import { DESIGNS } from '../../../pipeline/src/rome/designs.ts'

/** A building's design as it is in a year, standing at the origin. */
function designed(id: string, year: number): Design {
  const { phases = [], ...d } = DESIGNS[id] as never as Design
  const now = Object.assign({}, d, ...phases.filter((p) => p.from <= year))
  return { ...now, centre: [0, 0], bearing: 0 }
}

/** Every corner drawn, by year; without works, all of it under its year. */
function drawn(id: string, year: number, works: Works | null) {
  const at = new Map<number, number[][]>()
  const b = new Builder(0, 0)
  b.face = b.shade = new THREE.Color('white')
  b.works = works
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    const [from, to] = works ? [b.dates[0], Math.min(b.dates[1], works.to)] : [year, year]
    for (let y = from; y <= to; y++)
      (at.get(y) ?? at.set(y, []).get(y)!).push(t[0], t[1], t[2])
    tri(...t)
  }
  buildDesign(b, designed(id, year), 20)
  return at
}

const top = (q: number[][]) => q.reduce((m, p) => Math.max(m, p[2]), -Infinity)

/** Each with its works' first and last years, as its record has them, and its most triangles. */
const CASES: [string, number, number, number][] = [
  ['porticus-liviae', -14, -7, 60000],
  ['aedes-quirini', -21, -16, 60000],
  ['arcus-viae-tiburtinae', -6, -5, 20000],
  ['porta-esquilina-augusti', -11, -10, 20000],
  ['arcus-dolabellae-et-silani', 8, 9, 20000],
  ['fornix-augusti', -10, -9, 20000],
  ['arcus-lentuli-et-crispini', 0, 1, 20000],
  ['auditorium-maecenatis', -39, -38, 20000],
  ['sepulcrum-eurysacis', -25, -24, 20000],
  ['sepulcrum-casa-tonda', -9, -7, 20000],
  ['sepulcrum-lucilii-paeti', -21, -19, 20000],
  ['villa-farnesina', -21, -19, 45000],
  ['naumachia-augusti', -4, -2, 45000],
  ['sepulcrum-arruntiorum', 6, 7, 20000],
  ['sepulcrum-statiliorum', -24, -23, 20000],
  ['sepulcrum-vineae-codinianae', -9, -8, 20000],
]

describe.each(CASES)('%s', (id, from, to, most) => {
  const at = drawn(id, from, new Works(from, to, from, to))
  const whole = drawn(id, to + 1, null).get(to + 1)!
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i)

  it('is drawn in every year of its works, and finished', () => {
    for (const q of [...years.map((y) => at.get(y)!), whole]) {
      expect(q.length).toBeGreaterThan(300)
      expect(q.length / 3).toBeLessThan(most)
      expect(q.every((p) => p.every(Number.isFinite))).toBe(true)
    }
  })

  it('changes from each year to the next', () => {
    const n = years.map((y) => at.get(y)!.length)
    for (let i = 1; i < n.length; i++) expect(n[i], `${years[i]}`).not.toBe(n[i - 1])
  })

  it('reaches its height by the end, and no works stand far over it', () => {
    const h = top(whole)
    expect(top(at.get(to)!)).toBeGreaterThan(h - 6)
    for (const y of years) expect(top(at.get(y)!), `${y}`).toBeLessThan(h + 15)
  })
})

describe('the sea battle of 2 BCE', () => {
  it('has its ships in that year only', () => {
    const b = new Builder(0, 0)
    b.face = b.shade = new THREE.Color('white')
    const tri = b.tri.bind(b)
    const once: number[] = []
    b.tri = (...t: Parameters<Builder['tri']>) => {
      if (b.dates[0] === b.dates[1]) once.push(b.dates[0])
      tri(...t)
    }
    buildDesign(b, designed('naumachia-augusti', -1), 20)
    expect(once.length).toBeGreaterThan(5000 / 3)
    expect(new Set(once)).toEqual(new Set([-1]))
  })
})
