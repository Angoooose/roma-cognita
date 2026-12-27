/**
 * The two basilicas of the Forum as the fires of Augustus's time left them: the Aemilia in
 * 14 BCE (Dio 54.24.2) and the Julia some years after. Their rebuildings are in aemilia.ts
 * and iulia.ts.
 *
 * Guessed: all of what still stood. No source describes either ruin. The outlines, the
 * piers and the storeys are the building's own; the roofs have fallen in, the arcades stand
 * in lengths, and the walls are broken off at uneven heights.
 */
import * as THREE from 'three/webgpu'
import { Frame } from './architecture.ts'
import { type Basilica, hallLines } from './basilica.ts'
import { C, type Pt, RAW } from './builder.ts'
import { ASH, burntWall, SMOKED, SOOT } from './hostilia.ts'
import { beam, lag, type Rect, SITE_COLOURS as SITE } from './works.ts'
import { clutter, COL, flat, heap } from './worksite.ts'

const corners = ([u0, u1, v0, v1]: Rect): Pt[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
]
/** Tiles broken and burnt. */
const SHERDS = new THREE.Color('#8A5B47')

/** A basilica burnt out, `share` of what the fire left still standing while it is cleared. */
export function wreck(
  F: Frame,
  d: Basilica,
  w: number,
  l: number,
  face: THREE.Color,
  share = 1,
) {
  const P = d.platform ?? 1
  const { back, front, mid, hallH } = hallLines(d, l)
  const first = d.storeys[0]
  const H = d.storeys.reduce((s, st) => s + st.h, 0)
  const [hu, hv] = [d.nave[1] / 2, d.nave[0] / 2]
  F.box(-w / 2, w / 2, -l / 2, l / 2, -F.deep, P, face)
  F.steps(-w / 2, w / 2, l / 2, l / 2 + Frame.flight(P), 0, P, '+v', face)
  flat(F, corners([-w / 2, w / 2, -l / 2, l / 2]), P + 0.03, RAW.earth, ASH)

  /** How high a piece stands that was `whole` high: in long swells, broken at the top. */
  const left = (s: number, whole: number, best: number) => {
    const swell = 0.5 + 0.5 * Math.sin(s * 0.13 + 1) * Math.cos(s * 0.047 + 0.6)
    return Math.max(0.5, whole * best * share * (0.22 + 0.7 * swell + 0.16 * lag(s)))
  }
  const pier = (u: number, v: number, a: number, b: number, whole: number, s: number) => {
    const h = left(s, whole, 0.8)
    burntWall(F, [u - a, u + a, v - b, v + b], P, whole, 20, P, P + h, s)
  }
  /** A wall in lengths, along u or v. */
  const wall = (
    from: number,
    to: number,
    of: (a: number, b: number) => Rect,
    s0: number,
  ) => {
    const n = Math.max(2, Math.round((to - from) / 1.9))
    for (let k = 0; k < n; k++) {
      const [a, b] = [k, k + 1].map((x) => from + ((to - from) * x) / n)
      const h = left(s0 + a, hallH, 0.92)
      burntWall(F, of(a, b), P, hallH, 26, P, P + h, s0 + k)
    }
  }
  /** A side's arcade: lengths of the lower storey still arched, and single piers between. */
  const arcade = (S: Frame, len: number, bays: number, deep: number, s0: number) => {
    const B = len / bays
    const half = Math.min(B * 0.18, 1.3)
    const keeps = (k: number) =>
      k >= 0 && k < bays && Math.sin((k + s0) * 0.9) + Math.sin((k + s0) * 0.37) > 0.45
    for (let k = 0; k < bays; k++) {
      if (share < 1 || !keeps(k)) continue
      S.arcade(
        -len / 2 + k * B,
        -len / 2 + (k + 1) * B,
        0,
        deep,
        P,
        [{ ...first, deep }],
        B,
        SMOKED,
        SOOT,
        undefined,
        0,
        SMOKED,
        false,
      )
    }
    for (let k = 0; k <= bays; k++) {
      if (share === 1 && (keeps(k) || keeps(k - 1))) continue
      const u = Math.min(Math.max(-len / 2 + k * B, -len / 2 + half), len / 2 - half)
      const h = left(k * 5 + s0, H, 0.72)
      burntWall(S, [u - half, u + half, 0, deep], P, H, 24, P, P + h, k + s0)
    }
  }

  const row = d.tabernae
  if (row) {
    const t = 1.1
    wall(-w / 2, w / 2, (a, b) => [a, b, back, back + t], 5)
    wall(-w / 2, w / 2, (a, b) => [a, b, front - t, front], 61)
    wall(back + t, front - t, (a, b) => [-w / 2, -w / 2 + t, a, b], 113)
    wall(back + t, front - t, (a, b) => [w / 2 - t, w / 2, a, b], 171)
    const bays = row.n + row.passages.length
    const vS = l / 2 - (d.depth ?? 5)
    for (let k = 0; k <= bays; k++) {
      const u = Math.min(Math.max(-w / 2 + (k * w) / bays, -w / 2 + 0.45), w / 2 - 0.45)
      const h = left(k * 9 + 31, first.h, 0.9)
      burntWall(F, [u - 0.45, u + 0.45, front, vS], P, first.h, 15, P, P + h, k + 7)
    }
    arcade(F.sub(0, l / 2, Math.PI), w, bays, first.deep ?? 1.7, 3)
    // The stumps of the nave's columns.
    for (const e of [-1, 1])
      for (let k = 0; k < 16; k++) {
        const [u, v] = [hu - (2 * hu * k) / 15, mid + e * hv]
        const h = left(k * 7 + e * 3, 8, 0.8)
        F.drum(u, v, 0.43, 0.42, P, P + h, 10, k % 3 ? SMOKED : SOOT)
      }
  } else {
    const n = (len: number) => Math.round(len / d.bay)
    arcade(F.sub(0, l / 2, Math.PI), w, n(w), 2, 3)
    arcade(F.sub(0, -l / 2, 0), w, n(w), 2, 9)
    arcade(F.sub(w / 2, 0, -Math.PI / 2), l, n(l), 2, 14)
    arcade(F.sub(-w / 2, 0, Math.PI / 2), l, n(l), 2, 22)
    for (const [r, v] of [-2 * hv, -hv, hv, 2 * hv].entries())
      for (let k = 0; k <= 14; k++)
        pier(-hu + (2 * hu * k) / 14, v, 0.8, 0.8, H, k * 4 + r * 17)
  }

  clutter(F, () => {
    // The roofs where they fell: tiles, ash and burnt beams, thickest down the nave.
    for (let k = 0; k < 26; k++) {
      const u = (lag(k + 3) - 0.5) * (w - 8)
      const v = mid + (lag(k + 40) - 0.5) * (front - back - 6)
      const r = (1.7 + lag(k + 8) * 1.8) * (0.5 + share / 2)
      const col = [ASH, SITE.rubble, SHERDS][k % 3]
      heap(F.sub(u, v, lag(k) * 3), r, r * 0.42, col, k, P, RAW.concrete)
    }
    for (let k = 0; k < 34 * share; k++) {
      const a = lag(k + 11) * Math.PI
      const u = (lag(k + 21) - 0.5) * 2 * hu
      const v = mid + (lag(k + 31) - 0.5) * 2 * hv
      const r = 2 + lag(k + 41) * 3.4
      const [du, dv] = [Math.cos(a) * r, Math.sin(a) * r * 0.7]
      beam(
        F,
        [u - du, v - dv, P + 0.3],
        [u + du, v + dv, P + 0.6 + lag(k + 51) * 2.6],
        0.34,
        SITE.charred,
      )
    }
    // Thrown out before its front.
    const v0 = l / 2 + Frame.flight(P)
    for (let k = 0; k < 6; k++)
      heap(
        F.sub(-w * 0.42 + k * w * 0.165, v0 + 1.6 + lag(k) * 1.2, k),
        1.5 + lag(k + 5),
        0.7,
        [COL.rubble, ASH, SHERDS][k % 3],
        k + 60,
      )
  })
}

/** What a basilica's fire left, for the rest of the year and until its rebuilding begins. */
export const basilicaBurnt = (
  F: Frame,
  d: Basilica,
  w: number,
  l: number,
  face: THREE.Color,
) => wreck(F, d, w, l, face)

/** Tiles stacked for a roof, `n` rows. */
export function tileStacks(F: Frame, n: number) {
  for (let k = 0; k < n; k++)
    F.box(-2.4 + k * 0.85, -1.7 + k * 0.85, -0.9, 0.9, 0, 0.62, C.roofTemple)
}
