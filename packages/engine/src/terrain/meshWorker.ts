import { LAID_TO_M, OWN_FROM_M } from '../rome/lift.ts'
import { eachMoved, type GroundChange } from '../rome/dug.ts'
import { gridErrors, gridIndex, gridPatches } from './adaptive.ts'

/**
 * Works out each tile's mesh (adaptive.ts), off the main thread: how far every vertex of
 * its grid would be missed, once, and the index for a limit on that each time the view
 * comes to need another.
 */

/** The grid the plate's fields and the smoothed ground under Rome are on (PlanLayer). */
export interface PlateFrame {
  /** Its north-west corner, plane metres, a texel's side, and its texels. */
  x0: number
  y1: number
  texel: number
  width: number
  height: number
  /** What a full byte of the reach stands for, metres. */
  reachClamp: number
  /** What of the ground changes inside the map's years. */
  changes: GroundChange[]
}

export type MeshJob =
  | { do: 'plate'; plate: PlateFrame }
  | {
      do: 'tile'
      key: string
      x0: number
      y0: number
      side: number
      /** The tile's own heights, metres, `texels` a side, its edges on their centres. */
      heights: Float32Array
      texels: number
      /** The grid's vertices a side. */
      size: number
      /** Whether some of it lies on the smoothed ground under Rome. */
      laid: boolean
    }
  | { do: 'mesh'; key: string; limit: number; ground: Ground; id: number }
  | { do: 'drop'; key: string }

/** Whether the ground is the terrain's own, the model's smoothed, or somewhere between. */
export type Ground = 'own' | 'laid' | 'between'

export interface MeshResult {
  patches?: ReturnType<typeof gridPatches>
  key: string
  id: number
  /** Null where it could not be worked out: the plate would not load. */
  index: Uint16Array | Uint32Array | null
}

interface Plate extends PlateFrame {
  /** The smoothed ground's heights, centimetres, and the reach's bytes. */
  ground: Uint16Array
  reach: Uint8Array
}

let plate: Promise<Plate | null> = Promise.resolve(null)
const tiles = new Map<
  string,
  { size: number; own: Float32Array; laid: Float32Array | null; whole: boolean }
>()

/** Rows of an image read at a time. */
const STRIP = 256

/**
 * Calls `each` with every pixel's bytes as stored, at `at` in `px`, its colour kept where it
 * is see-through, as a 2D canvas would not. False if it could not be read, or is not of `n`.
 */
async function readBytes(
  url: string,
  n: number,
  each: (i: number, px: Uint8Array, at: number) => void,
) {
  const res = await fetch(url)
  if (!res.ok) return false
  const bitmap = await createImageBitmap(await res.blob(), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  })
  const { width, height } = bitmap
  if (width * height !== n) return false
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2')
  if (!gl) return false
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
  bitmap.close()
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer())
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    gl.getParameter(gl.TEXTURE_BINDING_2D),
    0,
  )
  const px = new Uint8Array(width * STRIP * 4)
  for (let top = 0; top < height; top += STRIP) {
    const rows = Math.min(STRIP, height - top)
    gl.readPixels(0, top, width, rows, gl.RGBA, gl.UNSIGNED_BYTE, px)
    for (let i = 0; i < width * rows; i++) each(top * width + i, px, i * 4)
  }
  const ok = gl.getError() === gl.NO_ERROR
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return ok
}

async function loadPlate(frame: PlateFrame): Promise<Plate | null> {
  const n = frame.width * frame.height
  const ground = new Uint16Array(n)
  const reach = new Uint8Array(n)
  const read =
    (await readBytes('/rome/ground.png', n, (i, px, at) => {
      ground[i] = px[at] * 256 + px[at + 1]
    })) &&
    (await readBytes('/rome/plate-1.png', n, (i, px, at) => {
      reach[i] = px[at + 2]
    }))
  if (!read) return null
  return { ...frame, ground, reach }
}

/** Calls `during` with every change laid over the plate's ground, and takes them up again. */
function withChanges<T>(p: Plate, during: () => T) {
  const was = new Map<number, number>()
  for (const c of p.changes)
    eachMoved(c, p.width, (k, z) => {
      if (!was.has(k)) was.set(k, p.ground[k])
      p.ground[k] = Math.round(z * 100)
    })
  const out = during()
  for (const [k, z] of was) p.ground[k] = z
  return out
}

