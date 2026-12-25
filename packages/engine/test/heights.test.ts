import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { Builder, FOOTING } from '../src/rome/builder.ts'
import { wharf } from '../src/rome/harbour.ts'
import { curtain, engineBay, nearestOn } from '../src/rome/wall.ts'
import { EXAGGERATION } from '@roma-cognita/world'

const grey = new THREE.Color('#888')
/** The heights over the sea a mesh's corners are drawn at, as the shader works them out. */
const drawn = (b: Builder) => {
  const { position, ground } = b.mesh().attributes
  return Array.from(ground.array, (g, i) => g * EXAGGERATION + position.array[i * 3 + 2])
}

it('draws a house at its true height, its walls down into the drawn-out ground', () => {
  const b = new Builder(0, 0)
  const lot = [
    [0, 0],
    [8, 0],
    [8, 10],
    [0, 10],
  ] as [number, number][]
  b.lot(lot, 12.8, 20, grey, grey)
  const z = drawn(b)
  const floor = 20 * EXAGGERATION
  expect(Math.min(...z)).toBeCloseTo(floor - FOOTING * EXAGGERATION, 4)
  expect(z.some((v) => Math.abs(v - (floor + 12.8)) < 1e-4)).toBe(true)
  expect(Math.max(...z)).toBeLessThan(floor + 12.8 + 3)
})

it('draws out whole what spans the ground', () => {
  const b = new Builder(0, 0)
  b.spansGround = true
  b.quad([0, 0, 0], [1, 0, 0], [1, 0, 7], [0, 0, 7], 8, grey)
  // As high as the ground 7 m over its base.
  expect(Math.max(...drawn(b))).toBeCloseTo(15 * EXAGGERATION, 4)
})

const run = [0, 4, 8].map((x) => [x, 0, 50, 59, 62.8])
const W = {
  thick: 3.8,
  walk: 7.5,
  parapet: 1.8,
  merlon: 1.6,
  bay: 2.8,
  gate: { passage: 3.6, pier: 1.8, bastion: 6.2, proud: 4, court: 11 },
  buttress: { wide: 2.74, gap: 3.5, deep: 2.36 },
}

it('stands the city wall at its true height over the higher ground beside it', () => {
  const b = new Builder(0, 0)
  const engines = { from: -86, bay: 6.25, bays: [] }
  curtain(b, run, W, 0, { agger: false, towers: [], engines })
  const top = 59 * EXAGGERATION + 3.8 + W.parapet
  expect(Math.max(...drawn(b))).toBeCloseTo(top, 3)
  expect(nearestOn([{ pts: run }], [5, 1])[0]).toBeCloseTo(5)
})

it("stands the engines' openings on the walk, level along the row", () => {
  // Two bays whose grounds differ, on a walk that does not.
  const bay = (x: number, ground: number) => ({
    at: [x, 0] as [number, number],
    out: [0, -1] as [number, number],
    ground,
    walk: 62.8,
  })
  const engines = { from: -86, bay: 4, bays: [bay(2, 50), bay(6, 52)] }
  const ons = engines.bays.map((e) => nearestOn([{ pts: run }], e.at))
  const tops = engines.bays.map((_, k) => {
    const b = new Builder(0, 0)
    engineBay(b, engines, k, ons, W, 0)
    return Math.max(...drawn(b))
  })
  expect(tops[0]).toBeCloseTo(tops[1], 3)
  expect(tops[0]).toBeGreaterThan(59 * EXAGGERATION + 3.8 + 3)
  expect(tops[0]).toBeLessThan(59 * EXAGGERATION + 3.8 + 7)
})

it("brings a quay's top up to the drawn-out bank it stands on", () => {
  const b = new Builder(0, 0)
  const line = Array.from({ length: 4 }, (_, k) => [k * 6, 0, 14])
  wharf(b, { line, free: [false, false] }, 10)
  const top = 14 * EXAGGERATION
  const { position, ground } = b.mesh().attributes
  const coping = Array.from(ground.array, (g, i) => [
    position.array[i * 3 + 1],
    g * EXAGGERATION + position.array[i * 3 + 2],
  ]).filter(([y, z]) => Math.abs(y - 0.14) < 1e-3 && z > top - 0.1)
  expect(coping.length).toBeGreaterThan(0)
  for (const [, z] of coping) expect(z).toBeCloseTo(top, 3)
})
