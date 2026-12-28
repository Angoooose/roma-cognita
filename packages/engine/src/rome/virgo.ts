/**
 * The Aqua Virgo's arches across the Campus Martius, the works that raised them, 22 to 20 BCE,
 * and the tank they ended at. The water first ran on 9 June 19 (Frontinus 1.10); when the
 * arches were begun is not recorded, and three years are a guess.
 *
 * They follow the fifteen Augustan arches under the Rinascente (Amadasi 2022, pp. 190–191):
 * round arches of tawny tufa (`tufo lionato`) in rusticated blocks on piers of about 4 m; a
 * course of travertine slabs 25 cm thick under the channel; its walls faced in small tufa
 * blocks set as a net, with a thin course of tufa 1.65 m up where the vault springs; and over
 * that, blocks of travertine through the walls every 4.5 m to tie them. The travertine
 * keystones and imposts are the Palazzo Sciarra's and the Via del Nazareno's (Ashby 1935,
 * pp. 176–177), which may be Claudius's.
 *
 * Guessed: the headwall at the hill, the channel's low ridged cover, the piers' footings, the travertine front of the
 * wide arch over the Via Lata, that the work went from the hill towards the Saepta, the timber
 * frames under the arches, and the tank, of which "we cannot point to remains" (Ashby 1935,
 * p. 182).
 */
import * as THREE from 'three/webgpu'
import { type Aqueduct, type ArcadeSize, type Builder, C, RAW, STONE } from './builder.ts'
import { Frame, PART } from './architecture.ts'
import { cart } from './harbour.ts'
import { centering, hoist, lag, scaffold } from './works.ts'
import { as, ashlar, clutter, COL, heap, pit, run, stack, up } from './stuffs.ts'

/** The share of its piers up to their arches, and of its arches closed, in each year. */
const YEAR = { piers: [0.34, 0.72, 1], arches: [0.16, 0.55, 0.93] }

const TUFA = new THREE.Color('#BBA184')
/** Its voussoirs, by turns, so that each shows. */
const WEDGE = [new THREE.Color('#C6AE90'), new THREE.Color('#AF9476')]
const NET = new THREE.Color('#C9B596')
const COVER = new THREE.Color('#CDBFA8')
const TRAVERTINE = STONE.travertine.face

/** Metres: a course of its blocks; the ring of an arch; the slabs under the channel, and how far they stand out. */
const COURSE = 0.6
const RING = 0.65
const SLAB = { h: 0.25, out: 0.16 }
/** An impost: how deep, and how far it stands out. */
const IMPOST = { h: 0.32, out: 0.15 }
/** A pier's footing: how far it shows over its ground, and how far it stands out. */
const FOOT = { h: 0.45, out: 0.22 }
/** The channel: half its width outside, where its vault springs, and how far apart its ties are. */
const CHANNEL = { half: 1.35, springs: 1.65, ties: 4.5 }
/** How wide an arch must span to have a travertine front: only the one over the Via Lata does. */
const GRAND_M = 8.8

/** A stretch between two stations, and its neighbours in the line, if it has them. */
interface Bay {
  p: number[]
  q: number[]
  arcade: boolean
  /** How far its ends run on for each metre left of the line, so that it meets its neighbours in a mitre. */
  mitre: [number, number]
  /** Metres from the line's start. */
  from: number
}

const along = (p: number[], q: number[]) => {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
  return { L, u: [(q[0] - p[0]) / L, (q[1] - p[1]) / L] }
}

/** Its bays from the hill down, on arches or on a solid wall. */
function bays(aq: Aqueduct): Bay[] {
  const all = aq.runs.flatMap((r) =>
    r.kind === 'shafts'
      ? []
      : r.pts.slice(1).map((q, i) => ({ p: r.pts[i], q, arcade: r.kind === 'arcade' })),
  )
  const dirs = all.map(({ p, q }) => along(p, q))
  const mitre = (own: number[], other?: number[]) => {
    if (!other) return 0
    const bis = [own[0] + other[0], own[1] + other[1]]
    const d = own[0] * bis[0] + own[1] * bis[1]
    return d > 0.2 ? -(-own[1] * bis[0] + own[0] * bis[1]) / d : 0
  }
  let from = 0
  return all.map((b, i) => {
    const bay = {
      ...b,
      mitre: [mitre(dirs[i].u, dirs[i - 1]?.u), mitre(dirs[i].u, dirs[i + 1]?.u)] as [
        number,
        number,
      ],
      from,
    }
    from += dirs[i].L
    return bay
  })
}

