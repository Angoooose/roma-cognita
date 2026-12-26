import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { Builder, ON_EARTH } from '../src/rome/builder.ts'
import { wharf } from '../src/rome/harbour.ts'

const WATER = 10
const TOP = 14
const LONG = 120

/** A straight quay along x, the river to its north: each corner as metres behind its edge, height under its top, and look. */
function laid(free: [boolean, boolean]) {
  const b = new Builder(0, 0)
  b.face = b.shade = new THREE.Color('white')
  const at: { behind: number; under: number; look: number }[] = []
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    const [base, looks] = [t[3], t[6]]
    for (let k = 0; k < 3; k++) {
      const p = t[k] as number[]
      const ground = typeof base === 'number' ? base : base[k]
      at.push({ behind: -p[1], under: TOP - ground - p[2], look: looks?.[k] ?? b.look })
    }
    tri(...t)
  }
  const line = Array.from({ length: 21 }, (_, k) => [(k * LONG) / 20, 0, TOP])
  wharf(b, { line, free }, WATER)
  return at
}

it.each([
  [false, false],
  [true, false],
] as [boolean, boolean][])(
  'lets the earth behind a quay down with the open ground (free: %s, %s)',
  (...free) => {
    const at = laid(free)
    // Its back edge, and all behind it, goes with the terrain; its paved edge stays.
    const back = at.filter((p) => p.behind > 13)
    expect(back.length).toBeGreaterThan(100)
    expect(back.every((p) => p.look === ON_EARTH)).toBe(true)
    expect(at.filter((p) => p.behind < 3).every((p) => p.look !== ON_EARTH)).toBe(true)
    // It meets the ground laid behind it (pipeline wharf.ts `LEVELLED`), and goes in under it.
    const top = Math.min(...back.map((p) => p.under))
    expect(top).toBeGreaterThan(0.3)
    expect(top).toBeLessThan(0.35)
    expect(Math.max(...back.map((p) => p.under))).toBeGreaterThan(0.8)
  },
)
