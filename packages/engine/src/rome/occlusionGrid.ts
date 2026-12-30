/**
 * The grid the model of Rome's soft shading is read from (ModelLayer `Occlusion`):
 * the height of whatever stands in each cell, over its ground, blurred at two reaches.
 * Pure, so it can be built off the main thread (occlusionWorker.ts).
 */

import { free } from './free.ts'

/** The grid's cell, metres, the reach of its two blurs, cells, and its height step, metres. */
export const OCC_CELL_M = 2
export const OCC_BLUR = [2, 6]
export const OCC_STEP_M = 0.2

export interface GridFrame {
  nx: number
  ny: number
  x0: number
  y0: number
}

/** The grid over an extent, plane metres (x0, y0, x1, y1), with room round it for the blur. */
export function gridOver([x0, y0, x1, y1]: ArrayLike<number> &
  Iterable<number>): GridFrame {
  const pad = OCC_CELL_M * OCC_BLUR[1] * 3
  return {
    nx: Math.ceil((x1 - x0 + 2 * pad) / OCC_CELL_M),
    ny: Math.ceil((y1 - y0 + 2 * pad) / OCC_CELL_M),
    x0: x0 - pad,
    y0: y0 - pad,
  }
}

/**
 * The tops a grid is made from, without what adds nothing to it: what is not over the
 * ground, and, of the triangles that lie whole in one cell and stand for the same years,
 * all but the highest. Most of the city's are such, its mouldings and statues, and the
 * grid of every year is the same without them.
 */
export function thinTops(runs: Float32Array[], { nx, x0, y0 }: GridFrame): Float32Array {
  const count = runs.reduce((sum, t) => sum + t.length / 11, 0)
  // Where each kept lies, its run and its place in it, in the order they were built.
  const [run, at] = [new Uint16Array(count), new Uint32Array(count)]
  let size = 1024
  while (size < count * 1.3) size *= 2
  const slots = new Int32Array(size).fill(-1)
  const highest = (t: Float32Array, i: number) => Math.max(t[i + 2], t[i + 5], t[i + 8])
  const cellAt = (t: Float32Array, i: number) =>
    Math.floor((t[i + 1] - y0) / OCC_CELL_M) * nx + Math.floor((t[i] - x0) / OCC_CELL_M)
  let kept = 0
  runs.forEach((t, r) => {
    for (let i = 0; i < t.length; i += 11) {
      const h = highest(t, i)
      if (h <= 0) continue
      const cell = cellAt(t, i)
      if (cellAt(t, i + 3) === cell && cellAt(t, i + 6) === cell) {
        const mix =
          Math.imul(cell, 73856093) ^
          Math.imul(t[i + 9], 19349663) ^
          Math.imul(t[i + 10], 83492791)
        let k = (mix ^ (mix >>> 15)) & (size - 1)
        for (; slots[k] >= 0; k = (k + 1) & (size - 1)) {
          const [u, j] = [runs[run[slots[k]]], at[slots[k]]]
          if (cellAt(u, j) === cell && u[j + 9] === t[i + 9] && u[j + 10] === t[i + 10])
            break
        }
        const like = slots[k]
        if (like >= 0) {
          if (h > highest(runs[run[like]], at[like])) [run[like], at[like]] = [r, i]
          continue
        }
        slots[k] = kept
      }
      run[kept] = r
      at[kept++] = i
    }
  })
  const out = new Float32Array(kept * 11)
  for (let k = 0; k < kept; k++) {
    const t = runs[run[k]]
    for (let c = 0; c < 11; c++) out[k * 11 + c] = t[at[k] + c]
  }
  free(run, at, slots)
  return out
}

/**
 * The grid for a year, from the tops (Builder `tops`: triangles as x, y, height ×3,
 * then their years): `raw`, the height in each cell, and `data`, the two blurs as
 * bytes of OCC_STEP_M, interleaved.
 */
