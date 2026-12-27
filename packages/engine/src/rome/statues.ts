import type * as THREE from 'three/webgpu'
import type { Frame } from './architecture.ts'

/**
 * The statues and trophies that stood on the monuments, each of a thousand triangles or
 * two. Bodies are drawn as a sculptor's section model is: a run of ovals
 * along a line, the skin between them shaded as one rounded surface (`carve`). Each
 * faces +v of the frame it is given (`Frame.sub` turns one).
 */

/** An oval across a body: its centre, its half-width and half-depth, and how deep folds cut it. */
type Oval = [x: number, y: number, z: number, a: number, b: number, fold: number]
/** One as it is written down: without folds unless it says. */
type Drawn = [x: number, y: number, z: number, a: number, b: number, fold?: number]

interface Carving {
  /** Points round each oval. */
  n?: number
  /** Which way an oval's half-width lies, squared to the line. */
  side?: number[]
  /** Folds of cloth round it. */
  folds?: number
  /** Whether its ends are cut off flat, not rounded. */
  flat?: boolean
  /** Ovals drawn for each one given, those between on a smooth curve through them. */
  smooth?: number
}

/** The ovals of `keys` with `m - 1` more between each two, on a Catmull-Rom curve. */
function between(keys: Oval[], m: number): Oval[] {
  const out: Oval[] = []
  for (let i = 0; i + 1 < keys.length; i++) {
    const [a, b, c, d] = [
      keys[Math.max(0, i - 1)],
      keys[i],
      keys[i + 1],
      keys[Math.min(keys.length - 1, i + 2)],
    ]
    for (let k = 0; k < m; k++) {
      const t = k / m
      out.push(
        b.map((_, x) => {
          const [p, q, r, s] = [a[x], b[x], c[x], d[x]]
          return (
            q +
            (t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)))) / 2
          )
        }) as unknown as Oval,
      )
    }
  }
  return [...out, keys[keys.length - 1]]
}

/** Where a rearing horse turns, y and z in heights of its shoulder. */
const HAUNCHES: [number, number] = [-0.34, 0.76]
/** How far back it rears, radians. */
const REARED = 0.52

export type Carve = (ovals: Drawn[], how?: Carving) => void

/**
 * A sculptor's hand at (u, v) on `z`: it carves in units of `s` metres, x to the right
 * of the frame's front, y towards the front, z up. With `reared`, all it carves is
 * tipped back by that angle about a horse's haunches.
 */
export function carver(
  F: Frame,
  u: number,
  v: number,
  z: number,
  s: number,
  col: THREE.Color,
  reared = 0,
) {
  const [cos, sin] = [Math.cos(reared), Math.sin(reared)]
  const tip = ([x, y, k]: number[], [y0, z0] = [0, 0]) => [
    x,
    y0 + (y - y0) * cos - (k - z0) * sin,
    z0 + (y - y0) * sin + (k - z0) * cos,
  ]
  const cross = (p: number[], q: number[]) => [
    p[1] * q[2] - p[2] * q[1],
    p[2] * q[0] - p[0] * q[2],
    p[0] * q[1] - p[1] * q[0],
  ]
  const unit = (p: number[]) => {
    const l = Math.hypot(p[0], p[1], p[2]) || 1
    return [p[0] / l, p[1] / l, p[2] / l]
  }
  const less = (p: number[], q: number[]) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
  const carve: Carve = (
    drawn,
    { n = 8, side: way = [1, 0, 0], folds = 0, flat = false, smooth = 1 } = {},
  ) => {
    // A statue's right is the frame's +u, on the left as one looks at its front: x is
    // written as it is seen, and turned here.
    const side = [-way[0], way[1], way[2]]
    const keys = drawn.map((o): Oval => [-o[0], o[1], o[2], o[3], o[4], o[5] ?? 0])
    const given = keys.length > 2 ? between(keys, smooth) : keys
    const last = given.length - 1
    const along = given.map((_, i) =>
      unit(less(given[Math.min(last, i + 1)], given[Math.max(0, i - 1)])),
    )
    // Each end rounded off by two smaller ovals beyond it, or cut flat by one in it.
    const end = (i: number, way: number): { o: Oval; t: number[] }[] => {
      const [x, y, k, a, b] = given[i]
      const t = along[i]
      const reach = Math.min(a, b)
      const cap = (out: number, share: number): { o: Oval; t: number[] } => {
        const d = way * out * reach
        return { o: [x + t[0] * d, y + t[1] * d, k + t[2] * d, a * share, b * share, 0], t }
      }
      return flat ? [cap(0, 0.02)] : [cap(0.62, 0.74), cap(0.95, 0.02)]
    }
    const ovals = [
      ...end(0, -1).reverse(),
      ...given.map((o, i) => ({ o, t: along[i] })),
      ...end(last, 1),
    ]
    const rings = ovals.map(({ o, t }) => {
      const lean = side[0] * t[0] + side[1] * t[1] + side[2] * t[2]
      const e1 = unit([side[0] - t[0] * lean, side[1] - t[1] * lean, side[2] - t[2] * lean])
      const e2 = cross(t, e1)
      return Array.from({ length: n }, (_, k) => {
        const g = (k / n) * Math.PI * 2
        const r = 1 + o[5] * Math.cos(folds * g + o[2] * 5)
        const [p, q] = [Math.cos(g) * o[3] * r, Math.sin(g) * o[4] * r]
        return [0, 1, 2].map((i) => o[i] + e1[i] * p + e2[i] * q)
      })
    })
    const m = rings.length - 1
    const normal = (i: number, k: number) => {
      const round = less(rings[i][(k + 1) % n], rings[i][(k + n - 1) % n])
      const up = less(rings[Math.min(m, i + 1)][k], rings[Math.max(0, i - 1)][k])
      const w = cross(round, up)
      // A cut end faces along the line.
      if (Math.hypot(w[0], w[1], w[2]) < 1e-9)
        return ovals[i].t.map((c) => (i < m / 2 ? -c : c))
      return unit(w)
    }
    const point = (i: number, k: number) => {
      const p = tip(rings[i][k % n], HAUNCHES)
      return F.q(u + p[0] * s, v + p[1] * s, z + p[2] * s)
    }
    const facing = (i: number, k: number) => {
      const w = tip(normal(i, k % n))
      return [F.r[0] * w[0] + F.f[0] * w[1], F.r[1] * w[0] + F.f[1] * w[1], w[2]]
    }
    for (let i = 0; i < m; i++)
      for (let k = 0; k < n; k++) {
        const [A, B, C, D] = [
          [i, k],
          [i, k + 1],
          [i + 1, k + 1],
          [i + 1, k],
        ]
        for (const t of [
          [A, B, C],
          [A, C, D],
        ])
          F.b.tri(
            point(t[0][0], t[0][1]),
            point(t[1][0], t[1][1]),
            point(t[2][0], t[2][1]),
            F.base,
            col,
            t.map(([x, y]) => facing(x, y)),
          )
      }
  }
  return carve
}

export type Gait = 'standing' | 'pacing' | 'drinking' | 'rearing'

/** The same hand with fewer facets, for a figure in a crowd or high up. */
const coarse =
  (by: Carve): Carve =>
  (o, how = {}) =>
    by(o, { ...how, smooth: 1, n: Math.ceil((how.n ?? 8) * 0.65) })

/**
 * A horse `h` high at the shoulder: standing, pacing with a forefoot lifted, drinking, or
 * rearing on its hind legs; `rough`, for one far off.
 */
