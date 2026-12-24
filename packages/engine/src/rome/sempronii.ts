/**
 * The front of the tomb of the Sempronii, after the measured drawing made of it when it
 * was found (Lanciani, Bullettino della Commissione archeologica comunale di Roma 4, 1876,
 * pl. XII): its blocks joint by joint, the seven stones of its arch, its mouldings, the
 * palms and palmettes of its frieze in their order, and its inscription. The drawing
 * starts at the course under the base moulding; the courses below it, down to the road
 * Lanciani puts about 2 m under the doorstep, are inferred.
 *
 * The plate's sizes are metres; across, they are from the middle of the arch, to the right
 * as one looks at the front, and up, from the doorstep.
 */
import * as THREE from 'three/webgpu'
import type { Frame } from './architecture.ts'
import { type Pt, STONE } from './builder.ts'

/** The courses from the doorstep to the architrave: how high each is, and its joints. */
const COURSES: { h: number; joints: number[] }[] = [
  { h: 0.61, joints: [-1.19, 1.29] },
  { h: 0.65, joints: [1.36, 2.02] },
  { h: 0.61, joints: [-1.88, 1.74] },
  { h: 0.62, joints: [-1.05, -0.22, 0.23, 1.42] },
  { h: 0.61, joints: [-1.34, 1.22] },
]
const DOOR = { half: 0.755, spring: 1.26, ring: 0.325, stones: 7 }
/** The course drawn under the base moulding, and its joints; the inferred ones break joint with it. */
const PLINTH = { h: 0.63, joints: [-1.64, 0.08, 1.43], below: [-0.75, 0.85] }
/** Profiles, how far out and how high, from the bottom up: the base moulding, the architrave, the cornice. */
const BASE: Pt[] = [
  [0.1, 0],
  [0.1, 0.07],
  [0.085, 0.085],
  [0.1, 0.115],
  [0.095, 0.15],
  [0.07, 0.17],
  [0.045, 0.2],
  [0.035, 0.25],
  [0.045, 0.255],
  [0.045, 0.28],
  [0, 0.33],
]
const ARCHITRAVE: Pt[] = [
  [0.012, 0],
  [0.012, 0.1],
  [0.026, 0.1],
  [0.026, 0.228],
  [0.034, 0.235],
  [0.052, 0.27],
  [0.07, 0.272],
  [0.07, 0.313],
  [0, 0.313],
]
const FRIEZE = 0.3
const CORNICE: Pt[] = [
  [0, 0],
  [0.014, 0.006],
  [0.03, 0.04],
  [0.07, 0.062],
  [0.07, 0.067],
  // The band the dentils stand on.
  [0.07, 0.137],
  [0.118, 0.137],
  // Eggs.
  [0.118, 0.145],
  [0.142, 0.198],
  [0.152, 0.2],
  [0.156, 0.222],
  [0.19, 0.25],
  [0.215, 0.268],
  [0.222, 0.27],
  [0.222, 0.292],
]
/** What stands along the frieze, left to right: palms and palmettes by turns, but for one pair. */
const MOTIFS = [...'pspsppspsps']

const LINES: { z: number; words: [string, number, number][] }[] = [
  {
    z: 2.965,
    words: [
      ['CN', 355, 405],
      ['.', 412, 412],
      ['SEMPRONIVS', 420, 655],
      ['.', 665, 665],
      ['CN', 676, 725],
      ['.', 731, 731],
      ['F', 738, 760],
      ['ROM', 790, 885],
      ['.', 893, 893],
    ],
  },
  {
    z: 2.8,
    words: [
      ['SEMPRONIA', 358, 570],
      ['.', 590, 590],
      ['CN', 617, 672],
      ['.', 681, 681],
      ['F', 692, 714],
      ['.', 733, 733],
      ['SOROR', 750, 875],
      ['.', 886, 886],
    ],
  },
  {
    z: 2.62,
    words: [
      ['LARCIA', 367, 513],
      ['.', 540, 540],
      // The five-stroked M that stands for Manius.
      ['W', 555, 608],
      ['.', 616, 616],
      ['F', 623, 643],
      ['.', 678, 678],
      ['MATER', 728, 880],
      ['.', 887, 887],
    ],
  },
]
/** Metres across from a place on the plate. */
const placed = (px: number) => (px - 630) / 219.3
const LETTER = 0.125

