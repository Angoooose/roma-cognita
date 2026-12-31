import { expect, it } from 'vitest'
import { joined } from '../src/rome/builder.ts'
import { CELLS_M, coarsen, inOrder, laid, levelsOf } from '../src/rome/lod.ts'
import { passingIn, runIn, sortedInto, tileIndex } from '../src/rome/tiles.ts'

/** Upright boxes, `size` metres a side, two triangles a wall, each standing from year a to z. */
function boxes(list: { at: [number, number]; size: number; years: [number, number] }[]) {
  const [position, normal, years]: number[][] = [[], [], []]
  const index: number[] = []
  for (const { at, size, years: span } of list)
    for (const [nx, ny] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const v = position.length / 3
      for (const [along, up] of [
        [-1, 0],
        [1, 0],
        [1, 2],
        [-1, 2],
      ]) {
        position.push(
          at[0] + ((nx - ny * along) * size) / 2,
          at[1] + ((ny + nx * along) * size) / 2,
          (up * size) / 2,
        )
        normal.push(nx, ny, 0)
        years.push(...span, 1, 0)
      }
      index.push(v, v + 1, v + 2, v, v + 2, v + 3)
    }
  const n = position.length / 3
  return {
    attributes: {
      position: { array: Float32Array.from(position), itemSize: 3 },
      ground: { array: new Float32Array(n).fill(20), itemSize: 1 },
      normal: { array: Float32Array.from(normal), itemSize: 3 },
      years: { array: Float32Array.from(years), itemSize: 4 },
      skin: { array: new Float32Array(n * 4), itemSize: 4 },
      colour: { array: new Uint16Array(n * 4), itemSize: 4 },
      part: { array: new Float32Array(n * 2).fill(1e5), itemSize: 2 },
    },
    index: Uint32Array.from(index),
  } as unknown as Parameters<typeof tileIndex>[0]
}

const list = Array.from({ length: 80 }, (_, i) => ({
  at: [(i % 10) * 70 + 11, Math.floor(i / 10) * 70 + 13] as [number, number],
  size: i % 2 ? 0.1 : 12,
  years: [
    [-500, 500],
    [-90, -60],
    [-30, 500],
    [-500, -40],
  ][i % 4] as [number, number],
}))

it('leaves out what is smaller than a cell, and keeps what is larger whole', () => {
  const mesh = boxes(list)
  const whole = mesh.index.length
  const tiles = tileIndex(mesh)
  mesh.index = coarsen(mesh, tiles)
  for (let level = 0; level < CELLS_M.length; level++) {
    const left = tiles.reduce((n, t) => n + t.coarser![level].count, 0)
    expect(left).toBe(whole / 2)
  }
})

it('draws in each year only what stands in it, from every mesh', () => {
  const mesh = boxes(list)
  const tiles = tileIndex(mesh)
  mesh.index = coarsen(mesh, tiles)
  const at = (v: number) => mesh.attributes.years.array.slice(v * 4, v * 4 + 2)
  for (const year of [-120, -75, -50, -35, 0, 14])
    for (const t of tiles)
      for (const c of t.coarser!) {
        const runs = [runIn(c, year), ...passingIn(c, year)]
        for (let i = c.start; i < c.start + c.count; i += 3) {
          const [from, to] = at(mesh.index[i])
          const drawn = runs.filter(([s, n]) => i >= s && i < s + n).length
          if (from <= year && year <= to) expect(drawn).toBe(1)
        }
      }
})

it('moves the vertices about without changing any triangle', () => {
  const mesh = boxes(list)
  const own = mesh.index.slice()
  const tiles = tileIndex(mesh)
  mesh.index = coarsen(mesh, tiles)
  const corners = (index: Uint32Array) =>
    Array.from(index, (v) => [
      ...mesh.attributes.position.array.slice(v * 3, v * 3 + 3),
      ...mesh.attributes.years.array.slice(v * 4, v * 4 + 4),
    ])
  const before = [corners(mesh.index), corners(own)]
  inOrder(mesh, tiles, own)
  expect([corners(mesh.index), corners(own)]).toEqual(before)
})

it('paints no wall with a corner of its neighbour', () => {
  // Two rows of houses whose corners meet, each with a number and a colour of its own.
  const near = Array.from({ length: 40 }, (_, i) => ({
    at: [(i % 20) * 6.1, Math.floor(i / 20) * 6.1] as [number, number],
    size: 6,
    years: [-500, 500] as [number, number],
  }))
  const mesh = boxes(near)
  const { skin, colour } = mesh.attributes
  for (let v = 0; v < skin.array.length / 4; v++) {
    const house = Math.floor(v / 16)
    skin.array[v * 4] = 10 + (house % 9) / 10
    colour.array[v * 4] = house * 1600
  }
  const tiles = tileIndex(mesh)
  mesh.index = coarsen(mesh, tiles)
  for (const t of tiles)
    for (const c of t.coarser!)
      for (let i = c.start; i < c.start + c.count; i += 3) {
        const [a, b, d] = mesh.index.subarray(i, i + 3)
        for (const v of [b, d]) {
          expect(skin.array[v * 4]).toBe(skin.array[a * 4])
          expect(colour.array[v * 4]).toBe(colour.array[a * 4])
        }
      }
})

it('comes to the same built in parts as whole', () => {
  // Far enough apart that no corner of one part is near another's.
  const cuts = [list.slice(0, 30), list.slice(30, 40), list.slice(40)]
  const drawn = (mesh: ReturnType<typeof boxes>, tiles: ReturnType<typeof tileIndex>) =>
    [tiles, ...CELLS_M.map((_, l) => tiles.map((t) => t.coarser![l]))].map((level) =>
      level.map((t) => ({
        starts: Array.from(t.starts, (s) => s - t.start),
        passing: t.passing.map((p) => ({
          ...p,
          start: p.start - t.start,
          end: p.end - t.start,
        })),
        corners: Array.from(mesh.index.subarray(t.start, t.start + t.count), (v) => [
          ...mesh.attributes.position.array.slice(v * 3, v * 3 + 3),
        ]),
      })),
    )
  const whole = boxes(list)
  const wholeTiles = tileIndex(whole)
  whole.index = coarsen(whole, wholeTiles)

  const parts = cuts.map(boxes)
  const sized = parts.map((p) => ({
    levels: levelsOf(p),
    vertices: p.attributes.ground.array.length,
    triangles: p.index.length / 3,
  }))
  const mesh = joined(parts)
  const { tiles, place } = sortedInto(mesh)
  mesh.index = laid(mesh.index, tiles, sized, place)
  expect(drawn(mesh, tiles)).toEqual(drawn(whole, wholeTiles))
})
