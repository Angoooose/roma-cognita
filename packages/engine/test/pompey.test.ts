import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Frame } from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'
import { pompeyCuria, pompeyPortico, pompeyTheatre } from '../src/rome/pompey.ts'
import { Works } from '../src/rome/works.ts'

const YEARS = [-58, -57, -56, -55]

/** Every corner a builder draws, by the year it is drawn for. */
function drawn(build: (F: Frame) => void) {
  const by = new Map<number, number[][]>()
  const b = new Builder(0, 0)
  b.face = new THREE.Color('white')
  b.shade = b.face
  b.works = new Works(-58, -55, -58, -55)
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    for (let y = b.dates[0]; y <= b.dates[1]; y++)
      (by.get(y) ?? by.set(y, []).get(y)!).push(t[0], t[1], t[2])
    tri(...t)
  }
  build(new Frame(b, 0, 0, 0, 18.5))
  return by
}

const theatre = drawn((F) =>
  pompeyTheatre(
    F,
    {
      radius: 78.5,
      orchestra: 21,
      h: 35,
      storeys: [
        { h: 12.4, order: 'doric', open: true },
        { h: 11.3, order: 'ionic', open: true },
        { h: 11.3, order: 'corinthian', open: true },
      ],
      scaena: 10,
      stage: 95,
      temple: { size: [20, 24], behind: 8, down: 7, column: 12 },
    },
    157,
    96,
  ),
)
const portico = drawn((F) =>
  pompeyPortico(
    F,
    {
      depth: 9,
      h: 7.5,
      order: 'ionic',
      shops: { depth: 7 },
      door: 9,
      beds: { w: 24, walk: 9, end: 18, rows: 2, spacing: 8 },
    },
    153,
    200,
  ),
)
const curia = drawn((F) => pompeyCuria(F, { h: 14, podium: 1.2 }, 24, 27))

/** The height of what stands over a point of its plan, metres. */
function over(at: number[][], u: number, v: number) {
  let top = 0
  for (let i = 0; i < at.length; i += 3) {
    const [a, b, c] = [at[i], at[i + 1], at[i + 2]]
    const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if (Math.abs(d) < 1e-6) continue
    const p = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (v - c[1])) / d
    const q = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (v - c[1])) / d
    if (p >= 0 && q >= 0 && p + q <= 1)
      top = Math.max(top, p * a[2] + q * b[2] + (1 - p - q) * c[2])
  }
  return top
}

describe("Pompey's theatre, portico and senate house going up", () => {
  it('stands in every year from 59 to 56 BCE', () => {
    for (const by of [theatre, portico, curia]) {
      expect([...by.keys()].sort((a, b) => a - b)).toEqual(YEARS)
      for (const at of by.values()) expect(at.flat().every(Number.isFinite)).toBe(true)
    }
  })

  it('never loses height as it goes up', () => {
    // To within the depth of a footing. The stage building's front wall, the arcade north and south, the temple's walls, the
    // portico's north and east walls, and the senate house's back wall.
    for (const [by, u, v] of [
      [theatre, -30.1, 38.2],
      [theatre, -53.3, -21.4],
      [theatre, 53.3, -21.4],
      [theatre, 0.4, -55.6],
      [portico, 77, -40.3],
      [portico, -30.2, -100.4],
      [curia, 0.3, -13],
    ] as const) {
      const h = YEARS.map((y) => over(by.get(y)!, u, v))
      for (let i = 1; i < h.length; i++)
        expect(h[i], `${1 - YEARS[i]} BCE at ${u}, ${v}`).toBeGreaterThan(h[i - 1] - 0.5)
      expect(h[3], `56 BCE at ${u}, ${v}`).toBeGreaterThan(h[0] + 5)
    }
  })

  it('keeps to its budget of triangles in every year', () => {
    for (const [by, most] of [
      [theatre, 56000],
      [portico, 30000],
      [curia, 4000],
    ] as const)
      for (const y of YEARS)
        expect(by.get(y)!.length / 3, `${1 - y} BCE`).toBeLessThan(most)
  })
})
