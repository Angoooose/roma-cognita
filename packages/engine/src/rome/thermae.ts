/**
 * The Baths of Agrippa and their works: the laconicum, a round room of dry heat, and the
 * exercise ground Dio names with it, of 25 BCE (53.27.1); and the whole baths, once the Aqua
 * Virgo brought them water in 19 (Digital Augustan Rome and Platner & Ashby infer the date).
 *
 * Little of the first building survives, some walls of squared stone and reticulate
 * (Kontokosta 2019), and its plan is known only from the later ones on the site: vaulted rooms
 * of several shapes about a round domed one, to no symmetry, the hot room probably west of it
 * (Platner & Ashby, Thermae Agrippae). They are laid out here to that. The round room has the
 * proportions Vitruvius gives a laconicum (5.10.5): as high to the spring of its dome as it
 * is wide, an opening in the crown and a bronze disc hung in it on chains to let out the heat.
 * Lysippus' bronze of a man scraping himself stood before the baths (Pliny, NH 34.62).
 *
 * Guessed: every room's size, place and height, the court's columns and trees, the furnaces,
 * and all of the works.
 */
import * as THREE from 'three/webgpu'
import { Frame, hall, PART, quadriporticus } from './architecture.ts'
import { dome } from './bath.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { athlete } from './statues.ts'
import { beam, lag, roundFaces, scaffold, SITE_COLOURS as SITE } from './works.ts'
import {
  ashlar,
  clutter,
  COL,
  coursed,
  flat,
  heap,
  pit,
  rising,
  shed,
  type Site,
  stack,
  trodden,
  yearly,
} from './worksite.ts'

export interface Thermae {
  /** The round room: its centre, its inner radius, and its walls' thickness, metres. */
  round: { at: Pt; r: number; wall: number }
  /** The exercise court before it: across and along, its middle along, and its porticoes. */
  court: { w: number; l: number; at: number; depth: number; h: number }
  /** Whether it is the whole baths, or as they were before the aqueduct. */
  whole?: boolean
}

const STUCCO = new THREE.Color('#E6DCC8')
const MORTAR = new THREE.Color('#C6B19F')
const SOOT = new THREE.Color('#5A5048')
const LOGS = [new THREE.Color('#9A7E60'), new THREE.Color('#8A7056')]
const WALL = 1.1
const TAU = Math.PI * 2

/**
 * The rooms about the round one, from and to across and along, their walls' height, which
 * way their vault runs, and in which order they were begun: the undressing room, two warm
 * rooms, the hot room with its niche to the west, the cold room, and the service rooms.
 */
interface Room {
  r: [number, number, number, number]
  h: number
  along: 'u' | 'v'
  order: number
  roof: 'vault' | 'tiles' | 'cross'
  niche?: 'west' | 'south'
}
const ROOMS: Room[] = [
  { r: [12.5, 31, 1, 16], h: 9.5, along: 'v', order: 0, roof: 'tiles' },
  { r: [12.5, 31, -18, 1], h: 12, along: 'u', order: 1, roof: 'cross' },
  { r: [-30, -12.5, -10, 12], h: 11.5, along: 'u', order: 0, roof: 'vault', niche: 'west' },
  { r: [-12.5, 12.5, -28, -11.5], h: 10, along: 'u', order: 2, roof: 'vault' },
  { r: [-28, -12.5, -27, -10], h: 8.5, along: 'v', order: 1, roof: 'vault' },
  { r: [-10, 14, -45, -28], h: 9, along: 'u', order: 3, roof: 'vault', niche: 'south' },
  { r: [14, 31, -40, -18], h: 7.5, along: 'v', order: 2, roof: 'tiles' },
]

export function thermae(
  F: Frame,
  d: Thermae,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const whole = !!d.whole
  F.box(-w / 2, w / 2, whole ? -l / 2 : d.round.at[1] - 13, l / 2, -F.deep, 0.12, COL.chips)
  gymnasium(F, d, face, shade)
  laconicum(F, d, face)
  if (!whole) {
    // Its porch from the court, and its furnace behind.
    hall(
      F,
      -5,
      5,
      d.round.at[1] + d.round.r + 0.4,
      d.court.at - d.court.l / 2,
      0,
      5.4,
      STUCCO,
      { along: 'v' },
    )
    furnace(F.sub(d.round.at[0], d.round.at[1] - d.round.r - d.round.wall, Math.PI), 4)
    return
  }
  hall(
    F,
    -7,
    7,
    d.round.at[1] + d.round.r + 0.4,
    d.court.at - d.court.l / 2,
    0,
    8.6,
    STUCCO,
    { along: 'v' },
  )
  for (const m of ROOMS) room(F, m, face)
  service(F, w, l)
}