export function horse(
  F: Frame,
  z: number,
  h: number,
  col: THREE.Color,
  gait: Gait = 'standing',
  rough = false,
  half = false,
) {
  const rears = gait === 'rearing'
  const hand = (by: Carve) => (rough ? coarse(by) : by)
  const carve = hand(carver(F, 0, 0, z, h, col, rears ? REARED : 0))
  const planted = hand(carver(F, 0, 0, z, h, col))
  // The barrel, from the buttocks over the croup, the loins and the girth to the breast.
  carve(
    [
      ...(half
        ? [[0, 0.02, 0.76, 0.17, 0.185] as Drawn]
        : ([
            [0, -0.52, 0.8, 0.09, 0.12],
            [0, -0.42, 0.81, 0.16, 0.18],
            [0, -0.28, 0.81, 0.18, 0.19],
            [0, -0.08, 0.765, 0.165, 0.175],
          ] as Drawn[])),
      [0, 0.12, 0.755, 0.175, 0.195],
      [0, 0.26, 0.785, 0.158, 0.195],
      [0, 0.35, 0.78, 0.136, 0.175],
      [0, 0.4, 0.775, 0.108, 0.14],
    ],
    { n: 12, smooth: 2 },
  )
  const down = gait === 'drinking'
  // The neck, deep where it leaves the shoulders, then the head from the poll to the
  // lips.
  const neck: Drawn[] = down
    ? [
        [0, 0.1, 0.8, 0.1, 0.12],
        [0, 0.27, 0.83, 0.115, 0.165],
        [0, 0.45, 0.79, 0.088, 0.14],
        [0, 0.61, 0.67, 0.07, 0.115],
        [0, 0.71, 0.53, 0.058, 0.092],
        [0, 0.76, 0.43, 0.052, 0.078],
      ]
    : [
        [0, 0.18, 0.76, 0.1, 0.16],
        [0, 0.29, 0.91, 0.115, 0.195],
        [0, 0.4, 1.08, 0.082, 0.15],
        [0, 0.48, 1.22, 0.064, 0.115],
        [0, 0.54, 1.35, 0.054, 0.085],
      ]
  carve(neck, { n: 10, smooth: 2 })
  const [head, ear] = down
    ? [
        [
          [0, 0.76, 0.43, 0.06, 0.085],
          [0, 0.815, 0.34, 0.066, 0.095],
          [0, 0.85, 0.22, 0.046, 0.066],
          [0, 0.88, 0.1, 0.04, 0.052],
        ] as Drawn[],
        [0.815, 0.46, 0.05, 0.035],
      ]
    : [
        [
          [0, 0.54, 1.35, 0.06, 0.08],
          [0, 0.63, 1.3, 0.066, 0.095],
          [0, 0.73, 1.21, 0.046, 0.066],
          [0, 0.83, 1.12, 0.04, 0.052],
        ] as Drawn[],
        [0.545, 1.42, 0.005, 0.065],
      ]
  carve(head, { n: 8 })
  for (const s of [-1, 1])
    carve(
      [
        [s * 0.036, ear[0], ear[1], 0.024, 0.018],
        [s * 0.045, ear[0] + ear[2], ear[1] + ear[3], 0.01, 0.009],
      ],
      { n: 5 },
    )
  // The mane, along the crest of the neck.
  carve(
    neck.slice(1).map((o, i, all): Drawn => {
      const [p, q] = [all[Math.max(0, i - 1)], all[Math.min(all.length - 1, i + 1)]]
      const [dy, dz] = [q[1] - p[1], q[2] - p[2]]
      const out = (o[4] * 0.96) / Math.hypot(dy, dz)
      return [0, o[1] - dz * out, o[2] + dy * out, 0.026, i ? 0.045 : 0.02]
    }),
    { n: 6 },
  )
  // The legs: forearm, knee, cannon, fetlock and hoof; thigh, gaskin, hock.
  const fore = (x: number, dy: number): Drawn[] => [
    [x, 0.27, 0.72, 0.065, 0.1],
    [x, 0.28 + dy * 0.3, 0.56, 0.052, 0.068],
    [x, 0.3 + dy * 0.6, 0.38, 0.038, 0.042],
    [x, 0.3 + dy * 0.8, 0.3, 0.028, 0.032],
    [x, 0.3 + dy, 0.12, 0.028, 0.032],
    [x, 0.32 + dy, 0.06, 0.03, 0.034],
    [x, 0.34 + dy, 0.015, 0.042, 0.05],
  ]
  const lifted = (x: number): Drawn[] => [
    [x, 0.27, 0.72, 0.065, 0.1],
    [x, 0.38, 0.62, 0.052, 0.068],
    [x, 0.5, 0.54, 0.038, 0.044],
    [x, 0.49, 0.46, 0.028, 0.032],
    [x, 0.43, 0.3, 0.028, 0.03],
    [x, 0.42, 0.25, 0.03, 0.034],
    [x, 0.4, 0.2, 0.04, 0.044],
  ]
  const hind = (x: number, dy: number): Drawn[] => [
    [x, -0.34, 0.76, 0.08, 0.16],
    [x, -0.31 + dy * 0.3, 0.6, 0.066, 0.115],
    [x, -0.36 + dy * 0.6, 0.47, 0.045, 0.062],
    [x, -0.43 + dy * 0.8, 0.38, 0.036, 0.046],
    [x, -0.43 + dy, 0.28, 0.029, 0.034],
    [x, -0.41 + dy, 0.12, 0.028, 0.032],
    [x, -0.39 + dy, 0.06, 0.03, 0.034],
    [x, -0.37 + dy, 0.015, 0.042, 0.05],
  ]
  carve(gait === 'pacing' || rears ? lifted(-0.09) : fore(-0.09, down ? 0.1 : 0.03), {
    n: 6,
  })
  carve(rears ? lifted(0.09) : fore(0.09, -0.02), { n: 6 })
  if (half) return
  planted(hind(-0.09, 0), { n: 6 })
  planted(hind(0.09, gait === 'standing' ? 0.04 : 0.14), { n: 6 })
  // The tail, carried out from the dock and falling to the hocks.
  carve(
    [
      [0, -0.52, 0.92, 0.03, 0.03],
      [0, -0.61, 0.91, 0.036, 0.036],
      [0, -0.68, 0.78, 0.045, 0.045],
      [0, -0.69, 0.58, 0.045, 0.045],
      [0, -0.66, 0.36, 0.018, 0.018],
    ],
    { n: 7 },
  )
}

/** A bull standing four-square, `h` high at the withers: heavy before, his head low. */
export function standingBull(F: Frame, z: number, h: number, col: THREE.Color) {
  const carve = carver(F, 0, 0, z, h, col)
  // The barrel, from the rump over the loins to the hump of the neck and the brisket.
  carve(
    [
      [0, -0.66, 0.74, 0.1, 0.14],
      [0, -0.55, 0.75, 0.17, 0.2],
      [0, -0.35, 0.72, 0.19, 0.21],
      [0, -0.1, 0.68, 0.21, 0.23],
      [0, 0.15, 0.68, 0.21, 0.26],
      [0, 0.36, 0.72, 0.2, 0.28],
      [0, 0.52, 0.76, 0.16, 0.25],
      [0, 0.66, 0.79, 0.125, 0.19],
      [0, 0.78, 0.8, 0.1, 0.145],
    ],
    { n: 12, smooth: 2 },
  )
  // The dewlap, under the throat to the brisket.
  carve(
    [
      [0, 0.36, 0.42, 0.03, 0.06],
      [0, 0.52, 0.46, 0.03, 0.08],
      [0, 0.68, 0.58, 0.025, 0.08],
      [0, 0.8, 0.68, 0.02, 0.05],
    ],
    { n: 6 },
  )
  // The head: poll, broad brow, cheeks and square muzzle.
  carve(
    [
      [0, 0.78, 0.88, 0.09, 0.09],
      [0, 0.88, 0.82, 0.1, 0.11],
      [0, 0.98, 0.7, 0.078, 0.092],
      [0, 1.06, 0.58, 0.06, 0.07],
      [0, 1.09, 0.52, 0.062, 0.062],
    ],
    { n: 9 },
  )
  for (const s of [-1, 1]) {
    // The horn, out from the poll, forward and up; the ear below it.
    carve(
      [
        [s * 0.07, 0.83, 0.94, 0.032, 0.032],
        [s * 0.16, 0.86, 0.96, 0.028, 0.028],
        [s * 0.22, 0.92, 1.02, 0.02, 0.02],
        [s * 0.22, 0.96, 1.11, 0.006, 0.006],
      ],
      { n: 6, side: [0, 1, 0] },
    )
    carve(
      [
        [s * 0.09, 0.82, 0.86, 0.02, 0.026],
        [s * 0.17, 0.8, 0.85, 0.024, 0.034],
        [s * 0.23, 0.79, 0.83, 0.006, 0.01],
      ],
      { n: 5, side: [0, 1, 0] },
    )
    const fy = s * 0.03
    carve(
      [
        [s * 0.11, 0.38, 0.62, 0.075, 0.12],
        [s * 0.115, 0.38 + fy, 0.44, 0.058, 0.075],
        [s * 0.115, 0.39 + fy, 0.3, 0.046, 0.052],
        [s * 0.115, 0.39 + fy, 0.13, 0.034, 0.038],
        [s * 0.115, 0.4 + fy, 0.07, 0.042, 0.046],
        [s * 0.115, 0.42 + fy, 0.015, 0.052, 0.062],
      ],
      { n: 7 },
    )
    const hy = s * -0.05
    carve(
      [
        [s * 0.11, -0.48, 0.7, 0.085, 0.17],
        [s * 0.115, -0.46 + hy, 0.5, 0.068, 0.115],
        [s * 0.115, -0.53 + hy, 0.36, 0.044, 0.06],
        [s * 0.115, -0.55 + hy, 0.28, 0.036, 0.045],
        [s * 0.115, -0.53 + hy, 0.12, 0.033, 0.037],
        [s * 0.115, -0.52 + hy, 0.07, 0.042, 0.046],
        [s * 0.115, -0.5 + hy, 0.015, 0.052, 0.062],
      ],
      { n: 7 },
    )
  }
  // The tail, straight down, tufted at the hocks.
  carve(
    [
      [0, -0.66, 0.86, 0.03, 0.03],
      [0, -0.74, 0.76, 0.026, 0.026],
      [0, -0.75, 0.5, 0.018, 0.018],
      [0, -0.74, 0.34, 0.036, 0.036],
      [0, -0.73, 0.2, 0.012, 0.012],
    ],
    { n: 6 },
  )
}

/** A head on its neck, `up` the height of the shoulders' top, set `on` forward. */
function head(carve: Carve, up: number, on = 0, hair = true) {
  carve(
    [
      [0, -0.004, up - 0.035, 0.05, 0.042],
      [0, on * 0.4, up + 0.01, 0.032, 0.034],
      [0, on, up + 0.05, 0.031, 0.035],
    ],
    { n: 7 },
  )
  // The chin, the cheeks, the brow and the skull.
  carve(
    [
      [0, on + 0.026, up + 0.043, 0.02, 0.018],
      [0, on + 0.014, up + 0.07, 0.036, 0.04],
      [0, on + 0.006, up + 0.105, 0.043, 0.051],
      [0, on - 0.002, up + 0.14, 0.036, 0.044],
    ],
    { n: 9 },
  )
  carve(
    [
      [0, on + 0.052, up + 0.108, 0.006, 0.005],
      [0, on + 0.056, up + 0.088, 0.009, 0.008],
    ],
    { n: 5 },
  )
  if (hair)
    carve(
      [
        [0, on - 0.03, up + 0.065, 0.034, 0.024],
        [0, on - 0.016, up + 0.105, 0.05, 0.046],
        [0, on - 0.006, up + 0.142, 0.045, 0.053],
        [0, on - 0.006, up + 0.158, 0.03, 0.036],
      ],
      { n: 9, folds: 3 },
    )
}

