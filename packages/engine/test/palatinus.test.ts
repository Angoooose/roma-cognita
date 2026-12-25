import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { buildDesign, type Design } from '../src/rome/monuments.ts'
import { Works } from '../src/rome/works.ts'

const TEMPLE = {
  model: 'temple',
  ownWorks: 'apollo-palatinus',
  extent: [25.4, 44.2],
  offset: [0, -15],
  plan: 'pseudoperipteral',
  front: 6,
  porch: 3,
  porchGap: 3.92,
  margin: 2.32,
  middle: 4.28,
  brow: 1.4,
  order: 'corinthian',
  column: 14.8,
  diameter: 1.52,
  podium: 3.5,
  stairs: 'front',
  flight: 5.2,
  stairWidth: 0.8,
  forecourt: {
    w: 70,
    l: 30,
    h: 7.5,
    order: 'doric',
    colour: '#D9C38A',
    wall: '#E2D6BE',
    raised: true,
  },
  centre: [0, 0],
  size: [70, 74.2],
  bearing: 0,
  drop: 4.9,
} as unknown as Design

/** Every corner it draws, by the year it is drawn for; and its columns, by theirs. */
function drawn(works: Works | null, years: [number, number]) {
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
  buildDesign(b, TEMPLE, 0)
  return by
}

/** The highest thing drawn in a box of its plan, its front towards +y. */
const top = (at: number[][], u0: number, u1: number, v0: number, v1: number) =>
  at.reduce(
    (z, p) =>
      p[0] >= u0 && p[0] <= u1 && p[1] >= v0 && p[1] <= v1 ? Math.max(z, p[2]) : z,
    -Infinity,
  )

const works = drawn(new Works(-34, -28, -34, -26), [-34, -26])
/** Its back wall, clear of its scaffold, crane and corner statues. */
const wall = (y: number) => top(works.get(y)!, -7, 7, -34.95, -33.9)

describe("Apollo's temple on the Palatine going up", () => {
  it('is drawn in each of its years, in no more than a great site takes', () => {
    for (let y = -34; y <= -28; y++) {
      const n = works.get(y)!.length / 3
      expect(n).toBeGreaterThan(1500)
      expect(n).toBeLessThan(90000)
    }
  })

  it('never goes down from one year to the next, and is whole after them', () => {
    for (let y = -33; y <= -28; y++) expect(wall(y)).toBeGreaterThanOrEqual(wall(y - 1))
    expect(wall(-32)).toBeLessThan(5.5)
    expect(works.get(-27)!.length).toBe(drawn(null, [-27, -27]).get(-27)!.length)
  })

  it('keeps its columns in place from the works to the finished temple', () => {
    // A corner of each base, on the podium's floor: the front row and the next two.
    const foot = (y: number, u: number, v: number) =>
      works
        .get(y)!
        .some(
          (p) =>
            Math.hypot(p[0] - u + 0.988, p[1] - v + 0.988) < 0.02 &&
            Math.abs(p[2] - 3.5) < 0.01,
        )
    for (const v of [0.5, -3.42, -7.34])
      for (const u of [-10.38, 10.38])
        for (const y of [-30, -29, -28, -27])
          expect(foot(y, u, v), `${y} ${u} ${v}`).toBe(true)
  })
})