/** The exercise court, with porticoes round it, planted; the scraping man before its gate. */
function gymnasium(F: Frame, d: Thermae, face: THREE.Color, shade: THREE.Color) {
  const { w, l, at, depth, h } = d.court
  const S = F.sub(0, at)
  quadriporticus(S, w, l, {
    depth,
    h,
    order: 'ionic',
    face,
    shade,
    court: PART.earth,
    sides: [true, true, true, true],
    gate: 5,
  })
  for (const u of [-1, 1])
    for (let k = -1; k <= 1; k++)
      S.tree(u * (w / 2 - depth - 4), k * (l / 4.4), 2.5, 'plane', 0.1)
  // On a base before the way in (Pliny, NH 34.62).
  const v = l / 2 + 3.2
  S.box(-1.1, 1.1, v - 1.1, v + 1.1, -F.deep, 1.8, face)
  S.box(-1.25, 1.25, v - 1.25, v + 1.25, 1.6, 1.85, face)
  athlete(S, 0, v, 1.85, 2.3, PART.bronze, 1)
}

/** The round room: its drum, buttressed, its stepped dome with the eye and the disc. */
function laconicum(F: Frame, d: Thermae, face: THREE.Color) {
  const { at, r, wall } = d.round
  const R = r + wall
  const spring = r * 2
  const S = F.sub(at[0], at[1])
  S.drum(0, 0, R, R, -F.deep, spring, 44, STUCCO, null, 0, TAU, true)
  S.ring(0, 0, R - 0.2, R + 0.3, 0, 0.8, 44, C.tufaYellow)
  S.ring(0, 0, R - 0.2, R + 0.45, spring - 0.6, spring, 44, face)
  for (let k = 0; k < 8; k++) {
    const Q = S.sub(0, 0, (TAU * (k + 0.5)) / 8)
    Q.box(-0.8, 0.8, R - 0.2, R + 0.5, 0.8, spring - 0.6, STUCCO)
  }
  // Rings of concrete at its haunches, then the shell.
  for (let k = 0; k < 4; k++)
    S.drum(
      0,
      0,
      R - k * 0.75,
      R - k * 0.75,
      spring,
      spring + 0.8 * (k + 1),
      44,
      MORTAR,
      MORTAR,
    )
  const rise = r * 0.86
  dome(S, 0, 0, r + 0.55, spring, rise + 0.5, MORTAR, 1.5, TAU, 40)
  const eye = spring + (rise + 0.5) * Math.sqrt(1 - (1.5 / (r + 0.55)) ** 2)
  S.ring(0, 0, 1.5, 1.95, eye - 0.25, eye + 0.25, 24, face)
  S.drum(0, 0, 1.5, 1.5, eye - 0.3, eye - 0.2, 24, SOOT)
  // The disc, let down a little, on its three chains.
  S.drum(0, 0, 0.95, 0.95, eye - 0.06, eye + 0.04, 20, PART.bronze)
  for (let k = 0; k < 3; k++) {
    const a = (TAU * k) / 3
    beam(
      S,
      [Math.cos(a) * 0.9, Math.sin(a) * 0.9, eye],
      [0, 0, eye + 1.7],
      0.06,
      PART.bronze,
    )
    beam(
      S,
      [Math.cos(a) * 1.7, Math.sin(a) * 1.7, eye + 0.2],
      [0, 0, eye + 1.75],
      0.1,
      PART.bronze,
    )
  }
}

