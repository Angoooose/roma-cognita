import { eachMoved } from './dug.ts'
import type { Ground } from './PlanLayer.ts'

/** A block's side, metres. */
const BLOCK_M = 32

/**
 * How high the ground, and what stands on it, reach in each block of a coarse grid over
 * the model of Rome, so a ray from the eye can pass over the blocks it clears whole
 * (`firstMet`).
 */
export class Ceiling {
  private nx: number
  private ny: number
  private x0: number
  private y0: number
  private ground: Float32Array
  private tops: Float32Array

  /** Over `bounds`, plane metres: x0, y0, x1, y1. `floor` is the lowest the ground lies. */
  constructor(bounds: readonly number[], g: Ground, floor: number) {
    ;[this.x0, this.y0] = bounds
    this.nx = Math.ceil((bounds[2] - this.x0) / BLOCK_M)
    this.ny = Math.ceil((bounds[3] - this.y0) / BLOCK_M)
    this.ground = new Float32Array(this.nx * this.ny).fill(floor)
    this.tops = new Float32Array(this.nx * this.ny)
    const clamp = (v: number, n: number) => Math.min(n - 1, Math.max(0, v))
    for (let j = 0; j < this.ny; j++)
      for (let i = 0; i < this.nx; i++) {
        // Every height a point in the block is interpolated from, and one more round it.
        const col = (x: number) => Math.floor((x - g.x0) / g.texel - 0.5)
        const row = (y: number) => Math.floor((g.y1 - y) / g.texel - 0.5)
        const x = this.x0 + i * BLOCK_M
        const y = this.y0 + j * BLOCK_M
        const [i0, i1] = [clamp(col(x) - 1, g.width), clamp(col(x + BLOCK_M) + 2, g.width)]
        const [j0, j1] = [
          clamp(row(y + BLOCK_M) - 1, g.height),
          clamp(row(y) + 2, g.height),
        ]
        const k = j * this.nx + i
        for (let v = j0; v <= j1; v++)
          for (let u = i0; u <= i1; u++)
            this.ground[k] = Math.max(this.ground[k], g.heights[v * g.width + u])
      }
    // And as high as it comes in any year, a texel either way taking in the block beside it.
    for (const c of g.changes)
      eachMoved(c, g.width, (k, z) => {
        const x = g.x0 + ((k % g.width) + 0.5) * g.texel
        const y = g.y1 - (Math.floor(k / g.width) + 0.5) * g.texel
        for (const dx of [-g.texel, g.texel])
          for (const dy of [-g.texel, g.texel]) this.raise(x + dx, y + dy, z)
      })
  }

  /** Takes in a building raised from a level that may be over the ground at a point of it. */
  raise(x: number, y: number, base: number) {
    const i = Math.floor((x - this.x0) / BLOCK_M)
    const j = Math.floor((y - this.y0) / BLOCK_M)
    if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return
    const k = j * this.nx + i
    this.ground[k] = Math.max(this.ground[k], base)
  }

  /** Takes the heights standing in a year: a grid of `cell` metres from the same corner. */
  stand(raw: ArrayLike<number>, nx: number, ny: number, cell: number) {
    this.tops.fill(0)
    const per = BLOCK_M / cell
    for (let j = 0; j < ny; j++) {
      const row = Math.floor(j / per) * this.nx
      for (let i = 0; i < nx; i++) {
        const k = row + Math.floor(i / per)
        const h = raw[j * nx + i]
        if (h > this.tops[k]) this.tops[k] = h
      }
    }
  }

  /**
   * How far along a ray the block it is in at `x`, `y` lasts, if at that height, going
   * by `dz` a metre, it stays clear of all in it; 0 where it may not, or off the grid.
   * `grow` is how far the model has risen, `vex` how much the ground is drawn out.
   */
  clear(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    grow: number,
    vex: number,
  ) {
    const i = Math.floor((x - this.x0) / BLOCK_M)
    const j = Math.floor((y - this.y0) / BLOCK_M)
    if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return 0
    const k = j * this.nx + i
    const top = this.ground[k] * vex + this.tops[k] * grow + 0.01
    if (z <= top) return 0
    const out = (at: number, d: number, from: number, n: number) =>
      d > 0
        ? (from + (n + 1) * BLOCK_M - at) / d
        : d < 0
          ? (from + n * BLOCK_M - at) / d
          : Infinity
    return Math.min(
      out(x, dx, this.x0, i),
      out(y, dy, this.y0, j),
      dz < 0 ? (top - z) / dz : Infinity,
    )
  }
}

/**
 * The first of the distances `near`, `near + step`, … short of `far` for which `under`
 * holds; null if none. `clear` says how much further than one of them it cannot.
 */
export function firstMet(
  near: number,
  far: number,
  step: number,
  under: (t: number) => boolean,
  clear: (t: number) => number,
): number | null {
  for (let k = 0; near + k * step < far;) {
    const t = near + k * step
    const free = clear(t)
    if (free > step) {
      if (free === Infinity) return null
      k += Math.floor(free / step)
      continue
    }
    if (under(t)) return t
    k++
  }
  return null
}
