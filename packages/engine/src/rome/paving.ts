import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { IN_FIELD, ON_EARTH, SKIN } from './builder.ts'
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

/** How worn and dusty a pavement is at a point, 0 to 1, in broad drifts with no edge to them. */
const drift = (u: number, v: number) =>
  0.5 +
  0.24 * Math.sin(u / 9 + 1.7 * Math.sin(v / 13 + 1)) +
  0.16 * Math.sin(v / 6.5 + 1.3 * Math.sin(u / 11)) +
  0.1 * Math.sin((u + v) / 4.1 + 2)
/** A stone of it: paler or greyer than the next, and as dusty as the ground there. */
const stoneAt = (stone: THREE.Color, u: number, v: number, seed: number) =>
  stone
    .clone()
    .lerp(DUST, 0.12 + 0.42 * Math.max(0, Math.min(1, drift(u, v))))
    .multiplyScalar(0.965 + lag(seed) * 0.06)

/** How far apart whole paving's shades are drawn, in slabs' rows and lengths (shading.ts `SLAB`). */
const PATCH = 3

/** One slab of a pavement giving out, `gone` 0 to 1 of the way to the earth: null once it is lost. */
const loose = (F: Frame, gone: number, seed: number) => {
  if (lag(seed + 1) < gone * 1.35 - 0.2) return null
  F.b.look = ON_EARTH
  return {
    z: 0.1 - gone * 0.07 - lag(seed + 2) * 0.02 * gone,
    dirt: Math.min(0.92, gone * (0.65 + lag(seed + 3) * 0.55)),
    gap: 0.02 + gone * 0.06,
  }
}

/**
 * A square's paving on level ground, whose edges are not known: whole in the middle, dusty in
 * drifts, and giving out slab by slab into the earth over the last `edges` metres of its front,
 * right, back and left, along a line that wanders. Round a building, `round` is how far out its
 * own floor covers; `to`, how far along v it is laid so far.
 */
export const squarePaving = (
  F: Frame,
  w: number,
  l: number,
  [front, right, back, left]: [number, number, number, number],
  stone: THREE.Color,
  { round = 0, to: laid = Infinity }: { round?: number; to?: number } = {},
) => {
  const { look } = F.b
  const down = (n: number) => Math.floor(n / PATCH) * PATCH
  const [u0, v0] = [-w / 2 + left, -l / 2 + back]
  const [u1, v1] = [u0 + down(w - left - right), v0 + down(l - front - back)]
  for (let u = u0; u < u1 - 0.1; u += PATCH)
    for (let v = v0; v < v1 - 0.1; v += PATCH) {
      const far = Math.hypot(
        Math.max(Math.abs(u), Math.abs(u + PATCH)),
        Math.max(Math.abs(v), Math.abs(v + PATCH)),
      )
      if (far < round || v + PATCH > laid + 0.1) continue
      F.paved(
        u,
        u + PATCH,
        v,
        v + PATCH,
        0.1,
        stoneAt(stone, u, v, u * 7.3 + v * 3.1),
        true,
      )
    }
  const row = (v: number, from: number, to: number, r: number) => {
    for (let u = from, k = 0; u < to - 0.2; k++) {
      const seed = r * 977 + k * 7.3 + from
      let end = Math.min(to, u + SLAB.least + lag(seed) * (SLAB.most - SLAB.least))
      if (to - end < 0.5) end = to
      const [cu, cv] = [(u + end) / 2, v + SLAB.deep / 2]
      const out = Math.max(
        (cv - v1) / (l / 2 - v1),
        (cu - u1) / (w / 2 - u1),
        (v0 - cv) / back,
        (u0 - cu) / left,
      )
      const bend =
        0.2 * Math.sin(cu / 8 + 1.9 * Math.sin(cv / 15)) + 0.14 * Math.sin(cv / 6)
      const s = loose(F, out < 0.06 ? 0 : Math.max(0, Math.min(1, out + bend)), seed)
      if (s) {
        const [a, b, c, d] = [u + s.gap, end - s.gap, v + s.gap, v + SLAB.deep - s.gap]
        F.quad(
          [a, c, s.z],
          [b, c, s.z],
          [b, d, s.z],
          [a, d, s.z],
          stoneAt(stone, cu, cv, seed + 5).lerp(DUST, s.dirt),
        )
      }
      u = end
    }
  }
  const rows = Math.floor(l / SLAB.deep)
  for (let r = 0; r < rows; r++) {
    const v = -l / 2 + r * SLAB.deep
    if (v + SLAB.deep > laid + 0.1) break
    // Beside the whole paving only its two sides; a row across its end laps under it.
    if (v < v0 - 0.01 || v + SLAB.deep > v1 + 0.01) row(v, -w / 2, w / 2, r)
    else {
      row(v, -w / 2, u0, r)
      row(v, u1, w / 2, r + 0.5)
    }
  }
  F.b.look = look
}

