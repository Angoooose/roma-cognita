/**
 * The Porticus Vipsania, in Agrippa's park beside the Via Lata, and its works. His sister Polla
 * was building it, "not yet finished", when the park was opened in 7 BCE (Dio 55.8.4), and
 * Augustus completed it to show Agrippa's survey of the world (Pliny, NH 3.17).
 *
 * No remains are surely its own (Digital Augustan Rome, Porticus Vipsania). What is written of
 * it is its columns, by the gate that dripped from the aqueduct (Martial 4.18); its laurels
 * (1.108); and that soldiers camped in it in 69 CE (Tacitus, Hist. 1.31). Borsari (1887,
 * p. 146) has one of its sides run nearly parallel to the aqueduct's arches.
 *
 * Guessed: everything of its form, on the pattern of the Porticus Liviae and Pompey's: a court
 * with two rows of columns round it, planted. The map's place, that it was painted on the wall,
 * its size and all it shows are guesses too. Strabo, who wrote in those years, has the inhabited
 * world "shaped like a chlamys or soldier's cloak" and 70,000 stadia by 30,000 (2.5.6): the
 * panel is of that shape, and its lands are a sketch inside that outline, not a copy of anything.
 * Of its works only that they were unfinished in 7 is known.
 */
import * as THREE from 'three/webgpu'
import { Frame, type Order, PART, porticoWall, quadriporticus } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { drumDown } from './sosianus.ts'
import { raiseWalk } from './walk.ts'
import { hoist, lag, type Rect, scaffold, SITE_COLOURS as SITE } from './works.ts'
import {
  ashlar,
  clutter,
  COL,
  cords,
  cubes,
  flat,
  heap,
  pit,
  shed,
  type Site,
  stack,
  trodden,
  yearly,
} from './worksite.ts'

export interface Vipsania {
  depth: number
  h: number
  order: Order
  /** How wide the way in from the road is, metres. */
  gate: number
  /** The map of the world on the inside of its back wall, metres. */
  map: { w: number; h: number }
}

const TUFA = SITE.tufa
const [GRAVEL, SOIL, MARBLE] = ['#CDBB98', '#8F7556', '#D8CDC4'].map(
  (c) => new THREE.Color(c),
)

export function vipsania(
  F: Frame,
  d: Vipsania,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  quadriporticus(F, w, l, {
    depth: d.depth,
    h: d.h,
    order: d.order,
    face,
    shade,
    court: GRAVEL,
    double: true,
    gate: d.gate,
    seed: 0.55,
  })
  portal(F, d, l, face)
  worldMap(F.sub(0, -l / 2, 0), d, 3)
  for (const [k, r] of beds(d, w, l).entries()) bed(F, r, k, 1)
}

/** The dressed stone round its way in, on the road's side, under a plain gable. */
function portal(F: Frame, d: Vipsania, l: number, face: THREE.Color) {
  const [g, v, h] = [d.gate / 2, l / 2 + 0.9, d.h * 0.92]
  for (const s of [-1, 1])
    F.box(
      Math.min(s * g, s * (g + 1.1)),
      Math.max(s * g, s * (g + 1.1)),
      v - 0.2,
      v + 0.45,
      -F.deep,
      h,
      face,
    )
  F.box(-g - 1.4, g + 1.4, v - 0.2, v + 0.6, h, h + 1.1, face, face, true)
  F.box(-g - 1.7, g + 1.7, v - 0.2, v + 0.85, h + 1.1, h + 1.4, face, face, true)
  F.steps(-g, g, v, v + 1.4, 0, 0.4, '+v', C.travertine, 3)
}

// --- its court -----------------------------------------------------------------------------

/** How wide the walks between its beds are, and how far apart its laurels stand, metres. */
const WALK = 5
const LAUREL = 3.4

/** Its beds: two either side of the walk from the way in to the map. */
function beds(d: Vipsania, w: number, l: number): Rect[] {
  const [U, V] = [w / 2 - d.depth - WALK, l / 2 - d.depth - WALK]
  const [a, b] = [d.gate / 2 + 1, 1.8]
  return [-1, 1].flatMap((s) =>
    [-1, 1].map((e): Rect => [
      Math.min(s * a, s * U),
      Math.max(s * a, s * U),
      Math.min(e * b, e * V),
      Math.max(e * b, e * V),
    ]),
  )
}

