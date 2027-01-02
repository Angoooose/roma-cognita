/**
 * Bakes a district of Rome into files (packages/engine/src/rome/baked.ts), from the model
 * the pipeline made (build/rome): `npm run rome:district`. Writes them to
 * build/rome/district, to be run again whenever the model or what builds it changes.
 */
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import zlib from 'node:zlib'
import {
  BAKED_TILE_M,
  type BakedList,
  cutTile,
  DISTRICT,
  owners,
  packed,
  unbuilt,
  within,
} from '../packages/engine/src/rome/baked.ts'
import { buildModel } from '../packages/engine/src/rome/buildModel.ts'
import { CELLS_M } from '../packages/engine/src/rome/lod.ts'

const rome = path.resolve(import.meta.dirname, '../build/rome')
const out = path.join(rome, 'district')
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out)

const gzip = promisify(zlib.gzip)
/** Its bytes, compressed, in a file of its own; how many there are of them. */
async function write(name: string, value: unknown) {
  const small = await gzip(packed(value), { level: 9 })
  fs.writeFileSync(path.join(out, name), small)
  return small.length
}
const mb = (n: number) => `${(n / 1e6).toFixed(1)} MB`

const began = performance.now()
const meta = JSON.parse(fs.readFileSync(path.join(rome, 'model.json'), 'utf8'))
const bin = new Uint8Array(fs.readFileSync(path.join(rome, 'model.bin'))).buffer
const model = buildModel(meta, bin, BAKED_TILE_M)
const own = owners(model)
const list: BakedList = { area: DISTRICT, tiles: [] }
const sums = ['whole', ...CELLS_M.map((c) => `${c} m`)].map((name) => ({
  name,
  bytes: 0,
  sent: 0,
  most: 0,
}))
const position = model.mesh.attributes.position.array
for (const tile of model.tiles) {
  const v = model.mesh.index[tile.start]
  if (!within(DISTRICT, position[v * 3], position[v * 3 + 1])) continue
  const name = `${Math.floor(position[v * 3] / BAKED_TILE_M)}_${Math.floor(position[v * 3 + 1] / BAKED_TILE_M)}`
  const levels = await Promise.all(
    cutTile(model, tile, own).map(async (level, l) => {
      const { attributes, index } = level.mesh
      const bytes = [...Object.values(attributes).map((a) => a.array), index].reduce(
        (sum, a) => sum + a.byteLength,
        level.own.index.byteLength,
      )
      const sent = await write(`${name}-${l}`, level)
      const s = sums[l]
      s.bytes += bytes
      s.sent += sent
      s.most = Math.max(s.most, sent)
      return { bytes, sent }
    }),
  )
  list.tiles.push({ name, min: tile.min, max: tile.max, works: tile.works, levels })
}
await write('list', list)
const base = await write('city', unbuilt(model))
const pick = await write('pick', model.pick)
for (const s of sums)
  console.log(
    `${s.name}: ${mb(s.sent)} to fetch, largest ${mb(s.most)}; ${mb(s.bytes)} held`,
  )
console.log(
  `${list.tiles.length} tiles; the city without its buildings: ${mb(base)}, and to point at them: ${mb(pick)}`,
)
console.log(`${Math.round((performance.now() - began) / 1000)} s`)