/** An arm from the shoulder over the elbow to the hand, `t` how stout. */
const arm = (carve: Carve, a: number[], b: number[], c: number[], t = 1) => {
  const mid = (p: number[], q: number[], k: number) => p.map((x, i) => x + (q[i] - x) * k)
  const o = (p: number[], r: number): Drawn => [p[0], p[1], p[2], r * t, r * t]
  const side = [0.3, 0.9, 0.3]
  carve(
    [
      o(a, 0.042),
      o(mid(a, b, 0.35), 0.037),
      o(mid(a, b, 0.75), 0.028),
      o(b, 0.026),
      o(mid(b, c, 0.35), 0.026),
      o(mid(b, c, 0.8), 0.018),
      o(c, 0.016),
    ],
    { n: 6, side },
  )
  const palm = mid(b, c, 1.16)
  carve([o(c, 0.017), o(palm, 0.022), o(mid(b, c, 1.3), 0.013)], { n: 5, side })
}

/** A round shield `r` across its half, facing the front. */
const round = (carve: Carve, x: number, y: number, z: number, r: number) =>
  carve(
    [
      [x, y, z, r, r],
      [x, y + 0.018, z, r, r],
      [x, y + 0.02, z, r * 0.86, r * 0.86],
      [x, y + 0.055, z, r * 0.45, r * 0.45],
    ],
    { n: 16, flat: true },
  )

/** A foot, its heel at (x, y). */
const foot = (carve: Carve, x: number, y: number) =>
  carve(
    [
      [x, y - 0.015, 0.02, 0.022, 0.02],
      [x * 1.1, y + 0.05, 0.018, 0.026, 0.017],
      [x * 1.2, y + 0.095, 0.01, 0.02, 0.01],
    ],
    { n: 5 },
  )

/**
 * A man `h` high in a toga at (u, v), his right arm out before him as a speaker's is
 * and the end of the toga over his left.
 */
export function togatus(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
) {
  const carve = carver(F, u, v, z, h, col)
  foot(carve, -0.05, 0.05)
  foot(carve, 0.055, 0.02)
  // The toga from its hem to the shoulders.
  carve(
    [
      [0, 0, 0.03, 0.125, 0.098, 0.1],
      [0, 0, 0.18, 0.115, 0.092, 0.09],
      [0, 0.005, 0.38, 0.122, 0.098, 0.06],
      [0, 0.005, 0.55, 0.124, 0.096, 0.04],
      [0, 0.004, 0.7, 0.134, 0.086, 0.03],
      [0, 0, 0.785, 0.13, 0.066, 0.01],
      [0, 0, 0.822, 0.085, 0.048],
      [0, 0, 0.84, 0.04, 0.036],
    ],
    { n: 24, folds: 8, flat: true },
  )
  // Its fold, a broad band from under the right arm up across the breast, over the left
  // shoulder and down the back; and the loop of it hanging to the right knee.
  const band = { n: 8, side: [0, 0, 1], folds: 4 }
  carve(
    [
      [-0.128, -0.02, 0.56, 0.035, 0.022, 0.1],
      [-0.1, 0.075, 0.57, 0.045, 0.026, 0.14],
      [0, 0.1, 0.645, 0.046, 0.026, 0.14],
      [0.075, 0.072, 0.75, 0.042, 0.026, 0.14],
      [0.095, 0.0, 0.812, 0.04, 0.024, 0.12],
      [0.07, -0.066, 0.74, 0.045, 0.022, 0.12],
      [0.0, -0.09, 0.6, 0.05, 0.02, 0.12],
    ],
    band,
  )
  carve(
    [
      [0.1, 0.05, 0.66, 0.03, 0.018, 0.1],
      [0.05, 0.1, 0.48, 0.04, 0.022, 0.15],
      [-0.05, 0.1, 0.4, 0.045, 0.022, 0.15],
      [-0.115, 0.03, 0.48, 0.035, 0.018, 0.1],
    ],
    band,
  )
  // Seen from in front his right arm is on the left.
  arm(carve, [-0.108, 0, 0.775], [-0.172, 0.04, 0.63], [-0.165, 0.19, 0.67])
  // The left bent at the waist, the cloth hanging from it.
  arm(carve, [0.108, 0, 0.775], [0.15, 0.0, 0.6], [0.115, 0.14, 0.57], 1.2)
  carve(
    [
      [0.142, 0.05, 0.6, 0.03, 0.055, 0.1],
      [0.148, 0.055, 0.46, 0.03, 0.07, 0.2],
      [0.148, 0.05, 0.3, 0.028, 0.065, 0.24],
      [0.145, 0.045, 0.17, 0.02, 0.045, 0.24],
    ],
    { n: 12, folds: 4, flat: true },
  )
  head(carve, 0.83, 0.008)
}

/**
 * What a goddess holds: a long sceptre and an offering dish; a wreath held up; Minerva's
 * spear, with her shield at her side and her helmet; or nothing.
 */
type Held = 'sceptre' | 'wreath' | 'arms' | 'plain'

/** A goddess `h` high at (u, v) in a long dress, a mantle round her hips. */
export function draped(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
  held: Held,
) {
  const carve = carver(F, u, v, z, h, col)
  foot(carve, -0.05, 0.075)
  // The dress, falling straight to the ground and girt under the breast.
  carve(
    [
      [0, 0, 0.008, 0.135, 0.108, 0.12],
      [0, 0, 0.16, 0.115, 0.094, 0.11],
      [0, 0, 0.36, 0.11, 0.09, 0.07],
      [0, 0, 0.5, 0.114, 0.088, 0.04],
      [0, 0, 0.62, 0.088, 0.066, 0.05],
      [0, 0.006, 0.665, 0.09, 0.07, 0.04],
      [0, 0.014, 0.725, 0.106, 0.082, 0.03],
      [0, 0, 0.785, 0.108, 0.056, 0.01],
      [0, 0, 0.82, 0.07, 0.042],
      [0, 0, 0.84, 0.038, 0.034],
    ],
    { n: 24, folds: 8, flat: true },
  )
  // The mantle, a broad roll from the left hip round to the right, its end hanging.
  const band = { n: 8, side: [0, 0, 1], folds: 4 }
  carve(
    [
      [0.095, -0.05, 0.62, 0.04, 0.022, 0.12],
      [0.095, 0.045, 0.6, 0.045, 0.026, 0.15],
      [0.01, 0.092, 0.53, 0.05, 0.026, 0.15],
      [-0.08, 0.072, 0.465, 0.048, 0.026, 0.15],
      [-0.12, -0.01, 0.45, 0.042, 0.024, 0.12],
      [-0.07, -0.08, 0.5, 0.04, 0.022, 0.12],
    ],
    band,
  )
  carve(
    [
      [0.112, 0.04, 0.6, 0.026, 0.04, 0.15],
      [0.128, 0.05, 0.42, 0.024, 0.05, 0.22],
      [0.13, 0.05, 0.24, 0.016, 0.04, 0.24],
    ],
    { n: 12, folds: 4, flat: true },
  )
  const right: number[][] =
    held === 'plain'
      ? [
          [-0.13, 0.02, 0.63],
          [-0.12, 0.09, 0.52],
        ]
      : held === 'wreath'
        ? [
            [-0.2, 0.05, 0.72],
            [-0.24, 0.12, 0.86],
          ]
        : held === 'arms'
          ? [
              [-0.17, 0.01, 0.65],
              [-0.2, 0.08, 0.5],
            ]
          : [
              [-0.15, 0.05, 0.64],
              [-0.17, 0.2, 0.62],
            ]
  arm(carve, [-0.092, 0, 0.778], right[0], right[1], 0.92)
  if (held === 'arms') {
    // Her hand on the rim of the shield; the helmet, its crest from brow to nape.
    round(carve, -0.215, 0.09, 0.27, 0.2)
    carve(
      [
        [0, -0.004, 0.945, 0.056, 0.063],
        [0, -0.006, 0.985, 0.046, 0.052],
        [0, -0.008, 1.005, 0.02, 0.024],
      ],
      { n: 10 },
    )
    carve(
      [
        [0, 0.07, 1.0, 0.012, 0.02],
        [0, 0.02, 1.05, 0.014, 0.03],
        [0, -0.05, 1.03, 0.014, 0.03],
        [0, -0.095, 0.94, 0.014, 0.024],
        [0, -0.1, 0.85, 0.01, 0.012],
      ],
      { n: 7, smooth: 2 },
    )
  }
  if (held === 'sceptre')
    carve(
      [
        [-0.175, 0.235, 0.63, 0.03, 0.03],
        [-0.175, 0.235, 0.645, 0.055, 0.055],
      ],
      { n: 10, flat: true },
    )
  if (held === 'sceptre' || held === 'arms') {
    arm(carve, [0.092, 0, 0.778], [0.19, 0.0, 0.7], [0.215, 0.07, 0.83], 0.92)
    carve(
      [
        [0.222, 0.09, 0, 0.012, 0.012],
        [0.222, 0.09, 1.08, 0.012, 0.012],
        [0.222, 0.09, 1.1, 0.026, 0.026],
        [0.222, 0.09, 1.13, 0.02, 0.02],
      ],
      { n: 6, smooth: 1 },
    )
  } else arm(carve, [0.092, 0, 0.778], [0.145, 0, 0.64], [0.13, 0.08, 0.54], 0.92)
  if (held === 'wreath')
    for (let k = 0; k < 8; k++) {
      const at = (j: number): Drawn => {
        const g = (j / 8) * Math.PI * 2
        return [-0.25 + Math.cos(g) * 0.05, 0.15, 0.95 + Math.sin(g) * 0.05, 0.014, 0.014]
      }
      carve([at(k), at(k + 1)], { n: 5, side: [0, 1, 0] })
    }
  // The hair, gathered at the neck.
  head(carve, 0.825, 0.006)
  carve(
    [
      [0, -0.045, 0.93, 0.026, 0.024],
      [0, -0.062, 0.905, 0.024, 0.024],
    ],
    { n: 7 },
  )
}

