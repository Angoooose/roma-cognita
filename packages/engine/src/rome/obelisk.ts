/**
 * Augustus' two obelisks: that in the Campus Martius, with its noon line, and that in the
 * Circus, 23.70 m high (Platner & Ashby, Obeliscus Augusti in Circo Maximo), which had the same
 * inscription on its base; and the works of raising them. What follows is of the first.
 *
 * The shaft is of red granite, 21.79 m high and covered with hieroglyphs (Platner & Ashby,
 * Obeliscus Augusti). On its granite base and with the gilt ball Novius Facundus put on its
 * point it stood about 100 Roman feet, 29.6 m, though 30.7 has been argued (Frischer 2017,
 * 1:23). The base was turned 15° 10' from the points of the compass, towards the Ara Pacis.
 *
 * North of it a pavement ran as far as its shadow at noon on the shortest day, with bronze
 * let in to measure it (Pliny, NH 36.72). That pavement has not been found: its width, the
 * bronze line down its middle and the short bars across are those of the piece relaid under
 * Domitian, 5.4 m wide. The bars stand where the shadow of a point 29.6 m up would fall as the
 * sun went through the signs, two degrees of its way apart, longer where a sign begins.
 *
 * Guessed: the base's size and mouldings, how thick the shaft was, and all of its works. Pliny
 * has the foundations go as deep as the load was high (36.73). How it was raised is drawn from
 * Ammianus on the obelisk set up in the Circus Maximus in 357 CE, among "a very grove of
 * derricks", its ropes wound on wheels turned by men (17.4.15).
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { ON_EARTH, type Pt, RAW, STONE } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { beam, hoist, lag, SITE_COLOURS as SITE } from './works.ts'
import {
  block,
  clutter,
  COL,
  flat,
  heap,
  pit,
  planks,
  shed,
  dirt,
  type Site,
  stack,
  trodden,
  yearly,
} from './worksite.ts'

export interface Obelisk {
  /** Where it stands along its site, the noon line running from it towards +v, which is north. */
  foot: number
  /** How far it is turned from that, radians, clockwise. */
  turn: number
  /** Its shaft with its point, its thickness at foot and head, and the whole height, metres. */
  shaft: { h: number; foot: number; head: number; point: number }
  whole: number
  /** The strip of paving: its width, and how far it runs past the longest shadow. Without it, no ball. */
  strip?: { w: number; past: number }
  /** The latitude it stands at, degrees. */
  latitude: number
  /** How far under its site's level it stands, metres: in the Circus, on the sunk arena. */
  sunk?: number
}
type Gnomon = Obelisk & { strip: { w: number; past: number } }

const GRANITE = new THREE.Color('#C2A597')
const CUT = new THREE.Color('#97776B')
const BRONZE = new THREE.Color('#94713F')
const TRAVERTINE = STONE.travertine.face
const YEARS = 2
/** The tilt of the earth in Augustus' time, radians. */
const TILT = (23.7 * Math.PI) / 180
/** Its base: the steps, the plinth, the die and its cap, each to its top. */
const BASE = { steps: 0.9, plinth: 1.35, die: 5.3, top: 5.9, half: 1.55 }

/** How far north of a point `h` up its shadow falls at noon, the sun `s` radians on from the spring equinox. */
export function noonShadow(h: number, latitude: number, s: number) {
  const declination = Math.asin(Math.sin(TILT) * Math.sin(s))
  return h * Math.tan((latitude * Math.PI) / 180 - declination)
}

/** How it lies: the middle of its foot, the way it points, and across it. */
interface Lie {
  at: number[]
  up: number[]
  across: number[]
}
const UPRIGHT = (z: number): Lie => ({ at: [0, 0, z], up: [0, 0, 1], across: [1, 0, 0] })

export function obelisk(F: Frame, d: Obelisk) {
  const S = F.sub(0, d.foot, d.turn, -(d.sunk ?? 0))
  base(S)
  shaft(S, d, UPRIGHT(BASE.top))
  if (!d.strip) return
  noonLine(F.sub(0, d.foot), d as Gnomon)
  ball(S, d)
}