/** A round stroke, from one angle to another about a point, degrees. */
const bow = (x: number, y: number, rx: number, ry: number, a: number, b: number, n = 6) =>
  Array.from({ length: n + 1 }, (_, k): Pt => {
    const t = ((a + ((b - a) * k) / n) * Math.PI) / 180
    return [x + Math.cos(t) * rx, y + Math.sin(t) * ry]
  })
/** The letters it uses, each its width and its strokes, in a square as high as a letter. */
const LETTERS: Record<string, { w: number; strokes: Pt[][] }> = {
  A: {
    w: 0.85,
    strokes: [
      [
        [0, 0],
        [0.42, 1],
        [0.85, 0],
      ],
      [
        [0.17, 0.36],
        [0.68, 0.36],
      ],
    ],
  },
  C: { w: 0.8, strokes: [bow(0.5, 0.5, 0.5, 0.5, 55, 305, 9)] },
  E: {
    w: 0.5,
    strokes: [
      [
        [0.5, 1],
        [0, 1],
        [0, 0],
        [0.5, 0],
      ],
      [
        [0, 0.52],
        [0.42, 0.52],
      ],
    ],
  },
  F: {
    w: 0.5,
    strokes: [
      [
        [0.5, 1],
        [0, 1],
        [0, 0],
      ],
      [
        [0, 0.52],
        [0.42, 0.52],
      ],
    ],
  },
  I: {
    w: 0.1,
    strokes: [
      [
        [0.05, 0],
        [0.05, 1],
      ],
    ],
  },
  L: {
    w: 0.5,
    strokes: [
      [
        [0, 1],
        [0, 0],
        [0.5, 0],
      ],
    ],
  },
  M: {
    w: 1,
    strokes: [
      [
        [0, 0],
        [0.14, 1],
        [0.5, 0.05],
        [0.86, 1],
        [1, 0],
      ],
    ],
  },
  N: {
    w: 0.8,
    strokes: [
      [
        [0, 0],
        [0, 1],
        [0.8, 0],
        [0.8, 1],
      ],
    ],
  },
  O: { w: 1, strokes: [bow(0.5, 0.5, 0.5, 0.5, 0, 360, 12)] },
  P: {
    w: 0.55,
    strokes: [
      [
        [0, 0],
        [0, 1],
      ],
      [[0, 1], ...bow(0.25, 0.75, 0.28, 0.25, 90, -90, 5), [0.1, 0.5]],
    ],
  },
  R: {
    w: 0.75,
    strokes: [
      [
        [0, 0],
        [0, 1],
      ],
      [[0, 1], ...bow(0.28, 0.76, 0.28, 0.24, 90, -90, 5), [0, 0.52]],
      [
        [0.28, 0.52],
        [0.75, 0],
      ],
    ],
  },
  S: {
    w: 0.55,
    strokes: [
      [
        ...bow(0.28, 0.75, 0.25, 0.25, 35, 230, 6),
        ...bow(0.28, 0.26, 0.27, 0.26, 60, -145, 6),
      ],
    ],
  },
  T: {
    w: 0.7,
    strokes: [
      [
        [0, 1],
        [0.7, 1],
      ],
      [
        [0.35, 1],
        [0.35, 0],
      ],
    ],
  },
  V: {
    w: 0.8,
    strokes: [
      [
        [0, 1],
        [0.4, 0],
        [0.8, 1],
      ],
    ],
  },
  W: {
    w: 1.25,
    strokes: [
      [
        [0, 0],
        [0.25, 1],
        [0.5, 0],
        [0.75, 1],
        [1, 0],
        [1.25, 1],
      ],
    ],
  },
  '.': {
    w: 0,
    strokes: [
      [
        [-0.05, 0.42],
        [0, 0.55],
        [0.05, 0.42],
      ],
    ],
  },
}

/** A curl: `turns` round about (x, z), closing from radius `r`, starting at `from` radians. */
const curl = (x: number, z: number, r: number, from: number, turns: number, n: number) =>
  Array.from({ length: n + 1 }, (_, k): Pt => {
    const t = k / n
    const a = from + turns * 2 * Math.PI * t
    const q = r * (1 - 0.8 * t)
    return [x + Math.cos(a) * q, z + Math.sin(a) * q]
  })

