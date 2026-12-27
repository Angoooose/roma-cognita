/**
 * The Saepta Julia going up, year by year from 43 to 40 BCE: the voting enclosure of the
 * Campus Martius, which Caesar planned in 54 with roofs of its own and "a lofty portico" round
 * it (Cicero, Att. 4.16.8) and which Lepidus built "with porticos all around it for the
 * meetings of the comitia tributa" (Dio 53.23.2).
 *
 * No source dates any of the building. Lepidus had the city in his hands in 42 (Dio 47.20.1)
 * and was sent to Africa about 40 (Dio 48.20.4), so the works are put between: a guess, as is
 * whether he finished it. In 43 the people still voted in the Campus (Dio 46.46.1), so its
 * lanes stand that year while the ground is dug round them.
 *
 * Nothing of his building has been found: no wall, footing or level of the works is published.
 * It rises on the lines of the finished model, which are the later building's (Humm 2019,
 * § 7). Guessed: its walls of squared tufa under plaster, its plain columns, how much stood in
 * each year, that the work went from the city's end north, and the yard, its cranes and
 * scaffolds.
 *
 * Agrippa "adorned with marble tablets and paintings this edifice" and dedicated it in 26
 * (Dio 53.23.1–2); the west walk is taken as his Stoa of Poseidon, with "the painting
 * representing the Argonauts" (53.27.1; Digital Augustan Rome, Stoa of Poseidon). In the
 * enclosure stood groups of Olympus and Pan and of Chiron and Achilles (Pliny, NH 36.29).
 * Guessed: how the marble and the pictures were set out, what most of them showed, two years
 * of work on them, and where the groups stood and how they were posed.
 */
import * as THREE from 'three/webgpu'
import {
  Frame,
  type Order,
  PART,
  wallPieces,
  porticoWall,
  surrounds,
  type Way,
} from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { drumDown } from './sosianus.ts'
import { athlete, god, horse, seated } from './statues.ts'
import { raiseWalk, type Walk } from './walk.ts'
import { hoist, lag, scaffold, SITE_COLOURS as SITE } from './works.ts'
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

export interface Saepta {
  depth: number
  h: number
  order: Order
  gate?: { w: number; fall: number }
  ways?: Way[]
}

const YEARS = 4
const TUFA = SITE.tufa

/** What stands in each year, by share of a side's length from the city's end; the walls' courses of 18. */
const YEAR = {
  wall: [0, 0.8, 1, 1],
  high: [0, 7, 18, 18],
  columns: [0, 0.16, 0.72, 1],
  beams: [0, 0, 0.5, 1],
  roof: [0, 0, 0.3, 0.8],
  plaster: [0, 0, 0, 0.5],
}

/** Its sides: a frame facing in, how long, which end the work starts from, where it meets another, how far ahead. */
function sides(F: Site, w: number, l: number) {
  const of = (
    S: Site,
    len: number,
    from: 1 | -1,
    inA: boolean,
    inB: boolean,
    ahead: number,
  ) => ({
    S,
    len,
    from,
    inA,
    inB,
    ahead,
  })
  return [
    of(F.sub(w / 2, 0, -Math.PI / 2), l, -1, false, true, 0.05),
    of(F.sub(-w / 2, 0, Math.PI / 2), l, 1, true, false, -0.07),
    of(F.sub(0, l / 2, Math.PI), w, -1, true, true, -0.35),
  ]
}

export function saepta(
  F: Frame,
  d: Saepta,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
  lanes: (F: Frame) => void,
) {
  yearly(F, YEARS, (S, i) => {
    trodden(S, [-w / 2 - 14, w / 2 + 14, -l / 2 - 14, l / 2 + 14], 9, (u, v) =>
      Math.max(Math.abs(u) - w / 2, Math.abs(v) - l / 2),
    )
    if (!i) {
      footings(S, d, w, l)
      lanes(S)
    } else {
      for (const [k, q] of sides(S, w, l).entries()) side(q, d, face, shade, i, k)
      south(S, d, w, l, face, shade, i)
    }
    clutter(S, () => yard(S, d, w, l, face, i))
  })
}

/** How far a side has got: `x` its share, `ahead` how far it leads. */
const reach = (x: number, ahead: number) =>
  x <= 0 || x >= 1 ? x : Math.max(0, Math.min(1, x + ahead))