function room(F: Frame, m: Room, face: THREE.Color) {
  const [u0, u1, v0, v1] = m.r
  const { h } = m
  if (m.roof === 'tiles')
    hall(F, u0, u1, v0, v1, 0, h, STUCCO, { along: m.along, windows: 3, acroteria: false })
  else {
    F.box(u0, u1, v0, v1, -F.deep, h, STUCCO, MORTAR)
    if (m.roof === 'vault') vault(F, m.r, h, m.along)
    else {
      // Three bays of crossing vaults, each with its lunettes.
      const n = 3
      vault(F, m.r, h, m.along)
      for (let k = 0; k < n; k++) {
        const a = u0 + ((u1 - u0) * k) / n
        vault(F, [a + 0.4, a + (u1 - u0) / n - 0.4, v0, v1], h, 'v', 0.55)
      }
    }
  }
  F.box(u0 - 0.2, u1 + 0.2, v0 - 0.2, v1 + 0.2, h - 0.35, h, face, null, true)
  F.box(
    u0 - 0.15,
    u1 + 0.15,
    v0 - 0.15,
    v1 + 0.15,
    -F.deep,
    0.7,
    C.tufaYellow,
    C.tufaYellow,
  )
  lights(F, m)
  if (m.niche) niche(F, m)
}

/** Windows high in a room's outer walls: small in the hot rooms, for they were kept dim. */
function lights(F: Frame, m: Room) {
  const [u0, u1, v0, v1] = m.r
  const [z0, z1] = [m.h * 0.62, m.h * 0.82]
  const n = Math.max(2, Math.round((v1 - v0) / 5))
  const out = u0 < -20 ? u0 - 0.04 : u1 > 20 ? u1 + 0.04 : null
  if (out !== null)
    for (let k = 0; k < n; k++) {
      const v = v0 + ((v1 - v0) * (k + 0.5)) / n
      if (m.niche === 'west' && Math.abs(v - (v0 + v1) / 2) < 5) continue
      F.quad(
        [out, v - 0.65, z0],
        [out, v + 0.65, z0],
        [out, v + 0.65, z1],
        [out, v - 0.65, z1],
        PART.dark,
      )
    }
}

/** A half-round niche on a room's west or south wall, under its own half dome, with its windows. */
function niche(F: Frame, m: Room) {
  const [u0, u1, v0, v1] = m.r
  const west = m.niche === 'west'
  const [u, v] = west ? [u0, (v0 + v1) / 2] : [(u0 + u1) / 2, v0]
  const r = west ? 3.3 : 4.8
  const S = F.sub(u, v, west ? -Math.PI / 2 : Math.PI)
  const h = m.h * 0.72
  S.drum(0, 0, r, r, -F.deep, h, 16, STUCCO, null, 0, Math.PI, true)
  S.drum(0, 0, r + 0.2, r + 0.2, h - 0.4, h, 16, STUCCO, MORTAR, 0, Math.PI)
  const N = 12
  for (let k = 0; k < N; k++)
    for (let j = 0; j < 4; j++) {
      const at = (a: number, e: number) => {
        const [x, y] = [(Math.PI * a) / N, (Math.PI / 2) * (e / 4)]
        return [
          Math.cos(x) * Math.cos(y) * r,
          Math.sin(x) * Math.cos(y) * r,
          h + Math.sin(y) * r * 0.62,
        ]
      }
      S.quad(at(k, j), at(k + 1, j), at(k + 1, j + 1), at(k, j + 1), MORTAR)
    }
  for (const a of [0.25, 0.5, 0.75]) {
    const Q = S.sub(0, 0, Math.PI / 2 - Math.PI * a)
    Q.quad(
      [-0.7, r + 0.03, h * 0.45],
      [0.7, r + 0.03, h * 0.45],
      [0.7, r + 0.03, h * 0.78],
      [-0.7, r + 0.03, h * 0.78],
      PART.dark,
    )
  }
}

/** A barrel vault's back over a room, its ends closed by its walls. */
function vault(
  F: Frame,
  [u0, u1, v0, v1]: Room['r'],
  h: number,
  along: 'u' | 'v',
  high = 1,
) {
  const [a0, a1, c0, c1] = along === 'v' ? [v0, v1, u0, u1] : [u0, u1, v0, v1]
  const P = (a: number, c: number, z: number) => (along === 'v' ? [c, a, z] : [a, c, z])
  const N = 12
  const rise = Math.min(4.2, (c1 - c0) * 0.3) * high
  const arc = (k: number) => {
    const g = Math.PI * (1 - k / N)
    return [(c0 + c1) / 2 + (Math.cos(g) * (c1 - c0)) / 2, h + Math.sin(g) * rise]
  }
  for (let k = 0; k < N; k++) {
    const [p, q] = [arc(k), arc(k + 1)]
    F.quad(
      P(a0, p[0], p[1]),
      P(a1, p[0], p[1]),
      P(a1, q[0], q[1]),
      P(a0, q[0], q[1]),
      MORTAR,
    )
    for (const a of [a0, a1])
      F.tri(P(a, (c0 + c1) / 2, h), P(a, p[0], p[1]), P(a, q[0], q[1]), STUCCO)
  }
}

