import { projection } from '@roma-cognita/world'
import { expect, it } from 'vitest'
import { COURSES, layCourse } from '../src/rome/aqueducts.ts'

const virgo = COURSES.find((c) => c.id === 'aqua-virgo')!
const line = virgo.pts.map((p) => projection.forward(...p.at))
/** Flat ground, with a hill over the channel at its start. */
const ground = (x: number, y: number) =>
  16.3 + Math.max(0, 12 - Math.hypot(x - line[0][0], y - line[0][1]) / 3)

it('brings the Virgo out of the hill onto arches that run unbroken to its end', () => {
  const runs = layCourse(virgo, ground)
  expect(runs.map((r) => r.kind)).toEqual(['shafts', 'wall', 'arcade'])
  // Its head is under the ground, channel and all.
  const [, , g, d] = runs[1].pts[0]
  expect(d + virgo.channels[0].h).toBeLessThan(g + 1.5)
  const end = runs[2].pts[runs[2].pts.length - 1]
  expect(Math.hypot(end[0] - line.at(-1)![0], end[1] - line.at(-1)![1])).toBeLessThan(0.1)
})

it('opens an arch over a road, with no pier in it', () => {
  // Between the Galleria Sciarra and the Via delle Vergini, squarely across.
  const [a, b] = [line[5], line[6]]
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]
  const at = [a[0] + (b[0] - a[0]) * 0.4, a[1] + (b[1] - a[1]) * 0.4]
  const road = [-20, 20].map(
    (s) => [at[0] + n[0] * s, at[1] + n[1] * s] as [number, number],
  )
  const nearest = (wide: number) =>
    Math.min(
      ...layCourse(virgo, ground, [{ pts: road, wide }])
        .flatMap((r) => r.pts)
        .map((p) => Math.hypot(p[0] - at[0], p[1] - at[1])),
    )
  expect(nearest(6)).toBeCloseTo((6 + virgo.size.pier) / 2, 1)
  // However wide the road, the arch is one that could be built.
  expect(nearest(30)).toBeLessThan(6)
})
