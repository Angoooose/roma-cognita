/**
 * The Diribitorium, where the votes cast in the Saepta were sorted and counted, and its
 * works: Agrippa "had left it still in process of construction" at his death in 12 BCE, and
 * it was finished in 7 (Dio 55.8.3–4).
 *
 * Digital Augustan Rome (Diribitorium) gives walls of squared stone found on its south and
 * north, slabs of a travertine floor, a west front of "a row of large piers", at least on the
 * later Marble Plan, and along the north, against the Saepta, a long corridor. Its roof was
 * the largest in one piece ever built (Dio), on larch beams 100 Roman feet long and a foot and
 * a half thick (Pliny, NH 16.200–201), here laid from wall to wall as the ties of its trusses.
 *
 * Guessed: its height, its windows, the roof's slope and gables, how the beams were framed,
 * and everything of its works but that they were unfinished in 12.
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART, wallPieces } from './architecture.ts'
import { C, type Pt, RAW, SKIN } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { beam, hoist, lag, scaffold, SITE_COLOURS as SITE } from './works.ts'
import {
  ashlar,
  clutter,
  COL,
  cords,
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

export interface Diribitorium {
  /** Its walls' thickness, and the corridor's clear width along the north, metres. */
  thick: number
  corridor: number
  /** Its walls' height, the corridor's, and the roof's rise in each metre. */
  h: number
  low: number
  pitch: number
  /** The piers of its west front: how many, and how wide. */
  piers: { n: number; w: number }
  /** Where the Saepta's south gateway meets the corridor's wall, along it from the middle. */
  door: number
  /** How far its north-east corner is cut back, along each wall, metres. */
  taper: number
}

const TRAVERTINE = new THREE.Color('#DCCDAA')
const TUFA = SITE.tufa
/** A hundred Roman feet, and a foot and a half, metres. */
const BEAM = { long: 29.6, thick: 0.44 }
const COURSES = 30
/** Its trusses stand this far apart, metres. */
const TRUSS_M = 4.6
/** The first year of its works told apart; any before are as the first. */
const YEARS = 13

/** The hall's inner lines in its frame, whose front, +v, is the piers' on the west; +u is north. */
function linesOf(d: Diribitorium, w: number, l: number) {
  const [n, s] = [w / 2, -w / 2]
  // The hall's north wall, which the corridor runs behind.
  const inner = n - d.thick - d.corridor
  const rise = ((inner - s) / 2) * d.pitch
  return { n, s, inner, east: -l / 2, west: l / 2, mid: (inner + s) / 2, rise }
}
type Lines = ReturnType<typeof linesOf>

/** Where each window stands along the hall. */
const windows = (L: Lines) => {
  const len = L.west - L.east - 12
  const n = Math.round(len / (TRUSS_M * 2))
  return Array.from({ length: n }, (_, k) => L.east + 6 + (len * (k + 0.5)) / n)
}

export function diribitorium(
  F: Frame,
  d: Diribitorium,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const L = linesOf(d, w, l)
  const { h, low, thick: t } = d
  const { n, s, inner, east, west } = L
  F.paved(s, n, east, west, 0.3, TRAVERTINE)
  F.box(s - 0.3, n, east - 0.3, west + 0.8, -F.deep, 0.28, TRAVERTINE)
  // The hall's long walls, dressed with flat pilasters, and its plain east end.
  wall(F, [s, s + t, east, west], h, face, shade, windows(L), -1)
  wall(F, [inner - t, inner, east, west], h, face, shade, windows(L), 1)
  F.box(s + t, inner - t, east, east + t, 0, h, shade, face)
  front(F, d, L, face)
  // The corridor's outer wall, its corner cut back, and its lean-to.
  const cut = d.taper
  // It opens through the Saepta's south wall, by the gateway there.
  for (const [a, b, z] of wallPieces(east + cut, west, low, [[d.door, 6, 6]]))
    F.box(n - t, n, a, b, z, low, face, face, z > 0)
  F.prism(
    [
      [inner, east],
      [inner + t, east],
      [n, east + cut],
      [n - t, east + cut + 0.6],
    ],
    0,
    low,
    face,
  )
  const [z0, z1] = [low + 0.1, low + 0.1 + (n - inner) * 0.26]
  const look = F.b.look
  F.b.look = SKIN.roof * 10 + 0.3
  const run = Math.hypot(n - inner, z1 - z0)
  F.skinQuad(
    [n + 0.5, west + 0.2, z0, 0, run, run],
    [n + 0.5, east + cut, z0, west - east - cut, run, run],
    [inner, east + 0.2, z1, west - east, 0, run],
    [inner, west + 0.2, z1, 0, 0, run],
    C.roofTemple,
  )
  F.b.look = look
  F.tri(
    [n + 0.5, east + cut, z0],
    [inner, east + 0.2, z1],
    [inner, east + 0.2, z0],
    C.roofTemple,
  )
  F.quad([inner, west, low], [n, west, low], [n, west, z0], [inner, west, z1], face)
  roof(F, d, L, east - 0.6, west + 0.6, face)
}

