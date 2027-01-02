import type { Mesh, MeshAttribute } from './builder.ts'
import type { BuiltModel } from './buildModel.ts'
import type { MeshTile } from './tiles.ts'

/**
 * A district of the city as files, each a small tile of it at one level of detail, so that
 * a page need hold only what is in view (districtLayer.ts). They are cut from the very mesh
 * the page would build (scripts/bake-district.mts), with the triangles of every year.
 */

/** Some of the ground, in the model's own metres. */
export interface Area {
  x0: number
  y0: number
  x1: number
  y1: number
}

/**
 * The district baked: the Forum, the Capitol and the Palatine's edge, where the city is
 * densest in detail. Its sides lie on those of the tiles of the city's mesh (tiles.ts).
 */
export const DISTRICT: Area = { x0: -900, y0: -300, x1: 0, y1: 600 }
/** The side of its own tiles, metres. */
export const BAKED_TILE_M = 150

/** Whether a triangle whose first corner is here is the district's. */
export const within = ({ x0, y0, x1, y1 }: Area, x: number, y: number) =>
  x >= x0 && x < x1 && y >= y0 && y < y1

/** A tile of the district, as the list of them has it. */
export interface BakedTile {
  name: string
  min: MeshTile['min']
  max: MeshTile['max']
  works: Uint8Array
  /** Each level's file: what it takes on the GPU, bytes, and to fetch. */
  levels: { bytes: number; sent: number }[]
}

/** A file: one level of a tile, with vertices of its own. */
export interface BakedLevel {
  mesh: Omit<Mesh, 'index'> & { index: Uint16Array | Uint32Array }
  /** Where in its index each year's triangles are, as in the city's own tiles. */
  starts: Uint32Array
  passing: MeshTile['passing']
  /** The triangles of the known buildings in it, one building's after another's, to light them by. */
  own: { ids: string[]; starts: Uint32Array; index: Uint16Array | Uint32Array }
}

/** The city as a page that does not build it has it (`unbuilt`). */
export type Unbuilt = Omit<BuiltModel, 'pick'> & { pick: null }

/** What the page fetches first. */
export interface BakedList {
  area: Area
  tiles: BakedTile[]
}

const idsFor = (n: number, list: ArrayLike<number>) =>
  n < 0xffff ? Uint16Array.from(list) : Uint32Array.from(list)

/** Each level of a tile of the built city, the whole first. `ownerOf` gives a vertex's known building, or −1. */
export function cutTile(
  { mesh: { index, attributes }, shapes }: BuiltModel,
  whole: MeshTile,
  ownerOf: Int32Array,
): BakedLevel[] {
  return [whole, ...whole.coarser!].map((t) => {
    const to = new Map<number, number>()
    const local = new Uint32Array(t.count)
    for (let i = 0; i < t.count; i++) {
      const v = index[t.start + i]
      let k = to.get(v)
      if (k === undefined) to.set(v, (k = to.size))
      local[i] = k
    }
    const from = Uint32Array.from(to.keys())
    const kept = picked(attributes, from)
    const runs = new Map<number, number[]>()
    for (let i = 0; i < t.count; i += 3) {
      const k = ownerOf[index[t.start + i]]
      if (k < 0) continue
      let run = runs.get(k)
      if (!run) runs.set(k, (run = []))
      run.push(local[i], local[i + 1], local[i + 2])
    }
    const starts = new Uint32Array(runs.size + 1)
    const lists = [...runs.values()]
    lists.forEach((run, k) => (starts[k + 1] = starts[k] + run.length))
    return {
      mesh: { attributes: kept, index: idsFor(from.length, local) },
      starts: t.starts.map((s) => s - t.start),
      passing: t.passing.map((p) => ({
        ...p,
        start: p.start - t.start,
        end: p.end - t.start,
      })),
      own: {
        ids: [...runs.keys()].map((k) => shapes.ids[k]),
        starts,
        index: idsFor(from.length, lists.flat()),
      },
    }
  })
}

/**
 * A mesh without the triangles of an area, and only the vertices left. `starts`, where each
 * of its known buildings begins, its first triangles, are moved to where they then do.
 */
export function leftOf({ index, attributes }: Mesh, starts: Uint32Array, area: Area): Mesh {
  const pos = attributes.position.array
  const to = new Int32Array(pos.length / 3).fill(-1)
  const from = new Uint32Array(to.length)
  const left = new Uint32Array(index.length)
  let [count, at, k] = [0, 0, 0]
  for (let i = 0; i <= index.length; i += 3) {
    while (k < starts.length && starts[k] <= i) starts[k++] = at
    if (i === index.length || within(area, pos[index[i] * 3], pos[index[i] * 3 + 1]))
      continue
    for (let c = 0; c < 3; c++) {
      const v = index[i + c]
      if (to[v] < 0) {
        from[count] = v
        to[v] = count++
      }
      left[at++] = to[v]
    }
  }
  return {
    index: left.slice(0, at),
    attributes: picked(attributes, from.subarray(0, count)),
  }
}

/** The attributes of some of a mesh's vertices, in that order. */
function picked(attributes: Mesh['attributes'], from: Uint32Array): Mesh['attributes'] {
  return Object.fromEntries(
    Object.entries(attributes).map(([name, a]) => {
      const k = a.itemSize
      const array = new (a.array.constructor as Float32ArrayConstructor)(from.length * k)
      for (let i = 0; i < from.length; i++)
        for (let c = 0; c < k; c++) array[i * k + c] = a.array[from[i] * k + c]
      return [name, { ...a, array: array as MeshAttribute['array'] }]
    }),
  )
}