type Side = ReturnType<typeof sides>[number]

function side(
  q: Side,
  d: Saepta,
  face: THREE.Color,
  shade: THREE.Color,
  i: number,
  k: number,
) {
  const at = (x: number[]) => reach(x[i], q.ahead)
  const g: Walk = {
    ...q,
    depth: d.depth,
    h: d.h,
    order: d.order,
    double: true,
    gate: k === 2 ? d.gate?.w : undefined,
    face,
    stone: TUFA,
    wall: at(YEAR.wall),
    courses: YEAR.high[i],
    columns: at(YEAR.columns),
    beams: at(YEAR.beams),
    roof: at(YEAR.roof),
    seed: k * 13 + i,
  }
  raiseWalk(q.S, g)
  const plaster = at(YEAR.plaster)
  if (plaster > 0) {
    const [a, b] = span(q, 0, plaster)
    q.S.box(a, b, -0.94, 0.03, 0, porticoWall(d.h, d.depth) - 0.14, shade)
  }
}

/** From share `s` to `t` of a side, along its frame. */
function span({ len, from }: Side, s: number, t: number): Pt {
  const [p, q] = [s, t].map((x) => from * (len / 2 - x * len))
  return [Math.min(p, q), Math.max(p, q)]
}

/** The plain wall across its south, built with the corners it joins, its ways left open. */
function south(
  S: Site,
  d: Saepta,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
  i: number,
) {
  const high = porticoWall(d.h, d.depth) - 0.14
  const n = [0, 9, 18, 18][i]
  const [a, b] = [-l / 2 - 0.9, -l / 2]
  const ways = d.ways ?? []
  // In lengths, one gang behind another.
  for (let k = 0; k < 4; k++) {
    const [u0, u1] = [k, k + 1].map((x) => -w / 2 - 0.9 + ((w + 1.8) * x) / 4)
    const m = n < 18 ? Math.max(2, n - Math.round(lag(k + i) * 4)) : 18
    const up = (high * m) / 18
    for (const [p, q, z] of wallPieces(u0, u1, up, ways))
      ashlar(S, [p, q, a, b], z, up, high / 18, TUFA)
  }
  // Their dressed stone, once the wall is over them.
  if (n === 18) surrounds(S, ways, [a, b], face)
  if (i === 3)
    for (const [p, q, z] of wallPieces(-w / 2 - 0.94, w / 2 + 0.94, high, ways))
      S.box(p, q, a - 0.03, b + 0.03, z, high, shade, shade, z > 0)
}

/** Its lines dug and pegged out, the footings cast from the city's end as far as they have got. */
function footings(S: Site, d: Saepta, w: number, l: number) {
  const D = Frame.diameter(d.h, d.order)
  for (const [k, q] of sides(S, w, l).entries()) {
    const Q = q.S
    // Under the wall and under each row of columns.
    for (const [j, [v0, v1]] of (
      [
        [-1.3, 0.4],
        [d.depth * 0.45 - D, d.depth * 0.45 + D],
        [d.depth - 2 * D, d.depth],
      ] as Pt[]
    ).entries()) {
      const cast = k === 2 ? 0 : 0.44 - j * 0.13 + q.ahead
      const dug = k === 2 ? (j ? 0 : 0.4) : cast + 0.2
      if (cast > 0) {
        const [a, b] = span(q, 0, cast)
        ashlar(Q, [a, b, v0, v1], 0, 0.35, 0.5, SITE.core)
        flat(Q, box(a, b, v0, v1), 0.36, RAW.concrete, COL.concrete)
      }
      if (dug > 0) {
        const [a, b] = span(q, cast, dug)
        flat(Q, box(a, b, v0, v1), 0.14, RAW.earth, COL.pit)
        clutter(S, () => {
          for (let u = a + 3; u < b; u += 7.4)
            heap(Q.sub(u, v1 + 1.7), 1.5, 0.7, COL.earth, u + j)
        })
      }
      const [a, b] = span(q, Math.max(cast, dug), 1)
      clutter(S, () => cords(Q, [a, (v0 + v1) / 2], [b, (v0 + v1) / 2]))
    }
  }
  ashlar(
    S,
    [-w / 2 - 1.3, w / 2 + 1.3, -l / 2 - 1.3, -l / 2 + 0.4],
    0,
    0.35,
    0.5,
    SITE.core,
  )
}