/** One bed: earth in a low kerb, and its laurels in rows, set out along `share` of it. */
function bed(F: Frame, [u0, u1, v0, v1]: Rect, seed: number, share: number) {
  const k = 0.32
  const to = u0 + (u1 - u0) * share
  for (const [a, b, c, e] of [
    [u0, to, v0, v0 + k],
    [u0, to, v1 - k, v1],
    [u0, u0 + k, v0 + k, v1 - k],
    [to - k, to, v0 + k, v1 - k],
  ])
    F.box(a, b, c, e, 0, 0.55, C.travertine)
  flat(
    F,
    [
      [u0 + k, v0 + k],
      [to - k, v0 + k],
      [to - k, v1 - k],
      [u0 + k, v1 - k],
    ],
    0.42,
    RAW.earth,
    SOIL,
  )
  const [n, m] = [u1 - u0, v1 - v0].map((x) => Math.max(1, Math.floor((x - 1.6) / LAUREL)))
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= m; j++) {
      const q = lag(seed * 41 + i * 7 + j * 3)
      const u = u0 + 0.8 + ((u1 - u0 - 1.6) * i) / n
      if (u > to - 1) continue
      const v = v0 + 0.8 + ((v1 - v0 - 1.6) * j) / m
      F.tree(u + (q - 0.5) * 0.4, v, 1.05 + q * 0.4, 'oak', 0.42)
    }
}

// --- the map -------------------------------------------------------------------------------

/** The map's colours: lime-washed ocean, dry land, the ink of its rivers and names. */
const [OCEAN, EARTH, INK, HILLS] = ['#5F8C93', '#CDB27A', '#5B4634', '#A78A55'].map(
  (c) => new THREE.Color(c),
)
/**
 * What it shows, across from the west and up from the south, each from 0 to 1: the lands in
 * their cloak-shaped outline, the seas that run into them, and the lands in those.
 */
