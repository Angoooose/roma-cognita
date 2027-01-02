import type { Area } from './baked.ts'
import { buildPart, type Part, type What } from './buildModel.ts'
import { buffersOf } from './free.ts'

/**
 * Builds parts of the model of Rome beside others of its kind, for modelWorker.ts: sent
 * the pipeline's output once, then a part to build at a time.
 */
export type PartJob = { meta: Blob; bin: Blob; without?: Area } | { id: number; what: What }
export interface PartResult {
  id: number
  part: Part
}

let sent: Promise<[any, ArrayBuffer]>
let without: Area | undefined
self.onmessage = async ({ data: job }: MessageEvent<PartJob>) => {
  if ('meta' in job) {
    // A blob is shared, not copied, however many read it.
    without = job.without
    sent = Promise.all([job.meta.text().then(JSON.parse), job.bin.arrayBuffer()])
    return
  }
  const [meta, bin] = await sent
  const part = buildPart(meta, bin, job.what, without)
  const result: PartResult = { id: job.id, part }
  ;(self as unknown as Worker).postMessage(result, buffersOf(part))
}
