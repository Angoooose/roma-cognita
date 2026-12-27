import { describe, expect, it } from 'vitest'
import { basinBank, digBasin, endedAt, outside } from '../src/rome/dug.ts'

const g = { x0: 0, y1: 200, width: 50, height: 50, texel: 4 }
const site = {
  id: 'pool',
  years: [-24, 14] as [number, number],
  centre: [100, 100] as [number, number],
  size: [60, 40] as [number, number],
  axis: [0, 1] as [number, number],
  level: 15,
  basin: { depth: 1.5, quay: 1, walk: 8 },
}

/** The new height at a plane point, metres; 0 where it is as it was. */
const read = (c: ReturnType<typeof digBasin>, x: number, y: number) =>
  c.cm[
    (Math.floor((g.y1 - y) / g.texel) - c.row) * c.width + Math.floor(x / g.texel) - c.col
  ] / 100

describe('digBasin', () => {
  const ground = new Float32Array(2500).fill(17)
  const dug = digBasin(g, ground, site, () => false)

  it('digs its floor, brings the ground up under its quay, and eases back to what it was', () => {
    expect(read(dug, 100, 100)).toBeCloseTo(13.5)
    // Past the wall's foot (30 m out) the quay hides the slope back up.
    expect(read(dug, 138, 100)).toBeGreaterThan(15)
    expect(read(dug, 138, 100)).toBeLessThan(16)
    expect(read(dug, 154, 100)).toBeGreaterThan(16.5)
    expect(read(dug, 162, 100)).toBe(0)
  })

  it("leaves a neighbour's ground alone", () => {
    const kept = digBasin(g, ground, site, ([x]) => x > 136)
    expect(read(kept, 138, 100)).toBe(0)
    expect(read(kept, 100, 100)).toBeCloseTo(13.5)
  })
})

it('basinBank climbs or falls at its own slope to the old ground', () => {
  const basin = { depth: 1.5, quay: 1, walk: 8, bank: 0.25 }
  const at = (d: number, was: number) => basinBank(basin, 15, 8 + d, was)
  for (const was of [21, 13.5]) {
    const rise = (d: number) => Math.abs((at(d, was) ?? was) - (at(0, was) as number))
    for (let d = 0; d < 40; d++) {
      expect(rise(d + 1)).toBeGreaterThanOrEqual(rise(d))
      expect(rise(d + 1) - rise(d)).toBeLessThan(0.4)
    }
    expect(at(60, was)).toBeUndefined()
  }
  // The higher the old ground, the wider the bank.
  expect(at(15, 16.5)).toBeUndefined()
  expect(at(15, 21)).toBeDefined()
})

it('outside measures from a turned rectangle', () => {
  expect(outside([100, 100], [100, 100], [60, 40], [0, 1])).toBe(-20)
  expect(outside([140, 100], [100, 100], [60, 40], [0, 1])).toBe(10)
  // Its depth along x.
  expect(outside([140, 100], [100, 100], [60, 40], [1, 0])).toBe(20)
})

it('endedAt ends only the part of a line on the ground, joined to the rest', () => {
  const line = { pts: [0, 1, 2, 3, 4], years: [-132, 14] as [number, number] }
  expect(endedAt(line, (p: number) => p >= 3, -24)).toEqual([
    { pts: [0, 1, 2], years: [-132, 14] },
    { pts: [2, 3, 4], years: [-132, -25] },
  ])
  expect(endedAt(line, () => false, -24)).toEqual([line])
})
