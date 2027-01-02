import type { Area } from './baked.ts'
import {
  assemble,
  buildPart,
  type BuiltModel,
  type City,
  type Part,
  type What,
} from './buildModel.ts'
import { buffersOf } from './free.ts'
import type { PartJob, PartResult } from './partWorker.ts'

/**
 * Fetches and builds the model of Rome off the main thread (ModelLayer `load`): it is
 * millions of vertices, many seconds' work. The known buildings need nothing of each
 * other, so workers of its own (partWorker.ts) build them side by side with the city, and
 * this puts them together. Posts back the model, or null if the pipeline's output is missing.
 */

/** How many workers build at once: no more than a phone or a small laptop has room for. */
const { hardwareConcurrency = 4, deviceMemory = 8 } = navigator as Navigator & {
  deviceMemory?: number
}
const HELPERS = Math.max(1, Math.min(deviceMemory < 8 ? 2 : 4, hardwareConcurrency >> 1))
/** Into how many runs the known buildings are cut: enough that no worker waits long at the end. */
const RUNS = 24

/** The known buildings in runs of about as much to build, by how much is written of each. */
function runsOf(monuments: unknown[]): [number, number][] {
  const sizes = monuments.map((m) => JSON.stringify(m).length)
  const share = sizes.reduce((a, b) => a + b, 0) / RUNS
  const runs: [number, number][] = []
  let [from, sum] = [0, 0]
  sizes.forEach((size, i) => {
    sum += size
    if (sum < share && i + 1 < sizes.length) return
    runs.push([from, i + 1])
    from = i + 1
    sum = 0
  })
  return runs
}

const helpers = Array.from({ length: HELPERS }, () => {
  const worker = new Worker(new URL('./partWorker.ts', import.meta.url), { type: 'module' })
  // Listened for from the first: one whose script does not load says so only once, before
  // it is given anything to do.
  const failed = new Promise<null>((done) => {
    worker.onmessageerror = () => done(null)
    worker.onerror = (e) => {
      // Or it goes on up to the page, which would take the whole model to have failed.
      e.preventDefault()
      done(null)
    }
  })
  return { worker, failed }
})

/** Sent what of the city to leave out (baked.ts), or nothing. */
self.onmessage = async ({ data }: MessageEvent<Area | null>) => {
  const without = data ?? undefined
  const get = (url: string) =>
    fetch(url)
      .then((r) => (r.ok ? r.blob() : null))
      .catch(() => null)
  const [metaBlob, binBlob] = await Promise.all([
    get('/rome/model.json'),
    get('/rome/model.bin'),
  ])
  const post = self as unknown as Worker
  if (!metaBlob || !binBlob) return post.postMessage(null)
  for (const h of helpers)
    h.worker.postMessage({ meta: metaBlob, bin: binBlob, without } satisfies PartJob)
  let meta: any
  try {
    meta = JSON.parse(await metaBlob.text())
  } catch {
    // A server that answers every address with a page has no model.
    return post.postMessage(null)
  }

  // The city is the longest, so it is begun first.
  const jobs: What[] = ['city', 'country', ...runsOf(meta.monuments)]
  const parts: Part[] = []
  let next = 0
  await Promise.all(
    helpers.map(async (helper) => {
      while (next < jobs.length) {
        const id = next++
        const part = await built(helper, { id, what: jobs[id] })
        if (part) {
          parts[id] = part
          continue
        }
        // One that will not run, or has run out of room, leaves its work to this one.
        parts[id] = buildPart(meta, await binBlob.arrayBuffer(), jobs[id], without)
      }
      helper.worker.terminate()
    }),
  )
  const [city, country, ...known] = parts
  const model: BuiltModel = assemble(meta, [...known, country], city as City)
  post.postMessage(model, buffersOf(model))
}

/** The part a helper builds; null if it fails, now or before. */
function built(
  { worker, failed }: (typeof helpers)[number],
  job: PartJob & { id: number },
): Promise<Part | null> {
  const part = new Promise<Part>((done) => {
    worker.onmessage = (e: MessageEvent<PartResult>) => done(e.data.part)
    worker.postMessage(job)
  })
  return Promise.race([failed, part])
}