/** A stoke-hole under its lean-to, black with smoke; its front along +v. */
function furnace(F: Frame, w: number) {
  F.box(-w / 2, w / 2, -0.4, 3, -F.deep, 2.4, C.tufaYellow, null)
  F.quad(
    [-w / 2 - 0.3, 3.3, 2.4],
    [w / 2 + 0.3, 3.3, 2.4],
    [w / 2 + 0.3, -0.4, 3.5],
    [-w / 2 - 0.3, -0.4, 3.5],
    C.roof,
  )
  F.quad([-0.8, 3.03, 0], [0.8, 3.03, 0], [0.8, 3.03, 1.7], [-0.8, 3.03, 1.7], SOOT)
  F.box(w / 2 - 0.9, w / 2 - 0.3, 0, 0.6, 2.4, 5.4, SOOT)
}

/** The service yard on the south and west: its wall, stoke-holes, wood, and the cistern. */
function service(F: Frame, w: number, l: number) {
  const [a, b, c] = [-w / 2, w / 2, -l / 2]
  F.box(a, b, c, c + 0.6, -F.deep, 3, STUCCO, C.yardWall)
  F.box(a, a + 0.6, c, -13, -F.deep, 3, STUCCO, C.yardWall)
  F.box(b - 0.6, b, c, -40, -F.deep, 3, STUCCO, C.yardWall)
  furnace(F.sub(-24.5, -27, Math.PI), 4.4)
  furnace(F.sub(-16.5, -27, Math.PI), 4.4)
  furnace(F.sub(-28, -14, -Math.PI / 2), 3.6)
  for (let k = 0; k < 7; k++)
    F.box(
      a + 1.4,
      a + 4.4,
      c + 2 + k * 2.4,
      c + 4 + k * 2.4,
      0,
      1.4 + lag(k) * 0.8,
      LOGS[k % 2],
      LOGS[(k + 1) % 2],
    )
  // A cistern on arches, filled from the aqueduct's pipe.
  F.box(17, 31, -53, -43, -F.deep, 5.6, C.tufaYellow, null)
  F.box(16.8, 31.2, -53.2, -42.8, 5.2, 6.4, STUCCO, null, true)
  F.quad(
    [17.6, -52.4, 6.1],
    [30.4, -52.4, 6.1],
    [30.4, -43.6, 6.1],
    [17.6, -43.6, 6.1],
    PART.water,
  )
  for (const [p, q, r, s] of [
    [16.8, 17.6, -53.2, -42.8],
    [30.4, 31.2, -53.2, -42.8],
    [17.6, 30.4, -53.2, -52.4],
    [17.6, 30.4, -43.6, -42.8],
  ])
    F.box(p, q, r, s, 6, 6.4, STUCCO)
}

// --- its works -----------------------------------------------------------------------------

/** The first works, 27–26 BCE: the round room and the court. */
const FIRST = 2
/** The rest of the baths, 22–20, while what stands is used. */
const REST = 3