/** Ribbons of the frieze's leaves about a stem at 0, on one side of it: their points, and their width at each end. */
type Ribbon = { pts: Pt[]; w: Pt }
const PALM: Ribbon[] = [0, 1, 2, 3].map((k) => {
  const z = 0.088 + k * 0.045
  const reach = 0.112 - k * 0.006
  return {
    // Up out of the stem, over, and down to its tip.
    pts: Array.from({ length: 7 }, (_, n): Pt => {
      const t = n / 6
      return [0.004 + (reach - 0.004) * t, z + 0.006 * t + 0.15 * t * (1 - t) ** 0.8]
    }),
    w: [0.012, 0.02],
  }
})
const PALMETTE: Ribbon[] = [
  [0.092, 0.092, 0.023],
  [0.104, 0.15, 0.024],
  [0.079, 0.206, 0.024],
  [0.034, 0.242, 0.022],
].map(([x, z, r], k) => ({
  // Out of the calyx, round the outside of its curl and in.
  pts: [
    [0.004, 0.075] as Pt,
    [x * 0.55 + 0.012 * (3 - k) * 0.3, 0.075 + (z - 0.075) * 0.45 - 0.006],
    ...curl(x, z, r, -0.6 + k * 0.45, 0.95, 7),
  ],
  w: [0.009, 0.011],
}))
const CALYX: Pt[][] = [
  [
    [0, 0.022],
    [0.016, 0.03],
    [0.012, 0.05],
    [0, 0.078],
  ],
  [
    [0.012, 0.028],
    [0.055, 0.024],
    [0.044, 0.048],
    [0.004, 0.074],
  ],
  [
    [0.05, 0.026],
    [0.104, 0.03],
    [0.076, 0.05],
    [0.03, 0.064],
  ],
]
/** From a calyx's tip to the middle between two stems, where it meets the next one's: an S, curled at each end. */
const scroll = (gap: number): Ribbon => {
  const m = gap / 2
  const low = curl(m - 0.036, 0.062, 0.034, -2.3, -0.9, 7).reverse()
  const high = curl(m - 0.034, 0.222, 0.03, -0.5, 1.05, 8)
  return { pts: [...low, [m - 0.075, 0.1], [m - 0.052, 0.15], ...high], w: [0.012, 0.012] }
}

