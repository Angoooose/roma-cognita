import * as THREE from 'three/webgpu'
import type { BakedLevel, BakedList, BakedTile, Unbuilt } from './baked.ts'
import type { BakedJob, BakedResult } from './bakedWorker.ts'
import type { Pickable } from './shapes.ts'
import type { MeshTile } from './tiles.ts'
import { upload } from './upload.ts'

/** How many files are asked for at once: enough to fill a connection, few enough to change its mind. */
const AT_ONCE = 4
/** How much of the district is held on the GPU before what is out of view goes, bytes. */
const HELD_BYTES = 400e6

/** One level of a tile, on the GPU. */
export interface Held {
  geometry: THREE.BufferGeometry
  /** Its runs of the index by year. */
  tile: MeshTile
  /** Its known buildings' triangles. */
  own: { ids: string[]; starts: Uint32Array; index: THREE.BufferAttribute }
  bytes: number
  /** When it was last drawn. */
  used: number
}

/** A tile of the district, as ModelLayer draws it: whichever level it has nearest the one it wants. */
export class HeldTile {
  held: (Held | undefined)[] = []
  /** The level the view calls for, while it is in view. */
  wants: number | null = null
  /** How far off it is, metres. */
  away = 0
  drawn: Held | null = null

  readonly of: BakedTile
  constructor(of: BakedTile) {
    this.of = of
  }

  /** The level nearest to `level` there is, the finer of two as near. */
  nearest(level: number): Held | null {
    for (let d = 0; d < this.of.levels.length; d++)
      for (const l of [level - d, level + d]) if (this.held[l]) return this.held[l]
    return null
  }
}

/**
 * A part of the city drawn from files (baked.ts), of which only what the view calls for is
 * fetched and held: the coarsest level of every tile always, so that there is never a hole,
 * and the finer ones as they come into view, nearest first.
 */
export class District {
  readonly tiles: HeldTile[]
  private worker: Worker
  private asked = new Map<string, (value: unknown) => void>()
  private renderer!: THREE.WebGPURenderer
  /** Sent to the GPU by three, whose copies are let go of once they are there (WebGL). */
  private landing: THREE.BufferAttribute[] = []
  private coming = new Set<string>()
  private gone = false
  /** Bytes held on the GPU, the most there have been, and bytes fetched. */
  readonly sizes = { held: 0, most: 0, sent: 0 }
  /** Called when a level has come. */
  onHeld?: () => void

  readonly list: BakedList
  private constructor(list: BakedList, worker: Worker) {
    this.list = list
    this.worker = worker
    this.tiles = list.tiles.map((t) => new HeldTile(t))
  }

  /** The district, its coarsest level still to be loaded (`start`); null if it is not baked. */
  static async open(): Promise<District | null> {
    const worker = reader()
    const asked = new Map<string, (value: unknown) => void>()
    worker.onmessage = ({ data }: MessageEvent<BakedResult>) => {
      asked.get(data.name)?.(data.value)
      asked.delete(data.name)
    }
    const list = await ask<BakedList>(worker, asked, 'list')
    if (!list) {
      worker.terminate()
      return null
    }
    const district = new District(list, worker)
    district.asked = asked
    return district
  }

  /** The rest of the city as it was built with the district, without its buildings. */
  city() {
    return alone<Unbuilt>('city')
  }

  /** What finds the known building pointed at. */
  pick() {
    return alone<Pickable>('pick')
  }

  /** Loads the coarsest level of all of it. */
  async start(renderer: THREE.WebGPURenderer) {
    this.renderer = renderer
    await Promise.all(this.tiles.map((t) => this.load(t, t.of.levels.length - 1)))
  }

  /** Whether something the view calls for has not come. */
  get fetching() {
    return this.coming.size > 0 || this.tiles.some((t) => missing(t))
  }

