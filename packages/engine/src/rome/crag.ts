import { type Builder, SKIN } from './builder.ts'
import * as THREE from 'three/webgpu'

/**
 * A patch of sculpted ground (pipeline crag.ts): rows of heights along a building's axes,
 * centimetres over the sea, null where there is none.
 */
export interface Patch {
  centre: [number, number]
  bearing: number
  from: [number, number]
  step: number
  across: number
  heights: (number | null)[]
  /** The years it stands, where it does not always. */
  years?: [number, number]
}

/** Its colour is all its paint's (ModelLayer.ts `cragPaint`). */
const PLAIN = new THREE.Color(1, 1, 1)

/**
 * Turf is lit as if its slopes were this much gentler, as the terrain's round it is lit
 * more softly than the model; up to the first steepness, and rock from the second in full.
 */
const SOFT = 0.35
const TURF = [0.6, 1.3]

/** Lays a patch as ground, shaded as one surface; the paint tells rock from turf by its steepness. */
export function crag(b: Builder, p: Patch) {
  const [s, c] = [Math.sin(p.bearing), Math.cos(p.bearing)]
  const along = p.heights.length / p.across
  const z = (i: number, j: number) =>
    i < 0 || j < 0 || i >= p.across || j >= along ? null : p.heights[j * p.across + i]
  /** How steeply it climbs at a point from `i - di` to `i + di`, as far as it has ground there. */
  const climb = (i: number, j: number, di: number, dj: number) => {
    const here = z(i, j)!
    const [a, d] = [z(i - di, j - dj) ?? here, z(i + di, j + dj) ?? here]
    const n = Number(z(i - di, j - dj) !== null) + Number(z(i + di, j + dj) !== null)
    return n ? (d - a) / 100 / (n * p.step) : 0
  }
  const point = (i: number, j: number) => {
    const [u, v] = [p.from[0] + i * p.step, p.from[1] + j * p.step]
    const steep = [climb(i, j, 1, 0), climb(i, j, 0, 1)]
    const slope = Math.hypot(steep[0], steep[1])
    const t = Math.min(1, Math.max(0, (slope - TURF[0]) / (TURF[1] - TURF[0])))
    const [du, dv] = steep.map((x) => x * (SOFT + (1 - SOFT) * t))
    const l = Math.hypot(du, dv, 1)
    return {
      // Its steepness, and how far along its face it is, whichever way that turns, near enough:
      // from the patch's own middle, as the plane's metres are too large to paint grit by.
      at: [p.centre[0] + c * u + s * v, p.centre[1] - s * u + c * v, 0, slope, u + v * 0.6],
      base: z(i, j)! / 100,
      normal: [-(c * du + s * dv) / l, -(-s * du + c * dv) / l, 1 / l],
    }
  }
  const { look, occludes, dates } = b
  if (p.years) b.dates = [...p.years, 1, 0]
  b.look = SKIN.crag * 10
  b.occludes = false
  for (let j = 0; j + 1 < along; j++)
    for (let i = 0; i + 1 < p.across; i++) {
      const corners = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1],
      ]
      if (corners.some(([k, m]) => z(k, m) === null)) continue
      const q = corners.map(([k, m]) => point(k, m))
      // Split along the diagonal that bends less, so ledges run clean.
      const flat = Math.abs(q[0].base - q[2].base) <= Math.abs(q[1].base - q[3].base)
      for (const t of flat
        ? [
            [0, 1, 2],
            [0, 2, 3],
          ]
        : [
            [0, 1, 3],
            [1, 2, 3],
          ])
        b.tri(
          q[t[0]].at,
          q[t[1]].at,
          q[t[2]].at,
          t.map((k) => q[k].base),
          PLAIN,
          t.map((k) => q[k].normal),
        )
    }
  b.look = look
  b.dates = dates
  b.occludes = occludes
}
