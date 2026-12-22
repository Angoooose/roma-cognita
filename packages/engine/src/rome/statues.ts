import type * as THREE from 'three/webgpu'
import type { Frame } from './architecture.ts'
import { beam } from './works.ts'

/**
 * The statues and trophies that stood on the monuments, as shapes of a few dozen
 * triangles: enough to tell a horse from a man, and a man in a toga from a hero with a
 * spear, from the nearest the map goes. Each faces +v of the frame it is given
 * (`Frame.sub` turns one), standing on `z` at (0, 0).
 */

/** A tapering bar of `n` sides from `a` to `b`, its radii there `ra` and `rb`, both ends closed. */
function limb(
  F: Frame,
  a: number[],
  b: number[],
  ra: number,
  rb: number,
  n: number,
  col: THREE.Color,
) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len = Math.hypot(d[0], d[1], d[2]) || 1
  const [x, y, z] = d.map((k) => k / len)
  // Two axes across it: one level, one square to that.
  const flat = Math.hypot(x, y)
  const e1 = flat > 0.05 ? [-y / flat, x / flat, 0] : [1, 0, 0]
  const e2 = [y * e1[2] - z * e1[1], z * e1[0] - x * e1[2], x * e1[1] - y * e1[0]]
  const at = (p: number[], r: number, k: number) => {
    const t = (k / n) * Math.PI * 2
    return p.map((c, i) => c + (e1[i] * Math.cos(t) + e2[i] * Math.sin(t)) * r)
  }
  for (let k = 0; k < n; k++) {
    F.quad(at(a, ra, k), at(a, ra, k + 1), at(b, rb, k + 1), at(b, rb, k), col)
    F.tri(a, at(a, ra, k), at(a, ra, k + 1), col)
    F.tri(b, at(b, rb, k), at(b, rb, k + 1), col)
  }
}

/** A horse `h` high at the shoulder, one forefoot raised, or its head down to `drinking`. */
export function horse(F: Frame, z: number, h: number, col: THREE.Color, drinking = false) {
  const at = (u: number, v: number, k: number) => [u * h, v * h, z + k * h]
  // The barrel, the quarters and the chest.
  limb(F, at(0, -0.42, 0.8), at(0, 0.05, 0.76), 0.17 * h, 0.17 * h, 8, col)
  limb(F, at(0, 0.05, 0.76), at(0, 0.42, 0.8), 0.17 * h, 0.15 * h, 8, col)
  const [poll, nose] = drinking
    ? [at(0, 0.86, 0.6), at(0, 0.98, 0.26)]
    : [at(0, 0.66, 1.3), at(0, 0.95, 1.12)]
  limb(F, at(0, 0.3, 0.84), poll, 0.15 * h, 0.075 * h, 6, col)
  limb(F, poll, nose, 0.085 * h, 0.045 * h, 6, col)
  for (const [u, v, lifted] of [
    [-0.1, 0.36, !drinking],
    [0.1, 0.33, false],
    [-0.1, -0.4, false],
    [0.1, -0.36, false],
  ] as const) {
    const knee = lifted ? at(u, v + 0.2, 0.5) : at(u, v + 0.02, 0.38)
    const foot = lifted ? at(u, v + 0.12, 0.24) : at(u, v, 0)
    limb(F, at(u, v, 0.72), knee, 0.075 * h, 0.042 * h, 5, col)
    limb(F, knee, foot, 0.042 * h, 0.04 * h, 5, col)
  }
  limb(F, at(0, -0.55, 0.88), at(0, -0.68, 0.36), 0.045 * h, 0.03 * h, 5, col)
}

/** A man `h` high in a toga, his right hand out before him as a speaker's is. */
export function togatus(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
) {
  const at = (x: number, y: number, k: number) => [u + x * h, v + y * h, z + k * h]
  limb(F, at(0, 0, 0), at(0, 0, 0.45), 0.15 * h, 0.13 * h, 7, col)
  limb(F, at(0, 0, 0.45), at(0, 0, 0.8), 0.13 * h, 0.13 * h, 7, col)
  limb(F, at(0, 0, 0.8), at(0, 0, 0.88), 0.11 * h, 0.04 * h, 7, col)
  limb(F, at(0, 0.01, 0.86), at(0, 0.01, 1), 0.065 * h, 0.05 * h, 6, col)
  // Seen from in front his right hand is on the left.
  beam(F, at(0.12, 0, 0.77), at(0.17, 0.06, 0.56), 0.075 * h, col)
  beam(F, at(0.17, 0.06, 0.56), at(0.15, 0.27, 0.62), 0.055 * h, col)
  beam(F, at(-0.12, 0, 0.77), at(-0.14, 0.12, 0.5), 0.09 * h, col)
}