/** Three steps of travertine, and the base of granite like the shaft's. */
function base(F: Frame) {
  for (let k = 0; k < 3; k++) {
    const q = 3.7 - k * 0.55
    const z = (BASE.steps * k) / 3
    F.box(-q, q, -q, q, k ? z : -F.deep, z + BASE.steps / 3, TRAVERTINE)
  }
  const { half, plinth, die, top } = BASE
  const square = (q: number, z0: number, z1: number, under = false) =>
    F.box(-q, q, -q, q, z0, z1, GRANITE, GRANITE, under)
  square(half + 0.42, BASE.steps, plinth)
  square(half + 0.2, plinth, plinth + 0.22)
  square(half, plinth + 0.22, die)
  square(half + 0.16, die, die + 0.2, true)
  square(half + 0.34, die + 0.2, top - 0.12, true)
  square(half + 0.1, top - 0.12, top)
  // The dedication, "with Egypt … given to the power of the Roman people", on two faces.
  for (const e of [-1, 1])
    for (let line = 0; line < 7; line++) {
      const z = die - 0.62 - line * 0.42
      const w = [0.62, 0.45, 0.95, 1.12, 1.05, 0.98, 0.72][line]
      const n = Math.round(w * 9)
      for (let j = 0; j < n; j++) {
        const u = -w + ((j + 0.5) * 2 * w) / n
        const l = 0.045 + lag(line * 31 + j) * 0.03
        const v = e * (half + 0.012)
        F.quad(
          [u - l, v, z],
          [u + l, v, z],
          [u + l, v, z + 0.24],
          [u - l, v, z + 0.24],
          CUT,
        )
      }
    }
}

