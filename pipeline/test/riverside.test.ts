import { expect, it } from 'vitest'
import { RIVERSIDE_M, TREE } from '../src/rome/fields.ts'
import { bankPlants, courseOver } from '../src/rome/riverside.ts'

const grid = { x0: 0, y1: 1200, width: 300, height: 300, texel: 4 }
/** Metres from a river whose shore runs north at x = 600, water to the west. */
const water = Float32Array.from({ length: 300 * 300 }, (_, i) =>
  Math.max(-40, Math.min(40, ((i % 300) + 0.5) * 4 - 600)),
)

it('plants reeds by the water and trees behind them, none in it or past the bank', () => {
  const plants = bankPlants(grid, water, () => true)
  const off = (reeds: boolean) =>
    plants.filter((p) => (p.kind === TREE.reeds) === reeds).map((p) => p.x - 600)
  expect(off(true).length).toBeGreaterThan(50)
  expect(off(false).length).toBeGreaterThan(5)
  expect(Math.max(...off(true))).toBeLessThan(Math.min(...off(false)) + 6)
  // To within the texel each is set off its middle by.
  expect(Math.min(...off(true))).toBeGreaterThan(-4)
  expect(Math.max(...off(false))).toBeLessThan(RIVERSIDE_M)
})

it('plants nothing where nothing may stand', () => {
  expect(bankPlants(grid, water, () => false)).toEqual([])
  const reedsOnly = bankPlants(grid, water, (_, tree) => !tree)
  expect(reedsOnly.every((p) => p.kind === TREE.reeds)).toBe(true)
})

it("keeps the river's course over the grid, downstream, in even steps", () => {
  const course = courseOver(
    [
      [600, 5000],
      [600, 700],
      [900, -4000],
    ],
    grid,
  )
  expect(course[0][1]).toBeLessThan(1700)
  expect(course[course.length - 1][1]).toBeGreaterThan(-500)
  for (let k = 1; k < course.length; k++) {
    expect(course[k][1]).toBeLessThan(course[k - 1][1])
    const step = Math.hypot(
      course[k][0] - course[k - 1][0],
      course[k][1] - course[k - 1][1],
    )
    expect(step).toBeLessThan(20.01)
  }
})
