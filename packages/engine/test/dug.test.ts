import { describe, expect, it } from 'vitest'
import { DatedGround, eachMoved, type GroundChange } from '../src/rome/dug.ts'

const change = (id: string, years: [number, number], cm: number[]): GroundChange => ({
  id,
  years,
  col: 1,
  row: 1,
  width: 2,
  height: 1,
  cm,
})

describe('DatedGround', () => {
  const lay = () => {
    const heights = new Float32Array(12).fill(10)
    // A pit dug over both texels, then one of them filled again.
    const ground = new DatedGround(heights, 4, [
      change('pit', [-24, 14], [500, 600]),
      change('fill', [0, 14], [0, 900]),
    ])
    return { heights, ground }
  }

  it('lays a change in its own years only, and takes it up again', () => {
    const { heights, ground } = lay()
    const was = heights.slice()
    expect(ground.show(-26, () => {})).toBe(false)
    expect(heights).toEqual(was)
    const moved = new Map<number, number>()
    expect(ground.show(-24, (k, z) => moved.set(k, z))).toBe(true)
    expect([...moved]).toEqual([
      [5, 5],
      [6, 6],
    ])
    expect(ground.show(-1, () => {})).toBe(false)
    expect(ground.show(-25, () => {})).toBe(true)
    expect(heights).toEqual(was)
  })

  it('lays one change over another, the same whichever way the year is reached', () => {
    const { heights, ground } = lay()
    ground.show(-10, () => {})
    ground.show(5, () => {})
    expect([heights[5], heights[6]]).toEqual([5, 9])
    ground.show(-10, () => {})
    expect([heights[5], heights[6]]).toEqual([5, 6])
    ground.show(-26, () => {})
    ground.show(14, () => {})
    expect([heights[5], heights[6]]).toEqual([5, 9])
  })
})

it('eachMoved leaves out the texels a change does not move', () => {
  const seen: number[] = []
  eachMoved(change('fill', [0, 14], [0, 900]), 4, (k) => seen.push(k))
  expect(seen).toEqual([6])
})
