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
  ['aedes-dianae-aventinensis', -25, -20, 60000],
  ['aedes-minervae-aventinensis', -15, -12, 45000],
  ['aedes-magnae-matris', 4, 8, 45000],
  ['horrea-agrippiana', -24, -21, 45000],
  ['sepulcrum-cestii', -15, -14, 20000],
  ['obeliscus-circi-maximi', -11, -10, 20000],
]

describe.each(CASES)('%s', (id, from, to, most) => {
  const at = drawn(id, from, new Works(from, to, from, to))
  const whole = drawn(id, to + 1, null).get(to + 1)!
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i)

  it('is drawn in every year of its works, and finished', () => {
    for (const q of [...years.map((y) => at.get(y)!), whole]) {
      expect(q.length).toBeGreaterThan(800)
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

describe('the temple of Ceres begun again', () => {
  // Dedicated only in 17 CE: its works run past the map's last year.
  const at = drawn('aedes-cereris-liberi-liberae', 8, new Works(8, 14, 8, 14))
  it('rises and has no roof by 14 CE', () => {
    const z = (y: number) => top(at.get(y)!)
    expect(z(8)).toBeLessThan(z(14))
    const roofed = top(drawn('aedes-cereris-liberi-liberae', 8, null).get(8)!)
    expect(z(14)).toBeLessThan(roofed + 15)
    for (let y = 9; y <= 14; y++) expect(at.get(y)!.length).not.toBe(at.get(y - 1)!.length)
  })
})

describe('Monte Testaccio', () => {
  it('only ever grows', () => {
    const sizes = [-19, -14, -9, -4, 1, 6, 11].map((y) => {
      const q = drawn('monte-testaccio', y, null).get(y)!
      expect(q.length / 3).toBeLessThan(30000)
      return Math.max(...q.map((p) => p[0])) + top(q)
    })
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]).toBeGreaterThan(sizes[i - 1])
  })
})