const box = (a: number, b: number, c: number, e: number): Pt[] => [
  [a, c],
  [b, c],
  [b, e],
  [a, e],
]

/** The yard: its court in the years the lanes are down, and the strip along its flanks. */
function yard(S: Site, d: Saepta, w: number, l: number, face: THREE.Color, i: number) {
  const inner = w / 2 - d.depth
  const high = porticoWall(d.h, d.depth)
  const front = -l / 2 + [0.44, 0.5, 0.62, 0.9][i] * l
  if (!i) {
    // Off the court while it is wanted for voting: beyond the flanks, by the last footings.
    for (const e of [-1, 1]) {
      const u = e * (w / 2 + 9)
      pit(S.sub(u, front - 40, Math.PI / 2))
      for (let k = 0; k < 3; k++) {
        heap(
          S.sub(u + e, front - 24 + k * 7),
          2.8,
          1.5,
          k % 2 ? COL.rubble : COL.pozzolana,
          k,
        )
        stack(S.sub(u, front + 4 + k * 5, k * 0.1), TUFA, 3, 2, k + e)
      }
      cart(S.sub(u - e * 2, front + 24, 0.2 * e), false, 3 + e)
      shed(S.sub(u + e, front - 56, Math.PI / 2))
    }
    return
  }
  // Stone by the work's edge along either walk, tufa for the walls and drums for the columns.
  for (const e of [-1, 1]) {
    const u = e * (inner - 6)
    for (let k = 0; k < [0, 7, 5, 1][i]; k++) {
      const v = front - 34 + k * 9
      stack(S.sub(u, v, 0.05 * k), TUFA, 3, k % 3 === 2 ? 1 : 2, k + e * 3 + i)
      if (k % 2) cubes(S.sub(u - e * 5, v + 3, k), k + i)
    }
    if (i < 3)
      for (let k = 0; k < 8; k++) {
        const Q = S.sub(
          u - e * (6 + (k % 2) * 2),
          front + 10 - Math.floor(k / 2) * 2.6,
          0.2 * k,
        )
        if (k % 3) drumDown(Q, 0.48, 1.3, face)
        else Q.drum(0, 0, 0.48, 0.46, 0, 1.3, 12, face)
      }
    // Poles up the walls' outer face where the gangs are at work, and a crane over them.
    if (i < 3) {
      const [a, b] = [front - 44, front + 26]
      const x = e * (w / 2 + 2.1)
      scaffold(
        S,
        [{ a: [x, a], b: [x, b], inward: [-e, 0], reach: 1.2 }],
        0,
        i === 1 ? high * 0.5 : high + 1,
      )
    }
    const v = front - (i === 1 ? 70 : 8)
    if (i < 3)
      hoist(
        S,
        {
          foot: [e * (inner - 3.4), v],
          spread: [0, 1],
          head: [e * (w / 2 - d.depth + 1), v, d.h + 5],
        },
        face,
        0,
        3.4,
        0.3,
      )
  }
  // Lime, sand and rubble in the middle, sheds, timbers for the roofs, carts coming in.
  for (let k = 0; k < [0, 3, 2, 0][i]; k++) pit(S.sub(-18, front - 20 - k * 9))
  for (let k = 0; k < [0, 5, 3, 0][i]; k++)
    heap(
      S.sub(-3 + (k % 2) * 7, front - 18 - k * 5.4),
      3 - (k % 3) * 0.4,
      1.6,
      k % 2 ? COL.rubble : COL.pozzolana,
      k + 2,
    )
  for (let k = 0; k < [0, 2, 9, 6][i]; k++)
    timbers(S.sub(14 + (k % 3) * 5, front - 6 - Math.floor(k / 3) * 11, 0.04 * k), 9, k)
  for (let k = 0; k < [0, 2, 2, 1][i]; k++) shed(S.sub(-16 + k * 12, front + 12, 0.1 * k))
  for (let k = 0; k < [0, 5, 4, 2][i]; k++)
    cart(S.sub(4 - (k % 2) * 5, l / 2 - 30 - k * 19, k % 2 ? 0.1 : 3.2), false, k)
  if (i > 1)
    // Roof tiles off the carts, stood on edge in rows.
    for (let k = 0; k < 6; k++) {
      const Q = S.sub(24 - (k % 2) * 4, front - 44 - Math.floor(k / 2) * 3)
      Q.box(-1.4, 1.4, -0.5, 0.5, 0, 0.75, C.roof)
    }
  if (i === 3) {
    // The north hall still to be roofed: poles before it, and a crane by the gate.
    const v = l / 2 - d.depth - 1.4
    scaffold(S, [{ a: [-40, v], b: [-8, v], inward: [0, 1], reach: 1.2 }], 0, d.h + 2.4)
    hoist(
      S,
      { foot: [22, v - 4], spread: [1, 0], head: [22, v + 3, d.h + 6] },
      SITE.timber,
      0,
      3.6,
      0.2,
    )
  }
}

