import type * as THREE from 'three/webgpu'

/**
 * Lets go of a texture's image once the GPU has it, keeping only its size: three would
 * otherwise hold both for as long as the texture lives. Only for an image that is never
 * read again or changed. An `ImageBitmap` is closed, as its pixels are outside the heap,
 * where the collector does not see how much there is to gain.
 */
export function freeOnceUploaded<T extends THREE.Texture>(
  texture: T,
  then?: () => void,
): T {
  texture.onUpdate = () => {
    texture.onUpdate = null
    if (then) then()
    else free(texture)
  }
  return texture
}

export function free(texture: THREE.Texture) {
  const image = texture.image as {
    width: number
    height: number
    data?: ArrayBufferView
    close?: () => void
  }
  const { width, height } = image
  texture.image = { width, height, data: null }
  image.close?.()
  if (image.data) release(image.data)
}

/**
 * Frees an array's memory now, leaving it empty: left to the collector, arrays done with
 * pile up in the hundreds of megabytes, as so little of each is in the heap it watches.
 */
export function release({ buffer }: ArrayBufferView) {
  // Not in every browser the map runs in, nor in its types.
  const b = buffer as ArrayBuffer & { transfer?: (length: number) => ArrayBuffer }
  b.transfer?.(0)
}