/** A naked man from his feet to his neck, his weight on his right leg, or with `m` -1 his left. */
function naked(carve: Carve, m = 1) {
  const leg = (x: number, y: number, bent: number): Drawn[] => [
    [x * 0.75, 0, 0.5, 0.054, 0.06],
    [x * 0.85, bent * 0.5, 0.39, 0.047, 0.052],
    [x, bent, 0.275, 0.032, 0.036],
    [x, bent * 0.4 + y * 0.6 - 0.008, 0.2, 0.034, 0.038],
    [x, y, 0.05, 0.018, 0.021],
  ]
  carve(leg(-0.058 * m, 0, 0.006), { n: 8 })
  carve(leg(0.07 * m, 0.03, 0.05), { n: 8 })
  foot(carve, -0.058 * m, 0)
  foot(carve, 0.075 * m, 0.03)
  // The hips, the waist, the chest and the shoulders.
  carve(
    [
      [0, 0, 0.47, 0.075, 0.056],
      [0, 0, 0.525, 0.092, 0.066],
      [0, 0, 0.61, 0.077, 0.054],
      [0, 0.004, 0.67, 0.092, 0.062],
      [0, 0.008, 0.735, 0.112, 0.07],
      [0, 0, 0.79, 0.112, 0.052],
      [0, 0, 0.825, 0.066, 0.04],
      [0, 0, 0.842, 0.035, 0.032],
    ],
    { n: 14 },
  )
}

/**
 * One of the sons of Leda, `h` high at (u, v): naked but for the cloak on his shoulders
 * and his pointed cap, his weight on one leg, a spear upright in his outer hand; with
 * `left`, in his left.
 */
export function spearman(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
  left = false,
) {
  // Seen from in front his right hand is on the left.
  const m = left ? -1 : 1
  const carve = carver(F, u, v, z, h, col)
  naked(carve, m)
  // The cloak: gathered across the breast, over both shoulders, and down his back.
  carve(
    [
      [-0.112, -0.02, 0.79, 0.036, 0.022, 0.1],
      [-0.075, 0.046, 0.785, 0.026, 0.02, 0.12],
      [0, 0.068, 0.757, 0.024, 0.018, 0.12],
      [0.075, 0.046, 0.785, 0.026, 0.02, 0.12],
      [0.112, -0.02, 0.79, 0.036, 0.022, 0.1],
    ],
    { n: 9, side: [0, 0, 1], folds: 3 },
  )
  carve(
    [
      [0, -0.03, 0.835, 0.07, 0.03, 0.03],
      [0, -0.045, 0.8, 0.118, 0.034, 0.08],
      [0, -0.072, 0.68, 0.13, 0.034, 0.14],
      [0, -0.085, 0.48, 0.138, 0.034, 0.18],
      [0, -0.1, 0.3, 0.145, 0.036, 0.22],
    ],
    { n: 18, folds: 6, flat: true },
  )
  arm(carve, [-0.105 * m, 0, 0.778], [-0.205 * m, 0.01, 0.7], [-0.2 * m, 0.08, 0.82])
  carve(
    [
      [-0.2 * m, 0.1, 0, 0.011, 0.011],
      [-0.2 * m, 0.1, 1.14, 0.011, 0.011],
      [-0.2 * m, 0.1, 1.17, 0.024, 0.012],
      [-0.2 * m, 0.1, 1.27, 0.004, 0.004],
    ],
    { n: 6, smooth: 1 },
  )
  arm(carve, [0.105 * m, 0, 0.778], [0.152 * m, -0.01, 0.65], [0.135 * m, 0.05, 0.53])
  head(carve, 0.83, 0.006)
  carve(
    [
      [0, -0.002, 0.95, 0.054, 0.061],
      [0, -0.004, 0.985, 0.046, 0.051],
      [0, -0.01, 1.03, 0.018, 0.02],
    ],
    { n: 10 },
  )
}

/**
 * A general on horseback, his right hand raised, the horse `h` high at the shoulder;
 * for one of a crowd of them, `rough` the horse, his hand on his thigh or a spear in it.
 */
export function rider(
  F: Frame,
  z: number,
  h: number,
  col: THREE.Color,
  gait: 'pacing' | 'standing' = 'pacing',
  rough = false,
) {
  horse(F, z, h, col, gait, rough)
  const own = carver(F, 0, -0.02 * h, z, h, col)
  const carve = rough ? coarse(own) : own
  for (const s of [-1, 1]) {
    carve(
      [
        [s * 0.07, -0.02, 1.0, 0.07, 0.075],
        [s * 0.16, 0.1, 0.92, 0.06, 0.065],
        [s * 0.215, 0.2, 0.79, 0.044, 0.046],
        [s * 0.215, 0.16, 0.66, 0.042, 0.046],
        [s * 0.21, 0.1, 0.5, 0.024, 0.027],
      ],
      { n: 8 },
    )
    carve(
      [
        [s * 0.21, 0.08, 0.47, 0.026, 0.024],
        [s * 0.22, 0.2, 0.45, 0.026, 0.018],
      ],
      { n: 6 },
    )
  }
  // The skirts of the tunic over the thighs, then the cuirass.
  carve(
    [
      [0, 0, 0.95, 0.165, 0.15, 0.07],
      [0, 0, 1.04, 0.115, 0.1, 0.03],
      [0, 0, 1.12, 0.1, 0.075],
      [0, 0.01, 1.24, 0.13, 0.092],
      [0, 0, 1.33, 0.14, 0.078],
      [0, 0, 1.39, 0.06, 0.048],
    ],
    { n: 15, folds: 5, flat: true },
  )
  // The cloak, over the horse's back.
  carve(
    [
      [0, -0.06, 1.37, 0.11, 0.04, 0.05],
      [0, -0.12, 1.2, 0.15, 0.04, 0.12],
      [0, -0.2, 1.03, 0.18, 0.04, 0.16],
      [0, -0.34, 1.0, 0.18, 0.03, 0.18],
    ],
    { n: 18, folds: 6, flat: true },
  )
  if (!rough) arm(carve, [-0.14, 0, 1.32], [-0.23, 0.1, 1.25], [-0.21, 0.24, 1.38], 1.3)
  else if (gait === 'standing')
    arm(carve, [-0.14, 0, 1.32], [-0.2, 0.0, 1.13], [-0.17, 0.12, 1.02], 1.3)
  else {
    // A lance held level at his side, its point forward.
    arm(carve, [-0.14, 0, 1.32], [-0.22, -0.08, 1.16], [-0.2, 0.08, 1.1], 1.3)
    carve(
      [
        [-0.2, -0.75, 1.03, 0.013, 0.013],
        [-0.2, 0.95, 1.18, 0.013, 0.013],
        [-0.2, 1.02, 1.186, 0.026, 0.01],
        [-0.2, 1.16, 1.198, 0.003, 0.003],
      ],
      { n: 5 },
    )
  }
  arm(carve, [0.14, 0, 1.32], [0.17, 0.03, 1.14], [0.05, 0.2, 1.1], 1.3)
  const above = carver(F, 0, -0.02 * h, z + 0.36 * h, 1.24 * h, col)
  head(rough ? coarse(above) : above, 0.83, 0.008)
}

/** A chariot of four, its driver in it, the horses `h` high at the shoulder; its middle at (0, 0). */
export function quadriga(F: Frame, z: number, h: number, col: THREE.Color) {
  for (let k = 0; k < 4; k++)
    horse(
      F.sub((k - 1.5) * 0.52 * h, (k % 3 ? 0.62 : 0.5) * h),
      z,
      h,
      col,
      k % 2 ? 'pacing' : 'standing',
      true,
    )
  const carve = carver(F, 0, 0, z, h, col)
  // The pole, the car's floor and its curved front rail, and the wheels.
  carve(
    [
      [0, -0.5, 0.36, 0.03, 0.03],
      [0, 0.5, 0.72, 0.025, 0.025],
    ],
    { n: 6 },
  )
  F.ring(
    0,
    -0.72 * h,
    0.29 * h,
    0.33 * h,
    z + 0.36 * h,
    z + 0.8 * h,
    10,
    col,
    col,
    0,
    Math.PI,
  )
  F.drum(0, -0.72 * h, 0.33 * h, 0.33 * h, z + 0.33 * h, z + 0.4 * h, 14, col)
  for (const s of [-1, 1]) {
    const rim = (j: number): Drawn => {
      const g = (j / 14) * Math.PI * 2
      return [s * 0.4, -0.76 + Math.cos(g) * 0.3, 0.32 + Math.sin(g) * 0.3, 0.026, 0.026]
    }
    for (let k = 0; k < 14; k++) carve([rim(k), rim(k + 1)], { n: 5 })
    for (const k of [0, 3.5]) {
      const [p, q] = [rim(k), rim(k + 7)]
      carve(
        [
          [p[0], p[1], p[2], 0.018, 0.018],
          [q[0], q[1], q[2], 0.018, 0.018],
        ],
        { n: 5 },
      )
    }
  }
  togatus(F, 0, -0.74 * h, z + 0.4 * h, 1.2 * h, col)
}

