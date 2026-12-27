import { expect, it } from 'vitest'
import { Ceiling, firstMet } from '../src/rome/ceiling.ts'

it('meets what a ray stepped along whole would, passing over what it clears', () => {
  const [n, texel, cell] = [80, 10, 2]
  const g = {
    heights: Float32Array.from(
      { length: n * n },
      (_, k) => 20 + 15 * Math.sin((k % n) / 7) * Math.cos(Math.floor(k / n) / 5),
    ),
    width: n,
    height: n,
    x0: 0,
    y1: n * texel,
    texel,
    changes: [],
  }
  const ground = (x: number, y: number) => {
    const fx = x / texel - 0.5
    const fy = (g.y1 - y) / texel - 0.5
    const i = Math.max(0, Math.min(n - 2, Math.floor(fx)))
    const j = Math.max(0, Math.min(n - 2, Math.floor(fy)))
    const u = Math.min(1, Math.max(0, fx - i))
    const v = Math.min(1, Math.max(0, fy - j))
    const at = (a: number, b: number) => g.heights[b * n + a]
    return Math.max(
      10,
      (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) +
        (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v,
    )
  }
  const m = (n * texel) / cell
  const raw = Float32Array.from({ length: m * m }, (_, k) =>
    (k * 7919) % 97 < 3 ? (k % 23) + 2 : 0,
  )
  const top = (x: number, y: number) => {
    const [i, j] = [Math.floor(x / cell), Math.floor(y / cell)]
    return i >= 0 && j >= 0 && i < m && j < m ? raw[j * m + i] : 0
  }
  const ceiling = new Ceiling([0, 0, n * texel, n * texel], g, 10)
  ceiling.stand(raw, m, m, cell)
  let tested = 0
  for (let r = 0; r < 300; r++) {
    const [ox, oy, oz] = [((r * 97) % 900) - 50, ((r * 61) % 900) - 50, 120]
    const turn = r * 0.7
    const tilt = 0.1 + (r % 13) / 9
    const [dx, dy, dz] = [
      Math.cos(turn) * Math.cos(tilt),
      Math.sin(turn) * Math.cos(tilt),
      -Math.sin(tilt),
    ]
    const grow = (r % 4) / 3
    const under = (t: number) => {
      tested++
      const [x, y] = [ox + dx * t, oy + dy * t]
      return oz + dz * t <= ground(x, y) * 1.3 + top(x, y) * grow
    }
    const clear = (t: number) =>
      ceiling.clear(ox + dx * t, oy + dy * t, oz + dz * t, dx, dy, dz, grow, 1.3)
    const whole = firstMet(0, 1200, 1.5, under, () => 0)
    const steps = tested
    tested = 0
    expect(firstMet(0, 1200, 1.5, under, clear)).toBe(whole)
    expect(tested).toBeLessThanOrEqual(steps)
    tested = 0
  }
})
