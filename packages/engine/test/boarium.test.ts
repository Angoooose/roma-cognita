import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { buildDesign, type Design } from '../src/rome/monuments.ts'
import { DESIGNS } from '../../../pipeline/src/rome/designs.ts'

/** Every corner drawn of a design as it stands in a year, at the origin and facing north. */
function drawn(id: string, year: number) {
  const { phases = [], ...d } = DESIGNS[id] as never as Design
  const now = Object.assign({}, d, ...phases.filter((p) => p.from <= year))
  const q: number[][] = []
  const b = new Builder(0, 0)
  b.face = b.shade = new THREE.Color('white')
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    q.push(t[0], t[1], t[2])
    tri(...t)
  }
  buildDesign(b, { ...now, centre: [0, 0], bearing: 0 }, 12)
  return q
}

describe.each([
  ['forum-boarium', 60000],
  ['forum-piscarium-tiberis', 60000],
  ['area-portuni', 60000],
  ['porticus-inter-lignarios', 60000],
] as const)('%s', (id, most) => {
  const q = drawn(id, 14)

  it('is drawn whole, of real numbers, and not too heavy', () => {
    expect(q.length).toBeGreaterThan(300)
    expect(q.length / 3).toBeLessThan(most)
    expect(q.flat().every(Number.isFinite)).toBe(true)
  })

  it('stays on its site', () => {
    const [w, l] = DESIGNS[id].size!
    const over = 3
    for (const [x, y] of q) {
      expect(Math.abs(x)).toBeLessThan(w / 2 + over)
      expect(Math.abs(y)).toBeLessThan(l / 2 + over)
    }
  })
})

it("closes the back of Portunus's precinct only once his temple is rebuilt", () => {
  const behind = (year: number) =>
    drawn('area-portuni', year).filter(([x, y, z]) => x < -7 && y < -11.9 && z > 2).length
  expect(behind(-90)).toBe(0)
  expect(behind(-70)).toBeGreaterThan(0)
})

it('stands the round temple on its platform, over the market', () => {
  const top = Math.max(...drawn('aedes-herculis-olivarii', 14).map((p) => p[2]))
  const [, , h] = (DESIGNS['aedes-herculis-olivarii'] as { raised: number[] }).raised
  // Podium, column and roof over the platform's height.
  expect(top).toBeGreaterThan(h + 2 + 10.66)
})