/** One of the hall's long walls, its face on the side `out` of u. */
function wall(
  F: Frame,
  [u0, u1, v0, v1]: [number, number, number, number],
  h: number,
  face: THREE.Color,
  shade: THREE.Color,
  at: number[],
  out: 1 | -1,
) {
  F.box(u0, u1, v0, v1, 0, h, shade, face)
  const x = out > 0 ? u1 : u0
  const strip = (
    a: number,
    b: number,
    z0: number,
    z1: number,
    by: number,
    col: THREE.Color,
  ) =>
    F.box(
      Math.min(x, x + out * by),
      Math.max(x, x + out * by),
      a,
      b,
      z0,
      z1,
      col,
      col,
      true,
    )
  strip(v0, v1, 0, 1.1, 0.28, TRAVERTINE)
  strip(v0, v1, h - 1.2, h - 0.5, 0.2, face)
  strip(v0, v1, h - 0.5, h, 0.55, face)
  const gap = at[1] - at[0]
  for (let k = 0; k <= at.length; k++) {
    const v = at[0] - gap / 2 + k * gap
    strip(v - 0.55, v + 0.55, 1.1, h - 1.2, 0.22, face)
  }
  // Round-headed windows high up, latticed, to count by.
  for (const v of at) {
    const [a, b, z0, z1] = [v - 1.5, v + 1.5, h * 0.5, h * 0.72]
    const p = (vv: number, z: number, o: number) => [x + out * o, vv, z]
    F.quad(p(a, z0, 0.04), p(b, z0, 0.04), p(b, z1, 0.04), p(a, z1, 0.04), PART.dark)
    const N = 8
    for (let k = 0; k < N; k++) {
      const g = (j: number) => [
        v + Math.cos((Math.PI * j) / N) * 1.5,
        z1 + Math.sin((Math.PI * j) / N) * 1.5,
      ]
      const [q, r] = [g(k), g(k + 1)]
      F.tri(p(v, z1, 0.04), p(q[0], q[1], 0.04), p(r[0], r[1], 0.04), PART.dark)
    }
    for (const e of [-0.75, 0, 0.75])
      strip(v + e - 0.06, v + e + 0.06, z0, z1 + 1.1, 0.08, face)
    for (let z = z0 + 0.9; z < z1 + 1; z += 0.95) strip(a, b, z, z + 0.1, 0.08, face)
    strip(a - 0.2, b + 0.2, z0 - 0.3, z0, 0.25, TRAVERTINE)
  }
}