/**
 * The beak of a warship hung on a wall whose face is `v`, its middle at (u, z), `s` out
 * from it: the ram's three blades one over the other, and the prow's stem curling
 * up behind them.
 */
export function beak(
  F: Frame,
  u: number,
  v: number,
  z: number,
  s: number,
  col: THREE.Color,
) {
  const [root, tip] = [0.24 * s, 0.13 * s]
  for (const k of [-1, 0, 1]) {
    const zk = z + k * 0.17 * s
    const [h0, h1] = [0.07 * s, 0.035 * s]
    const [a, b, c, d] = [
      [u - root, v],
      [u + root, v],
      [u + tip, v + s],
      [u - tip, v + s],
    ]
    const on = (p: number[], dz: number) => [p[0], p[1], zk + dz]
    F.quad(on(a, h0), on(b, h0), on(c, h1), on(d, h1), col)
    F.quad(on(a, -h0), on(b, -h0), on(c, -h1), on(d, -h1), col)
    F.quad(on(b, -h0), on(b, h0), on(c, h1), on(c, -h1), col)
    F.quad(on(a, -h0), on(a, h0), on(d, h1), on(d, -h1), col)
    F.quad(on(d, -h1), on(c, -h1), on(c, h1), on(d, h1), col)
  }
  // The sheath of bronze the blades stand out from, and the stem, curling back at its tip.
  const carve = carver(F, u, v, z, s, col)
  carve(
    [
      [0, 0, 0, 0.2, 0.3],
      [0, 0.3, 0, 0.15, 0.24],
      [0, 0.72, 0, 0.08, 0.2],
    ],
    { n: 8, flat: true },
  )
  carve(
    [
      [0, 0, 0.2, 0.11, 0.13],
      [0, 0.24, 0.36, 0.09, 0.1],
      [0, 0.38, 0.6, 0.07, 0.075],
      [0, 0.34, 0.84, 0.055, 0.06],
      [0, 0.2, 0.94, 0.045, 0.05],
      [0, 0.12, 0.86, 0.04, 0.045],
    ],
    { n: 8 },
  )
}

/**
 * Victory alighting on a globe, winged and holding out a wreath; `h` high from the
 * bottom of the globe to the crown of her head.
 */
export function victory(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
) {
  const r = h * 0.17
  const globe = carver(F, u, v, z, r, col)
  globe(
    [-1, -0.8, -0.35, 0.35, 0.8, 1].map((t): Drawn => {
      const a = Math.max(0.1, Math.sqrt(1 - t * t))
      return [0, 0, 1 + t, a, a]
    }),
    { n: 12, flat: true },
  )
  const [foot, tall] = [z + r * 1.96, h - r * 1.96]
  winged(F, u, v, foot, tall, col)
}

/** Victory herself, `h` high at (u, v), holding out a wreath. */
export function winged(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
) {
  draped(F, u, v, z, h, col, 'wreath')
  wings(carver(F, u, v, z, h, col))
}

/** Victory's wings, spread from the shoulder blades, up and then down to the tips. */
function wings(carve: Carve) {
  for (const s of [-1, 1])
    carve(
      [
        [s * 0.04, -0.075, 0.72, 0.09, 0.022],
        [s * 0.16, -0.13, 0.8, 0.13, 0.024, 0.1],
        [s * 0.29, -0.17, 0.74, 0.17, 0.02, 0.12],
        [s * 0.38, -0.18, 0.58, 0.14, 0.016, 0.12],
        [s * 0.42, -0.17, 0.4, 0.05, 0.01],
      ],
      { n: 12, side: [0, 0, 1], folds: 4 },
    )
}

/** A beard under a face whose shoulders' top is `up`. */
const beard = (carve: Carve, up: number, on: number) =>
  carve(
    [
      [0, on + 0.012, up + 0.088, 0.04, 0.042, 0.04],
      [0, on + 0.018, up + 0.058, 0.04, 0.041, 0.08],
      [0, on + 0.024, up + 0.028, 0.033, 0.03, 0.12],
      [0, on + 0.026, up + 0.006, 0.02, 0.016, 0.12],
    ],
    { n: 12, folds: 5, flat: true },
  )

/** A thunderbolt gripped in the middle at (x, y, z), its points along the frame's front. */
const thunderbolt = (carve: Carve, x: number, y: number, z: number) =>
  carve(
    [
      [x, y - 0.13, z, 0.004, 0.004],
      [x, y - 0.08, z, 0.03, 0.03, 0.2],
      [x, y, z, 0.012, 0.012],
      [x, y + 0.08, z, 0.03, 0.03, 0.2],
      [x, y + 0.13, z, 0.004, 0.004],
    ],
    { n: 8, folds: 3 },
  )

/**
 * A god or hero standing, `h` high to the crown at (u, v): Jupiter with a sceptre and
 * his thunderbolt, a mantle round his hips and over his shoulder; Hercules with his
 * club and the lion's skin on his arm; Apollo with his bow and a branch of laurel.
 */
export function god(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
  who: 'jupiter' | 'hercules' | 'apollo',
) {
  const carve = carver(F, u, v, z, h, col)
  naked(carve)
  const staff = (x: number, y: number, top: number, r = 0.012) =>
    carve(
      [
        [x, y, 0, r, r],
        [x, y, top, r, r],
        [x, y, top + 0.02, r * 2.2, r * 2.2],
        [x, y, top + 0.05, r * 1.6, r * 1.6],
      ],
      { n: 6 },
    )
  if (who === 'jupiter') {
    // The mantle: wrapped round his hips to the shins, and its end over his left shoulder.
    carve(
      [
        [0.01, 0.01, 0.13, 0.115, 0.085, 0.14],
        [0.005, 0.01, 0.3, 0.115, 0.09, 0.1],
        [0, 0.005, 0.46, 0.11, 0.085, 0.07],
        [0, 0, 0.56, 0.1, 0.075, 0.05],
      ],
      { n: 20, folds: 7, flat: true },
    )
    carve(
      [
        [-0.09, 0.03, 0.55, 0.03, 0.022, 0.12],
        [0, 0.08, 0.56, 0.036, 0.026, 0.14],
        [0.09, 0.05, 0.6, 0.036, 0.026, 0.14],
        [0.12, -0.02, 0.7, 0.04, 0.026, 0.14],
        [0.105, -0.01, 0.8, 0.045, 0.024, 0.12],
        [0.09, -0.07, 0.72, 0.045, 0.022, 0.12],
        [0.07, -0.085, 0.45, 0.05, 0.02, 0.2],
      ],
      { n: 8, side: [0, 0, 1], folds: 4 },
    )
    arm(carve, [0.105, 0, 0.778], [0.2, 0.01, 0.72], [0.215, 0.07, 0.86])
    staff(0.222, 0.09, 1.1)
    arm(carve, [-0.105, 0, 0.778], [-0.155, -0.01, 0.64], [-0.15, 0.1, 0.55])
    thunderbolt(carve, -0.15, 0.14, 0.53)
  } else if (who === 'hercules') {
    // The club upright under his right hand; the skin hanging from his left forearm.
    arm(carve, [-0.108, 0, 0.778], [-0.165, 0, 0.64], [-0.17, 0.06, 0.5], 1.2)
    carve(
      [
        [-0.175, 0.1, 0, 0.034, 0.034, 0.1],
        [-0.175, 0.1, 0.16, 0.032, 0.032, 0.12],
        [-0.173, 0.08, 0.44, 0.015, 0.015],
        [-0.173, 0.08, 0.5, 0.019, 0.019],
      ],
      { n: 8, folds: 3 },
    )
    arm(carve, [0.108, 0, 0.778], [0.155, -0.01, 0.62], [0.14, 0.13, 0.58], 1.2)
    for (const [y, low, wide] of [
      [0.085, 0.2, 0.05],
      [0.02, 0.3, 0.045],
    ])
      carve(
        [
          [0.15, y, 0.61, 0.03, wide, 0.12],
          [0.16, y, 0.48, 0.03, wide * 1.15, 0.24],
          [0.162, y, low + 0.09, 0.022, wide * 0.6, 0.2],
          [0.162, y, low, 0.018, wide * 0.38],
          [0.162, y + 0.01, low - 0.03, 0.02, wide * 0.5],
        ],
        { n: 9, folds: 4 },
      )
  } else {
    // The bow held out in his left, the branch in his right.
    arm(carve, [0.105, 0, 0.778], [0.155, 0.01, 0.65], [0.16, 0.14, 0.62])
    carve(
      [
        [0.165, 0.1, 0.36, 0.008, 0.008],
        [0.165, 0.2, 0.5, 0.012, 0.012],
        [0.165, 0.175, 0.62, 0.014, 0.014],
        [0.165, 0.2, 0.74, 0.012, 0.012],
        [0.165, 0.1, 0.88, 0.008, 0.008],
      ],
      { n: 6, smooth: 2 },
    )
    arm(carve, [-0.105, 0, 0.778], [-0.16, 0, 0.65], [-0.175, 0.11, 0.6])
    staff(-0.18, 0.14, 0.9, 0.009)
    for (const [dx, k] of [
      [0.03, 0.74],
      [-0.03, 0.8],
      [0.025, 0.86],
      [-0.02, 0.92],
    ])
      carve(
        [
          [-0.18, 0.14, k, 0.006, 0.006],
          [-0.18 + dx, 0.14, k + 0.04, 0.018, 0.008],
          [-0.18 + dx * 1.7, 0.14, k + 0.08, 0.003, 0.003],
        ],
        { n: 5 },
      )
  }
  head(carve, 0.83, 0.006)
  if (who !== 'apollo') beard(carve, 0.83, 0.006)
}

