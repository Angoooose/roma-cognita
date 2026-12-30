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