/** A frame at `p` with its u along `u` and its v to the left of it. */
const frame = (b: Builder, p: number[], u: number[], base: number) =>
  new Frame(b, p[0], p[1], Math.atan2(-u[1], u[0]), base)

/** How high over its pier's ground an arch of `span` springs. */
const springs = (p: number[], d: ArcadeSize, span: number) =>
  Math.max(0.6, p[3] - p[2] - d.band - span / 2)

/** The pier at `p`, turned halfway between the bays either side, up to `top` over its ground. */
function pier(b: Builder, p: number[], u: number[], d: ArcadeSize, top: number) {
  const F = frame(b, p, u, p[2])
  const [h, w] = [d.pier / 2, d.width / 2]
  const o = FOOT.out
  ashlar(F, [-h - o, h + o, -w - o, w + o], -3, FOOT.h, COURSE, TUFA)
  ashlar(F, [-h, h, -w, w], FOOT.h, top, COURSE, TUFA)
}

/** The masonry of a bay over its piers, or its solid wall, up to the slabs its channel lies on. */
function masonry(b: Builder, bay: Bay, d: ArcadeSize, feet: [number, number]) {
  const { p, q, mitre } = bay
  const { L, u } = along(p, q)
  const base = Math.min(p[2], q[2])
  const F = frame(b, p, u, base)
  const w = d.width / 2
  const deck = (s: number) => p[3] + ((q[3] - p[3]) * s) / L - base
  const top = (s: number) => deck(s) - SLAB.h
  const at = (s: number, v: number, z: number) => [
    s + (s === 0 ? mitre[0] * v : s === L ? mitre[1] * v : 0),
    v,
    z,
  ]
  // A face in its courses, which run on from bay to bay.
  const stone = (s: number, v: number, z: number) => [
    ...at(s, v, z),
    run(bay.from + s, COURSE),
    up(z, COURSE),
    0,
  ]
  const face = (v: number, a: number, b: number, za: number[], zb: number[]) =>
    F.skinQuad(
      stone(a, v, za[0]),
      stone(b, v, zb[0]),
      stone(b, v, zb[1]),
      stone(a, v, za[1]),
      TUFA,
    )
  if (!bay.arcade) {
    as(F, RAW.ashlar, () => {
      for (const v of [-w, w]) {
        if (Math.min(top(0), top(L)) > 0) face(v, 0, L, [0, top(0)], [0, top(L)])
        face(v, 0, L, [-3, Math.min(0, top(0))], [-3, Math.min(0, top(L))])
      }
    })
  } else {
    const [s0, s1] = [d.pier / 2, L - d.pier / 2]
    const r = (s1 - s0) / 2
    const grand = 2 * r > GRAND_M
    const crown = Math.min(deck(s0), deck(s1)) - d.band
    const spring = Math.max(0.4, crown - r)
    const rise = crown - spring
    // Wedges about as wide as those of the arches found, an odd number for the keystone.
    const N = Math.max(5, Math.round((Math.PI * r) / 0.9)) | 1
    const arc = (more: number) =>
      Array.from({ length: N + 1 }, (_, k) => {
        const a = Math.PI * (1 - k / N)
        return [
          (s0 + s1) / 2 + Math.cos(a) * (r + more),
          spring + Math.sin(a) * (rise + more),
        ]
      })
    const [inner, outer] = [arc(0), arc(RING)]
    as(F, RAW.ashlar, () => {
      for (const v of [-w, w]) {
        for (let k = 0; k < N; k++) {
          const [P, Q] = [outer[k], outer[k + 1]]
          face(v, P[0], Q[0], [P[1], top(P[0])], [Q[1], top(Q[0])])
        }
        // Over the halves of its piers, from where each stops.
        for (const [a, b, foot] of [
          [0, s0, feet[0] + p[2] - base],
          [s1, L, feet[1] + q[2] - base],
        ])
          if (spring > foot + 0.01) face(v, a, b, [foot, spring], [foot, spring])
        face(v, 0, outer[0][0], [spring, top(0)], [spring, top(outer[0][0])])
        face(v, outer[N][0], L, [spring, top(outer[N][0])], [spring, top(L)])
      }
      for (const [s, foot] of [
        [s0, feet[0] + p[2] - base],
        [s1, feet[1] + q[2] - base],
      ])
        if (spring > foot + 0.01)
          F.skinQuad(
            [s, -w, foot, run(0, COURSE), up(foot, COURSE), 0],
            [s, w, foot, run(d.width, COURSE), up(foot, COURSE), 0],
            [s, w, spring, run(d.width, COURSE), up(spring, COURSE), 0],
            [s, -w, spring, run(0, COURSE), up(spring, COURSE), 0],
            TUFA,
          )
    })
    for (let k = 0; k < N; k++) {
      const [a, c, A, D] = [inner[k], inner[k + 1], outer[k], outer[k + 1]]
      const col = grand
        ? k % 2
          ? TRAVERTINE
          : STONE.travertine.shade
        : WEDGE[k % 2 ? 1 : 0]
      for (const side of [-1, 1]) {
        const v = side * (w + 0.05)
        F.quad([a[0], v, a[1]], [c[0], v, c[1]], [D[0], v, D[1]], [A[0], v, A[1]], col)
      }
      // Its underside, in the shade of the vault.
      F.quad(
        [a[0], -w - 0.05, a[1]],
        [c[0], -w - 0.05, c[1]],
        [c[0], w + 0.05, c[1]],
        [a[0], w + 0.05, a[1]],
        C.aqueductShade,
      )
    }
    // Where the arch springs, a travertine impost round the pier; at its head, the keystone.
    const z = spring - IMPOST.h
    const o = IMPOST.out
    F.box(-0.02, s0 + o, -w - o, w + o, z, spring, TRAVERTINE, TRAVERTINE, true)
    F.box(s1 - o, L + 0.02, -w - o, w + o, z, spring, TRAVERTINE, TRAVERTINE, true)
    const m = (s0 + s1) / 2
    const k = grand ? 0.4 : 0.24
    for (const side of [-1, 1]) {
      const [v0, v1] = [side * (w - 0.1), side * (w + 0.2)]
      F.box(
        m - k,
        m + k,
        Math.min(v0, v1),
        Math.max(v0, v1),
        crown - 0.06,
        crown + RING + 0.12,
        TRAVERTINE,
        TRAVERTINE,
        true,
      )
    }
  }
  // The slabs of travertine its channel lies on, standing out either side.
  const e = w + SLAB.out
  for (const v of [-e, e])
    F.quad(
      at(0, v, top(0)),
      at(L, v, top(L)),
      at(L, v, deck(L)),
      at(0, v, deck(0)),
      TRAVERTINE,
    )
  F.quad(
    at(0, -e, deck(0)),
    at(L, -e, deck(L)),
    at(L, e, deck(L)),
    at(0, e, deck(0)),
    TRAVERTINE,
  )
  for (const [a, c] of [
    [-e, -w],
    [w, e],
  ])
    F.quad(
      at(0, a, top(0)),
      at(L, a, top(L)),
      at(L, c, top(L)),
      at(0, c, top(0)),
      TRAVERTINE,
    )
}

