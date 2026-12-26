import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { raise } from '../src/rome/buildModel.ts'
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
  ways: [
    [-14, 2, 3.2],
    [0, 6, 6],
    [14, 2, 3.2],
  ],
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

const POMPEIANA = {
  ...PLACED,
  model: 'curia',
  ownWorks: 'pompey-curia',
  h: 14,
  podium: 1.2,
  ashlar: true,
  size: [24, 27],
} as unknown as Design

const CERES = {
  ...PLACED,
  model: 'temple',
  ownWorks: 'aedes-cereris',
  plan: 'prostyle',
  stairs: 'front',
  front: 4,
  porch: 2,
  podium: 3,
  order: 'tuscan',
  column: 8,
  cellae: 3,
  size: [20, 24],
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

describe('the burnt temple of Ceres', () => {
  const at = drawn(null, [-30, -26], (b) => expect(ownRuin(b, CERES, 0)).toBe(true))

  it('is the same ruin in every year, all of it in numbers', () => {
    for (let y = -30; y <= -26; y++) {
      expect(at.get(y)!.length).toBe(at.get(-30)!.length)
      expect(at.get(y)!.every((p) => p.slice(0, 3).every(Number.isFinite))).toBe(true)
    }
  })

  it('has columns still at their height, and its rooms open to the sky', () => {
    const top = Math.max(...at.get(-30)!.map((p) => p[2]))
    expect(top).toBeGreaterThan(10.9)
    expect(top).toBeLessThan(11.5)
    // Clear of the walls, nothing in the middle room is higher than its fallen beam.
    const room = at.get(-30)!.filter(([x, y]) => Math.abs(x) < 2.6 && y > -10 && y < -1)
    expect(Math.max(...room.map((p) => p[2]))).toBeLessThan(8)
  })

  it('keeps to its own ground, clear of the houses round it', () => {
    for (const [x, y] of at.get(-30)!) {
      expect(Math.abs(x)).toBeLessThan(10.6)
      expect(Math.abs(y)).toBeLessThan(12.6)
    }
  })
})

describe('Pompey’s burnt senate house', () => {
  const ruin = (d: Design) =>
    drawn(null, [-43, -43], (b) => expect(ownRuin(b, d, 0)).toBe(true)).get(-43)!
  const at = ruin(POMPEIANA)

  it('stands to its cornice at one corner, and is open to the sky', () => {
    expect(at.every((p) => p.slice(0, 3).every(Number.isFinite))).toBe(true)
    expect(Math.max(...at.map((p) => p[2]))).toBeCloseTo(15.2, 1)
    const inside = at.filter(([x, y]) => Math.abs(x) < 8 && Math.abs(y) < 9)
    expect(Math.max(...inside.map((p) => p[2]))).toBeLessThan(10)
  })

  it('keeps to its own ground, clear of the temples beside it', () => {
    for (const [x, y] of at) {
      expect(Math.abs(x)).toBeLessThan(15)
      expect(Math.abs(y)).toBeLessThan(14.2)
    }
  })

  it('has its doorway filled once it is walled up', () => {
    const shut = ruin({ ...POMPEIANA, sealed: true } as Design)
    expect(shut.length).toBeGreaterThan(at.length)
  })
})

describe('a building with a ruin of its own', () => {
  it.each([
    { name: 'Ceres’s temple', design: CERES, from: -132, fire: [-30, -26], to: -26 },
    { name: 'the senate house', design: HOSTILIA, from: -79, fire: [-51, -51], to: -51 },
    { name: 'Pompey’s', design: POMPEIANA, from: -54, fire: [-43, -26], to: -26 },
    { name: 'one mended after it', design: CERES, from: -60, fire: [-50, -49], to: -40 },
  ])('$name stands whole but for its burnt years', ({ design, from, fire, to }) => {
    const [w0, w1] = fire
    const sp = { kind: 'burnt' as const, years: [w0, w1] as [number, number] }
    const m = { design, base: 0, spans: [sp] } as unknown as Parameters<typeof raise>[1]
    const got = drawn(null, [from, to], (b) => raise(b, m, from, from, to, sp))
    const whole = drawn(null, [from, from], (b) => buildDesign(b, design, 0)).get(from)!
    const ruin = drawn(null, [w0, w0], (b) => ownRuin(b, design, 0)).get(w0)!
    expect(whole.length).not.toBe(ruin.length)
    for (let y = from; y <= to; y++)
      expect(got.get(y)!.length, `year ${y}`).toBe(
        (y >= w0 && y <= w1 ? ruin : whole).length,
      )
  })
})

it('leaves the ways through the Saepta’s south wall open, going up and finished', () => {
  const years = drawn(new Works(-42, -39, -42, -39), [-42, -39], (b) =>
    buildDesign(b, SAEPTA, 0),
  )
  years.set(-30, drawn(null, [-30, -30], (b) => buildDesign(b, SAEPTA, 0)).get(-30)!)
  for (const y of [-41, -40, -39, -30]) {
    const tris = years.get(y)!
    /** Whether the wall stands across the line of sight through it at `x`, `z`. */
    const shut = (x: number, z: number) => {
      for (let i = 0; i < tris.length; i += 3) {
        const t = tris.slice(i, i + 3)
        if (t.some((p) => p[1] > -152 || p[1] < -154)) continue
        const side = t.map((p, k) => {
          const q = t[(k + 1) % 3]
          return (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0])
        })
        if (side.every((s) => s > 1e-6) || side.every((s) => s < -1e-6)) return true
      }
      return false
    }
    for (const x of [-14, 0.3, 14]) expect(shut(x, 1.7), `${y}: ${x}`).toBe(false)
    for (const x of [-7.3, 7.3, 30.2]) expect(shut(x, 1.7), `${y}: ${x}`).toBe(true)
  }
})
