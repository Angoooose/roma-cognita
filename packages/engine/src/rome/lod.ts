import type { Mesh } from './builder.ts'
import { free } from './free.ts'
import type { MeshTile } from './tiles.ts'

/**
 * The sizes, metres, under which the city's coarser meshes leave shape out, each twice the
 * one before so that the cubes of one fill those of the next.
 */
export const CELLS_M = [0.4, 0.8, 1.6, 3.2]

/** How far apart two colours may be to pass for one, of 65535. */
const SAME_COLOUR = 700

/**
 * The coarser meshes of the city: the same vertices, joined by fewer triangles. Two thirds
 * of the city's triangles are less than two metres long, the mouldings, capitals and
 * statues of its monuments, and from over the city many fall in one pixel. A GPU shades at
 * least four pixels for each that shows, so they cost many times what the pixels do.
 *
 * Every vertex goes to the first in its cube of space, of a cell a side, that looks the
 * same way and is painted alike: of one house, one colour and the same years, and as near on
 * the paint as in space. A house's windows, doors and finish are drawn from a number of its
 * own, and a wall with a corner of its neighbour's would be scrambled by them. A triangle with
 * two corners in one cube is left out. So a wall or a roof keeps its shape, and a column becomes a post.
 *
 * What each comes to is found for a part of the city at a time (`levelsOf`), and then laid
 * out for all of it (`laid`).
 */
export interface Level {
  /** Its triangles' corners, among the vertices of the part. */
  index: Uint32Array
  /** Which triangle of the part each is, in order. */
  whose: Uint32Array
}

export function levelsOf({ index, attributes }: Mesh): Level[] {
  const pos = attributes.position.array
  const ground = attributes.ground.array
  const years = attributes.years.array
  const skin = attributes.skin.array
  const part = attributes.part.array
  const colour = attributes.colour.array
  const n = pos.length / 3
  const faces = new Uint8Array(n)
  for (let v = 0; v < n; v++) faces[v] = facing(attributes.normal.array, v)
  /** The vertex each stands as, and the first in its cube. */
  const as = new Uint32Array(n)
  const cube = new Uint32Array(n)
  const sameLook = (a: number, b: number, cell: number) => {
    if (faces[a] !== faces[b] || skin[a * 4] !== skin[b * 4]) return false
    for (let c = 1; c < 4; c++)
      if (Math.abs(skin[a * 4 + c] - skin[b * 4 + c]) > cell * 2) return false
    for (let c = 0; c < 3; c++)
      if (Math.abs(colour[a * 4 + c] - colour[b * 4 + c]) > SAME_COLOUR) return false
    for (let c = 0; c < 4; c++) if (years[a * 4 + c] !== years[b * 4 + c]) return false
    return part[a * 2] === part[b * 2] && part[a * 2 + 1] === part[b * 2 + 1]
  }

  const levels: Level[] = []
  let from: Level = {
    index,
    whose: Uint32Array.from({ length: index.length / 3 }, (_, t) => t),
  }
  // Those of the first level are all of them; of the next, those the last came down to.
  let vertices: Uint32Array | null = null
  for (const cell of CELLS_M) {
    const count: number = vertices?.length ?? n
    // Tables of our own: a Map of ten million takes many times as long.
    let size = 1024
    while (size < count * 1.3) size *= 2
    const mask = size - 1
    const cubes = new Int32Array(size).fill(-1)
    const looks = new Int32Array(size).fill(-1)
    const next = new Uint32Array(count)
    let firsts = 0
    for (let i = 0; i < count; i++) {
      const v = vertices ? vertices[i] : i
      const x = Math.floor(pos[v * 3] / cell)
      const y = Math.floor(pos[v * 3 + 1] / cell)
      const z = Math.floor(pos[v * 3 + 2] / cell)
      const g = Math.floor(ground[v] / cell)
      let h =
        Math.imul(x, 73856093) ^
        Math.imul(y, 19349663) ^
        Math.imul(z, 83492791) ^
        Math.imul(g, 49979687)
      h ^= h >>> 15
      let k = h & mask
      for (let u = cubes[k]; u >= 0; u = cubes[(k = (k + 1) & mask)])
        if (
          Math.floor(pos[u * 3] / cell) === x &&
          Math.floor(pos[u * 3 + 1] / cell) === y &&
          Math.floor(pos[u * 3 + 2] / cell) === z &&
          Math.floor(ground[u] / cell) === g
        )
          break
      if (cubes[k] < 0) cubes[k] = v
      const own = (cube[v] = cubes[k])
      h = Math.imul(own, 2654435761) ^ (faces[v] * 97)
      h ^= Math.imul(years[v * 4] | 0, 31) ^ (h >>> 15)
      k = h & mask
      for (let u = looks[k]; u >= 0; u = looks[(k = (k + 1) & mask)])
        if (cube[u] === own && sameLook(u, v, cell)) break
      if (looks[k] < 0) {
        looks[k] = v
        next[firsts++] = v
      }
      as[v] = looks[k]
    }
    const out = new Uint32Array(from.index.length)
    const whose = new Uint32Array(from.whose.length)
    let left = 0
    for (let t = 0; t < from.whose.length; t++) {
      const a = from.index[t * 3]
      const b = from.index[t * 3 + 1]
      const c = from.index[t * 3 + 2]
      if (cube[a] === cube[b] || cube[b] === cube[c] || cube[c] === cube[a]) continue
      whose[left] = from.whose[t]
      out[left * 3] = as[a]
      out[left * 3 + 1] = as[b]
      out[left * 3 + 2] = as[c]
      left++
    }
    if (!levels.length) free(from.whose)
    // Their own length, not the last level's.
    from = { index: out.slice(0, left * 3), whose: whose.slice(0, left) }
    levels.push(from)
    if (vertices) free(vertices)
    vertices = next.slice(0, firsts)
    free(cubes, looks, next, out, whose)
  }
  free(as, cube, faces, vertices!)
  return levels
}