/** The channel over a bay, `h` high to its eaves. */
function channel(b: Builder, bay: Bay, h: number) {
  const { p, q, mitre } = bay
  const { L, u } = along(p, q)
  const base = Math.min(p[2], q[2])
  const F = frame(b, p, u, base)
  const at = (end: 0 | 1, v: number, z: number) => [
    end * L + mitre[end] * v,
    v,
    (end ? q : p)[3] - base + z,
  ]
  const strip = (v0: number, z0: number, v1: number, z1: number, col: THREE.Color) =>
    F.quad(at(0, v0, z0), at(1, v0, z0), at(1, v1, z1), at(0, v1, z1), col)
  const w = CHANNEL.half
  for (const side of [-1, 1]) {
    const v = side * w
    as(F, RAW.reticulate, () => {
      const net = (end: 0 | 1, z: number) => [...at(end, v, z), bay.from + end * L, z, 0]
      F.skinQuad(net(0, 0), net(1, 0), net(1, h), net(0, h), NET)
    })
    // The thin course where the vault springs.
    const [z, o] = [CHANNEL.springs, side * (w + 0.07)]
    strip(o, z, o, z + 0.12, TUFA)
    strip(v, z + 0.12, o, z + 0.12, TUFA)
    // Its cover, running out a little over the walls and falling to either side.
    const out = side * (w + 0.18)
    strip(v, h, out, h, COVER)
    strip(out, h, out, h + 0.14, COVER)
    strip(out, h + 0.14, 0, h + 0.42, COVER)
  }
  // The ends of the travertine blocks that tie its walls.
  const [T, z] = [CHANNEL.ties, CHANNEL.springs + 0.17]
  for (let s = Math.ceil(bay.from / T) * T - bay.from; s < L; s += T) {
    if (s < 0.4 || s > L - 0.4) continue
    const g = p[3] + ((q[3] - p[3]) * s) / L - base + z
    F.box(s - 0.26, s + 0.26, -w - 0.09, w + 0.09, g, g + 0.36, TRAVERTINE)
  }
}