const WORLD: { sea: Pt[][]; land: Pt[][]; lines: Pt[][]; hills: Pt[][] } = {
  land: [
    [
      [0.03, 0.5],
      [0.03, 0.42],
      [0.07, 0.3],
      [0.16, 0.18],
      [0.28, 0.1],
      [0.4, 0.07],
      [0.46, 0.14],
      [0.5, 0.15],
      [0.57, 0.19],
      [0.62, 0.28],
      [0.67, 0.25],
      [0.71, 0.13],
      [0.76, 0.21],
      [0.84, 0.3],
      [0.92, 0.42],
      [0.97, 0.54],
      [0.95, 0.66],
      [0.86, 0.78],
      [0.74, 0.87],
      [0.6, 0.93],
      [0.46, 0.95],
      [0.33, 0.92],
      [0.22, 0.86],
      [0.15, 0.78],
      [0.09, 0.7],
      [0.05, 0.62],
    ],
    // Italy, Sicily, Sardinia with Corsica, Crete, Cyprus and Britain.
    [
      [0.2, 0.64],
      [0.225, 0.57],
      [0.25, 0.53],
      [0.262, 0.505],
      [0.275, 0.495],
      [0.285, 0.51],
      [0.265, 0.55],
      [0.236, 0.64],
    ],
    [
      [0.243, 0.475],
      [0.262, 0.462],
      [0.268, 0.49],
    ],
    [
      [0.192, 0.515],
      [0.206, 0.52],
      [0.204, 0.575],
      [0.194, 0.575],
    ],
    [
      [0.345, 0.463],
      [0.376, 0.468],
      [0.376, 0.482],
      [0.345, 0.476],
    ],
    [
      [0.415, 0.478],
      [0.437, 0.486],
      [0.44, 0.502],
      [0.42, 0.496],
    ],
    [
      [0.075, 0.82],
      [0.12, 0.84],
      [0.15, 0.94],
      [0.105, 0.93],
    ],
  ],
  sea: [
    // Our Sea, from the Pillars to Syria.
    [
      [0.02, 0.468],
      [0.09, 0.455],
      [0.15, 0.468],
      [0.22, 0.465],
      [0.235, 0.42],
      [0.28, 0.385],
      [0.32, 0.42],
      [0.37, 0.4],
      [0.43, 0.42],
      [0.46, 0.46],
      [0.45, 0.53],
      [0.42, 0.55],
      [0.37, 0.57],
      [0.36, 0.63],
      [0.34, 0.63],
      [0.333, 0.56],
      [0.32, 0.52],
      [0.308, 0.53],
      [0.285, 0.6],
      [0.262, 0.66],
      [0.236, 0.64],
      [0.18, 0.63],
      [0.13, 0.6],
      [0.1, 0.54],
      [0.07, 0.495],
      [0.02, 0.482],
    ],
    // The Euxine, the Caspian open to the ocean, the Persian and the Arabian gulfs.
    [
      [0.36, 0.68],
      [0.39, 0.65],
      [0.43, 0.645],
      [0.49, 0.655],
      [0.51, 0.7],
      [0.46, 0.74],
      [0.4, 0.73],
    ],
    [
      [0.56, 0.96],
      [0.575, 0.8],
      [0.56, 0.72],
      [0.585, 0.66],
      [0.61, 0.68],
      [0.605, 0.8],
      [0.6, 0.955],
    ],
    [
      [0.6, 0.23],
      [0.625, 0.28],
      [0.585, 0.38],
      [0.545, 0.445],
      [0.535, 0.43],
      [0.575, 0.34],
    ],
    [
      [0.505, 0.14],
      [0.52, 0.15],
      [0.487, 0.3],
      [0.453, 0.395],
      [0.444, 0.39],
      [0.475, 0.28],
    ],
  ],
  // The Nile, the Danube, the Rhine, the Euphrates, the Indus and the Ganges.
  lines: [
    [
      [0.405, 0.41],
      [0.415, 0.3],
      [0.4, 0.21],
      [0.415, 0.12],
    ],
    [
      [0.215, 0.71],
      [0.27, 0.7],
      [0.31, 0.665],
      [0.365, 0.695],
    ],
    [
      [0.2, 0.69],
      [0.185, 0.75],
      [0.17, 0.795],
    ],
    [
      [0.49, 0.61],
      [0.5, 0.52],
      [0.54, 0.44],
    ],
    [
      [0.7, 0.55],
      [0.685, 0.4],
      [0.665, 0.255],
    ],
    [
      [0.74, 0.52],
      [0.82, 0.42],
      [0.88, 0.375],
    ],
  ],
  // The mountains that Greek maps drew across Asia in one line, and the Alps.
  hills: [
    [
      [0.47, 0.575],
      [0.6, 0.59],
      [0.74, 0.585],
      [0.88, 0.57],
    ],
    [
      [0.175, 0.655],
      [0.21, 0.68],
      [0.25, 0.675],
    ],
  ],
}

/**
 * The map in its frame on the inside of the back wall, whose face is at v = 0. `state` is how
 * far it is painted: 1 its ground, 2 its lands and seas, 3 its rivers, hills and names.
 */
