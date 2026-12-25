/**
 * What a great building site is made of, for the buildings whose works are drawn year by
 * year from their own evidence (mausoleum.ts, tabularium.ts, marcellus.ts, sosianus.ts,
 * pompey.ts, capitolinus.ts, aemilia.ts, iulium.ts, palatinus.ts, bridgeworks.ts): surfaces of concrete,
 * earth and stone (`RAW`), shuttering, and the stuffs heaped and stacked about it. Sand, lime
 * and stone lie sorted in heaps as on the site at Pompeii left half done in 79 CE (Vaserman et
 * al., Nature Communications 16, 2025).
 */
import * as THREE from 'three/webgpu'
import { Frame, PART } from './architecture.ts'
import { ALWAYS, LIFT, type Pt, RAW, SKIN } from './builder.ts'
import { beam, lag, type Rect, SITE_COLOURS as SITE } from './works.ts'

export const COL = {
  concrete: new THREE.Color('#B7A78F'),
  earth: new THREE.Color('#A0865F'),
  pit: new THREE.Color('#957C57'),
  pozzolana: new THREE.Color('#8A7060'),
  rubble: new THREE.Color('#A8967C'),
  lime: new THREE.Color('#F1EDE4'),
  chips: new THREE.Color('#D2C2A0'),
  water: new THREE.Color('#7F9AA0'),
  plank: [
    new THREE.Color('#A98C66'),
    new THREE.Color('#9A7E5B'),
    new THREE.Color('#B39770'),
  ],
  white: new THREE.Color('#FFFFFF'),
}

export const at = (r: number, a: number): Pt => [Math.cos(a) * r, Math.sin(a) * r]

/** Paints what `build` builds as one of the site's stuffs (`RAW`). */
export function as(F: Frame, kind: number, build: () => void) {
  const look = F.b.look
  F.b.look = SKIN.raw * 10 + kind
  build()
  F.b.look = look
}

/** A polygon lying at `z`, or at each corner's own height, open at `holes`. */
export function flat(
  F: Frame,
  ring: Pt[],
  z: number | ((p: Pt) => number),
  kind: number,
  col: THREE.Color,
  holes: Pt[][] = [],
) {
  const vectors = (r: Pt[]) => r.map(([x, y]) => new THREE.Vector2(x, y))
  const all = [ring, ...holes].flat()
  const p = (i: number) => {
    const [u, v] = all[i]
    return [u, v, typeof z === 'number' ? z : z(all[i]), u, v, 0]
  }
  as(F, kind, () => {
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(
      vectors(ring),
      holes.map(vectors),
    ))
      F.tri(p(i), p(j), p(k), col)
  })
}

/** Upright faces along a line of points, from z0 to z1. */
export function upright(
  F: Frame,
  line: Pt[],
  z0: number,
  z1: number,
  kind: number,
  col: THREE.Color,
) {
  if (z1 <= z0) return
  as(F, kind, () => {
    let s = 0
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i], line[i + 1]]
      const e = s + Math.hypot(q[0] - p[0], q[1] - p[1])
      F.skinQuad(
        [...p, z0, s, z0, 0],
        [...q, z0, e, z0, 0],
        [...q, z1, e, z1, 0],
        [...p, z1, s, z1, 0],
        col,
      )
      s = e
    }
  })
}

/** Courses of `c` metres as the shader's measure has them (`RAW.ashlar`): under ground, stretched. */
const up = (z: number, c: number) => 2.5 + ((z < 0 ? z * 1.5 : z) / c + 60) * LIFT
const run = (a: number, c: number) => ((a + 60) * LIFT) / c

/** A piece of a wall of squared stone, in courses of `c`. */
export function ashlar(
  F: Frame,
  [u0, u1, v0, v1]: Rect,
  z0: number,
  z1: number,
  c: number,
  col: THREE.Color,
  top = true,
) {
  if (z1 <= z0 + 1e-6) return
  // The scale changes at the ground.
  if (z0 < 0 && z1 > 0) {
    ashlar(F, [u0, u1, v0, v1], z0, 0, c, col, false)
    ashlar(F, [u0, u1, v0, v1], 0, z1, c, col, top)
    return
  }
  as(F, RAW.ashlar, () => {
    const face = (p: Pt, q: Pt, a: number, b: number) =>
      F.skinQuad(
        [...p, z0, run(a, c), up(z0, c), 0],
        [...q, z0, run(b, c), up(z0, c), 0],
        [...q, z1, run(b, c), up(z1, c), 0],
        [...p, z1, run(a, c), up(z1, c), 0],
        col,
      )
    face([u0, v1], [u1, v1], u0, u1)
    face([u0, v0], [u1, v0], u0, u1)
    face([u0, v0], [u0, v1], v0, v1)
    face([u1, v0], [u1, v1], v0, v1)
    if (!top) return
    const long = v1 - v0 > u1 - u0
    const at = (u: number, v: number) => {
      const [a, b] = long ? [v, u - u0] : [u, v - v0]
      return [u, v, z1, run(a, c), 2.5 + (b / 0.62) * LIFT, 0]
    }
    F.skinQuad(at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1), col)
  })
}

