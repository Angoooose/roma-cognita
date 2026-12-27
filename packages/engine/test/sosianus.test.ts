import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Frame } from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'
import { sosianus } from '../src/rome/sosianus.ts'
import { Works } from '../src/rome/works.ts'

const YEARS = Array.from({ length: 10 }, (_, i) => -33 + i)

/** Every corner it draws, by the year it is drawn for. */
const by = new Map<number, number[][]>()
{
  const b = new Builder(0, 0)
  b.works = new Works(-33, -24, -33, -24)
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    for (let y = b.dates[0]; y <= b.dates[1]; y++)
      (by.get(y) ?? by.set(y, []).get(y)!).push(t[0], t[1], t[2])
    tri(...t)
  }
  const design = { podium: 5.5, column: 14, platform: 3 }
  sosianus(new Frame(b, 0, 0, 0, 21.6), design, 21.3, 40, new THREE.Color('white'))
}

/** The height of what stands over a point of its plan, metres. */
function over(y: number, u: number, v: number) {
  const at = by.get(y)!
  let top = 0
  for (let i = 0; i < at.length; i += 3) {
    const [a, b, c] = [at[i], at[i + 1], at[i + 2]]
    const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if (Math.abs(d) < 1e-6) continue
    const p = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (v - c[1])) / d
    const q = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (v - c[1])) / d
    if (p >= 0 && q >= 0 && p + q <= 1)
      top = Math.max(top, p * a[2] + q * b[2] + (1 - p - q) * c[2])
  }
  return top
}

describe("Sosius's temple of Apollo going up", () => {
  it('stands in every year from 34 to 25 BCE', () => {
    expect([...by.keys()].sort((a, b) => a - b)).toEqual(YEARS)
    for (const at of by.values()) expect(at.flat().every(Number.isFinite)).toBe(true)
  })

  it('never loses height once its podium is begun', () => {
    // The back wall, a corner of the porch, and the middle of its front.
    for (const [x, v] of [
      [4, -19.4],
      [-9.46, 15.8],
      [1.9, 15.8],
    ]) {
      const h = YEARS.slice(1).map((y) => over(y, x, v))
      for (let i = 1; i < h.length; i++)
        expect(h[i], `${1 - YEARS[i + 1]} BCE at ${x}, ${v}`).toBeGreaterThanOrEqual(
          h[i - 1] - 0.3,
        )
    }
  })

  it('has its columns up by 29 BCE and its entablature by 28', () => {
    expect(over(-28, -9.46, 15.8)).toBeCloseTo(19.5, 0)
    expect(over(-27, -9.46, 15.8)).toBeGreaterThan(22)
  })

  it('keeps to its budget of triangles in every year', () => {
    // From 27 the Greeks and Amazons of its gable stand on it, 18,000 of them their own.
    for (const y of YEARS)
      expect(by.get(y)!.length / 3, `${1 - y} BCE`).toBeLessThan(y >= -26 ? 28000 : 18000)
  })
})
