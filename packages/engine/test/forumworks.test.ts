import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { buildDesign, type Design } from '../src/rome/monuments.ts'
import { Works } from '../src/rome/works.ts'

const PLACED = { centre: [0, 0], bearing: 0, drop: 0 }

const SATURN = {
  ...PLACED,
  model: 'temple',
  plan: 'pseudoperipteral',
  stairs: 'front',
  front: 6,
  porch: 3,
  order: 'ionic',
  column: 11,
  podium: 8,
  stairWidth: 0.36,
  ownWorks: 'aedes-saturni',
  size: [22.5, 40],
} as unknown as Design

const DIVUS = {
  ...PLACED,
  model: 'divus-iulius',
  platform: 3.5,
  podium: 5.9,
  order: 'corinthian',
  column: 10.6,
  diameter: 1.18,
  bay: 2.95,
  middle: 3.39,
  niche: 4.15,
  beaks: 7,
  sculpture: 'star',
  ownWorks: 'divus-iulius',
  size: [26, 30],
} as unknown as Design

const CURIA = {
  ...PLACED,
  model: 'curia',
  h: 22,
  podium: 1.5,
  porch: { columns: 4, order: 'ionic', depth: 4.5, over: 2 },
  coin: true,
  victory: true,
  ownWorks: 'curia-iulia',
  size: [25, 28],
} as unknown as Design

/** Every corner a design draws, by the year it is drawn for. */
function drawn(design: Design, works: Works | null, years: [number, number]) {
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
  buildDesign(b, design, 0)
  return by
}

/** The highest thing drawn over the middle of the building, clear of its cranes. */
const ridge = (at: number[][]) =>
  at.filter(([x]) => Math.abs(x) <= 1).reduce((z, p) => Math.max(z, p[2]), -Infinity)

describe.each([
  { name: 'Plancus’s temple of Saturn', design: SATURN, first: -41 },
  { name: 'the deified Julius’s temple', design: DIVUS, first: -41 },
  { name: 'the Curia Julia', design: CURIA, first: -43 },
])('the works of $name', ({ design, first }) => {
  const last = -29
  const works = drawn(design, new Works(first, last, first, last), [first, last])
  const whole = drawn(design, null, [-28, -28]).get(-28)!

  it('stands in every one of its years, all of it in numbers', () => {
    for (let y = first; y <= last; y++) {
      const at = works.get(y)
      expect(at?.length, `${y}`).toBeGreaterThan(300)
      expect(at!.every((p) => p.slice(0, 3).every(Number.isFinite))).toBe(true)
    }
  })

  it('ends on the lines of the finished building', () => {
    const [a, b] = [works.get(last)!, whole].map((at) => ridge(at))
    expect(Math.abs(a - b)).toBeLessThan(1)
  })

  it('stays within reach of its own ground', () => {
    for (const at of works.values())
      for (const [x, y] of at) expect(Math.hypot(x, y)).toBeLessThan(45)
  })
})
