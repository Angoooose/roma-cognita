/**
 * The tomb of Marcus Vergilius Eurysaces, the baker, in the fork of the Via Praenestina and the
 * Via Labicana, and its works.
 *
 * Its sides are 8.75, 6.85, 5.80 and 4.05 m, concrete faced with travertine in rows of upright
 * and level cylinders, under a cornice and a frieze of bread being made, with pilasters at the
 * corners and the inscription round it (Platner and Ashby, p. 479). It stands on a base of
 * tufa and travertine (Turismo Roma); its roof is lost. Seen in photographs: a plain course of
 * travertine over the tufa; pairs of upright cylinders between flat slabs; the inscription on
 * the band over them; three rows of round openings; and the frieze.
 *
 * Guessed: its height of about 7 m, its order of parts on the fourth, lost side, the low
 * pyramid of a roof, and its works.
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { C, type Pt } from './builder.ts'
import { cart } from './harbour.ts'
import { hoist, lag, SITE_COLOURS as SITE, scaffold } from './works.ts'
import {
  clutter,
  COL,
  cubes,
  dirt,
  heap,
  pit,
  type Site,
  stack,
  yearly,
} from './worksite.ts'

export interface Pistor {
  /** Its four corners across and along, in order round it. */
  plan: [Pt, Pt, Pt, Pt]
}

/** Heights of its parts' heads, metres. */
const Z = {
  tufa: 0.55,
  base: 1.05,
  tubes: 3.1,
  band: 3.45,
  holes: 6.1,
  frieze: 6.5,
  top: 6.85,
}
const CONCRETE = SITE.core
const LETTER = new THREE.Color('#8F877A')

/** The plan drawn in by `by` metres towards its middle, or out where that is negative. */
function inset(plan: Pt[], by: number): Pt[] {
  const m: Pt = [0, 1].map((k) => plan.reduce((s, p) => s + p[k], 0) / plan.length) as Pt
  return plan.map(([u, v]) => {
    const l = Math.hypot(u - m[0], v - m[1])
    const t = 1 - (by * 1.3) / l
    return [m[0] + (u - m[0]) * t, m[1] + (v - m[1]) * t]
  })
}

/** Each side as a frame facing out of it, u along it, and how long it is. */
function sides(F: Frame, plan: Pt[]): [Frame, number][] {
  const m: Pt = [0, 1].map((k) => plan.reduce((s, p) => s + p[k], 0) / plan.length) as Pt
  return plan.map((p, k) => {
    const q = plan[(k + 1) % plan.length]
    const [u, v] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    const [du, dv] = [q[0] - p[0], q[1] - p[1]]
    const len = Math.hypot(du, dv)
    let n: Pt = [dv / len, -du / len]
    if (n[0] * (u - m[0]) + n[1] * (v - m[1]) < 0) n = [-n[0], -n[1]]
    return [F.sub(u, v, Math.atan2(n[0], n[1])), len]
  })
}

/** Built up to `reach` of its heights. */
function raised(F: Frame, d: Pistor, face: THREE.Color, reach: number) {
  F.prism(inset(d.plan, -0.35), -F.deep, Z.tufa, PART.tufa)
  if (reach >= Z.base) F.prism(inset(d.plan, -0.18), Z.tufa, Z.base, C.travertine)
  if (reach <= Z.base) return
  const core = inset(d.plan, 0.3)
  F.prism(core, Z.base, Math.min(reach, Z.top), CONCRETE)
  for (const [k, [S, len]] of sides(F, d.plan).entries()) lower(S, len, face, k)
  if (reach <= Z.band) return
  for (const [S, len] of sides(F, d.plan)) upper(S, len, face)
  if (reach < Z.top) return
  for (const [k, [S, len]] of sides(F, d.plan).entries()) frieze(S, len, face, k)
  F.prism(inset(d.plan, -0.3), Z.frieze, Z.top, face)
  const eave = inset(d.plan, -0.1)
  const m: Pt = [0, 1].map((k) => eave.reduce((s, p) => s + p[k], 0) / 4) as Pt
  eave.forEach((p, k) => {
    const q = eave[(k + 1) % 4]
    F.tri([...p, Z.top], [...q, Z.top], [...m, Z.top + 0.75], C.travertine)
  })
}

/** Pairs of upright cylinders between slabs, and the inscription over them. */
function lower(S: Frame, len: number, face: THREE.Color, k: number) {
  const b = len / 2
  const pil = 0.42
  const n = Math.max(1, Math.round((len - 2 * pil) / 1.55))
  const w = (len - 2 * pil) / n
  S.box(-b, b, -0.42, -0.2, Z.base, Z.band, face, null)
  for (const s of [-1, 1])
    S.box(s > 0 ? b - pil : -b, s > 0 ? b : -b + pil, -0.4, 0.02, Z.base, Z.band, face)
  for (let j = 0; j < n; j++) {
    const u = -b + pil + w * j
    const r = (w - 0.2) / 4
    for (const e of [0.1 + r, 0.1 + 3 * r])
      S.drum(u + e, -0.2, r, r, Z.base, Z.tubes, 9, face, face, -0.35, Math.PI + 0.35, true)
    if (j) S.box(u - 0.1, u + 0.1, -0.3, 0, Z.base, Z.tubes, face)
  }
  S.box(-b, b, -0.4, 0.06, Z.tubes, Z.band, face, face, true)
  const m = Math.floor((len - 0.5) / 0.2)
  for (let j = 0; j < m; j++) {
    if (lag(j * 5 + k * 31) < 0.2) continue
    const u = -b + 0.35 + j * 0.2
    S.quad(
      [u - 0.05, 0.08, Z.tubes + 0.08],
      [u + 0.05, 0.08, Z.tubes + 0.08],
      [u + 0.05, 0.08, Z.band - 0.07],
      [u - 0.05, 0.08, Z.band - 0.07],
      LETTER,
    )
  }
}

