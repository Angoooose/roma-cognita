import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { araPacis, araPacisWorks } from '../src/rome/arapacis.ts'
import { Frame } from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'
import { noonShadow, obelisk, obeliskWorks } from '../src/rome/obelisk.ts'
import { Works } from '../src/rome/works.ts'

const ALTAR = { raised: 1.5, steps: 9, h: 6, wall: 0.65, door: 3.6 }
const OBELISK = {
  foot: -31.5,
  turn: -0.2647,
  shaft: { h: 21.79, foot: 2.45, head: 1.55, point: 2.1 },
  whole: 29.6,
  strip: { w: 5.4, past: 2.5 },
  latitude: 41.9024,
}

/** Every corner drawn by `build`, by the year it is drawn for. */
function corners(build: (F: Frame) => void, works: Works | null) {
  const b = new Builder(0, 0)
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
  build(new Frame(b, 0, 0, 0, 12))
  return by
}
const finite = (ps: THREE.Vector3[]) => ps.every((p) => Number.isFinite(p.x + p.y + p.z))

describe('the noon line of the obelisk', () => {
  it('is longest at midwinter, as long as the shadow Pliny has it match', () => {
    const at = (deg: number) => noonShadow(29.6, 41.9024, (deg * Math.PI) / 180)
    expect(at(90)).toBeCloseTo(9.7, 0)
    expect(at(0)).toBeCloseTo(26.6, 1)
    expect(at(-90)).toBeGreaterThan(64.5)
    expect(at(-90)).toBeLessThan(66)
  })
})

describe('the obelisk', () => {
  it('stands as high as its record has it, in few triangles', () => {
    const [ps] = corners((F) => obelisk(F, OBELISK), null).values()
    expect(finite(ps)).toBe(true)
    expect(Math.max(...ps.map((p) => p.z))).toBeCloseTo(29.6, 1)
    expect(ps.length / 3).toBeLessThan(9000)
  })

  it('has a state for each of its two years of works', () => {
    const by = corners((F) => obeliskWorks(F, OBELISK), new Works(-11, -10, -11, -10))
    expect([...by.keys()].sort((a, b) => a - b)).toEqual([-11, -10])
    for (const ps of by.values()) {
      expect(finite(ps)).toBe(true)
      expect(ps.length / 3).toBeLessThan(18000)
    }
  })
})

describe('the Ara Pacis', () => {
  it('stands about 6 m high on its terrace', () => {
    const [ps] = corners((F) => araPacis(F, ALTAR, 10.55, 11.625), null).values()
    expect(finite(ps)).toBe(true)
    expect(Math.max(...ps.map((p) => p.z))).toBeCloseTo(7.5, 1)
    expect(ps.length / 3).toBeLessThan(32000)
  })

  it('has a state for each year from 13 to 10 BCE', () => {
    const by = corners(
      (F) => araPacisWorks(F, ALTAR, 10.55, 11.625),
      new Works(-12, -9, -12, -9),
    )
    expect([...by.keys()].sort((a, b) => a - b)).toEqual([-12, -11, -10, -9])
    for (const ps of by.values()) {
      expect(finite(ps)).toBe(true)
      expect(ps.length / 3).toBeLessThan(32000)
    }
  })
})
