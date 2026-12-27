/**
 * The Euripus, the canal that carried Agrippa's lake off to the Tiber: "two parallel walls in
 * opus reticulatum and tufa ashlar masonry" either side of its channel, with marble and
 * travertine "elsewhere in the structure" (Digital Augustan Rome, Euripus). Its water and its
 * bed are the streams' (campus.ts); the walls, and their coping of travertine, are drawn here.
 *
 * Guessed: how high the walls stood, the coping, and the works.
 */
import * as THREE from 'three/webgpu'
import type { Ribbon } from './campus.ts'
import { Frame } from './architecture.ts'
import { type Builder, C, STONE } from './builder.ts'
import { COL, heap } from './stuffs.ts'
import { lag } from './works.ts'

const RETICULATE = new THREE.Color('#BDAF93')
/** A wall's thickness, how far it goes under the water and stands over the banks, metres. */
const WALL = { thick: 0.6, down: 1.9, over: 0.95 }

/** A canal's two walls along its course, in years of works a length at a time from the lake. */
export function canal(b: Builder, r: Ribbon) {
  const { from } = r.walled!
  const n = r.pts.length
  const wall = (a: number, z: number) => {
    for (let i = a; i + 1 < z; i++) {
      const [p, q] = [r.pts[i], r.pts[i + 1]]
      if (p[2] < 0.5 && q[2] < 0.5) continue
      for (const s of [-1, 1]) side(b, r, i, s)
    }
  }
  for (let y = from; y < r.years[0]; y++) {
    b.dates = [y, y, 1, 0]
    const done = Math.round((n * (y - from + 0.5)) / (r.years[0] - from))
    wall(0, done)
    trench(b, r, done)
  }
  b.dates = [r.years[0], r.years[1], 1, 0]
  wall(0, n)
}

/** The next stretch, dug and not yet walled: bare earth between two lines of spoil. */
function trench(b: Builder, r: Ribbon, from: number) {
  const to = Math.min(r.pts.length - 1, from + AHEAD)
  for (let i = from; i < to; i++) {
    const [p, q] = [r.pts[i], r.pts[i + 1]]
    if (p[2] < 0.5 || q[2] < 0.5) continue
    const base = p[4]
    const at = (j: number, out: number) => {
      const [x, y, , half, level] = r.pts[j]
      const [nx, ny] = left(r, j)
      return [x + nx * out * half, y + ny * out * half, level - base + 0.12]
    }
    b.quad(at(i, -1.25), at(i + 1, -1.25), at(i + 1, 1.25), at(i, 1.25), base, COL.pit)
    if (i % 3) continue
    for (const s of [-1, 1]) {
      const [x, y] = at(i, s * 3)
      heap(new Frame(b, x, y, 0, base + 0.9), 1.6 + lag(i + s) * 0.7, 1, COL.earth, i + s)
    }
  }
}

/** How many points of its line are dug ahead of the walls. */
const AHEAD = 40

/** The way left of the course at a point, so that neighbouring lengths of wall meet. */
function left(r: Ribbon, i: number) {
  const [a, c] = [r.pts[Math.max(0, i - 1)], r.pts[Math.min(r.pts.length - 1, i + 1)]]
  const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1
  return [-(c[1] - a[1]) / l, (c[0] - a[0]) / l]
}

function side(b: Builder, r: Ribbon, i: number, s: number) {
  const base = r.pts[i][4]
  const at = (j: number, out: number, z: number) => {
    const [x, y, , half, level] = r.pts[j]
    const [nx, ny] = left(r, j)
    return [x + nx * s * (half + out), y + ny * s * (half + out), level - base + z]
  }
  const band = (
    o0: number,
    o1: number,
    z0: number,
    z1: number,
    col: THREE.Color,
    top: THREE.Color,
  ) => {
    for (const o of [o0, o1])
      b.quad(at(i, o, z0), at(i + 1, o, z0), at(i + 1, o, z1), at(i, o, z1), base, col)
    b.quad(at(i, o0, z1), at(i + 1, o0, z1), at(i + 1, o1, z1), at(i, o1, z1), base, top)
  }
  const { thick, down, over } = WALL
  band(0, thick, -down, over - 0.2, i % 5 ? RETICULATE : C.tufaYellow, RETICULATE)
  band(-0.08, thick + 0.08, over - 0.2, over, STONE.travertine.face, STONE.travertine.face)
}
