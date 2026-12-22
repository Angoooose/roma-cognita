import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { Frame, type Order } from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'
import {
  CAPITAL_STRIDE,
  carving,
  gather,
  standing,
  type Built,
} from '../src/rome/capitals.ts'

const WHITE = new THREE.Color('#ffffff')
const ORDERS: Order[] = ['tuscan', 'doric', 'ionic', 'corinthian']

const at = (dates: number[], part: [number, number], top = 10): Built => ({
  order: 'ionic',
  at: 0,
  x: 0,
  y: 0,
  top,
  ground: 0,
  across: [1, 0],
  colour: [1, 1, 1],
  level: 0,
  dates,
  part,
})

it('shows a capital in the years its building stands as high as it', () => {
  expect(standing(at([-100, -50, 1, 0], [1e5, 1e5]), 0.5)).toEqual([[-100, -50]])
  expect(standing(at([1, 0, 1, 0], [1e5, 1e5]), 0.5)).toEqual([])
  // A burnt shell, cut off under it.
  expect(standing(at([-100, -50, -80, -70], [7, -1]), 0.5)).toEqual([
    [-100, -81],
    [-69, -50],
  ])
  // Works rising past it in the last of their four years.
  expect(standing(at([-80, -50, -80, -77], [0, 11]), 0.5)).toEqual([[-77, -50]])
  // Works that never reach it.
  expect(standing(at([-80, -50, -80, -50], [0, 4]), 0.5)).toEqual([])
})

it('stores a capital its building keeps from form to form once', () => {
  const both = [
    at([-100, -51, 1, 0], [1e5, 1e5]),
    at([-50, -30, 1, 0], [1e5, 1e5]),
    at([-50, -30, 1, 0], [1e5, 1e5], 12),
  ]
  const { data, tiles } = gather(both, 0, 0, 0.5)
  expect(data.length).toBe(2 * CAPITAL_STRIDE)
  expect(tiles.map((t) => t.count)).toEqual([2])
  expect([...data.slice(10, 12)]).toEqual([-100, -30])
})

it('tells each capital how its building stands, but not those built before', () => {
  const b = new Builder(0, 0)
  const F = new Frame(b, 0, 0, 0, 0)
  b.dates = [-100, -50, -80, -70]
  F.column(0, 0, 1, 0, 9, 'ionic', WHITE)
  const from = b.mark()
  F.column(5, 0, 1, 0, 9, 'ionic', WHITE)
  b.finish(from, 0.72, true)
  expect(b.capitals.map((c) => c.part[1])).toEqual([1e5, -1])
})

it('carves every order close round its plain form', () => {
  for (const order of ORDERS) {
    expect(carving(order, false).shade.length).toBeLessThan(
      carving(order).shade.length * 0.6,
    )
    const { position, normal, shade } = carving(order)
    expect(position.length).toBe(normal.length)
    expect(position.length).toBe(shade.length * 3)
    expect([...position, ...normal].every(Number.isFinite)).toBe(true)
    for (let i = 0; i < position.length; i += 3) {
      expect(Math.hypot(position[i], position[i + 1])).toBeLessThan(1.05)
      expect(position[i + 2]).toBeLessThan(0.02)
      expect(position[i + 2]).toBeGreaterThan(-1.05)
    }
  }
})
