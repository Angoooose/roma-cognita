/**
 * Rome's bridges being built: the Fabrician in 62 BCE, and its repair in 21; the Cestian in
 * 46; Agrippa's from 22; and the old bridge of piles going up again after 60, 32 and 23. No
 * ancient writer describes the building of any of them, so each is drawn at one moment of
 * each year.
 *
 * What is known of how they were built:
 * - A pier was founded inside a dam: "a cofferdam with double sides, composed of charred
 *   stakes fastened together with ties", clay packed between them, and "water-screws, wheels,
 *   and drums" to empty it (Vitruvius 5.12.5). In soft ground its bottom was "staked with
 *   piles" (5.12.6). He writes of harbour walls; no trace of a dam is known at these bridges.
 * - The arches were turned on timber frames sprung from pier to pier: the stones that carried
 *   the frame still stand out from the foot of the pier under the Cestian bridge's middle
 *   arch, "presenti anche nel ponte più antico" (Camardo and Rossetto, Ponte Cestio).
 * - The Fabrician bridge has a core of concrete, wholly cased in big blocks, travertine
 *   outside and grey Gabine stone in its piers and under its arches (the same).
 * - The bridge of piles was timber without metal (Dionysius 3.45), on footings of masonry
 *   (Lanciani 1897, p. 16), and carried away three times by storm or flood (Dio 37.58.3,
 *   50.8.3, 53.33.5).
 *
 * Guessed: how far each had got, in what order; the dams' plan and height; the shape of the
 * timber frames; the cranes, boats, raft and yards; and all of the Cestian bridge's own form.
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { type Bridge, deckOf, floodOf, risen, timberBridge } from './bridge.ts'
import { cart, lighter, timbers } from './harbour.ts'
import type { Design } from './monuments.ts'
import { beam, hoist, lag, SITE_COLOURS as SITE } from './works.ts'
import {
  block,
  clutter,
  COL,
  coursed,
  flat,
  heap,
  pit,
  shed,
  Site,
  stack,
  upright,
  yearly,
} from './worksite.ts'

/** Metres: the courses of its stone; the dams' width, how far they stand off and above the water; their stakes. */
const M = { course: 0.6, dam: 1.3, off: 1.9, over: 1.5, stake: 0.3, every: 0.62 }
const STONE = {
  face: C.travertine,
  grey: C.peperino,
  clay: new THREE.Color('#8E7B62'),
  mud: new THREE.Color('#7E6D55'),
  charred: new THREE.Color('#5B4C3E'),
}

/** Builds at its own height on z0 of a bridge, whose frame is drawn out with the ground's rises. */
function plain(
  S: Frame,
  u: number,
  v: number,
  z0: number,
  turn: number,
  build: (F: Site) => void,
) {
  const was = S.b.spansGround
  S.b.spansGround = false
  build(new Site(S.sub(u, v, turn, z0)))
  S.b.spansGround = was
}

/** A convex ring, its corners in order, moved out by `d`. */
export function grown(ring: Pt[], d: number): Pt[] {
  const n = ring.length
  const area = ring.reduce((s, p, i) => {
    const q = ring[(i + 1) % n]
    return s + p[0] * q[1] - q[0] * p[1]
  }, 0)
  const way = area > 0 ? 1 : -1
  const out = (i: number): [Pt, Pt] => {
    const [p, q] = [ring[i], ring[(i + 1) % n]]
    const l = Math.hypot(q[0] - p[0], q[1] - p[1])
    const e: Pt = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]
    return [[p[0] + e[1] * d * way, p[1] - e[0] * d * way], e]
  }
  return ring.map((_, i) => {
    const [[a, e], [b, f]] = [out((i + n - 1) % n), out(i)]
    const t = ((b[0] - a[0]) * f[1] - (b[1] - a[1]) * f[0]) / (e[0] * f[1] - e[1] * f[0])
    return [a[0] + e[0] * t, a[1] + e[1] * t]
  })
}

/** Points along a closed ring, about `step` apart, those for which `keep` holds. */
function along(ring: Pt[], step: number, keep: (p: Pt) => boolean): Pt[] {
  return ring
    .flatMap((p, i) => {
      const q = ring[(i + 1) % ring.length]
      const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / step))
      return Array.from(
        { length: n },
        (_, k) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n] as Pt,
      )
    })
    .filter(keep)
}

/** A pier's plan: square to the bridge, pointed up and down the stream. */
const pierPlan = (pa: number, pb: number, w: number): Pt[] => {
  const [m, tip] = [(pa + pb) / 2, w / 2 + (pb - pa) * 0.75]
  return [
    [pa, -w / 2],
    [m, -tip],
    [pb, -w / 2],
    [pb, w / 2],
    [m, tip],
    [pa, w / 2],
  ]
}

/**
 * The dam round a pier: two rings of stakes tied to one another with clay rammed between,
 * and the ground inside laid bare. `driven` is whether the stakes there are in yet; where
 * they are not, neither is the clay.
 */
