import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Frame } from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'
import { mausoleum } from '../src/rome/tumulus.ts'
import { Works } from '../src/rome/works.ts'

/** Every corner it draws, by the first year it is drawn for. */
function built() {
  const b = new Builder(0, 0)
  b.works = new Works(-30, -22, -30, 14)
  const by = new Map<number, number[][]>()
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    const [from, to] = b.dates
    expect(to).toBe(from > -22 ? 14 : from)
    if (!by.has(from)) by.set(from, [])
    by.get(from)!.push(t[0], t[1], t[2])
    tri(...t)
  }
  mausoleum(new Frame(b, 0, 0, 0, 89), new THREE.Color('#ddd'))
  return by
}

describe('the Mausoleum of Augustus', () => {
  const by = built()
  const works = [-30, -29, -28, -27, -26, -25, -24, -23, -22]
  const done = -21

  it('has a state for each year of its works, 31 to 23 BCE, and one finished', () => {
    expect([...by.keys()].sort((a, b) => a - b)).toEqual([...works, done])
    for (const at of by.values()) expect(at.flat().every(Number.isFinite)).toBe(true)
  })

  it('raises its outer wall year by year to 12 m in 27', () => {
    // At the outer wall's own radius, clear of the cranes that lean over it.
    const tops = works.slice(0, 5).map((y) => {
      const wall = by.get(y)!.filter((p) => Math.abs(Math.hypot(p[0], p[1]) - 43.05) < 1e-3)
      return Math.max(0, ...wall.map((p) => p[2]))
    })
    for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeGreaterThan(tops[i - 1])
    expect(tops[4]).toBeCloseTo(12, 2)
  })

  it('raises the drum in the years after, to its parapet and the statue over it', () => {
    // At the drum's own face, above its foot.
    const top = (y: number) =>
      Math.max(
        0,
        ...by
          .get(y)!
          .filter((p) => Math.abs(Math.hypot(p[0], p[1]) - 14.8) < 1e-3)
          .map((p) => p[2]),
      )
    expect(top(-25)).toBeLessThan(top(-24))
    expect(top(-24)).toBeLessThan(top(-23))
    // The statue's head, on a base 45.5 m up.
    const high = Math.max(...by.get(done)!.map((p) => p[2]))
    expect(high).toBeGreaterThan(51)
    expect(high).toBeLessThan(52.5)
  })

  it('keeps to its budget of triangles in every year', () => {
    for (const y of works) expect(by.get(y)!.length / 3, `${y}`).toBeLessThan(26000)
    expect(by.get(done)!.length / 3).toBeLessThan(26000)
  })
})
