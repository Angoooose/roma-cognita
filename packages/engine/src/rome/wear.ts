/**
 * The ground trodden bare round the houses of the quarters outside the wall (pipeline
 * model.ts `QUARTERS`), in the years they stand, and the mud of the cattle market, as one
 * field the ground's shader reads (shading.ts). Inside the wall all the ground is bare
 * already, and only the mud is drawn.
 *
 * That the ground of a crowded quarter was bare earth, and that beasts and spilt water
 * churned a stock market's, is inferred; how far each reaches is a guess.
 */
import { FIRST, LAST } from './tiles.ts'

export interface WearField {
  /**
   * Four bytes a texel; rows run north. The first and last years, from `FIRST`, that a house
   * near enough stands, then how bare the ground is by it, and how muddy, each 0–255.
   */
  data: Uint8Array
  /** Its south-west corner, plane metres, and its size in texels. */
  x0: number
  y0: number
  nx: number
  ny: number
}

/** A muddy place: its middle, plane metres, half its sides, its bearing and how muddy, 0–1. */
export interface Mire {
  at: readonly [number, number]
  half: readonly [number, number]
  bearing: number
  deep: number
}

type Years = readonly [from: number, to: number]
type Wall = readonly [a: readonly number[], b: readonly number[], years: Years]

/** A texel's side, metres. */
export const WEAR_TEXEL_M = 2
/** How far from a house the ground is quite bare, and where the grass has it back, metres. */
export const BARE_M = 4
export const GREEN_M = 9.5
/** How far past a mire its mud is trodden out, metres. */
const SPREAD_M = 4.5

const inRing = (x: number, y: number, ring: readonly (readonly number[])[]) => {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [ring[i], ring[j]]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

/** `quarters` are the outlines whose houses' walls, among all of `walls`, pack the ground. */
export function wearField(
  walls: Iterable<Wall>,
  quarters: readonly (readonly (readonly number[])[])[],
  mires: readonly Mire[] = [],
): WearField {
  const T = WEAR_TEXEL_M
  const boxes = quarters.map((ring) => {
    const [xs, ys] = [ring.map((p) => p[0]), ring.map((p) => p[1])]
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  })
  const near: Wall[] = []
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  const take = (x: number, y: number, r: number) => {
    x0 = Math.min(x0, x - r)
    y0 = Math.min(y0, y - r)
    x1 = Math.max(x1, x + r)
    y1 = Math.max(y1, y + r)
  }
  for (const wall of walls) {
    const [[ax, ay], , [from, to]] = wall
    if (to < FIRST || from > LAST) continue
    const inside = quarters.some((ring, k) => {
      const [bx0, by0, bx1, by1] = boxes[k]
      return ax > bx0 && ay > by0 && ax < bx1 && ay < by1 && inRing(ax, ay, ring)
    })
    if (!inside) continue
    near.push(wall)
    for (const [x, y] of [wall[0], wall[1]]) take(x, y, GREEN_M + T)
  }
  for (const { at, half } of mires)
    take(at[0], at[1], Math.hypot(half[0], half[1]) + SPREAD_M + T)
  if (x0 > x1) return { data: new Uint8Array([255, 0, 0, 0]), x0: 0, y0: 0, nx: 1, ny: 1 }
  const nx = Math.ceil((x1 - x0) / T)
  const ny = Math.ceil((y1 - y0) / T)
  const data = new Uint8Array(nx * ny * 4)
  for (let i = 0; i < data.length; i += 4) data[i] = 255
  /** Every texel within `r` of a box, with its middle. */
  const each = (
    [bx0, by0, bx1, by1]: number[],
    r: number,
    f: (x: number, y: number, at: number) => void,
  ) => {
    const [i0, i1] = [Math.floor((bx0 - r - x0) / T), Math.ceil((bx1 + r - x0) / T)]
    const [j0, j1] = [Math.floor((by0 - r - y0) / T), Math.ceil((by1 + r - y0) / T)]
    for (let j = Math.max(0, j0); j <= Math.min(ny - 1, j1); j++)
      for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i1); i++)
        f(x0 + (i + 0.5) * T, y0 + (j + 0.5) * T, (j * nx + i) * 4)
  }
  for (const [[ax, ay], [bx, by], years] of near) {
    const from = Math.max(FIRST, years[0]) - FIRST
    const to = Math.min(LAST, years[1]) - FIRST
    const [dx, dy] = [bx - ax, by - ay]
    const L2 = dx * dx + dy * dy || 1
    const box = [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)]
    each(box, GREEN_M, (x, y, at) => {
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2))
      const d = Math.hypot(x - ax - dx * t, y - ay - dy * t)
      if (d >= GREEN_M) return
      const bare = Math.round(255 * Math.min(1, (GREEN_M - d) / (GREEN_M - BARE_M)))
      data[at] = Math.min(data[at], from)
      data[at + 1] = Math.max(data[at + 1], to)
      data[at + 2] = Math.max(data[at + 2], bare)
    })
  }
  for (const { at: c, half, bearing, deep } of mires) {
    const [s, k] = [Math.sin(bearing), Math.cos(bearing)]
    const R = Math.hypot(half[0], half[1])
    each([c[0] - R, c[1] - R, c[0] + R, c[1] + R], SPREAD_M, (x, y, at) => {
      const [dx, dy] = [x - c[0], y - c[1]]
      const u = Math.max(0, Math.abs(dx * k - dy * s) - half[0])
      const v = Math.max(0, Math.abs(dx * s + dy * k) - half[1])
      const mud = deep * Math.max(0, 1 - Math.hypot(u, v) / SPREAD_M)
      data[at + 3] = Math.max(data[at + 3], Math.round(255 * mud))
    })
  }
  return { data, x0, y0, nx, ny }
}