function dam(S: Frame, pier: Pt[], wl: number, seed: number, driven?: (p: Pt) => boolean) {
  const [inner, outer] = [grown(pier, M.off), grown(pier, M.off + M.dam)]
  const top = wl + M.over / 1.5
  for (const [k, ring] of [inner, outer].entries())
    for (const [i, p] of along(ring, M.every, driven ?? (() => true)).entries()) {
      const z = top + (lag(seed + i * 1.7 + k * 50) - 0.35) * 0.4
      const col = STONE.charred.clone().lerp(COL.plank[i % 3], 0.35 + lag(i + seed) * 0.4)
      beam(S, [...p, wl - 2.5], [...p, z], M.stake, col)
    }
  // The rails along each ring, and the ties across from one to the other.
  const n = pier.length
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    for (const [ring, s] of [
      [inner, -1],
      [outer, 1],
    ] as const) {
      if (driven && !(driven(ring[i]) && driven(ring[j]))) continue
      const [p, q] = [grown(ring as Pt[], s * 0.2)[i], grown(ring as Pt[], s * 0.2)[j]]
      beam(S, [...p, top - 0.3], [...q, top - 0.3], 0.17, SITE.timber)
    }
    const len = Math.hypot(outer[j][0] - outer[i][0], outer[j][1] - outer[i][1])
    const m = Math.max(1, Math.round(len / 2.6))
    for (let k = 0; k < m; k++) {
      const at = (r: Pt[]): Pt => [
        r[i][0] + ((r[j][0] - r[i][0]) * k) / m,
        r[i][1] + ((r[j][1] - r[i][1]) * k) / m,
      ]
      const [p, q] = [at(inner), at(outer)]
      if (driven && !(driven(p) && driven(q))) continue
      beam(S, [...p, top - 0.08], [...q, top - 0.08], 0.16, SITE.pole)
    }
  }
  if (driven) return
  flat(S, outer, top - 0.25, RAW.earth, STONE.clay, [inner])
  flat(S, inner, wl + 0.06, RAW.earth, STONE.mud, [pier])
}

/** A pier in its courses up to `z`, its casing round a core of concrete a little lower. */
function pierTo(
  S: Frame,
  plan: Pt[],
  wl: number,
  z: number,
  face: THREE.Color,
  seed: number,
) {
  const ring = [...plan, plan[0]]
  coursed(S, ring, wl - 3, z, M.course, face)
  const inside = grown(plan, -0.9)
  flat(S, plan, z, RAW.concrete, face, [inside])
  upright(S, [...inside, inside[0]], z - 0.4, z, RAW.concrete, face)
  flat(S, inside, z - 0.4, RAW.concrete, COL.concrete)
  // The next course begun, round from one corner as far as it has got.
  const mid = grown(plan, -0.45)
  const stones = along(mid, 1.45, () => true)
  const from = Math.floor(lag(seed) * stones.length)
  for (let k = 0; k < stones.length * 0.45; k++) {
    const [p, q] = [0, 1].map((e) => stones[(from + k + e) % stones.length])
    const l = Math.hypot(q[0] - p[0], q[1] - p[1])
    const c = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    const turn = -Math.atan2(q[1] - p[1], q[0] - p[0])
    const tone = face.clone().multiplyScalar(0.95 + lag(seed + k) * 0.08)
    S.obox(c[0], c[1], turn, l - 0.04, 0.86, z, z + M.course / 1.5, tone)
  }
}

/** The stones that carry an arch's timber frame, standing out from the pier or bank at `u`, `s` its way out. */
export function corbels(
  S: Frame,
  u: number,
  s: number,
  w: number,
  wl: number,
  col: THREE.Color,
) {
  const n = Math.max(3, Math.round(w / 1.8))
  for (let k = 0; k < n; k++) {
    const v = -w / 2 + (w * (k + 0.5)) / n
    S.box(
      Math.min(u, u + s * 0.55),
      Math.max(u, u + s * 0.55),
      v - 0.32,
      v + 0.32,
      wl + 0.35,
      wl + 0.8,
      col,
    )
  }
}

/** An arch's curve from sa to sb: the point at `t`, 0–1, `grow` metres out from its underside, `up` of it at its crown. */
const curveOf =
  (sa: number, sb: number, spring: number, rise: number) =>
  (t: number, grow = 0, up = grow): Pt => {
    const a = Math.PI * (1 - t)
    return [
      (sa + sb) / 2 + Math.cos(a) * ((sb - sa) / 2 + grow),
      spring + Math.sin(a) * (rise * (sb - sa) + up),
    ]
  }
type Curve = ReturnType<typeof curveOf>

/**
 * The timber frame a wide arch is turned on: ribs a stride apart, each a ring of timbers on a
 * beam from pier to pier that lies on the corbels, propped from it, and boards across them.
 * `boarded` is how much of it has its boards, from either end.
 */
function frame(S: Frame, curve: Curve, w: number, wl: number, boarded = 1) {
  const N = 14
  const zt = wl + 0.95
  const under = (t: number) => curve(t, -0.32)
  // Where the ring meets the beam at its foot.
  const t0 = 0.055
  const ts = Array.from({ length: N + 1 }, (_, k) => t0 + ((1 - 2 * t0) * k) / N)
  const ribs = Math.max(3, Math.round(w / 1.8))
  const [a, b] = [curve(0)[0], curve(1)[0]]
  for (let r = 0; r < ribs; r++) {
    const v = -w / 2 + (w * (r + 0.5)) / ribs
    const at = (t: number) => {
      const [u, z] = under(t)
      return [u, v, Math.max(z, zt)]
    }
    for (let k = 0; k < N; k++) beam(S, at(ts[k]), at(ts[k + 1]), 0.32, FRESH)
    beam(S, [a + 0.05, v, zt], [b - 0.05, v, zt], 0.38, FRESH)
    // Posts up from the beam to the ring, and braces between them towards the middle.
    const post = (i: number) => {
      const x = i / 3 - 1
      const u = (a + b) / 2 + (x * (b - a)) / 2
      return { foot: [u, v, zt], head: at(1 - Math.acos(x) / Math.PI) }
    }
    for (let i = 1; i < 6; i++) {
      beam(S, post(i).foot, post(i).head, 0.26, FRESH)
      if (i !== 3) beam(S, post(i).foot, post(i < 3 ? i + 1 : i - 1).head, 0.2, FRESH)
    }
  }
  // Rails tying the ribs together, and the boards.
  for (const x of [0.2, 0.4, 0.6, 0.8]) {
    const u = a + (b - a) * x
    beam(S, [u, -w / 2 - 0.3, zt + 0.3], [u, w / 2 + 0.3, zt + 0.3], 0.2, SITE.pole)
  }
  const n = 46
  for (let k = 0; k < n; k++) {
    const [p, q] = [k / n, (k + 0.86) / n].map((x) => t0 * 0.6 + (1 - 1.2 * t0) * x)
    if (Math.min(p, 1 - q) * 2 > boarded) continue
    const [e, f] = [curve(p, -0.06), curve(q, -0.06)]
    const o = 0.25 + lag(k * 3) * 0.3
    S.quad(
      [e[0], -w / 2 - o, e[1]],
      [f[0], -w / 2 - o, f[1]],
      [f[0], w / 2 + o, f[1]],
      [e[0], w / 2 + o, e[1]],
      COL.plank[k % 3],
    )
  }
}