/** How its arches spring from each pier: the lower of the two beside it, over the pier's ground. */
function heads(all: Bay[], d: ArcadeSize) {
  const own = (bay: Bay | undefined, at: number[]) =>
    bay?.arcade ? springs(at, d, along(bay.p, bay.q).L - d.pier) : Infinity
  return all.map((bay, i): [number, number] => [
    Math.min(own(bay, bay.p), own(all[i - 1], bay.p)),
    Math.min(own(bay, bay.q), own(all[i + 1], bay.q)),
  ])
}

/** Which way the pier at a bay's start faces: halfway between it and the one before. */
function facing(all: Bay[], i: number) {
  const own = along(all[i].p, all[i].q).u
  const before = all[i - 1] ? along(all[i - 1].p, all[i - 1].q).u : own
  const l = Math.hypot(own[0] + before[0], own[1] + before[1]) || 1
  return [(own[0] + before[0]) / l, (own[1] + before[1]) / l]
}

/** The headwall it comes out of the hill through, over the mouth of its tunnel. */
function mouth(b: Builder, bay: Bay, d: ArcadeSize, h: number) {
  const F = frame(b, bay.p, along(bay.p, bay.q).u, bay.p[2])
  const [w, top] = [d.width / 2 + 0.7, bay.p[3] - bay.p[2] + h + 0.75]
  ashlar(F, [-0.6, 0.6, -w, w], -4, top, COURSE, TUFA)
  F.box(-0.75, 0.75, -w - 0.15, w + 0.15, top, top + 0.25, TRAVERTINE, TRAVERTINE, true)
}

/** The whole of it, finished. */
export function virgo(b: Builder, aq: Aqueduct) {
  const all = bays(aq)
  const d = aq.size
  const feet = heads(all, d)
  mouth(b, all[0], d, aq.channels[0].h)
  for (const [i, bay] of all.entries()) {
    if (bay.arcade) pier(b, bay.p, facing(all, i), d, feet[i][0])
    if (bay.arcade && !all[i + 1]?.arcade)
      pier(b, bay.q, along(bay.p, bay.q).u, d, feet[i][1])
    masonry(b, bay, d, feet[i])
    channel(b, bay, aq.channels[0].h)
  }
}

