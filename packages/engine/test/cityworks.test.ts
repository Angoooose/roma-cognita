import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { buildDesign, type Design, ownRuin } from '../src/rome/monuments.ts'
import { Works } from '../src/rome/works.ts'

const PLACED = { centre: [0, 0], bearing: 0, drop: 0 }

const SAEPTA = {
  ...PLACED,
  model: 'porticus',
  ownWorks: 'saepta-iulia',
  depth: 14,
  h: 8,
  order: 'tuscan',
  paving: 'earth',
  double: true,
  sides: [true, true, false, true],
  closed: true,
  gate: { w: 9, fall: 0.35 },
  voting: { lanes: 35, w: 88, from: -78, long: 60 },
  size: [121.5, 305],
} as unknown as Design

const HOSTILIA = {
  ...PLACED,
  model: 'curia',
  ownWorks: 'curia-hostilia',
  h: 18,
  podium: 1.5,
  size: [18, 27],
} as unknown as Design

const HOUSE = {
  ...PLACED,
  model: 'domus',
  ownWorks: 'domus-augusti',
  h: 7,
  courts: [[22, 22, 1, 9, false]],
  colonnade: 0,
  walk: 4,
  halls: { n: 3, w: 4 },
  size: [35, 49],
} as unknown as Design

const PORTUNUS = {
  ...PLACED,
  model: 'temple',
  ownWorks: 'aedes-portuni',
  plan: 'pseudoperipteral',
  stairs: 'front',
  front: 4,
  podium: 2.5,
  porch: 2,
  margin: 0.78,
  porchGap: 3.594,
  order: 'ionic',
  column: 8.24,
  size: [12, 26],
} as unknown as Design

/** Every corner a builder draws, by the year it is drawn for. */
function drawn(works: Works | null, years: [number, number], build: (b: Builder) => void) {
  const by = new Map<number, number[][]>()
  const b = new Builder(0, 0)
  b.face = new THREE.Color('white')
  b.shade = b.face
  b.works = works
  b.dates = [...years, 1, 0]
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    for (let y = b.dates[0]; y <= Math.min(b.dates[1], years[1]); y++)
      (by.get(y) ?? by.set(y, []).get(y)!).push(t[0], t[1], t[2])
    tri(...t)
  }
  build(b)
  return by
}

describe.each([
  { name: 'the Saepta', design: SAEPTA, first: -42, last: -39, reach: 190 },
  { name: 'the Curia Hostilia', design: HOSTILIA, first: -50, last: -46, reach: 45 },
  { name: 'Octavian’s house', design: HOUSE, first: -41, last: -39, reach: 45 },
  { name: 'its second court', design: HOUSE, first: -35, last: -35, reach: 70 },
  { name: 'Portunus’s temple', design: PORTUNUS, first: -79, last: -75, reach: 35 },
])('the works of $name', ({ design, first, last, reach }) => {
  const works = drawn(new Works(first, last, first, last), [first, last], (b) =>
    buildDesign(b, design, 0),
  )

  it('stands in every one of its years, all of it in numbers', () => {
    for (let y = first; y <= last; y++) {
      const at = works.get(y)
      expect(at?.length, `${y}`).toBeGreaterThan(300)
      expect(at!.every((p) => p.slice(0, 3).every(Number.isFinite))).toBe(true)
    }
  })

  it('stays within reach of its own ground', () => {
    for (const at of works.values())
      for (const [x, y] of at) expect(Math.hypot(x, y)).toBeLessThan(reach)
  })
})

describe('the burnt senate house', () => {
  const at = drawn(null, [-51, -51], (b) => expect(ownRuin(b, HOSTILIA, 0)).toBe(true)).get(
    -51,
  )!

  it('is lower than it was, and open to the sky', () => {
    const top = Math.max(...at.map((p) => p[2]))
    expect(top).toBeGreaterThan(13.5)
    const inside = at.filter(([x, y]) => Math.abs(x) < 5 && Math.abs(y) < 6)
    expect(Math.max(...inside.map((p) => p[2]))).toBeLessThan(14)
  })

  it('is only drawn for a design that has one', () => {
    const b = new Builder(0, 0)
    expect(ownRuin(b, SAEPTA, 0)).toBe(false)
  })
})