/** Timber cut for the work, not yet weathered. */
const FRESH = PART.wood.clone().lerp(C.travertine, 0.12)

/** How deep an arch's ring of stones is where it is not known, metres. */
const RING = 0.95

/**
 * An arch's stones laid on its frame, up from both ends to `far` of the way, 1 its crown: grey
 * within, travertine at either face; those laid last are a row at a time.
 */
function voussoirs(
  S: Frame,
  curve: Curve,
  ring: number,
  w: number,
  far: number,
  seed: number,
) {
  const N = 41
  const half = (N + 1) / 2
  const across = Math.max(4, Math.round(w / 1.3))
  for (const end of [0, 1])
    for (let j = 0; j < half; j++) {
      const m = end ? N - 1 - j : j
      if (end && m === j) continue
      for (let c = 0; c < across; c++) {
        // Its rows are not all as far on as one another.
        const row = far >= 1 ? N : far * half + (lag(seed + c * 3 + end * 11) - 0.5) * 2.4
        if (j >= row) continue
        const last = j + 1 >= row
        const [v0, v1] = [-w / 2 + (w * c) / across, -w / 2 + (w * (c + 1)) / across]
        const [p, q] = [curve(m / N), curve((m + 1) / N)]
        const [op, oq] = [m, m + 1].map((k) => curve(k / N, ring, risen(ring)))
        const outer = c === 0 || c === across - 1
        const tone = 0.91 + lag(seed + m * 5 + c * 17) * 0.13
        const col = (outer ? STONE.face : STONE.grey).clone().multiplyScalar(tone)
        const at = (e: Pt, v: number) => [e[0], v, e[1]]
        S.quad(at(op, v0), at(oq, v0), at(oq, v1), at(op, v1), col)
        S.quad(at(p, v0), at(q, v0), at(q, v1), at(p, v1), STONE.grey)
        const side = (v: number) => S.quad(at(p, v), at(q, v), at(oq, v), at(op, v), col)
        if (c === 0 || last) side(v0)
        if (c === across - 1 || last) side(v1)
        if (last || far < 1) {
          const [e, o] = end ? [p, op] : [q, oq]
          S.quad(at(e, v0), at(e, v1), at(o, v1), at(o, v0), col)
        }
      }
    }
}

/**
 * The walls over an arch and its concrete filling, from u0 to u1, in level courses up to
 * `top`; `foot` is what they stand on.
 */
function filling(
  S: Frame,
  u0: number,
  u1: number,
  w: number,
  foot: (u: number) => number,
  top: (u: number) => number,
) {
  const n = Math.max(1, Math.round((u1 - u0) / 1.1))
  const thick = 0.75
  const c = M.course / 1.5
  const level = (u: number) => Math.floor(top(u) / c) * c
  for (let i = 0; i < n; i++) {
    const [a, b] = [u0 + ((u1 - u0) * i) / n, u0 + ((u1 - u0) * (i + 1)) / n]
    const z = level((a + b) / 2)
    const [fa, fb] = [foot(a), foot(b)]
    if (z <= Math.min(fa, fb) + 0.05) continue
    const [za, zb] = [Math.min(fa, z), Math.min(fb, z)]
    for (const s of [-1, 1]) {
      const [v, i0] = [(s * w) / 2, s * (w / 2 - thick)]
      coursed(
        S,
        [
          [a, v],
          [b, v],
        ],
        [za, zb],
        z,
        M.course,
        STONE.face,
      )
      S.quad([a, v, z], [b, v, z], [b, i0, z], [a, i0, z], STONE.face)
      upright(
        S,
        [
          [a, i0],
          [b, i0],
        ],
        z - 0.5,
        z,
        RAW.concrete,
        STONE.face,
      )
    }
    const inner = w / 2 - thick
    const zi = Math.max(z - 0.45, Math.min(fa, fb))
    flat(
      S,
      [
        [a, -inner],
        [b, -inner],
        [b, inner],
        [a, inner],
      ],
      zi,
      RAW.concrete,
      COL.concrete,
    )
    // Its steps, where the next stretch is lower.
    for (const [u, next, f] of [
      [a, i > 0 ? level(a - (b - a) / 2) : -99, fa],
      [b, i + 1 < n ? level(b + (b - a) / 2) : -99, fb],
    ])
      if (next < z - 0.01)
        coursed(
          S,
          [
            [u, -w / 2],
            [u, w / 2],
          ],
          Math.max(next - 0.5, Math.min(f, z)),
          z,
          M.course,
          STONE.face,
        )
  }
}

/** A way of trodden earth and rubble along what is built, `z` its height. */
function way(S: Frame, u0: number, u1: number, w: number, z: (u: number) => number) {
  const n = Math.max(1, Math.round((u1 - u0) / 1.5))
  for (let i = 0; i < n; i++) {
    const [a, b] = [u0 + ((u1 - u0) * i) / n, u0 + ((u1 - u0) * (i + 1)) / n]
    flat(
      S,
      [
        [a, -w / 2],
        [b, -w / 2],
        [b, w / 2],
        [a, w / 2],
      ],
      ([u]) => z(u),
      RAW.earth,
      COL.earth,
    )
  }
}

