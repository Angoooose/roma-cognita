/**
 * Pompey's senate house after its fire. Caesar was killed in it on 15 March 44 BCE, and at his
 * funeral the crowd "burned the senate-chamber where Caesar was slain" (Appian, BC 2.147). In
 * 42 it was walled up (Suetonius, Divus Julius 88; Dio 47.19.1), and it was not rebuilt, so it
 * is a shell to the end of the map.
 *
 * Pompey's statue stood in it (Plutarch, Caesar 66.1) and outlived the fire: Augustus "moved
 * the statue of Pompeius from the hall in which Gaius Caesar had been slain" (Suetonius,
 * Augustus 31), in a year not given, so it stands here throughout.
 *
 * Its walls break as what they are drawn of does: concrete faced inside in reticulate (Marra
 * and others), under a skin of squared stone outside, which is a guess. Guessed too: how much
 * of them stood, what lay where, that the wreck was left inside, how its doorway was filled,
 * and the statue's size, dress, stone and place. It stands on the lines of the whole hall
 * (monuments.ts `curia`).
 */
import * as THREE from 'three/webgpu'
import { Frame, PART } from './architecture.ts'
import { C, type Pt, RAW } from './builder.ts'
import { shards } from './ceres.ts'
import { ASH, burntWall, SMOKED, SOOT } from './hostilia.ts'
import { walled } from './pompey.ts'
import { corners } from './raising.ts'
import { togatus } from './statues.ts'
import { beam, lag, type Rect, SITE_COLOURS as SITE } from './works.ts'
import { ashlar, clutter, flat, heap } from './worksite.ts'

export interface Pompeiana {
  h: number
  podium: number
  /** Whether its doorway is walled up. */
  sealed?: boolean
}

/** Its walls' thickness, their stone skin's share of it, and the courses in their height. */
const T = 1.3
const SKIN = 0.45
const COURSES = 24
/** Half the doorway's width, its height, and half a window's width (monuments.ts `curia`). */
const [DOOR, DOOR_H, LIGHT] = [1.6, 7, 0.7]
/** The reticulate's tufa, smoked at the foot and black towards the top. */
const NET = ['#A08C70', '#857560', '#665B4E'].map((c) => new THREE.Color(c))

interface Lines {
  half: number
  back: number
  front: number
  P: number
  H: number
}

/** How high a wall stands along it: shares of its height at shares of its length. */
type Profile = Pt[]

const standing = (p: Profile, t: number) => {
  const k = Math.max(
    1,
    p.findIndex(([x]) => x >= t),
  )
  const [[x0, y0], [x1, y1]] = [p[k - 1], p[k]]
  return y0 + ((y1 - y0) * (t - x0)) / (x1 - x0)
}

/** Noise that drifts from one value to the next, 0–1, so that a break runs on along a wall. */
const drift = (x: number) => {
  const [i, t] = [Math.floor(x), x - Math.floor(x)]
  return lag(i) + (lag(i + 1) - lag(i)) * t
}

/** What the fire left, from its year to the end of the map. */
export function pompeianaBurnt(
  F: Frame,
  d: Pompeiana,
  w: number,
  l: number,
  face: THREE.Color,
) {
  const front = l / 2 - Frame.flight(d.podium)
  const L: Lines = { half: w / 2, back: -l / 2, front, P: d.podium, H: d.h }
  const { half, back, P } = L
  const stone = face.clone().lerp(SMOKED, 0.55)
  F.box(-half, half, back, front, -F.deep, P, stone)
  F.steps(-w * 0.3, w * 0.3, front, l / 2, 0, P, '+v', stone)
  flat(
    F,
    corners([-half + T, half - T, back + T, front - T]),
    P + 0.03,
    RAW.earth,
    ASH.clone().lerp(SITE.charred, 0.25),
  )
  walls(F, L, !!d.sealed)
  // Its foot of squared tufa, broken only by the door.
  for (const [u0, u1, v0, v1] of [
    [-half - 0.2, half + 0.2, back - 0.2, back + 0.1],
    [-half - 0.2, -half + 0.1, back + 0.1, front],
    [half - 0.1, half + 0.2, back + 0.1, front],
    [-half - 0.2, -DOOR - 0.5, front - 0.1, front + 0.2],
    [DOOR + 0.5, half + 0.2, front - 0.1, front + 0.2],
  ])
    F.box(u0, u1, v0, v1, -F.deep, P + 0.9, PART.tufaGrey)
  clutter(F, () => {
    pompey(F, L)
    fallen(F, L)
    // Blocks of the skin, down at the foot of its flanks where it stands lowest.
    for (let k = 0; k < 18; k++) {
      const e = k % 2 ? 1 : -1
      const v = (e < 0 ? 3.4 : -1.2) + (lag(k + 71) - 0.5) * 9
      const [a, b, h] = [0.7, 0.5, 0.42].map((x, i) => x * (0.75 + lag(k * 3 + i) * 0.5))
      const u = e * (half + 0.8 + lag(k + 91) * 1.5)
      F.obox(u, v, lag(k + 5) * 3, a, b, -0.1, h, k % 3 ? SMOKED : SOOT)
    }
  })
}

