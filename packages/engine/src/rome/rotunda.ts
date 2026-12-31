/**
 * Round tombs of Augustus's time outside the gates, and their works: the tomb of Marcus Lucilius
 * Paetus on the Via Salaria, and the one called the Casa Tonda on the Via Labicana.
 *
 * Paetus's is a drum 34.9 m across (Digital Augustan Rome) faced in travertine between two
 * cornices with dentils, a marble panel with his and his sister's names in the middle of the
 * front (Sovrintendenza Capitolina). Its courses, two plain and one moulded under four of
 * smooth-edged blocks, are as Wikipedia in Italian describes them, unconfirmed. Over it was a
 * mound of earth (Digital Augustan Rome), probably a cone that may have reached 16 m
 * (Sovrintendenza Capitolina). The Casa Tonda was "a cylinder (diam. 20 m) mounted on a square base (24 m)"
 * (Digital Augustan Rome), and nothing over that is known.
 *
 * Guessed: the Casa Tonda's heights, stone, cornice, mound and door; what grew on either mound;
 * and the years of both and what each had reached.
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { CARVED, type Pt, RAW, SKIN, STONE } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { hoist, lag, roundFaces, scaffold, SITE_COLOURS as SITE } from './works.ts'
import {
  ashlar,
  at,
  clutter,
  COL,
  flat,
  heap,
  moulded,
  pit,
  runs,
  shed,
  type Site,
  stack,
  trodden,
  yearly,
} from './worksite.ts'

export interface Rotunda {
  /** Its drum's radius, its height over what it stands on, and its top's cone. */
  r: number
  drum: number
  mound: number
  /** A square base under it: how wide, how high. */
  base?: { w: number; h: number }
  /** Its courses, the plain ones at the foot counted in, and the stone's. */
  courses: number
  /** The panel with its owner's name, on its front: how wide, how high. */
  panel?: Pt
  /** The way in: on its front, or behind. */
  door: 'front' | 'back'
  bushes: number
}

const TAU = Math.PI * 2
const N = 60
const TURF = new THREE.Color('#ffffff')
const CUT = new THREE.Color('#9C968A')
const FRONT = Math.PI / 2

interface Stage {
  /** Courses of its facing at its lowest and highest places round it. */
  low: number
  high: number
  cornice: number
  /** How far its concrete and earth have risen, of the drum, and of the mound. */
  fill: number
  mound: number
  planted: boolean
  panel: boolean
}
const DONE: Stage = {
  low: 99,
  high: 99,
  cornice: 1,
  fill: 1,
  mound: 1,
  planted: true,
  panel: true,
}
const STAGES: Stage[] = [
  { low: 2, high: 4, cornice: 0, fill: 0.2, mound: 0, planted: false, panel: false },
  { low: 99, high: 99, cornice: 0.45, fill: 0.85, mound: 0, planted: false, panel: false },
  { low: 99, high: 99, cornice: 1, fill: 1, mound: 0.6, planted: false, panel: true },
]

export function rotunda(F: Frame, d: Rotunda, face: THREE.Color) {
  drawn(F, d, face, DONE)
}