/** Three rows of round openings between corner pilasters with their scrolled heads. */
function upper(S: Frame, len: number, face: THREE.Color) {
  const b = len / 2
  S.box(-b, b, -0.42, 0, Z.band, Z.holes, face)
  for (const s of [-1, 1]) {
    const u = s * (b - 0.36)
    S.box(u - 0.34, u + 0.34, 0, 0.08, Z.band, Z.holes, face)
    S.box(u - 0.4, u + 0.4, 0, 0.13, Z.holes - 0.5, Z.holes - 0.1, face, face, true)
  }
  const n = Math.max(2, Math.round((len - 1.5) / 0.98))
  const [w, h] = [(len - 1.5) / n, (Z.holes - Z.band) / 3]
  const N = 14
  for (let j = 0; j < n; j++)
    for (let i = 0; i < 3; i++) {
      const [u, z] = [-b + 0.75 + w * (j + 0.5), Z.band + h * (i + 0.5)]
      const p = (k: number, r: number, v: number) => {
        const a = (k / N) * Math.PI * 2
        return [u + Math.cos(a) * r, v, z + Math.sin(a) * r]
      }
      for (let k = 0; k < N; k++) {
        S.quad(
          p(k, 0.38, 0.02),
          p(k + 1, 0.38, 0.02),
          p(k + 1, 0.37, 0.09),
          p(k, 0.37, 0.09),
          face,
        )
        S.quad(
          p(k, 0.37, 0.09),
          p(k + 1, 0.37, 0.09),
          p(k + 1, 0.27, 0.09),
          p(k, 0.27, 0.09),
          face,
        )
        S.tri(p(k, 0.27, 0.05), p(k + 1, 0.27, 0.05), [u, 0.03, z], PART.dark)
      }
    }
}

/** The bakery in relief: men at tables, at the ovens, with baskets, too small to tell apart. */
function frieze(S: Frame, len: number, face: THREE.Color, k: number) {
  const b = len / 2
  S.box(-b - 0.04, b + 0.04, -0.4, 0.05, Z.holes, Z.frieze, face, face, true)
  const n = Math.floor(len / 0.3)
  for (let j = 0; j < n; j++) {
    const u = -b + 0.2 + ((len - 0.4) * j) / Math.max(1, n - 1)
    const t = lag(j * 7 + k * 13)
    const h = 0.2 + t * 0.07
    S.box(u - 0.045, u + 0.045, 0.05, 0.1, Z.holes + 0.04, Z.holes + 0.04 + h, PART.statue)
    S.box(
      u - 0.03,
      u + 0.03,
      0.05,
      0.12,
      Z.holes + 0.05 + h,
      Z.holes + 0.11 + h,
      PART.statue,
    )
    if (t > 0.6)
      S.box(u + 0.04, u + 0.24, 0.05, 0.09, Z.holes + 0.12, Z.holes + 0.17, PART.statue)
  }
}

export function pistor(F: Frame, d: Pistor, face: THREE.Color) {
  raised(F, d, face, 99)
}

export function pistorWorks(F: Frame, d: Pistor, face: THREE.Color) {
  yearly(F, 2, (S: Site, i) => {
    dirt(S, [-8.5, 8.5, -8.5, 8.5], 4)
    raised(S, d, face, [Z.band, Z.holes + 0.1][i])
    clutter(S, () => {
      const high = [Z.band, Z.holes][i]
      const out = inset(d.plan, -1.1)
      scaffold(
        S,
        out.map((a, k) => {
          const b = out[(k + 1) % 4]
          const m = [-(a[0] + b[0]) / 2, -(a[1] + b[1]) / 2]
          const l = Math.hypot(m[0], m[1]) || 1
          return { a, b, inward: [m[0] / l, m[1] / l] as Pt, reach: 0.8 }
        }),
        0,
        high + 1,
      )
      hoist(
        S,
        { foot: [6.6, 3.2], spread: [0, 1], head: [1.6, 1.4, high + 4] },
        face,
        0,
        2.6,
        0.35,
      )
      stack(S.sub(-6.6, 4.4, 0.4), face, 2, 2 - i, 3)
      // The cylinders lying ready for the wall.
      for (let k = 0; k < 5 - i * 3; k++)
        S.drum(-6.8 + k * 0.85, 6.9, 0.34, 0.34, 0, 0.9 + lag(k) * 0.5, 9, face)
      heap(S.sub(5.8, -5.8), 1.4, 0.8, COL.rubble, 5)
      if (!i) pit(S.sub(-4, -7.2))
      else cubes(S.sub(-6.6, -5.8, 0.3), 3)
      cart(S.sub(0.5, 7.4, 1.4), !i, 5)
    })
  })
}
