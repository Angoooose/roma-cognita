/**
 * The plain travertine arches of Augustus's last twenty-five years: the Porta Esquilina and the
 * Porta Caelimontana remade as arches in the old wall, and the arch that carried three
 * aqueducts over the Via Tiburtina; and the works of building them.
 *
 * All three still stand in part. The Esquiline gate's middle arch has Corinthian pilasters at
 * its corners, an entablature 2 m high and "a simple cornice" at the spring of the arch
 * (Platner and Ashby, Arcus Gallieni, p. 39); its two side arches are gone. The arch of
 * Dolabella and Silanus is one bay with two plain cornices (Digital Augustan Rome). The arch
 * over the Via Tiburtina carries the channels "in its high attics" (the same), with a bull's
 * head on its keystone (Platner and Ashby, Porta Tiburtina, p. 417).
 *
 * Guessed: the side arches' height, the piers of the Tiburtina, how the arches met the
 * wall either side, and all of their works.
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { cart } from './harbour.ts'
import {
  beam,
  centering,
  hoist,
  ringFaces,
  scaffold,
  SITE_COLOURS as SITE,
} from './works.ts'
import {
  clutter,
  COL,
  dirt,
  flat,
  heap,
  rising,
  type Site,
  stack,
  yearly,
} from './worksite.ts'

export interface Porta {
  /** The opening: how wide, and how high to its crown. */
  span: number
  crown: number
  /** How wide its piers are, and how high the wall over the arch stands to its top cornice. */
  pier: number
  h: number
  /** Its entablature's height, over pilasters at its corners; a cornice alone, without. */
  beam?: number
  /** The openings at its sides: how wide, how high, and the pier beyond each. */
  aisles?: { w: number; h: number; pier: number; top: number; deep: number }
  /** The attic over it, one band for each channel it carries, from the foot up. */
  attic?: number[]
  /** A bull's head on each keystone. */
  bull?: boolean
  /** The old wall made good either side, out to this far from its middle, this high and thick. */
  wall?: { to: number; h: number; thick: number }
}

const YEARS = 2
const LETTERS = new THREE.Color('#A79F90')
const IMPOST = 0.42

/** Half the middle arch with its piers. */
const half = (d: Porta) => d.span / 2 + d.pier

export function porta(F: Frame, d: Porta, l: number, face: THREE.Color) {
  body(F, d, l, face)
  crownOf(F, d, l, face)
  flanks(F, d, face)
  if (d.wall) curtain(F, d, d.wall.h)
}

/** Its piers, arch and voussoirs, to the foot of what crowns it. */
function body(F: Frame, d: Porta, l: number, face: THREE.Color) {
  const [a, b, v] = [d.span / 2, half(d), l / 2]
  const spring = d.crown - a
  const top = d.h - (d.beam ?? 0.5)
  for (const s of [-1, 1]) {
    F.box(s > 0 ? a : -b, s > 0 ? b : -a, -v, v, -F.deep, top, face)
    // The moulding the arch springs from, round the pier.
    F.box(
      s > 0 ? a - 0.16 : -b - (d.aisles ? 0 : 0.1),
      s > 0 ? b + (d.aisles ? 0 : 0.1) : -a + 0.16,
      -v - 0.12,
      v + 0.12,
      spring - IMPOST,
      spring,
      face,
      face,
      true,
    )
  }
  F.arch(-a, a, -v, l, spring, d.crown, top, face, C.travertine)
  voussoirs(F, 0, a, spring, v, 0.75, face)
  if (d.beam)
    // Pilasters at the corners, their base and leafy capital.
    for (const s of [-1, 1])
      for (const e of [-1, 1]) {
        const u = s * (b - 0.5)
        const o = e * v
        const [p, q] = [Math.min(o, o + e * 0.14), Math.max(o, o + e * 0.14)]
        F.box(u - 0.5, u + 0.5, p, q, 0, top, face)
        F.box(u - 0.6, u + 0.6, p - 0.06, q + 0.06, 0, 0.5, face)
        for (const [z, w] of [
          [0.95, 0.5],
          [0.62, 0.58],
          [0.28, 0.66],
        ])
          F.box(u - w, u + w, p - 0.05, q + 0.05, top - z, top - z + 0.3, face, face, true)
      }
}

