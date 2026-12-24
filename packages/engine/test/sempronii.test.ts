import { expect, it } from 'vitest'
import { Frame } from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'
import { semproniiTomb } from '../src/rome/sempronii.ts'

it('builds the Sempronii front to the size of the drawing, facing its bearing', () => {
  const b = new Builder(0, 0)
  const at: number[][] = []
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    at.push(t[0], t[1], t[2])
    tri(...t)
  }
  semproniiTomb(new Frame(b, 0, 0, 0, 38), 4.71, 1.75, 2, -1.75)
  expect(at.flat().every(Number.isFinite)).toBe(true)
  // Its cornice stands furthest out, 4 m over the doorstep, and nothing stands higher.
  const top = Math.max(...at.map((p) => p[2]))
  expect(top).toBeGreaterThan(5.9)
  expect(top).toBeLessThan(6.1)
  const out = Math.max(...at.map((p) => p[1]))
  expect(out).toBeCloseTo(1.75 + 0.222, 2)
  // One front among the city's: a few thousand triangles.
  expect(at.length / 3).toBeLessThan(6000)
})