/** A lighter lying with its stones aboard. */
function stoneBoat(F: Site, seed: number) {
  lighter(F, 13)
  for (let k = 0; k < 5; k++) {
    const v = -3 + k * 1.35
    for (const s of [-1, 1]) {
      if (lag(seed + k * 3 + s) < 0.2) continue
      const z = 0.4 + (lag(seed + k) < 0.45 ? 0.62 : 0)
      const c = lag(seed * 3 + k + s) < 0.5 ? STONE.face : STONE.grey
      if (z > 0.5)
        block(F, STONE.grey, s * 0.75 - 0.65, s * 0.75 + 0.65, v - 0.55, v + 0.55, 0.4, 1)
      block(F, c, s * 0.75 - 0.6, s * 0.75 + 0.6, v - 0.5, v + 0.5, z, z + 0.6)
    }
  }
}

/** A screw for raising water, in its tube of boards: from its foot at `a` up to its spout at `b`. */
function screw(F: Frame, a: number[], b: number[]) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const l = Math.hypot(...d)
  const n = [-d[1], d[0], 0].map((x) => x / Math.hypot(d[0], d[1]))
  const m = [
    n[1] * d[2] - n[2] * d[1],
    n[2] * d[0] - n[0] * d[2],
    n[0] * d[1] - n[1] * d[0],
  ].map((x) => x / l)
  for (let k = 0; k < 8; k++) {
    const t = (k / 8) * Math.PI * 2
    const o = n.map((x, i) => (x * Math.cos(t) + m[i] * Math.sin(t)) * 0.3)
    beam(
      F,
      a.map((x, i) => x + o[i]),
      b.map((x, i) => x + o[i]),
      0.24,
      COL.plank[k % 3],
    )
  }
  // The cleats the men turn it by, and the frame its upper end lies in.
  for (const t of [0.62, 0.72, 0.82]) {
    const c = a.map((x, i) => x + d[i] * t)
    for (const e of [n, m])
      beam(
        F,
        c.map((x, i) => x - e[i] * 0.65),
        c.map((x, i) => x + e[i] * 0.65),
        0.1,
        SITE.pole,
      )
  }
  for (const s of [-1, 1])
    beam(
      F,
      [b[0] + n[0] * s * 0.7, b[1] + n[1] * s * 0.7, 0],
      [b[0], b[1], b[2] + 0.4],
      0.16,
      SITE.pole,
    )
}

/** A wheel of boxes for raising water, trodden round by men, on its trestles over the dam. */
function wheel(F: Frame) {
  const R = 1.75
  const z = R + 0.35
  const n = 12
  const p = (k: number, v: number, r = R) => {
    const t = (k / n) * Math.PI * 2
    return [Math.cos(t) * r, v, z + Math.sin(t) * r]
  }
  for (const v of [-0.45, 0.45]) {
    for (let k = 0; k < n; k++) {
      beam(F, p(k, v), p(k + 1, v), 0.14, SITE.timber)
      if (k % 2 === 0) beam(F, [0, v, z], p(k, v), 0.1, SITE.timber)
    }
    for (const s of [-1, 1])
      beam(F, [s * 1.3, v * 2.1, 0], [0, v * 2.1, z], 0.18, SITE.pole)
  }
  for (let k = 0; k < n; k++) {
    const [a, b, c, d] = [
      p(k + 0.2, -0.45),
      p(k + 0.2, 0.45),
      p(k + 0.7, 0.45),
      p(k + 0.7, -0.45),
    ]
    F.quad(a, b, c, d, COL.plank[k % 3])
  }
  beam(F, [0, -1.1, z], [0, 1.1, z], 0.24, SITE.timber)
  // The trough it empties into.
  for (const s of [-0.3, 0.3])
    beam(F, [0.4, 0.75 + s, z + 0.8], [4, 0.75 + s, z - 0.4], 0.12, COL.plank[1])
  F.quad(
    [0.4, 0.45, z + 0.76],
    [4, 0.45, z - 0.44],
    [4, 1.05, z - 0.44],
    [0.4, 1.05, z + 0.76],
    COL.plank[0],
  )
}

/** A raft of logs, 2 `h` broad and `l` long. */
function raft(F: Frame, h: number, l: number) {
  const n = Math.round(h / 0.22)
  for (let k = -n; k <= n; k++) {
    const e = lag(k * 5 + l) * 0.7
    beam(
      F,
      [k * 0.44, -l / 2 - e, 0.12],
      [k * 0.44, l / 2 + e, 0.12],
      0.44,
      COL.plank[(k + n) % 3],
    )
  }
  for (const v of [-l * 0.36, 0, l * 0.36])
    beam(F, [-n * 0.44 - 0.2, v, 0.4], [n * 0.44 + 0.2, v, 0.4], 0.2, SITE.timber)
}

/** A raft with a frame for driving stakes: a heavy ram hauled up between two guides and let fall. */
function rammer(F: Frame) {
  raft(F, 2.4, 7)
  const [v, h] = [3, 7.4]
  const head = [0, v - 0.2, h]
  for (const s of [-1, 1]) {
    beam(F, [s * 0.38, v, 0.4], [s * 0.38, v - 0.1, h], 0.24, SITE.legs)
    beam(F, [s * 2, v - 0.8, 0.4], [s * 0.3, v - 0.1, h - 0.6], 0.2, SITE.pole)
    beam(F, [s * 1.6, -2.6, 0.4], [s * 0.25, v - 0.3, h - 0.4], 0.22, SITE.pole)
  }
  beam(F, [-0.7, v - 0.1, h], [0.7, v - 0.1, h], 0.3, SITE.legs)
  F.box(-0.32, 0.32, v - 0.36, v + 0.28, 4, 5.3, SITE.legs)
  beam(F, [0, v, 5.3], head, 0.07, SITE.rope)
  for (const s of [-0.9, 0, 0.9]) beam(F, head, [s, -1.6, 1.3], 0.05, SITE.rope)
  // The stake under it.
  beam(F, [0, v + 0.05, -2], [0, v + 0.05, 3.5], 0.34, COL.plank[2])
}

