import { describe, expect, it } from 'vitest'
import { DESIGNS } from '../../../pipeline/src/rome/designs.ts'
import { Frame } from '../src/rome/architecture.ts'
import { type Aqueduct, Builder } from '../src/rome/builder.ts'
import type { Ribbon } from '../src/rome/campus.ts'
import { diribitorium, diribitoriumWorks } from '../src/rome/diribitorium.ts'
import { canal } from '../src/rome/euripus.ts'
import { horti, hortiWorks } from '../src/rome/horti.ts'
import { pantheon, pantheonWorks } from '../src/rome/pantheon.ts'
import { thermae, thermaeWorks } from '../src/rome/thermae.ts'
import { castellum, virgoWorks } from '../src/rome/virgo.ts'
import { Works } from '../src/rome/works.ts'

/** Every corner drawn, by the year it is drawn for. */
function drawn(draw: (b: Builder) => void, works: Works | null = null) {
  const b = new Builder(0, 0)
  b.works = works
  b.dates = [14, 14, 1, 0]
  const by = new Map<number, number[][]>()
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    for (let y = b.dates[0]; y <= b.dates[1]; y++)
      (by.get(y) ?? by.set(y, []).get(y)!).push(t[0], t[1], t[2])
    tri(...t)
  }
  draw(b)
  return by
}
const top = (p: number[][]) => p.reduce((z, q) => Math.max(z, q[2]), -Infinity)
const years = (a: number, z: number) => Array.from({ length: z - a + 1 }, (_, i) => a + i)

const BUILT = {
  pantheon: { whole: pantheon, works: pantheonWorks, years: [-27, -25] },
  'thermae-agrippae': { whole: thermae, works: thermaeWorks, years: [-26, -25] },
  'horti-agrippae': { whole: horti, works: hortiWorks, years: [-21, -19] },
  diribitorium: { whole: diribitorium, works: diribitoriumWorks, years: [-19, -7] },
} as const

for (const [
  id,
  {
    whole,
    works,
    years: [a, z],
  },
] of Object.entries(BUILT))
  describe(id, () => {
    const d = DESIGNS[id] as never as { size: [number, number]; forecourt?: { l: number } }
    const args = (b: Builder) =>
      [new Frame(b, 0, 0, 0, 0), d as never, ...d.size, b.face, b.shade] as const
    const built = drawn((b) => whole(...args(b))).get(14)!
    const by = drawn((b) => works(...args(b)), new Works(a, z, a, z))

    it('is drawn in every year of its works, soundly and within its budget', () => {
      expect([...by.keys()].sort((p, q) => p - q)).toEqual(years(a, z))
      for (const [y, p] of [...by, [14, built] as const]) {
        expect(p.flat().every(Number.isFinite), `${y}`).toBe(true)
        expect(p.length / 3, `${y}`).toBeLessThan(90000)
        expect(p.length / 3, `${y}`).toBeGreaterThan(800)
      }
    })

    it('stands on its own ground, but for its yard', () => {
      const [w, l] = d.size
      // Measured first, and compared once: an `expect` for every corner takes seconds.
      const [side, back, front] = built.reduce(
        ([u, lo, hi], p) => [
          Math.max(u, Math.abs(p[0])),
          Math.min(lo, p[1]),
          Math.max(hi, p[1]),
        ],
        [0, Infinity, -Infinity],
      )
      expect(side).toBeLessThan(w / 2 + 3)
      expect(back).toBeGreaterThan(-l / 2 - 4)
      expect(front).toBeLessThan(l / 2 + 4 + (d.forecourt?.l ?? 0))
    })

    it('starts from its footings', () => {
      expect(top(by.get(a)!)).toBeLessThan(top(built) * 0.6)
    })
  })

it('leaves the Diribitorium without its roof until Agrippa is dead', () => {
  const d = DESIGNS.diribitorium as never as { size: [number, number]; h: number }
  const by = drawn(
    (b) =>
      diribitoriumWorks(new Frame(b, 0, 0, 0, 0), d as never, ...d.size, b.face, b.shade),
    new Works(-19, -7, -19, -7),
  )
  // The ground covered by what lies over its walls: tiles, since beams and ropes are thin.
  const roofed = (y: number) => {
    const p = by.get(y)!
    let area = 0
    for (let i = 0; i < p.length; i += 3) {
      const [a, b, c] = [p[i], p[i + 1], p[i + 2]]
      const flat =
        Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
      if (Math.max(a[2], b[2], c[2]) > d.h + 3 && flat > 8) area += flat
    }
    return area
  }
  // He died in 12 BCE.
  expect(roofed(-12)).toBe(0)
  expect(roofed(-11)).toBeLessThan(roofed(-7) / 4)
  expect(roofed(-9)).toBeGreaterThan(roofed(-11))
  expect(roofed(-7)).toBeGreaterThan(d.size[0] * d.size[1] * 0.6)
})

it('carries the Virgo a little farther each year, and ends it at its tank', () => {
  const pts = Array.from({ length: 60 }, (_, i) => [i * 5.65, 0, 17, 25])
  const aq = {
    id: 'aqua-virgo',
    size: { span: 3.15, pier: 2.5, width: 3.6, band: 1.1 },
    runs: [{ kind: 'arcade', pts }],
    channels: [],
  } as unknown as Aqueduct
  const by = drawn((b) => {
    virgoWorks(b, aq, [-21, -19])
    b.dates = [14, 14, 1, 0]
    castellum(b, aq)
  })
  // How far along the arches are closed: masonry between the piers, over their heads.
  const closed = (y: number) => by.get(y)!.filter((p) => p[2] > 7.9 && p[2] < 8.1).length
  expect(closed(-21)).toBeLessThan(closed(-20))
  expect(closed(-20)).toBeLessThan(closed(-19))
  const tank = by.get(14)!
  expect(Math.min(...tank.map((p) => p[0]))).toBeGreaterThan(pts[58][0])
})

it('walls the canal from the lake on, both sides, and all of it once it stands', () => {
  const pts = Array.from({ length: 120 }, (_, i) => [i * 2, 0, 1, 1.68, 10])
  const by = drawn((b) =>
    canal(b, { kind: 'stream', walled: { from: -20 }, years: [-18, 14], pts } as Ribbon),
  )
  const far = (y: number) =>
    Math.max(
      ...by
        .get(y)!
        .filter((p) => p[2] < 0)
        .map((p) => p[0]),
    )
  expect(far(-20)).toBeLessThan(far(-19))
  expect(far(-18)).toBe(238)
  const sides = by.get(-18)!.map((p) => p[1])
  expect(Math.min(...sides)).toBeLessThan(-1.6)
  expect(Math.max(...sides)).toBeGreaterThan(1.6)
})
