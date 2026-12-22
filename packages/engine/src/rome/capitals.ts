import type { Order } from './architecture.ts'

/**
 * The carving of the columns' capitals, drawn only close in (ModelLayer): the leaves
 * and scrolls of the Corinthian, the spirals of the Ionic, the rounded mouldings of the
 * Tuscan and Doric. Each is one shape, drawn as copies, laid over the plain form its
 * column always has (`Frame.column`), so that from afar nothing is missing but relief.
 *
 * The proportions are Vitruvius' rules: 4.1.11–12 for the Corinthian, 3.5.5–7 for the
 * Ionic, 4.3.4 for the Doric, 4.7.3 for the Tuscan. How any one temple's were carved is
 * known for few, so all of an order are alike, and shafts are left plain.
 */

/** Heights and breadths of each order's capital, in lower diameters of its column. */
export const CAPITAL = {
  /** As high as the column is thick; the abacus a seventh of that, its diagonal twice it. */
  corinthian: { h: 1, abacus: 1 / 7, half: Math.SQRT1_2 },
  /**
   * The abacus an eighteenth broader than the column, 1½ of the 9½ parts of half that
   * breadth; the scrolls the other eight, their eyes 4½ below it. `h` is to the foot of
   * the moulding between them, which the shaft runs up to.
   */
  ionic: { h: 0.37, abacus: 0.083, half: 19 / 36, eye: [0.361, 0.333], scroll: 0.222 },
  /** Half the thickness, in three parts: abacus, echinus, necking. */
  doric: { h: 0.5, abacus: 1 / 6, half: 13 / 24 },
  tuscan: { h: 0.5, abacus: 1 / 6, half: 0.5 },
} as const

/** The abacus's outline: each face curves in by a ninth of its breadth (4.1.11). */
export function hollowAbacus(half: number): [number, number][] {
  const mid = half - (2 * half) / 9
  return [0, 1, 2, 3].flatMap((k): [number, number][] => {
    const turn = ([x, y]: [number, number]): [number, number] =>
      k === 0 ? [x, y] : k === 1 ? [-y, x] : k === 2 ? [-x, -y] : [y, -x]
    return [turn([half, -half]), turn([mid, 0])]
  })
}

/** The capitals to draw, as the model's builder gathers them. */
export interface Capitals {
  /** `CAPITAL_STRIDE` numbers each, those of one tile together. */
  data: Float32Array
  tiles: { order: Carved; start: number; count: number; x: number; y: number; r: number }[]
}

/** The shapes there are: the Doric's differs from the Tuscan's in its breadth. */
export type Carved = Order

/**
 * A capital: x, y, its top over its ground, its ground; its frame's across, as long as
 * its column is thick; its colour; its level of evidence; the years it stands.
 */
export const CAPITAL_STRIDE = 12

/** One capital as it is built: its numbers, and what `finish` and the rest need of it. */
export interface Built {
  order: Carved
  /** The last vertex of its column, by which `mark` tells what was built since. */
  at: number
  x: number
  y: number
  top: number
  ground: number
  across: [number, number]
  colour: [number, number, number]
  level: number
  /** From, to, and the span part-built, as a vertex's. */
  dates: number[]
  /** What of its building stands while part-built, as a vertex's (`Builder.part`). */
  part: [number, number]
}

/** The years a capital can be seen in: not those when its building was cut off under it. */
export function standing(c: Built, course: number): [number, number][] {
  const [from, to, w0, w1] = c.dates
  if (from > to) return []
  if (w0 > w1 || c.part[0] >= 5e4) return [[from, to]]
  const [r0, r1] = c.part
  const whole = (year: number) => {
    if (r1 < 0) return c.top <= r0 + 0.02
    const done = Math.min(1, (year - w0 + 1) / (w1 - w0 + 1))
    const at =
      done > 0.999 ? r1 : r0 + Math.floor(((r1 - r0) * done) / course + 1e-3) * course
    return c.top <= at + 0.02
  }
  const spans: [number, number][] = []
  if (from < w0) spans.push([from, Math.min(to, w0 - 1)])
  // Works only rise: from the first year they have reached it, to their end.
  let y = Math.max(from, w0)
  const last = Math.min(to, w1)
  while (y <= last && !whole(y)) y++
  if (y <= last) spans.push([y, last])
  if (to > w1) spans.push([Math.max(from, w1 + 1), to])
  return spans.reduce<[number, number][]>((out, s) => {
    const before = out[out.length - 1]
    if (before && before[1] + 1 === s[0]) before[1] = s[1]
    else out.push([...s])
    return out
  }, [])
}

