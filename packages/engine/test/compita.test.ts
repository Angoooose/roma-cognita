import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { ALWAYS, Builder } from '../src/rome/builder.ts'
import { shrine } from '../src/rome/shrines.ts'

/** The years each corner of a shrine is drawn in. */
function drawn(form: number, renewed?: number) {
  const b = new Builder(0, 0)
  b.face = b.shade = new THREE.Color('white')
  const at: { years: number[]; p: number[] }[] = []
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    for (const p of [t[0], t[1], t[2]]) at.push({ years: b.dates.slice(0, 2), p: [...p] })
    tri(...t)
  }
  shrine(b, [0, 0, 0, form, 20, renewed])
  return { at, after: b.dates }
}

describe.each([0, 1, 2, 3])('a crossroads shrine of form %i', (form) => {
  it('stands in every year where it is not made anew', () => {
    const { at } = drawn(form)
    expect(at.length).toBeGreaterThan(20)
    expect(at.every((q) => q.years[0] === ALWAYS[0] && q.years[1] === ALWAYS[1])).toBe(true)
  })

  it('is the old one until its year and the marble one from it', () => {
    const { at, after } = drawn(form, -4)
    const spans = new Set(at.map((q) => q.years.join()))
    expect(spans).toEqual(new Set([`${ALWAYS[0]},-5`, `-4,${ALWAYS[1]}`]))
    expect(at.every((q) => q.p.every(Number.isFinite))).toBe(true)
    expect(after).toEqual(ALWAYS)
  })
})