/**
 * A naked man standing, `h` high at (u, v), bareheaded and without attributes: one of a
 * row of bronzes, the arms held in one of four ways by `pose`.
 */
export function athlete(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
  pose: number,
) {
  const carve = carver(F, u, v, z, h, col)
  naked(carve)
  const down = (s: number) =>
    arm(carve, [s * 0.105, 0, 0.778], [s * 0.15, -0.012, 0.62], [s * 0.145, 0.05, 0.48])
  const out = (s: number) =>
    arm(carve, [s * 0.105, 0, 0.778], [s * 0.16, 0.01, 0.65], [s * 0.15, 0.15, 0.63])
  const up = (s: number) =>
    arm(carve, [s * 0.105, 0, 0.778], [s * 0.2, 0.02, 0.8], [s * 0.15, 0.05, 0.94])
  const [left, right] = [
    [down, out],
    [out, down],
    [down, up],
    [down, down],
  ][pose % 4]
  left(1)
  right(-1)
  head(carve, 0.83, 0.006)
}

/**
 * A god seated, `h` high from his feet to the crown at (u, v): Jupiter on a throne
 * with his sceptre and thunderbolt, or Hercules resting without his arms, his head on his hand.
 */
export function seated(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
  who: 'jupiter' | 'hercules',
) {
  // Seated he is three-quarters of his standing height, which the carver works in.
  const s = h / 0.76
  const carve = carver(F, u, v, z, s, col)
  const jove = who === 'jupiter'
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) =>
    F.box(u + x0 * s, u + x1 * s, v + y0 * s, v + y1 * s, z + z0 * s, z + z1 * s, col)
  if (jove) {
    // The throne: its seat, its back and its arms.
    box(-0.15, 0.15, -0.17, 0.09, 0, 0.25)
    box(-0.15, 0.15, -0.2, -0.16, 0, 0.62)
    for (const k of [-1, 1]) box(k * 0.155 - 0.015, k * 0.155 + 0.015, -0.16, 0.08, 0, 0.4)
  } else
    // The basket he sat on, the lion's skin thrown over it.
    carve(
      [
        [0, -0.04, 0, 0.13, 0.13, 0.03],
        [0, -0.04, 0.16, 0.155, 0.15, 0.04],
        [0, -0.04, 0.25, 0.15, 0.145, 0.08],
      ],
      { n: 18, folds: 7, flat: true },
    )
  for (const k of [-1, 1]) {
    // One foot drawn back, and Hercules' left knee raised under his elbow.
    const fore = k > 0 ? 0.03 : 0
    const knee = !jove && k > 0 ? 0.34 : 0.29
    carve(
      [
        [k * 0.055, -0.03, 0.29, 0.056, 0.056],
        [k * 0.075, 0.1, 0.3, 0.05, 0.05],
        [k * 0.085, 0.2 + fore, knee, 0.037, 0.038],
        [k * 0.085, 0.2 + fore, knee * 0.6, 0.034, 0.036],
        [k * 0.085, 0.19 + fore, 0.05, 0.019, 0.021],
      ],
      { n: 8, smooth: 2 },
    )
    foot(carve, k * 0.085, 0.19 + fore)
  }
  const lean = jove ? 0 : 0.07
  carve(
    [
      [0, -0.04, 0.27, 0.092, 0.07],
      [0, -0.045 + lean * 0.2, 0.36, 0.078, 0.056],
      [0, -0.04 + lean * 0.5, 0.43, 0.092, 0.063],
      [0, -0.035 + lean * 0.8, 0.495, 0.112, 0.07],
      [0, -0.04 + lean, 0.55, 0.112, 0.052],
      [0, -0.04 + lean, 0.585, 0.066, 0.04],
      [0, -0.04 + lean, 0.602, 0.035, 0.032],
    ],
    { n: 14 },
  )
  if (jove) {
    // The mantle over his lap, falling between his knees.
    carve(
      [
        [0, -0.05, 0.31, 0.11, 0.062, 0.06],
        [0, 0.08, 0.32, 0.125, 0.055, 0.08],
        [0, 0.21, 0.3, 0.135, 0.056, 0.08],
        [0, 0.235, 0.18, 0.135, 0.05, 0.12],
        [0, 0.215, 0.06, 0.13, 0.05, 0.16],
      ],
      { n: 18, folds: 6 },
    )
    arm(carve, [0.105, -0.04, 0.538], [0.2, 0.0, 0.5], [0.2, 0.08, 0.63])
    carve(
      [
        [0.205, 0.1, 0, 0.011, 0.011],
        [0.205, 0.1, 0.92, 0.011, 0.011],
        [0.205, 0.1, 0.95, 0.024, 0.024],
      ],
      { n: 6 },
    )
    arm(carve, [-0.105, -0.04, 0.538], [-0.16, 0.0, 0.41], [-0.12, 0.13, 0.37])
    thunderbolt(carve, -0.11, 0.17, 0.375)
  } else {
    // His left elbow on the knee and the hand to his cheek; the right along his thigh.
    arm(carve, [0.105, 0.03, 0.538], [0.1, 0.2, 0.39], [0.045, 0.125, 0.55], 1.2)
    arm(carve, [-0.105, 0.03, 0.538], [-0.15, 0.06, 0.4], [-0.1, 0.18, 0.34], 1.2)
  }
  const on = -0.034 + lean
  const at = carver(F, u, v + on * s, z, s, col)
  head(at, 0.59, jove ? 0.006 : 0.03)
  beard(at, 0.59, jove ? 0.006 : 0.03)
}

/**
 * A matron seated on a stool without arms, `h` high from her feet to the crown at (u, v):
 * in a long dress, her mantle over her hair and her lap, her hands on her knees.
 */
export function matron(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
) {
  const s = h / 0.76
  const carve = carver(F, u, v, z, s, col)
  F.box(u - 0.13 * s, u + 0.13 * s, v - 0.16 * s, v + 0.05 * s, z, z + 0.04 * s, col)
  for (const k of [-1, 1])
    for (const y of [-0.14, 0.03])
      F.box(
        u + (k * 0.115 - 0.015) * s,
        u + (k * 0.115 + 0.015) * s,
        v + (y - 0.015) * s,
        v + (y + 0.015) * s,
        z,
        z + 0.25 * s,
        col,
      )
  F.box(
    u - 0.14 * s,
    u + 0.14 * s,
    v - 0.17 * s,
    v + 0.06 * s,
    z + 0.25 * s,
    z + 0.28 * s,
    col,
  )
  foot(carve, -0.05, 0.27)
  foot(carve, 0.06, 0.24)
  // The dress and mantle over her lap, falling from her knees to her feet.
  carve(
    [
      [0, -0.06, 0.33, 0.1, 0.062, 0.05],
      [0, 0.06, 0.335, 0.115, 0.054, 0.07],
      [0, 0.18, 0.32, 0.12, 0.054, 0.07],
      [0, 0.222, 0.24, 0.118, 0.05, 0.1],
      [0, 0.22, 0.12, 0.115, 0.055, 0.14],
      [0, 0.22, 0.012, 0.125, 0.07, 0.17],
    ],
    { n: 20, folds: 7 },
  )
  carve(
    [
      [0, -0.045, 0.29, 0.1, 0.078, 0.05],
      [0, -0.045, 0.39, 0.086, 0.064, 0.06],
      [0, -0.036, 0.45, 0.092, 0.074, 0.04],
      [0, -0.035, 0.5, 0.106, 0.072, 0.03],
      [0, -0.04, 0.548, 0.106, 0.052, 0.02],
      [0, -0.042, 0.585, 0.066, 0.042],
      [0, -0.04, 0.602, 0.036, 0.034],
    ],
    { n: 20, folds: 7 },
  )
  for (const k of [-1, 1])
    arm(
      carve,
      [k * 0.098, -0.035, 0.538],
      [k * 0.135, 0.02, 0.42],
      [k * 0.07, 0.165, 0.375],
      1.25,
    )
  head(carver(F, u, v - 0.034 * s, z, s, col), 0.59, 0.012)
  // The mantle over her hair, down behind her shoulders.
  carve(
    [
      [0, -0.062, 0.745, 0.024, 0.022],
      [0, -0.07, 0.715, 0.054, 0.044],
      [0, -0.08, 0.66, 0.06, 0.04, 0.03],
      [0, -0.086, 0.6, 0.075, 0.032, 0.06],
      [0, -0.088, 0.53, 0.108, 0.03, 0.08],
      [0, -0.098, 0.4, 0.104, 0.03, 0.1],
      [0, -0.1, 0.29, 0.11, 0.034, 0.1],
    ],
    { n: 16, folds: 6 },
  )
}

