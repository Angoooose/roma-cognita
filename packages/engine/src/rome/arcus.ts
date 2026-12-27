/**
 * Augustus's arch beside the temple of Caesar, for the standards the Parthians gave back, and
 * his golden milestone at the other end of the Forum.
 *
 * Known of the arch: its footings and some of its marble. Three ways, a middle one of 4.05 m
 * and sides of 2.55, its inner piers 2.95 m wide and its outer 1.35 (Platner and Ashby,
 * Arcus Augusti, p. 34); the middle a high Corinthian arch with an attic and a quadriga, the
 * sides lower, columns under a gable, a Parthian on each (coins; Gorski and Packer 2015,
 * pp. 305–307). Guessed: the heights but for the middle way's, and its two years' works.
 *
 * Of the milestone: a round marble foot, and a shaft with holes for a sheath of metal (Gorski
 * and Packer, ch. 8). Guessed: its height and what was on the sheath, drawn as plain bands.
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { C, RAW } from './builder.ts'
import { cart } from './harbour.ts'
import { parthian, quadriga } from './statues.ts'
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

export interface Parthicus {
  /** The middle way's width and height, a side way's width. */
  middle: [number, number]
  side: number
  /** The inner and the outer piers' widths. */
  piers: [number, number]
}

/** The heights: the middle's order, its entablature and attic; the sides' columns and theirs. */
const [ORDER, BEAM, ATTIC] = [7.4, 1.2, 2.5]
const [LOW, SILL] = [4.6, 0.75]
const YEARS = 2

const lines = (d: Parthicus) => {
  const a = d.middle[0] / 2
  const b = a + d.piers[0]
  return { a, b, c: b + d.side, e: b + d.side + d.piers[1] }
}

export function parthicus(
  F: Frame,
  d: Parthicus,
  _w: number,
  l: number,
  face: THREE.Color,
) {
  const { b } = lines(d)
  middle(F, d, l, face)
  const z = ORDER + BEAM + ATTIC
  // Its inscription, a sunk panel on both faces.
  for (const s of [-1, 1]) {
    const v = s * (l / 2 + 0.02)
    F.quad(
      [-b * 0.72 * s, v, z - ATTIC + 0.55],
      [b * 0.72 * s, v, z - ATTIC + 0.55],
      [b * 0.72 * s, v, z - 0.5],
      [-b * 0.72 * s, v, z - 0.5],
      C.travertine,
    )
  }
  F.box(-b - 0.3, b + 0.3, -l / 2 - 0.3, l / 2 + 0.3, z - 0.25, z, face, face, true)
  F.box(-1.9, 1.9, -l / 2 + 0.3, l / 2 - 0.3, z, z + 0.35, face)
  quadriga(F.sub(0, -0.7), z + 0.35, 1.5, PART.gilt)
  sides(F, d, l, face)
}

/** The middle arch to the top of its attic. */
function middle(F: Frame, d: Parthicus, l: number, face: THREE.Color, attic = true) {
  const { a, b } = lines(d)
  const h = l / 2
  for (const s of [-1, 1])
    F.box(s > 0 ? a : -b, s > 0 ? b : -a, -h, h, -F.deep, ORDER, face)
  const crown = d.middle[1]
  F.arch(-a, a, -h, l, crown - a, crown, ORDER, face, C.travertine)
  // A pair of half-columns on pedestals on each pier, either face.
  for (const s of [-1, 1])
    for (const e of [-1, 1])
      for (const u of [a + 0.5, b - 0.5]) {
        F.box(e * u - 0.45, e * u + 0.45, s * h - 0.35, s * h + 0.35, 0, 1.3, face)
        F.column(e * u, s * h, 0.62, 1.3, ORDER - 1.3, 'corinthian', face)
      }
  const over = (z0: number, z1: number, o: number) =>
    F.box(-b - o, b + o, -h - o, h + o, z0, z1, face, face, true)
  over(ORDER, ORDER + BEAM * 0.7, 0.3)
  over(ORDER + BEAM * 0.7, ORDER + BEAM, 0.6)
  if (attic) F.box(-b, b, -h, h, ORDER + BEAM, ORDER + BEAM + ATTIC, face)
}

/** The lower ways at its sides: two columns, a beam and a gable, a Parthian on each peak. */
function sides(F: Frame, d: Parthicus, l: number, face: THREE.Color, crowned = true) {
  const { b, c, e } = lines(d)
  const h = l / 2 - 0.55
  for (const s of [-1, 1]) {
    const [u0, u1] = s > 0 ? [c, e] : [-e, -c]
    F.box(u0, u1, -h, h, -F.deep, LOW, face)
    for (const t of [-1, 1])
      for (const u of [b + 0.36, c + 0.36]) {
        F.box(s * u - 0.4, s * u + 0.4, t * h - 0.4, t * h + 0.4, 0, SILL, face)
        F.column(s * u, t * h, 0.56, SILL, LOW - SILL, 'doric', face)
      }
    const [p, q] = s > 0 ? [b, e + 0.25] : [-e - 0.25, -b]
    F.box(p, q, -h - 0.35, h + 0.35, LOW, LOW + 0.85, face, face, true)
    // Its gable, facing both ways.
    const [z, m, top] = [LOW + 0.85, (p + q) / 2, LOW + 0.85 + (q - p) * 0.2]
    for (const v of [-h - 0.35, h + 0.35]) F.tri([p, v, z], [q, v, z], [m, v, top], face)
    F.quad(
      [p, -h - 0.35, z],
      [p, h + 0.35, z],
      [m, h + 0.35, top],
      [m, -h - 0.35, top],
      face,
    )
    F.quad(
      [m, -h - 0.35, top],
      [m, h + 0.35, top],
      [q, h + 0.35, z],
      [q, -h - 0.35, z],
      face,
    )
    if (!crowned) continue
    F.box(m - 0.42, m + 0.42, -0.42, 0.42, top - 0.3, top + 0.35, face)
    parthian(F, m, 0, top + 0.35, 2.1, PART.statue, PART.statue, true)
  }
}