/** What a mason's yard by a bridge has: stone stacked, lime and pozzolana, a shed and a cart. */
function yard(F: Site, seed: number, big = true) {
  clutter(F, () => {
    stack(F.sub(-5, 0, 0.06), STONE.face, 4, 2, seed)
    stack(F.sub(-5, 3.4, -0.05), STONE.grey, 4, 2, seed + 3)
    heap(F.sub(2, 0.3), 1.9, 1.2, COL.pozzolana, seed)
    heap(F.sub(6, 0.8), 1.6, 1, COL.rubble, seed + 5)
    if (!big) return
    pit(F.sub(3.4, 4.6))
    cart(F.sub(-10.5, 1.5, 0.4), true, seed)
    shed(F.sub(-5, 7.4))
    timbers(F.sub(-11, 7, 0.2), 5, seed)
  })
}

type Span = Design & Bridge

/** Where a bridge's arches and piers stand along it. */
function setting(d: Bridge) {
  const T = [...d.spans, ...d.piers].reduce((s, x) => s + x, 0)
  let u = -T / 2
  const arches: Pt[] = []
  const piers: Pt[] = []
  d.spans.forEach((s, i) => {
    arches.push([u, u + s])
    u += s
    if (d.piers[i] === undefined) return
    piers.push([u, u + d.piers[i]])
    u += d.piers[i]
  })
  return { T, arches, piers }
}

/** A bridge's ends on its banks, with its ramps, carried up to near their full height. */
function banks(
  S: Frame,
  w: number,
  wl: number,
  T: number,
  deck: (u: number) => number,
  ends: Pt,
) {
  for (const [a, b] of [
    [ends[0], -T / 2],
    [T / 2, ends[1]],
  ]) {
    const top = (u: number) => deck(u) - 0.35
    const n = Math.max(1, Math.round(Math.abs(b - a) / 2))
    for (let i = 0; i < n; i++) {
      const [p, q] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n]
      for (const s of [-1, 1])
        coursed(
          S,
          [
            [p, (s * w) / 2],
            [q, (s * w) / 2],
          ],
          wl - 4,
          [top(p), top(q)],
          M.course,
          STONE.face,
        )
    }
    for (const u of [a, b])
      coursed(
        S,
        [
          [u, -w / 2],
          [u, w / 2],
        ],
        wl - 4,
        top(u),
        M.course,
        STONE.face,
      )
    way(S, a, b, w, top)
  }
}

/** A bridge's ends begun on both banks, a few courses up in a cutting for each. */
function endsBegun(
  S: Frame,
  w: number,
  wl: number,
  T: number,
  deck: (u: number) => number,
  ends: Pt,
  inner: THREE.Color,
) {
  for (const [a, b] of [
    [ends[0], -T / 2],
    [T / 2, ends[1]],
  ]) {
    const near = a < 0 ? b : a
    const top = (u: number) => {
      const x = Math.abs(u - near)
      return Math.max(
        wl + 1,
        Math.min(deck(u) - 0.35, wl + 4.2 - Math.floor(x / 2.4) * -0.4),
      )
    }
    filling(S, a, b, w, () => wl - 3, top)
    coursed(
      S,
      [
        [near, -w / 2],
        [near, w / 2],
      ],
      wl - 3,
      wl + 4,
      M.course,
      inner,
    )
  }
}

/** The height of the back of each arch's ring, along it. */
const backs =
  (d: Bridge, arches: Pt[], wl: number, ring: number) => (i: number) => (u: number) => {
    const [a, b] = arches[i]
    const t = Math.min(1, Math.max(0, (u - a) / (b - a)))
    const x = Math.min(1, Math.max(-1, t * 2 - 1))
    const [r, h] = [(b - a) / 2 + ring, (d.rise ?? 0.5) * (b - a) + risen(ring)]
    return (
      (d.springs?.[i] ?? wl + 0.3) +
      h * Math.sqrt(Math.max(0, 1 - ((x * (b - a)) / 2 / r) ** 2))
    )
  }

/**
 * The Pons Fabricius standing, and men at work on it: of the consuls' repair of 21 BCE only
 * its year is known. Poles round the pier in the river, where a flood does its harm, new
 * travertine on the road, and a crane over the parapet, all guessed.
 */
function mending(F: Frame, d: Span, w: number, l: number) {
  yearly(F, 1, (G) => {
    const S = G.sub(0, 0, Math.PI / 2)
    const wl = d.water ?? 2
    const { deck } = deckOf(d, l, wl)
    const [pa, pb] = setting(d).piers[0]
    clutter(G, () => {
      const m = (pa + pb) / 2
      for (const s of [-1, 1]) {
        const v = s * (w / 2 + 1.3)
        const top = deck(m) + 1.6
        for (let u = pa - 3; u <= pb + 3.01; u += (pb - pa + 6) / 6) {
          beam(S, [u, v, -1.5], [u, v, top], 0.17, SITE.timber)
          for (const z of [wl + 1.4, wl + 4.4, deck(m) - 0.6])
            beam(S, [u, v, z], [u, s * (w / 2), z], 0.12, SITE.timber)
        }
        for (const z of [wl + 1.4, wl + 4.4, deck(m) - 0.6]) {
          beam(S, [pa - 3.3, v, z], [pb + 3.3, v, z], 0.14, SITE.timber)
          S.box(pa - 3, pb + 3, v - 0.65, v + 0.65, z, z + 0.08, SITE.timber)
        }
      }
      for (let k = 0; k < 4; k++) {
        const u = m - 9 + k * 5.4
        plain(S, u, -1.1, deck(u), 0.05, (P) => stack(P, STONE.face, 2, 2, k))
      }
      plain(S, m, 0, deck(m), 0, (P) =>
        hoist(
          P,
          { foot: [2.5, 0], spread: [1, 0], head: [0, w / 2 + 1.8, 8] },
          STONE.face,
          0,
          3,
          0.4,
        ),
      )
    })
  })
}

/**
 * The Fabrician bridge in 62 BCE: its pier up inside the dam it was founded in, one arch closed
 * and its walls going up over it, the other's stones climbing their frame from both ends.
 */
