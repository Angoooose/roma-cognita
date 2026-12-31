import type { Mesh } from './builder.ts'
import { free } from './free.ts'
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
  const starts = new Uint32Array(buildings.length + 1)
  buildings.forEach(({ from, to }, k) => (starts[k + 1] = starts[k] + to - from))
  const own = new Uint32Array(starts[buildings.length])
  buildings.forEach(({ from, to }, k) => own.set(index.subarray(from, to), starts[k]))
  return boxed(
    buildings.map((b) => b.id),
    own,
    starts,
    attributes,
  )
}

/** Shapes, with the boxes round them worked out. */
function boxed(
  ids: string[],
  index: Uint32Array,
  starts: Uint32Array,
  { position, ground }: Mesh['attributes'],
): Shapes {
  const pos = position.array
  const first = new Uint32Array(ids.length + 1)
  ids.forEach(
    (_, k) => (first[k + 1] = first[k] + Math.ceil((starts[k + 1] - starts[k]) / CHUNK)),
  )
  const boxes = new Float32Array(first[ids.length] * BOX)
  for (let a = 0; a < boxes.length; a++) boxes[a] = a % 2 ? -Infinity : Infinity
  ids.forEach((_, k) => {
    for (let i = starts[k]; i < starts[k + 1]; i++) {
      const v = index[i]
      const box = (first[k] + Math.floor((i - starts[k]) / CHUNK)) * BOX
      for (let a = 0; a < 4; a++) {
        const at = a < 2 ? pos[v * 3 + a] : a === 2 ? ground.array[v] : pos[v * 3 + 2]
        boxes[box + a * 2] = Math.min(boxes[box + a * 2], at)
        boxes[box + a * 2 + 1] = Math.max(boxes[box + a * 2 + 1], at)
      }
    }
  })
  return { ids, index, starts, boxes, first }
}

/** Shapes with vertices of their own, to be kept once the city's are only on the GPU. */
export interface Pickable {
  shapes: Shapes
  attributes: Mesh['attributes']
}

/** The shapes of several parts of the city as one, each part of so many `vertices`. */
export function joinedShapes(parts: { shapes: Shapes; vertices: number }[]): Shapes {
  const total = (of: (s: Shapes) => number) => parts.reduce((n, p) => n + of(p.shapes), 0)
  const ids = parts.flatMap((p) => p.shapes.ids)
  const all: Shapes = {
    ids,
    index: new Uint32Array(total((s) => s.index.length)),
    starts: new Uint32Array(ids.length + 1),
    boxes: new Float32Array(total((s) => s.boxes.length)),
    first: new Uint32Array(ids.length + 1),
  }
  let [k, corners, boxes, before] = [0, 0, 0, 0]
  for (const { shapes: s, vertices } of parts) {
    for (let i = 0; i < s.index.length; i++) all.index[corners + i] = s.index[i] + before
    all.boxes.set(s.boxes, boxes * BOX)
    s.ids.forEach((_, i) => {
      all.starts[k + i + 1] = corners + s.starts[i + 1]
      all.first[k + i + 1] = boxes + s.first[i + 1]
    })
    k += s.ids.length
    corners += s.starts[s.ids.length]
    boxes += s.boxes.length / BOX
    before += vertices
    free(s.index)
  }
  return all
}

/** How far a corner may be moved in what is pointed at, metres: less than a hand can point. */
const PICK_M = 0.25
/** A building of no more corners than this, a statue or an altar, is kept as it is. */
const PLAIN = 3 * 1000

/**
 * The shapes of buildings to be pointed at. Each corner goes to the first in its cube of
 * space, `PICK_M` a side, that stands for the same years, and a triangle with two in one is
 * left out: the flutes and mouldings that most of them are cannot be told apart by pointing.
 */
export function pickable({ ids, index, starts }: Shapes, { attributes }: Mesh): Pickable {
  const { position, ground, years, part } = attributes
  const pos = position.array
  const n = ground.array.length
  // For each vertex, the one it goes to, and where that is among those kept; −1 until met.
  const as = new Int32Array(n).fill(-1)
  const at = new Int32Array(n).fill(-1)
  let size = 1024
  while (size < Math.min(n, index.length) * 1.3) size *= 2
  const table = new Int32Array(size).fill(-1)
  const cell = (v: number) => Math.floor(v / PICK_M)
  const alike = (a: number, b: number) => {
    for (let c = 0; c < 3; c++)
      if (cell(pos[a * 3 + c]) !== cell(pos[b * 3 + c])) return false
    if (cell(ground.array[a]) !== cell(ground.array[b])) return false
    for (let c = 0; c < 4; c++)
      if (years.array[a * 4 + c] !== years.array[b * 4 + c]) return false
    return (
      part.array[a * 2] === part.array[b * 2] &&
      part.array[a * 2 + 1] === part.array[b * 2 + 1]
    )
  }
  const firstLike = (v: number) => {
    if (as[v] >= 0) return as[v]
    let h =
      Math.imul(cell(pos[v * 3]), 73856093) ^
      Math.imul(cell(pos[v * 3 + 1]), 19349663) ^
      Math.imul(cell(pos[v * 3 + 2]), 83492791) ^
      Math.imul(years.array[v * 4] | 0, 49979687)
    h ^= h >>> 15
    let k = h & (size - 1)
    while (table[k] >= 0 && !alike(table[k], v)) k = (k + 1) & (size - 1)
    if (table[k] < 0) table[k] = v
    return (as[v] = table[k])
  }
  const own = new Uint32Array(index.length)
  const from = new Uint32Array(n)
  const ends = new Uint32Array(starts.length)
  let [left, count] = [0, 0]
  const take = (v: number) => {
    if (at[v] < 0) {
      from[count] = v
      at[v] = count++
    }
    own[left++] = at[v]
  }
  ids.forEach((_, k) => {
    const whole = starts[k + 1] - starts[k] <= PLAIN
    for (let i = starts[k]; i < starts[k + 1]; i += 3) {
      let [a, b, c] = [index[i], index[i + 1], index[i + 2]]
      if (!whole) {
        ;[a, b, c] = [firstLike(a), firstLike(b), firstLike(c)]
        if (a === b || b === c || c === a) continue
      }
      take(a)
      take(b)
      take(c)
    }
    ends[k + 1] = left
  })
  const kept: Mesh['attributes'] = {}
  for (const [name, a] of Object.entries({ position, ground, years, part })) {
    const array = new (a.array.constructor as Float32ArrayConstructor)(count * a.itemSize)
    for (let v = 0; v < count; v++)
      for (let c = 0; c < a.itemSize; c++)
        array[v * a.itemSize + c] = a.array[from[v] * a.itemSize + c]
    kept[name] = { array, itemSize: a.itemSize }
  }
  const shapes = boxed(ids, own.slice(0, left), ends, kept)
  free(as, at, table, own, from)
  return { shapes, attributes: kept }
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
