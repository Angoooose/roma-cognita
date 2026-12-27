import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Frame } from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'
import { fallenLion } from '../src/rome/lion.ts'
import { type Vipsania, vipsania, vipsaniaWorks } from '../src/rome/vipsania.ts'
import { Works } from '../src/rome/works.ts'

const [W, L] = [112, 58]
const PORTICO: Vipsania = {
  depth: 11,
  h: 7,
  order: 'doric',
  gate: 8,
  map: { w: 12, h: 5.15 },
}
const STONE = new THREE.Color('white')

/** Every corner drawn by `build`, by the year it is drawn for. */
function corners(build: (F: Frame) => void, works: Works | null) {
  const b = new Builder(0, 0)
  b.face = STONE
  b.shade = STONE
  b.works = works
  const by = new Map<number, THREE.Vector3[]>()
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    const y = b.dates[0]
    if (!by.has(y)) by.set(y, [])
    for (const p of t.slice(0, 3) as number[][])
      by.get(y)!.push(new THREE.Vector3(p[0], p[1], p[2]))
    tri(...t)
  }
  build(new Frame(b, 0, 0, 0, 1))
  return by
}
const finite = (ps: THREE.Vector3[]) => ps.every((p) => Number.isFinite(p.x + p.y + p.z))

describe('the Porticus Vipsania', () => {
  it('stands within its site, but for its eaves and its gate', () => {
    const [ps] = corners((F) => vipsania(F, PORTICO, W, L, STONE, STONE), null).values()
    expect(finite(ps)).toBe(true)
    expect(Math.max(...ps.map((p) => Math.abs(p.x)))).toBeLessThan(W / 2 + 3)
    expect(Math.max(...ps.map((p) => Math.abs(p.y)))).toBeLessThan(L / 2 + 3)
    expect(ps.length / 3).toBeLessThan(40000)
  })

  it('has a state for each year from 10 to 5 BCE, higher as they go', () => {
    const by = corners(
      (F) => vipsaniaWorks(F, PORTICO, W, L, STONE, STONE),
      new Works(-9, -4, -9, -4),
    )
    const years = [...by.keys()].sort((a, b) => a - b)
    expect(years).toEqual([-9, -8, -7, -6, -5, -4])
    for (const ps of by.values()) {
      expect(finite(ps)).toBe(true)
      expect(ps.length / 3).toBeLessThan(60000)
    }
    // How much of the ring round the court stands head-high, by its corners.
    const built = years.map(
      (y) =>
        by.get(y)!.filter((p) => Math.abs(p.y) > L / 2 - 1.2 && p.z > 2 && p.z < 9).length,
    )
    expect(built[0]).toBe(0)
    expect(built[1]).toBeGreaterThan(0)
  })
})

describe('the Fallen Lion', () => {
  it('lies on its base, half as big again as life', () => {
    const [ps] = corners((F) => fallenLion(F, 3.8, 2), null).values()
    expect(finite(ps)).toBe(true)
    const lion = ps.filter((p) => p.z > 1.42)
    const run = (k: 'x' | 'y') =>
      Math.max(...lion.map((p) => p[k])) - Math.min(...lion.map((p) => p[k]))
    expect(Math.max(run('x'), run('y'))).toBeGreaterThan(2.8)
    expect(Math.max(run('x'), run('y'))).toBeLessThan(3.9)
    expect(ps.length / 3).toBeLessThan(6000)
  })
})
