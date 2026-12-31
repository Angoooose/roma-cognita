import { describe, expect, it } from 'vitest'
import { type Box, gather, placePlates, plateBox, type ToPlace } from './plates.ts'

const plate = (id: string, x: number, y: number, over: Partial<ToPlace> = {}): ToPlace => ({
  id,
  x,
  y,
  rank: 0,
  w: 100,
  h: 28,
  ...over,
})
const opts = { view: [1000, 800] as [number, number], panels: [], names: [], points: [] }
const boxOf = (p: ToPlace, at: ReturnType<typeof placePlates>) =>
  plateBox(p, at.get(p.id)!, p.w, p.h)
const apart = (a: Box, b: Box) =>
  a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]

describe('plates', () => {
  it('gather points on one spot under the first by rank', () => {
    const [c, ...others] = gather([
      plate('b', 105, 100, { rank: 2 }),
      plate('a', 100, 100, { rank: 1 }),
    ])
    expect(others).toEqual([])
    expect([c.lead.id, c.rest.map((r) => r.id)]).toEqual(['a', ['b']])
  })

  it('keep off each other', () => {
    const [a, b] = [plate('a', 300, 300), plate('b', 330, 310, { rank: 1 })]
    const at = placePlates([a, b], { ...opts, points: [a, b] })
    expect(apart(boxOf(a, at), boxOf(b, at))).toBe(true)
  })

  it('keep off town names while there is another way', () => {
    const p = plate('a', 300, 300)
    const names: Box[] = [[330, 260, 500, 300]]
    expect(apart(boxOf(p, placePlates([p], { ...opts, names })), names[0])).toBe(true)
  })

  it('do not run a leader over a neighbour', () => {
    // As Dyrrachium and Brundisium stand, across the strait: each leader's easiest way
    // is over the other's point.
    const [a, b] = [plate('a', 777, 342), plate('b', 749, 358, { rank: 1 })]
    const at = placePlates([a, b], { ...opts, points: [a, b] })
    for (const [p, q] of [
      [a, b],
      [b, a],
    ]) {
      const { side, run, dy } = at.get(p.id)!
      const dx = side === 'e' ? run : -run
      // The neighbour's distance from the leader's slant.
      const t = Math.max(
        0,
        Math.min(1, ((q.x - p.x) * dx + (q.y - p.y) * dy) / (dx * dx + dy * dy)),
      )
      expect(Math.hypot(p.x + t * dx - q.x, p.y + t * dy - q.y)).toBeGreaterThan(8.5)
    }
  })

  it('make way for a neighbour that would cover a name', () => {
    // As off Egypt: the first's own choice is the only clear spot for the second.
    const [a, b] = [
      plate('a', 900, 686, { w: 126 }),
      plate('b', 778, 692, { rank: 1, w: 245 }),
    ]
    const names: Box[] = [[718, 698, 840, 718]]
    const at = placePlates([a, b], { ...opts, view: [1440, 900], names, points: [a, b] })
    expect(at.size).toBe(2)
    expect(apart(boxOf(b, at), names[0])).toBe(true)
    expect(apart(boxOf(a, at), names[0])).toBe(true)
  })

  it('stay where they are while that is clear', () => {
    const was = { side: 'w' as const, run: 28, dy: 20 }
    const p = plate('a', 300, 300, { was })
    expect(placePlates([p], opts).get('a')).toEqual(was)
  })

  it('leave a point bare with no room, unless it is the one looked at', () => {
    const panels: Box[] = [
      [0, 0, 1000, 280],
      [0, 320, 1000, 800],
      [0, 280, 290, 320],
      [310, 280, 1000, 320],
    ]
    const p = plate('a', 300, 300)
    expect(placePlates([p], { ...opts, panels }).size).toBe(0)
    expect(placePlates([{ ...p, must: true }], { ...opts, panels }).size).toBe(1)
  })

  it('do not hang from a point out of view', () => {
    expect(placePlates([plate('a', -5, 300)], opts).size).toBe(0)
  })
})

describe('on a phone', () => {
  const middle = { id: 'a', x: 195, y: 300, rank: 0, w: 220, h: 28, must: true }
  const around = { view: [390, 800] as [number, number], panels: [], names: [], points: [] }

  it('hangs a plate too wide for either side over its point, whole', () => {
    const at = placePlates([middle], { ...around, narrow: true }).get('a')!
    const box = plateBox(middle, at, middle.w, middle.h)
    expect(box[0]).toBeGreaterThanOrEqual(8)
    expect(box[2]).toBeLessThanOrEqual(382)
    expect(box[3]).toBeLessThan(middle.y)
  })
})