export function parthicusWorks(
  F0: Frame,
  d: Parthicus,
  w: number,
  l: number,
  face: THREE.Color,
) {
  const { a, b, c, e } = lines(d)
  const h = l / 2
  yearly(F0, YEARS, (F: Site, i) => {
    dirt(F, [-w / 2 - 2, w / 2 + 2, -h - 2.4, h + 5], 2)
    if (i === 0) {
      // Its footing, and the piers going up on it.
      flat(
        F,
        [
          [-e - 0.3, -h - 0.4],
          [e + 0.3, -h - 0.4],
          [e + 0.3, h + 0.4],
          [-e - 0.3, h + 0.4],
        ],
        0.12,
        RAW.ashlar,
        C.travertine,
      )
      const n = (k: number) => [9, 6, 5, 3][k]
      const piers: [number, number, number][] = [
        [-b, -a, 0],
        [a, b, 1],
        [-e, -c, 2],
        [c, e, 3],
      ]
      for (const [u0, u1, k] of piers) {
        const t = k > 1 ? h - 0.55 : h
        rising(F, [u0, u1, -t, t], 0.12, n(k), 14, k > 1 ? 0.33 : 0.52, face, k * 7)
      }
    } else {
      middle(F, d, l, face, false)
      sides(F, d, l, face, false)
      rising(F, [-b, b, -h, h], ORDER + BEAM, 2, 4, ATTIC / 4, face, 4)
    }
    clutter(F, () => {
      if (i === 0) {
        hoist(
          F,
          { foot: [-0.6, h + 4], spread: [1, 0], head: [-3, h - 1, 9.5] },
          face,
          0,
          3.4,
          0.4,
        )
        scaffold(F, ringFaces([-b, -a, -h, h], 0.9, [true, true, true, true]), 0, 5.6)
      } else {
        const crown = d.middle[1]
        centering(F, -a, a, -h, l, crown - a, crown - 0.1)
        for (const u of [-a + 0.25, a - 0.25])
          for (const v of [-h + 0.4, 0, h - 0.4])
            beam(F, [u, v, 0], [u, v, crown - a], 0.2, SITE.timber)
        scaffold(
          F,
          ringFaces([-b, b, -h, h], 1.5, [false, false, true, true]),
          0,
          ORDER + BEAM + ATTIC + 0.6,
        )
        hoist(
          F,
          { foot: [6.4, h + 4.4], spread: [1, 0], head: [1.6, h - 0.8, 14.5] },
          face,
          0,
          3.2,
          0.4,
        )
      }
      for (let k = 0; k < 4 - i * 2; k++)
        stack(F.sub(-7 + k * 3.6, h + 2.6 + (k % 2), 0.1 * k), face, 3, 1 + (k % 2), k + i)
      heap(F.sub(e - 0.6, h + 2.6), 1.1, 0.6, COL.chips, 5)
      cart(F.sub(-e + 0.4, h + 4.2, 0.3), i === 0, 3)
    })
  })
}

export interface Miliarium {
  h: number
}

/** The golden milestone: a round foot of marble, and a shaft sheathed in gilded bronze. */
export function miliarium(
  F: Frame,
  d: Miliarium,
  w: number,
  _l: number,
  face: THREE.Color,
) {
  const r = w / 2
  F.drum(0, 0, r, r, -F.deep, 0.3, 24, C.travertine)
  F.drum(0, 0, r * 0.86, r * 0.76, 0.3, 0.7, 24, face)
  F.drum(0, 0, r * 0.7, r * 0.7, 0.7, 1.05, 24, face)
  const [s, z0, z1] = [r * 0.42, 1.05, 1.05 + d.h]
  F.drum(0, 0, s * 1.2, s * 1.05, z0, z0 + 0.2, 20, PART.gilt)
  F.drum(0, 0, s, s * 0.94, z0 + 0.2, z1 - 0.24, 20, PART.gilt)
  for (const t of [0.3, 0.52, 0.74]) {
    const z = z0 + d.h * t
    F.drum(0, 0, s * 1.08, s * 1.08, z, z + 0.09, 20, PART.bronze)
  }
  F.drum(0, 0, s, s * 1.3, z1 - 0.24, z1 - 0.1, 20, PART.gilt)
  F.drum(0, 0, s * 1.3, s * 1.3, z1 - 0.1, z1, 20, PART.gilt)
}