export function fabricius(F: Frame, d: Span, w: number, l: number) {
  if (F.b.works?.finishing) return mending(F, d, w, l)
  yearly(F, 1, (G) => {
    const S = G.sub(0, 0, Math.PI / 2)
    const wl = d.water ?? 2
    const { deck, ends } = deckOf(d, l, wl)
    const { T, arches, piers } = setting(d)
    const rise = d.rise ?? 0.5
    const ring = d.ring ?? RING
    const curves = arches.map(([a, b], i) =>
      curveOf(a, b, d.springs?.[i] ?? wl + 0.3, rise),
    )
    const [pa, pb] = piers[0]
    const plan = pierPlan(pa, pb, w)
    dam(S, plan, wl, 3)
    banks(S, w, wl, T, deck, ends)
    // The pier to the springing of its flood arch, its corbels, and the frames.
    const zp = wl + 3
    pierTo(S, plan, wl, zp, STONE.face, 5)
    for (const [i, [a, b]] of arches.entries()) {
      corbels(S, a, 1, w, wl, STONE.grey)
      corbels(S, b, -1, w, wl, STONE.grey)
      frame(S, curves[i], w, wl)
    }
    voussoirs(S, curves[0], ring, w, 1, 7)
    voussoirs(S, curves[1], ring, w, 0.62, 19)
    // Over the arches: level courses, rising from the banks, and the pier between.
    const over = backs(d, arches, wl, ring)
    const band = (u: number) => deck(u) - 1.2
    const [a0, b0] = arches[0]
    filling(S, a0, b0, w, over(0), (u) =>
      Math.min(band(u), 11.2 - ((u - a0) / (b0 - a0)) * 2.6),
    )
    const [a1, b1] = arches[1]
    filling(S, a1, a1 + 5.2, w, over(1), (u) => 7.6 - (u - a1) * 0.5)
    filling(S, b1 - 5.6, b1, w, over(1), (u) => Math.min(band(u), 8.6 - (b1 - u) * 0.55))
    // The pier's own middle, either side of the flood arch that goes through it.
    const [m, f] = [(pa + pb) / 2, floodOf(d, pb - pa) / 2]
    filling(
      S,
      pa,
      m - f,
      w,
      () => zp - 0.5,
      () => 8.4,
    )
    filling(
      S,
      m + f,
      pb,
      w,
      () => zp - 0.5,
      () => 7.6,
    )
    // The cranes: one on each bank's end and one on the pier, over the open arch.
    const reach = (
      u: number,
      z0: number,
      head: number,
      h: number,
      s: number,
      seed: number,
    ) =>
      plain(S, u, 0, z0, 0, (P) =>
        hoist(
          P,
          { foot: [0, 0], spread: [0, 1], head: [s * head, 0, h] },
          lag(seed) < 0.5 ? STONE.face : STONE.grey,
          0,
          3.2,
          0.42,
        ),
      )
    reach(T / 2 + 5.5, deck(T / 2 + 5.5) - 0.35, 9.5, 12, -1, 1)
    reach(a0 + 8, Math.max(10.2, over(0)(a0 + 8)), 8, 10, 1, 4)
    // Boats with stone, moored to the dam.
    for (const [u, s, turn, seed] of [
      [(pa + pb) / 2 + 8.5, 1, 0.1, 3],
      [(pa + pb) / 2 - 9.5, -1, Math.PI - 0.12, 8],
    ])
      plain(S, u, s * (w / 2 + 11), wl, turn, (P) => stoneBoat(P, seed))
    // A screw still keeping the dam dry.
    plain(S, pb + 1, -w / 2 - 1.2, wl, 0, (P) => screw(P, [0, 0, -0.2], [3.4, -2.4, 2.2]))
    for (const [u, s, turn, seed, big] of YARDS.fabricius)
      plain(S, u, s, deck(u < 0 ? ends[0] : ends[1]), turn, (P) => yard(P, seed, !!big))
  })
}

/** Where the masons' yards lie, along each bridge and off it, how they are turned, and how full they are. */
const YARDS: Record<string, number[][]> = {
  fabricius: [
    [-42, 15, 0.1, 3, 1],
    [43, 13, Math.PI, 8, 1],
    [44, -14, 0, 12, 0],
  ],
  agrippae: [
    [-72, 15, 0.1, 4, 1],
    [-74, -14, 0, 8, 0],
    [72, 14, Math.PI, 6, 1],
  ],
  cestius: [
    [-41, 14, 0.1, 5, 1],
    [45, 13, Math.PI, 9, 0],
  ],
}

/**
 * The Cestian bridge in 46 BCE, its foundations: one pier rising inside a drained dam, the
 * stakes of the other's still being driven, and its ends begun on both banks.
 */
export function cestius(F: Frame, d: Span, w: number, l: number) {
  yearly(F, 1, (G) => {
    const S = G.sub(0, 0, Math.PI / 2)
    const wl = d.water ?? 2
    const { deck, ends } = deckOf(d, l, wl)
    const { T, piers } = setting(d)
    const [one, two] = piers
    const first = pierPlan(one[0], one[1], w)
    dam(S, first, wl, 11)
    pierTo(S, first, wl, wl + 1.6, STONE.face, 9)
    corbels(S, one[1], 1, w, wl, STONE.grey)
    // The other dam: its stakes in but at one end, where the raft lies.
    const second = pierPlan(two[0], two[1], w)
    const m = (two[0] + two[1]) / 2
    dam(S, second, wl, 23, ([u, v]) => v < w / 2 - 1 || (u < m && v < w / 2 + 3.4))
    plain(S, m + 2.4, w / 2 + 9.2, wl, Math.PI + 0.3, rammer)
    endsBegun(S, w, wl, T, deck, ends, STONE.grey)
    corbels(S, -T / 2, 1, w, wl, STONE.grey)
    corbels(S, T / 2, -1, w, wl, STONE.grey)
    // Water out of the drained dam, by a wheel and a screw.
    const c = (one[0] + one[1]) / 2
    plain(S, c + 4.7, w / 2 + 1.6, wl, -0.7, wheel)
    plain(S, one[0] - 0.9, -w / 2 - 1.4, wl, 0, (P) =>
      screw(P, [0, 0, -0.2], [-3.3, -2.6, 2.2]),
    )
    // A crane on the bank reaching over the pier.
    const u = -T / 2 - 4.5
    plain(S, u, 0, wl + 4.2, 0, (P) =>
      hoist(
        P,
        { foot: [0, 0], spread: [0, 1], head: [10, 0, 11.5] },
        STONE.grey,
        0,
        6,
        0.42,
      ),
    )
    plain(S, c + 9.6, -w / 2 - 5, wl, 0.15, (P) => stoneBoat(P, 5))
    for (const [x, s, turn, seed, big] of YARDS.cestius)
      plain(S, x, s, deck(x < 0 ? ends[0] : ends[1]), turn, (P) => yard(P, seed, !!big))
  })
}