/** The west front: great piers, a flat arch from each to the next, and the wall and gable over them. */
function front(F: Frame, d: Diribitorium, L: Lines, face: THREE.Color) {
  const { n, w: pw } = d.piers
  const { s, inner, west } = L
  const deep = 1.9
  const top = d.h * 0.62
  const step = (inner - s - pw) / (n - 1)
  for (let k = 0; k < n; k++) {
    const u = s + pw / 2 + k * step
    F.box(u - pw / 2, u + pw / 2, west - deep, west, 0, top, face, null)
    F.box(
      u - pw / 2 - 0.12,
      u + pw / 2 + 0.12,
      west - deep - 0.1,
      west + 0.12,
      0,
      0.7,
      TRAVERTINE,
    )
    F.box(u - pw * 0.3, u + pw * 0.3, west, west + 0.2, 0.7, top - 0.7, face)
    F.box(
      u - pw / 2 - 0.16,
      u + pw / 2 + 0.16,
      west - deep - 0.1,
      west + 0.24,
      top - 0.7,
      top,
      face,
      face,
      true,
    )
  }
  F.box(s, inner, west - deep, west, top, d.h, face, face, true)
  F.box(s - 0.3, inner + 0.3, west - deep, west + 0.45, top, top + 0.5, face, face, true)
  F.box(s - 0.3, inner + 0.3, west - deep, west + 0.55, d.h - 0.6, d.h, face, face, true)
  // Steps along the front, down to the lower ground there.
  F.steps(s - 0.3, L.n, west + 0.8, west + 0.8 + 6 * 0.42, -1.2, 0.28, '+v', TRAVERTINE, 6)
  // Its way into the corridor.
  F.box(inner, L.n, west - d.thick, west, 4.6, d.low, face, face, true)
  F.box(L.n - 2, L.n, west - d.thick, west, 0, 4.6, face)
}

function roof(
  F: Frame,
  d: Diribitorium,
  L: Lines,
  v0: number,
  v1: number,
  face: THREE.Color,
) {
  F.roof(L.s - 0.7, L.inner + 0.7, v0, v1, d.h, {
    along: 'v',
    pitch: d.pitch,
    tiles: C.roofTemple,
    gable: face,
    acroteria: false,
  })
}

/** One of its trusses at `v`: the hundred-foot tie, rafters, a king post and struts. */
export function truss(F: Frame, mid: number, v: number, z: number, rise: number) {
  const r = BEAM.long / 2
  const [a, b] = [mid - r, mid + r]
  const top = z + rise - 0.4
  beam(F, [a, v, z + 0.3], [b, v, z + 0.3], BEAM.thick, SITE.timber)
  for (const u of [a, b]) {
    beam(F, [u, v, z + 0.35], [mid, v, top], 0.4, SITE.timber)
    const m = (u + mid) / 2
    beam(F, [m, v, (z + top) / 2 + 0.1], [mid, v, z + 0.6], 0.3, SITE.timber)
  }
  beam(F, [mid, v, z + 0.4], [mid, v, top], 0.36, SITE.timber)
}

/**
 * The beam left over from its roof, which Agrippa left "in the porticos of the Voting-booths"
 * (Pliny, NH 16.200–201), on stone blocks along +v.
 */
export function spareBeam(F: Frame) {
  const r = BEAM.long / 2
  for (let k = -3; k <= 3; k++) {
    const v = (k / 3) * (r - 1.2)
    F.box(-0.7, 0.7, v - 0.25, v + 0.25, -0.3, 0.75, TRAVERTINE)
  }
  F.box(-BEAM.thick / 2, BEAM.thick / 2, -r, r, 0.75, 0.75 + BEAM.thick, SITE.timber)
}

// --- its works -----------------------------------------------------------------------------

/**
 * What stands in each year, 20 to 8 BCE: slow under Agrippa, who died in the ninth of them,
 * his roof hardly begun, and then roofed and finished.
 */
const YEAR = {
  /** Courses of the walls, of `COURSES`, and by share of the hall's length from the east. */
  courses: [0, 3, 6, 10, 15, 20, 25, 30, 30, 30, 30, 30, 30],
  /** Shares of its length with trusses up, and with tiles on. */
  trusses: [0, 0, 0, 0, 0, 0, 0, 0, 0.12, 0.22, 0.6, 1, 1],
  tiles: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0.05, 0.35, 0.8, 1],
  piers: [0, 0, 0.1, 0.2, 0.35, 0.5, 0.7, 0.9, 1, 1, 1, 1, 1],
  stucco: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.25, 0.75],
}