/** A field of the plate's at a point, as the GPU's own sampler takes it. */
function sample(field: ArrayLike<number>, p: PlateFrame, x: number, y: number) {
  const fx = Math.min(p.width - 1, Math.max(0, (x - p.x0) / p.texel - 0.5))
  const fy = Math.min(p.height - 1, Math.max(0, (p.y1 - y) / p.texel - 0.5))
  const i = Math.min(p.width - 2, Math.floor(fx))
  const j = Math.min(p.height - 2, Math.floor(fy))
  const [u, v] = [fx - i, fy - j]
  const k = j * p.width + i
  return (
    (field[k] * (1 - u) + field[k + 1] * u) * (1 - v) +
    (field[k + p.width] * (1 - u) + field[k + p.width + 1] * u) * v
  )
}

/** Whether a change of the ground lies on a tile. */
function meets(t: MeshJob & { do: 'tile' }, p: PlateFrame, c: GroundChange) {
  const [x, y] = [p.x0 + c.col * p.texel, p.y1 - c.row * p.texel]
  return (
    x < t.x0 + t.side &&
    x + c.width * p.texel > t.x0 &&
    y > t.y0 &&
    y - c.height * p.texel < t.y0 + t.side
  )
}

async function addTile(job: MeshJob & { do: 'tile' }) {
  const { size, texels, heights } = job
  const own = new Float32Array(size * size)
  const per = (texels - 1) / (size - 1)
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      const [x, y] = [c * per, r * per]
      const i = Math.min(texels - 2, Math.floor(x))
      const j = Math.min(texels - 2, Math.floor(y))
      const [u, v] = [x - i, y - j]
      const k = j * texels + i
      own[r * size + c] =
        (heights[k] * (1 - u) + heights[k + 1] * u) * (1 - v) +
        (heights[k + texels] * (1 - u) + heights[k + texels + 1] * u) * v
    }
  const p = job.laid ? await plate : null
  /** The tile's ground under Rome, over the plate's as it lies. */
  const lay = (p: Plate) => {
    const laid = new Float32Array(size * size)
    for (let r = 0; r < size; r++)
      for (let c = 0; c < size; c++) {
        const k = r * size + c
        const x = job.x0 + (c / (size - 1)) * job.side
        const y = job.y0 + (r / (size - 1)) * job.side
        // As the shader lays it (rome/shading.ts `groundLift`, terrain/material.ts).
        const reach = ((sample(p.reach, p, x, y) - 128) / 127) * p.reachClamp
        const t = Math.min(1, Math.max(0, (reach - LAID_TO_M) / (OWN_FROM_M - LAID_TO_M)))
        const weight = 1 - t * t * (3 - 2 * t)
        const under = sample(p.ground, p, x, y) / 100 - 1
        laid[k] = own[k] * (1 - weight) + under * weight
      }
    return gridErrors(laid, size)
  }
  const laid = p && lay(p)
  // A mesh has to follow the ground of every year, so one ground with all its changes
  // stands for the years that have any.
  if (laid && p.changes.some((c) => meets(job, p, c))) {
    const later = withChanges(p, () => lay(p))
    for (let k = 0; k < laid.length; k++) laid[k] = Math.max(laid[k], later[k])
  }
  tiles.set(job.key, {
    size,
    own: gridErrors(own, size),
    laid,
    whole: !job.laid || !!laid,
  })
}

function meshOf(job: MeshJob & { do: 'mesh' }) {
  const t = tiles.get(job.key)
  if (!t?.whole) return null
  if (job.ground === 'own' || !t.laid) return gridIndex(t.own, t.size, job.limit)
  if (job.ground === 'laid') return gridIndex(t.laid, t.size, job.limit)
  // Between the two its errors are between theirs.
  const most = t.own.map((e, i) => Math.max(e, t.laid![i]))
  return gridIndex(most, t.size, job.limit)
}

// One at a time, in the order they came.
let turn: Promise<void> = Promise.resolve()
self.onmessage = (e: MessageEvent<MeshJob>) => {
  const job = e.data
  if (job.do === 'plate') {
    plate = loadPlate(job.plate).catch(() => null)
    return
  }
  turn = turn.then(async () => {
    if (job.do === 'tile') await addTile(job)
    else if (job.do === 'drop') tiles.delete(job.key)
    else {
      const index = meshOf(job)
      const result: MeshResult = { key: job.key, id: job.id, index }
      // On small meshes the extra draw calls cost more than the triangles saved.
      if (index && index.length > 50_000 * 3)
        result.patches = gridPatches(index, tiles.get(job.key)!.size)
      self.postMessage(result, { transfer: index ? [index.buffer] : [] })
    }
  })
}