/** A part of the city: its coarser meshes, and how many vertices and triangles it has. */
export interface Levelled {
  levels: Level[]
  vertices: number
  triangles: number
}

/**
 * The mesh's index with those of the coarser meshes after it, giving each tile its runs of
 * them (`MeshTile.coarser`). The mesh is the `parts`' joined, one after another, and its
 * triangles then sorted into tiles, the one at t going to `place[t]`. The coarser meshes'
 * are put in the same order, so every run of the whole mesh is a run of each.
 */
export function laid(
  index: Uint32Array,
  tiles: MeshTile[],
  parts: Levelled[],
  place: Uint32Array,
): Uint32Array {
  const sizes = CELLS_M.map((_, l) =>
    parts.reduce((sum, p) => sum + p.levels[l].index.length, 0),
  )
  const all = new Uint32Array(sizes.reduce((a, b) => a + b, index.length))
  all.set(index)
  for (const t of tiles) t.coarser = []
  /** Where in `corners` the triangle put at each place is, or −1 if it is left out. */
  const which = new Int32Array(place.length)
  /** For each triangle of the whole mesh, how many before it are left. */
  const kept = new Uint32Array(place.length + 1)
  let before = index.length
  sizes.forEach((size, l) => {
    const corners = new Uint32Array(size)
    which.fill(-1)
    let [at, vertices, triangles] = [0, 0, 0]
    for (const p of parts) {
      const { index: own, whose } = p.levels[l]
      for (let i = 0; i < own.length; i++) corners[at * 3 + i] = own[i] + vertices
      for (let t = 0; t < whose.length; t++) which[place[triangles + whose[t]]] = at + t
      at += whose.length
      vertices += p.vertices
      triangles += p.triangles
      free(own, whose)
    }
    let left = 0
    for (let t = 0; t < which.length; t++) {
      kept[t] = left
      const k = which[t] * 3
      if (k < 0) continue
      const o = before + left * 3
      all[o] = corners[k]
      all[o + 1] = corners[k + 1]
      all[o + 2] = corners[k + 2]
      left++
    }
    kept[which.length] = left
    free(corners)
    const base = before
    const moved = (offset: number) => base + kept[offset / 3] * 3
    for (const t of tiles) {
      const start = moved(t.start)
      t.coarser!.push({
        ...t,
        coarser: undefined,
        start,
        count: moved(t.start + t.count) - start,
        starts: t.starts.map(moved),
        passing: t.passing
          .map((p) => ({ ...p, start: moved(p.start), end: moved(p.end) }))
          .filter((p) => p.end > p.start),
      })
    }
    before += size
  })
  free(which, kept)
  return all
}