function drawn(F: Frame, d: Rotunda, face: THREE.Color, g: Stage) {
  const foot = d.base?.h ?? 0
  if (d.base) {
    const q = d.base.w / 2
    F.box(-q - 0.25, q + 0.25, -q - 0.25, q + 0.25, -F.deep, 0.4, face)
    ashlar(F, [-q, q, -q, q], 0.4, foot - 0.45, 0.6, face, false)
    F.box(
      -q - 0.12,
      q + 0.12,
      -q - 0.12,
      q + 0.12,
      foot - 0.45,
      foot - 0.2,
      face,
      face,
      true,
    )
    F.box(-q - 0.3, q + 0.3, -q - 0.3, q + 0.3, foot - 0.2, foot, face, face, true)
  }
  const c = (d.drum - 0.85) / d.courses
  const courses = (k: number) => {
    if (g.low >= d.courses) return d.courses
    const t = 0.5 + 0.5 * Math.cos((k / N) * TAU * 2 + 0.6)
    return Math.min(d.courses, Math.round(g.low + (g.high - g.low) * t))
  }
  // Its facing, course by course, a shade between the blocks' joints; the foot stands out.
  for (const [n, i0, i1] of runs(N, courses))
    for (let j = 0; j < n; j++) {
      const out = j < 2 ? 0.28 - j * 0.02 : j === 2 ? 0.14 : 0
      const [a0, a1] = [(i0 / N) * TAU, (i1 / N) * TAU]
      const z0 = foot + j * c
      const under = j ? z0 : d.base ? foot : -F.deep
      const blocks = i1 - i0
      for (let k = 0; k < blocks; k++) {
        const [p, q] = [a0 + ((a1 - a0) * k) / blocks, a0 + ((a1 - a0) * (k + 1)) / blocks]
        const col = face.clone().offsetHSL(0, 0, (lag(j * 71 + i0 + k) - 0.5) * 0.045)
        F.ring(0, 0, d.r - 1.1, d.r + out, under, z0 + c, 1, col, col, p, q)
      }
      if (j > 2 && j < d.courses)
        F.ring(0, 0, d.r - 0.2, d.r + 0.012, z0, z0 + 0.045, blocks, CUT, CUT, a0, a1)
    }
  const top = foot + d.drum
  if (g.cornice > 0) {
    const z = top - 0.85
    const a1 = FRONT + TAU * g.cornice
    const n = Math.round(N * g.cornice)
    F.ring(0, 0, d.r - 1, d.r + 0.08, z, z + 0.32, n, face, face, FRONT, a1)
    // Its dentils.
    const [look, side] = [F.b.look, 2 * d.r * Math.sin(Math.PI / N)]
    F.b.look = SKIN.carved * 10 + CARVED.dentils
    for (let k = 0; k < n; k++) {
      const p = (i: number, zz: number, s: number, y: number) => [
        ...at(d.r + 0.16, FRONT + (i / N) * TAU),
        zz,
        s,
        y,
        0.26,
      ]
      F.skinQuad(
        p(k, z + 0.32, k * side, 0),
        p(k + 1, z + 0.32, (k + 1) * side, 0),
        p(k + 1, z + 0.58, (k + 1) * side, 0.26),
        p(k, z + 0.58, k * side, 0.26),
        face,
      )
    }
    F.b.look = look
    F.ring(0, 0, d.r - 1, d.r + 0.52, z + 0.58, z + 0.85, n, face, face, FRONT, a1)
    F.ring(0, 0, d.r + 0.1, d.r + 0.52, z + 0.57, z + 0.58, n, face, face, FRONT, a1)
  }
  // The earth and concrete within it, and the mound.
  const level = foot + 0.3 + (d.drum - 0.55) * g.fill
  if (g.fill < 1 || g.mound <= 0)
    flat(
      F,
      Array.from({ length: N }, (_, k) => at(d.r - 0.9, (k / N) * TAU)),
      level,
      g.fill < 0.5 ? RAW.concrete : RAW.earth,
      g.fill < 0.5 ? COL.concrete : COL.earth,
    )
  if (g.mound > 0) mound(F, d, top - 0.25, g)
  opening(F, d, foot, face, g)
}

/** Its cone, a little swelling, turf or bare earth, with bushes where it is planted. */
function mound(F: Frame, d: Rotunda, z: number, g: Stage) {
  const R = d.r - 0.4
  const head = g.mound
  const lift = (t: number) => d.mound * (1 - t ** 1.18)
  const J = 7
  const rows = Array.from({ length: J + 1 }, (_, j) => {
    const t = 1 - (j / J) * (head < 1 ? 1 - Math.pow(1 - head, 1 / 1.18) : 1)
    return Array.from({ length: 36 }, (_, i) => {
      const a = (i / 36) * TAU
      const [u, v] = at(R * Math.max(t, 0.012), a)
      return [u, v, z + lift(t), g.planted ? 0 : u, v, 0]
    })
  })
  if (g.planted) {
    const look = F.b.look
    F.b.look = SKIN.crag * 10
    const up = (i: number) => {
      const s = Math.atan2(d.mound, R)
      const [x, y] = at(Math.sin(s), (i / 36) * TAU)
      return [F.r[0] * x + F.f[0] * y, F.r[1] * x + F.f[1] * y, Math.cos(s)]
    }
    for (let j = 0; j < J; j++)
      for (let i = 0; i < 36; i++) {
        const k = (i + 1) % 36
        const [p, q, m, n] = [rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]]
        F.tri(p, q, m, TURF, [up(i), up(i + 1), up(i + 1)])
        F.tri(p, m, n, TURF, [up(i), up(i + 1), up(i)])
      }
    F.b.look = look
    for (let k = 0; k < d.bushes; k++) {
      const t = 0.16 + 0.74 * Math.sqrt((k + 0.5) / d.bushes)
      const [u, v] = at(R * t, k * 2.39996)
      F.tree(
        u,
        v,
        0.55 + lag(k) * 0.55,
        lag(k + 5) < 0.3 ? 'cypress' : 'oak',
        z + lift(t) - 0.1,
      )
    }
  } else moulded(F, rows, RAW.earth, COL.earth, true)
  if (head < 1)
    flat(
      F,
      rows[J].map(([u, v]) => [u, v] as Pt),
      rows[J][0][2],
      RAW.earth,
      COL.earth,
    )
}

