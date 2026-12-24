import { expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'
import { bargeLines, hullAt } from '../src/rome/harbour.ts'
import { LEVEL } from '../src/rome/evidence.ts'
import { buildDesign, type Design } from '../src/rome/monuments.ts'

// Node has it only from version 24; the years here are the same at full precision.
globalThis.Float16Array ??= Float32Array as unknown as Float16ArrayConstructor

const L = bargeLines(17.18)

it("draws a barge to the wreck's measure, closed at both ends", () => {
  const across = Array.from({ length: 41 }, (_, k) => hullAt(L, k / 20 - 1, 1)[0] * 2)
  expect(Math.max(...across)).toBeCloseTo(5.6, 1)
  expect(across[0]).toBeCloseTo(0)
  expect(across[40]).toBeCloseTo(0)
  expect(hullAt(L, 1, 1)[1] - hullAt(L, -1, 1)[1]).toBeCloseTo(17.18, 1)
})

it('widens a hull from the keel to the rail, and lifts its ends', () => {
  for (const t of [-0.8, -0.3, 0, 0.4, 0.8])
    for (let s = 0.1; s < 1; s += 0.1)
      expect(hullAt(L, t, s + 0.1)[0]).toBeGreaterThanOrEqual(hullAt(L, t, s)[0])
  expect(hullAt(L, 1, 1)[2]).toBeGreaterThan(hullAt(L, 0, 1)[2])
  expect(hullAt(L, -1, 1)[2]).toBeGreaterThan(hullAt(L, 0, 1)[2])
})

const design = (landing?: object): Design => ({
  model: 'quay',
  centre: [0, 0],
  size: [120, 30],
  bearing: 0,
  water: -3.5,
  landing,
})
const mesh = (d: Design) => {
  const b = new Builder(0, 0)
  b.level = LEVEL.known
  buildDesign(b, d, 0)
  return { b, m: b.mesh() }
}
const landing = {
  out: 6.5,
  over: 1.3,
  stairs: 3,
  berths: ['jars', 'ship', 'timber'],
  barge: 17.18,
  cranes: [
    { berth: 0, kind: 'legs' },
    { berth: 2, kind: 'post' },
  ],
  fence: true,
}

it('builds a quay with all that is at it, with no broken corner, and leaves the level as it was', () => {
  const { b, m } = mesh(design(landing))
  expect(b.level).toBe(LEVEL.known)
  for (const a of [m.attributes.position, m.attributes.normal])
    expect(Array.from(a.array).every(Number.isFinite)).toBe(true)
  // Within the budget of one monument: the boats and goods are many small things.
  expect(m.index.length / 3).toBeLessThan(150000)
  // Its boats lie off the ledge, and nothing is farther out than a barge outside another.
  const farthest = m.attributes.position.array.reduce(
    (most: number, y: number, i: number) => (i % 3 === 1 ? Math.max(most, y) : most),
    0,
  )
  expect(farthest).toBeGreaterThan(15 + 6.5 + 5)
  expect(farthest).toBeLessThan(15 + 6.5 + 16)
})

it('builds a plain embankment with nothing at it', () => {
  expect(mesh(design()).m.index.length / 3).toBeLessThan(60)
})