export function shadeGrid(tops: ArrayLike<number>, f: GridFrame, year: number) {
  const { nx, ny, x0, y0 } = f
  const grid = new Float32Array(nx * ny)
  const mark = (x: number, y: number, h: number) => {
    const k = Math.floor(y) * nx + Math.floor(x)
    if (grid[k] < h) grid[k] = h
  }
  for (let i = 0; i < tops.length; i += 11) {
    if (year < tops[i + 9] || year > tops[i + 10]) continue
    const ax = (tops[i] - x0) / OCC_CELL_M
    const ay = (tops[i + 1] - y0) / OCC_CELL_M
    const bx = (tops[i + 3] - x0) / OCC_CELL_M
    const by = (tops[i + 4] - y0) / OCC_CELL_M
    const qx = (tops[i + 6] - x0) / OCC_CELL_M
    const qy = (tops[i + 7] - y0) / OCC_CELL_M
    const h = Math.max(tops[i + 2], tops[i + 5], tops[i + 8])
    if (h <= 0) continue
    mark(ax, ay, h)
    mark(bx, by, h)
    mark(qx, qy, h)
    const area = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax)
    if (Math.abs(area) < 1e-6) continue
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx, qx)))
    const i1 = Math.min(nx - 1, Math.ceil(Math.max(ax, bx, qx)))
    const j0 = Math.max(0, Math.floor(Math.min(ay, by, qy)))
    const j1 = Math.min(ny - 1, Math.ceil(Math.max(ay, by, qy)))
    for (let j = j0; j <= j1; j++) {
      const py = j + 0.5
      for (let ii = i0; ii <= i1; ii++) {
        const px = ii + 0.5
        const w0 = ((bx - px) * (qy - py) - (by - py) * (qx - px)) / area
        const w1 = ((qx - px) * (ay - py) - (qy - py) * (ax - px)) / area
        if (w0 < 0 || w1 < 0 || w0 + w1 > 1) continue
        const k = j * nx + ii
        if (grid[k] < h) grid[k] = h
      }
    }
  }
  const data = new Uint8Array(nx * ny * 2)
  const [out, tmp] = [new Float32Array(grid.length), new Float32Array(grid.length)]
  for (const [c, r] of OCC_BLUR.entries()) {
    blur(grid, tmp, out, nx, ny, r)
    blur(out, tmp, out, nx, ny, r)
    for (let k = 0; k < out.length; k++)
      data[k * 2 + c] = Math.min(255, Math.round(out[k] / OCC_STEP_M))
  }
  free(out, tmp)
  return { raw: grid, data }
}

/**
 * A box blur of a grid, `r` cells either way, across into `tmp` and then down into
 * `out` (which may be `src`). Down the columns it goes a row at a time, keeping each
 * column's running sum, so it reads the grid in order.
 */
function blur(
  src: Float32Array,
  tmp: Float32Array,
  out: Float32Array,
  nx: number,
  ny: number,
  r: number,
) {
  const n = 2 * r + 1
  for (let j = 0; j < ny; j++) {
    const row = j * nx
    const last = row + nx - 1
    let sum = 0
    for (let i = -r; i <= r; i++) sum += src[row + Math.min(nx - 1, Math.max(0, i))]
    // Clamped to the row's ends only near them.
    let i = 0
    for (; i < nx && i - r <= 0; i++) {
      tmp[row + i] = sum / n
      sum += src[Math.min(last, row + i + r + 1)] - src[row]
    }
    for (; i + r + 1 <= nx - 1; i++) {
      tmp[row + i] = sum / n
      sum += src[row + i + r + 1] - src[row + i - r]
    }
    for (; i < nx; i++) {
      tmp[row + i] = sum / n
      sum += src[last] - src[row + i - r]
    }
  }
  const sums = new Float64Array(nx)
  for (let j = -r; j <= r; j++) {
    const row = Math.min(ny - 1, Math.max(0, j)) * nx
    for (let i = 0; i < nx; i++) sums[i] += tmp[row + i]
  }
  for (let j = 0; j < ny; j++) {
    const row = j * nx
    const add = Math.min(ny - 1, j + r + 1) * nx
    const drop = Math.max(0, j - r) * nx
    for (let i = 0; i < nx; i++) {
      out[row + i] = sums[i] / n
      sums[i] += tmp[add + i] - tmp[drop + i]
    }
  }
}