/** A figure lying propped on an elbow, `l` long, the head towards +u (`s` 1) or -u. */
export function reclining(
  F: Frame,
  u: number,
  v: number,
  z: number,
  l: number,
  s: 1 | -1,
  col: THREE.Color,
) {
  // Seen from in front +u is on the left.
  const k = -s
  const carve = carver(F, u, v, z, l, col)
  carve(
    [
      [-0.5 * k, 0, 0.035, 0.03, 0.03, 0.05],
      [-0.25 * k, 0, 0.075, 0.055, 0.06, 0.14],
      [-0.02 * k, 0, 0.1, 0.075, 0.08, 0.12],
      [0.12 * k, 0, 0.12, 0.075, 0.075, 0.08],
      [0.24 * k, 0, 0.24, 0.065, 0.085],
      [0.31 * k, 0, 0.34, 0.05, 0.1],
      [0.33 * k, 0, 0.375, 0.03, 0.035],
    ],
    { n: 14, side: [0, 0, 1], folds: 5, smooth: 2 },
  )
  arm(carve, [0.32 * k, -0.02, 0.33], [0.42 * k, 0, 0.18], [0.44 * k, 0.03, 0.02])
  arm(carve, [0.29 * k, 0.07, 0.32], [0.2 * k, 0.1, 0.2], [0.05 * k, 0.09, 0.17])
  head(carver(F, u - 0.335 * k * l, v, z, l, col), 0.37, 0.006)
}

/**
 * A trophy, `h` high: a trunk dressed in a beaten enemy's helmet, cuirass and
 * shields, and beside it Victory holding it up.
 */
export function trophy(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
) {
  const carve = carver(F, u - 0.2 * h, v, z, h, col)
  carve(
    [
      [0, 0, 0, 0.032, 0.032],
      [0, 0, 0.9, 0.022, 0.022],
    ],
    { n: 7 },
  )
  carve(
    [
      [0, 0, 0.44, 0.1, 0.075, 0.12],
      [0, 0, 0.53, 0.08, 0.06],
      [0, 0, 0.64, 0.105, 0.075],
      [0, 0, 0.72, 0.1, 0.055],
      [0, 0, 0.75, 0.04, 0.035],
    ],
    { n: 14, folds: 5, flat: true },
  )
  carve(
    [
      [0, 0, 0.82, 0.058, 0.066],
      [0, 0, 0.88, 0.052, 0.058],
      [0, -0.005, 0.94, 0.014, 0.02],
      [0, -0.01, 0.985, 0.008, 0.03],
    ],
    { n: 9 },
  )
  // The crosspiece, a shield hung from either end.
  carve(
    [
      [-0.2, 0, 0.69, 0.014, 0.014],
      [0.2, 0, 0.69, 0.014, 0.014],
    ],
    { n: 5, side: [0, 0, 1] },
  )
  for (const s of [-1, 1])
    carve(
      [
        [s * 0.18, 0.02, 0.6, 0.075, 0.13],
        [s * 0.18, 0.045, 0.6, 0.02, 0.035],
      ],
      { n: 12, flat: true },
    )
  winged(F, u + 0.2 * h, v, z, h * 0.95, col)
}

/**
 * A naked man fighting, `h` his height upright: lunging to the right as one looks at him
 * (`s` 1) or the left, a sword drawn back and a round shield before him; or Hercules, his club
 * swung back and the lion's skin over his arm.
 */
export function fighter(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  s: 1 | -1,
  col: THREE.Color,
  hercules = false,
) {
  const carve = carver(F, u, v, z, h, col)
  carve(
    [
      [0.03 * s, 0, 0.47, 0.054, 0.062],
      [0.12 * s, 0.02, 0.41, 0.049, 0.054],
      [0.21 * s, 0.03, 0.33, 0.034, 0.038],
      [0.215 * s, 0.015, 0.22, 0.034, 0.038],
      [0.22 * s, 0.01, 0.05, 0.018, 0.021],
    ],
    { n: 8, smooth: 2 },
  )
  carve(
    [
      [-0.04 * s, 0, 0.46, 0.054, 0.062],
      [-0.1 * s, 0.01, 0.37, 0.047, 0.052],
      [-0.17 * s, 0.015, 0.265, 0.032, 0.036],
      [-0.24 * s, -0.01, 0.18, 0.033, 0.037],
      [-0.31 * s, -0.02, 0.05, 0.018, 0.021],
    ],
    { n: 8, smooth: 2 },
  )
  foot(carve, 0.22 * s, 0.01)
  foot(carve, -0.3 * s, -0.02)
  // The trunk, leaning into the blow.
  carve(
    [
      [0, 0, 0.43, 0.075, 0.056],
      [0.004 * s, 0, 0.485, 0.092, 0.066],
      [0.024 * s, 0, 0.565, 0.077, 0.054],
      [0.042 * s, 0.004, 0.625, 0.092, 0.062],
      [0.062 * s, 0.008, 0.69, 0.112, 0.07],
      [0.08 * s, 0, 0.745, 0.112, 0.052],
      [0.09 * s, 0, 0.78, 0.066, 0.04],
      [0.095 * s, 0, 0.797, 0.035, 0.032],
    ],
    { n: 14 },
  )
  const [near, far] = [0.185 * s, -0.025 * s]
  arm(carve, [near, 0, 0.72], [0.31 * s, 0.03, 0.68], [0.39 * s, 0.09, 0.73], 1.1)
  arm(carve, [far, 0, 0.74], [-0.14 * s, -0.02, 0.83], [-0.1 * s, 0.02, 0.96], 1.1)
  if (hercules) {
    // The club, back over his head; the skin hanging from the arm before him.
    carve(
      [
        [-0.06 * s, 0.03, 0.94, 0.015, 0.015],
        [-0.17 * s, 0.01, 1.01, 0.018, 0.018],
        [-0.33 * s, -0.02, 1.1, 0.034, 0.034, 0.12],
        [-0.4 * s, -0.03, 1.14, 0.032, 0.032, 0.1],
      ],
      { n: 8, folds: 3, side: [0, 1, 0] },
    )
    carve(
      [
        [0.33 * s, 0.05, 0.72, 0.07, 0.03, 0.1],
        [0.335 * s, 0.05, 0.6, 0.075, 0.028, 0.2],
        [0.34 * s, 0.04, 0.46, 0.05, 0.022, 0.24],
        [0.345 * s, 0.04, 0.36, 0.02, 0.016],
      ],
      { n: 14, folds: 5, flat: true },
    )
  } else {
    round(carve, 0.38 * s, 0.11, 0.7, 0.15)
    carve(
      [
        [-0.12 * s, 0.03, 0.95, 0.012, 0.012],
        [-0.06 * s, 0.035, 0.98, 0.022, 0.01],
        [0.12 * s, 0.05, 1.07, 0.016, 0.006],
        [0.17 * s, 0.055, 1.095, 0.003, 0.003],
      ],
      { n: 6, side: [0, 0, 1] },
    )
  }
  const above = carver(F, u - 0.098 * s * h, v, z, h, col)
  head(above, 0.785, 0.008)
  if (hercules) beard(above, 0.785, 0.008)
}

/** A naked man beaten to one knee, `h` his height upright, an arm up against a blow from `s`. */
export function kneeling(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  s: 1 | -1,
  col: THREE.Color,
) {
  const carve = carver(F, u, v, z, h, col)
  // The foot planted towards the blow, and the shin folded under him.
  carve(
    [
      [0.03 * s, 0, 0.23, 0.054, 0.06],
      [0.13 * s, 0.02, 0.26, 0.046, 0.05],
      [0.2 * s, 0.03, 0.27, 0.034, 0.037],
      [0.2 * s, 0.02, 0.16, 0.033, 0.037],
      [0.2 * s, 0.01, 0.05, 0.018, 0.021],
    ],
    { n: 8, smooth: 2, side: [0, 1, 0] },
  )
  foot(carve, 0.2 * s, 0.01)
  carve(
    [
      [-0.03 * s, 0, 0.23, 0.055, 0.06],
      [-0.04 * s, 0.07, 0.13, 0.046, 0.05],
      [-0.05 * s, 0.1, 0.045, 0.036, 0.038],
      [-0.14 * s, 0.03, 0.04, 0.034, 0.034],
      [-0.26 * s, -0.02, 0.03, 0.02, 0.02],
    ],
    { n: 8, smooth: 2, side: [0, 1, 0] },
  )
  carve(
    [
      [0, 0, 0.2, 0.078, 0.058],
      [-0.004 * s, 0, 0.255, 0.092, 0.066],
      [-0.022 * s, 0, 0.335, 0.078, 0.054],
      [-0.04 * s, 0.004, 0.395, 0.092, 0.062],
      [-0.056 * s, 0.008, 0.46, 0.112, 0.07],
      [-0.066 * s, 0, 0.515, 0.112, 0.052],
      [-0.07 * s, 0, 0.55, 0.066, 0.04],
      [-0.072 * s, 0, 0.567, 0.035, 0.032],
    ],
    { n: 14 },
  )
  arm(carve, [0.036 * s, 0, 0.51], [0.12 * s, 0.03, 0.6], [0.05 * s, 0.07, 0.72], 1.1)
  arm(carve, [-0.17 * s, 0, 0.5], [-0.22 * s, -0.01, 0.36], [-0.27 * s, 0.03, 0.22], 1.1)
  head(carver(F, u + 0.076 * s * h, v, z, h, col), 0.555, 0.01)
}