const TILE_M = 90

/** Gathers what was built into tiles of each order, one row for each span it stands. */
export function gather(built: Built[], ox: number, oy: number, course: number): Capitals {
  // The same capital in forms that follow on from each other stands once, for both.
  const rows = new Map<string, { order: Carved; row: number[] }[]>()
  for (const c of built)
    for (const [a, b] of standing(c, course)) {
      const row = [c.x - ox, c.y - oy, c.top, c.ground, ...c.across, ...c.colour, c.level]
      const key = [c.order, ...row].join()
      const same = rows.get(key) ?? []
      const before = same.find((s) => s.row[11] + 1 === a)
      if (before) before.row[11] = b
      else same.push({ order: c.order, row: [...row, a, b] })
      rows.set(key, same)
    }
  const byTile = new Map<string, { order: Carved; row: number[] }[]>()
  let n = 0
  for (const { order, row } of [...rows.values()].flat()) {
    const key = [order, Math.floor(row[0] / TILE_M), Math.floor(row[1] / TILE_M)].join()
    byTile.set(key, [...(byTile.get(key) ?? []), { order, row }])
    n++
  }
  const data = new Float32Array(n * CAPITAL_STRIDE)
  const tiles: Capitals['tiles'] = []
  let start = 0
  for (const all of byTile.values()) {
    const [x, y] = [0, 1].map((k) => {
      const at = all.map((c) => c.row[k])
      return (Math.min(...at) + Math.max(...at)) / 2
    })
    let r = 0
    all.forEach(({ row }, i) => {
      data.set(row, (start + i) * CAPITAL_STRIDE)
      r = Math.max(r, Math.hypot(row[0] - x, row[1] - y))
    })
    tiles.push({ order: all[0].order, start, count: all.length, x, y, r })
    start += all.length
  }
  return { data, tiles }
}

type P = [number, number, number]

/** A capital's carving: points, normals and how deep in shade each is, three a triangle. */
export interface Carving {
  position: Float32Array
  normal: Float32Array
  shade: Float32Array
}

