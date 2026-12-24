import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Frame } from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'
import { mausoleum } from '../src/rome/mausoleum.ts'
import { Works } from '../src/rome/works.ts'

/** Every corner it draws, by the year it is drawn for. */
function built() {
  const b = new Builder(0, 0)
  b.works = new Works(-30, -26, -30, -26)
  const by = new Map<number, number[][]>()
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    const [from, to] = b.dates
    expect(from).toBe(to)
    if (!by.has(from)) by.set(from, [])
    by.get(from)!.push(t[0], t[1], t[2])
    tri(...t)
  }
  mausoleum(new Frame(b, 0, 0, 0, 89), new THREE.Color('#ddd'))
  return by
}

describe('the Mausoleum of Augustus going up', () => {
  const by = built()
  const years = [-30, -29, -28, -27, -26]

  it('has a state for each year from 31 to 27 BCE', () => {
    expect([...by.keys()].sort((a, b) => a - b)).toEqual(years)
    for (const at of by.values()) expect(at.flat().every(Number.isFinite)).toBe(true)
  })

  it('rises from year to year, its outer wall to 12 m at the last', () => {
    // At the outer wall's own radius, clear of the cranes that lean over it.
    const tops = years.map((y) => {
      const wall = by.get(y)!.filter((p) => Math.abs(Math.hypot(p[0], p[1]) - 43.05) < 1e-3)
      return Math.max(0, ...wall.map((p) => p[2]))
    })
    for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeGreaterThan(tops[i - 1])
    expect(tops[4]).toBeCloseTo(12, 2)
  })

  it('keeps to its budget of triangles in every year', () => {
    for (const y of years) expect(by.get(y)!.length / 3).toBeLessThan(18000)
  })
})
