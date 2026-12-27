import { expect, it } from 'vitest'
import { DOOR_CLEAR_M, frontBays } from '../src/rome/street.ts'
import { passingIn, runIn, tileIndex } from '../src/rome/tiles.ts'
import { EXAGGERATION } from '@roma-cognita/world'

it('sorts triangles into tiles, keeping each one whole and inside its tile’s box', () => {
  const position: number[] = []
  const years: number[] = []
  const N = 60
  for (let t = 0; t < N; t++) {
    const [x, y] = [((t * 379) % 1500) - 700, ((t * 211) % 1100) - 500]
    position.push(x, y, 0, x + 4, y, 3, x, y + 4, 6)
    // Always, going, coming, both, and never on the map.
    const [a, z] = [
      [-Infinity, Infinity],
      [-500, -120 + t],
      [-100 + t, 500],
      [-90, -90 + t],
      [-20, 0],
    ][t % 5]
    for (let c = 0; c < 3; c++) years.push(a, z, 1, 0)
  }
  const index = Uint32Array.from({ length: N * 3 }, (_, i) => i)
  const mesh = {
    attributes: {
      position: { array: Float32Array.from(position), itemSize: 3 },
      ground: { array: new Float32Array(N * 3).fill(20), itemSize: 1 },
      years: { array: Float32Array.from(years), itemSize: 4 },
      part: { array: new Float32Array(N * 6).fill(1e5), itemSize: 2 },
    },
    index,
  } as unknown as Parameters<typeof tileIndex>[0]
  const tiles = tileIndex(mesh)
  expect(tiles.length).toBeGreaterThan(1)
  expect(tiles.reduce((n, t) => n + t.count, 0)).toBe(N * 3)
  expect([...index].sort((a, b) => a - b)).toEqual([...Array(N * 3).keys()])
  for (const t of tiles)
    for (let i = t.start; i < t.start + t.count; i++) {
      if (i % 3 === 0)
        expect([index[i + 1], index[i + 2]]).toEqual([index[i] + 1, index[i] + 2])
      const at = [0, 1, 2].map(
        (a) => position[index[i] * 3 + a] + (a === 2 ? 20 * EXAGGERATION : 0),
      )
      at.forEach((v, a) => {
        expect(v).toBeGreaterThanOrEqual(t.min[a])
        expect(v).toBeLessThanOrEqual(t.max[a])
      })
    }
  // Every year's runs are within their tile and hold all of it that stands, once.
  for (let y = -132; y <= 14; y++)
    for (const t of tiles) {
      const runs = [runIn(t, y), ...passingIn(t, y)].filter(([, count]) => count > 0)
      for (const [start, count] of runs) {
        expect(start).toBeGreaterThanOrEqual(t.start)
        expect(start + count).toBeLessThanOrEqual(t.start + t.count)
      }
      for (let i = t.start; i < t.start + t.count; i++) {
        const v = index[i]
        const drawn = runs.filter(([start, count]) => i >= start && i < start + count)
        if (years[v * 4] <= y && years[v * 4 + 1] >= y) expect(drawn.length).toBe(1)
        else expect(drawn.length).toBeLessThanOrEqual(1)
      }
    }
})

it('gives every bay of a block of flats a shop or a stair door', () => {
  const { bay, shops, stair } = frontBays(0, 0.4, 30)
  const n = Math.round(30 / bay)
  expect([...shops, ...stair].sort((a, b) => a - b)).toEqual([...Array(n).keys()])
})

it("keeps a house's shops whole and clear of its door", () => {
  let some = 0
  for (let len = 12; len < 30; len += 0.7)
    for (const tone of [0.1, 0.4, 0.8]) {
      const { bay, shops } = frontBays(1, tone, len)
      for (const k of shops)
        expect(Math.abs((k + 0.5) * bay - len / 2) - bay / 2).toBeGreaterThan(DOOR_CLEAR_M)
      some += shops.length
    }
  expect(some).toBeGreaterThan(50)
})

it('skips long spans of expired work between active structures through 14 CE', () => {
  const passing = [
    { start: 0, end: 30, from: -40, to: 10 },
    { start: 30, end: 9000, from: -35, to: -27 },
    { start: 9000, end: 9090, from: -26, to: 13 },
  ]
  const tile = { passing } as Parameters<typeof passingIn>[0]
  expect(passingIn(tile, -27)).toEqual([[0, 9000]])
  expect(passingIn(tile, -26)).toEqual([
    [0, 30],
    [9000, 90],
  ])
  expect(passingIn(tile, 13)).toEqual([[9000, 90]])
  expect(passingIn(tile, 14)).toEqual([])
})
