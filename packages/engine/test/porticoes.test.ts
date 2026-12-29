import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Frame } from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'
import { crypta, cryptaWorks } from '../src/rome/crypta.ts'
import { danaidPortico, danaidWorks } from '../src/rome/danaids.ts'
import { octaviae, octaviaeWorks } from '../src/rome/octaviae.ts'
import { balbus, marcellus, stoneTheatre } from '../src/rome/theatres.ts'
import { Works } from '../src/rome/works.ts'
import { DESIGNS } from '../../../pipeline/src/rome/designs.ts'

/** The broken edge of a pit, as the bake gives it, for the one building dug into its ground. */
const rim = Array.from({ length: 40 }, (_, i) => {
  const a = Math.PI * (1 + i / 39)
  const [x, y] = [Math.cos(a), Math.sin(a)]
  return [x * 64, 15 + y * 64, x, y, 0, 0, 1, 3, 3 + x]
})

type Raise = (
  F: Frame,
  d: never,
  w: number,
  l: number,
  a: THREE.Color,
  b: THREE.Color,
) => void

/** Every corner a building draws, by the year it is drawn for; its finished state under null. */
function drawn(id: string, whole: Raise, works: Raise, from: number, to: number) {
  const d = { ...DESIGNS[id], rim } as never as { size: [number, number] }
  const at = new Map<number | null, number[][]>()
  const white = new THREE.Color('white')
  for (const W of [new Works(from, to, from, to), null]) {
    const b = new Builder(0, 0)
    b.works = W
    const tri = b.tri.bind(b)
    b.tri = (...t: Parameters<Builder['tri']>) => {
      for (let y = b.dates[0]; y <= Math.min(b.dates[1], to); y++) {
        const k = W ? y : null
        ;(at.get(k) ?? at.set(k, []).get(k)!).push(t[0], t[1], t[2])
        if (!W) break
      }
      tri(...t)
    }
    ;(W ? works : whole)(new Frame(b, 0, 0, 0, 20), d as never, ...d.size, white, white)
  }
  return at
}

const top = (q: number[][]) => q.reduce((m, p) => Math.max(m, p[2]), -Infinity)
const across = (q: number[][]) => q.reduce((m, p) => Math.max(m, Math.hypot(p[0], p[1])), 0)

describe.each([
  ['theatrum-marcelli', stoneTheatre, marcellus, -21, -13],
  ['theatrum-balbi', stoneTheatre, balbus, -17, -13],
  ['porticus-octaviae', octaviae, octaviaeWorks, -26, -23],
  ['crypta-balbi', crypta, cryptaWorks, -17, -13],
  ['porticus-apollinis-palatini', danaidPortico, danaidWorks, -34, -28],
] as [string, Raise, Raise, number, number][])('%s', (id, whole, works, from, to) => {
  const at = drawn(id, whole, works, from, to)
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i)

  it('is drawn in every year of its works, and finished', () => {
    for (const y of [...years, null]) {
      const q = at.get(y)
      expect(q?.length, `${y}`).toBeGreaterThan(1000)
      expect(q!.every((p) => p.every(Number.isFinite))).toBe(true)
    }
  })

  it('changes from each year to the next', () => {
    const n = years.map((y) => at.get(y)!.length)
    for (let i = 1; i < n.length; i++) expect(n[i], `${years[i]}`).not.toBe(n[i - 1])
  })

  it('keeps within its site, and no works reach far over the finished height', () => {
    const d = DESIGNS[id] as never as { size: [number, number] }
    const reach = Math.hypot(...d.size) / 2 + 30
    for (const y of [...years, null]) expect(across(at.get(y)!)).toBeLessThan(reach)
    const h = top(at.get(null)!)
    for (const y of years) expect(top(at.get(y)!)).toBeLessThan(h + 15)
  })
})