/** `levelsOf` and `laid` for a whole mesh already sorted into tiles. */
export function coarsen(mesh: Mesh, tiles: MeshTile[]): Uint32Array {
  const triangles = mesh.index.length / 3
  const part = {
    levels: levelsOf(mesh),
    vertices: mesh.attributes.ground.array.length,
    triangles,
  }
  const place = Uint32Array.from({ length: triangles }, (_, t) => t)
  return laid(mesh.index, tiles, [part], place)
}

/**
 * Puts a mesh's vertices in the order its triangles call for them, those of the coarsest
 * first, and the corners in `also` with them. The few that a coarse mesh draws are then side
 * by side, and not one here and there among millions, each fetched on its own.
 */
export function inOrder({ index, attributes }: Mesh, tiles: MeshTile[], also: Uint32Array) {
  const n = attributes.position.array.length / 3
  const to = new Int32Array(n).fill(-1)
  const from = new Uint32Array(n)
  let count = 0
  const take = (a: number, b: number) => {
    for (let i = a; i < b; i++)
      if (to[index[i]] < 0) {
        from[count] = index[i]
        to[index[i]] = count++
      }
  }
  for (let level = CELLS_M.length; level > 0; level--)
    for (const { coarser } of tiles) {
      const t = coarser![level - 1]
      take(t.start, t.start + t.count)
    }
  for (const t of tiles) take(t.start, t.start + t.count)
  for (let v = 0; v < n; v++)
    if (to[v] < 0) {
      from[count] = v
      to[v] = count++
    }
  for (const a of Object.values(attributes)) {
    const was = a.array as Float32Array
    const now = new (was.constructor as Float32ArrayConstructor)(was.length)
    // As whole numbers of one kind, whatever they are: one loop, that the engine need
    // compile only once, over the longest words the vertex is a multiple of.
    const bytes = a.itemSize * was.BYTES_PER_ELEMENT
    const word = bytes % 4 ? Uint16Array : Uint32Array
    move(
      new word(
        was.buffer as ArrayBuffer,
        was.byteOffset,
        was.byteLength / word.BYTES_PER_ELEMENT,
      ),
      new word(now.buffer as ArrayBuffer),
      from,
      bytes / word.BYTES_PER_ELEMENT,
    )
    a.array = now
    free(was)
  }
  for (const list of [index, also])
    for (let i = 0; i < list.length; i++) list[i] = to[list[i]]
  free(to, from)
}

/** Copies `k` numbers for each vertex, those of `from[v]` to v. */
function move<T extends Uint16Array | Uint32Array>(
  was: T,
  now: T,
  from: Uint32Array,
  k: number,
) {
  for (let v = 0; v < from.length; v++) {
    const f = from[v] * k
    for (let c = 0; c < k; c++) now[v * k + c] = was[f + c]
  }
}

/** Which of six ways a vertex faces, by the longest part of its normal. */
function facing(n: ArrayLike<number>, v: number) {
  const [x, y, z] = [n[v * 3], n[v * 3 + 1], n[v * 3 + 2]]
  const [a, b, c] = [Math.abs(x), Math.abs(y), Math.abs(z)]
  return a >= b && a >= c ? (x < 0 ? 0 : 1) : b >= c ? (y < 0 ? 2 : 3) : z < 0 ? 4 : 5
}