/** The stones of an arch, standing a little proud of both its faces, the keystone more. */
function voussoirs(
  F: Frame,
  u: number,
  r: number,
  spring: number,
  v: number,
  deep: number,
  face: THREE.Color,
) {
  const n = 13
  for (const s of [-1, 1])
    for (let k = 0; k < n; k++) {
      const [a0, a1] = [(k / n) * Math.PI, ((k + 1) / n) * Math.PI]
      const out = s * (v + (k === (n - 1) / 2 ? 0.12 : 0.05))
      const p = (a: number, q: number) => [
        u + Math.cos(a) * q,
        out,
        spring + Math.sin(a) * q,
      ]
      const col = face.clone().offsetHSL(0, 0, (k % 2 ? -1 : 1) * 0.012)
      F.quad(p(a0, r), p(a1, r), p(a1, r + deep), p(a0, r + deep), col)
    }
}

/** What crowns it: entablature or cornice, and its attics with their channels. */
function crownOf(F: Frame, d: Porta, l: number, face: THREE.Color) {
  const [b, v] = [half(d), l / 2]
  let z = d.h
  if (d.beam)
    F.entablature(-b, b, -v - 0.14, v + 0.14, d.h - d.beam, d.beam, face, 0.45, false, {
      order: 'corinthian',
      plain: true,
    } as never)
  else F.box(-b - 0.28, b + 0.28, -v - 0.28, v + 0.28, d.h - 0.5, d.h, face, face, true)
  for (const h of d.attic ?? []) {
    F.box(-b, b, -v, v, z, z + h - 0.3, face)
    F.box(-b - 0.2, b + 0.2, -v - 0.2, v + 0.2, z + h - 0.3, z + h, face, face, true)
    // Each water's name along it, cut too small to read.
    for (const s of [-1, 1])
      for (let k = 0; k < 2; k++)
        for (let j = 0; j < 22; j++) {
          if ((j * 7 + k * 3) % 6 === 0) continue
          const u = -b * 0.8 + (b * 1.6 * (j + 0.5)) / 22
          const y = z + (h - 0.3) * (0.62 - k * 0.38)
          const o = s * (v + 0.02)
          F.quad(
            [u - 0.07, o, y],
            [u + 0.07, o, y],
            [u + 0.07, o, y + 0.24],
            [u - 0.07, o, y + 0.24],
            LETTERS,
          )
        }
    z += h
  }
  if (d.bull) for (const e of [0, 1]) bull(F.sub(0, 0, e * Math.PI), d.crown + 0.1, v + 0.1)
}

/** A bull's head standing out of a keystone. */
function bull(F: Frame, z: number, v: number) {
  F.box(-0.2, 0.2, v, v + 0.28, z + 0.1, z + 0.62, PART.statue, PART.statue, true)
  F.box(-0.13, 0.13, v, v + 0.4, z - 0.08, z + 0.24, PART.statue, PART.statue, true)
  for (const s of [-1, 1]) {
    beam(
      F,
      [s * 0.15, v + 0.12, z + 0.56],
      [s * 0.42, v + 0.16, z + 0.62],
      0.1,
      PART.statue,
    )
    beam(F, [s * 0.42, v + 0.16, z + 0.6], [s * 0.46, v + 0.2, z + 0.86], 0.07, PART.statue)
  }
}

/** The lower arches at its sides. */
function flanks(F: Frame, d: Porta, face: THREE.Color) {
  const s0 = d.aisles
  if (!s0) return
  const v = s0.deep / 2
  for (const s of [-1, 1]) {
    const a = half(d)
    const m = s * (a + s0.w / 2)
    const e = a + s0.w
    F.box(s > 0 ? e : -e - s0.pier, s > 0 ? e + s0.pier : -e, -v, v, -F.deep, s0.top, face)
    const spring = s0.h - s0.w / 2
    F.arch(m - s0.w / 2, m + s0.w / 2, -v, v * 2, spring, s0.h, s0.top, face, C.travertine)
    voussoirs(F, m, s0.w / 2, spring, v, 0.5, face)
    const [p, q] = s > 0 ? [a, e + s0.pier + 0.2] : [-e - s0.pier - 0.2, -a]
    F.box(p, q, -v - 0.22, v + 0.22, s0.top, s0.top + 0.42, face, face, true)
    F.box(p, q, -v, v, s0.top + 0.42, s0.top + 0.6, face, C.tufa)
  }
}

