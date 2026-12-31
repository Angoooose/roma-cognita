/**
 * Bakes the middle of Rome into tiles a phone can load one at a time, for the test page
 * (main.ts): each tile at three levels of detail, with only its own vertices, in the
 * engine's own vertex format. Writes them to build/tiles.
 */
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import zlib from 'node:zlib'
import { PNG } from 'pngjs'
import { buildModel } from '../../packages/engine/src/rome/buildModel.ts'
import { OCC_CELL_M, shadeGrid } from '../../packages/engine/src/rome/occlusionGrid.ts'

/** The part baked, metres round the model's origin: from the Tiber to past the Forum. */
const AREA = { x0: -1500, y0: -700, x1: 300, y1: 1100 }
const TILE_M = 150
const YEAR = 14
/** Of the full mesh and the four coarser ones (lod.ts), those baked. */
const LEVELS = [0, 2, 4]
const PAD_M = 200

const root = path.resolve(import.meta.dirname, '../..')
const out = path.join(import.meta.dirname, 'build/tiles')
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out, { recursive: true })

const meta = JSON.parse(fs.readFileSync(`${root}/build/rome/model.json`, 'utf8'))
const bin = fs.readFileSync(`${root}/build/rome/model.bin`)
const began = performance.now()
const model = buildModel(meta, new Uint8Array(bin).buffer)
console.log(`built in ${Math.round(performance.now() - began)} ms`)
const { index, attributes } = model.mesh
const names = Object.keys(attributes)
const pos = attributes.position.array
const years = attributes.years.array

const brotli = promisify(zlib.brotliCompress)
const writes: (() => Promise<number>)[] = []
const pack = (name: string, data: Uint8Array) =>
  writes.push(async () => {
    const small = await brotli(data, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 },
    })
    fs.writeFileSync(`${out}/${name}.br`, small)
    return small.length
  })

const nx = (AREA.x1 - AREA.x0) / TILE_M
const slot = new Uint32Array(pos.length / 3)
const tiles = new Map<number, any>()
for (const [l, level] of LEVELS.entries()) {
  // The corners in each tile, those standing in the year shown first.
  const lists = new Map<number, [number[], number[]]>()
  for (const t of model.tiles) {
    const run = level ? t.coarser![level - 1] : t
    for (let i = run.start; i < run.start + run.count; i += 3) {
      const v = index[i]
      const [x, y] = [pos[v * 3], pos[v * 3 + 1]]
      if (x < AREA.x0 || x >= AREA.x1 || y < AREA.y0 || y >= AREA.y1) continue
      const k = Math.floor((y - AREA.y0) / TILE_M) * nx + Math.floor((x - AREA.x0) / TILE_M)
      let list = lists.get(k)
      if (!list) lists.set(k, (list = [[], []]))
      const now = years[v * 4] <= YEAR && years[v * 4 + 1] >= YEAR
      list[now ? 0 : 1].push(index[i], index[i + 1], index[i + 2])
    }
  }
  for (const [k, [now, then]] of lists) {
    const corners = now.concat(then)
    const own: number[] = []
    const local = corners.map((v) => {
      if (!slot[v]) slot[v] = own.push(v)
      return slot[v] - 1
    })
    for (const v of own) slot[v] = 0
    const ids = own.length < 65536 ? new Uint16Array(local) : new Uint32Array(local)
    // Every run starts on a multiple of 4 bytes, so the page can read it where it lies.
    const parts: Uint8Array[] = []
    let at = 0
    const put = (a: ArrayBufferView) => {
      const from = at
      const bytes = new Uint8Array(Math.ceil(a.byteLength / 4) * 4)
      bytes.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
      parts.push(bytes)
      at += bytes.length
      return from
    }
    const runs = names.map((name) => {
      const { array, itemSize, normalized } = attributes[name]
      const a = new (array.constructor as Float32ArrayConstructor)(own.length * itemSize)
      own.forEach((v, i) => {
        for (let c = 0; c < itemSize; c++) a[i * itemSize + c] = array[v * itemSize + c]
      })
      return {
        name,
        type: array.constructor.name,
        itemSize,
        normalized,
        at: put(a),
        n: a.length,
      }
    })
    const indexAt = put(ids)
    const tile = tiles.get(k) ?? {
      k,
      min: [1e9, 1e9, 1e9],
      max: [-1e9, -1e9, -1e9],
      levels: [],
    }
    tiles.set(k, tile)
    const ground = attributes.ground.array
    for (const v of own)
      for (let c = 0; c < 3; c++) {
        const p = pos[v * 3 + c] + (c === 2 ? ground[v] * 1.5 : 0)
        tile.min[c] = Math.min(tile.min[c], p)
        tile.max[c] = Math.max(tile.max[c], p)
      }
    tile.levels[l] = {
      file: `${k}-${l}`,
      bytes: at,
      runs,
      index: { type: ids.constructor.name, at: indexAt, n: ids.length },
      now: now.length,
    }
    pack(`${k}-${l}`, Buffer.concat(parts))
  }
}

