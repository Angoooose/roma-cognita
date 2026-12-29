import type { Mesh } from './builder.ts'
import { WHOLE_M } from './tiles.ts'

/**
 * The triangles of each known building, so that the very one under the cursor can be
 * found and lit: temples stand a few metres apart in their courts, too close for the
 * squares of ground they cover (footprints.ts) to tell which is pointed at.
 */
export interface Shapes {
  ids: string[]
  /** The corners of their triangles in the mesh, one building's after another's. */
  index: Uint32Array
  /** Where each building's begin, and last where they end. */
  starts: Uint32Array
  /**
   * The extent of each `CHUNK` of its triangles, a building's from its `first` on: least
   * and greatest x, y, ground and height over it, as in the mesh.
   */
  boxes: Float32Array
  first: Uint32Array
}

const BOX = 8
/** How many corners a box is drawn round: a colonnade is a hundred thousand triangles. */
const CHUNK = 3 * 256

/**
 * The shapes of buildings, each a run of the mesh's index as it was built, start to end:
 * read before the index is sorted into tiles.
 */
export function shapesOf(
  buildings: { id: string; from: number; to: number }[],
  { index, attributes }: Mesh,
): Shapes {
  const pos = attributes.position.array
  const ground = attributes.ground.array
  const starts = new Uint32Array(buildings.length + 1)
  buildings.forEach(({ from, to }, k) => (starts[k + 1] = starts[k] + to - from))
  const own = new Uint32Array(starts[buildings.length])
  const first = new Uint32Array(buildings.length + 1)
  buildings.forEach(
    ({ from, to }, k) => (first[k + 1] = first[k] + Math.ceil((to - from) / CHUNK)),
  )
  const boxes = new Float32Array(first[buildings.length] * BOX)
  for (let a = 0; a < boxes.length; a++) boxes[a] = a % 2 ? -Infinity : Infinity
  buildings.forEach(({ from, to }, k) => {
    own.set(index.subarray(from, to), starts[k])
    for (let i = from; i < to; i++) {
      const v = index[i]
      const n = first[k] + Math.floor((i - from) / CHUNK)
      const box = boxes.subarray(n * BOX, (n + 1) * BOX)
      for (let a = 0; a < 4; a++) {
        const at = a < 2 ? pos[v * 3 + a] : a === 2 ? ground[v] : pos[v * 3 + 2]
        box[a * 2] = Math.min(box[a * 2], at)
        box[a * 2 + 1] = Math.max(box[a * 2 + 1], at)
      }
    }
  })
  return { ids: buildings.map((b) => b.id), index: own, starts, boxes, first }
}

/** The longer side of the ground a building takes up, metres; null if it is not drawn. */
export function breadth(shapes: Shapes, id: string) {
  const span = extentOf(shapes, id)
  return span && Math.max(span[2] - span[0], span[3] - span[1])
}

/** The ground a building takes up, in the mesh's own metres: x0, y0, x1, y1; null if it is not drawn. */
export function extentOf({ ids, boxes, first }: Shapes, id: string) {
  const k = ids.indexOf(id)
  if (k < 0 || first[k] === first[k + 1]) return null
  const span = [Infinity, -Infinity, Infinity, -Infinity]
  for (let n = first[k]; n < first[k + 1]; n++)
    for (let a = 0; a < 4; a++)
      span[a] = (a % 2 ? Math.max : Math.min)(span[a], boxes[n * BOX + a])
  return [span[0], span[2], span[1], span[3]]
}

/** How the model stands: the year, how far it has risen, and how its ground is drawn out. */
export interface Stance {
  year: number
  grow: number
  vex: number
}

type Vec = readonly [number, number, number]

