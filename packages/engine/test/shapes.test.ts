import { expect, it } from 'vitest'
import type { Mesh } from '../src/rome/builder.ts'
import { breadth, pickable, shapesOf, striker } from '../src/rome/shapes.ts'
import { WHOLE_M } from '../src/rome/tiles.ts'

type Slab = { x0: number; x1: number; h: number; years: number[]; part?: number[] }

/** Flat roofs 10 m deep over ground 5 m up, each two triangles. */
function mesh(slabs: Slab[]): Mesh {
  const [position, ground, years, part, index] = [[], [], [], [], []] as number[][]
  slabs.forEach(({ x0, x1, h, years: y, part: p = [1e5, 1e5] }, k) => {
    position.push(x0, 0, h, x1, 0, h, x1, 10, h, x0, 10, h)
    for (let c = 0; c < 4; c++) {
      ground.push(5)
      years.push(y[0], y[1], y[2] ?? 1, y[3] ?? 0)
      part.push(...p)
    }
    index.push(...[0, 1, 2, 0, 2, 3].map((i) => k * 4 + i))
  })
  const of = (a: number[], itemSize: number) => ({ array: Float32Array.from(a), itemSize })
  return {
    attributes: {
      position: of(position, 3),
      ground: of(ground, 1),
      years: of(years, 4),
      part: of(part, 2),
    },
    index: Uint32Array.from(index),
  }
}

const city = mesh([
  { x0: 0, x1: 50, h: 3, years: [-140, -26] },
  { x0: 10, x1: 20, h: 12, years: [-137, -26] },
  { x0: 21, x1: 30, h: 12, years: [-60, -26, -60, -51], part: [2, 12] },
])
const ids = ['colonnade', 'temple', 'works']
const shapes = shapesOf(
  ids.map((id, k) => ({ id, from: k * 6, to: k * 6 + 6 })),
  city,
)
const strike = striker(shapes, city.attributes)
const down = (x: number, year: number, grow = 1) =>
  strike([x, 5, 100], [0, 0, -1], { year, grow, vex: 2 })

it('finds the nearest building a ray meets, a metre apart from the next', () => {
  expect(down(19.9, -100)).toEqual({ id: 'temple', away: 100 - (5 * 2 + 12) })
  expect(down(20.5, -100)?.id).toBe('colonnade')
  expect(down(60, -100)).toBeNull()
})

it('finds only what stands in the year, as high as the model has risen', () => {
  expect(down(15, -139)?.id).toBe('colonnade')
  expect(down(15, -100, 0.5)?.away).toBe(100 - (5 * 2 + 6))
})

it('looks over what works have not yet built', () => {
  expect(WHOLE_M).toBeGreaterThan(12)
  expect(down(25, -58)?.id).toBe('colonnade')
  expect(down(25, -51)?.id).toBe('works')
})

it('measures how broad a building is', () => {
  expect(breadth(shapes, 'colonnade')).toBe(50)
  expect(breadth(shapes, 'curia')).toBeNull()
})

it('points at the same through fewer corners, those too small to point at left out', () => {
  // A roof in strips a few centimetres wide, as a cornice's mouldings are, by another.
  const strips = Array.from({ length: 1200 }, (_, k) => ({
    x0: k * 0.05,
    x1: (k + 1) * 0.05,
    h: 12,
    years: [-137, -26],
  }))
  const town = mesh([...strips, { x0: 61, x1: 70, h: 5, years: [-60, 14] }])
  const all = shapesOf(
    [
      { id: 'moulded', from: 0, to: 7200 },
      { id: 'plain', from: 7200, to: 7206 },
    ],
    town,
  )
  const { shapes: few, attributes } = pickable(all, town)
  expect(few.index.length).toBeLessThan(all.index.length / 2)
  const [whole, plainer] = [striker(all, town.attributes), striker(few, attributes)]
  const at = { year: -50, grow: 1, vex: 2 }
  for (let x = 0.5; x < 72; x += 0.7)
    if (Math.abs(x - 60) > 0.3)
      expect(plainer([x, 5, 100], [0, 0, -1], at)).toEqual(
        whole([x, 5, 100], [0, 0, -1], at),
      )
})