// --- Agrippa's marble and pictures ------------------------------------------------------------

const [GIALLO, PORPHYRY, PAVONAZZETTO] = ['#D3AC62', '#7C4A44', '#D3C6CB'].map(
  (c) => new THREE.Color(c),
)
const [SKY, SEA, LAND, SAIL, HULL] = [
  '#A9BDBE',
  '#54787F',
  '#9C8B5E',
  '#E2D3B0',
  '#5E4231',
].map((c) => new THREE.Color(c))
/** One bay of the wall's facing: a tablet of marble, or every other one a picture. */
const BAY = 7.6

/** The walks' back walls faced from one end as far as `share`, west, east and north. */
function facings(
  F: Frame,
  d: Saepta,
  w: number,
  l: number,
  share: [number, number, number],
  argonauts: boolean,
) {
  const walks: [Frame, number, number][] = [
    [F.sub(-w / 2, 0, Math.PI / 2), l - 6, 0],
    [F.sub(w / 2, 0, -Math.PI / 2), l - 6, 0],
    [F.sub(0, l / 2, Math.PI), w - 6, (d.gate?.w ?? 0) / 2 + 1],
  ]
  for (const [k, [S, len, way]] of walks.entries()) {
    const n = Math.floor(len / BAY)
    for (let j = 0; j < Math.round(n * share[k]); j++) {
      const u = -len / 2 + (j + 0.5) * (len / n)
      if (Math.abs(u) < way + BAY / 2) continue
      bay(S, u, len / n / 2, d.h, j, k === 0 && argonauts)
    }
  }
}

function bay(S: Frame, u: number, half: number, h: number, j: number, sea: boolean) {
  const m = PART.statue
  S.box(u - half, u + half, 0, 0.08, 0.4, 1.5, PAVONAZZETTO)
  S.box(u - half, u + half, 0, 0.14, 1.5, 1.68, m)
  S.box(u - half, u + half, 0, 0.14, h - 1.3, h - 1.1, m)
  S.box(u - half, u - half + 0.55, 0, 0.13, 1.68, h - 1.3, GIALLO)
  const [a, b, z0, z1] = [u - half + 0.95, u + half - 0.4, 2, h - 1.6]
  S.box(a, b, 0, 0.1, z0, z1, m)
  if (j % 2) {
    // A tablet: a slab of coloured marble in a border of white.
    S.box(a + 0.3, b - 0.3, 0.1, 0.13, z0 + 0.3, z1 - 0.3, j % 4 === 1 ? PORPHYRY : GIALLO)
    return
  }
  const face = (p: Pt[], col: THREE.Color) => {
    const q = p.map(([x, z]) => [x, 0.12, z])
    if (q.length === 3) S.tri(q[0], q[1], q[2], col)
    else S.quad(q[0], q[1], q[2], q[3], col)
  }
  const [x0, x1, y0, y1] = [a + 0.22, b - 0.22, z0 + 0.22, z1 - 0.22]
  const line = y0 + (y1 - y0) * 0.42
  face(
    [
      [x0, line],
      [x1, line],
      [x1, y1],
      [x0, y1],
    ],
    SKY,
  )
  face(
    [
      [x0, y0],
      [x1, y0],
      [x1, line],
      [x0, line],
    ],
    sea ? SEA : LAND,
  )
  const at = (f: number, g: number): Pt => [x0 + (x1 - x0) * f, y0 + (y1 - y0) * g]
  const over = (p: Pt[], col: THREE.Color) => {
    const q = p.map(([f, g]) => {
      const [x, z] = at(f, g)
      return [x, 0.135, z]
    })
    if (q.length === 3) S.tri(q[0], q[1], q[2], col)
    else S.quad(q[0], q[1], q[2], q[3], col)
  }
  if (sea) {
    // The Argo under sail, off a headland.
    over(
      [
        [0.78, 0.42],
        [1, 0.42],
        [1, 0.72],
      ],
      LAND,
    )
    over(
      [
        [0.2, 0.3],
        [0.62, 0.3],
        [0.72, 0.44],
        [0.12, 0.44],
      ],
      HULL,
    )
    over(
      [
        [0.26, 0.5],
        [0.56, 0.5],
        [0.59, 0.86],
        [0.23, 0.86],
      ],
      SAIL,
    )
  } else {
    over(
      [
        [0, 0.42],
        [0.45, 0.42],
        [0.16, 0.74],
      ],
      HULL,
    )
    for (const f of [0.52, 0.66, 0.82]) {
      over(
        [
          [f - 0.035, 0.16],
          [f + 0.035, 0.16],
          [f + 0.045, 0.52],
          [f - 0.045, 0.52],
        ],
        f > 0.6 && f < 0.7 ? PORPHYRY : SAIL,
      )
      over(
        [
          [f - 0.025, 0.53],
          [f + 0.025, 0.53],
          [f + 0.02, 0.62],
          [f - 0.02, 0.62],
        ],
        HULL,
      )
    }
  }
}

