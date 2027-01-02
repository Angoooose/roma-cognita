import { EXAGGERATION, WINDOW } from '@roma-cognita/world'
import { type Mesh, RAW, SKIN } from './builder.ts'
import { free } from './free.ts'

/**
 * A run of the mesh's index, and the box its triangles lie in: local plane metres,
 * heights as built. `starts` is where the triangles of each slot of its order begin
 * (`slotOf`), and last where they end. `passing` lists the spans with both a first
 * and a last year inside the map. `runIn` and `passingIn` read them.
 */
export interface MeshTile {
  start: number
  count: number
  min: [number, number, number]
  max: [number, number, number]
  starts: Uint32Array
  passing: { start: number; end: number; from: number; to: number }[]
  /** 1 in each year something in it is cut off: part-built, or a site's ground at its edge (`cutOffIn`). */
  works: Uint8Array
  /** The same tile in each of the coarser meshes (lod.ts), finest first. */
  coarser?: MeshTile[]
}

/** A tile's side, metres: a close view takes in a few, the whole city some hundreds. */
const MESH_TILE_M = 300

/** The height a part reached (Builder `rise`) is over this, metres, if it is never cut off. */
export const WHOLE_M = 5e4

/** The map's years; outside them a tile is drawn as in the nearest. */
export const [FIRST, LAST] = WINDOW
const YEARS = LAST - FIRST + 1

/**
 * Where in its tile a triangle standing from year `from` to `to` is kept. What both
 * comes and goes on the map (scaffolds, a form a building had for a while) is first, by
 * its first year. The rest follows: what goes, by its last year, and then what comes, by
 * its first, so that what has gone and what is still to come are always the two ends of
 * it, and one run between them is all there is to draw.
 */
function slotOf(from: number, to: number) {
  const a = Math.min(LAST, Math.max(FIRST, from)) - FIRST
  if (to >= LAST) return YEARS * 2 + a
  if (from > FIRST) return a
  return YEARS + Math.max(FIRST, to) - FIRST
}

/**
 * Sorts a mesh's triangles, in place, by the tile of the plane they stand in, so that
 * what is out of view, or out of the reach of the shadows in it, is not drawn; and
 * each tile's by their years (`slotOf`), so that most of what does not stand is not.
 */
export function tileIndex(mesh: Mesh): MeshTile[] {
  return sortedInto(mesh).tiles
}

/** `tileIndex`, in tiles of another `side` if one is given, and where it put each triangle. */
export function sortedInto({ index, attributes }: Mesh, side = MESH_TILE_M) {
  const pos = attributes.position.array
  const ground = attributes.ground.array
  const years = attributes.years.array
  const part = attributes.part.array
  const skin = attributes.skin?.array
  const n = index.length / 3
  const key = new Map<number, number>()
  let [last, lastAt] = [NaN, 0]
  const of = new Uint32Array(n)
  const slot = new Uint16Array(n)
  const tiles: MeshTile[] = []
  for (let t = 0; t < n; t++) {
    const v = index[t * 3]
    const k = Math.floor(pos[v * 3] / side) * 65536 + Math.floor(pos[v * 3 + 1] / side)
    // Most stand in the same tile as the one built before.
    let i = k === last ? lastAt : key.get(k)
    if (i === undefined) {
      key.set(k, (i = tiles.length))
      tiles.push({
        start: 0,
        count: 0,
        min: [Infinity, Infinity, Infinity],
        max: [-Infinity, -Infinity, -Infinity],
        starts: new Uint32Array(YEARS * 3 + 1),
        passing: [],
        works: new Uint8Array(YEARS),
      })
    }
    last = k
    lastAt = i
    of[t] = i
    slot[t] = slotOf(years[v * 4], years[v * 4 + 1])
    const tile = tiles[i]
    tile.count += 3
    tile.starts[slot[t] + 1] += 3
    for (let c = 0; c < 3; c++) {
      const w = index[t * 3 + c]
      const x = pos[w * 3]
      const y = pos[w * 3 + 1]
      const z = ground[w] * EXAGGERATION + pos[w * 3 + 2]
      const { min, max } = tile
      if (x < min[0]) min[0] = x
      if (x > max[0]) max[0] = x
      if (y < min[1]) min[1] = y
      if (y > max[1]) max[1] = y
      if (z < min[2]) min[2] = z
      if (z > max[2]) max[2] = z
      if (part[w * 2] < WHOLE_M)
        tile.works.fill(
          1,
          Math.max(0, Math.floor(years[w * 4 + 2]) - FIRST),
          Math.max(0, Math.ceil(years[w * 4 + 3]) - FIRST + 1),
        )
      // A building site's ground is cut where it is all turf (ModelLayer.ts `material`).
      if (skin && Math.floor(skin[w * 4] + 1e-3) === SKIN.raw * 10 + RAW.ground)
        tile.works.fill(
          1,
          Math.max(0, Math.floor(years[w * 4]) - FIRST),
          Math.max(0, Math.ceil(years[w * 4 + 1]) - FIRST + 1),
        )
    }
  }
  let start = 0
  const next = tiles.map((t) => {
    t.start = t.starts[0] = start
    for (let s = 0; s < YEARS * 3; s++) t.starts[s + 1] += t.starts[s]
    start += t.count
    return t.starts.slice()
  })
  const old = index.slice()
  const place = new Uint32Array(n)
  for (let t = 0; t < n; t++) {
    const at = next[of[t]][slot[t]]
    for (let c = 0; c < 3; c++) index[at + c] = old[t * 3 + c]
    next[of[t]][slot[t]] += 3
    place[t] = at / 3
  }
  free(old, of, slot)
  // Scaffolds and successive forms of a building can share a first year but
  // disappear decades apart. Keep contiguous faces with the same dates together.
  for (const { start, starts, passing } of tiles) {
    for (let i = start; i < starts[YEARS]; i += 3) {
      const k = index[i] * 4
      const from = years[k]
      const to = years[k + 1]
      const last = passing[passing.length - 1]
      if (last && last.from === from && last.to === to) last.end = i + 3
      else passing.push({ start: i, end: i + 3, from, to })
    }
  }
  return { tiles, place }
}

const onMap = (year: number) => Math.min(LAST, Math.max(FIRST, year)) - FIRST

/**
 * The run of the index with all of a tile that stands in `year`, but for what passes
 * (`passingIn`): its start and count.
 */
export function runIn({ starts }: MeshTile, year: number): [number, number] {
  const y = onMap(year)
  const start = starts[YEARS + Math.ceil(y)]
  return [start, starts[YEARS * 2 + Math.floor(y) + 1] - start]
}

/** Whether some of a tile is cut off in `year`: a building going up, a burnt shell, or the edge of a site's ground. */
export function cutOffIn({ works }: MeshTile, year: number) {
  const y = onMap(year)
  return works[Math.floor(y)] > 0 || works[Math.ceil(y)] > 0
}

/** The spans of temporary structures standing in this year, in drawing order.
 * Draw through small gaps where a separate draw costs more than the hidden faces. */
export function passingIn({ passing }: MeshTile, year: number): [number, number][] {
  const y = FIRST + Math.round(onMap(year))
  const runs: [number, number][] = []
  for (const { start, end, from, to } of passing) {
    if (from > y) break
    if (to < y) continue
    const last = runs[runs.length - 1]
    if (last && start - (last[0] + last[1]) <= 2000 * 3) last[1] = end - last[0]
    else runs.push([start, end - start])
  }
  return runs
}
