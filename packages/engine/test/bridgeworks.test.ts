import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { grown } from '../src/rome/bridgeworks.ts'
import { Builder, type Pt } from '../src/rome/builder.ts'
import { buildDesign, type Design } from '../src/rome/monuments.ts'
import { Works } from '../src/rome/works.ts'

const WATER = 2
/** A deck level over the water and down to its banks. */
const deck = (half: number, top: number, foot: number) => ({
  from: -half,
  z: Array.from({ length: 2 * half + 1 }, (_, i) =>
    Math.min(top, foot + Math.min(i, 2 * half - i) * 0.22),
  ),
  ramps: [2 - half, half - 2],
})
const at = { model: 'bridge', centre: [0, 0], bearing: 0, drop: 0, water: WATER }
const BRIDGES = {
  fabricius: {
    ...at,
    ownWorks: 'pons-fabricius',
    size: [6.3, 62],
    spans: [25.93, 24.97],
    piers: [9.2],
    rise: 0.36,
    ring: 1.48,
    flood: 5.92,
    floodRing: 0.89,
    dressed: true,
    springs: [2.3, 2.3],
    deck: deck(48, 13.4, 6.9),
  },
  cestius: {
    ...at,
    ownWorks: 'pons-cestius',
    size: [8.2, 48],
    spans: [5.8, 23.65, 5.8],
    piers: [6, 6],
    rise: 0.3,
    dressed: true,
    springs: [4.35, 2.3, 4.35],
    deck: deck(35, 11, 7),
  },
  sublicius: {
    ...at,
    ownWorks: 'pons-sublicius',
    size: [6, 110],
    spans: Array(10).fill(11),
    piers: [],
    timber: true,
    deck: deck(73, 6.8, 3.8),
  },
}

const FOOTBRIDGE = {
  ...at,
  size: [3, 60],
  spans: Array(7).fill(8.1),
  piers: [],
  timber: true,
  footings: false,
  deck: deck(47, 6.9, 6.9),
}

/** Every corner a bridge draws: in its frame's year of works, or whole. */
function drawn(design: object, works: boolean) {
  const out: number[][] = []
  const b = new Builder(0, 0)
  b.face = new THREE.Color('white')
  b.shade = b.face
  b.works = works ? new Works(-61, -61, -61, -61) : null
  b.dates = [-61, -61, 1, 0]
  b.spansGround = true
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    if (b.dates[0] <= -61 && b.dates[1] >= -61)
      out.push(
        ...t
          .slice(0, 3)
          .map((p) => [
            (p as number[])[0],
            (p as number[])[1],
            (p as number[])[2] + (t[3] as number),
          ]),
      )
    tri(...t)
  }
  buildDesign(b, design as unknown as Design, 0)
  return out
}

describe('the bridges being built', () => {
  it('each is drawn, soundly and in no more than a building site takes', () => {
    for (const design of Object.values(BRIDGES)) {
      const pts = drawn(design, true)
      expect(pts.every((p) => p.every(Number.isFinite))).toBe(true)
      expect(pts.length / 3).toBeGreaterThan(1500)
      expect(pts.length / 3).toBeLessThan(30000)
    }
  })

  it('a footbridge runs on over its banks on its own piles', () => {
    const pts = drawn(FOOTBRIDGE, false)
    expect(pts.length / 3).toBeLessThan(3000)
    // Piles, down under the water's level, past both ends of its water.
    for (const s of [-1, 1])
      expect(pts.some((p) => s * p[1] > 8.1 * 3.5 + 6 && p[2] < WATER)).toBe(true)
    expect(Math.max(...pts.map((p) => Math.abs(p[0])))).toBeLessThan(2.6)
  })

  it('a dam goes round a pier at an even distance', () => {
    const ring: Pt[] = [
      [-4, -3],
      [0, -9],
      [4, -3],
      [4, 3],
      [0, 9],
      [-4, 3],
    ]
    for (const r of [ring, [...ring].reverse()]) {
      const out = grown(r, 2)
      expect(Math.max(...out.map((p) => p[0]))).toBeCloseTo(6)
      expect(Math.max(...out.map((p) => p[1]))).toBeGreaterThan(11)
    }
  })
})