export function adorned(
  F: Frame,
  d: Saepta & { adorned?: { argonauts?: boolean } },
  w: number,
  l: number,
) {
  facings(F, d, w, l, [1, 1, 1], !!d.adorned?.argonauts)
  // The two groups, on bases either side of the way in.
  const m = PART.statue
  for (const s of [-1, 1]) {
    const S = F.sub(s * 15, l / 2 - d.depth - 9, 0)
    S.box(-1.9, 1.9, -1.5, 1.5, -0.3, 1.5, C.travertine)
    S.box(-2.05, 2.05, -1.65, 1.65, 1.3, 1.55, m)
    if (s < 0) {
      // Olympus seated, the young Pan standing at his knee.
      seated(S, -0.5, -0.2, 1.55, 1.9, m, 'hercules')
      athlete(S, 0.85, 0.1, 1.55, 1.75, m, 1)
    } else {
      // Chiron, a man to the waist on a horse's body, and the boy Achilles before him.
      const Q = S.sub(-0.5, -0.1, Math.PI / 2)
      horse(Q, 1.55, 1.35, m, 'standing', false, false)
      god(Q, 0, 0.55, 1.55, 2.5, m, 'apollo')
      athlete(S, 1.3, 0.3, 1.55, 1.5, m, 0)
    }
  }
}

/** The two years before the dedication: slabs brought in and set along the walks, under trestles. */
export function saeptaAdorning(F: Frame, d: Saepta, w: number, l: number) {
  yearly(F, 2, (S, i) => {
    facings(S, d, w, l, i ? [0.85, 0.7, 0.4] : [0.4, 0.25, 0], false)
    clutter(S, () => {
      const inner = w / 2 - d.depth
      for (const e of [-1, 1]) {
        const f = -l / 2 + l * (i ? 0.75 : 0.35)
        for (let k = 0; k < 5; k++) {
          stack(
            S.sub(e * (inner - 4), f + k * 6, 0.07 * k),
            k % 2 ? PORPHYRY : PART.statue,
            4,
            1,
            k + i,
          )
          // Thin slabs leaning on a trestle, sawn and waiting.
          const Q = S.sub(e * (inner - 9), f + 2 + k * 6, 0.1 * k)
          for (let j = 0; j < 4; j++)
            Q.box(
              -1.1,
              1.1,
              j * 0.22 - 0.4,
              j * 0.22 - 0.3,
              0,
              1.5 - j * 0.05,
              j % 2 ? GIALLO : PAVONAZZETTO,
            )
        }
        cart(S.sub(e * (inner - 14), f + 8, 0.2 * e), true, k0(e, i))
        const x = e * (w / 2 - 1.8)
        scaffold(
          S,
          [{ a: [x, f - 12], b: [x, f + 24], inward: [e, 0], reach: 1.2 }],
          0,
          d.h - 1,
        )
      }
      shed(S.sub(-8, l / 2 - 34, 0.1))
      timbers(S.sub(10, l / 2 - 36, 0.3), 7, i)
    })
  })
}

const k0 = (e: number, i: number) => e + 2 * i + 2
