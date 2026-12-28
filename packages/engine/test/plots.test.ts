import { expect, it } from 'vitest'
import { IN_EARTH, TREE } from '../src/rome/trees.ts'
import { Builder, IN_FIELD, ON_EARTH, SKIN } from '../src/rome/builder.ts'
import { BOUND, boundary, field, plot, USE } from '../src/rome/plots.ts'
import { StreetBuilder } from '../src/rome/street.ts'

// Node before 24 has none; only its precision differs.
;(globalThis as { Float16Array?: unknown }).Float16Array ??= Float32Array

it('marks a plot’s ground as lying on the open earth, its use still told', () => {
  for (const use of [
    USE.beds,
    USE.vegetables,
    USE.vines,
    USE.orchard,
    USE.work,
    USE.rough,
  ]) {
    const b = new Builder(0, 0)
    const pts = [0, 0, 20, 9, 0, 21, 0, 12, 20, 9, 12, 21]
    plot(b, new StreetBuilder(0, 0), { use, years: [-133, 13], tone: 0.4, across: 2, pts })
    const { skin } = b.mesh().attributes
    expect(skin.array.length).toBeGreaterThan(0)
    for (let i = 0; i < skin.array.length; i += 4) {
      const look = skin.array[i] + 1e-3
      expect(Math.floor(look / 10)).toBe(SKIN.beds)
      expect(look % 1).toBeGreaterThan(IN_FIELD - 0.25)
      // As the shader reads it (ModelLayer `bedsPaint`).
      expect(Math.floor(look - SKIN.beds * 10)).toBe(use - USE.beds)
    }
  }
})

it('lays a holding’s plot of any shape whole, its rows measured from its own corner', () => {
  const b = new Builder(0, 0)
  // An L of 300 m², in two pieces, one of them wound the other way.
  field(b, new StreetBuilder(0, 0), {
    use: USE.vegetables,
    years: [-133, -50],
    tone: 0.3,
    angle: 0,
    from: [100, 200],
    ring: [0, 0, 20, 0, 20, 10, 10, 10, 10, 20, 0, 20],
    ground: [
      [0, 0, 5, 20, 0, 5, 20, 10, 6, 0, 10, 6],
      [0, 10, 6, 0, 20, 7, 10, 20, 7, 10, 10, 6],
    ],
  })
  const { attributes, index } = b.mesh()
  const { skin, position } = attributes
  let area = 0
  for (let i = 0; i < index.length; i += 3) {
    const [p, q, r] = [0, 1, 2].map((k) => index[i + k] * 3)
    const at = (v: number, k: number) => Number(position.array[v + k])
    area +=
      Math.abs(
        (at(q, 0) - at(p, 0)) * (at(r, 1) - at(p, 1)) -
          (at(r, 0) - at(p, 0)) * (at(q, 1) - at(p, 1)),
      ) / 2
  }
  expect(area).toBeCloseTo(300, 0)
  for (let i = 0; i < skin.array.length; i += 4) {
    const [look, u, v, size] = skin.array.slice(i, i + 4)
    expect(Math.floor(look - SKIN.beds * 10 + 1e-3)).toBe(USE.vegetables - USE.beds)
    // Never near an edge as it is painted, so that no path is drawn round it.
    expect(Math.min(u, v)).toBeGreaterThan(5)
    expect(Math.floor(size) / 10 - u).toBeGreaterThan(5)
    expect((size - Math.floor(size)) * 100 - v).toBeGreaterThan(5)
  }
})

it('stands each kind of boundary on the open earth, till a house takes its ground', () => {
  for (const kind of Object.values(BOUND)) {
    const b = new Builder(0, 0)
    const street = new StreetBuilder(0, 0)
    boundary(b, street, { kind, to: -50, pts: [0, 0, 10, 12, 0, 10.5, 24, 3, 11] })
    if (kind === BOUND.fence) {
      expect(street.done().boxes.length).toBeGreaterThan(0)
      continue
    }
    if (kind === BOUND.hedge) {
      // Bushes close enough to make a row, planted in the earth.
      expect(b.trees.length).toBeGreaterThan(14)
      for (const [, y, , , of, , to, , up] of b.trees) {
        expect(of).toBe(TREE.shrub)
        expect(Math.abs(y)).toBeLessThan(3.5)
        expect(to).toBe(-50)
        expect(up).toBe(IN_EARTH)
      }
      continue
    }
    const { skin, years } = b.mesh().attributes
    for (let i = 0; i < skin.array.length; i += 4) expect(skin.array[i]).toBe(ON_EARTH)
    expect(years.array[1]).toBe(-50)
  }
})