function worldMap(S: Frame, d: Vipsania, state: 1 | 2 | 3) {
  const { w, h } = d.map
  const z0 = 0.4 + 1.25
  const rim = 0.3
  for (const [a, b, c, e] of [
    [-w / 2 - rim, w / 2 + rim, z0 - rim, z0],
    [-w / 2 - rim, w / 2 + rim, z0 + h, z0 + h + rim],
    [-w / 2 - rim, -w / 2, z0, z0 + h],
    [w / 2, w / 2 + rim, z0, z0 + h],
  ])
    S.box(a, b, 0, 0.2, c, e, MARBLE, MARBLE, true)
  // Its west is on the left of whoever looks at it, where the frame's +u is.
  const put = ([x, y]: Pt, out: number) => [w / 2 - x * w, 0.05 + out, z0 + y * h]
  const patch = (ring: Pt[], out: number, col: THREE.Color) => {
    const v = ring.map(([x, y]) => new THREE.Vector2(x, y))
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v, []))
      S.tri(put(ring[c], out), put(ring[b], out), put(ring[a], out), col)
  }
  patch(
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    0,
    state === 1 ? MARBLE : OCEAN,
  )
  if (state === 1) return
  const [mainland, ...isles] = WORLD.land
  patch(mainland, 0.02, EARTH)
  for (const s of WORLD.sea) patch(s, 0.04, OCEAN)
  for (const s of isles) patch(s, 0.06, EARTH)
  if (state === 2) return
  const stroke = (line: Pt[], wide: number, col: THREE.Color) => {
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i], line[i + 1]]
      const [dx, dy] = [(q[0] - p[0]) * w, (q[1] - p[1]) * h]
      const l = Math.hypot(dx, dy)
      const [nx, ny] = [((-dy / l) * wide) / w, ((dx / l) * wide) / h]
      patch(
        [
          [p[0] - nx, p[1] - ny],
          [q[0] - nx, q[1] - ny],
          [q[0] + nx, q[1] + ny],
          [p[0] + nx, p[1] + ny],
        ],
        0.06,
        col,
      )
    }
  }
  for (const r of WORLD.lines) stroke(r, 0.022, OCEAN)
  for (const r of WORLD.hills) stroke(r, 0.05, HILLS)
  // The names of its lands, too small to read from the court.
  for (const [x, y, n] of [
    [0.08, 0.6, 4],
    [0.13, 0.7, 5],
    [0.26, 0.78, 6],
    [0.42, 0.84, 6],
    [0.12, 0.33, 5],
    [0.27, 0.27, 6],
    [0.4, 0.6, 3],
    [0.5, 0.3, 4],
    [0.62, 0.46, 6],
    [0.7, 0.72, 7],
    [0.77, 0.4, 5],
  ])
    for (let k = 0; k < n; k++) {
      const u = x + k * 0.0125
      stroke(
        [
          [u, y - 0.013],
          [u + 0.004 * (k % 2), y + 0.013],
        ],
        0.018,
        INK,
      )
    }
}

// --- its works -----------------------------------------------------------------------------

const YEARS = 6

/** What stands in each year from 10 to 5 BCE, by share of a side's length; the walls' courses of 18. */
const YEAR = {
  wall: [0, 0.6, 1, 1, 1, 1],
  high: [0, 8, 18, 18, 18, 18],
  columns: [0, 0, 0.35, 0.7, 1, 1],
  beams: [0, 0, 0, 0.45, 0.9, 1],
  roof: [0, 0, 0, 0.12, 0.6, 1],
  plaster: [0, 0, 0, 0, 0.45, 1],
}

/** Its sides, facing in: how long, which end the work starts from, how far ahead of the rest. */
const sides = (F: Site, w: number, l: number) =>
  [
    { S: F.sub(0, -l / 2, 0), len: w, from: 1 as const, ahead: 0.14 },
    { S: F.sub(w / 2, 0, -Math.PI / 2), len: l, from: -1 as const, ahead: 0 },
    { S: F.sub(-w / 2, 0, Math.PI / 2), len: l, from: 1 as const, ahead: -0.12 },
    { S: F.sub(0, l / 2, Math.PI), len: w, from: 1 as const, ahead: -0.22 },
  ].map((q, k) => ({ ...q, front: k === 3 }))
type Side = ReturnType<typeof sides>[number]

/** From share `s` to `t` of a side, along its frame. */
function span({ len, from }: Side, s: number, t: number): Pt {
  const [p, q] = [s, t].map((x) => from * (len / 2 - x * len))
  return [Math.min(p, q), Math.max(p, q)]
}
const reach = (x: number, ahead: number) =>
  x <= 0 || x >= 1 ? x : Math.max(0, Math.min(1, x + ahead))

