import { unpacked } from './baked.ts'
import { buffersOf } from './free.ts'

/** Fetches a district's files and lays them out for the GPU, off the main thread (district.ts). */
export type BakedJob = string
export interface BakedResult {
  name: string
  /** What the file holds; null if there is none. */
  value: unknown
}

self.onmessage = async ({ data: name }: MessageEvent<BakedJob>) => {
  const value = await read(name).catch(() => null)
  const result: BakedResult = { name, value }
  ;(self as unknown as Worker).postMessage(result, buffersOf(value))
}

async function read(name: string): Promise<unknown> {
  const got = await fetch(`/rome/district/${name}`)
  if (!got.ok || !got.body) return null
  // A server that answers every address with a page has no district: a page is not gzip.
  const bytes = got.body.pipeThrough(new DecompressionStream('gzip'))
  return unpacked(new Uint8Array(await new Response(bytes).arrayBuffer()))
}