  /** Asks for what the view calls for and is not here, and lets go of what it has long not. */
  fetch() {
    this.release()
    const wanted = this.tiles.filter(missing).sort((a, b) => a.away - b.away)
    for (const t of wanted) {
      if (this.coming.size >= AT_ONCE) break
      void this.load(t, t.wants!)
    }
    if (this.sizes.held <= HELD_BYTES) return
    const old = this.tiles
      .flatMap((tile) => tile.held.map((held, level) => ({ tile, held, level })))
      .filter(
        ({ tile, held, level }) =>
          held &&
          held !== tile.drawn &&
          level !== tile.wants &&
          level < tile.of.levels.length - 1,
      )
      .sort((a, b) => a.held!.used - b.held!.used)
    for (const { tile, held, level } of old) {
      if (this.sizes.held <= HELD_BYTES) break
      tile.held[level] = undefined
      this.sizes.held -= held!.bytes
      held!.geometry.dispose()
    }
  }

  private async load(tile: HeldTile, level: number) {
    const name = `${tile.of.name}-${level}`
    if (this.coming.has(name)) return
    this.coming.add(name)
    const got = await ask<BakedLevel>(this.worker, this.asked, name)
    if (got && !this.gone) {
      const held = await this.hold(tile.of, got)
      tile.held[level] = held
      this.sizes.held += held.bytes
      this.sizes.most = Math.max(this.sizes.most, this.sizes.held)
      this.sizes.sent += tile.of.levels[level].sent
    }
    // One that will not come is not asked for again: what there is of the tile stands.
    else tile.of.levels[level].bytes = 0
    this.coming.delete(name)
    this.onHeld?.()
  }

  private async hold({ min, max, works }: BakedTile, got: BakedLevel): Promise<Held> {
    const geometry = new THREE.BufferGeometry()
    let bytes = 0
    for (const [name, a] of Object.entries(got.mesh.attributes)) {
      // three's types do not list Float16Array yet, though it draws from one.
      const array = a.array as THREE.TypedArray
      geometry.setAttribute(
        name,
        new THREE.BufferAttribute(array, a.itemSize, a.normalized),
      )
      bytes += (array.length / a.itemSize) * stride(array, a.itemSize)
    }
    const index = new THREE.BufferAttribute(got.mesh.index, 1)
    const own = new THREE.BufferAttribute(got.own.index, 1)
    geometry.setIndex(index)
    bytes += got.mesh.index.byteLength + got.own.index.byteLength
    geometry.boundingBox = new THREE.Box3(
      new THREE.Vector3(...min),
      new THREE.Vector3(...max),
    )
    geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere())
    const all = Object.values(geometry.attributes) as THREE.BufferAttribute[]
    const count = got.mesh.index.length
    await upload(this.renderer, all, [index, own])
    this.landing.push(...[...all, index].filter((a) => a.array.length > 0))
    return {
      geometry,
      tile: { start: 0, count, min, max, works, starts: got.starts, passing: got.passing },
      own: { ...got.own, index: own },
      bytes,
      used: performance.now(),
    }
  }

  /** Lets go of the page's copies of what three has put on the GPU itself. */
  private release() {
    const backend = this.renderer.backend as unknown as { has(o: object): boolean }
    this.landing = this.landing.filter((a) => {
      if (!backend.has(a)) return true
      ;(a as { array: THREE.TypedArray }).array = a.array.slice(0, 0)
      return false
    })
  }

  dispose() {
    this.gone = true
    this.worker.terminate()
    for (const t of this.tiles) for (const h of t.held) h?.geometry.dispose()
  }
}

/** What a vertex takes on the GPU: a multiple of four bytes. */
const stride = (a: THREE.TypedArray, size: number) =>
  Math.ceil((a.BYTES_PER_ELEMENT * size) / 4) * 4

const missing = ({ wants, held, of }: HeldTile) =>
  wants !== null && !held[wants] && of.levels[wants].bytes > 0

const reader = () =>
  new Worker(new URL('./bakedWorker.ts', import.meta.url), { type: 'module' })

/** A large file, read by a worker of its own, whose memory goes with it. */
async function alone<T>(name: BakedJob): Promise<T | null> {
  const worker = reader()
  const value = await new Promise<unknown>((done) => {
    worker.onmessage = ({ data }: MessageEvent<BakedResult>) => done(data.value)
    worker.onerror = () => done(null)
    worker.postMessage(name)
  })
  worker.terminate()
  return value as T | null
}

function ask<T>(
  worker: Worker,
  asked: Map<string, (value: unknown) => void>,
  name: BakedJob,
): Promise<T | null> {
  return new Promise((done) => {
    asked.set(name, done as (value: unknown) => void)
    worker.postMessage(name)
  })
}