/**
 * Paving round a theatre's curve, its rows keeping to it, from `r0` out to `r1` metres and
 * between two angles, giving out into the earth over its last `frays`; with `arms`, straight
 * lengths of it between the buildings beyond.
 */
export interface CurvedSquare {
  r: number
  frays: number
  arms?: { at: [number, number]; size: [number, number]; turn: number }[]
}

/** How high it lies: under a square's (`squarePaving`), which it runs on into. */
const ROUND_Z = 0.07

export const curvedPaving = (
  F: Frame,
  r0: number,
  { r: r1, frays, arms = [] }: CurvedSquare,
  [a0, a1]: [number, number],
  stone: THREE.Color,
) => {
  const { look } = F.b
  const on = (r: number, a: number) => [Math.cos(a) * r, Math.sin(a) * r]
  const whole = Math.floor((r1 - frays - r0) / PATCH) * PATCH + r0
  const n = Math.round(((a1 - a0) * r0) / PATCH)
  F.b.look = SKIN.paving * 10 + IN_FIELD
  for (let r = r0; r < whole - 0.1; r += PATCH)
    for (let k = 0; k < n; k++) {
      const [a, b] = [k, k + 1].map((i) => a0 + ((a1 - a0) * i) / n)
      // Its rows count out from the curve, and its slabs lie along it.
      const p = (q: number, t: number) => [...on(q, t), ROUND_Z, q - r0, t * r0, 0]
      const [u, v] = on(r, a)
      F.skinQuad(
        p(r, a),
        p(r + PATCH, a),
        p(r + PATCH, b),
        p(r, b),
        stoneAt(stone, u, v, k * 7.1 + r * 3.3),
      )
    }
  for (let r = whole, j = 0; r < r1; r += SLAB.deep, j++) {
    const slabs = Math.round(((a1 - a0) * r) / 1.7)
    for (let k = 0; k < slabs; k++) {
      const [a, b] = [k, k + 1].map((i) => a0 + ((a1 - a0) * i) / slabs)
      const [u, v] = on(r, a)
      const out = (r - whole) / (r1 - whole)
      const seed = j * 811 + k * 5.7
      const bend = 0.22 * Math.sin(a * 9 + 2 * Math.sin(a * 5))
      const s = loose(F, out < 0.06 ? 0 : Math.max(0, Math.min(1, out + bend)), seed)
      if (!s) continue
      const [q0, q1, t] = [r + s.gap, r + SLAB.deep - s.gap, s.gap / r]
      const p = (q: number, c: number) => [...on(q, c), s.z - 0.1 + ROUND_Z]
      F.quad(
        p(q0, a + t),
        p(q1, a + t),
        p(q1, b - t),
        p(q0, b - t),
        stoneAt(stone, u, v, seed + 5).lerp(DUST, s.dirt),
      )
    }
  }
  F.b.look = look
  // Square to the buildings either side of them; just under the curve's where they meet.
  for (const { at, size, turn } of arms) {
    const S = F.sub(at[0], at[1], (turn * Math.PI) / 180)
    const [m, k] = size.map((x) => Math.ceil(x / PATCH))
    const [du, dv] = [size[0] / m, size[1] / k]
    for (let i = 0; i < m; i++)
      for (let j = 0; j < k; j++) {
        const [u, v] = [i * du - size[0] / 2, j * dv - size[1] / 2]
        S.paved(
          u,
          u + du,
          v,
          v + dv,
          ROUND_Z - 0.02,
          stoneAt(stone, u + at[0], v, i * 31 + j * 7),
          true,
        )
      }
  }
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