/** Upright faces of squared stone along a line of points, in courses of `c`, their foot and head level or [at its start, at its end]. */
export function coursed(
  F: Frame,
  line: Pt[],
  z0: number | Pt,
  z1: number | Pt,
  c: number,
  col: THREE.Color,
) {
  const [lo, hi] = [z0, z1].map((z) => (typeof z === 'number' ? [z, z] : z))
  as(F, RAW.ashlar, () => {
    let s = 0
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i], line[i + 1]]
      const e = s + Math.hypot(q[0] - p[0], q[1] - p[1])
      const at = (r: Pt, z: number, d: number) => [...r, z, run(d, c), up(z, c), 0]
      F.skinQuad(at(p, lo[0], s), at(q, lo[1], e), at(q, hi[1], e), at(p, hi[0], s), col)
      s = e
    }
  })
}

/**
 * A wall going up along v (or u), its courses `n` on average, racked back to its ends as
 * walls are raised; `full` courses at most.
 */
export function rising(
  F: Frame,
  [u0, u1, v0, v1]: Rect,
  z0: number,
  n: number,
  full: number,
  c: number,
  col: THREE.Color,
  seed: number,
  deep = z0,
) {
  if (n <= 0) return
  if (n >= full) return ashlar(F, [u0, u1, v0, v1], deep, z0 + full * c, c, col)
  const long = v1 - v0 > u1 - u0
  const [a0, a1] = long ? [v0, v1] : [u0, u1]
  const k = Math.max(1, Math.round((a1 - a0) / 2.4))
  for (let i = 0; i < k; i++) {
    const [a, b] = [a0 + ((a1 - a0) * i) / k, a0 + ((a1 - a0) * (i + 1)) / k]
    // Highest at its corners, which are laid first and lead the rest.
    const t = Math.abs((i + 0.5) / k - 0.5) * 2
    const m = Math.round(n - 1.5 + t * 2.4 + (lag(seed + i) - 0.5) * 1.2)
    const h = Math.min(full, Math.max(1, m))
    ashlar(F, long ? [u0, u1, a, b] : [a, b, v0, v1], deep, z0 + h * c, c, col)
  }
}

/** Runs of equal values of `of` over 0 to n, as [value, first, one past last]. */
export function runs<T>(n: number, of: (i: number) => T): [T, number, number][] {
  const out: [T, number, number][] = []
  for (let i = 0; i < n; i++) {
    const v = of(i)
    const last = out[out.length - 1]
    if (last && last[0] === v) last[2] = i + 1
    else out.push([v, i, i + 1])
  }
  return out
}

/** Shuttering: planks on edge along a line of points, held by posts. */
export function planks(F: Frame, line: Pt[], z0: number, z1: number, seed: number) {
  const n = Math.max(1, Math.round((z1 - z0) / 0.3))
  for (let i = 0; i + 1 < line.length; i++) {
    const [p, q] = [line[i], line[i + 1]]
    for (let j = 0; j < n; j++) {
      const [a, c] = [z0 + ((z1 - z0) * j) / n, z0 + ((z1 - z0) * (j + 1)) / n]
      const col = COL.plank[Math.floor(lag(seed * 7 + i * 3 + j) * 3)]
      F.quad([...p, a], [...q, a], [...q, c], [...p, c], col)
    }
    beam(F, [...p, z0 - 0.1], [...p, z1 + 0.25], 0.13, SITE.timber)
  }
}

/**
 * A surface over a grid of points, shaded as one rounded one; `round` joins its last
 * column to its first.
 */
