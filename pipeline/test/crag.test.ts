import { DESIGNS } from '../src/rome/designs.ts'
import { expect, it } from 'vitest'
import {
  byFoot,
  cragRings,
  onPlane,
  type Patch,
  sculpt,
  scrubOn,
  uncut,
} from '../src/rome/crag.ts'

// A rock 6 m high along a front 10 m wide, on level ground, its hill behind it.
const site = {
  id: 'test',
  centre: [1000, 2000] as [number, number],
  bearing: 0.7,
  base: 20,
  crag: {
    foot: [
      [20, 0, 0],
      [5, 0, 6],
      [-5, 0, 6],
      [-20, 0, 0],
    ] as [number, number, number][],
    front: [-5, 5, 0] as [number, number, number],
  },
}
const level = () => 20
const { patch, under, height, to } = sculpt(site, level, level)

it('tells the hill behind the foot from the ground before it', () => {
  expect(byFoot(site.crag, [0, -3])).toEqual({ d: 3, h: 6 })
  expect(byFoot(site.crag, [0, 3]).d).toBe(-3)
})

it('raises the rock to its height behind the foot, and leaves the ground before it', () => {
  expect(height(0, -2)).toBeGreaterThan(25.5)
  expect(Math.abs(height(0, 3) - 20)).toBeLessThan(0.3)
})

it('keeps the terrain under the patch, and its rim under the terrain', () => {
  const [s, across] = [patch.step, patch.across]
  patch.heights.forEach((h, k) => {
    if (h === null) return
    const [i, j] = [k % across, Math.floor(k / across)]
    const [u, v] = [patch.from[0] + i * s, patch.from[1] + j * s]
    const around = [k - 1, k + 1, k - across, k + across].map((n) => patch.heights[n])
    const rim = around.some((n) => n === null || n === undefined)
    const { d } = byFoot(site.crag, [u, v])
    const ground = under(...to([u, v])) ?? 20
    // Clear of the line's ends, where the patch goes down into the terrain.
    if (!rim && d > 1 && d < 12 && Math.abs(u) < 16) expect(ground).toBeLessThan(h / 100)
    // But where the front stands, whose wall hides the edge.
    if (rim && Math.abs(u) > 7) expect(h / 100).toBeLessThan(ground)
  })
})

it('claims the ground it covers, on either side of the line', () => {
  const inside = (p: [number, number]) =>
    cragRings(site).some((ring) => {
      let c = false
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [[xi, yi], [xj, yj]] = [ring[i], ring[j]]
        if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi)
          c = !c
      }
      return c
    })
  expect(inside(onPlane(site)([0, -10]))).toBe(true)
  expect(inside(onPlane(site)([0, 2]))).toBe(true)
  expect(inside(onPlane(site)([0, 10]))).toBe(false)
})

it('grows its scrub behind the foot, off the built front', () => {
  for (const [u, v] of scrubOn(site, height)) {
    expect(byFoot(site.crag, [u, v]).d).toBeGreaterThan(0)
    if (Math.abs(u) < 5) expect(v).toBeLessThan(-2)
  }
})

it('keeps every design’s scrub behind its rock', () => {
  for (const [id, { crag }] of Object.entries(DESIGNS)) {
    if (!crag) continue
    for (const [u, v] of scrubOn({ ...site, id, crag }, height))
      expect(byFoot(crag, [u, v]).d, id).toBeGreaterThan(0)
  }
})

it('stands whole where a front is still to be built, over all the front leaves open', () => {
  const own = {
    ...site,
    crag: {
      ...site.crag,
      foot: [
        [20, 0, 0],
        [6, 0, 6],
        ...site.crag.foot.slice(1, 3),
        [-6, 0, 6],
        [-20, 0, 0],
      ] as [number, number, number][],
    },
  }
  const whole = uncut(own, -37, level, level)
  expect(whole.years).toEqual([-100000, -38])
  const at = (p: Patch, u: number, v: number) =>
    p.heights[
      Math.round((v - p.from[1]) / p.step) * p.across + Math.round((u - p.from[0]) / p.step)
    ]
  const cut = sculpt(own, level, level).patch
  for (const u of [-3.5, 0, 3.5]) {
    expect(at(cut, u, -1.2)).toBeNull()
    expect(at(whole, u, -1.2)).not.toBeNull()
  }
  expect(at(whole, 0, -2)!).toBeGreaterThan(2200)
})
