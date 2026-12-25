import { describe, expect, it } from 'vitest'
import {
  bench,
  type Cells,
  chain,
  type Held,
  HOLD,
  type Pt,
  slide,
  TALUS,
  trim,
} from '../src/rome/relief.ts'
import { DESIGNS } from '../src/rome/designs.ts'
import { MENDS } from '../src/rome/mends.ts'

const g: Cells = { x0: 0, y1: 120, texel: 4, width: 30, height: 30 }
const box = [0, 0, 120, 120]
const field = (f: (x: number, y: number) => number) =>
  Float32Array.from({ length: 900 }, (_, k) =>
    f(((k % 30) + 0.5) * 4, 120 - (Math.floor(k / 30) + 0.5) * 4),
  )
const steepest = (z: Float32Array) => {
  let s = 0
  for (let r = 0; r < 30; r++)
    for (let c = 0; c < 29; c++)
      s = Math.max(s, Math.abs(z[r * 30 + c + 1] - z[r * 30 + c]) / 4)
  return s
}

describe('earth between the buildings', () => {
  it('slides until no bank is steeper than earth lies, and keeps its volume', () => {
    const z = field((x) => (x < 60 ? 0 : 10))
    const all = z.reduce((a, b) => a + b, 0)
    slide(z, g, new Uint8Array(900), [], box)
    expect(steepest(z)).toBeLessThan(TALUS + 0.02)
    expect(z.reduce((a, b) => a + b, 0)).toBeCloseTo(all, -1)
  })
  it('stays where a wall holds it, and never climbs a building over lower ground', () => {
    const z = field((x) => (x < 60 ? 0 : 10))
    const walled = Float32Array.from(z)
    const wall: Pt[] = [
      [60, -10],
      [60, 130],
    ]
    slide(walled, g, new Uint8Array(900), [wall], box)
    expect([...walled]).toEqual([...z])
    const hold = Uint8Array.from(field((x) => (x < 60 ? HOLD.free : HOLD.built)))
    const built = Float32Array.from(z)
    slide(built, g, hold, [], box)
    expect([...built]).toEqual([...z])
  })
  it('lays a street level across its slope and leaves its climb', () => {
    const z = field((x, y) => x * 0.3 + y * 0.05)
    const pts: Pt[] = [
      [60, 0],
      [60, 120],
    ]
    bench(z, g, new Uint8Array(900), [{ pts, half: 3.5 }])
    const at = (c: number, r: number) => z[r * 30 + c]
    expect(Math.abs(at(15, 15) - at(14, 15))).toBeLessThan(0.05)
    expect(at(14, 5) - at(14, 25)).toBeCloseTo(4, 0)
    expect(at(25, 15)).toBeCloseTo(102 * 0.3 + 58 * 0.05, 3)
  })
})

describe('a lane', () => {
  const lane: Pt[] = [
    [0, 0],
    [40, 0],
    [100, 0],
  ]
  it('is cut back to what it serves at either end, and no further', () => {
    const cut = trim(lane, ([x]) => (x >= 20 && x < 24) || (x > 60 && x <= 70))
    expect(cut[0][0]).toBeCloseTo(20, 6)
    expect(cut[cut.length - 1][0]).toBeCloseTo(70, 6)
    expect(trim(lane, () => true)).toEqual(lane)
  })
  it('goes where it serves nothing', () => {
    expect(trim(lane, () => false)).toEqual([])
  })
})

describe('retaining walls', () => {
  // Round a square of 24 m, a point every 3 m.
  const round = (high: (p: Pt) => number): Held[] =>
    Array.from({ length: 32 }, (_, i) => {
      const [side, s] = [Math.floor(i / 8), (i % 8) * 3]
      const at: Pt = [
        [s, 0],
        [24, s],
        [24 - s, 24],
        [0, 24 - s],
      ][side] as Pt
      return { at, back: at, high: high(at) }
    })
  it('run unbroken round a corner and over the start of the outline', () => {
    const walls = chain(round(([x, y]) => (x < 15 && y < 15 ? 4 : 0)))
    expect(walls).toHaveLength(1)
    expect(walls[0].some(([x, y]) => x === 0 && y === 0)).toBe(true)
  })
  it('hold all the ground behind them, with no jump in their tops', () => {
    const line = round(([x, y]) => (y === 0 ? 2 + (x % 6) / 3 : 0))
    const [wall] = chain(line)
    for (const [x, y, top] of wall) {
      const h = line.find((l) => l.at[0] === x && l.at[1] === y)!
      expect(top).toBeGreaterThan(h.high)
    }
    const inner = wall.slice(1, -1).map((p) => p[2])
    for (let i = 1; i < inner.length; i++)
      expect(Math.abs(inner[i] - inner[i - 1])).toBeLessThan(1)
  })
  it('are not raised for a stub or a low bank', () => {
    expect(chain(round(([x, y]) => (x === 12 && y === 0 ? 5 : 0)))).toEqual([])
    expect(chain(round(() => 1.5)).length).toBe(0)
  })
})

describe('places set by hand', () => {
  it('name a site that is designed, each once', () => {
    for (const m of MENDS) expect(Object.keys(DESIGNS)).toContain(m.site)
    const keys = MENDS.map((m) => `${m.site} ${m.near?.at ?? ''}`)
    expect(new Set(keys).size).toBe(keys.length)
  })
})