const edge = (d: Porta) => half(d) + (d.aisles ? d.aisles.w + d.aisles.pier : 0)

/** The old wall's tufa made good up to it. */
function curtain(F: Frame, d: Porta, h: number) {
  const W = d.wall!
  for (const s of [-1, 1]) {
    const [p, q] = s > 0 ? [edge(d), W.to] : [-W.to, -edge(d)]
    if (q - p < 0.3) continue
    F.box(p, q, -W.thick / 2, W.thick / 2, -F.deep, h, PART.tufa)
    if (h < W.h) continue
    // Its battlements carried on.
    F.box(p, q, W.thick / 2 - 0.6, W.thick / 2 + 0.06, h - 0.1, h + 0.7, PART.tufa)
    const n = Math.max(1, Math.floor((q - p) / 2.6))
    for (let k = 0; k < n; k++) {
      const u = p + ((q - p) * (k + 0.5)) / n
      F.box(
        u - 0.6,
        u + 0.6,
        W.thick / 2 - 0.6,
        W.thick / 2 + 0.06,
        h + 0.7,
        h + 1.5,
        PART.tufa,
      )
    }
  }
}

export function portaWorks(F0: Frame, d: Porta, l: number, face: THREE.Color) {
  const [a, b, v, e] = [d.span / 2, half(d), l / 2, edge(d)]
  const c = 0.55
  yearly(F0, YEARS, (F: Site, i) => {
    dirt(F, [-e - 2.5, e + 2.5, -v - 3, v + 6.5], 3)
    if (d.wall) curtain(F, d, d.wall.h * (i ? 1 : 0.55))
    const spring = d.crown - a
    if (i === 0) {
      // The piers on their footings, one ahead of the other.
      flat(
        F,
        [
          [-e - 0.4, -v - 0.4],
          [e + 0.4, -v - 0.4],
          [e + 0.4, v + 0.4],
          [-e - 0.4, v + 0.4],
        ],
        0.1,
        RAW.ashlar,
        C.travertine,
      )
      const full = Math.max(1, Math.round((spring - IMPOST) / c))
      const step = (spring - IMPOST) / full
      const piers: Pt[] = [
        [-b, -a],
        [a, b],
        ...(d.aisles
          ? ([
              [-e, -e + d.aisles.pier],
              [e - d.aisles.pier, e],
            ] as Pt[])
          : []),
      ]
      piers.forEach(([p, q], k) =>
        rising(
          F,
          [p, q, -v, v],
          0,
          Math.max(2, Math.round(full * [0.95, 0.6, 0.5, 0.3][k])),
          full,
          step,
          face,
          k * 9 + 2,
        ),
      )
    } else {
      body(F, d, l, face)
      flanks(F, d, face)
    }
    clutter(F, () => {
      const high = d.h + (d.attic ?? []).reduce((s, h) => s + h, 0)
      if (i) {
        centering(F, -a, a, -v, l, spring, d.crown - 0.08)
        for (const u of [-a + 0.25, a - 0.25])
          for (const w of [-v + 0.4, v - 0.4])
            beam(F, [u, w, 0], [u, w, spring], 0.22, SITE.timber)
        scaffold(
          F,
          ringFaces([-e, e, -v, v], 1.4, [false, false, true, true]),
          0,
          high + 0.8,
        )
      }
      hoist(
        F,
        {
          foot: [b + 1.6, v + 4.6],
          spread: [1, 0],
          head: [b - 1.2, v - 0.6, (i ? high : spring) + 4.4],
        },
        face,
        0,
        3.2,
        0.4,
      )
      for (let k = 0; k < 4 - i * 2; k++)
        stack(
          F.sub(-e + 1 + k * 3.4, v + 3.6 + (k % 2) * 1.4, 0.1 * k),
          face,
          3,
          1 + (k % 2),
          k + i,
        )
      heap(F.sub(e + 1, v + 2.6), 1.2, 0.7, COL.chips, 5)
      cart(F.sub(-e - 0.6, v + 6, 0.3), !i, 3)
    })
  })
}