export function vipsaniaWorks(
  F: Frame,
  d: Vipsania,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const top = porticoWall(d.h, d.depth)
  yearly(F, YEARS, (S, i) => {
    trodden(S, [-w / 2 - 9, w / 2 + 9, -l / 2 - 9, l / 2 + 5], 6, (u, v) =>
      Math.max(Math.abs(u) - w / 2, Math.abs(v) - l / 2),
    )
    const all = sides(S, w, l)
    if (!i) footings(S, d, all)
    else
      for (const [k, q] of all.entries()) {
        const at = (x: number[]) => reach(x[i], q.ahead)
        raiseWalk(q.S, {
          len: q.len,
          from: q.from,
          inA: true,
          inB: true,
          depth: d.depth,
          h: d.h,
          order: d.order,
          double: true,
          gate: q.front ? d.gate : undefined,
          face,
          stone: TUFA,
          wall: at(YEAR.wall),
          courses: YEAR.high[i],
          columns: at(YEAR.columns),
          beams: at(YEAR.beams),
          roof: at(YEAR.roof),
          // Left untiled over the map, for the painters' light: a guess.
          open: k === 0 && i === 5 ? [-d.map.w / 2 - 2, d.map.w / 2 + 2] : undefined,
          seed: k * 13 + i,
        })
        const done = at(YEAR.plaster)
        if (done <= 0) continue
        // Its plaster, on either side of the way in.
        const [a, b] = span(q, 0, done)
        const g = q.front ? d.gate / 2 : 0
        for (const [p, r] of g
          ? [
              [a, Math.min(b, -g)],
              [Math.max(a, g), b],
            ]
          : [[a, b]])
          if (r > p) q.S.box(p, r, -0.94, 0.03, 0, top - 0.14, shade)
        if (g && done >= 1)
          q.S.box(-g, g, -0.94, 0.03, d.h * 0.92, top - 0.14, shade, shade, true)
      }
    if (i > 3) portal(S, d, l, face)
    if (i === 4) worldMap(all[0].S, d, 1)
    if (i === 5) {
      worldMap(all[0].S, d, 2)
      // The beds dug and planted, two of them so far.
      for (const [k, r] of beds(d, w, l).entries())
        if (k < 3) bed(S, r, k, k === 2 ? 0.45 : 1)
    }
    clutter(S, () => {
      if (i > 3) {
        // The painters' poles and boards before the map.
        const m = d.map.w / 2 + 1
        const done = i === 5 ? 1.5 : -m
        scaffold(
          all[0].S,
          [{ a: [done, 1.9], b: [m, 1.9], inward: [0, -1], reach: 1.2 }],
          0.4,
          d.map.h + 1,
        )
      }
      yard(S, d, w, l, face, i, top)
    })
  })
}

/** Its lines dug and pegged out, the footings cast from the park's side round to the road. */
function footings(S: Site, d: Vipsania, all: Side[]) {
  const D = Frame.diameter(d.h, d.order)
  for (const [k, q] of all.entries())
    for (const [j, [v0, v1]] of (
      [
        [-1.3, 0.4],
        [d.depth * 0.45 - D, d.depth * 0.45 + D],
        [d.depth - 2 * D, d.depth],
      ] as Pt[]
    ).entries()) {
      const cast = q.front ? 0 : Math.max(0, 0.5 - j * 0.16 + q.ahead)
      const dug = q.front ? (j ? 0 : 0.35) : cast + 0.22
      const box = ([a, b]: Pt): Pt[] => [
        [a, v0],
        [b, v0],
        [b, v1],
        [a, v1],
      ]
      if (cast > 0) {
        const r = span(q, 0, cast)
        ashlar(q.S, [...r, v0, v1], 0, 0.35, 0.5, SITE.core)
        flat(q.S, box(r), 0.36, RAW.concrete, COL.concrete)
      }
      if (dug > cast) {
        const r = span(q, cast, dug)
        flat(q.S, box(r), 0.14, RAW.earth, COL.pit)
        clutter(S, () => {
          for (let u = r[0] + 2; u < r[1]; u += 5.4)
            heap(q.S.sub(u, v1 + 1.4), 1.2, 0.6, COL.earth, u + j + k)
        })
      }
      const [a, b] = span(q, Math.max(cast, dug), 1)
      clutter(S, () => cords(q.S, [a, (v0 + v1) / 2], [b, (v0 + v1) / 2]))
    }
}