export function diribitoriumWorks(
  F: Frame,
  d: Diribitorium,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const L = linesOf(d, w, l)
  yearly(F, YEARS, (S, i) => {
    trodden(S, [-w / 2 + 0.6, w / 2, -l / 2 + 0.6, l / 2 + 4], 6, (u, v) =>
      Math.max(Math.abs(u) - w / 2, Math.abs(v) - l / 2),
    )
    if (!i) footings(S, d, L)
    else raise(S, d, L, i, face, shade)
    clutter(S, () => yard(S, L, i))
  })
}

/** Its lines pegged and dug, the south wall's footing cast from the east. */
function footings(S: Site, d: Diribitorium, L: Lines) {
  const { s, n, inner, east, west } = L
  const t = d.thick
  for (const [k, u] of [s + t / 2, inner - t / 2, n - t / 2].entries()) {
    const cast = east + (west - east) * [0.55, 0.3, 0.1][k]
    const dug = Math.min(west, cast + 22)
    ashlar(S, [u - t / 2 - 0.4, u + t / 2 + 0.4, east, cast], 0, 0.4, 0.5, SITE.core)
    flat(S, box(u - t / 2 - 0.5, u + t / 2 + 0.5, cast, dug), 0.13, RAW.earth, COL.pit)
    cords(S, [u, dug], [u, west])
    for (let v = cast + 3; v < dug; v += 6)
      heap(S.sub(u + 3.2, v), 1.6, 0.8, COL.earth, v + k)
  }
}

function raise(
  S: Site,
  d: Diribitorium,
  L: Lines,
  i: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const { s, n, inner, east, west, mid, rise } = L
  const { h, low, thick: t } = d
  const c = h / COURSES
  const len = west - east
  const m = YEAR.courses[i]
  const long: [number, number, number][] = [
    [s, 0, COURSES],
    [inner - t, -2, COURSES],
    [n - t, -3, Math.round(low / c)],
  ]
  // The long walls in four lengths, the east ones ahead.
  for (const [j, [u, late, full]] of long.entries())
    for (let k = 0; k < 4; k++) {
      const [a, b] = [east + (len * k) / 4, east + (len * (k + 1)) / 4]
      const from = j === 2 && !k ? a + d.taper : a
      const at = m >= COURSES ? full : m + late + (1.5 - k) * 1.8
      rising(S, [u, u + t, from, b], 0, at, full, c, TUFA, i * 7 + k + j * 5, -S.deep)
    }
  rising(
    S,
    [s + t, inner - t, east, east + t],
    0,
    m >= COURSES ? COURSES : m + 2,
    COURSES,
    c,
    TUFA,
    i,
    -S.deep,
  )
  // The floor's slabs go down once it is under cover.
  const roofed = east + len * YEAR.tiles[i]
  if (YEAR.tiles[i] > 0.1) S.paved(s + t, inner - t, east + t, roofed, 0.3, TRAVERTINE)
  // The west piers.
  const { n: count, w: pw } = d.piers
  const step = (inner - s - pw) / (count - 1)
  const top = h * 0.62
  const share = YEAR.piers[i]
  if (share >= 1) front(S, d, L, i >= 11 ? face : TRAVERTINE)
  else if (share > 0)
    for (let k = 0; k < count; k++) {
      const u = s + pw / 2 + k * step
      const z = Math.max(0.6, top * Math.min(1, share + (lag(k + 4) - 0.5) * 0.16))
      ashlar(S, [u - pw / 2, u + pw / 2, west - 1.9, west], 0, z, c, TRAVERTINE)
    }
  // Trusses from the east, the last still in the crane's ropes, and the tiles after them.
  const up = east + len * YEAR.trusses[i]
  if (YEAR.trusses[i] > 0) {
    for (let v = Math.max(east + t, roofed); v <= up + 0.01 && v < west - 0.5; v += TRUSS_M)
      truss(S, mid, v, h, rise)
    // Purlins from truss to truss.
    if (up - roofed > TRUSS_M)
      for (const e of [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75]) {
        const u = mid + (e * BEAM.long) / 2
        const z = h + rise * (1 - Math.abs(e)) + 0.05
        beam(
          S,
          [u, Math.max(east, roofed), z],
          [u, Math.min(up, west), z],
          0.24,
          SITE.timber,
        )
      }
    if (YEAR.tiles[i] > 0.02) roof(S, d, L, east - 0.6, i >= 12 ? west + 0.6 : roofed, face)
  }
  if (YEAR.stucco[i] > 0) {
    const to = east + len * YEAR.stucco[i]
    wall(
      S,
      [s - 0.04, s, east, to],
      h,
      face,
      shade,
      windows(L).filter((v) => v < to - 2),
      -1,
    )
    wall(
      S,
      [inner, inner + 0.04, east, to],
      h,
      face,
      shade,
      windows(L).filter((v) => v < to - 2),
      1,
    )
  }
  if (m >= 6 && i < 12) {
    // Poles where the gang is, moving west; against the south wall inside and out.
    const at = i < 8 ? east + ((i * 23) % (len - 40)) : Math.min(up, west - 34)
    const z = Math.min(h, (m + 3) * c)
    scaffold(
      S,
      [
        { a: [s - 1.6, at], b: [s - 1.6, at + 30], inward: [1, 0], reach: 1.4 },
        {
          a: [inner - t - 1.6, at],
          b: [inner - t - 1.6, at + 30],
          inward: [1, 0],
          reach: 1.4,
        },
      ],
      0,
      z,
    )
    hoist(
      S,
      {
        foot: [mid - 3, Math.min(at + 14, west - 8)],
        spread: [0, 1],
        head: [s + 2.4, Math.min(at + 14, west - 8), Math.max(12, z + 5)],
      },
      i > 7 ? SITE.timber : TUFA,
      0,
      3.5,
      0.3,
    )
    if (i > 7)
      hoist(
        S,
        {
          foot: [mid + 3, Math.min(at + 14, west - 8)],
          spread: [0, 1],
          head: [inner - 3, Math.min(at + 14, west - 8), h + 5],
        },
        SITE.timber,
        0,
        3.5,
        0.3,
      )
  }
}

