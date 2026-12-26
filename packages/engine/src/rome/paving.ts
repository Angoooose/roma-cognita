import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { ON_EARTH } from './builder.ts'
import { lag } from './works.ts'

/**
 * How a court's paving gives out where no edge of it is known (`Porticus.frays`): over how
 * many metres, in from its back and out past its right side.
 */
export interface Frays {
  back: number
  right: number
}

/** What lies trodden over a slab, as pale as the packed earth round it. */
const DUST = new THREE.Color('#C0AE8B')

/** The slabs' rows, metres deep, and the shortest and longest slab in them. */
const SLAB = { deep: 1.2, least: 1.1, most: 2.4 }

/**
 * A court's paving, its top at `top`: whole towards its front and left, and towards its
 * back and right broken up slab by slab into the earth it lies on, sinking and dirtier the
 * farther out.
 */
export const frayedPaving = (
  F: Frame,
  w: number,
  l: number,
  frays: Frays,
  top: number,
  stone: THREE.Color,
) => {
  const [u0, u1] = [-w / 2, w / 2]
  const [v0, v1] = [-l / 2 + frays.back, l / 2]
  F.box(u0, u1, v0, v1, -F.deep, top, stone)
  const rows = Math.ceil(l / SLAB.deep)
  const { look } = F.b
  for (let r = 0; r < rows; r++) {
    // Rows counted from the whole paving's back, outwards and then in beside it.
    const back = v0 - r * SLAB.deep
    const behind = back - SLAB.deep >= -l / 2 - 0.01
    const beside = v0 + r * SLAB.deep
    const runs = [
      ...(behind ? [[u0, u1 + frays.right, back - SLAB.deep]] : []),
      ...(beside + SLAB.deep <= v1 + 0.01 ? [[u1, u1 + frays.right, beside]] : []),
    ]
    runs.forEach(([from, to, v], side) => {
      for (let u = from, k = 0; u < to - 0.3; k++) {
        const seed = r * 977 + side * 463 + k * 7.3
        const end = Math.min(to, u + SLAB.least + lag(seed) * (SLAB.most - SLAB.least))
        // How far out the slab lies, 0 to 1, the line wandering in long bends.
        const bend =
          0.13 * Math.sin(u / 7 + 1.9 * Math.sin(u / 17)) + 0.08 * Math.sin(v / 4)
        const out = Math.max(
          (v0 - v - SLAB.deep / 2) / frays.back,
          ((u + end) / 2 - u1) / frays.right,
        )
        const gone = out <= 0.08 ? 0 : Math.max(0, Math.min(1, out + bend))
        if (lag(seed + 1) > gone * 1.5 - 0.15) {
          const z = top - gone * 0.07 - lag(seed + 2) * 0.02 * gone
          const dirt = Math.min(0.9, gone * (0.7 + lag(seed + 3) * 0.6))
          // Loose from the whole paving, a slab lies on the open earth and goes down with it.
          F.b.look = gone > 0.2 + lag(seed + 4) * 0.35 ? ON_EARTH : 0
          const gap = 0.02 + gone * 0.05
          F.box(
            u + gap,
            end - gap,
            v + gap,
            v + SLAB.deep - gap,
            -0.3,
            z,
            stone.clone().lerp(DUST, dirt),
          )
        }
        u = end
      }
    })
  }
  F.b.look = look
}

/**
 * A basin of concrete lined with waterproof plaster: `size` inside, long side first, a
 * small round apse in the middle of one long side, and `turn` degrees clockwise from the
 * building's bearing.
 */
export interface Basin {
  at: [number, number]
  size: [number, number]
  turn: number
}

/** How thick a basin's walls are, how far they stand out of the ground, and its water's top, metres. */
const BASIN = { wall: 0.6, rim: 0.42, water: 0.24 }
/** Waterproof plaster of lime and crushed brick, and the concrete's top. */
const SIGNINO = new THREE.Color('#B98E78')
const CONCRETE = new THREE.Color('#A79E8E')

export const mixtilinearBasin = (F0: Frame, { at, size, turn }: Basin) => {
  const F = F0.sub(at[0], at[1], (turn * Math.PI) / 180)
  const [a, b] = [size[0] / 2, size[1] / 2]
  const { wall: t, rim, water } = BASIN
  // The apse's radius inside: a third of the long side across.
  const r = size[0] / 6
  const wall = (u0: number, u1: number, v0: number, v1: number) =>
    F.box(u0, u1, v0, v1, -0.4, rim, SIGNINO, CONCRETE)
  wall(-a - t, a + t, -b - t, -b)
  wall(-a - t, -a, -b, b)
  wall(a, a + t, -b, b)
  wall(-a - t, -r, b, b + t)
  wall(r, a + t, b, b + t)
  F.ring(0, b, r, r + t, -0.4, rim, 14, SIGNINO, CONCRETE, 0, Math.PI)
  F.box(-a, a, -b, b, -0.4, water, PART.water)
  F.drum(0, b, r, r, -0.4, water, 14, PART.water, PART.water, 0, Math.PI)
}
