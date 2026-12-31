/**
 * Lets go of arrays' memory at once. A collector does not know that a few objects hold
 * hundreds of megabytes, and leaves them long after the last use, so that the page takes
 * several times what it needs. Nothing may read them, or another view of the same buffer,
 * afterwards: they are empty.
 */
export function free(...arrays: ArrayBufferView[]) {
  // `transfer` moves the memory to a new buffer, here of no size. TypeScript lists it from ES2024.
  for (const { buffer } of arrays)
    (buffer as unknown as { transfer?(size: number): unknown }).transfer?.(0)
}

/** A buffer smaller than this is as well copied. */
const SMALL = 1 << 14

/** Whether a list is of numbers, or of rows of them: a hundred thousand trees need no looking through. */
const numbers = (list: unknown[]) => {
  const first = Array.isArray(list[0]) ? list[0][0] : list[0]
  return typeof first === 'number'
}

/** The buffers of all the arrays in a value of any shape, to hand them over to another thread whole. */
export function buffersOf(value: unknown): ArrayBuffer[] {
  const found = new Set<ArrayBuffer>()
  const look = (v: unknown) => {
    if (!v || typeof v !== 'object') return
    if (ArrayBuffer.isView(v)) {
      if (v.buffer.byteLength >= SMALL) found.add(v.buffer as ArrayBuffer)
    } else if (!Array.isArray(v) || !numbers(v)) for (const of of Object.values(v)) look(of)
  }
  look(value)
  return [...found]
}
