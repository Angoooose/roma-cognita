import { describe, expect, it } from 'vitest'
import { Builder, C } from '../src/rome/builder.ts'
import { gridOver, shadeGrid, thinTops } from '../src/rome/occlusionGrid.ts'
import { mulberry32 } from '../src/rome/random.ts'

/** Sixty small houses and a few mouldings on each, packed after every one or not at all. */
function town(settling: boolean) {
  const b = new Builder(0, 0)
  const r = mulberry32(3)
  const marks: number[] = []
  for (let k = 0; k < 60; k++) {
    marks.push(b.mark())
    b.dates = [-133 + Math.floor(r() * 4) * 20, r() < 0.5 ? 14 : -40, 1, 0]
    const [x, y] = [r() * 90, r() * 90]
    for (const s of [6, 0.3, 0.3, 0.2]) {
      const [i, j] = [x + r(), y + r()]
      const h = r() * 9 - 1
      const ring = [
        [i, j, h],
        [i + s, j, h],
        [i + s, j + s, h],
        [i, j + s, h],
      ]
      b.quad(ring[0], ring[1], ring[2], ring[3], 12, C.house)
    }
    if (settling) b.settle(1)
  }
  return { b, marks }
}

/** Each corner's values, whichever vertex holds them. */
const corners = (b: Builder) => {
  const { index, attributes } = b.mesh()
  return Object.values(attributes).map(({ array, itemSize }) =>
    Array.from(index, (v) => Array.from(array.subarray(v * itemSize, (v + 1) * itemSize))),
  )
}

describe('packing the model as it is built', () => {
  it('makes the same mesh, its buildings starting at the same corners', () => {
    const [whole, packed] = [town(false), town(true)]
    expect(packed.marks).toEqual(whole.marks)
    expect(packed.b.mark()).toBe(whole.b.mark())
    expect(corners(packed.b)).toEqual(corners(whole.b))
  })

  it('does not let what is packed be changed', () => {
    const { b, marks } = town(true)
    expect(() => b.finish(marks[3], 0.5, false)).toThrow()
  })

  it('shades every year alike without the tops that add nothing', () => {
    const { runs, over } = town(true).b.allTops()
    const frame = gridOver(over)
    const all = new Float32Array(runs.flatMap((t) => Array.from(t)))
    const thin = thinTops(runs, frame)
    expect(thin.length).toBeLessThan(all.length)
    for (const year of [-133, -100, -60, 0, 14])
      expect(shadeGrid(thin, frame, year)).toEqual(shadeGrid(all, frame, year))
  })
})