export function thermaeWorks(
  F: Frame,
  d: Thermae,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  if (F.b.works?.finishing) return rest(F, w, l)
  yearly(F, FIRST, (S, i) => {
    trodden(S, [-w / 2 + 1, w / 2 - 1, -15, l / 2 + 3], 6, (u, v) =>
      Math.max(Math.abs(u) - w / 2, v - l / 2, -11 - v),
    )
    const { at, r, wall } = d.round
    const Q = S.sub(at[0], at[1])
    const R = r + wall
    const spring = r * 2
    const N = 44
    const ring = (k: number): Pt => [
      Math.cos((TAU * k) / N) * R,
      Math.sin((TAU * k) / N) * R,
    ]
    const inside = (k: number): Pt => [
      Math.cos((TAU * k) / N) * r,
      Math.sin((TAU * k) / N) * r,
    ]
    // The drum up in steps round it, each gang at its height.
    for (let k = 0; k < N; k += 4) {
      const z = i ? spring : 1.6 + lag(k + 2) * 2.4 + (k > 20 ? 1.4 : 0)
      const arc = [0, 1, 2, 3, 4].map((j) => k + j)
      coursed(Q, arc.map(ring), -S.deep, z, 0.45, SITE.tufa)
      coursed(Q, arc.map(inside), 0, z, 0.45, SITE.tufa)
      Q.ring(
        0,
        0,
        r,
        R,
        z - 0.06,
        z,
        4,
        SITE.tufa,
        COL.concrete,
        (TAU * k) / N,
        (TAU * (k + 4)) / N,
      )
    }
    flat(
      Q,
      Array.from({ length: N }, (_, k) => inside(k)),
      0.14,
      RAW.earth,
      COL.pit,
    )
    if (i) {
      // The dome's shell half cast, over ribs of timber that show in what is open.
      for (let k = 0; k < 16; k++) {
        const a = (TAU * k) / 16
        const p = (e: number) => [
          Math.cos(a) * Math.cos(e) * r,
          Math.sin(a) * Math.cos(e) * r,
          spring + Math.sin(e) * r * 0.86,
        ]
        for (let j = 0; j < 5; j++)
          beam(Q, p((j / 5) * 1.4), p(((j + 1) / 5) * 1.4), 0.24, SITE.timber)
      }
      for (let k = 0; k < 4; k++)
        Q.ring(
          0,
          0,
          r * Math.cos(k * 0.17),
          R - k * 0.75,
          spring + 0.8 * k,
          spring + 0.8 * (k + 1),
          N,
          MORTAR,
          COL.concrete,
        )
      scaffold(
        Q,
        roundFaces(0, 0, R + 1.6, 12, 1.4).filter((_, k) => k % 6 < 4),
        0,
        spring + 3,
      )
    } else
      scaffold(
        Q,
        roundFaces(0, 0, R + 1.6, 12, 1.4).filter((_, k) => k > 6),
        0,
        6,
      )
    courtUp(S, d, face, shade, i)
    clutter(S, () => {
      const v = d.court.at
      for (let k = 0; k < 3 - i; k++) pit(S.sub(-6 + k * 6, v - 6))
      for (let k = 0; k < 5; k++)
        heap(S.sub(-14 + k * 6, v + 3), 2.4, 1.3, k % 2 ? COL.rubble : COL.pozzolana, k)
      for (let k = 0; k < 4; k++)
        stack(S.sub(-15 + k * 8, v - 13, 0.1 * k), SITE.tufa, 3, 2, k + i)
      cart(S.sub(9, v - 1, 0.4), true, i)
      timbers(S.sub(12, v + 9, 0.2), 9, i)
      shed(S.sub(-16, v + 10, 0.1))
    })
  })
}

/** The court's walls, and in the second year its columns, part roofed. */
function courtUp(S: Site, d: Thermae, face: THREE.Color, _shade: THREE.Color, i: number) {
  const { w, l, at, depth, h } = d.court
  const Q = S.sub(0, at)
  const n = i ? 14 : 4
  for (const [k, r] of (
    [
      [-w / 2 - 0.9, -w / 2, -l / 2, l / 2],
      [w / 2, w / 2 + 0.9, -l / 2, l / 2],
      [-w / 2, -2.5, l / 2, l / 2 + 0.9],
      [2.5, w / 2, l / 2, l / 2 + 0.9],
    ] as [number, number, number, number][]
  ).entries())
    rising(Q, r, 0, n - (k % 2) * 2, 16, (h + 2) / 16, SITE.tufa, k + i * 5, -S.deep)
  if (!i) return
  const m = Math.round((l - 2 * depth) / 3.4)
  for (const s of [-1, 1])
    for (let k = 0; k <= m; k++) {
      const v = -l / 2 + depth + ((l - 2 * depth) * k) / m
      if (s > 0 && k > m * 0.6) continue
      Q.column(s * (w / 2 - depth), v, h / 9, 0.3, h, 'ionic', face)
    }
}

