import { expect, it } from 'vitest'
import type { Place } from '@roma-cognita/schema'
import { projection } from '@roma-cognita/world'
import {
  COURSES,
  cutGround,
  layRibbons,
  parkTrees,
  setLevels,
  toRibbons,
  wetness,
  wetPlants,
} from '../src/rome/campus.ts'
import { TREE, type RecordedGround } from '../src/rome/fields.ts'

type Pt = [number, number]
const record = (from: number, to: number) =>
  ({ from: { year: from }, to: { year: to } }) as unknown as Place
const places = new Map([
  ['petronia-amnis', record(-132, -26)],
  ['aqua-sallustiana', record(-132, -26)],
  ['palus-caprae', record(-132, -26)],
  [
    'euripus',
    {
      ...record(-20, 14),
      condition: [
        { value: 'under construction', from: { year: -20 }, to: { year: -19 } },
        { value: 'standing', from: { year: -18 }, to: { year: 14 } },
      ],
    } as unknown as Place,
  ],
  ['silvae-mausolei-augusti', record(-27, -26)],
  ['ara-pacis', record(-12, 14)],
  ['obeliscus-campi-martii', record(-11, 14)],
  ['pons-agrippae', record(-21, 14)],
  ['naumachia-augusti', record(-4, 14)],
  ['porticus-vipsania', record(-9, 14)],
  ['horti-agrippae', record(-21, 14)],
  ['nemus-agrippae', record(-18, 14)],
  ['pantheon', record(-27, 14)],
])
const far = () => 1e6
const ribbons = layRibbons(places, far, far)
const stream = ribbons.find((r) => r.kind === 'stream')!

it('keeps each course near the points it is drawn through, in even steps', () => {
  ribbons.forEach((r, k) => {
    for (const { at } of COURSES[k].points) {
      const [x, y] = projection.forward(...at)
      expect(Math.min(...r.pts.map((q) => Math.hypot(q[0] - x, q[1] - y)))).toBeLessThan(14)
    }
    for (let i = 1; i < r.pts.length; i++)
      expect(
        Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]),
      ).toBeLessThan(6)
  })
})

it('takes the years of its record, and leaves out a course with none', () => {
  expect(stream.years).toEqual([-132, -26])
  expect(ribbons.filter((r) => r.kind === 'walk').map((r) => r.years[0])).toEqual([
    // Two by Agrippa's gardens and two through his grove, once the lake is full; then the
    // altar's way, laid in the last year of its works, and the portico's once it stands.
    -18, -18, -18, -18, -9, -3, -27, -27,
  ])
  expect(() => layRibbons(new Map(), far, far)).toThrow('petronia-amnis')
})

it('fills a walled canal once it stands, to one width, and keeps when it was begun', () => {
  const canal = ribbons.find((r) => r.id === 'euripus')!
  expect(canal.years).toEqual([-18, 14])
  expect(canal.walled).toEqual({ from: -20 })
  expect(new Set(canal.pts.map((q) => q[3])).size).toBe(1)
})

it('comes in at the hill, and breaks under a paved road and short of the river', () => {
  expect(stream.pts[0][2]).toBe(0)
  expect(Math.max(...stream.pts.map((q) => q[2]))).toBe(1)
  const [x] = stream.pts[140]
  const crossed = layRibbons(places, far, (p: Pt) => Math.abs(p[0] - x))[0]
  expect(crossed.pts[140][2]).toBe(0)
  expect(crossed.pts[200][2]).toBe(1)
  const drowned = layRibbons(places, () => -9, far)
  expect(drowned.every((r) => r.pts.every((q) => q[2] === 0))).toBe(true)
})

it('grows reeds in the marsh, by the streams and in the hollows, and none where nothing may stand', () => {
  const [cx, cy] = [stream.pts[0][0] + 5000, stream.pts[0][1]]
  const ring: Pt[] = [
    [cx, cy],
    [cx + 200, cy],
    [cx + 200, cy + 200],
    [cx, cy + 200],
    [cx, cy],
  ]
  const marsh = { kind: 'marsh', ring, years: [-132, -26] } as unknown as RecordedGround
  const reeds = wetPlants([marsh], ribbons, () => true)
  const toStream = toRibbons(ribbons, (r) => r.kind === 'stream' || r.kind === 'hollow')
  const inMarsh = reeds.filter((t) => t.x > cx && t.x < cx + 200)
  expect(inMarsh.length).toBeGreaterThan(200)
  expect(inMarsh.every((t) => t.kind === TREE.reeds)).toBe(true)
  for (const t of reeds)
    // From the middle of a wide pool, 4.5 m, to a willow set back from its bank, 5.2 m.
    if (!inMarsh.includes(t)) expect(toStream([t.x, t.y])).toBeLessThan(9.7)
  expect(wetPlants([marsh], ribbons, () => false)).toEqual([])
})

it("cuts each stream's bed under its water, which never runs uphill", () => {
  const laid = layRibbons(places, far, far)
  const land = (p: Pt) => 16 + Math.sin(p[0] / 40)
  setLevels(laid, land, 10)
  const q = laid[0].pts
  for (let i = 1; i < q.length; i++) expect(q[i][4]).toBeLessThanOrEqual(q[i - 1][4])
  expect(Math.min(...q.map((p) => p[4]))).toBeGreaterThan(10)
  // The ground sampled at the stream's own points and far off it.
  const spots: Pt[] = [...q.map((p): Pt => [p[0], p[1]]), [q[0][0] + 900, q[0][1] + 900]]
  const ground = Float32Array.from(spots, land)
  cutGround(ground, laid, (p, reach, at) =>
    spots.forEach((s, i) => {
      if (Math.hypot(s[0] - p[0], s[1] - p[1]) < reach) at(i, s)
    }),
  )
  q.forEach((p, i) => {
    if (p[2] === 1) expect(ground[i]).toBeLessThan(p[4] - 0.5)
  })
  expect(ground[spots.length - 1]).toBeCloseTo(land(spots[spots.length - 1]), 4)
})

it('lies wetter in the hollows than on a path', () => {
  const wet = wetness(ribbons, [])
  const mean = (kind: string) => {
    const pts = ribbons.filter((r) => r.kind === kind).flatMap((r) => r.pts)
    return pts.reduce((a, [x, y]) => a + wet([x, y]), 0) / pts.length
  }
  expect(mean('hollow')).toBeGreaterThan(mean('path') + 0.2)
})

it('thins the park southwards, off its paths and the ridden ring', () => {
  const ground = { kind: 'grove', years: [-27, 14] } as unknown as RecordedGround
  const trees = parkTrees(ground, ribbons, () => true)
  const y = (lat: number) => projection.forward(12.4765, lat)[1]
  const between = (a: number, b: number) =>
    trees.filter((t) => t.y > y(a) && t.y < y(b)).length
  expect(trees.length).toBeGreaterThan(60)
  expect(between(41.9055, 41.9068)).toBeGreaterThan(2 * between(41.9029, 41.9042))
  expect(trees.every((t) => t.years[0] === -27)).toBe(true)
  const toWay = toRibbons(ribbons, (r) => r.kind === 'path' || r.kind === 'walk')
  for (const t of trees) expect(toWay([t.x, t.y])).toBeGreaterThanOrEqual(6)
  expect(parkTrees(ground, ribbons, () => false)).toEqual([])
})
