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
 * Returns the mesh's index with theirs after it, and gives each tile its runs of them
 * (`MeshTile.coarser`). The triangles left keep their order, so every run of the whole mesh
 * is a run of each.
 */
export function coarsen(mesh: Mesh, tiles: MeshTile[]): Uint32Array {
  const levels = levelsOf(mesh, tiles)
  const all = new Uint32Array(levels.reduce((sum, l) => sum + l.length, 0))
  let at = 0
  for (const l of levels) {
    all.set(l, at)
    at += l.length
    if (l !== mesh.index) free(l)
  }
  return all
}

/** The index of the mesh and of each coarser one. What finding them takes is let go of on return. */
function levelsOf({ index, attributes }: Mesh, tiles: MeshTile[]): Uint32Array[] {
  const pos = attributes.position.array
  const { ground, years, normal, skin, part, colour } = attributes
  const n = pos.length / 3
  /** The vertex each stands as, and the first in its cube. */
  const as = new Uint32Array(n)
  const cube = new Uint32Array(n)
  // Tables of our own: a Map of ten million takes many times as long.
  let size = 1024
  while (size < n * 1.3) size *= 2
  const mask = size - 1
  const cubes = new Int32Array(size)
  const looks = new Int32Array(size)
  const sameLook = (a: number, b: number, cell: number) => {
    if (facing(normal.array, a) !== facing(normal.array, b)) return false
    if (skin.array[a * 4] !== skin.array[b * 4]) return false
    for (let c = 1; c < 4; c++)
      if (Math.abs(skin.array[a * 4 + c] - skin.array[b * 4 + c]) > cell * 2) return false
    for (let c = 0; c < 3; c++)
      if (Math.abs(colour.array[a * 4 + c] - colour.array[b * 4 + c]) > SAME_COLOUR)
        return false
    for (let c = 0; c < 4; c++)
      if (years.array[a * 4 + c] !== years.array[b * 4 + c]) return false
    return (
      part.array[a * 2] === part.array[b * 2] &&
      part.array[a * 2 + 1] === part.array[b * 2 + 1]
    )
  }

  const levels: Uint32Array[] = [index]
  let from = index
  let length = index.length
  /** For each triangle of the whole mesh, how many before it are left. */
  const kept = new Uint32Array(index.length / 3 + 1)
  const whose = Uint32Array.from({ length: index.length / 3 }, (_, t) => t)
  // Those of the first level are all of them; of the next, those the last came down to.
  let vertices: Uint32Array | null = null
  for (const t of tiles) t.coarser = []
  for (const cell of CELLS_M) {
    cubes.fill(-1)
    looks.fill(-1)
    const at = (v: number, c: number) => Math.floor(pos[v * 3 + c] / cell)
    const count: number = vertices?.length ?? n
    const next = new Uint32Array(count)
    let firsts = 0
    for (let i = 0; i < count; i++) {
      const v = vertices ? vertices[i] : i
      const [x, y, z] = [at(v, 0), at(v, 1), at(v, 2)]
      const g = Math.floor(ground.array[v] / cell)
      let h =
        Math.imul(x, 73856093) ^
        Math.imul(y, 19349663) ^
        Math.imul(z, 83492791) ^
        Math.imul(g, 49979687)
      h ^= h >>> 15
      let k = h & mask
      for (let u = cubes[k]; u >= 0; u = cubes[(k = (k + 1) & mask)])
        if (
          at(u, 0) === x &&
          at(u, 1) === y &&
          at(u, 2) === z &&
          Math.floor(ground.array[u] / cell) === g
        )
          break
      if (cubes[k] < 0) cubes[k] = v
      cube[v] = cubes[k]
      h = Math.imul(cube[v], 2654435761) ^ (facing(normal.array, v) * 97)
      h ^= Math.imul(years.array[v * 4] | 0, 31) ^ (h >>> 15)
      k = h & mask
      for (let u = looks[k]; u >= 0; u = looks[(k = (k + 1) & mask)])
        if (cube[u] === cube[v] && sameLook(u, v, cell)) break
      if (looks[k] < 0) {
        looks[k] = v
        next[firsts++] = v
      }
      as[v] = looks[k]
    }
    const out = new Uint32Array(length)
    kept.fill(0)
    let left = 0
    for (let i = 0; i < length; i += 3) {
      const [a, b, c] = [from[i], from[i + 1], from[i + 2]]
      if (cube[a] === cube[b] || cube[b] === cube[c] || cube[c] === cube[a]) continue
      const t = whose[i / 3]
      kept[t + 1] = 1
      whose[left / 3] = t
      out[left++] = as[a]
      out[left++] = as[b]
      out[left++] = as[c]
    }
    for (let t = 1; t < kept.length; t++) kept[t] += kept[t - 1]
    const before = levels.reduce((sum, l) => sum + l.length, 0)
    const moved = (offset: number) => before + kept[offset / 3] * 3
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
    // Its own length, not the last level's.
    from = out.slice(0, left)
    free(out)
    length = left
    levels.push(from)
    if (vertices) free(vertices)
    vertices = next.slice(0, firsts)
    free(next)
  }
  free(as, cube, cubes, looks, kept, whose, vertices!)
  return levels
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
    const k = a.itemSize
    for (let v = 0; v < n; v++)
      for (let c = 0; c < k; c++) now[v * k + c] = was[from[v] * k + c]
    a.array = now
    free(was)
  }
  for (const list of [index, also])
    for (let i = 0; i < list.length; i++) list[i] = to[list[i]]
  free(to, from)
}

/** Which of six ways a vertex faces, by the longest part of its normal. */
function facing(n: ArrayLike<number>, v: number) {
  const [x, y, z] = [n[v * 3], n[v * 3 + 1], n[v * 3 + 2]]
  const [a, b, c] = [Math.abs(x), Math.abs(y), Math.abs(z)]
  return a >= b && a >= c ? (x < 0 ? 0 : 1) : b >= c ? (y < 0 ? 2 : 3) : z < 0 ? 4 : 5
}
