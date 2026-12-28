/**
 * A great building site, for the buildings whose works are drawn year by year from their own
 * evidence (mausoleum.ts, pompey.ts, palatinus.ts and the rest): the frame they are drawn in,
 * and their years. What they are made of is in stuffs.ts.
 */
import { Frame } from './architecture.ts'
import { ALWAYS } from './builder.ts'

export * from './stuffs.ts'

/**
 * A frame whose ground can be raised on what is built, `up` metres: the frame's own base is
 * the ground's, drawn with the terrain's exaggeration, which what stands on it is not.
 */
export class Site extends Frame {
  readonly up: number
  constructor(F: Frame, up = F instanceof Site ? F.up : 0) {
    super(F.b, F.cx, F.cy, F.bearing, F.base)
    this.deep = F.deep
    this.up = up
  }
  override q(u: number, v: number, z: number, ...s: number[]) {
    return super.q(u, v, z + this.up, ...s)
  }
  override sub(u: number, v: number, turn = 0, dz = 0) {
    return new Site(super.sub(u, v, turn, dz), this.up)
  }
  /** A frame standing at (u, v) at height z of the building, over its level or under it. */
  on(u: number, v: number, z: number, turn = 0) {
    return new Site(super.sub(u, v, turn, Math.min(0, z)), Math.max(0, z))
  }
}

/**
 * Builds what stands in each of its works' years, within those being built now: `build` is
 * told which of the `years` it draws, counted back from the last, should the works be longer.
 */
export function yearly(F: Frame, years: number, build: (S: Site, i: number) => void) {
  const b = F.b
  const W = b.works
  if (!W) return
  b.works = null
  b.rise = null
  for (let y = W.first; y <= Math.min(W.last, W.to); y++) {
    b.dates = [y, y, 1, 0]
    build(new Site(F), Math.max(0, years - 1 - (W.to - y)))
  }
  b.works = W
  b.dates = ALWAYS
}

/**
 * Builds once what stands alike from year `a` to `z` of its works, 0 the first of `years`
 * counted back from the last, within those being built now.
 */
export function during(
  F: Frame,
  years: number,
  a: number,
  z: number,
  build: (S: Site) => void,
) {
  const b = F.b
  const W = b.works
  if (!W) return
  const first = W.to - (years - 1)
  const [from, to] = [Math.max(first + a, W.first), Math.min(first + z, W.last)]
  if (from > to) return
  b.works = null
  b.rise = null
  b.dates = [from, to, 1, 0]
  build(new Site(F))
  b.works = W
  b.dates = ALWAYS
}