export function moulded(
  F: Frame,
  rows: number[][][],
  kind: number,
  col: THREE.Color,
  round = false,
) {
  const [J, I] = [rows.length, rows[0].length]
  const cross = (p: number[], q: number[], r: number[]) => {
    const [a, c] = [p, r].map((e) => e.slice(0, 3).map((x, k) => x - q[k]))
    return [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]
  }
  const get = (j: number, i: number) =>
    rows[Math.max(0, Math.min(J - 1, j))][
      round ? (i + I) % I : Math.max(0, Math.min(I - 1, i))
    ]
  const normal = (j: number, i: number) => {
    const [a, c, d, e] = [get(j - 1, i), get(j + 1, i), get(j, i - 1), get(j, i + 1)]
    const n = cross(
      a.map((x, k) => x - c[k]),
      [0, 0, 0],
      d.map((x, k) => x - e[k]),
    )
    const l = Math.hypot(...n)
    // At a point where they all meet, a heap's top.
    if (l < 1e-6) return [0, 0, 1]
    const up = n[2] < 0 ? -1 / l : 1 / l
    return n.map((x) => x * up)
  }
  const put = (...c: [number, number][]) => {
    const p = c.map(([j, i]) => get(j, i))
    if (
      p[0].every((x, k) => k > 2 || x === p[2][k]) ||
      p[1].every((x, k) => k > 2 || x === p[2][k])
    )
      return
    // Turned the way the triangle winds.
    const way = cross(p[0], p[1], p[2])[2] > 0 ? -1 : 1
    const n = c.map(([j, i]) => {
      const [u, v, z] = normal(j, i).map((x) => x * way)
      return [F.r[0] * u + F.f[0] * v, F.r[1] * u + F.f[1] * v, z]
    })
    F.tri(p[0], p[1], p[2], col, n)
  }
  as(F, kind, () => {
    for (let j = 0; j + 1 < J; j++)
      for (let i = 0; i < (round ? I : I - 1); i++) {
        put([j, i], [j, i + 1], [j + 1, i + 1])
        put([j, i], [j + 1, i + 1], [j + 1, i])
      }
  })
}

/** A squared block with its corners at u0–u1, v0–v1, lying on z0. */
export function block(
  F: Frame,
  col: THREE.Color,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z0: number,
  z1: number,
) {
  F.box(u0, u1, v0, v1, z0, z1, col)
}

/** Blocks stacked on bearers, `n` long and two across, `high` courses. */
export function stack(F: Frame, face: THREE.Color, n: number, high: number, seed: number) {
  for (let h = 0; h < high; h++)
    for (let j = 0; j < n; j++)
      for (const e of [0, 1]) {
        if (h === high - 1 && lag(seed + j * 3 + e) < 0.3) continue
        const [du, dv] = [
          (lag(seed + j + h * 5) - 0.5) * 0.12,
          (lag(seed + j * 2 + e) - 0.5) * 0.14,
        ]
        const u = (j - (n - 1) / 2) * 1.55 + du
        const v = (e - 0.5) * 0.85 + dv
        const z = 0.14 + h * 0.76
        block(F, face, u - 0.7, u + 0.7, v - 0.36, v + 0.36, z, z + 0.68)
      }
  for (const u of [-1.5, 0, 1.5]) F.box(u - 0.08, u + 0.08, -0.9, 0.9, 0, 0.14, SITE.timber)
}

/** A heap, its side a slack curve and its foot ragged. */
export function heap(
  F: Frame,
  r: number,
  h: number,
  col: THREE.Color,
  seed: number,
  z0 = 0,
  kind: number = RAW.earth,
) {
  // As fine as its size calls for.
  const n = r < 1.7 ? 8 : 18
  const rows: [number, number][] = [
    [1, 0],
    ...(r < 1.7 ? [] : ([[0.72, 0.3]] as [number, number][])),
    [0.45, 0.68],
    ...(r < 1.7 ? [] : ([[0.16, 0.97]] as [number, number][])),
  ]
  const p = (j: number, i: number) => {
    const [w, z] = rows[j]
    const a = (i / n) * Math.PI * 2
    const e = 1 + 0.16 * Math.sin(2 * a + seed) + 0.1 * Math.sin(3 * a + seed * 2.3)
    const [u, v] = at(r * w * e, a)
    return [u, v * 0.85, z0 + z * h - (j ? 0 : 0.1), u, v, 0]
  }
  const grid = rows.map((_, j) => Array.from({ length: n }, (_, i) => p(j, i)))
  grid.push(Array.from({ length: n }, () => [0, 0, z0 + h, 0, 0, 0]))
  moulded(F, grid, kind, col, true)
}

/** Cut tufa for the walls' faces, stacked square. */
export function cubes(F: Frame, seed: number) {
  const h = 0.8 + lag(seed) * 0.5
  const side = (line: Pt[]) => upright(F, line, 0, h, RAW.reticulate, PART.tufa)
  const c: Pt[] = [
    [-1.1, -0.8],
    [1.1, -0.8],
    [1.1, 0.8],
    [-1.1, 0.8],
    [-1.1, -0.8],
  ]
  side(c)
  flat(F, c.slice(0, 4), h, RAW.concrete, PART.tufa)
}

