import type * as THREE from 'three/webgpu'
import { free } from './free.ts'

/** What a buffer is for: a global of WebGPU's that TypeScript does not list. */
declare const GPUBufferUsage: Record<'INDEX' | 'VERTEX' | 'COPY_SRC' | 'COPY_DST', number>

/** How much is written to the GPU at a time, bytes, and how much before waiting for it to be taken. */
const SLICE = 4 << 20
const TURN = 64 << 20

/**
 * Puts arrays too large to be sent whole on the GPU, a slice at a time, and lets go of each
 * once it is there. three sends an array as one piece of memory shared with the browser's
 * GPU process, all in the frame it is first drawn in; the browser keeps every such piece to
 * use again, which for the city's was a gigabyte never used again, and the page stood still
 * meanwhile. Slices use the same few megabytes over and over.
 *
 * Under WebGL nothing is done, and three sends them as it does any other.
 */
export async function upload(
  renderer: THREE.WebGPURenderer,
  vertices: THREE.BufferAttribute[],
  indices: THREE.BufferAttribute[],
) {
  const backend = renderer.backend as unknown as {
    isWebGPUBackend?: boolean
    device: GPUDevice
    get(of: object): { buffer?: GPUBuffer }
  }
  if (!backend.isWebGPUBackend) return
  const { device } = backend
  let sent = 0
  for (const a of [...vertices, ...indices]) {
    const array = a.array as THREE.TypedArray
    const own = a.itemSize * array.BYTES_PER_ELEMENT
    // A vertex's stride is a multiple of four bytes, as three lays it out too; an index's is not.
    const isIndex = indices.includes(a)
    const stride = isIndex ? own : Math.ceil(own / 4) * 4
    const buffer = device.createBuffer({
      label: a.name,
      size: Math.ceil((a.count * stride) / 4) * 4,
      usage:
        (isIndex ? GPUBufferUsage.INDEX : GPUBufferUsage.VERTEX) |
        GPUBufferUsage.COPY_SRC |
        GPUBufferUsage.COPY_DST,
    })
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
    const some = Math.floor(SLICE / stride)
    const padded = own === stride ? null : new Uint8Array(some * stride)
    for (let at = 0; at < a.count; at += some) {
      const n = Math.min(some, a.count - at)
      const slice = bytes.subarray(at * own, (at + n) * own)
      if (padded)
        for (let v = 0; v < n; v++)
          for (let c = 0; c < own; c++) padded[v * stride + c] = slice[v * own + c]
      const odd = (n * stride) % 4
      const whole = odd ? new Uint8Array(n * stride + 4 - odd) : null
      whole?.set(slice)
      device.queue.writeBuffer(
        buffer,
        at * stride,
        (whole ?? padded ?? slice) as Uint8Array<ArrayBuffer>,
        0,
        whole?.length ?? n * stride,
      )
      sent += n * stride
      if (sent < TURN) continue
      sent = 0
      device.queue.submit([])
      await device.queue.onSubmittedWorkDone()
    }
    // three finds the buffer made, and draws from it. `count` stays as it was: it draws by
    // that, not by the array's length.
    backend.get(a).buffer = buffer
    ;(a as { array: THREE.TypedArray }).array = array.slice(0, 0)
    free(array)
  }
}
