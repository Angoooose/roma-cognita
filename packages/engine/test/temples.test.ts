import * as THREE from 'three/webgpu'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  Frame,
  type Temple,
  temple,
  type Tholos,
  tholos,
} from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'

const WHITE = new THREE.Color('white')

const TEMPLE: Temple = {
  plan: 'sine-postico',
  front: 4,
  flank: 5,
  order: 'ionic',
  column: 7,
  podium: 3.8,
  stairs: 'front',
}

afterEach(() => {
  vi.restoreAllMocks()
})

/** What a temple of 17 by 30 m draws: its columns, its flights' steps, and every corner. */
function drawn(t: Partial<Temple>) {
  const columns = vi.spyOn(Frame.prototype, 'column')
  const flights = vi.spyOn(Frame.prototype, 'steps')
  const b = new Builder(0, 0)
  temple(new Frame(b, 0, 0, 0, 0), { ...TEMPLE, ...t }, 17, 30, WHITE, WHITE)
  return {
    columns: columns.mock.calls.map(([u, v]) => [u, v]),
    steps: flights.mock.calls.map((c) => c[8]),
  }
}

describe('a temple', () => {
  it('stands as many columns down each side as its flank says, behind or none', () => {
    for (const plan of ['sine-postico', 'peripteral'] as const) {
      const { columns } = drawn({ plan })
      const left = Math.min(...columns.map(([u]) => u))
      expect(columns.filter(([u]) => Math.abs(u - left) < 0.01)).toHaveLength(5)
      vi.restoreAllMocks()
    }
  })

  it('climbs by the steps that are known, fewer once its foot is buried', () => {
    expect(drawn({ steps: 20 }).steps).toEqual([20])
    vi.restoreAllMocks()
    expect(drawn({ steps: 20, podium: 2.4, buried: 1.4 }).steps).toEqual([13])
  })

  it('sets its columns between the ends of its walls', () => {
    const { columns } = drawn({ plan: 'in-antis', front: 2, flank: undefined })
    expect(columns).toHaveLength(2)
    for (const [u] of columns) expect(Math.abs(u)).toBeLessThan(4)
  })
})

it('stands a round temple’s columns on its top step, each facing out', () => {
  const columns = vi.spyOn(Frame.prototype, 'column')
  const drums = vi.spyOn(Frame.prototype, 'drum')
  const t: Tholos = {
    columns: 20,
    order: 'corinthian',
    column: 10.66,
    podium: 2,
    crepis: true,
    steps: 5,
    cella: 10,
  }
  tholos(new Frame(new Builder(0, 0), 0, 0, 0, 0), t, 9.25, WHITE, WHITE)
  const top = drums.mock.calls.find((c) => Math.abs(c[5] - 2) < 0.01)!
  expect(columns).toHaveBeenCalledTimes(20)
  columns.mock.contexts.forEach((c, i) => {
    const F = c as Frame
    const out = Math.hypot(F.cx, F.cy)
    expect(out + columns.mock.calls[i][2] / 2).toBeLessThan(top[2])
    expect((F.f[0] * F.cx + F.f[1] * F.cy) / out).toBeCloseTo(1)
  })
})