/** The carving of an order's capital, a column of 1 across, its top's middle at the origin. */
export function carving(order: Carved): Carving {
  const [pos, nrm, shd]: number[][] = [[], [], []]
  const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const cross = (a: P, b: P): P => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
  const unit = (a: P): P => {
    const l = Math.hypot(...a) || 1
    return [a[0] / l, a[1] / l, a[2] / l]
  }
  const tri = (a: P, b: P, c: P, shade: number[], normals?: P[]) => {
    const flat = unit(cross(sub(b, a), sub(c, a)))
    // Wound to face the way its own normals do, by which its lit side is told.
    const n = normals?.[0]
    const back = n && n[0] * flat[0] + n[1] * flat[1] + n[2] * flat[2] < 0
    for (const i of back ? [0, 2, 1] : [0, 1, 2]) {
      pos.push(...[a, b, c][i])
      nrm.push(...(normals?.[i] ?? flat))
      shd.push(shade[i])
    }
  }
  const quad = (a: P, b: P, c: P, d: P, s: number[], n?: P[]) => {
    tri(a, b, c, [s[0], s[1], s[2]], n && [n[0], n[1], n[2]])
    tri(a, c, d, [s[0], s[2], s[3]], n && [n[0], n[2], n[3]])
  }
  /** A moulding turned round the column: radius and height, from the foot up. */
  const turned = (profile: [r: number, z: number, shade?: number][], sides = 20) => {
    const at = (k: number, [r, z]: [number, number, number?]): P => {
      const g = (k / sides) * Math.PI * 2
      return [Math.cos(g) * r, Math.sin(g) * r, z]
    }
    const out = (k: number, i: number): P => {
      const [p, q] = [
        profile[Math.max(0, i - 1)],
        profile[Math.min(profile.length - 1, i + 1)],
      ]
      const g = (k / sides) * Math.PI * 2
      const [dr, dz] = [q[0] - p[0], q[1] - p[1]]
      return unit([Math.cos(g) * dz, Math.sin(g) * dz, -dr])
    }
    for (let i = 0; i + 1 < profile.length; i++)
      for (let k = 0; k < sides; k++) {
        const [s, t] = [profile[i][2] ?? 1, profile[i + 1][2] ?? 1]
        quad(
          at(k, profile[i]),
          at(k + 1, profile[i]),
          at(k + 1, profile[i + 1]),
          at(k, profile[i + 1]),
          [s, s, t, t],
          [out(k, i), out(k + 1, i), out(k + 1, i + 1), out(k, i + 1)],
        )
      }
  }
  if (order === 'corinthian') corinthian()
  else if (order === 'ionic') ionic()
  else {
    // The ring under the necking, and the echinus swelling out to the abacus.
    const { h, abacus, half } = CAPITAL[order]
    const third = h / 3
    turned([
      [0.415, -h - 0.02, 0.8],
      [0.45, -h, 1],
      [0.45, -h + 0.03, 1],
      [0.43, -h + 0.05, 0.8],
      [0.43, -abacus - third, 0.85],
      [0.445, -abacus - third + 0.012, 1],
      [0.445, -abacus - third + 0.035, 0.85],
      [half * 0.91, -abacus - third * 0.55, 1],
      [half * 0.98, -abacus - third * 0.2, 0.9],
      [half * 0.95, -abacus + 0.002, 0.65],
    ])
  }

  function corinthian() {
    const { h, abacus, half } = CAPITAL.corinthian
    const third = (h - abacus) / 3
    // The ring at the foot of the bell, and the bell.
    turned([
      [0.42, -h - 0.02, 0.8],
      [0.455, -h, 1],
      [0.455, -h + 0.025, 1],
      [0.436, -h + 0.045, 0.5],
      // The bell itself, in the shade of its leaves.
      [0.493, -abacus - third * 0.9, 0.62],
      [0.52, -abacus - 0.03, 0.8],
      [0.53, -abacus, 0.7],
    ])
    /** The bell's radius at height z (`Frame.column`). */
    const bell = (z: number) => 0.42 + 0.08 * ((z + h) / (h - abacus))
    // Two rows of eight leaves, each folded down its midrib, its lobes cut in at the
    // edges, its tip curling over.
    const outline: [up: number, out: number, wide: number, shade: number][] = [
      [0.06, 0.03, 0.15, 0.72],
      [0.22, 0.036, 0.165, 0.86],
      [0.32, 0.038, 0.135, 0.82],
      [0.52, 0.048, 0.165, 0.98],
      [0.62, 0.055, 0.125, 0.95],
      [0.82, 0.085, 0.135, 1.08],
      [0.96, 0.13, 0.095, 1.15],
      [0.98, 0.18, 0.06, 1.15],
      [0.88, 0.2, 0.015, 1],
    ]
    for (const [row, foot, tall] of [
      [0, -h, third],
      [1, -h + third * 0.35, third * 1.65],
    ])
      for (let k = 0; k < 8; k++) {
        const g = ((k + (row ? 0.5 : 0)) / 8) * Math.PI * 2
        const [c, s] = [Math.cos(g), Math.sin(g)]
        const at = (i: number, side: number): P => {
          const [up, out, wide] = outline[i]
          const z = foot + tall * up
          // The edges lie nearer the bell than the midrib.
          const r = bell(z) + out + (side ? -0.03 : 0.018) + row * 0.012
          const w = side * wide
          return [c * r - s * w, s * r + c * w, z]
        }
        for (let i = 0; i + 1 < outline.length; i++)
          for (const side of [-1, 1]) {
            const [d0, d1] = [outline[i][3], outline[i + 1][3]]
            quad(at(i, 0), at(i, side), at(i + 1, side), at(i + 1, 0), [
              d0,
              d0 * 0.85,
              d1 * 0.85,
              d1,
            ])
          }
      }
    /** A ribbon rising out of the leaves and rolling up: its line, and which way it is broad. */
    const scroll = (line: P[], broad: P, w: number) => {
      const edge = (p: P, k: number): P => [
        p[0] + broad[0] * w * k,
        p[1] + broad[1] * w * k,
        p[2],
      ]
      for (let i = 0; i + 1 < line.length; i++) {
        const [s0, s1] = [i, i + 1].map((j) => 0.85 + 0.25 * (j / (line.length - 1)))
        quad(
          edge(line[i], -1),
          edge(line[i], 1),
          edge(line[i + 1], 1),
          edge(line[i + 1], -1),
          [s0, s0, s1, s1],
        )
      }
    }
    /** A stem from a to the roll's edge, then the roll: out along `way`, about `eye`. */
    const rolled = (
      a: P,
      eye: P,
      way: [number, number],
      r: number,
      turns: number,
      n: number,
    ) => {
      const line: P[] = [a]
      const on = (g: number, q: number): P => [
        eye[0] + way[0] * Math.cos(g) * q,
        eye[1] + way[1] * Math.cos(g) * q,
        eye[2] + Math.sin(g) * q,
      ]
      // Up its inner side, over the top, and down and round to the eye.
      const first = on(Math.PI, r)
      line.push([
        (a[0] + first[0]) / 2 - way[0] * 0.02,
        (a[1] + first[1]) / 2 - way[1] * 0.02,
        (a[2] + first[2]) / 2,
      ])
      for (let i = 0; i <= n; i++) {
        const t = i / n
        line.push(on(Math.PI - t * turns * Math.PI * 2, r * (1 - 0.8 * t)))
      }
      return line
    }
    for (let k = 0; k < 4; k++) {
      const g = ((k + 0.5) / 4) * Math.PI * 2
      const way: [number, number] = [Math.cos(g), Math.sin(g)]
      const across: P = [-way[1], way[0], 0]
      // The scrolls at the corners, in pairs, carrying the horns of the abacus.
      for (const s of [-1, 1]) {
        const foot: P = [
          way[0] * 0.53 + across[0] * s * 0.15,
          way[1] * 0.53 + across[1] * s * 0.15,
          -abacus - third * 1.15,
        ]
        const eye: P = [
          way[0] * (half * Math.SQRT2 - 0.17) + across[0] * s * 0.043,
          way[1] * (half * Math.SQRT2 - 0.17) + across[1] * s * 0.043,
          -abacus - 0.105,
        ]
        scroll(rolled(foot, eye, way, 0.1, 1.5, 12), across, 0.04)
      }
      // The smaller spirals under the flower in the middle of each face, and the flower.
      const f = (k / 4) * Math.PI * 2
      const [n, e]: [[number, number], [number, number]] = [
        [Math.cos(f), Math.sin(f)],
        [-Math.sin(f), Math.cos(f)],
      ]
      for (const s of [-1, 1]) {
        const at = (x: number, out: number, z: number): P => [
          n[0] * out + e[0] * s * x,
          n[1] * out + e[1] * s * x,
          z,
        ]
        scroll(
          rolled(
            at(0.17, 0.53, -abacus - third * 1.1),
            at(0.075, 0.56, -abacus - 0.075),
            [-e[0] * s, -e[1] * s],
            0.06,
            1.25,
            9,
          ),
          [n[0], n[1], 0],
          0.03,
        )
      }
      const mid = half - (2 * half) / 9
      const petal = (j: number, r: number, out: number): P => {
        const q = (j / 10) * Math.PI * 2
        return [
          n[0] * (mid + out) + e[0] * Math.cos(q) * r,
          n[1] * (mid + out) + e[1] * Math.cos(q) * r,
          -abacus / 2 + Math.sin(q) * r,
        ]
      }
      const heart: P = [n[0] * (mid + 0.06), n[1] * (mid + 0.06), -abacus / 2]
      for (let j = 0; j < 10; j++)
        tri(
          heart,
          petal(j, j % 2 ? 0.06 : 0.08, j % 2 ? 0.008 : 0.03),
          petal(j + 1, j % 2 ? 0.08 : 0.06, j % 2 ? 0.03 : 0.008),
          [1.05, 0.85, 0.85],
        )
    }
  }

  function ionic() {
    const {
      h,
      half,
      eye: [ex, ez],
      scroll: R,
    } = CAPITAL.ionic
    // The moulding between the scrolls, carved with eggs, over a ring.
    turned([
      [0.415, -h - 0.03, 0.8],
      [0.45, -h - 0.015, 1],
      [0.45, -h + 0.01, 0.9],
      [0.43, -h + 0.02, 0.7],
      [0.49, -h + 0.08, 1],
      [0.505, -h + 0.13, 0.75],
    ])
    const face = half - 1.5 / 18
    // The band that joins the scrolls over it, its upper edge raised as theirs is.
    const top = -ez + R
    for (const f of [-1, 1]) {
      const strip = (
        z0: number,
        y0: number,
        z1: number,
        y1: number,
        a: number,
        b: number,
      ) =>
        quad(
          [-ex, f * y0, z0],
          [ex, f * y0, z0],
          [ex, f * y1, z1],
          [-ex, f * y1, z1],
          [a, a, b, b],
        )
      strip(-ez + 0.09, face + 0.002, top, face + 0.002, 0.7, 0.8)
      strip(top - R * 0.24, face + 0.004, top - R * 0.1, face + 0.03, 0.7, 1.05)
      strip(top - R * 0.1, face + 0.03, top, face + 0.004, 1.05, 0.85)
      strip(top, face + 0.002, -CAPITAL.ionic.abacus, face + 0.02, 0.75, 0.7)
      // Its underside, over the eggs.
      strip(-ez + 0.09, face + 0.002, -ez + 0.09, 0, 0.5, 0.5)
    }
    for (const s of [-1, 1]) {
      // The bolster from the front scroll to the back, waisted in the middle.
      const along = [-1, -0.72, -0.3, 0, 0.3, 0.72, 1]
      const waist = [1, 0.95, 0.91, 0.9, 0.91, 0.95, 1]
      const n = 18
      const at = (i: number, k: number): P => {
        const g = (k / n) * Math.PI * 2
        const r = R * waist[i]
        return [s * ex + Math.cos(g) * r, along[i] * face, -ez + Math.sin(g) * r]
      }
      const out = (k: number): P => {
        const g = (k / n) * Math.PI * 2
        return [Math.cos(g), 0, Math.sin(g)]
      }
      for (let i = 0; i + 1 < along.length; i++)
        for (let k = 0; k < n; k++)
          quad(
            at(i, k),
            at(i, k + 1),
            at(i + 1, k + 1),
            at(i + 1, k),
            [waist[i], waist[i], waist[i + 1], waist[i + 1]].map((w) => w ** 3),
            [out(k), out(k + 1), out(k + 1), out(k)],
          )
      for (const f of [-1, 1]) {
        const on = (g: number, r: number, up: number): P => [
          // Inwards from the outer side over the top, as the scrolls roll.
          s * (ex + Math.cos(g) * r),
          f * (face + up),
          -ez + Math.sin(g) * r,
        ]
        for (let k = 0; k < n; k++)
          tri(
            on(0, 0, 0),
            on((k / n) * Math.PI * 2, R, 0),
            on(((k + 1) / n) * Math.PI * 2, R, 0),
            [0.66, 0.66, 0.66],
          )
        // The spiral's raised edge, two turns and a half in to the eye.
        const turns = 2.5
        const m = 34
        const line = (t: number, d: number, up: number) => {
          const g = Math.PI / 2 - t * turns * Math.PI * 2
          const r = R * Math.pow(0.24, t)
          return on(g, r * (1 - d), up)
        }
        for (let i = 0; i < m; i++) {
          const [t0, t1] = [i / m, (i + 1) / m]
          quad(
            line(t0, 0, 0.004),
            line(t1, 0, 0.004),
            line(t1, 0.1, 0.03),
            line(t0, 0.1, 0.03),
            [0.85, 0.85, 1.05, 1.05],
          )
          quad(
            line(t0, 0.1, 0.03),
            line(t1, 0.1, 0.03),
            line(t1, 0.24, 0.004),
            line(t0, 0.24, 0.004),
            [1.05, 1.05, 0.7, 0.7],
          )
        }
        for (let k = 0; k < 8; k++)
          tri(
            on(0, 0, 0.045),
            on((k / 8) * Math.PI * 2, R * 0.2, 0.012),
            on(((k + 1) / 8) * Math.PI * 2, R * 0.2, 0.012),
            [1.1, 0.95, 0.95],
          )
      }
    }
    // Eggs, five between the scrolls on the front and back.
    for (const f of [-1, 1])
      for (let k = -2; k <= 2; k++) {
        const g = (k / 2) * 0.44
        const egg = (j: number, r: number, up: number): P => {
          const q = (j / 8) * Math.PI * 2
          const across = Math.sin(g) * 0.49 + Math.cos(q) * 0.036 * r
          const depth = Math.cos(g) * 0.49 + up
          return [across, f * depth, -h + 0.08 + Math.sin(q) * 0.055 * r]
        }
        for (let j = 0; j < 8; j++) {
          quad(
            egg(j, 1, 0),
            egg(j + 1, 1, 0),
            egg(j + 1, 0.6, 0.025),
            egg(j, 0.6, 0.025),
            [0.6, 0.6, 0.95, 0.95],
          )
          tri(
            egg(0, 0, 0.034),
            egg(j, 0.6, 0.025),
            egg(j + 1, 0.6, 0.025),
            [1.05, 0.95, 0.95],
          )
        }
      }
  }
  return {
    position: new Float32Array(pos),
    normal: new Float32Array(nrm),
    shade: new Float32Array(shd),
  }
}