/** The shaft, tapering to its point, its signs cut in a column down each face. */
function shaft(F: Frame, d: Obelisk, lie: Lie) {
  const { h, foot, head, point } = d.shaft
  const { at, up, across: a } = lie
  const c = [
    up[1] * a[2] - up[2] * a[1],
    up[2] * a[0] - up[0] * a[2],
    up[0] * a[1] - up[1] * a[0],
  ]
  /** A point `z` along it, `x` and `y` across. */
  const p = (x: number, y: number, z: number) =>
    at.map((o, k) => o + a[k] * x + c[k] * y + up[k] * z)
  const neck = h - point
  const half = (z: number) => (foot + ((head - foot) * z) / neck) / 2
  const [f, g] = [half(0), half(neck)]
  const corner: Pt[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
  for (let k = 0; k < 4; k++) {
    const [m, n] = [corner[k], corner[(k + 1) % 4]]
    F.quad(
      p(m[0] * f, m[1] * f, 0),
      p(n[0] * f, n[1] * f, 0),
      p(n[0] * g, n[1] * g, neck),
      p(m[0] * g, m[1] * g, neck),
      GRANITE,
    )
    F.tri(p(m[0] * g, m[1] * g, neck), p(n[0] * g, n[1] * g, neck), p(0, 0, h), GRANITE)
    // Its signs, in a column between two ruled lines.
    const [ox, oy] = [(m[0] + n[0]) / 2, (m[1] + n[1]) / 2]
    const [tx, ty] = [(n[0] - m[0]) / 2, (n[1] - m[1]) / 2]
    const on = (s: number, z: number) => {
      const q = half(z) + 0.012
      return p(ox * q + tx * s, oy * q + ty * s, z)
    }
    const mark = (s0: number, s1: number, z0: number, z1: number) =>
      F.quad(on(s0, z0), on(s1, z0), on(s1, z1), on(s0, z1), CUT)
    for (const e of [-1, 1]) mark(e * 0.42 - 0.012, e * 0.42 + 0.012, 0.8, neck - 0.3)
    const rows = 27
    for (let j = 0; j < rows; j++) {
      const z = 1 + ((neck - 1.7) * j) / rows
      const s = k * 211 + j * 7
      const tall = 0.26 + lag(s) * 0.22
      if (lag(s + 1) < 0.35) mark(-0.27, 0.27, z, z + tall * 0.45)
      else {
        mark(-0.3 + lag(s + 2) * 0.06, -0.08, z, z + tall)
        mark(0.06, 0.28 - lag(s + 3) * 0.06, z + lag(s + 4) * 0.1, z + tall * 0.8)
      }
    }
  }
  F.quad(p(-f, -f, 0), p(f, -f, 0), p(f, f, 0), p(-f, f, 0), GRANITE)
}

/** The gilt ball on its stem, and its spike, at the height the shadow is measured from. */
function ball(F: Frame, d: Obelisk) {
  const from = BASE.top + d.shaft.h
  const r = 0.38
  const mid = d.whole - r - 0.55
  F.drum(0, 0, 0.09, 0.07, from - 0.35, mid - r + 0.04, 8, PART.gilt, null, 0, 7, true)
  const n = 6
  for (let k = 0; k < n; k++) {
    const [a, b] = [k, k + 1].map((e) => (e / n) * Math.PI - Math.PI / 2)
    F.drum(
      0,
      0,
      Math.max(0.001, Math.cos(a) * r),
      Math.max(0.001, Math.cos(b) * r),
      mid + Math.sin(a) * r,
      mid + Math.sin(b) * r,
      12,
      PART.gilt,
      null,
      0,
      Math.PI * 2,
      true,
    )
  }
  F.drum(0, 0, 0.05, 0.01, mid + r - 0.02, d.whole, 6, PART.gilt, null)
}

/** The strip of paving north from it, and the bronze let into it. */
function noonLine(F: Frame, d: Gnomon, from = 4, to = Infinity) {
  // Level with the plain, and going down with it as it is drawn from afar.
  const z = 0.08
  const half = d.strip.w / 2
  const longest = noonShadow(d.whole, d.latitude, -Math.PI / 2)
  const shortest = noonShadow(d.whole, d.latitude, Math.PI / 2)
  const end = Math.min(to, longest + d.strip.past)
  const { look } = F.b
  F.paved(-half, half, from, end, z, TRAVERTINE, true)
  F.b.look = ON_EARTH
  const strip = (u0: number, u1: number, v0: number, v1: number) =>
    F.quad(
      [u0, v0, z + 0.012],
      [u1, v0, z + 0.012],
      [u1, v1, z + 0.012],
      [u0, v1, z + 0.012],
      BRONZE,
    )
  if (end < longest) {
    F.b.look = look
    return
  }
  strip(-0.05, 0.05, shortest - 0.8, longest + 0.4)
  for (let s = -90; s <= 90; s += 2) {
    const v = noonShadow(d.whole, d.latitude, (s * Math.PI) / 180)
    const sign = s % 30 === 0
    const w = sign ? half - 0.5 : 0.42
    const t = sign ? 0.05 : 0.025
    strip(-w, w, v - t, v + t)
  }
  F.b.look = look
}

// --- its works -----------------------------------------------------------------------------

export function obeliskWorks(F: Frame, d: Obelisk) {
  yearly(F, YEARS, (S0, i) => {
    const S = S0.sub(0, d.foot, d.turn, -(d.sunk ?? 0))
    // On the arena's sand no grass is worn away round it.
    if (d.sunk) dirt(S, [-17, 17, -17, 17], 3)
    else trodden(S, [-34, 34, -34, 34], 4, (u, v) => Math.hypot(u, v) - 22, 9)
    if (i === 0) founding(S, d)
    else raising(S, d)
  })
}

/** The year of its foundations: the last of the concrete going in between boards, the shaft lying ready. */
function founding(S: Site, d: Obelisk) {
  const q = 4.6
  const ring: Pt[] = [
    [-q, -q],
    [q, -q],
    [q, q],
    [-q, q],
  ]
  flat(S, ring, 0.35, RAW.concrete, COL.concrete)
  planks(S, [...ring, ring[0]], -0.3, 0.75, 3)
  for (const v of [-2.4, 0, 2.4]) beam(S, [-q, v, 0.8], [q, v, 0.8], 0.16, SITE.pole)
  clutter(S, () => {
    // The earth out of a pit as deep as the load is high.
    for (const [u, v, r] of [
      [-15, 9, 5.6],
      [-20, 2, 6.4],
      [-16, -7, 5.8],
      [-9, -14, 5],
      [-22, 11, 4.4],
    ])
      heap(S.sub(u, v), r, r * 0.52, COL.earth, u + v)
    heap(S.sub(7.5, 7), 2.2, 1.2, COL.pozzolana, 4)
    heap(S.sub(11, 9), 2.4, 1.3, COL.rubble, 9)
    pit(S.sub(3, 12))
    shed(S.sub(-6, 15, 0.2))
    cart(S.sub(14, 4, 2.2), true, 3)
  })
  sledge(S, d, 14, -16)
}

/** The shaft on its sledge and rollers, pointing away across the field, its cables out before it. */
function sledge(S: Site, d: Obelisk, u: number, v: number) {
  const T = S.sub(u, v, Math.PI / 2)
  const { h, foot } = d.shaft
  const L = h / 2
  for (const e of [-0.85, 0.85])
    T.box(e - 0.22, e + 0.22, -L - 0.6, L - 1, 0.42, 0.86, SITE.legs)
  for (let k = 0; k < 12; k++) {
    const w = -L + (k * (h - 2)) / 11
    beam(T, [-1.7, w, 0.22], [1.7, w, 0.22], 0.38, SITE.timber)
    if (k % 2) continue
    beam(T, [-1.45, w, 1], [1.45, w, 1], 0.24, SITE.timber)
    // Lashed down at its foot, its middle and its head.
    const q = foot / 2 + 0.03
    if (k % 4 === 0)
      for (const e of [-1, 1])
        beam(T, [e * 1.4, w, 1.1], [e * q * 0.6, w, 1.1 + foot], 0.09, SITE.rope)
  }
  shaft(T, d, { at: [0, -L, 1.12 + foot / 2], up: [0, 1, 0], across: [1, 0, 0] })
  for (const e of [-1, 1])
    beam(T, [e * 0.85, L - 1, 0.6], [e * 3, L + 13, 0.3], 0.1, SITE.rope)
}

/** The year it goes up: half raised on its base, among the derricks that lift it. */
function raising(S: Site, d: Obelisk) {
  base(S)
  const { h, foot } = d.shaft
  const lean = 0.95
  const up = [0, -Math.cos(lean), Math.sin(lean)]
  // It turns on the edge of its foot, set over the base.
  const at = [0, -up[1] * 0.2 + 0.2, BASE.top + (foot / 2) * Math.cos(lean) + 0.1]
  shaft(S, d, { at, up, across: [1, 0, 0] })
  const on = (t: number) => at.map((o, k) => o + up[k] * h * t)
  // The bank of earth and timber it was dragged up, under its back.
  bank(S, -4.2, -30, BASE.top - 0.4)
  for (const t of [0.3, 0.52]) {
    const [, v, z] = on(t)
    const low = z - foot / 2 / Math.cos(lean) - 0.1
    for (const e of [-1, 1]) {
      beam(S, [e * 2.2, v - 1.4, 0], [e * 0.9, v, low], 0.36, SITE.legs)
      beam(S, [e * 2.2, v + 1.4, 0], [e * 0.9, v, low], 0.36, SITE.legs)
    }
    beam(S, [-1.7, v, low], [1.7, v, low], 0.4, SITE.legs)
  }
  // Derricks along both sides, their falls made fast to bands about the shaft.
  const lifts = [0.5, 0.62, 0.74, 0.86]
  lifts.forEach((t, j) => {
    const p = on(t)
    for (const e of [-1, 1]) {
      beam(S, [e * 1.25, p[1], p[2] - 1], [e * 1.25, p[1], p[2] + 1], 0.12, SITE.rope)
      const top = Math.max(26, p[2] + 7) + (j % 2) * 1.5
      hoist(
        S,
        {
          foot: [e * (8.5 + (j % 2) * 3.4), p[1] + 2.5 - j * 1.1],
          spread: [0, 1],
          head: [e * 2.3, p[1] + 1.6, top],
        },
        SITE.timber,
        0,
        top - p[2] - 0.6,
        0.34,
      )
    }
  })
  // Guys from its head, to hold it as it comes upright.
  const head = on(0.95)
  for (const e of [-1, 1]) beam(S, head, [e * 13, 24, 0.4], 0.1, SITE.rope)
  if (d.strip) noonLine(S.sub(0, 0, -d.turn), d as Gnomon, 6, 20)
  clutter(S, () => {
    for (let j = 0; j < 4; j++)
      stack(S.sub(-18 + (j % 2) * 5, 14 + Math.floor(j / 2) * 3), TRAVERTINE, 3, 2, j * 7)
    for (let j = 0; j < 3; j++)
      block(S.sub(13 + j * 2, 15, lag(j)), TRAVERTINE, -0.7, 0.7, -0.4, 0.4, 0.1, 0.8)
    timbers(S.sub(20, 6, 0.3), 9, 4)
    timbers(S.sub(22, 10, 0.2), 8, 6)
    shed(S.sub(-22, 7, 0.3))
    cart(S.sub(8, 19, 2.6), false, 3)
  })
}

/** A bank of earth rising from v1 to z at v0, faced with timber at its head. */
function bank(S: Site, v0: number, v1: number, z: number) {
  const [w, foot] = [2.6, 4.4]
  const n = 10
  const p = (t: number, e: number, low: boolean): number[] => {
    const v = v1 + (v0 - v1) * t
    const h = z * t
    return low ? [e * (w + (foot * h) / z), v, -0.6] : [e * w, v, h + 0.03]
  }
  for (let k = 0; k < n; k++) {
    const [a, b] = [k / n, (k + 1) / n]
    S.quad(p(a, -1, false), p(a, 1, false), p(b, 1, false), p(b, -1, false), COL.earth)
    for (const e of [-1, 1])
      S.quad(p(a, e, true), p(b, e, true), p(b, e, false), p(a, e, false), COL.pit)
    // Timbers across it for the sledge.
    const [, v, h] = p(b, 0, false)
    beam(S, [-w + 0.3, v, h + 0.06], [w - 0.3, v, h + 0.06], 0.22, SITE.timber)
  }
  planks(
    S,
    [
      [-w - foot, v0],
      [-w, v0],
      [w, v0],
      [w + foot, v0],
    ],
    -0.2,
    0.6,
    5,
  )
  S.quad([-w, v0, 0], [w, v0, 0], [w, v0, z], [-w, v0, z], COL.plank[1])
  for (const e of [-1, 1])
    S.tri([e * w, v0, 0], [e * (w + foot), v0, 0], [e * w, v0, z], COL.pit)
}