/** An Amazon on a rearing horse `h` high at the shoulder: a short tunic, a spear drawn back. */
export function amazon(F: Frame, z: number, h: number, col: THREE.Color) {
  horse(F, z, h, col, 'rearing')
  const carve = carver(F, 0, 0, z, h, col, REARED)
  for (const s of [-1, 1]) {
    carve(
      [
        [s * 0.07, -0.02, 0.99, 0.065, 0.07],
        [s * 0.16, 0.1, 0.91, 0.055, 0.06],
        [s * 0.21, 0.19, 0.78, 0.04, 0.042],
        [s * 0.21, 0.13, 0.65, 0.038, 0.042],
        [s * 0.205, 0.05, 0.49, 0.022, 0.025],
        [s * 0.21, 0.13, 0.45, 0.024, 0.018],
      ],
      { n: 8 },
    )
  }
  // The tunic, girt at the waist, leaning over the horse's neck.
  carve(
    [
      [0, 0.02, 0.93, 0.17, 0.15, 0.1],
      [0, 0.02, 1.03, 0.12, 0.1, 0.08],
      [0, 0.05, 1.12, 0.088, 0.068, 0.02],
      [0, 0.1, 1.22, 0.112, 0.085, 0.04],
      [0, 0.13, 1.31, 0.12, 0.065, 0.02],
      [0, 0.15, 1.37, 0.055, 0.045],
    ],
    { n: 18, folds: 7, flat: true },
  )
  arm(carve, [-0.12, 0.13, 1.3], [-0.22, 0.0, 1.33], [-0.19, 0.08, 1.5], 1.15)
  arm(carve, [0.12, 0.13, 1.3], [0.17, 0.2, 1.14], [0.06, 0.32, 1.12], 1.15)
  carve(
    [
      [-0.19, -0.42, 1.66, 0.013, 0.013],
      [-0.19, 0.6, 1.4, 0.013, 0.013],
      [-0.19, 0.65, 1.387, 0.026, 0.014],
      [-0.19, 0.76, 1.36, 0.004, 0.004],
    ],
    { n: 6, side: [0, 0, 1] },
  )
  // Her head, upright over the tipped shoulders.
  const [y, k] = [0.17 - HAUNCHES[0], 1.38 - HAUNCHES[1]]
  const [cos, sin] = [Math.cos(REARED), Math.sin(REARED)]
  const t = 1.32
  head(
    carver(
      F,
      0,
      (HAUNCHES[0] + y * cos - k * sin) * h,
      z + (HAUNCHES[1] + y * sin + k * cos - 0.83 * t) * h,
      t * h,
      col,
    ),
    0.83,
    0.006,
  )
}

/**
 * The statue of someone who has died, `h` high, for a tomb by the road: a man in a toga
 * or a woman with her mantle drawn over her head, standing square to the front with one
 * arm across the breast in its folds, as the portraits on Rome's tombs do. A quarter of
 * the facets of a public statue: there are many, small and in the shade of their niches.
 */
export function effigy(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
  woman = false,
) {
  const carve = carver(F, u, v, z, h, col)
  // The gown or toga, from its hem to the shoulders.
  carve(
    [
      [0, 0, 0, 0.125, 0.095, 0.09],
      [0, 0, 0.3, 0.12, 0.09, 0.07],
      [0, 0, 0.56, 0.127, 0.092, 0.04],
      [0, 0, 0.76, 0.14, 0.076, 0.02],
      [0, 0, 0.83, 0.07, 0.045],
    ],
    { n: 12, folds: 4, flat: true },
  )
  // The edge of the cloth, slanting from the knee up over the left shoulder.
  carve(
    [
      [-0.09, 0.055, 0.42, 0.032, 0.022],
      [0.07, 0.074, 0.68, 0.034, 0.022],
      [0.09, 0, 0.8, 0.03, 0.02],
    ],
    { n: 4, side: [0, 0, 1], flat: true },
  )
  // The right arm bent across the breast, held in the cloth.
  carve(
    [
      [-0.13, 0, 0.76, 0.034, 0.036],
      [-0.14, 0.035, 0.6, 0.036, 0.036],
      [0.02, 0.107, 0.69, 0.026, 0.024],
    ],
    { n: 5, flat: true },
  )
  carve(
    [
      [0, 0.002, 0.84, 0.03, 0.03],
      [0, 0.012, 0.9, 0.046, 0.054],
      [0, 0.008, 0.955, 0.046, 0.054],
    ],
    { n: 7 },
  )
  if (woman)
    // The mantle over her head, falling to both shoulders.
    carve(
      [
        [0, -0.02, 0.78, 0.105, 0.055],
        [0, -0.022, 0.88, 0.068, 0.056],
        [0, -0.014, 0.975, 0.054, 0.058],
      ],
      { n: 8, flat: true },
    )
}

/**
 * A head and shoulders `h` high in relief, looking out of a tomb's wall: a man, or a
 * woman with her mantle over her head.
 */
export function bust(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
  woman = false,
) {
  const carve = carver(F, u, v, z, h, col)
  carve(
    [
      [0, 0, 0.02, 0.44, 0.14],
      [0, 0, 0.28, 0.4, 0.15],
      [0, 0, 0.42, 0.13, 0.1],
    ],
    { n: 6, flat: true },
  )
  carve(
    [
      [0, 0.05, 0.4, 0.12, 0.12],
      [0, 0.06, 0.64, 0.165, 0.17],
      [0, 0.04, 0.88, 0.11, 0.12],
    ],
    { n: 6, flat: true },
  )
  if (woman)
    carve(
      [
        [0, -0.04, 0.3, 0.32, 0.12],
        [0, -0.02, 0.64, 0.24, 0.14],
        [0, 0, 0.94, 0.16, 0.13],
      ],
      { n: 6, flat: true },
    )
}

/**
 * A Parthian `h` high in the dress of his country: trousers, a belted tunic, a cloak and a
 * pointed cap. He stands with his arms crossed before him; or, `armed`, with a bow in his
 * right hand and a standard in his left. His head and hands may be of another stone.
 */
export function parthian(
  F: Frame,
  u: number,
  v: number,
  z: number,
  h: number,
  col: THREE.Color,
  flesh: THREE.Color = col,
  armed = false,
) {
  const carve = carver(F, u, v, z, h, col)
  const bare = carver(F, u, v, z, h, flesh)
  for (const e of [-1, 1]) {
    carve(
      [
        [e * 0.06, 0, 0.03, 0.036, 0.04, 0.06],
        [e * 0.062, 0.01, 0.2, 0.05, 0.052, 0.08],
        [e * 0.055, 0, 0.42, 0.06, 0.062],
      ],
      { n: 7, folds: 3 },
    )
    foot(bare, e * 0.06, 0)
  }
  carve(
    [
      [0, 0, 0.34, 0.135, 0.105, 0.1],
      [0, 0, 0.5, 0.115, 0.088, 0.06],
      [0, 0, 0.57, 0.1, 0.075],
      [0, 0, 0.7, 0.122, 0.082, 0.02],
      [0, 0, 0.79, 0.12, 0.062],
      [0, 0, 0.83, 0.045, 0.042],
    ],
    { n: 14, folds: 6, flat: true },
  )
  // The cloak down his back.
  carve(
    [
      [0, -0.05, 0.81, 0.1, 0.03, 0.05],
      [0, -0.085, 0.55, 0.14, 0.032, 0.12],
      [0, -0.1, 0.22, 0.15, 0.034, 0.16],
    ],
    { n: 12, folds: 5, flat: true },
  )
  if (armed) {
    arm(carve, [-0.12, 0, 0.77], [-0.19, 0.02, 0.6], [-0.2, 0.12, 0.62], 1.15)
    arm(carve, [0.12, 0, 0.77], [0.2, 0.02, 0.64], [0.19, 0.11, 0.74], 1.15)
    const bow = [-0.36, -0.18, 0, 0.18, 0.36].map((k): Drawn => [
      -0.21,
      0.13 + 0.1 * Math.cos(k * 4.2),
      0.62 + k * 0.8,
      0.01,
      0.01,
    ])
    carve(bow, { n: 5 })
    carve(
      [
        [0.19, 0.12, 0, 0.011, 0.011],
        [0.19, 0.12, 1.2, 0.011, 0.011],
      ],
      { n: 5 },
    )
    carve(
      [
        [0.19, 0.12, 1.2, 0.06, 0.03],
        [0.19, 0.12, 1.26, 0.06, 0.03],
      ],
      { n: 8, flat: true },
    )
  } else {
    arm(carve, [-0.12, 0, 0.77], [-0.16, 0.05, 0.6], [0.02, 0.12, 0.57], 1.15)
    arm(carve, [0.12, 0, 0.77], [0.16, 0.05, 0.58], [-0.02, 0.12, 0.53], 1.15)
  }
  bare(
    [
      [0, 0, 0.82, 0.04, 0.04],
      [0, 0.012, 0.87, 0.042, 0.048],
      [0, 0.008, 0.92, 0.046, 0.054],
    ],
    { n: 9 },
  )
  // The cap, its point falling forward, over his hair.
  carve(
    [
      [0, -0.004, 0.915, 0.056, 0.062],
      [0, -0.002, 0.96, 0.044, 0.048],
      [0, 0.02, 1, 0.016, 0.018],
    ],
    { n: 9 },
  )
}
