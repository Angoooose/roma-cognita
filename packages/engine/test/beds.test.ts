import { expect, it } from 'vitest'
import { Builder, SKIN } from '../src/rome/builder.ts'

// Node before 24 has none; only its precision differs.
;(globalThis as { Float16Array?: unknown }).Float16Array ??= Float32Array

it('gives a garden’s ground the size its beds and paths are laid out by', () => {
  const b = new Builder(0, 0)
  b.beds(
    [
      [0, 0],
      [12.3, 0],
      [12.3, 7.4],
      [0, 7.4],
    ],
    0.1,
    20,
  )
  const { skin } = b.mesh().attributes
  for (let i = 0; i < skin.array.length; i += 4) {
    const [look, u, v, size] = skin.array.slice(i, i + 4)
    expect(Math.floor(look / 10)).toBe(SKIN.beds)
    // As the shader reads it (ModelLayer `bedsPaint`).
    const [W, D] = [Math.floor(size) / 10, (size - Math.floor(size)) * 100]
    expect(W).toBeCloseTo(12.3, 1)
    expect(D).toBeCloseTo(7.4, 1)
    expect(u).toBeLessThanOrEqual(W + 0.05)
    expect(v).toBeLessThanOrEqual(D + 0.05)
  }
})
