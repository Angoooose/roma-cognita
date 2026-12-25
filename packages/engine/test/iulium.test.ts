import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { buildDesign, type Design } from '../src/rome/monuments.ts'
import { Works } from '../src/rome/works.ts'

const SHOPS = { depth: 10, sides: [false, true, false, false], from: -60.7, to: 45.5 }
const FORUM = {
  model: 'forum',
  depth: 13.5,
  h: 6.5,
  upper: 4.73,
  order: 'corinthian',
  inner: 'ionic',
  spacing: 2.74,
  heads: { depth: 10.8, apart: 43.4, niche: 4.7 },
  front: { rows: [33.6, 40.2, 47.3], doors: 3 },
  shops: { ...SHOPS, unfinished: true },
  statue: -10,
  ownWorks: 'forum-iulium',
  centre: [0, 0],
  size: [76, 143],
  bearing: 0,
  drop: 2.5,
} as unknown as Design
const TEMPLE = {
  model: 'temple',
  ownWorks: 'venus-genetrix',
  plan: 'sine-postico',
  front: 8,
  flank: 8,
  order: 'corinthian',
  column: 14,
  podium: 5,
  stairs: 'lateral',
  platform: 6,
  platformH: 3.5,
  apse: true,
  centre: [0, 0],
  size: [30, 36.5],
  bearing: 0,
  drop: 0,
} as unknown as Design

/** Every corner a design draws, by the year it is drawn for. */
function drawn(d: Design, works: Works | null, years: [number, number]) {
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
  buildDesign(b, d, 0)
  return by
}

/** The highest thing drawn in a box of its plan, its front towards +y. */
const top = (at: number[][], u0: number, u1: number, v0: number, v1: number) =>
  at.reduce(
    (z, p) =>
      p[0] >= u0 && p[0] <= u1 && p[1] >= v0 && p[1] <= v1 ? Math.max(z, p[2]) : z,
    -Infinity,
  )

const works = drawn(FORUM, new Works(-53, -46, -53, -46), [-53, -46])
/** The square being finished from 46, in the years its front was being replaced. */
const later = drawn(
  {
    ...FORUM,
    front: { rows: [33.6, 40.2, 47.3], doors: 3, next: [55.9, 62.6, 69.3] },
    shops: SHOPS,
  } as unknown as Design,
  new Works(-45, -29, -41, -26, 'finishing'),
  [-41, -26],
)

describe("Caesar's forum going up", () => {
  it('is drawn in each of its years, in no more than a great site takes', () => {
    for (let y = -53; y <= -46; y++) {
      const n = works.get(y)!.length / 3
      expect(n).toBeGreaterThan(4000)
      expect(n).toBeLessThan(120000)
    }
  })

  it('keeps the hill where the temple is to stand, until the temple takes it over', () => {
    for (let y = -53; y <= -48; y++)
      expect(top(works.get(y)!, -16, 16, -92, -72)).toBeCloseTo(4.1, 0)
    expect(top(works.get(-47)!, -16, 16, -92, -72)).toBeLessThan(0)
  })

  it("puts up Octavian's front further out, by the year before the last", () => {
    expect(top(later.get(-41)!, -30, 30, 60, 72)).toBeLessThan(1)
    expect(top(later.get(-30)!, -30, 30, 60, 72)).toBeGreaterThan(14)
  })
})

describe('the temple of Venus Genetrix going up', () => {
  it('has its platform cast in 48 and its walls and columns up in 47', () => {
    const t = drawn(TEMPLE, new Works(-47, -46, -47, -46), [-47, -46])
    expect(top(t.get(-47)!, -8, 8, -17, -10)).toBeLessThan(6)
    expect(top(t.get(-46)!, -15, 15, -17.5, -10)).toBeGreaterThan(17)
  })

  it('stands whole and only once while it is being finished', () => {
    const plain = drawn(TEMPLE, null, [-40, -40]).get(-40)!.length
    const t = drawn(TEMPLE, new Works(-45, -43, -45, -26, 'finishing'), [-45, -26])
    expect(t.get(-40)!.length).toBe(plain)
    expect(t.get(-44)!.length).toBeGreaterThan(plain)
  })
})
