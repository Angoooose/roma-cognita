/**
 * Triangulates a tile's grid of heights with no more triangles than its relief needs:
 * large ones on the flat, small ones where it bends. A GPU shades every pixel a triangle's
 * edge crosses more than once, and the terrain's shader is most of the cost of a frame,
 * so a grid of quads a few pixels wide costs twice what the same ground does in few.
 *
 * It is a right-triangulated irregular network (Evans, Kirkpatrick & Townsend 2001),
 * built bottom up as in Mapbox's Martini: each triangle is split at the middle of its
 * long side while the ground there stands off it by more than a limit. An error is
 * carried up to every larger triangle it lies in, so two triangles either side of an
 * edge always agree whether it is split, and the mesh has no cracks.
 *
 * `size` is a grid's vertices a side, a power of two and one; its rows run from v = 0.
 */

/** How many of its largest triangles lie along a side of a tile, however flat it is. */
const LARGEST = 8

/** Each triangle's long side, a and b, as ax, ay, bx, by, coarse to fine. */
const tables = new Map<number, Uint16Array>()

function trianglesOf(size: number) {
  let t = tables.get(size)
  if (t) return t
  const side = size - 1
  const n = side * side * 2 - 2
  t = new Uint16Array(n * 4)
  for (let i = 0; i < n; i++) {
    let id = i + 2
    let [ax, ay, bx, by, cx, cy] = [0, 0, 0, 0, 0, 0]
    if (id & 1) bx = by = cx = side
    else ax = ay = cy = side
    while ((id >>= 1) > 1) {
      const mx = (ax + bx) >> 1
      const my = (ay + by) >> 1
      if (id & 1) {
        bx = ax
        by = ay
        ax = cx
        ay = cy
      } else {
        ax = bx
        ay = by
        bx = cx
        by = cy
      }
      cx = mx
      cy = my
    }
    t.set([ax, ay, bx, by], i * 4)
  }
  tables.set(size, t)
  return t
}

/** How far the ground stands off the mesh, at each vertex, if it is left out of it. */
export function gridErrors(heights: Float32Array, size: number) {
  const table = trianglesOf(size)
  const n = table.length / 4
  const parents = n - (size - 1) * (size - 1)
  const errors = new Float32Array(size * size)
  for (let i = n - 1; i >= 0; i--) {
    const ax = table[i * 4]
    const ay = table[i * 4 + 1]
    const bx = table[i * 4 + 2]
    const by = table[i * 4 + 3]
    const mx = (ax + bx) >> 1
    const my = (ay + by) >> 1
    const m = my * size + mx
    let e = Math.max(
      errors[m],
      Math.abs((heights[ay * size + ax] + heights[by * size + bx]) / 2 - heights[m]),
    )
    if (i < parents) {
      const cx = mx + my - ay
      const cy = my + ax - mx
      e = Math.max(
        e,
        errors[((ay + cy) >> 1) * size + ((ax + cx) >> 1)],
        errors[((by + cy) >> 1) * size + ((bx + cx) >> 1)],
      )
    }
    errors[m] = e
  }
  return errors
}

/**
 * The index of the mesh whose errors (`gridErrors`) are no more than `limit`, over the
 * vertices of `createGridGeometry` (TerrainTiles.ts): the grid's, and after them its
 * skirt's, one under each vertex of its edge.
 */
export function gridIndex(errors: Float32Array, size: number, limit: number) {
  const side = size - 1
  const largest = side / LARGEST
  const out: number[] = []
  const used = new Uint8Array(size * size)
  const split = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
  ) => {
    const mx = (ax + bx) >> 1
    const my = (ay + by) >> 1
    const across = Math.abs(ax - cx) + Math.abs(ay - cy)
    if (across > largest || (across > 1 && errors[my * size + mx] > limit)) {
      split(cx, cy, ax, ay, mx, my)
      split(bx, by, cx, cy, mx, my)
      return
    }
    const [a, b, c] = [ay * size + ax, by * size + bx, cy * size + cx]
    used[a] = used[b] = used[c] = 1
    // Anticlockwise from above, as the shadows on it need (rome/sun.ts).
    out.push(a, c, b)
  }
  split(0, 0, side, side, side, 0)
  split(side, side, 0, 0, 0, side)

  const ring = edgeOf(size)
  const skirt = size * size
  let last = 0
  for (let k = 1; k <= ring.length; k++) {
    const next = k % ring.length
    if (!used[ring[next]]) continue
    const [a, b, sa, sb] = [ring[last], ring[next], skirt + last, skirt + next]
    out.push(a, sa, b, b, sa, sb)
    last = next
  }
  return size * size + ring.length > 65535 ? new Uint32Array(out) : new Uint16Array(out)
}

/** The vertices round a grid's edge, once round anticlockwise from its first. */
export function edgeOf(size: number) {
  const side = size - 1
  const ring: number[] = []
  for (let c = 0; c < side; c++) ring.push(c)
  for (let r = 0; r < side; r++) ring.push(r * size + side)
  for (let c = side; c > 0; c--) ring.push(side * size + c)
  for (let r = side; r > 0; r--) ring.push(r * size)
  return ring
}

/** Indices per patch, in whole triangles. */
export const PATCH_INDICES = 1024 * 3

/** The index follows the split tree, so consecutive triangles cover a small patch.
 * Keep the original triangles and their order, including the skirt at the end. */
export function gridPatches(index: Uint16Array | Uint32Array, size: number) {
  const patches = []
  const ring = edgeOf(size)
  const n = size * size
  const side = size - 1
  for (let start = 0; start < index.length;) {
    const end = Math.min(start + PATCH_INDICES, index.length)
    let x0 = side,
      y0 = side,
      x1 = 0,
      y1 = 0
    for (let i = start; i < end; i++) {
      const v = index[i] < n ? index[i] : ring[index[i] - n]
      const x = v % size
      const y = Math.floor(v / size)
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
    patches.push({ start, end, x0: x0 / side, y0: y0 / side, x1: x1 / side, y1: y1 / side })
    start = end
  }
  return patches
}