/** A youth `h` high in a short cloak, his weight on one leg, a spear upright in his hand. */
export function spearman(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
) {
  const at = (x: number, y: number, k: number) => [u + x * h, v + y * h, z + k * h]
  limb(F, at(-0.06, 0, 0), at(-0.05, 0, 0.5), 0.04 * h, 0.075 * h, 5, col)
  limb(F, at(0.09, 0.05, 0), at(0.05, 0, 0.5), 0.04 * h, 0.075 * h, 5, col)
  limb(F, at(0, 0, 0.47), at(0, 0, 0.82), 0.1 * h, 0.13 * h, 7, col)
  limb(F, at(0, -0.09, 0.4), at(0, -0.05, 0.84), 0.12 * h, 0.09 * h, 5, col)
  limb(F, at(0, 0, 0.8), at(0, 0, 0.93), 0.05 * h, 0.065 * h, 6, col)
  // The cap of a son of Leda.
  limb(F, at(0, 0, 0.93), at(0, 0, 1.03), 0.075 * h, 0.015 * h, 6, col)
  beam(F, at(-0.13, 0, 0.78), at(-0.25, 0.04, 0.66), 0.065 * h, col)
  beam(F, at(-0.25, 0.04, 0.66), at(-0.27, 0.08, 0.86), 0.055 * h, col)
  beam(F, at(-0.27, 0.09, 0), at(-0.27, 0.09, 1.2), 0.028 * h, col)
  beam(F, at(0.13, 0, 0.78), at(0.2, 0.06, 0.5), 0.06 * h, col)
}

/** A man on horseback, his right hand raised, the horse `h` high at the shoulder. */
export function rider(F: Frame, z: number, h: number, col: THREE.Color) {
  horse(F, z, h, col)
  const at = (u: number, v: number, k: number) => [u * h, v * h, z + k * h]
  for (const s of [-1, 1]) {
    limb(F, at(s * 0.08, -0.02, 1), at(s * 0.23, 0.16, 0.74), 0.08 * h, 0.05 * h, 5, col)
    limb(F, at(s * 0.23, 0.16, 0.74), at(s * 0.22, 0.08, 0.42), 0.05 * h, 0.035 * h, 5, col)
  }
  limb(F, at(0, -0.04, 0.94), at(0, 0, 1.4), 0.12 * h, 0.14 * h, 7, col)
  limb(F, at(0, 0, 1.4), at(0, 0.01, 1.63), 0.06 * h, 0.07 * h, 6, col)
  beam(F, at(0.14, 0, 1.36), at(0.26, 0.16, 1.4), 0.075 * h, col)
  beam(F, at(0.26, 0.16, 1.4), at(0.24, 0.34, 1.52), 0.06 * h, col)
  beam(F, at(-0.14, 0, 1.36), at(-0.12, 0.2, 1.12), 0.07 * h, col)
}

/**
 * The beak of a warship hung on a wall whose face is `v`, its middle at (u, z), `s` out
 * from it: the ram's three blades one over the other, and the prow's stem curling
 * up behind them.
 */
export function beak(
  F: Frame,
  u: number,
  v: number,
  z: number,
  s: number,
  col: THREE.Color,
) {
  const [root, tip] = [0.24 * s, 0.13 * s]
  for (const k of [-1, 0, 1]) {
    const zk = z + k * 0.17 * s
    const [h0, h1] = [0.07 * s, 0.035 * s]
    const [a, b, c, d] = [
      [u - root, v],
      [u + root, v],
      [u + tip, v + s],
      [u - tip, v + s],
    ]
    const on = (p: number[], dz: number) => [p[0], p[1], zk + dz]
    F.quad(on(a, h0), on(b, h0), on(c, h1), on(d, h1), col)
    F.quad(on(a, -h0), on(b, -h0), on(c, -h1), on(d, -h1), col)
    F.quad(on(b, -h0), on(b, h0), on(c, h1), on(c, -h1), col)
    F.quad(on(a, -h0), on(a, h0), on(d, h1), on(d, -h1), col)
    F.quad(on(d, -h1), on(c, -h1), on(c, h1), on(d, h1), col)
  }
  // The post the blades stand out from.
  beam(F, [u, v, z], [u, v + s * 0.86, z], 0.12 * s, col)
  beam(F, [u, v + 0.1 * s, z - 0.2 * s], [u, v + 0.1 * s, z + 0.24 * s], 0.2 * s, col)
  // The stem.
  beam(F, [u, v + 0.1 * s, z + 0.2 * s], [u, v + 0.42 * s, z + 0.5 * s], 0.16 * s, col)
  beam(F, [u, v + 0.42 * s, z + 0.5 * s], [u, v + 0.46 * s, z + 0.78 * s], 0.13 * s, col)
  beam(F, [u, v + 0.46 * s, z + 0.78 * s], [u, v + 0.3 * s, z + 0.92 * s], 0.1 * s, col)
}