export function virgoWorks(b: Builder, aq: Aqueduct, [first, last]: [number, number]) {
  const all = bays(aq)
  const d = aq.size
  const feet = heads(all, d)
  for (let y = first; y <= last; y++) {
    b.dates = [y, y, 1, 0]
    const i = Math.max(0, YEAR.piers.length - 1 - (last - y))
    const [closed, raised] = [YEAR.arches[i] * all.length, YEAR.piers[i] * all.length]
    for (const [k, bay] of all.entries()) {
      const { p, q } = bay
      const { L, u } = along(p, q)
      const high = p[3] - p[2]
      const spring = feet[k][0]
      // A frame with its u along the line, at the pier.
      const F = frame(b, p, u, p[2])
      const w = d.width / 2
      if (k <= closed) {
        if (bay.arcade) pier(b, p, facing(all, k), d, spring)
        masonry(b, bay, d, feet[k])
        // The channel follows a little behind the arches.
        if (k < closed - 5) channel(b, bay, aq.channels[0]?.h ?? 2.2)
      } else if (!bay.arcade) {
        ashlar(F, [0, L, -w, w], -3, Math.max(0.3, high * 0.4), COURSE, TUFA)
      } else if (k <= raised) {
        pier(b, p, facing(all, k), d, spring)
        // The next few arches stand on their frames.
        if (k < closed + 5)
          centering(
            F,
            d.pier / 2,
            L - d.pier / 2,
            -w,
            d.width,
            Math.max(spring, high - d.band - (L - d.pier) / 2),
            high - d.band,
          )
      } else if (k < raised + 8) {
        const z = Math.max(0.5, spring * (1 - (k - raised) / 9) * (0.7 + lag(k) * 0.3))
        ashlar(F, [-d.pier / 2, d.pier / 2, -w, w], 0, z, COURSE, TUFA)
      } else if (k < raised + 22) {
        F.box(-d.pier / 2 - 0.3, d.pier / 2 + 0.3, -w - 0.3, w + 0.3, 0, 0.12, COL.pit)
      }
    }
    // The yard goes with the work: poles, a crane, stone and lime beside the next arches.
    const at = Math.min(all.length - 1, Math.round(closed + 2))
    const { p, q } = all[at]
    const F = frame(b, p, along(p, q).u, p[2])
    const high = p[3] - p[2]
    clutter(F, () => {
      for (const s of [-1, 1])
        scaffold(
          F,
          [{ a: [-14, s * 3.3], b: [14, s * 3.3], inward: [0, -s], reach: 1.4 }],
          0,
          high + 0.8,
        )
      hoist(F, { foot: [8, 8], spread: [1, 0], head: [8, 1, high + 4] }, TUFA, 0, 3, 0.3)
      for (let k = 0; k < 4; k++)
        stack(F.sub(-12 + k * 6, 7, 0.1 * k), k % 2 ? TUFA : TRAVERTINE, 3, 2, k + y)
      heap(F.sub(22, 6.4), 2.2, 1.2, COL.pozzolana, 1)
      pit(F.sub(29, 7))
      cart(F.sub(16, 7, 1.4), true, 2)
    })
  }
}

/**
 * The tank at its end, where the water was shared out, on a guess: a block of the arches' own
 * masonry as high as they carry the channel, blind arches in its sides; on it the chamber the
 * channel ran into, faced as the channel is, under a plastered vault as cisterns had; and at
 * its foot, troughs filled by spouts.
 */