/** Finds the known building a ray meets first, in the mesh's own coordinates. */
export function striker(
  { ids, index, starts, boxes, first }: Shapes,
  attributes: Mesh['attributes'],
) {
  const pos = attributes.position.array
  const ground = attributes.ground.array
  const years = attributes.years.array
  const part = attributes.part.array

  /** Whether the ray `o`, `d` passes through a box nearer than `far`. */
  const enters = (n: number, o: Vec, d: Vec, far: number, { grow, vex }: Stance) => {
    const b = boxes.subarray(n * BOX, (n + 1) * BOX)
    const lo = [b[0], b[2], b[4] * vex + Math.min(0, b[6] * grow)]
    const hi = [b[1], b[3], b[5] * vex + Math.max(0, b[7] * grow)]
    let [near, end] = [0, far]
    for (let a = 0; a < 3; a++) {
      // Along a face of the box a division by nothing would compare as neither.
      const s = 1 / (d[a] || 1e-12)
      const [p, q] = [(lo[a] - o[a]) * s, (hi[a] - o[a]) * s]
      near = Math.max(near, Math.min(p, q))
      end = Math.min(end, Math.max(p, q))
    }
    return near <= end
  }

  return (o: Vec, d: Vec, at: Stance): { id: string; away: number } | null => {
    const { year, grow, vex } = at
    let found = -1
    let best = Infinity
    let k = 0
    for (let n = 0; n < first[ids.length]; n++) {
      while (n >= first[k + 1]) k++
      if (!enters(n, o, d, best, at)) continue
      const from = starts[k] + (n - first[k]) * CHUNK
      const to = Math.min(starts[k + 1], from + CHUNK)
      for (let i = from; i < to; i += 3) {
        const [a, b, c] = [index[i], index[i + 1], index[i + 2]]
        if (years[a * 4] > year || year > years[a * 4 + 1]) continue
        const [az, bz, cz] = [pos[a * 3 + 2], pos[b * 3 + 2], pos[c * 3 + 2]]
        const ax = pos[a * 3] - o[0]
        const ay = pos[a * 3 + 1] - o[1]
        const ah = ground[a] * vex + az * grow
        const e1x = pos[b * 3] - pos[a * 3]
        const e1y = pos[b * 3 + 1] - pos[a * 3 + 1]
        const e1z = ground[b] * vex + bz * grow - ah
        const e2x = pos[c * 3] - pos[a * 3]
        const e2y = pos[c * 3 + 1] - pos[a * 3 + 1]
        const e2z = ground[c] * vex + cz * grow - ah
        const px = d[1] * e2z - d[2] * e2y
        const py = d[2] * e2x - d[0] * e2z
        const pz = d[0] * e2y - d[1] * e2x
        const det = e1x * px + e1y * py + e1z * pz
        if (Math.abs(det) < 1e-9) continue
        const [tx, ty, tz] = [-ax, -ay, o[2] - ah]
        const u = (tx * px + ty * py + tz * pz) / det
        if (u < 0 || u > 1) continue
        const qx = ty * e1z - tz * e1y
        const qy = tz * e1x - tx * e1z
        const qz = tx * e1y - ty * e1x
        const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det
        if (v < 0 || u + v > 1) continue
        const t = (e2x * qx + e2y * qy + e2z * qz) / det
        if (t <= 0 || t >= best) continue
        // Part-built, or a burnt shell: only what is under its cut is there
        // (ModelLayer.ts `material`).
        const [y0, y1] = [years[a * 4 + 2], years[a * 4 + 3]]
        if (y0 <= year && year <= y1 && part[a * 2] < WHOLE_M) {
          const [p0, p1] = [part[a * 2], part[a * 2 + 1]]
          const done = Math.min(1, (year - y0 + 1) / (y1 - y0 + 1))
          const cut = p1 < -0.5 ? p0 : p0 + (p1 - p0) * done
          if (az + u * (bz - az) + v * (cz - az) > cut + 0.02) continue
        }
        best = t
        found = k
      }
    }
    return found < 0 ? null : { id: ids[found], away: best }
  }
}
