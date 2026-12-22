import type { Order } from './architecture.ts'

/**
 * The carving of the columns' capitals, drawn only close in (ModelLayer): the leaves
 * and scrolls of the Corinthian, the spirals of the Ionic, the rounded mouldings of the
 * Tuscan and Doric. Each is one shape, drawn as copies, laid over the plain form its
 * column always has (`Frame.column`), so that from afar nothing is missing but relief.
 *
 * The proportions are Vitruvius' rules: 4.1.11–12 for the Corinthian, 3.5.5–7 for the
 * Ionic, 4.3.4 for the Doric, 4.7.3 for the Tuscan. How any one temple's were carved is
 * known for few, so all of an order are alike, and shafts are left plain. How the
 * Corinthian's leaves, stalks and scrolls are set follows the plate in Morgan's
 * translation that draws Vitruvius' capital beside those of Tivoli, Assisi, Cori and Rome.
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

/**
 * The Corinthian abacus's plain outline: each face bent in by a ninth of its breadth
 * (4.1.11). A little within the curve its carving gives it, which it lies under.
 */
export function hollowAbacus(half: number): [number, number][] {
  const mid = half - (2 * half) / 9 - half * 0.13
  return [0, 1, 2, 3].flatMap((k): [number, number][] => {
    const turn = ([x, y]: [number, number]): [number, number] =>
      k === 0 ? [x, y] : k === 1 ? [-y, x] : k === 2 ? [-x, -y] : [y, -x]
    return [turn([half * 0.87, -half * 0.87]), turn([mid, 0])]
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

const TILE_M = 45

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

/**
 * The carving of an order's capital, a column of 1 across, its top's middle at the
 * origin; not `fine`, with fewer faces, for one a little way off.
 */
export function carving(order: Carved, fine = true): Carving {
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
  const turned = (
    profile: [r: number, z: number, shade?: number][],
    sides = fine ? 20 : 10,
  ) => {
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

  /** A curved surface through rows of points, shaded as one; `shades` as the rows are. */
  function sheet(rows: P[][], shades: number[][]) {
    const [m, n] = [rows.length - 1, rows[0].length - 1]
    const facing = rows.map((row, a) =>
      row.map((_, b) =>
        unit(
          cross(
            sub(rows[a][Math.min(n, b + 1)], rows[a][Math.max(0, b - 1)]),
            sub(rows[Math.min(m, a + 1)][b], rows[Math.max(0, a - 1)][b]),
          ),
        ),
      ),
    )
    for (let a = 0; a < m; a++)
      for (let b = 0; b < n; b++) {
        const at: [number, number][] = [
          [a, b],
          [a, b + 1],
          [a + 1, b + 1],
          [a + 1, b],
        ]
        const [p, q, t, w] = at.map(([x, y]) => rows[x][y])
        quad(
          p,
          q,
          t,
          w,
          at.map(([x, y]) => shades[x][y]),
          at.map(([x, y]) => facing[x][y]),
        )
      }
  }

  function corinthian() {
    const { h, abacus, half } = CAPITAL.corinthian
    const third = (h - abacus) / 3
    /** The bell's radius at height z: upright, then opening to its lip. */
    const bell = (z: number) => 0.447 + 0.06 * Math.max(0, (z + h) / (h - abacus)) ** 3
    // The ring at the foot of the bell, and the bell, in the shade of its leaves.
    turned(
      [
        [0.42, -h - 0.02, 0.8],
        [0.46, -h, 1],
        [0.46, -h + 0.025, 1],
        [0.44, -h + 0.04, 0.55],
        [bell(-abacus - third), -abacus - third, 0.62],
        [bell(-abacus - 0.03), -abacus - 0.03, 0.8],
        [0.525, -abacus, 0.75],
      ],
      fine ? 18 : 10,
    )
    /** Round the bell from angle g: x along its skin, `out` from it, at height z. */
    const skin = (g: number, x: number, out: number, z: number): P => {
      const [a, q] = [g + x / 0.48, bell(z) + out]
      return [Math.cos(a) * q, Math.sin(a) * q, z]
    }
    // Half an acanthus leaf, from the foot: how far up, how far it leans out, its
    // breadth, which its lobes let in and out, and how deep a row lies between two lobes.
    const outline: [up: number, out: number, wide: number, deep: number][] = fine
      ? [
          [0, 0.012, 0.125, 0.6],
          [0.13, 0.018, 0.158, 0.88],
          [0.22, 0.02, 0.112, 0.58],
          [0.37, 0.028, 0.172, 0.98],
          [0.46, 0.032, 0.12, 0.64],
          [0.62, 0.05, 0.17, 1.04],
          [0.7, 0.058, 0.118, 0.72],
          [0.84, 0.09, 0.142, 1.1],
          [0.95, 0.13, 0.115, 1.16],
          [1, 0.168, 0.086, 1.18],
          [0.965, 0.2, 0.055, 1.08],
          [0.87, 0.212, 0.016, 0.85],
        ]
      : [
          [0, 0.012, 0.13, 0.7],
          [0.4, 0.03, 0.16, 0.88],
          [0.76, 0.07, 0.148, 1],
          [0.98, 0.14, 0.1, 1.12],
          [0.97, 0.2, 0.025, 1.05],
        ]
    const leaf = (g: number, foot: number, tall: number, wide: number, from: number) => {
      const rows = outline.filter(([up], i) => up >= from || i > outline.length / 2)
      for (const side of [-1, 1])
        sheet(
          rows.map(([up, out, w]) =>
            (fine ? [0, 0.5, 1] : [0, 1]).map((c) =>
              // The midrib stands up, the blade sinks beside it, and the lobes turn out
              // again at the edge, each pointing up.
              skin(
                g,
                side * w * wide * c,
                out + (c === 0 ? 0.034 : c === 1 ? 0.014 : 0),
                foot + tall * (up + (up < 0.8 ? 0.09 * c * c : -0.06 * c * c)),
              ),
            ),
          ),
          rows.map(([, , , deep]) =>
            fine ? [Math.max(1, deep), deep * 0.94, deep * 0.86] : [deep, deep * 0.92],
          ),
        )
    }
    // Eight leaves a third of the height, and behind them eight of two, which stand in
    // the middle of each face and under each corner.
    for (let k = 0; k < 8; k++) {
      leaf(((k + 0.5) / 8) * Math.PI * 2, -h + 0.03, third - 0.01, 1, 0)
      leaf((k / 8) * Math.PI * 2, -h + 0.03, third * 2 - 0.02, 0.98, 0.35)
    }

    /**
     * A stem from `foot`, over and round into a scroll about `eye` in the upright plane
     * they share: a band `wide` across its face, which looks along `look`, and `deep` behind.
     */
    const scroll = (
      foot: P,
      eye: P,
      look: P,
      r: number,
      wide: number,
      deep: number,
      n: number,
    ) => {
      const w = unit([eye[0] - foot[0], eye[1] - foot[1], 0])
      const reach = (eye[0] - foot[0]) * w[0] + (eye[1] - foot[1]) * w[1]
      // Points of that plane: along w from the eye, and up from it.
      const line: [number, number][] = []
      const start = 2.05
      const rise = foot[2] - eye[2]
      const join: [number, number] = [Math.cos(start) * r, Math.sin(start) * r]
      const stem = fine ? 4 : 2
      for (let i = 0; i < stem; i++) {
        // Up first, then bending over to the scroll.
        const t = i / stem
        const by: [number, number] = [-reach * 0.93, (rise + join[1]) * 0.45]
        line.push([
          (1 - t) ** 2 * -reach + 2 * t * (1 - t) * by[0] + t * t * join[0],
          (1 - t) ** 2 * rise + 2 * t * (1 - t) * by[1] + t * t * join[1],
        ])
      }
      const turns = 1.6
      for (let i = 0; i <= n; i++) {
        const t = i / n
        const g = start - t * turns * Math.PI * 2
        const q = r * (1 - 0.78 * t ** 0.8)
        line.push([Math.cos(g) * q, Math.sin(g) * q])
      }
      const m = line.length - 1
      const at = ([x, y]: [number, number], back: number): P => [
        eye[0] + w[0] * x - look[0] * back,
        eye[1] + w[1] * x - look[1] * back,
        eye[2] + y,
      ]
      const edges = line.map((p, i) => {
        const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(m, i + 1)]]
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        const out = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
        // Narrower as it winds in.
        const k =
          (wide / 2) * (i < stem ? 0.8 + (0.2 * i) / stem : 1 - (0.62 * (i - stem)) / n)
        return [1, -1].map((s): [number, number] => [
          p[0] + out[0] * k * s,
          p[1] + out[1] * k * s,
        ])
      })
      for (let i = 0; i < m; i++) {
        const [a, b] = [edges[i], edges[i + 1]]
        // Its rim, then its face, hollowed towards the inner edge.
        quad(at(a[0], deep), at(b[0], deep), at(b[0], 0), at(a[0], 0), [0.75, 0.75, 1, 1])
        quad(
          at(a[0], 0),
          at(b[0], 0),
          at(b[1], wide * 0.3),
          at(a[1], wide * 0.3),
          [1.12, 1.12, 0.78, 0.78],
        )
      }
      // What is seen between its turns.
      for (let k = 0; k < 8; k++) {
        const on = (j: number): [number, number] => {
          const g = (j / 8) * Math.PI * 2
          return [Math.cos(g) * r * 0.9, Math.sin(g) * r * 0.9]
        }
        tri(
          at([0, 0], deep * 0.7),
          at(on(k), deep * 0.7),
          at(on(k + 1), deep * 0.7),
          [0.62, 0.62, 0.62],
        )
      }
    }
    /** A blade of the sheath a stem springs from: arching from `a` over `b` to its tip `c`. */
    const blade = (a: P, b: P, c: P, wide: number) => {
      const n = fine ? 5 : 3
      const rows: P[][] = []
      const shades: number[][] = []
      const chord = unit([c[0] - a[0], c[1] - a[1], 0])
      // Broad towards the bell and away from it.
      const g = Math.atan2(b[1], b[0])
      const out: P = [Math.cos(g), Math.sin(g), 0]
      for (let i = 0; i <= n; i++) {
        const t = i / n
        const p = [0, 1, 2].map(
          (k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * b[k] + t * t * c[k],
        )
        const w = wide * [0.5, 0.95, 1.05, 0.95, 0.6, 0.1][Math.round(t * 5)]
        rows.push(
          [-1, 0, 1].map((s): P => [
            p[0] + out[0] * w * s * 0.75 - chord[0] * Math.abs(s) * w * 0.3,
            p[1] + out[1] * w * s * 0.75 - chord[1] * Math.abs(s) * w * 0.3,
            p[2] - Math.abs(s) * w * 0.5 - s * w * 0.35,
          ]),
        )
        shades.push([0.8 + 0.2 * t, 1 + 0.12 * t, 0.86 + 0.2 * t])
      }
      sheet(rows, shades)
    }

    const corner = half * Math.SQRT2
    for (let k = 0; k < 8; k++) {
      // A stalk between each two of the tall leaves, sending one scroll to the corner
      // on its one side and a smaller to the middle of the face on its other.
      const g = ((k + 0.5) / 8) * Math.PI * 2
      const toCorner = k % 2 ? -1 : 1
      const c = g + (toCorner * Math.PI) / 8
      const f = g - (toCorner * Math.PI) / 8
      const low = -abacus - third * 1.12
      const [diag, face]: P[] = [c, f].map((a) => [Math.cos(a), Math.sin(a), 0])
      /** Towards the corner's side of the stalk, across the diagonal and across the face. */
      const across: P = [diag[1] * toCorner, -diag[0] * toCorner, 0]
      const along: P = [-face[1] * toCorner, face[0] * toCorner, 0]
      const eye: P = [
        diag[0] * (corner - 0.165) + across[0] * 0.062,
        diag[1] * (corner - 0.165) + across[1] * 0.062,
        -abacus - 0.128,
      ]
      const foot = skin(g, toCorner * 0.02, 0.03, low)
      const w = unit([eye[0] - foot[0], eye[1] - foot[1], 0])
      const look: P = [w[1] * toCorner, -w[0] * toCorner, 0]
      scroll(foot, eye, look, 0.118, 0.056, 0.062, fine ? 15 : 7)
      const inner: P = [
        face[0] * 0.562 + along[0] * 0.082,
        face[1] * 0.562 + along[1] * 0.082,
        -abacus - 0.085,
      ]
      const root = skin(g, -toCorner * 0.02, 0.035, low)
      const v = unit([inner[0] - root[0], inner[1] - root[1], 0])
      const front: P = [-v[1] * toCorner, v[0] * toCorner, 0]
      scroll(root, inner, front, 0.072, 0.036, 0.04, fine ? 13 : 6)
      // The stalk, with a collar, and the two blades of its sheath.
      const collar = low - 0.005
      const stalk = [
        [low - third * 0.75, 0.03, 0.7],
        [collar - 0.02, 0.042, 0.85],
        [collar, 0.056, 1.08],
        [collar + 0.02, 0.05, 1],
      ]
      sheet(
        stalk.map(([z, q]) =>
          [-1, -0.5, 0.5, 1].map((t) =>
            skin(g, Math.sin((t * Math.PI) / 2) * q, Math.cos((t * Math.PI) / 2) * q, z),
          ),
        ),
        stalk.map(([, , d]) => [d * 0.8, d, d, d * 0.8]),
      )
      blade(
        skin(g, toCorner * 0.02, 0.03, collar),
        skin(g, toCorner * 0.06, 0.1, collar + third * 0.95),
        skin(g, toCorner * 0.2, 0.2, collar + third * 0.42),
        0.07,
      )
      blade(
        skin(g, -toCorner * 0.02, 0.03, collar),
        skin(g, -toCorner * 0.045, 0.07, collar + third * 0.85),
        skin(g, -toCorner * 0.135, 0.12, collar + third * 0.36),
        0.055,
      )
    }

    // The abacus: its faces hollowed in a curve, its horns cut off, a moulding under its
    // upper edge.
    const n = fine ? 6 : 3
    const cut = 0.045
    const edge = (inset: number, z: number): P[] =>
      [0, 1, 2, 3].flatMap((k) =>
        Array.from({ length: n + 1 }, (_, i): P => {
          const y = (half - cut) * ((2 * i) / n - 1)
          const mid = half - (2 * half) / 9
          const x = mid + (half - mid) * (y / half) ** 2 - inset
          const q = y * (1 - inset / half)
          const [c, d] = [Math.cos((k * Math.PI) / 2), Math.sin((k * Math.PI) / 2)]
          return [c * x - d * q, d * x + c * q, z]
        }),
      )
    const section: [inset: number, z: number, shade: number][] = [
      [0.2, -abacus - 0.003, 0.6],
      [0.045, -abacus - 0.003, 0.75],
      [0.03, -abacus * 0.5, 0.85],
      [0.004, -abacus * 0.42, 0.95],
      [0, -0.003, 1.05],
      [0.12, -0.002, 1.05],
    ]
    section.slice(1).forEach(([inset, z, shade], i) => {
      const [a, b] = [edge(section[i][0], section[i][1]), edge(inset, z)]
      a.forEach((_, k) => {
        const e = (k + 1) % a.length
        const s = section[i][2]
        quad(a[k], a[e], b[e], b[k], [s, s, shade, shade])
      })
    })
    // A flower in the middle of each face, as big as the abacus is thick: six petals round a heart.
    for (let k = 0; k < 4; k++) {
      const f = (k / 4) * Math.PI * 2
      const mid = half - (2 * half) / 9
      const at = (g: number, q: number, out: number): P => {
        const [x, y] = [mid + out, Math.cos(g) * q]
        return [
          Math.cos(f) * x - Math.sin(f) * y,
          Math.sin(f) * x + Math.cos(f) * y,
          -abacus / 2 - 0.005 + Math.sin(g) * q,
        ]
      }
      for (let j = 0; j < 6; j++) {
        const g = ((j + 0.5) / 6) * Math.PI * 2
        for (const s of [-1, 1]) {
          const side = at(g + s * 0.42, 0.056, 0.034)
          tri(at(g, 0.012, 0.02), side, at(g, 0.05, 0.02), [0.7, 1.1, 0.85])
          tri(at(g, 0.05, 0.02), side, at(g, 0.076, 0.03), [0.85, 1.1, 1.05])
        }
        if (fine)
          tri(
            at(0, 0, 0.055),
            at(g, 0.022, 0.03),
            at(g + Math.PI / 3, 0.022, 0.03),
            [1.1, 0.9, 0.9],
          )
      }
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
      const n = fine ? 18 : 10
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
        const m = fine ? 34 : 14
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