/** Inside while it is open: stone and lime, then the great larch beams lying ready. */
function yard(S: Site, L: Lines, i: number) {
  const { mid, west, east } = L
  const e = L.east - 7
  if (i < 9) {
    for (let k = 0; k < 6; k++)
      stack(
        S.sub(mid - 7 + (k % 2) * 12, east + 26 + k * 13, 0.05 * k),
        k % 3 ? TUFA : TRAVERTINE,
        3,
        2,
        k + i,
      )
    for (let k = 0; k < 2; k++) pit(S.sub(mid + 2, east + 14 + k * 8))
    for (let k = 0; k < 5; k++)
      heap(
        S.sub(mid - 3 + (k % 2) * 6, west - 14 - k * 5),
        2.6,
        1.4,
        k % 2 ? COL.rubble : COL.pozzolana,
        k,
      )
    shed(S.sub(mid, west - 44, 0.1))
    cart(S.sub(mid - 4, west - 36, 0.2 + i), i % 2 === 0, i)
  }
  // The beams came long before the roof could use them, and lay in the hall.
  if (i >= 6 && i < 11)
    for (let k = 0; k < [6, 8, 9, 7, 4][i - 6]; k++) {
      const u = mid + 4 + (k % 5) * 0.75
      const z = 0.3 + Math.floor(k / 5) * 0.55
      const v = east + 78
      S.box(
        u - 0.22,
        u + 0.22,
        v - BEAM.long / 2,
        v + BEAM.long / 2,
        z,
        z + BEAM.thick,
        SITE.timber,
        SITE.timber,
        true,
      )
    }
  if (i > 8)
    for (let k = 0; k < 3; k++)
      timbers(S.sub(mid - 16 + k * 3, e, Math.PI / 2 + 0.1 * k), 8, k)
  if (i > 9 && i < 12)
    for (let k = 0; k < 8; k++) {
      const Q = S.sub(mid + 2 + (k % 4) * 3.2, e + (k > 3 ? 2 : 0))
      Q.box(-1.3, 1.3, -0.45, 0.45, 0, 0.75, C.roof)
    }
}

const box = (a: number, b: number, c: number, e: number): Pt[] => [
  [a, c],
  [b, c],
  [b, e],
  [a, e],
]