/** Its door, and the marble panel with the names. */
function opening(F: Frame, d: Rotunda, foot: number, face: THREE.Color, g: Stage) {
  const S = F.sub(0, 0, d.door === 'front' ? 0 : Math.PI)
  if (g.cornice >= 0.4) {
    if (d.base) {
      S.door(0, d.base.w / 2, 1.5, 0.4, foot - 1.2, face)
    } else S.door(0, d.r + 0.24, 1.5, 0.1, 2.3, face)
  }
  if (!d.panel || !g.panel) return
  const [w, h] = d.panel
  const v = d.r + 0.34
  const z0 = foot + d.drum - 0.55 - h
  const M = STONE.marble.face
  F.box(-w / 2 - 0.3, w / 2 + 0.3, d.r - 1.2, v, z0, z0 + h + 0.45, M)
  F.box(
    -w / 2 - 0.42,
    w / 2 + 0.42,
    d.r - 1.2,
    v + 0.14,
    z0 + h + 0.45,
    z0 + h + 0.7,
    M,
    M,
    true,
  )
  for (const s of [-1, 1])
    F.box(
      s * (w / 2) - 0.13,
      s * (w / 2) + 0.13,
      v,
      v + 0.07,
      z0 + 0.1,
      z0 + h + 0.4,
      PART.statue,
    )
  F.box(-w / 2, w / 2, v, v + 0.07, z0 + 0.1, z0 + 0.32, PART.statue)
  // His name and offices, and his sister's.
  for (const [k, [wide, tall]] of (
    [
      [w * 0.86, 0.42],
      [w * 0.7, 0.27],
      [w * 0.76, 0.33],
    ] as Pt[]
  ).entries()) {
    const n = Math.round(wide / (tall * 0.72))
    const z = z0 + h - 0.35 - k * 0.55
    for (let j = 0; j < n; j++) {
      if (lag(j * 5 + k * 17) < 0.14) continue
      const u = -wide / 2 + (wide * (j + 0.5)) / n
      F.quad(
        [u - tall * 0.2, v + 0.02, z],
        [u + tall * 0.2, v + 0.02, z],
        [u + tall * 0.2, v + 0.02, z + tall],
        [u - tall * 0.2, v + 0.02, z + tall],
        CUT,
      )
    }
  }
}

export function rotundaWorks(F: Frame, d: Rotunda, face: THREE.Color) {
  yearly(F, STAGES.length, (S: Site, i) => {
    const q = d.base ? (d.base.w / 2) * 1.15 : d.r
    trodden(S, [-q - 14, q + 14, -q - 14, q + 14], 4, (u, v) => Math.hypot(u, v) - q - 7, 5)
    drawn(S, d, face, STAGES[i])
    clutter(S, () => {
      const top = (d.base?.h ?? 0) + d.drum
      if (i < 2) {
        scaffold(
          S,
          roundFaces(0, 0, d.r + 1.7, 14, 1.4),
          d.base?.h ?? 0,
          [top * 0.6, top + 1][i],
        )
        for (const e of [0.25, 0.7]) {
          const T = S.sub(0, 0, e * TAU)
          hoist(
            T,
            { foot: [0, q + 4], spread: [1, 0], head: [0, d.r - 1.5, top + 4.5] },
            face,
            0,
            3.4,
            0.45,
          )
        }
      } else {
        // A bank of planks for the baskets of earth.
        const T = S.sub(0, 0, 2.2)
        const run = top * 3
        T.quad(
          [-1.2, q + run, 0],
          [1.2, q + run, 0],
          [1.2, d.r - 1, top],
          [-1.2, d.r - 1, top],
          SITE.timber,
        )
        for (let k = 1; k < 5; k++) {
          const v = q + run - (run * k) / 5
          for (const u of [-1.1, 1.1])
            T.box(u - 0.1, u + 0.1, v - 0.1, v + 0.1, 0, (top * k) / 6, SITE.pole)
        }
      }
      for (let k = 0; k < 7 - i * 3; k++) {
        const a = 0.5 + k * 0.62
        stack(S.sub(...at(q + 7 + (k % 2) * 2.5, a), -a), face, 3, 2 - (k % 2), k + i)
      }
      for (let k = 0; k < 3; k++)
        heap(
          S.sub(...at(q + 7, 3.6 + k * 0.42)),
          2 + lag(k),
          1.2,
          k % 2 ? COL.rubble : COL.earth,
          k,
        )
      if (i < 2) pit(S.sub(...at(q + 8, 5.4), 0.8))
      shed(S.sub(...at(q + 9.5, 3), 1.6))
      timbers(S.sub(...at(q + 8, 4.9), 0.5), 6, 3)
      cart(S.sub(...at(q + 9, 0.1), 0.3), i !== 1, 4)
    })
  })
}