/** The new rooms about the round one, year by year, while it stays in use. */
function rest(F: Frame, w: number, l: number) {
  yearly(F, REST, (S, i) => {
    trodden(S, [-w / 2 - 1, w / 2 + 1, -l / 2 - 2, 17], 5, (u, v) =>
      Math.max(Math.abs(u) - w / 2, -l / 2 - v, v - 16),
    )
    for (const [k, m] of ROOMS.entries()) {
      const [u0, u1, v0, v1] = m.r
      const got = i * 9 + 5 - m.order * 3
      const full = 18
      const c = m.h / full
      if (got <= 0) {
        flat(S, box(u0, u1, v0, v1), 0.12, RAW.earth, COL.pit)
        continue
      }
      const t = WALL
      const up = Math.min(full, got)
      for (const [j, r] of (
        [
          [u0, u1, v0, v0 + t],
          [u0, u1, v1 - t, v1],
          [u0, u0 + t, v0 + t, v1 - t],
          [u1 - t, u1, v0 + t, v1 - t],
        ] as Room['r'][]
      ).entries())
        rising(S, r, 0, up, full, c, SITE.tufa, k * 5 + j + i, -S.deep)
      if (got < 8) {
        // The low pillars its raised floor will lie on.
        for (let a = u0 + 2; a < u1 - 1.4; a += 1.6)
          for (let b = v0 + 2; b < v1 - 1.4; b += 1.6)
            if (m.order < 2)
              S.box(a - 0.18, a + 0.18, b - 0.18, b + 0.18, 0.1, 0.75, PART.brick)
      } else flat(S, box(u0 + t, u1 - t, v0 + t, v1 - t), 0.8, RAW.concrete, COL.concrete)
      if (got < full) continue
      // Its vault: centring, then the concrete on it from one end.
      const across = m.along === 'v' ? u1 - u0 : v1 - v0
      const [a0, a1] = m.along === 'v' ? [v0, v1] : [u0, u1]
      const mid = m.along === 'v' ? (u0 + u1) / 2 : (v0 + v1) / 2
      const rise = m.roof === 'tiles' ? across * 0.11 : Math.min(4.2, across * 0.3) - 0.3
      for (let a = a0 + 1; a < a1; a += 2.2)
        for (let j = 0; j < 8; j++) {
          const p = (x: number) => {
            const g = Math.PI * (1 - x / 8)
            const e = mid + Math.cos(g) * (across / 2 - 0.5)
            const z =
              m.h +
              (m.roof === 'tiles' ? rise * (1 - Math.abs(x / 4 - 1)) : Math.sin(g) * rise)
            return m.along === 'v' ? [e, a, z] : [a, e, z]
          }
          beam(S, p(j), p(j + 1), 0.2, SITE.timber)
        }
      if (m.roof !== 'tiles') {
        const half = a0 + (a1 - a0) * 0.55
        vault(S, m.along === 'v' ? [u0, u1, v0, half] : [u0, half, v0, v1], m.h, m.along)
      }
    }
    scaffold(
      S,
      [
        { a: [-31.6, -26], b: [-31.6, 11], inward: [1, 0], reach: 1.4 },
        { a: [-9, -46.5], b: [13, -46.5], inward: [0, 1], reach: 1.4 },
      ],
      0,
      [4, 9, 12][i],
    )
    ashlar(S, [17, 31, -53, -43], 0, [0.6, 3, 5.6][i], 0.5, SITE.tufa)
    clutter(S, () => {
      for (let k = 0; k < 3; k++) pit(S.sub(-24 + k * 6, -49))
      for (let k = 0; k < 4 - i; k++)
        heap(S.sub(-29 + k * 4, -36), 2.2, 1.2, k % 2 ? COL.rubble : COL.pozzolana, k)
      for (let k = 0; k < 3; k++)
        stack(S.sub(-16, -33 - k * 3.4, 0.1), SITE.tufa, 2, 2, k + i)
      cart(S.sub(-22, -41, 1.2), i < 2, i)
      timbers(S.sub(-2, -51, Math.PI / 2), 9, i)
    })
  })
}

const box = (a: number, b: number, c: number, e: number): Pt[] => [
  [a, c],
  [b, c],
  [b, e],
  [a, e],
]
