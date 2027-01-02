import { describe, expect, it } from 'vitest'
import { type Area, cutTile, leftOf, owners, packed, unpacked } from '../src/rome/baked.ts'
import type { Mesh } from '../src/rome/builder.ts'
import type { BuiltModel } from '../src/rome/buildModel.ts'
import { coarsen } from '../src/rome/lod.ts'
import { runIn, sortedInto } from '../src/rome/tiles.ts'

/** Upright triangles of 5 m along x, the odd ones standing only from 50 BCE. */
function row(n: number): Mesh {
  const v = n * 3
  const at = (f: (t: number, c: number) => number[]) =>
    Array.from({ length: v }, (_, i) => f(Math.floor(i / 3), i % 3)).flat()
  return {
    index: Uint32Array.from({ length: v }, (_, i) => i),
    attributes: {
      position: {
        array: new Float32Array(at((t, c) => [t * 40 + (c % 2) * 5, 10, c * 5])),
        itemSize: 3,
      },
      ground: { array: new Float32Array(v), itemSize: 1 },
      years: {
        array: new Float16Array(at((t) => [t % 2 ? -50 : -500, 500, 1, 0])),
        itemSize: 4,
      },
      normal: {
        array: new Int16Array(at(() => [0, 32767, 0])),
        itemSize: 3,
        normalized: true,
      },
      colour: { array: new Uint16Array(v * 4), itemSize: 4, normalized: true },
      skin: { array: new Float32Array(at((t) => [t, 0, 0, 0])), itemSize: 4 },
      part: { array: new Float16Array(at(() => [Infinity, 0])), itemSize: 2 },
    },
  }
}
const xs = ({
  index,
  attributes,
}: {
  index: ArrayLike<number>
  attributes: Mesh['attributes']
}) => Array.from(index, (v) => attributes.position.array[v * 3])

describe('the files of a district', () => {
  it('come back as they were', () => {
    const value = {
      name: 'a',
      none: null,
      list: [{ array: new Float32Array([1.5, -2, 1e6, 0, -0.1, 3]), itemSize: 3 }],
      half: new Float16Array([1, -1, Infinity, 0.5]),
      short: new Int16Array([-32768, 32767, 0]),
      words: new Uint32Array([4294967295, 0, 7]),
      signed: new Int32Array([-5, 2147483647, -2147483648]),
      long: new Float64Array([Math.PI, -1e300]),
      bytes: new Uint8Array([0, 255, 3]),
      empty: new Uint32Array(0),
    }
    expect(unpacked(packed(value))).toEqual(value)
  })

  it('and the mesh without it hold every triangle once between them', () => {
    const area: Area = { x0: 100, y0: 0, x1: 300, y1: 100 }
    const starts = Uint32Array.of(0, 6, 15)
    const left = leftOf(row(12), starts, area)
    expect(new Set(xs(left).map((x) => Math.floor(x / 40)))).toEqual(
      new Set([0, 1, 2, 8, 9, 10, 11]),
    )
    // Of two known buildings, of two triangles and three, the second has lost two.
    expect([...starts]).toEqual([0, 6, 9])
    expect(left.attributes.position.array.length).toBe(left.index.length * 3)
  })

  it('keep each tile’s years, levels and known buildings', () => {
    const mesh = row(12)
    const shapes = {
      ids: ['a', 'b'],
      index: mesh.index.slice(0, 15),
      starts: Uint32Array.of(0, 6, 15),
      boxes: new Float32Array(0),
      first: new Uint32Array(3),
    }
    const { tiles } = sortedInto(mesh, 150)
    mesh.index = coarsen(mesh, tiles)
    const model = { mesh, shapes, tiles } as unknown as BuiltModel
    const cut = tiles.map((t) => cutTile(model, t, owners(model)))
    expect(cut.reduce((n, levels) => n + levels[0].mesh.index.length, 0)).toBe(36)
    tiles.forEach((tile, i) =>
      [tile, ...tile.coarser!].forEach((t, l) => {
        const { mesh: own, starts, passing } = cut[i][l]
        for (const year of [-100, -40]) {
          const [a, n] = runIn(t, year)
          const [b, m] = runIn({ ...t, starts, passing }, year)
          expect(m).toBe(n)
          expect(xs({ ...own, index: own.index.subarray(b, b + m) })).toEqual(
            xs({ ...mesh, index: mesh.index.subarray(a, a + n) }),
          )
        }
      }),
    )
    const { own, mesh: first } = cut[0][0]
    expect(own.ids).toEqual(['a', 'b'])
    expect(xs({ ...first, index: own.index.subarray(0, own.starts[1]) })).toEqual(
      expect.arrayContaining([0, 40]),
    )
  })
})