export function castellum(b: Builder, aq: Aqueduct) {
  const last = aq.runs[aq.runs.length - 1]
  const [p, q] = last.pts.slice(-2)
  const F = frame(b, q, along(p, q).u, q[2])
  const deck = q[3] - q[2]
  const [u0, u1, w] = [-1.3, 8.7, 4.4]
  const o = 0.25
  ashlar(F, [u0 - o, u1 + o, -w - o, w + o], -4, 0.7, COURSE, TUFA)
  ashlar(F, [u0, u1, -w, w], 0.7, deck - SLAB.h, COURSE, TUFA)
  // Travertine at its corners, a course in two standing longer.
  for (let z = 0.7, k = 0; z < deck - SLAB.h - 0.1; z += COURSE, k++) {
    const [c, z1] = [k % 2 ? 0.95 : 0.6, Math.min(z + COURSE, deck - SLAB.h)]
    for (const [u, su] of [
      [u0, 1],
      [u1, -1],
    ])
      for (const s of [-1, 1]) {
        const [a, e] = [u - su * 0.05, u + su * c]
        const [f, g] = [s * (w + 0.05), s * (w + 0.35 - c)]
        F.box(
          Math.min(a, e),
          Math.max(a, e),
          Math.min(f, g),
          Math.max(f, g),
          z,
          z1,
          TRAVERTINE,
        )
      }
  }
  F.box(
    u0 - 0.2,
    u1 + 0.2,
    -w - 0.2,
    w + 0.2,
    deck - SLAB.h,
    deck,
    TRAVERTINE,
    TRAVERTINE,
    true,
  )
  // The chamber, set back from the edge.
  const [a0, a1, v] = [u0 + 0.7, u1 - 0.7, w - 0.7]
  const eaves = deck + 2.6
  as(F, RAW.reticulate, () => {
    const side = (x: number[], y: number[], l: number) =>
      F.skinQuad(
        [...x, deck, 0, 0, 0],
        [...y, deck, l, 0, 0],
        [...y, eaves, l, eaves - deck, 0],
        [...x, eaves, 0, eaves - deck, 0],
        NET,
      )
    for (const s of [-v, v]) side([a0, s], [a1, s], a1 - a0)
    for (const s of [a0, a1]) side([s, -v], [s, v], 2 * v)
  })
  F.box(
    a0 - 0.18,
    a1 + 0.18,
    -v - 0.18,
    v + 0.18,
    eaves - 0.25,
    eaves,
    TRAVERTINE,
    TRAVERTINE,
    true,
  )
  // Its vault, along the channel's line, closed at each end.
  const [N, rise] = [10, 1.5]
  const arc = Array.from({ length: N + 1 }, (_, k) => {
    const a = (Math.PI * k) / N
    return [-Math.cos(a) * v, eaves + Math.sin(a) * rise]
  })
  for (let k = 0; k < N; k++) {
    const [[v0, z0], [v1, z1]] = [arc[k], arc[k + 1]]
    F.quad([a0, v0, z0], [a1, v0, z0], [a1, v1, z1], [a0, v1, z1], COVER)
    for (const s of [a0, a1]) F.tri([s, v0, z0], [s, v1, z1], [s, 0, eaves], NET)
  }
  // Its door, up at the chamber's floor inside, opens at the foot of the stair within.
  F.sub(u1, 0, Math.PI / 2).door(0, 0, 1.3, 0.05, 2.5, TRAVERTINE)
  for (const s of [-1, 1]) {
    const box = (
      a: number,
      e: number,
      f: number,
      g: number,
      z0: number,
      z1: number,
      col: THREE.Color,
    ) => F.box(a, e, Math.min(s * f, s * g), Math.max(s * f, s * g), z0, z1, col)
    // A trough of slabs, its water a hand below the rim, under two spouts.
    const [t0, t1, near, far] = [1.2, 6.2, w + o, w + 2]
    box(t0, t1, far - 0.2, far, -0.6, 0.85, TRAVERTINE)
    box(t0, t0 + 0.2, near, far, -0.6, 0.85, TRAVERTINE)
    box(t1 - 0.2, t1, near, far, -0.6, 0.85, TRAVERTINE)
    box(t0 + 0.2, t1 - 0.2, near, far - 0.2, -0.6, 0.66, PART.water)
    box(t0 - 0.5, t1 + 0.5, near, far + 0.9, -0.6, 0.1, PART.basalt)
    for (const u of [2.5, 4.9])
      box(u - 0.09, u + 0.09, w, w + 0.75, 1.25, 1.43, PART.bronze)
  }
}