/** What stands of each of the bridge of Agrippa's piers and arches in each year of its works. */
const AGRIPPAE = {
  /** Its piers: 0 not begun, 1 its dam being staked, 2 rising in its dam, 3 up. */
  piers: [
    [2, 1, 0, 0],
    [3, 3, 2, 1],
    [3, 3, 3, 3],
  ],
  /** How far each arch's stones have climbed its timber frame, 1 its crown; null, no frame yet. */
  arches: [
    [null, null, null, null, null],
    [1, 0.55, null, null, null],
    [1, 1, 1, 0.7, 0],
  ],
}

/**
 * The bridge of Agrippa going up from the city's bank, from 22 to 20 BCE: its piers founded one
 * after another in dams, and its arches turned after them. Its years are guesses, taken from
 * the aqueduct it may have carried; that its piers were travertine blocks clamped together is
 * from the one the divers saw (Borsari 1887, p. 326), and all the rest of its works is guessed
 * after the older bridges'.
 */
export function agrippae(F: Frame, d: Span, w: number, l: number) {
  yearly(F, 3, (G, year) => {
    const S = G.sub(0, 0, Math.PI / 2)
    const wl = d.water ?? 2
    const { deck, ends } = deckOf(d, l, wl)
    const { T, arches, piers } = setting(d)
    const rise = d.rise ?? 0.5
    const ring = d.ring ?? RING
    const springs = arches.map((_, i) => d.springs?.[i] ?? wl + 0.3)
    const mid = ([a, b]: Pt) => (a + b) / 2
    if (year) banks(S, w, wl, T, deck, ends)
    else endsBegun(S, w, wl, T, deck, ends, STONE.face)
    // The piers: up to a little over the springing of the arches either side.
    const head = piers.map((_, i) => Math.max(springs[i], springs[i + 1]) + 1.2)
    for (const [i, p] of piers.entries()) {
      const plan = pierPlan(p[0], p[1], w)
      const state = AGRIPPAE.piers[year][i]
      if (state === 1) {
        dam(S, plan, wl, 23 + i, ([u, v]) => v < w / 2 - 1 || (u < mid(p) && v < w / 2 + 3))
        plain(S, mid(p) + 2.4, w / 2 + 9.4, wl, Math.PI + 0.3, rammer)
      }
      if (state === 2) {
        dam(S, plan, wl, 11 + i)
        pierTo(S, plan, wl, wl + 1.6, STONE.face, 9 + i)
        plain(S, mid(p) + 4.9, w / 2 + 1.7, wl, -0.7, wheel)
        plain(S, p[0] - 0.9, -w / 2 - 1.5, wl, 0, (P) =>
          screw(P, [0, 0, -0.2], [-3.3, -2.6, 2.2]),
        )
      }
      if (state === 3) pierTo(S, plan, wl, head[i], STONE.face, 5 + i)
    }
    // The arches on their frames, and what is laid over them, highest at the city's end.
    const over = backs(d, arches, wl, ring)
    const band = (u: number) => deck(u) - 1.2
    /** How high the walls over the arches have got, going down from the city's bank. */
    const laid = (u: number) => {
      const x = (u + T / 2) / T
      return year === 1
        ? band(u) + 0.4 - Math.max(0, x - 0.1) * 26
        : band(u) + 0.4 - Math.max(0, x - 0.42) * 17
    }
    for (const [i, [a, b]] of arches.entries()) {
      const share = AGRIPPAE.arches[year][i]
      if (share === null) continue
      const foot = springs[i] - 0.3
      corbels(S, a, 1, w, foot, STONE.face)
      corbels(S, b, -1, w, foot, STONE.face)
      const curve = curveOf(a, b, springs[i], rise)
      // The first arch's frame is struck by the last year.
      if (year < 2 || i > 0) frame(S, curve, w, foot)
      if (share) voussoirs(S, curve, ring, w, share, 7 + i * 6)
      if (share === 1) filling(S, a, b, w, over(i), (u) => Math.min(band(u), laid(u)))
    }
    for (const [i, [a, b]] of piers.entries())
      if (AGRIPPAE.piers[year][i] === 3 && AGRIPPAE.arches[year][i] === 1)
        filling(
          S,
          a,
          b,
          w,
          () => head[i] - 0.5,
          (u) => Math.min(band(u), Math.max(head[i] + 0.4, laid(u))),
        )
    // A crane at the city's end, and one on the furthest pier that is up.
    const crane = (u: number, z0: number, out: number, h: number, seed: number) =>
      plain(S, u, 0, z0, 0, (P) =>
        hoist(
          P,
          { foot: [0, 0], spread: [0, 1], head: [out, 0, h] },
          STONE.face,
          0,
          3.2 + lag(seed) * 1.5,
          0.42,
        ),
      )
    if (year === 0) crane(-T / 2 - 4.5, wl + 4.2, 11, 11.5, 1)
    if (year === 1) {
      crane(mid(piers[0]), Math.max(head[0] + 0.4, laid(mid(piers[0]))), 8, 10, 2)
      crane(mid(piers[1]), head[1], -8, 9.5, 3)
    }
    if (year === 2) {
      crane(mid(piers[2]), Math.max(head[2] + 0.4, laid(mid(piers[2]))), 7, 9, 4)
      crane(T / 2 + 5, deck(T / 2 + 5) - 0.35, -8, 10, 5)
    }
    // Lighters with stone, by the pier the masons are at.
    const at = [0, 2, 3][year]
    for (const [e, turn] of [
      [1, 0.12],
      [-1, Math.PI - 0.1],
    ])
      plain(S, mid(piers[at]) + e * 9.5, e * (w / 2 + 11), wl, turn, (P) =>
        stoneBoat(P, at + e + 5),
      )
    for (const [u, s, turn, seed, big] of YARDS.agrippae)
      if (year < 2 || seed !== 8)
        plain(S, u, s, deck(u < 0 ? ends[0] : ends[1]), turn, (P) => yard(P, seed, !!big))
  })
}