function walls(F: Frame, L: Lines, sealed: boolean) {
  const { half, back, front, P, H } = L
  const c = H / COURSES
  const [sill, head] = [P + H * 0.62, P + H * 0.86]
  /**
   * A wall from `a` to `b`, `of` giving the ground of a stretch of it between two depths in
   * from its face; `gaps` its openings: from, to, foot and head.
   */
  const run = (
    a: number,
    b: number,
    of: (p: number, q: number, out: number, inn: number) => Rect,
    profile: Profile,
    seed: number,
    gaps: [number, number, number, number][] = [],
  ) => {
    const cuts = [a, ...gaps.flatMap(([p, q]) => [p, q]), b]
    let i = 0
    for (let k = 0; k + 1 < cuts.length; k++) {
      const gap = k % 2 ? gaps[(k - 1) / 2] : undefined
      const n = Math.max(1, Math.round((cuts[k + 1] - cuts[k]) / 0.6))
      for (let j = 0; j < n; j++, i++) {
        const [p, q] = [j, j + 1].map((x) => cuts[k] + ((cuts[k + 1] - cuts[k]) * x) / n)
        const share = standing(profile, ((p + q) / 2 - a) / (b - a))
        const core =
          share >= 1
            ? 1
            : share + (drift(seed + i / 4) - 0.5) * 0.14 + (lag(seed + i) - 0.5) * 0.025
        // The skin has peeled off the concrete here and there, and stands proud of it elsewhere.
        const peel = share >= 1 ? 0 : (drift(seed + 9 + i / 5) - 0.75) * 0.2
        const skin = Math.max(1, Math.round((core + peel) * COURSES)) / COURSES
        const [zc, zs] = [core, skin].map((x) => P + H * Math.min(1, x))
        const spans: [number, number][] = gap
          ? [
              [P, gap[2]],
              [gap[3], P + H],
            ]
          : [[P, P + H]]
        for (const [z0, z1] of spans) {
          if (z1 <= z0) continue
          burntWall(F, of(p, q, 0, SKIN), P, H, COURSES, z0, Math.min(z1, zs), seed + i)
          NET.forEach((col, m) => {
            const lo = Math.max(z0, P + H * [0, 0.24, 0.52][m])
            const hi = Math.min(z1, zc, P + H * [0.24, 0.52, 1][m])
            if (hi > lo) walled(F, of(p, q, SKIN, T), lo, () => hi, 9, col)
          })
        }
      }
    }
  }
  const windows = Array.from({ length: 4 }, (_, k): [number, number, number, number] => {
    const v = back + ((front - back) * (k + 0.5)) / 4
    return [v - LIGHT, v + LIGHT, sill, head]
  })
  // The back wall stands best at its left corner, whole to its cornice.
  run(
    -half,
    half,
    (p, q, o, i) => [p, q, back + o, back + i],
    [
      [0, 1],
      [0.24, 1],
      [0.32, 0.84],
      [0.55, 0.66],
      [0.75, 0.6],
      [1, 0.86],
    ],
    3,
  )
  run(
    back + T,
    front - T,
    (p, q, o, i) => [-half + o, -half + i, p, q],
    [
      [0, 1],
      [0.16, 1],
      [0.26, 0.9],
      [0.5, 0.72],
      [0.7, 0.55],
      [1, 0.8],
    ],
    60,
    windows,
  )
  run(
    back + T,
    front - T,
    (p, q, o, i) => [half - i, half - o, p, q],
    [
      [0, 0.84],
      [0.2, 0.7],
      [0.45, 0.46],
      [0.62, 0.5],
      [0.85, 0.82],
      [1, 0.94],
    ],
    120,
    windows,
  )
  run(
    -half,
    half,
    (p, q, o, i) => [p, q, front - i, front - o],
    [
      [0, 0.82],
      [0.3, 0.74],
      [0.5, 0.7],
      [0.7, 0.8],
      [1, 0.95],
    ],
    180,
    [[-DOOR, DOOR, P, P + DOOR_H + 0.7]],
  )
  // The door's surround, and what closed it.
  const smoked = SMOKED.clone().lerp(SOOT, 0.25)
  for (const u of [-DOOR - 0.5, DOOR])
    F.box(u, u + 0.5, front, front + 0.3, P, P + DOOR_H, smoked)
  F.box(
    -DOOR - 0.8,
    DOOR + 0.8,
    front - T,
    front + 0.45,
    P + DOOR_H,
    P + DOOR_H + 0.7,
    smoked,
    smoked,
    true,
  )
  if (sealed)
    ashlar(
      F,
      [-DOOR, DOOR, front - 1, front - 0.15],
      P,
      P + DOOR_H,
      DOOR_H / 12,
      PART.tufaGrey,
    )
  // Its corner piers, each to the height of the walls there.
  for (const [k, [u, v, share]] of [
    [-half, back, 1],
    [half - 1.5, back, 0.83],
    [-half, front - 1.5, 0.79],
    [half - 1.5, front - 1.5, 0.92],
  ].entries()) {
    const top = share === 1 ? P + H - 0.9 : P + Math.round(share * COURSES) * c
    burntWall(
      F,
      [u - 0.12, u + 1.62, v - 0.12, v + 1.62],
      P,
      H,
      COURSES,
      P,
      top,
      240 + k * 5,
    )
  }
  // The cornice, still on over the sound corner.
  const top = P + H
  for (const [o, z0, z1] of [
    [0.3, top - 0.9, top - 0.5],
    [0.55, top - 0.5, top + 0.04],
  ]) {
    F.box(-half - o, -half + 5.2 - o, back - o, back + T, z0, z1, smoked, smoked, true)
    F.box(
      -half - o,
      -half + T,
      back + T,
      back + 4.6 - o * 1.6,
      z0,
      z1,
      smoked,
      smoked,
      true,
    )
  }
}