/** A pit of lime slaking, boarded, and the trough of water by it. */
export function pit(F: Frame) {
  const tank = (
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    h: number,
    col: THREE.Color,
  ) => {
    for (const [a, c, e, g] of [
      [u0, u1, v0 - 0.12, v0],
      [u0, u1, v1, v1 + 0.12],
      [u0 - 0.12, u0, v0 - 0.12, v1 + 0.12],
      [u1, u1 + 0.12, v0 - 0.12, v1 + 0.12],
    ])
      F.box(a, c, e, g, -0.2, h, COL.plank[1])
    F.quad(
      [u0, v0, h - 0.12],
      [u1, v0, h - 0.12],
      [u1, v1, h - 0.12],
      [u0, v1, h - 0.12],
      col,
    )
  }
  tank(-3.4, 0.4, -1.4, 1.4, 0.45, COL.lime)
  tank(1.2, 3.2, -0.8, 0.8, 0.6, COL.water)
  heap(F.sub(-5.2, 0.4), 1.3, 0.8, COL.lime, 17, 0, RAW.concrete)
}

/** A shelter of poles with a lean-to roof of boards. */
export function shed(F: Frame) {
  const [w, d] = [3, 1.7]
  for (const u of [-w, 0, w]) {
    beam(F, [u, -d, 0], [u, -d, 2.3], 0.16, SITE.pole)
    beam(F, [u, d, 0], [u, d, 3], 0.16, SITE.pole)
  }
  for (let j = 0; j < 9; j++) {
    const [a, c] = [
      -w - 0.3 + (j * (2 * w + 0.6)) / 9,
      -w - 0.3 + ((j + 1) * (2 * w + 0.6)) / 9,
    ]
    F.quad(
      [a, -d - 0.4, 2.25],
      [c, -d - 0.4, 2.25],
      [c, d + 0.3, 3.1],
      [a, d + 0.3, 3.1],
      COL.plank[(j * 2) % 3],
    )
  }
  F.quad([-w, d, 0], [w, d, 0], [w, d, 3], [-w, d, 3], COL.plank[1])
}

/**
 * A frame whose ground can be raised on what is built, `up` metres: the frame's own base is
 * the ground's, drawn with the terrain's exaggeration, which what stands on it is not.
 */
export class Site extends Frame {
  readonly up: number
  constructor(F: Frame, up = 0) {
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

/** What nothing else is shaded by: the yard's clutter. */
export function clutter(F: Frame, build: () => void) {
  const { occludes } = F.b
  F.b.occludes = false
  build()
  F.b.occludes = occludes
}

/** Ground worn bare: wholly within `of` (metres outside it: 0 inside), and out over `fade`. */
export function trodden(
  F: Frame,
  [u0, u1, v0, v1]: Rect,
  step: number,
  of: (u: number, v: number) => number,
  fade = 4,
) {
  const up = [0, 0, 1]
  const [n, m] = [Math.ceil((u1 - u0) / step), Math.ceil((v1 - v0) / step)]
  const p = (i: number, j: number) => {
    const [u, v] = [u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * j) / m]
    return [u, v, 0.08, u, v, Math.max(0, 1 - Math.max(0, of(u, v)) / fade)]
  }
  as(F, RAW.ground, () => {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const q = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]
        if (q.every((e) => e[5] === 0)) continue
        F.tri(q[0], q[1], q[2], COL.white, [up, up, up])
        F.tri(q[0], q[2], q[3], COL.white, [up, up, up])
      }
  })
}

/** A yard's bare earth on ground that is paved round it: a rectangle, its edge ragged. */
export function dirt(F: Frame, [u0, u1, v0, v1]: Rect, seed: number) {
  const line = (a: Pt, b: Pt, k: number): Pt[] => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.2))
    return Array.from({ length: n }, (_, j) => {
      const t = j / n
      const [e, g] = [lag(seed + k * 31 + j * 3) - 0.5, lag(seed + k * 17 + j * 5) - 0.5]
      return [a[0] + (b[0] - a[0]) * t + e * 0.9, a[1] + (b[1] - a[1]) * t + g * 0.9]
    })
  }
  const c: Pt[] = [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ]
  const ring = c.flatMap((p, k) => line(p, c[(k + 1) % 4], k))
  flat(F, ring, 0.05, RAW.earth, COL.earth)
}
