import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { Builder } from '../src/rome/builder.ts'

// Node has it only from version 24; the years here are the same at full precision.
globalThis.Float16Array ??= Float32Array as unknown as Float16ArrayConstructor

const WHITE = new THREE.Color('#ffffff')

/** Builds a triangle at each of `xs`, standing for `dates`. */
function form(b: Builder, dates: number[], xs: number[]) {
  b.dates = dates
  for (const x of xs) b.tri([x, 0, 0], [x + 1, 0, 0], [x, 1, 0], 0, WHITE)
}

/** Each triangle kept: where it is, and its years. */
function kept(b: Builder) {
  const { attributes, index } = b.mesh()
  const [at, years] = [attributes.position.array, attributes.years.array]
  return Array.from({ length: index.length / 3 }, (_, t) => {
    const v = index[t * 3]
    return [at[v * 3], ...years.slice(v * 4, v * 4 + 4)]
  })
}

it('stores what two forms share once, for the years of both', () => {
  const b = new Builder(0, 0)
  form(b, [-100, -51, 1, 0], [0])
  const from = b.mark()
  form(b, [-100, -51, 1, 0], [0, 5])
  form(b, [-50, -30, 1, 0], [0, 9])
  b.mergeForms(from)
  expect(kept(b)).toEqual([
    // Built before `from`: another building's, left as it is.
    [0, -100, -51, 1, 0],
    [0, -100, -30, 1, 0],
    [5, -100, -51, 1, 0],
    [9, -50, -30, 1, 0],
  ])
})

it('keeps a span part-built, and does not join across a gap or a second span', () => {
  const b = new Builder(0, 0)
  form(b, [-100, -51, 1, 0], [0])
  form(b, [-50, -40, -50, -50], [0])
  form(b, [-39, -30, -39, -38], [0])
  form(b, [-20, -10, 1, 0], [0])
  form(b, [1, 0, 1, 0], [7])
  b.mergeForms(0)
  expect(kept(b)).toEqual([
    [0, -100, -40, -50, -50],
    [0, -39, -30, -39, -38],
    [0, -20, -10, 1, 0],
  ])
})