/** Pompey's statue on its pedestal before the back wall, facing the door. */
function pompey(F: Frame, { back, P }: Lines) {
  const v = back + T + 1.7
  const stone = PART.statue.clone().lerp(SMOKED, 0.4)
  F.box(-1, 1, v - 0.9, v + 0.9, P, P + 0.3, stone)
  F.box(-0.8, 0.8, v - 0.7, v + 0.7, P + 0.3, P + 1.45, stone)
  F.box(-0.95, 0.95, v - 0.85, v + 0.85, P + 1.45, P + 1.65, stone)
  togatus(F, 0, v, P + 1.65, 3, stone)
}

/** The roof as it came down: tiles and ash in mounds, its burnt timbers over them. */
function fallen(F: Frame, { half, back, front, P, H }: Lines) {
  const [u, v0, v1] = [half - T, back + T, front - T]
  const tiles = C.roofTemple.clone().lerp(ASH, 0.35)
  // Clear of the statue, which stands in the middle of the back.
  const mounds: [number, number, number, number][] = [
    [-6.8, v0 + 3.4, 2.7, 1.3],
    [6.6, v0 + 3, 2.9, 1.6],
    [-3.4, v0 + 9.4, 3, 1.2],
    [4.4, v0 + 10.4, 3.3, 1.5],
    [-7.4, v0 + 15, 2.6, 1.7],
    [1, v0 + 16.4, 2.4, 0.8],
    [7.6, v0 + 17.6, 2.2, 1.2],
  ]
  mounds.forEach(([a, b, r, h], k) =>
    heap(F.sub(a, b, k), r, h, [tiles, ASH, SITE.rubble][k % 3], k, P, RAW.concrete),
  )
  shards(F, [-u + 0.4, u - 0.4, v0 + 0.4, v1 - 0.4], P + 0.05, 150, 700)
  for (let k = 0; k < 18; k++) {
    const a = lag(k + 11) * Math.PI
    const [x, y] = [(lag(k + 21) - 0.5) * u * 1.6, v0 + 6 + lag(k + 31) * (v1 - v0 - 7.5)]
    const len = 1.5 + lag(k + 41) * 2
    const end = (e: number) => [
      Math.max(-u, Math.min(u, x + e * Math.cos(a) * len)),
      Math.max(v0 + 4.5, Math.min(v1, y + e * Math.sin(a) * len)),
      P + (e < 0 ? 0.3 : 0.6 + lag(k + 51) * 1.9),
    ]
    beam(F, end(-1), end(1), 0.3, SITE.charred)
  }
  // Beams of its trusses, one end still up on the walls.
  for (const [a, b] of [
    [
      [-u - 0.3, v0 + 5.2, P + H * 0.72],
      [2.4, v0 + 7.4, P + 0.7],
    ],
    [
      [-u - 0.3, v0 + 9.6, P + H * 0.6],
      [-1.2, v0 + 12.6, P + 1],
    ],
    [
      [u + 0.3, v1 - 3.4, P + H * 0.72],
      [-1.6, v1 - 5.6, P + 0.5],
    ],
  ])
    beam(F, a, b, 0.44, SITE.charred)
}