/** For each vertex of the built city, which of `shapes.ids` it is part of, or −1. */
export function owners({ mesh, shapes }: BuiltModel) {
  const out = new Int32Array(mesh.attributes.position.array.length / 3).fill(-1)
  shapes.ids.forEach((_, k) => {
    for (let i = shapes.starts[k]; i < shapes.starts[k + 1]; i++) out[shapes.index[i]] = k
  })
  return out
}

/**
 * The city as built but for its buildings' own mesh and what finds the one pointed at,
 * which is a file of its own: for a page that builds none of it.
 */
export const unbuilt = (model: BuiltModel): Unbuilt => ({
  ...model,
  pick: null,
  mesh: {
    index: new Uint32Array(0),
    attributes: Object.fromEntries(
      Object.entries(model.mesh.attributes).map(([name, a]) => [
        name,
        { ...a, array: a.array.slice(0, 0) },
      ]),
    ),
  },
  tiles: [],
  shapes: {
    ...model.shapes,
    index: new Uint32Array(0),
    starts: new Uint32Array(model.shapes.starts.length),
  },
})

const KINDS: Record<string, any> = {
  Float64Array,
  Float32Array,
  Float16Array: (globalThis as any).Float16Array,
  Int8Array,
  Int16Array,
  Int32Array,
  Uint8Array,
  Uint16Array,
  Uint32Array,
}

/**
 * Any value of plain objects and arrays of numbers as one run of bytes. An array of numbers
 * is laid out to be made small by any compressor: each number as its difference from the one
 * a row before (a vertex, a tree), and all their first bytes together, then all their second,
 * each column of the rows by itself.
 */
export function packed(value: unknown): Uint8Array {
  const parts: Uint8Array[] = []
  let at = 0
  const put = (v: any, row?: number): unknown => {
    if (ArrayBuffer.isView(v)) {
      const stride = row ?? rowOf(v as Uint8Array)
      const kind = v.constructor.name
      const bytes = laidOut(v as Uint8Array, stride)
      const out = { $: kind, at, n: (v as Uint8Array).length, k: stride }
      parts.push(bytes)
      at += bytes.length
      return out
    }
    if (Array.isArray(v)) return v.map((x) => put(x))
    if (!v || typeof v !== 'object') return v
    // A vertex's numbers are the row of its attributes, which is said beside them.
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [
        k,
        put(x, k === 'array' ? v.itemSize : undefined),
      ]),
    )
  }
  const head = new TextEncoder().encode(JSON.stringify(put(value)))
  const out = new Uint8Array(4 + head.length + at)
  new DataView(out.buffer).setUint32(0, head.length, true)
  out.set(head, 4)
  let to = 4 + head.length
  for (const p of parts) {
    out.set(p, to)
    to += p.length
  }
  return out
}

/** What `packed` made its bytes of. */
export function unpacked<T>(bytes: Uint8Array): T {
  const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true)
  const from = 4 + n
  const take = (v: any): any => {
    if (Array.isArray(v)) return v.map(take)
    if (!v || typeof v !== 'object') return v
    if (v.$) {
      const array = new KINDS[v.$](v.n)
      restore(bytes, from + v.at, array, v.k)
      return array
    }
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, take(x)]))
  }
  return take(JSON.parse(new TextDecoder().decode(bytes.subarray(4, from)))) as T
}

/** The longest row looked for. */
const ROW = 16

/** How many numbers make a row of an array: the count by which each is likest the row before's. */
function rowOf(a: Uint8Array) {
  const words = wordsOf(a)
  let [best, least] = [1, Infinity]
  for (let k = 1; k <= ROW; k++) {
    if (words.length % k) continue
    let cost = 0
    let seen = 0
    // Some from all along it: how it begins need not be how it goes on.
    const step = Math.max(1, Math.floor(words.length / 20000))
    for (let i = ROW; i < words.length; i += step, seen++)
      cost += 32 - Math.clz32(Math.abs((words[i] - words[i - k]) | 0))
    if (cost < least * 0.98) [best, least] = [k, cost]
  }
  return best
}

/** An array's numbers as whole ones of the same bytes, a long one as two. */
const wordsOf = (a: Uint8Array) =>
  new (a.BYTES_PER_ELEMENT >= 4
    ? Uint32Array
    : a.BYTES_PER_ELEMENT === 2
      ? Uint16Array
      : Uint8Array)(
    a.buffer as ArrayBuffer,
    a.byteOffset,
    a.byteLength / Math.min(4, a.BYTES_PER_ELEMENT),
  )

function laidOut(a: Uint8Array, stride: number) {
  const words = wordsOf(a)
  const size = words.BYTES_PER_ELEMENT
  const out = new Uint8Array(a.byteLength)
  const each = words.length / stride
  for (let c = 0, at = 0; c < stride; c++, at += each * size) {
    let last = 0
    for (let i = 0; i < each; i++) {
      const w = words[i * stride + c]
      // Zigzag, so that a small step down is a small number too.
      const d = ((w - last) << (32 - size * 8)) >> (32 - size * 8)
      last = w
      const z = (d << 1) ^ (d >> 31)
      for (let b = 0; b < size; b++) out[at + b * each + i] = z >>> (b * 8)
    }
  }
  return out
}

function restore(bytes: Uint8Array, from: number, a: Uint8Array, stride: number) {
  const words = wordsOf(a)
  const size = words.BYTES_PER_ELEMENT
  const each = words.length / stride
  for (let c = 0, at = from; c < stride; c++, at += each * size) {
    let last = 0
    for (let i = 0; i < each; i++) {
      let z = bytes[at + i]
      if (size > 1) z |= bytes[at + each + i] << 8
      if (size > 2) z |= (bytes[at + 2 * each + i] << 16) | (bytes[at + 3 * each + i] << 24)
      last = (last + ((z >>> 1) ^ -(z & 1))) | 0
      words[i * stride + c] = last
    }
  }
}