// How far the city overshadows itself in that year, cut to the area.
const [ox, oy] = model.origin
const { frame } = model
const grid = shadeGrid(model.tops, frame, YEAR)
const i0 = Math.floor((ox + AREA.x0 - PAD_M - frame.x0) / OCC_CELL_M)
const j0 = Math.floor((oy + AREA.y0 - PAD_M - frame.y0) / OCC_CELL_M)
const wide = (AREA.x1 - AREA.x0 + 2 * PAD_M) / OCC_CELL_M
const high = (AREA.y1 - AREA.y0 + 2 * PAD_M) / OCC_CELL_M
const shade = new Uint8Array(wide * high * 2)
for (let j = 0; j < high; j++)
  shade.set(
    grid.data.subarray(
      ((j0 + j) * frame.nx + i0) * 2,
      ((j0 + j) * frame.nx + i0 + wide) * 2,
    ),
    j * wide * 2,
  )
pack('shade', shade)

// The ground's heights, in centimetres.
const plate = JSON.parse(fs.readFileSync(`${root}/build/rome/plan.json`, 'utf8')).plate
const png = PNG.sync.read(fs.readFileSync(`${root}/build/rome/ground.png`))
const step = plate.texel
const top = plate.y0 + plate.height * step
const gi = Math.floor((ox + AREA.x0 - PAD_M - plate.x0) / step)
const gj = Math.floor((top - (oy + AREA.y1 + PAD_M)) / step)
const gw = Math.ceil((AREA.x1 - AREA.x0 + 2 * PAD_M) / step)
const gh = Math.ceil((AREA.y1 - AREA.y0 + 2 * PAD_M) / step)
const heights = new Uint16Array(gw * gh)
for (let j = 0; j < gh; j++)
  for (let i = 0; i < gw; i++) {
    const p = ((gj + j) * png.width + gi + i) * 4
    heights[j * gw + i] = png.data[p] * 256 + png.data[p + 1]
  }
pack('ground', new Uint8Array(heights.buffer))

let sent = 0
let next = 0
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (next < writes.length) sent += await writes[next++]()
  }),
)
const list = [...tiles.values()]
const manifest = {
  year: YEAR,
  area: AREA,
  tiles: list,
  shade: {
    nx: wide,
    ny: high,
    x0: frame.x0 + i0 * OCC_CELL_M - ox,
    y0: frame.y0 + j0 * OCC_CELL_M - oy,
    cell: OCC_CELL_M,
  },
  ground: {
    width: gw,
    height: gh,
    texel: step,
    x0: plate.x0 + gi * step - ox,
    y1: top - gj * step - oy,
  },
}
fs.writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest))
const mb = (n: number) => `${(n / 1e6).toFixed(0)} MB`
console.log(`${list.length} tiles, ${mb(sent)} to download in all`)
for (const l of LEVELS.keys()) {
  const sizes = list.map((t) => t.levels[l]?.bytes ?? 0).sort((a, b) => b - a)
  console.log(
    `level ${l}: ${mb(sizes.reduce((a, b) => a + b))} unpacked, largest ${mb(sizes[0])}, middle ${mb(sizes[sizes.length >> 1])}`,
  )
}