/**
 * The bridge of piles after a storm: rebuilt from one bank, its next piles and beams up, and
 * what the storm left of the rest broken off over its footings.
 */
export function sublicius(F: Frame, d: Span, w: number, l: number) {
  yearly(F, 1, (G) => {
    const S = G.sub(0, 0, Math.PI / 2)
    const wl = d.water ?? 2
    const { deck, ends } = deckOf(d, l, wl)
    const { T } = setting(d)
    const n = d.spans.length
    // How many bays are decked, how many have their beams, how many trestles stand.
    const [decked, strung, up] = [4, 5, 7]
    timberBridge(S, d, w, wl, T, deck, ends, {
      bay: (j) => (j < decked ? 'whole' : j < strung ? 'strung' : 'none'),
      trestle: (j) => (j < up ? 'new' : 'broken'),
    })
    const at = (j: number) => -T / 2 + (T * j) / n
    // What the river has brought down against the footings, and what floats off them.
    for (let k = 0; k < 11; k++) {
      const j = up + Math.floor(lag(k * 3 + 1) * (n - up))
      const u = at(j) + (lag(k * 7) - 0.5) * 7
      const v = UP * (w / 2 + 2.2 + lag(k * 5) * 4)
      const a = (lag(k * 11) - 0.5) * 1.5
      const h = 1.6 + lag(k * 13) * 2.4
      const dip = (lag(k * 17) - 0.3) * 0.5
      beam(
        S,
        [u - Math.cos(a) * h, v - Math.sin(a) * h, wl + 0.08 + dip],
        [u + Math.cos(a) * h, v + Math.sin(a) * h, wl + 0.08],
        0.34,
        lag(k) < 0.5 ? PART.timber : SITE.timber,
      )
    }
    // The bay by the far bank, hanging from it into the water.
    {
      const [a, z] = [T / 2 - 0.4, deck(T / 2) - 0.5]
      for (const [i, v] of [-w / 2 + 0.4, -w / 6, w / 6, w / 2 - 0.4].entries()) {
        const far = 9.4 - lag(i * 3) * 3
        beam(S, [a, v, z], [a - far, v + (lag(i) - 0.5) * 1.6, wl - 0.2], 0.34, PART.timber)
      }
      for (let k = 0; k < 5; k++) {
        const [e, f] = [0.4 + k * 0.95, 1.25 + k * 0.95]
        const at = (x: number) => z + 0.2 - (x / 9.4) * (z - wl + 0.2)
        if (lag(k * 7) < 0.25) continue
        S.quad(
          [a - e, -w / 2 + lag(k) * 0.8, at(e)],
          [a - f, -w / 2 + lag(k) * 0.8, at(f)],
          [a - f, w / 2 - lag(k + 3) * 0.9, at(f)],
          [a - e, w / 2 - lag(k + 3) * 0.9, at(e)],
          PART.timber,
        )
      }
    }
    // Sheer-legs on a raft, a new pile hanging from them.
    plain(S, at(up), -UP * (w / 2 + 9), wl, 0, (P) => {
      raft(P, 3.1, 8)
      const head = [0, UP * 5.2, 11.5]
      for (const e of [-1, 1]) {
        beam(P, [e * 2.5, UP * 1.6, 0.4], head, 0.36, SITE.legs)
        beam(P, head, [e * 2.2, -UP * 3.4, 0.6], 0.09, SITE.rope)
      }
      beam(P, [-1.75, UP * 2.7, 3.7], [1.75, UP * 2.7, 3.7], 0.24, SITE.legs)
      beam(P, head, [0, UP * 5.2, 8.9], 0.09, SITE.rope)
      beam(P, [0.25, UP * 4.9, 2.2], [-0.1, UP * 5.3, 9.2], 0.44, FRESH)
      beam(P, [-0.9, -UP * 2.6, 0.9], [0.9, -UP * 2.6, 0.9], 0.5, SITE.timber)
      timbers(P.sub(-1.7, -UP * 1.2), 4.4, 3, 0.45)
    })
    // A lighter with timber, alongside what is built.
    plain(S, at(4) + 2, UP * (w / 2 + 6.5), wl, Math.PI / 2, (P) => {
      lighter(P, 14)
      for (const u of [-1, 1]) timbers(P.sub(u, 0), 6.5, 5 + u, 0.35)
    })
    // Timber on the bank, and beams on the decked end waiting to go out.
    plain(S, ends[0] - 1, w / 2 + 6, deck(ends[0]), 0.2, (P) => {
      timbers(P, 7, 4)
      timbers(P.sub(3.4, 0.6, 0.1), 7, 14)
      cart(P.sub(-4.5, 1, 0.5), false, 2)
    })
    const u = at(2)
    plain(S, u, 0.9, deck(u), Math.PI / 2, (P) => timbers(P, 6, 9))
  })
}

/** The way the river runs, in a bridge's frame: its side up the stream is -v. */
const UP = -1