/** Its front `w` wide with its face at `f`, the doorstep `sill` over the road; `rear`, how far back its masonry goes. */
export function semproniiTomb(F: Frame, w: number, f: number, sill: number, rear: number) {
  const { face, shade } = STONE.travertine
  const joint = shade.clone().multiplyScalar(0.62)
  const cut = shade.clone().multiplyScalar(0.55)
  const carved = face.clone().lerp(new THREE.Color('#FFFFFF'), 0.12)
  const ground = shade.clone().multiplyScalar(0.84)
  const hw = w / 2
  let n = 0
  /** A block's own shade of the stone. */
  const tint = () => {
    const r = Math.sin(++n * 12.9898) * 43758.5453
    const t = r - Math.floor(r)
    return face.clone().multiplyScalar(0.9 + t * 0.12)
  }
  // The frame's `u` runs to the left as one looks at a front.
  const at = (x: number, out: number, z: number) => [-x, f + out, sill + z]
  const flat = (a: Pt, b: Pt, c: Pt, d: Pt, out: number, col: THREE.Color) =>
    F.quad(
      at(a[0], out, a[1]),
      at(b[0], out, b[1]),
      at(c[0], out, c[1]),
      at(d[0], out, d[1]),
      col,
    )

  // --- its blocks: each a face a little proud of the joints -----------------------------
  const GAP = 0.009
  const IN = -0.03
  const { half, spring, ring, stones } = DOOR
  const outer = half + ring
  /** The arch's outer edge over a place across, or nothing clear of it. */
  const arch = (x: number) =>
    Math.abs(x) >= outer ? -Infinity : spring + Math.sqrt(outer ** 2 - x ** 2)
  const block = (x0: number, x1: number, z0: number, z1: number) => {
    const col = tint()
    const [a, b, lo, hi] = [x0 + GAP, x1 - GAP, z0 + GAP, z1 - GAP]
    // In strips where the arch cuts it.
    const near = z1 > spring + 0.01 && a < outer && b > -outer
    // (By the arch's own angles, as its edge drops steepest at its foot.)
    const cuts = near
      ? Array.from({ length: 25 }, (_, k) => -outer * Math.cos((Math.PI * k) / 24))
      : []
    const xs = [a, ...cuts.filter((x) => x > a + 0.004 && x < b - 0.004), b]
    for (let k = 0; k + 1 < xs.length; k++) {
      const [p, q] = [xs[k], xs[k + 1]]
      const [zp, zq] = near
        ? [p, q].map((x) => Math.min(hi, Math.max(lo, arch(x) + GAP)))
        : [lo, lo]
      if (zp >= hi && zq >= hi) continue
      flat([p, zp], [q, zq], [q, hi], [p, hi], 0, col)
    }
  }
  const course = (z0: number, h: number, joints: number[]) => {
    const edges = [-hw, ...joints, hw]
    const doorway = z0 < spring - 0.01 && z0 >= 0
    for (let i = 0; i + 1 < edges.length; i++) {
      const [a, b] = [edges[i], edges[i + 1]]
      if (!doorway || b <= -half || a >= half) block(a, b, z0, z0 + h)
      else {
        if (a < -half) block(a, -half + GAP, z0, z0 + h)
        if (b > half) block(half - GAP, b, z0, z0 + h)
      }
    }
  }
  let z = 0
  for (const c of COURSES) {
    course(z, c.h, c.joints)
    z += c.h
  }
  const top = z
  const under = -BASE[BASE.length - 1][1]
  course(under - PLINTH.h, PLINTH.h, PLINTH.joints)
  const rest = sill + under - PLINTH.h
  if (rest > 0.2) {
    course(-sill + rest / 2, rest / 2, PLINTH.below)
    course(-sill, rest / 2, PLINTH.joints)
    // On down into the ground.
    for (let k = 1; k < 5; k++)
      course(-sill - (k * rest) / 2, rest / 2, k % 2 ? PLINTH.below : PLINTH.joints)
  }
  for (let k = 0; k < stones; k++) {
    const col = tint()
    const S = 3
    const edge = GAP / outer
    const [a0, a1] = [(Math.PI * k) / stones + edge, (Math.PI * (k + 1)) / stones - edge]
    for (let s = 0; s < S; s++) {
      const [a, b] = [a0 + ((a1 - a0) * s) / S, a0 + ((a1 - a0) * (s + 1)) / S]
      const on = (t: number, r: number): Pt => [Math.cos(t) * r, spring + Math.sin(t) * r]
      flat(on(a, half), on(b, half), on(b, outer - GAP), on(a, outer - GAP), 0, col)
    }
  }
  // The joints behind them, and the masonry's own sides, back to the rock.
  const back = f + IN
  const end =
    sill +
    top +
    ARCHITRAVE[ARCHITRAVE.length - 1][1] +
    FRIEZE +
    CORNICE[CORNICE.length - 1][1]
  F.quad(
    [-hw, back, -F.deep],
    [hw, back, -F.deep],
    [hw, back, sill],
    [-hw, back, sill],
    joint,
  )
  for (const s of [-1, 1])
    F.quad(
      [s * half, back, sill],
      [s * hw, back, sill],
      [s * hw, back, sill + top],
      [s * half, back, sill + top],
      joint,
    )
  // (Its opening goes in through the wall to the chamber.)
  const THICK = 0.55
  F.arch(
    -half,
    half,
    f - THICK,
    THICK + IN,
    sill + spring,
    sill + spring + half,
    sill + spring + half,
    joint,
    shade,
  )
  F.quad(
    [-half, back, sill + spring + half],
    [half, back, sill + spring + half],
    [half, back, sill + top],
    [-half, back, sill + top],
    joint,
  )
  for (const s of [-1, 1]) {
    F.quad(
      [s * half, f, sill],
      [s * half, f - THICK, sill],
      [s * half, f - THICK, sill + spring],
      [s * half, f, sill + spring],
      shade,
    )
    F.quad(
      [s * hw, f, -F.deep],
      [s * hw, rear, -F.deep],
      [s * hw, rear, end],
      [s * hw, f, end],
      shade,
    )
  }
  F.quad(
    [-half, f, sill],
    [half, f, sill],
    [half, f - THICK, sill],
    [-half, f - THICK, sill],
    shade,
  )

  // The rough packing between its ends and the rock, set back from its face.
  const packing = new THREE.Color('#7E6C50')
  for (const s of [-1, 1])
    F.quad(
      [s * (hw - 0.02), f - 0.5, -F.deep],
      [s * (hw + 0.8), f - 0.8, -F.deep],
      [s * (hw + 0.8), f - 0.8, end - 0.25],
      [s * (hw - 0.02), f - 0.5, end - 0.12],
      packing,
    )

  // --- the chamber, cut in the rock: 1.6 m wide and 2.7 m deep on the plate's plan --------
  const [cw, deep] = [0.8, 2.7]
  const [v0, v1] = [f - THICK, f - THICK - deep]
  const rock = new THREE.Color('#8A7658')
  const lit = (v: number) => rock.clone().multiplyScalar(0.62 - (0.42 * (v0 - v)) / deep)
  const room: Pt[] = [
    [-cw, 0],
    [-cw, spring],
    ...bow(0, spring, cw, half + 0.04, 180, 0, 8).slice(1, -1),
    [cw, spring],
    [cw, 0],
    [-cw, 0],
  ]
  for (let k = 0; k + 1 < room.length; k++) {
    const [[a, za], [b, zb]] = [room[k], room[k + 1]]
    const [p, q] = [
      [a, v0, sill + za],
      [b, v0, sill + zb],
    ]
    const [r, s] = [
      [b, v1, sill + zb],
      [a, v1, sill + za],
    ]
    F.tri(p, q, r, [lit(v0), lit(v0), lit(v1)])
    F.tri(p, r, s, [lit(v0), lit(v1), lit(v1)])
    if (k > 0 && k + 2 < room.length) F.tri([room[0][0], v1, sill], r, s, lit(v1))
  }

  // --- its mouldings: a profile run along the front, cut off square at its ends -----------
  const run = (profile: Pt[], z0: number, col: (k: number) => THREE.Color) => {
    for (let k = 0; k + 1 < profile.length; k++) {
      const [[o0, y0], [o1, y1]] = [profile[k], profile[k + 1]]
      F.quad(
        at(-hw, o0, z0 + y0),
        at(hw, o0, z0 + y0),
        at(hw, o1, z0 + y1),
        at(-hw, o1, z0 + y1),
        col(k),
      )
      for (const x of [-hw, hw])
        F.quad(
          at(x, IN, z0 + y0),
          at(x, o0, z0 + y0),
          at(x, o1, z0 + y1),
          at(x, IN, z0 + y1),
          shade,
        )
    }
  }
  run(BASE, under, () => face)
  F.quad(
    at(-hw, 0, under),
    at(hw, 0, under),
    at(hw, BASE[0][0], under),
    at(-hw, BASE[0][0], under),
    shade,
  )
  const beam = top
  const bright = face.clone().multiplyScalar(0.99)
  run(ARCHITRAVE, beam, (k) => (k === 4 ? ground : bright))
  const band = beam + ARCHITRAVE[ARCHITRAVE.length - 1][1]
  flat([-hw, band], [hw, band], [hw, band + FRIEZE], [-hw, band + FRIEZE], 0, ground)
  const crown = band + FRIEZE
  run(CORNICE, crown, (k) => (k < 3 ? shade : k === 4 ? joint : k === 7 ? ground : bright))
  F.quad(
    [-hw, f + CORNICE[CORNICE.length - 1][0], end],
    [hw, f + CORNICE[CORNICE.length - 1][0], end],
    [hw, rear, end],
    [-hw, rear, end],
    face,
  )
  // Its dentils, and the eggs over them.
  const [teeth, eggs] = [Math.round(w / 0.0485), Math.round(w / 0.09)]
  for (let k = 0; k < teeth; k++) {
    const x = -hw + ((k + 0.2) * w) / teeth
    const b = x + (0.62 * w) / teeth
    const [lo, hi] = [crown + 0.07, crown + 0.137]
    flat([x, lo], [b, lo], [b, hi], [x, hi], 0.108, carved)
    F.quad(at(x, 0.07, lo), at(b, 0.07, lo), at(b, 0.108, lo), at(x, 0.108, lo), shade)
  }
  for (let k = 0; k < eggs; k++) {
    const x = -hw + ((k + 0.5) * w) / eggs
    const r = (0.36 * w) / eggs
    const oval = bow(0, 0, r, 0.027, 180, 360, 5)
    const on = ([a, y]: Pt) =>
      at(x + a, 0.139 + (y / 0.053) * 0.02, crown + 0.192 + y * 1.5)
    for (let i = 1; i + 1 < oval.length; i++)
      F.tri(on(oval[0]), on(oval[i]), on(oval[i + 1]), carved)
  }

  // --- the frieze, cut in low relief --------------------------------------------------
  const RELIEF = 0.014
  const ribbon = ({ pts, w: [wa, wb] }: Ribbon, x: number, s: number) => {
    const sides = pts.map((p, k) => {
      const [a, b] = [pts[Math.max(0, k - 1)], pts[Math.min(pts.length - 1, k + 1)]]
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const t = k / (pts.length - 1)
      const h = (wa + (wb - wa) * t) / 2
      const [ox, oz] = [(-(b[1] - a[1]) / L) * h, ((b[0] - a[0]) / L) * h]
      return [
        [x + s * (p[0] + ox), band + p[1] + oz],
        [x + s * (p[0] - ox), band + p[1] - oz],
      ] as [Pt, Pt]
    })
    for (let k = 0; k + 1 < sides.length; k++)
      flat(sides[k][0], sides[k][1], sides[k + 1][1], sides[k + 1][0], RELIEF, carved)
  }
  const gap = w / MOTIFS.length
  const link = scroll(gap)
  MOTIFS.forEach((m, k) => {
    const x = -hw + (k + 0.5) * gap
    // The stem's spike, or the palmette's middle bud.
    const [wide, tall] = m === 'p' ? [0.009, 0.284] : [0.011, 0.275]
    flat(
      [x - 0.004, band + 0.075],
      [x + 0.004, band + 0.075],
      [x + wide, band + tall - 0.06],
      [x, band + tall],
      RELIEF,
      carved,
    )
    flat(
      [x - 0.004, band + 0.075],
      [x, band + tall],
      [x - wide, band + tall - 0.06],
      [x - 0.004, band + 0.075],
      RELIEF,
      carved,
    )
    for (const s of [-1, 1]) {
      for (const r of m === 'p' ? PALM : PALMETTE) ribbon(r, x, s)
      for (const leaf of CALYX) {
        const [a, b, c, d] = leaf.map(([p, y]): Pt => [x + s * p, band + y])
        flat(a, b, c, d, RELIEF + 0.004, carved)
      }
      ribbon(link, x, s)
    }
  })

  // --- its inscription ------------------------------------------------------------------
  const STROKE = 0.0085
  for (const line of LINES)
    for (const [word, from, to] of line.words) {
      const glyphs = [...word].map((c) => LETTERS[c])
      const wide = glyphs.reduce((sum, g) => sum + g.w, 0) * LETTER
      const [a, b] = [placed(from), placed(to)]
      const space =
        glyphs.length > 1 ? Math.max(0.012, (b - a - wide) / (glyphs.length - 1)) : 0
      let x = a
      // A word drawn in its room on the plate, its letters narrowed if they must be.
      const fit = Math.min(1, (b - a || 1) / (wide + space * (glyphs.length - 1) || 1))
      for (const g of glyphs) {
        for (const s of g.strokes)
          for (let k = 0; k + 1 < s.length; k++) {
            const [p, q] = [s[k], s[k + 1]].map(([gx, gz]): Pt => [
              x + gx * LETTER * fit,
              line.z - LETTER / 2 + gz * LETTER,
            ])
            const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
            // Each run on a little, so a stroke has no notches where it turns.
            const on = (STROKE * 0.35) / L
            const [ex, ez] = [(q[0] - p[0]) * on, (q[1] - p[1]) * on]
            p[0] -= ex
            p[1] -= ez
            q[0] += ex
            q[1] += ez
            const [ox, oz] = [((q[1] - p[1]) / L) * STROKE, (-(q[0] - p[0]) / L) * STROKE]
            flat(
              [p[0] - ox, p[1] - oz],
              [p[0] + ox, p[1] + oz],
              [q[0] + ox, q[1] + oz],
              [q[0] - ox, q[1] - oz],
              0.004,
              cut,
            )
          }
        x += (g.w * LETTER + space) * fit
      }
    }
}
