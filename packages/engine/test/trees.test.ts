import { expect, it } from 'vitest'
import {
  footOf,
  IN_EARTH,
  inOpenEarth,
  TREE,
  TREE_FLOATS,
  tileTrees,
  treeForm,
  treeShape,
} from '../src/rome/trees.ts'

const form = (kind: number, x = 100, y = 200) => treeForm([x, y, 3, 20, kind, -133, -27])

it('gives a tree the same form in every phase of the ground it is in', () => {
  const a = form(TREE.mixed)
  const b = treeForm([100, 200, 3, 20, TREE.mixed, -60, -50])
  expect(b.slice(0, 12)).toEqual(a.slice(0, 12))
  expect(a).toHaveLength(TREE_FLOATS)
})

it('makes a pine a tall trunk under its crown, and a cypress taller than it is wide', () => {
  for (let i = 0; i < 40; i++) {
    const [, , , , , H, Z] = form(TREE.pine, i * 7.3, i * 3.1)
    expect(Z - H).toBeGreaterThan(2 * H)
    const [, , , , w, h] = form(TREE.cypress, i * 7.3, i * 3.1)
    expect(h).toBeGreaterThan(w)
  }
})

it('sorts trees into tiles, each in one, with the parts of a tile making it up', () => {
  const rows = Array.from({ length: 300 }, (_, i) =>
    form(TREE.olive, ((i * 379) % 2000) - 900, ((i * 211) % 1500) - 700),
  )
  const { data, tiles } = tileTrees(rows)
  expect(tiles.length).toBeGreaterThan(1)
  const xs = (d: ArrayLike<number>[]) =>
    d.map((r) => Math.round(r[0])).sort((a, b) => a - b)
  const out = Array.from({ length: 300 }, (_, i) =>
    data.subarray(i * TREE_FLOATS, (i + 1) * TREE_FLOATS),
  )
  expect(xs(out)).toEqual(xs(rows))
  let at = 0
  for (const t of tiles) {
    expect(t.start).toBe(at)
    for (const q of t.parts) {
      expect(q.start).toBe(at)
      at += q.count
    }
    expect(at).toBe(t.start + t.count)
  }
  expect(at).toBe(300)
})

it('builds each level of detail with fewer faces than the one closer in', () => {
  const n = ([0, 1, 2] as const).map((l) => {
    const s = treeShape(l)
    expect(Math.max(...s.index)).toBeLessThan(s.position.length / 3)
    expect(s.position.every(Number.isFinite)).toBe(true)
    return s.index.length / 3
  })
  expect(n[0]).toBeGreaterThan(n[1])
  expect(n[1]).toBeGreaterThan(n[2])
})

it('keeps to the eight vertex buffers WebGPU promises', () => {
  // Each attribute is a buffer of its own; a tree's own numbers are four a buffer.
  const { index: _, ...attributes } = treeShape(0)
  expect(Object.keys(attributes).length + TREE_FLOATS / 4).toBeLessThanOrEqual(8)
})

it('tells a tree of the open earth from one in a yard, and keeps which in its numbers', () => {
  const ring = [
    [-20, 0],
    [40, 0],
    [40, 10],
    [-20, 10],
  ]
  const years = [-80, -40]
  const earth = inOpenEarth(
    [
      { at: [30, 5], years: [-100, -60] },
      { at: [-15, 5], years: [-60, 0] },
      { at: [30, 12], years: [-100, 0] },
      { at: [30, 5], years: [-100, -81] },
    ],
    [{ ring, years }],
  )
  expect(earth).toEqual([false, false, true, true])
  for (const kind of [TREE.fruit, TREE.oak, TREE.pine]) {
    const flat = (up: number) => treeForm([1, 2, 3, 20, kind, -133, -27, 0, up])[14]
    expect(footOf(flat(IN_EARTH))).toBeCloseTo(IN_EARTH)
    expect(footOf(flat(0))).toBe(0)
    expect(footOf(flat(0.4))).toBeCloseTo(0.4)
  }
})