/** The yard in its court: stone by the walk being raised, lime and sand by the way in. */
function yard(
  S: Site,
  d: Vipsania,
  w: number,
  l: number,
  face: THREE.Color,
  i: number,
  top: number,
) {
  const [U, V] = [w / 2 - d.depth, l / 2 - d.depth]
  // Where the work has got to along the back walk, going from +u.
  const at = U - [0.45, 0.5, 0.35, 0.7, 0.9, 1][i] * 2 * U
  for (let k = 0; k < [4, 8, 7, 4, 1, 0][i]; k++)
    stack(
      S.sub(U - 5 - (k % 4) * 6, -V + 5 + Math.floor(k / 4) * 4.4, 0.05 * k),
      TUFA,
      3,
      k % 3 === 2 ? 1 : 2,
      k + i,
    )
  // Drums and capitals for the columns.
  if (i > 0 && i < 5)
    for (let k = 0; k < [0, 6, 14, 10, 3][i]; k++) {
      const Q = S.sub(at + 8 - (k % 5) * 2.3, 1 + Math.floor(k / 5) * 2.6, 0.2 * k)
      if (k % 3) drumDown(Q, 0.42, 1.2, face)
      else Q.drum(0, 0, 0.42, 0.4, 0, 1.2, 12, face)
    }
  for (let k = 0; k < [2, 3, 2, 1, 1, 0][i]; k++) pit(S.sub(-U + 7, V - 6 - k * 6.4, 0.04))
  for (let k = 0; k < [4, 6, 5, 3, 1, 0][i]; k++)
    heap(
      S.sub(-U + 14 + (k % 3) * 5.6, V - 5 - Math.floor(k / 3) * 5),
      2.3 - (k % 3) * 0.3,
      1.2,
      k % 2 ? COL.rubble : COL.pozzolana,
      k + 2,
    )
  for (let k = 0; k < [0, 4, 3, 1, 0, 0][i]; k++) cubes(S.sub(-6 + k * 4, -V + 5, k), k + i)
  for (let k = 0; k < [2, 2, 3, 6, 3, 0][i]; k++)
    timbers(S.sub(U - 9 - (k % 3) * 5, V - 7 - Math.floor(k / 3) * 9, 0.04 * k), 8, k)
  if (i < 5) shed(S.sub(-U + 9, -V + 6, 0.05))
  if (i > 1 && i < 4) shed(S.sub(-U + 20, -V + 5, -0.03))
  cart(S.sub(1.5, V - 3, 3.2), i < 5, i + 3)
  if (i < 4) cart(S.sub(-2.5, l / 2 + 6, 1.6), true, i + 9)
  if (i > 2 && i < 5)
    // Roof tiles off the carts, stood on edge in rows.
    for (let k = 0; k < 6; k++)
      S.sub(10 + (k % 2) * 3.6, -4 - Math.floor(k / 2) * 2.2).box(
        -1.4,
        1.4,
        -0.5,
        0.5,
        0,
        0.75,
        C.roof,
      )
  if (i === 5)
    // Soil for the last bed, and laurels in baskets waiting to go in.
    for (let k = 0; k < 5; k++) {
      const Q = S.sub(U - 8 - k * 4.4, V - 8 - (k % 2) * 3)
      if (k % 2) heap(Q, 1.8, 0.9, SOIL, k)
      else {
        Q.drum(0, 0, 0.45, 0.55, 0, 0.7, 9, PART.timber)
        Q.tree(0, 0, 0.8, 'oak', 0.6)
      }
    }
  // Poles up the outer face of the walls, and the cranes: one for the wall, one for the beams.
  if (i === 1 || i === 2)
    scaffold(
      S,
      [
        {
          a: [at - 6, -l / 2 - 2.1],
          b: [w / 2 - 2, -l / 2 - 2.1],
          inward: [0, 1],
          reach: 1.2,
        },
      ],
      0,
      i === 1 ? top * 0.45 : top + 1,
    )
  if (i > 0 && i < 5)
    hoist(
      S,
      {
        foot: [at + 3, -V + 3.4],
        spread: [1, 0],
        head: [at + 3, -l / 2 + d.depth - 1, d.h + 5],
      },
      i < 2 ? TUFA : face,
      0,
      3.4,
      0.3,
    )
  if (i === 3 || i === 4)
    hoist(
      S,
      {
        foot: [U - 3.4, 4],
        spread: [0, 1],
        head: [w / 2 - d.depth + 1, 4, d.h + 5],
      },
      face,
      0,
      3.4,
      0.3,
    )
}
