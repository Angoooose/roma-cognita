import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { buildDesign, type Design, hasRuin, ownRuin } from '../src/rome/monuments.ts'
import { Works } from '../src/rome/works.ts'
import { DESIGNS } from '../../../pipeline/src/rome/designs.ts'

/** A building's design as it is in a year, standing at the origin. */
function designed(id: string, year: number): Design {
  const { phases = [], ...d } = DESIGNS[id] as never as Design
  const now = Object.assign({}, d, ...phases.filter((p) => p.from <= year))
  return { ...now, centre: [0, 0], bearing: 0 }
}

/** Every corner it draws, by the year it is drawn for; its finished state under null. */
function drawn(id: string, from: number, to: number) {
  const at = new Map<number | null, number[][]>()
  const white = new THREE.Color('white')
  for (const W of [new Works(from, to, from, to), null]) {
    const b = new Builder(0, 0)
    b.face = white
    b.shade = white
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
    buildDesign(b, designed(id, from), 20)
  }
  return at
}

const top = (q: number[][]) => q.reduce((m, p) => Math.max(m, p[2]), -Infinity)

/** Each with its works' first and last years, as its record has them, and its most triangles. */
const CASES: [string, number, number, number][] = [
  ['forum-augustum', -24, -5, 90000],
  ['aedes-martis-ultoris', -24, -2, 45000],
  ['aedes-castoris', -6, 5, 45000],
  ['aedes-concordiae', -6, 9, 45000],
  ['aedes-iovis-tonantis', -25, -22, 30000],
  ['basilica-aemilia', -12, -2, 45000],
  ['basilica-iulia', -9, 11, 45000],
  ['arcus-augusti-parthicus', -18, -17, 20000],
]

describe.each(CASES)('%s', (id, from, to, most) => {
  const at = drawn(id, from, to)
  const years = Array.from({ length: to - from + 1 }, (_, i) => from + i)

  it('is drawn in every year of its works, and finished', () => {
    for (const y of [...years, null]) {
      const q = at.get(y)
      expect(q?.length, `${y}`).toBeGreaterThan(800)
      expect(q!.length / 3, `${y}`).toBeLessThan(most)
      expect(q!.every((p) => p.every(Number.isFinite))).toBe(true)
    }
  })

  // The longest works hold a stage for two years.
  it('never stands still for three years', () => {
    const n = years.map((y) => at.get(y)!.length)
    for (let i = 2; i < n.length; i++)
      expect(n[i] === n[i - 1] && n[i] === n[i - 2], `${years[i]}`).toBe(false)
  })

  it('reaches its height by the end, and no works stand far over it', () => {
    const h = top(at.get(null)!)
    expect(top(at.get(to)!)).toBeGreaterThan(h - 6)
    for (const y of years) expect(top(at.get(y)!), `${y}`).toBeLessThan(h + 15)
  })
})

describe('the basilicas burnt', () => {
  it.each([
    ['basilica-aemilia', -13],
    ['basilica-iulia', -11],
  ])('%s leaves a ruin lower than the building', (id, year) => {
    const d = designed(id, year)
    expect(hasRuin(d)).toBe(true)
    const height = (build: (b: Builder) => void) => {
      const b = new Builder(0, 0)
      b.face = b.shade = new THREE.Color('white')
      let [z, n] = [0, 0]
      const tri = b.tri.bind(b)
      b.tri = (...t: Parameters<Builder['tri']>) => {
        z = Math.max(z, t[0][2], t[1][2], t[2][2])
        n++
        tri(...t)
      }
      build(b)
      return { z, n }
    }
    const ruin = height((b) => ownRuin(b, d, 20))
    const whole = height((b) => buildDesign(b, d, 20))
    expect(ruin.n).toBeGreaterThan(1000)
    expect(ruin.n).toBeLessThan(45000)
    expect(ruin.z).toBeLessThan(whole.z - 3)
  })
})
