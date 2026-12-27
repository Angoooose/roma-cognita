/**
 * The rebuildings of the basilica on the Forum's north side: Paullus's, year by year from 55
 * to 35 BCE, which his son dedicated in 34, and Augustus's after the fire of 14 BCE
 * (`aemiliaAugusti`). What follows is of the first. The finished building is basilica.ts's `basilica`,
 * whose lines these follow.
 *
 * What is known of it, or argued from what is left:
 * - In the summer of 54 it was "almost" roofed, "isdem antiquis columnis", with the same old
 *   columns (Cicero, Att. 4.16.8 in most editions).
 * - The hall's columns got new footings: a pit cut in the old foundations, concrete in it,
 *   blocks of tufa and travertine on that; the wall between it and the shops was doubled
 *   (Zampieri 2017, p. 260, after Bauer). The old floor was of travertine, 0.6 m under the new.
 * - The shops stayed when the hall was rebuilt, "da sie strukturell nicht zum eigentlichen
 *   Basilica-Bau gehörten" (Digitales Forum Romanum); they and the portico before them were
 *   rebuilt in red Anio tufa in these works or just before them (Zampieri, p. 260).
 * - Caesar gave Paullus, consul in 50, fifteen hundred talents, "with the money thus obtained
 *   Paulus built" it (Appian, BC 2.26; Plutarch, Caes. 29).
 * - In 43 he was "the first on the list of the proscribed", fled to Brutus, and stayed on at
 *   Miletus (Appian, BC 4.12, 4.37); his son dedicated it "at his own expense" (Dio 49.42.2).
 *
 * Guessed: that the hall came first and the front only with Caesar's money, which would
 * reconcile Cicero's near-finished building with a dedication twenty years after; that the
 * work stood still from Paullus's flight until his son took it up; how much stood in any year
 * but 54; the hall's inside; the cranes, scaffolds and yard.
 */
import * as THREE from 'three/webgpu'
import { Frame, PART, type Storey } from './architecture.ts'
import {
  ATTIC,
  attic,
  type Basilica,
  hall,
  hallLines,
  staging,
  tabernae,
} from './basilica.ts'
import { tileStacks, wreck } from './basilicae.ts'
import { C, type Pt, RAW, SKIN } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { SOOT } from './hostilia.ts'
import { covering, drumDown } from './sosianus.ts'
import {
  BASILICA_WORKS,
  beam,
  centering,
  hoist,
  lag,
  rafters,
  type Rect,
  ringFaces,
  scaffold,
  SITE_COLOURS as SITE,
} from './works.ts'
import {
  ashlar,
  clutter,
  COL,
  cubes,
  during,
  flat,
  heap,
  pit,
  planks,
  rising,
  shed,
  type Site,
  stack,
} from './worksite.ts'

/** The years drawn, 55 BCE the first, and the last before the dedication. */
const YEARS = 21

/** Red tufa from the Anio. */
const ANIO = new THREE.Color('#B59079')
const TUFA = SITE.tufa
const STONE = C.travertine
const MARBLE = new THREE.Color('#F1EEE6')
/** The Augustan hall's columns, of dark africano, and its Parthians' veined pavonazzetto. */
const AFRICANO = new THREE.Color('#7B655F')
const PURPLE = new THREE.Color('#CFC3C6')

/** The old front, as Lepidus left it (the design's phase from 78 BCE), which stands at first. */
const OLD = {
  /** Its platform, and how far back of the new front it stood. */
  P: 1,
  set: 3,
  depth: 5,
  storeys: [
    { h: 6, order: 'tuscan', open: true, lintel: true },
    { h: 4.5, order: 'ionic', open: true, lintel: true },
  ] as Storey[],
  row: {
    n: 20,
    depth: 10,
    passages: [10],
    top: 'tiles' as const,
    shields: true,
    sign: 13,
  },
}

/** Courses in the lower and upper piers, under their entablatures. */
const [LOW, HIGH] = [13, 10]

/** What stands of the front in each year, 55 BCE the first. */
const YEAR = {
  /** Courses of the shops' walls, of 15. */
  shops: [0, 0, 0, 4, 10, 15, 15, 15],
  /** Courses of the lower piers. */
  low: [0, 0, 0, 0, 1, 5, 12, LOW],
  /** Bays whose upper arches stand, from the Comitium's end; the works stop at ten. */
  arches: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 6, 10, 10, 10, 10, 10, 10, 15],
  /** Courses of the upper piers and of the rooms' walls behind them, of 12. */
  high: [
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    1,
    5,
    HIGH,
    HIGH,
    HIGH,
    HIGH,
    HIGH,
    HIGH,
    HIGH,
    HIGH,
    HIGH,
  ],
  rooms: [0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 8, 12, 12, 12, 12, 12, 12, 12, 12],
}
/** Paullus flees at the end of 43, and his son takes the work up. */
const [FLED, RESUMED] = [13, 18]

interface Lines {
  w: number
  P: number
  /** The hall: its back and front, its middle, its nave's half width and length. */
  back: number
  hall: number
  mid: number
  hv: number
  hu: number
  /** The heads of its outer walls and of its nave's. */
  walls: number
  eaves: number
  /** The shops' fronts, and the building's. */
  shops: number
  front: number
  bays: number
  B: number
  pier: number
  deep: number
  storeys: Storey[]
  /** The floor over the first storey, and over the second. */
  floor: number
  top: number
}

const bay = (L: Lines, k: number) => -L.w / 2 + k * L.B
const entablature = (s: Storey) => Math.min(1.6, s.h * 0.13)

function linesOf(d: Basilica, w: number, l: number): Lines {
  const row = d.tabernae!
  const { back, front, mid, hallH } = hallLines(d, l)
  const P = d.platform ?? 1
  const bays = row.n + row.passages.length
  const B = w / bays
  const [s0, s1] = d.storeys
  return {
    w,
    P,
    back,
    hall: front,
    mid,
    hv: d.nave[0] / 2,
    hu: d.nave[1] / 2,
    walls: P + hallH,
    eaves: P + d.naveH,
    shops: l / 2 - (d.depth ?? 5),
    front: l / 2,
    bays,
    B,
    pier: Math.min(B * 0.36, 2.6),
    deep: s0.deep ?? 1.7,
    storeys: d.storeys,
    floor: P + s0.h,
    top: P + s0.h + (s1?.h ?? 0),
  }
}

export function aemilia(
  F0: Frame,
  d: Basilica,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const row = d.tabernae!
  const L = linesOf(d, w, l)
  const { back, hall: front, P } = L
  const [s0] = d.storeys
  const at = (a: number, z: number, build: (S: Site) => void) =>
    during(F0, YEARS, a, z, build)
  const each = (a: number, z: number, build: (S: Site, i: number) => void) => {
    for (let i = a; i <= z; i++) at(i, i, (S) => build(S, i))
  }
  const shopsOf = (S: Site, storeys: Storey[], top: 'bare' | 'terrace') =>
    tabernae(
      S,
      { ...d, storeys },
      { ...row, top },
      w,
      l,
      P,
      d.depth ?? 5,
      front,
      face,
      shade,
      NOW,
    )

  // The hall.
  at(0, 0, (S) => gutted(S, L))
  at(1, 1, (S) => roofing(S, L, face, shade))
  at(2, YEARS - 1, (S) => {
    S.box(-w / 2, w / 2, back, front, -S.deep, P, face)
    hall(S, d, w, l, face, shade, staging(S, BASILICA_WORKS))
  })
  // The shops and the front before them.
  at(0, 2, (S) => oldFront(S, L, face, shade))
  each(3, 7, (S, i) => {
    footing(S, L, i, face)
    shops(S, L, i, row.passages)
    lower(S, L, i, face, shade)
  })
  at(8, RESUMED, (S) => {
    platform(S, L, STONE)
    shopsOf(S, [s0], 'bare')
  })
  each(8, 12, (S, i) => upper(S, L, i, face, shade))
  at(FLED, RESUMED - 1, (S) => upper(S, L, FLED, face, shade))
  at(RESUMED, RESUMED, (S) => {
    upper(S, L, RESUMED, face, shade)
    steps(S, L, 0.4, face)
  })
  at(RESUMED + 1, YEARS - 1, (S) => {
    platform(S, L, face)
    steps(S, L, 1, face)
    shopsOf(S, d.storeys, 'terrace')
  })
  // The men at work.
  each(0, 12, (S, i) => clutter(S, () => works(S, L, i)))
  at(FLED, RESUMED - 1, (S) => clutter(S, () => works(S, L, FLED)))
  each(RESUMED, YEARS - 1, (S, i) => clutter(S, () => works(S, L, i)))
}

// --- Augustus's rebuilding ---------------------------------------------------------------------

/**
 * The rebuilding after the fire of 14 BCE, "really by Augustus and the friends of Paulus"
 * (Dio 54.24.3), year by year from 13 to 3 BCE, before the inscriptions of 2 BCE at its
 * corner. The finished building is basilica.ts's, its front one storey of arches under an
 * attic (Gorski and Packer 2015, ch. 5).
 *
 * Guessed: how long it took, that the hall went before the front as in Paullus's works, and
 * what stood in each year.
 */
const AUGUSTAN = 11
/** The year of Paullus's works each year's front is as far on as, from the third. */
const FRONT = [3, 4, 5, 6, 7]

export function aemiliaAugusti(
  F0: Frame,
  d: Basilica,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const row = d.tabernae!
  const L = linesOf(d, w, l)
  const z = L.floor
  for (let y = 0; y < AUGUSTAN; y++)
    during(F0, AUGUSTAN, y, y, (S) => {
      if (y < 2) {
        wreck(S, d, w, l, face, y ? 0.18 : 0.5)
        return clutter(S, () => cleared(S, L, y))
      }
      // The hall.
      if (y < 5) hallRising(S, L, y - 2)
      else if (y === 5) roofing(S, L, face, shade)
      else {
        S.box(-w / 2, w / 2, L.back, L.hall, -S.deep, L.P, face)
        hall(S, d, w, l, face, shade, staging(S, BASILICA_WORKS))
      }
      // The front.
      const i = FRONT[y - 2]
      if (i !== undefined) {
        footing(S, L, i, face)
        shops(S, L, i, row.passages)
        lower(S, L, i, face, shade)
      } else {
        platform(S, L, face)
        steps(S, L, y > 7 ? 1 : 0.4, face)
        const top = y < 10 ? 'bare' : 'attic'
        tabernae(S, d, { ...row, top }, w, l, L.P, d.depth ?? 5, L.hall, face, shade, NOW)
        // The attic from the Comitium's end, its Parthians set up behind the masons.
        if (y < 10)
          attic(
            S,
            w,
            l,
            L.hall,
            z,
            L.bays,
            face,
            [9, 4, 0][y - 7],
            [L.bays + 1, 11, 4][y - 7],
          )
      }
      clutter(S, () => labour(S, L, y, face))
    })
}

/** The hall in its first three years: its walls, its two orders of columns, the wall over them. */
function hallRising(F: Site, L: Lines, k: number) {
  const { w, back, hall: front, mid, hv, hu, walls, P } = L
  F.box(-w / 2, w / 2, back, front, -F.deep, P - 0.02, TUFA)
  F.paved(-w / 2, w / 2, back, front, P, STONE)
  const [n, full, t] = [[7, 19, 31][k], 31, 1.1]
  const c = (walls - P) / full
  rising(F, [-w / 2, w / 2, front - t, front], P, n + 2, full, c, TUFA, 11)
  rising(F, [-w / 2, w / 2, back, back + t], P, n, full, c, TUFA, 3)
  rising(F, [w / 2 - t, w / 2, back + t, front - t], P, n + 1, full, c, TUFA, 21)
  rising(F, [-w / 2, -w / 2 + t, back + t, front - t], P, n - 1, full, c, TUFA, 44)
  // The nave's columns from the Comitium's end, the upper order on the lower.
  const second = P + ORDER + BEAM
  for (const e of [-1, 1]) {
    const v = mid + e * hv
    const lower = [3, 12, COLUMNS][k] - (e > 0 && k < 2 ? 2 : 0)
    const upper = [0, 0, 9][k] - (e > 0 ? 2 : 0)
    for (let j = 0; j < COLUMNS; j++) {
      const u = hu - (2 * hu * j) / (COLUMNS - 1)
      if (j >= lower) {
        flat(F, square(u, v, 1.2), P + 0.02, RAW.concrete, COL.concrete)
        continue
      }
      F.column(u, v, THICK, P, ORDER, 'ionic', AFRICANO)
      if (j < upper) F.column(u, v, THICK * 0.7, second, UPPER, 'corinthian', AFRICANO)
    }
    const beams = k > 1 ? COLUMNS : lower - 3
    if (k && beams > 1) {
      const u = hu - (2 * hu * (beams - 1)) / (COLUMNS - 1)
      F.box(u, hu + 0.5, v - 0.45, v + 0.45, P + ORDER, second, MARBLE, MARBLE, true)
    }
  }
}

/** The burnt stone let down and stacked, and carted off. */
function cleared(F: Site, L: Lines, y: number) {
  const v0 = L.front + Frame.flight(L.P) + 3
  hoist(
    F,
    {
      foot: [y ? -18 : 20, L.mid],
      spread: [0, 1],
      head: [y ? -10 : 12, L.mid - L.hv + 1, 14],
    },
    STONE,
    L.P,
    5,
    0.35,
  )
  for (let k = 0; k < 7; k++)
    stack(
      F.sub(26 - k * 9.4, v0 + (k % 2) * 2.2, lag(k) * 0.2),
      k % 3 ? STONE : SOOT,
      3,
      1 + (k % 2),
      k,
    )
  for (let k = 0; k < 3; k++)
    drumDown(F.on(20 - k * 17, v0 + 5, 0, lag(k) * 0.2), THICK / 2, 4 + lag(k) * 2, TUFA)
  cart(F.sub(y ? -30 : 6, v0 + 5.6, 0.4), true, y + 2)
}

/** The men at work on it, and their yard. */
function labour(F: Site, L: Lines, y: number, face: THREE.Color) {
  const { w, P, back, mid, hv, hu, walls, eaves, floor, front, hall: v1 } = L
  const v0 = front + 1
  if (y < 5) {
    scaffold(
      F,
      ringFaces([-w / 2, w / 2, back, v1 - 2], 1.2, [true, y > 2, false, y > 2]),
      0,
      [6, 13, walls + 1][y - 2],
    )
    const u = [30, 4, -16][y - 2]
    hoist(
      F,
      {
        foot: [u, mid],
        spread: [0, 1],
        head: [u - 8, mid - hv + 0.6, [13, 15, 21][y - 2]],
      },
      y < 4 ? AFRICANO : MARBLE,
      P,
      4,
      0.3,
    )
  }
  if (y === 5)
    hoist(
      F,
      { foot: [-21, mid], spread: [0, 1], head: [-31, mid, eaves + 5] },
      SITE.timber,
      P,
      7,
      0.3,
    )
  if (y === 6)
    scaffold(
      F,
      [{ a: [-hu, mid + hv + 1], b: [4, mid + hv + 1], inward: [0, -1], reach: 0.9 }],
      walls + 1,
      eaves + 0.6,
    )
  const poles = (a: number, b: number, z: number) =>
    scaffold(
      F,
      [{ a: [a, front + 1.9], b: [b, front + 1.9], inward: [0, -1], reach: 1 }],
      0,
      z,
    )
  if (y === 5) poles(bay(L, 0) - 1, bay(L, 15) + 1, floor + 1)
  if (y === 6) poles(bay(L, 0) - 1, bay(L, 8) + 1, floor + 1)
  if (y === 7) poles(bay(L, 5), bay(L, 15) + 1, floor + ATTIC + 1)
  if (y === 8) poles(bay(L, 0) - 1, bay(L, 9), floor + ATTIC + 1)
  if (y === 9) poles(bay(L, 0) - 1, bay(L, 4), floor + ATTIC + 1)
  if (y > 2 && y < 10) {
    const u = [0, 0, 0, 28, 20, 8, -2, 14, -12, -26][y]
    const z = y < 5 ? P + 9 : y < 7 ? floor + 4 : floor + ATTIC + 5
    hoist(
      F,
      { foot: [u, front + 9], spread: [1, 0], head: [u, front - 0.4, z] },
      y > 7 ? PURPLE : face,
      0,
      3.4,
      0.4,
    )
  }
  if (y > 2 && y < 7) ramp(F, -30, front, P)
  // Marble, white and coloured, and what the concrete is made of.
  const at = (u: number, v: number, turn = 0) => F.sub(u, v0 + v, turn)
  const many = [0, 0, 6, 8, 8, 7, 6, 5, 4, 3, 1][y]
  for (let k = 0; k < many; k++) {
    const u = 27 - k * 7.1 + (lag(k * 3 + y) - 0.5) * 1.6
    if (Math.abs(u + 30) < 4) continue
    const col = y < 6 && k % 3 === 2 ? ANIO : k % 4 === 1 ? PURPLE : face
    stack(
      at(u, 4.6 + (k % 2) * 4, (lag(k + 9) - 0.5) * 0.2),
      col,
      3 + (k % 2),
      1 + Math.floor(lag(k * 5 + y) * 2.4),
      k + y,
    )
  }
  if (y < 5)
    for (let k = 0; k < 4 - (y - 2); k++)
      drumDown(F.on(14 - k * 10, v0 + 7 + (k % 2) * 1.4, 0.1), THICK / 2, ORDER, AFRICANO)
  if (y < 7) {
    pit(at(-39, 9.6))
    heap(at(-20, 10.4), 2.1, 1.3, COL.pozzolana, y)
    heap(at(-14.5, 10.6), 1.9, 1, COL.rubble, y + 3)
    cubes(at(33, 9.4), y)
  }
  if (y === 4 || y === 5) timbers(at(4, 10.4, Math.PI / 2), 10, y)
  if (y === 5) tileStacks(at(-16, 3.4), 6)
  if (y < 10) {
    shed(at(-42, 5, Math.PI))
    cart(at(22 - (y % 4) * 9, 9.2, 0.3 + (y % 3)), y % 2 === 0, y)
  }
  if (y > 7) heap(at(-36, 4), 1.6, 0.9, COL.chips, y)
}

/** The shops drawn as they stand, no part of them dated by itself. */
const NOW = { storey: () => {}, roof: () => {}, finish: () => {} }

// --- the hall ------------------------------------------------------------------------------

/** Where the nave's columns stand along it, and how high each order is with its architrave. */
const COLUMNS = 16
const [ORDER, UPPER, BEAM] = [8.3, 5.2, 0.9]
const THICK = 0.86

/** 55 BCE: the old roof off, the old columns taken down at one end and set up again at the other. */
function gutted(F: Site, L: Lines) {
  const { w, back, hall: front, mid, hv, hu, P } = L
  const old = OLD.P
  F.box(-w / 2, w / 2, back, front, -F.deep, old - 0.02, TUFA)
  F.paved(-w / 2, w / 2, back, front, old, STONE)
  // The wall the old shops lean on stands; the others go up anew from its ends.
  const c = 0.6
  ashlar(F, [-w / 2, w / 2, front - 1.1, front], old, 15.1, c, TUFA)
  rising(F, [-w / 2, w / 2, back, back + 1.1], old, 9, 31, c, TUFA, 3)
  rising(F, [w / 2 - 1.1, w / 2, back + 1.1, front - 1.1], old, 12, 31, c, TUFA, 21)
  rising(F, [-w / 2, -w / 2 + 1.1, back + 1.1, front - 1.1], old, 5, 31, c, TUFA, 44)
  for (const e of [-1, 1])
    for (let k = 0; k < COLUMNS; k++) {
      const [u, v] = [hu - (2 * hu * k) / (COLUMNS - 1), mid + e * hv]
      // How far round the work has come: set again, a footing, a pit, or not yet begun.
      const n = k + (e > 0 ? 3 : 0)
      if (n > 13) F.column(u, v, THICK, old, ORDER, 'ionic', TUFA)
      else if (n > 11) {
        flat(F, square(u, v, 1.5), old + 0.02, RAW.earth, COL.pit)
        clutter(F, () => heap(F.on(u + 0.3, v - e * 2.6, old), 1.3, 0.8, COL.rubble, k + 2))
      } else {
        flat(F, square(u, v, 1.35), old + 0.02, RAW.concrete, COL.concrete)
        if (n < 10) ashlar(F, [u - 0.8, u + 0.8, v - 0.8, v + 0.8], old, P, 0.4, STONE)
        else planks(F, [...square(u, v, 1.35), square(u, v, 1.35)[0]], old, old + 0.45, k)
        if (n < 6) F.column(u, v, THICK, P, ORDER, 'ionic', TUFA)
        else if (n === 6)
          F.drum(
            u,
            v,
            THICK / 2,
            THICK / 2,
            P,
            P + 3.4,
            12,
            TUFA,
            TUFA,
            0,
            Math.PI * 2,
            true,
          )
      }
    }
}

const square = (u: number, v: number, r: number): Pt[] => [
  [u - r, v - r],
  [u + r, v - r],
  [u + r, v + r],
  [u - r, v + r],
]

/** Where the nave's roof is tiled to, and boarded to, from the Comitium's end. */
const [TILED, BOARDED] = [-4, -17]

/** The summer of 54 BCE: walls and columns up, the roof on but for its last bays. */
function roofing(F: Site, L: Lines, face: THREE.Color, shade: THREE.Color) {
  const { w, P, back, hall: front, mid, hv, hu, walls, eaves } = L
  F.box(-w / 2, w / 2, back, front, -F.deep, P - 0.02, face)
  F.paved(-w / 2, w / 2, back, front, P, STONE)
  const look = F.b.look
  F.b.look = SKIN.courses * 10
  for (const r of [
    [-w / 2, w / 2, back, back + 1.1],
    [-w / 2, w / 2, front - 1.1, front],
    [-w / 2, -w / 2 + 1.1, back + 1.1, front - 1.1],
    [w / 2 - 1.1, w / 2, back + 1.1, front - 1.1],
  ] as Rect[])
    F.box(...r, P, walls, face)
  F.b.look = look
  // The nave: two orders of columns, and the wall on them with its windows.
  const spots: Pt[] = []
  for (const e of [-1, 1]) {
    for (let k = 0; k < COLUMNS; k++)
      spots.push([hu - (2 * hu * k) / (COLUMNS - 1), mid + e * hv])
    for (const v of [-hv / 3, hv / 3]) spots.push([e * hu, mid + v])
  }
  const ring = (z0: number, z1: number, t: number, col: THREE.Color) => {
    for (const e of [-1, 1]) {
      F.box(-hu - t, hu + t, mid + e * hv - t, mid + e * hv + t, z0, z1, col, col, true)
      F.box(e * hu - t, e * hu + t, mid - hv + t, mid + hv - t, z0, z1, col, col, true)
    }
  }
  const second = P + ORDER + BEAM
  for (const [u, v] of spots) {
    F.column(u, v, THICK, P, ORDER, 'ionic', TUFA)
    F.column(u, v, THICK * 0.7, second, UPPER, 'ionic', TUFA)
  }
  ring(P + ORDER, second, 0.45, STONE)
  ring(second + UPPER, eaves, 0.45, shade)
  const n = 16
  const pitch = (2 * hu) / n
  for (const e of [-1, 1])
    for (let k = 0; k < n; k++)
      for (const x of [-0.95, 0.95]) {
        const u = -hu + (k + 0.5) * pitch + x
        for (const o of [-0.47, 0.47]) {
          const v = mid + e * hv + o
          F.quad(
            [u - 0.65, v, eaves - 3.2],
            [u + 0.65, v, eaves - 3.2],
            [u + 0.65, v, eaves - 1.1],
            [u - 0.65, v, eaves - 1.1],
            PART.dark,
          )
        }
      }
  // The galleries' floors over the aisles, boarded as far as the roof is.
  for (const [a, b] of [
    [back + 1.1, mid - hv - 0.45],
    [mid + hv + 0.45, front - 1.1],
  ])
    for (let u = BOARDED + 6; u < w / 2 - 2; u += 2)
      F.box(
        u,
        u + 1.96,
        a,
        b,
        second - 0.2,
        second,
        COL.plank[Math.floor(lag(u + a) * 3)],
        undefined,
        true,
      )
  // The nave's roof.
  const run = hv + 0.5
  const rise = run * 0.2
  rafters(F, -hu - 0.4, hu + 0.4, mid - run, mid + run, eaves, eaves + rise, 'u')
  const N = F.sub(0, mid, Math.PI / 2)
  covering(N, run, BOARDED, TILED, eaves - 0.02, rise, null)
  covering(N, run, TILED, hu + 0.5, eaves, rise, C.roofTemple)
  for (const e of [-1, 1])
    F.tri(
      [e * hu, mid - hv, eaves],
      [e * hu, mid + hv, eaves],
      [e * hu, mid, eaves + rise],
      shade,
    )
  aisles(F, L)
}

/** The aisles' low roof round the nave: tiled at one end, its timbers bare at the other. */
function aisles(F: Site, L: Lines) {
  const { w, back, hall: front, mid, hv, hu, walls } = L
  const z = walls + 0.2
  const low = 0.2
  const [v0, v1, u1] = [back - 0.5, front + 0.5, w / 2 + 0.5]
  const long = front + 0.5 - (mid + hv)
  const up = z + long * low
  const look = F.b.look
  F.b.look = SKIN.roof * 10 + 0.21 * 0.9
  const run = Math.hypot(long, long * low)
  const far = TILED + 9
  for (const [a, b] of [
    [v1, mid + hv],
    [v0, mid - hv],
  ])
    F.skinQuad(
      [far, a, z, 0, run, run],
      [u1, a, z, u1 - far, run, run],
      [u1 - long, b, up, u1 - long - far, 0, run],
      [far, b, up, 0, 0, run],
      C.roofTemple,
    )
  F.skinQuad(
    [u1, v0, z, 0, run, run],
    [u1, v1, z, v1 - v0, run, run],
    [u1 - long, mid + hv, up, v1 - v0 - long, 0, run],
    [u1 - long, mid - hv, up, long, 0, run],
    C.roofTemple,
  )
  F.b.look = look
  for (const e of [-1, 1]) {
    const [out, wall] = e > 0 ? [front - 0.2, mid + hv] : [back + 0.2, mid - hv]
    for (let u = -w / 2 + 0.5; u < far + 2; u += 1.9)
      beam(
        F,
        [u, out, z],
        [u, Math.abs(u) > hu ? mid + e * 2 : wall, up],
        0.24,
        SITE.timber,
      )
    // Boards on the first of them.
    for (let k = 0; k < 6; k++) {
      const t = (q: number) => [wall + (out - wall) * (1 - q), z + 0.14 + (up - z) * q]
      const [[a, za], [b, zb]] = [t(k / 6), t((k + 0.95) / 6)]
      const to = far - 5 - lag(k * 5 + e) * 5
      F.quad([to, a, za], [far, a, za], [far, b, zb], [to, b, zb], COL.plank[k % 3])
    }
  }
}

// --- the front -------------------------------------------------------------------------------

/** The shops and two-storeyed portico the hall was built behind, trading as before. */
function oldFront(F: Site, L: Lines, face: THREE.Color, shade: THREE.Color) {
  const { w, hall: back, front } = L
  const { P, set, depth, storeys, row } = OLD
  const v = front - set
  F.box(-w / 2, w / 2, back, v, -F.deep, P, face)
  F.steps(-w / 2, w / 2, v, v + Frame.flight(P), 0, P, '+v', face)
  // Framed as the old building was, which stood round its own middle.
  const G = F.sub(0, back)
  tabernae(
    G,
    { storeys, bay: 4.5, nave: [12, 78], naveH: 19 },
    row,
    w,
    2 * (v - back),
    P,
    depth,
    0,
    face,
    shade,
    NOW,
  )
}

/** The front's platform up to the new floor, and where the new steps are not yet laid. */
function platform(F: Site, L: Lines, col: THREE.Color) {
  const { w, P, hall: back, front } = L
  F.box(-w / 2, w / 2, back, front, -F.deep, P, col)
}

/** The steps along the front, laid as far as `share` of it from the Comitium's end. */
function steps(F: Site, { w, P, front }: Lines, share: number, face: THREE.Color) {
  F.steps(w / 2 - w * share, w / 2, front, front + Frame.flight(P), 0, P, '+v', face)
}

/** The old front gone: a trench along the new one's line, blocks in it, then the floor behind. */
function footing(F: Site, L: Lines, i: number, face: THREE.Color) {
  const { w, P, hall: back, shops: vS, front, bays, pier, deep } = L
  if (i > 4) return platform(F, L, STONE)
  const inner = front - deep - 0.7
  ashlar(F, [-w / 2, w / 2, back, vS + 0.6], -F.deep, P, 0.45, ANIO)
  if (i > 3) {
    F.box(-w / 2, w / 2, vS + 0.6, inner, -F.deep, P - 0.02, COL.concrete)
    flat(F, corners([-w / 2, w / 2, vS + 0.6, inner]), P, RAW.concrete, COL.concrete)
    planks(
      F,
      [
        [-w / 2, inner + 0.05],
        [w / 2, inner + 0.05],
      ],
      0,
      P + 0.15,
      5,
    )
  } else flat(F, corners([-w / 2, w / 2, vS + 0.6, inner]), 0.06, RAW.earth, COL.earth)
  flat(F, corners([-w / 2 - 1.4, w / 2 + 1.4, inner, front + 1]), 0.05, RAW.earth, COL.pit)
  for (let k = 0; k <= bays; k++) {
    const u = bay(L, k)
    // From the Comitium's end, two courses in 52 and up to the floor the year after.
    const n = i > 3 ? 4 : k > 9 ? 3 : k > 6 ? 2 : k > 4 ? 1 : 0
    if (n)
      ashlar(
        F,
        [u - pier / 2 - 0.25, u + pier / 2 + 0.25, front - deep - 0.3, front + 0.3],
        0,
        (P * n) / 4,
        P / 4,
        n > 3 ? face : STONE,
      )
  }
}

const corners = ([u0, u1, v0, v1]: Rect): Pt[] => [
  [u0, v0],
  [u1, v0],
  [u1, v1],
  [u0, v1],
]

/** The shops' cross-walls going up in red tufa, then the concrete over them on its boards. */
function shops(F: Site, L: Lines, i: number, ways: number[]) {
  const { w, P, hall: back, shops: vS, floor, bays } = L
  const c = (floor - P) / 15
  for (let k = 0; k <= bays; k++) {
    const u = bay(L, k)
    const r: Rect = [Math.max(u - 0.45, -w / 2), Math.min(u + 0.45, w / 2), back, vS]
    // From the Comitium's end here too.
    const n = YEAR.shops[i] + (YEAR.shops[i] < 15 ? (k / bays - 0.5) * 5 : 0)
    rising(F, r, P, n, 15, c, ANIO, k * 7 + 3)
  }
  // The ways through to the hall, already cut in its wall.
  for (const k of ways) {
    const [a, b] = [bay(L, k) + 0.9, bay(L, k + 1) - 0.9]
    F.box(a, b, back, back + 0.06, P, P + 4.6, PART.dark, null)
    F.box(a - 0.3, b + 0.3, back, back + 0.2, P + 4.6, P + 5.1, STONE)
  }
  if (i < 6) return
  const cast = i > 6 ? 0 : 7
  for (let k = 0; k < bays; k++) {
    const [a, b] = [bay(L, k) + 0.45, bay(L, k + 1) - 0.45]
    if (k >= cast) {
      F.box(a, b, back, vS, floor - 0.7, floor - 0.02, COL.concrete, null, true)
      flat(F, corners([a, b, back, vS]), floor, RAW.concrete, COL.concrete)
      continue
    }
    // Boards laid on props, for the next to be cast on.
    if (k < cast - 3) continue
    for (let v = back; v < vS - 0.5; v += 1.5)
      F.box(
        a,
        b,
        v,
        v + 1.44,
        floor - 0.8,
        floor - 0.7,
        COL.plank[Math.floor(lag(v + k) * 3)],
        undefined,
        true,
      )
    for (const v of [back + 2, vS - 1])
      for (const u of [a + 0.5, b - 0.5])
        beam(F, [u, v, P], [u, v, floor - 0.8], 0.2, SITE.timber)
  }
}

/** A pier of the front with the half-column on it, `n` courses high of `full`. */
function pierAt(
  F: Site,
  L: Lines,
  k: number,
  z: number,
  s: Storey,
  n: number,
  full: number,
) {
  if (n <= 0) return
  const { pier, deep, front } = L
  const h = s.h - entablature(s)
  const u = bay(L, k)
  const m = Math.min(n, full)
  const c = h / full
  ashlar(F, [u - pier / 2, u + pier / 2, front - deep, front], z, z + m * c, c, STONE)
  // As far out as the finished ones, uncut as yet.
  const d = Math.min(pier * 0.7, Frame.diameter(h, s.order ?? 'doric') * 1.1)
  F.drum(
    u,
    front + d * 0.1,
    d * 0.53,
    d * 0.5,
    z,
    z + m * c,
    8,
    STONE,
    STONE,
    -0.1,
    Math.PI + 0.1,
    true,
  )
}

/** A storey's arches over the bays from `from` on, as the finished front has them. */
function arches(
  F: Site,
  L: Lines,
  from: number,
  z: number,
  s: Storey,
  face: THREE.Color,
  shade: THREE.Color,
) {
  if (from >= L.bays) return
  const { w, front, shops: vS, B } = L
  F.sub(0, front, Math.PI).arcade(
    -w / 2,
    -bay(L, from),
    0,
    front - vS,
    z,
    [s],
    B,
    face,
    shade,
    undefined,
    0,
    face,
    false,
  )
}

/** Centering set up in the next bays to be arched. */
function centred(F: Site, L: Lines, from: number, n: number, z: number, s: Storey) {
  const { pier, deep, front } = L
  const crown = z + s.h - entablature(s) - 0.35
  for (let k = Math.max(0, from - n); k < from; k++) {
    const [a, b] = [bay(L, k) + pier / 2, bay(L, k + 1) - pier / 2]
    const spring = crown - (b - a) / 2
    centering(F, a, b, front - deep, deep, spring, crown)
    for (const u of [a + 0.2, b - 0.2])
      for (const v of [front - deep + 0.3, front - 0.3])
        beam(F, [u, v, z], [u, v, spring - 0.1], 0.22, SITE.timber)
  }
}

function lower(F: Site, L: Lines, i: number, face: THREE.Color, shade: THREE.Color) {
  const n = YEAR.low[i]
  if (!n) return
  const from = i === 7 ? 7 : L.bays + 1
  for (let k = 0; k <= Math.min(from - 1, L.bays); k++) {
    const lead = n < LOW ? Math.round((k / L.bays - 0.5) * 4 + (lag(k + i) - 0.5)) : 0
    pierAt(F, L, k, L.P, L.storeys[0], Math.max(1, n + lead), LOW)
  }
  if (i > 5) centred(F, L, Math.min(from, L.bays), i === 6 ? 5 : 4, L.P, L.storeys[0])
  arches(F, L, from, L.P, L.storeys[0], face, shade)
}

/** The second storey: the rooms over the shops, the piers before them and their arches. */
function upper(F: Site, L: Lines, i: number, face: THREE.Color, shade: THREE.Color) {
  const { w, floor, hall: back, shops: vS, bays, top } = L
  const s = L.storeys[1]
  const from = bays - YEAR.arches[i]
  for (let k = 0; k < Math.max(from, 0); k++) {
    const n = YEAR.high[i]
    const lead = n < HIGH ? Math.round((k / bays - 0.5) * 3 + (lag(k * 3 + i) - 0.5)) : 0
    pierAt(F, L, k, floor, s, n + lead, HIGH)
  }
  if (from === bays) pierAt(F, L, bays, floor, s, YEAR.high[i], HIGH)
  // What was left on its centering stood on it.
  if (YEAR.high[i] >= HIGH && from > 0) centred(F, L, from, 3, floor, s)
  arches(F, L, from, floor, s, face, shade)
  const n = YEAR.rooms[i]
  if (!n) return
  const c = s.h / 12
  const t = 0.6
  const wall = (r: Rect, seed: number) => rising(F, r, floor, n, 12, c, ANIO, seed)
  wall([-w / 2, -w / 2 + t, back, vS - t], 5)
  wall([w / 2 - t, w / 2, back, vS - t], 9)
  // The front between its doors, whose heads are laid once it is over them.
  const door = 0.6
  const edges = [
    -w / 2,
    ...Array.from({ length: bays }, (_, k) => {
      const m = bay(L, k + 0.5)
      return [m - door, m + door]
    }).flat(),
    w / 2,
  ]
  for (let k = 0; k < edges.length; k += 2)
    wall([edges[k], edges[k + 1], vS - t, vS], k + 30)
  if (n >= 12)
    for (let k = 1; k < edges.length - 1; k += 2)
      ashlar(F, [edges[k], edges[k + 1], vS - t, vS], floor + 4 * c, top, c, ANIO)
  if (i >= RESUMED) F.box(-w / 2, w / 2, back, vS + 0.1, top - 0.2, top + 0.3, COL.concrete)
}

// --- the men at work ---------------------------------------------------------------------------

/** The scaffolds, the cranes and the yard before the front, clear of Cloacina's shrine. */
function works(F: Site, L: Lines, i: number) {
  const { w, P, back, mid, hv, hu, walls, eaves, floor, top, front, shops: vS } = L
  const idle = i >= FLED && i < RESUMED
  const yard0 = front + 1

  // The hall: poles round its walls while they rise, then on the aisles round the nave.
  if (i === 0) {
    scaffold(F, ringFaces([-w / 2, w / 2, back, vS], 1.2, [true, false, false, true]), 0, 9)
    hoist(
      F,
      { foot: [4, mid + 1], spread: [0, 1], head: [13, mid - hv + 1, 15] },
      TUFA,
      OLD.P,
      5,
      0.3,
    )
  }
  if (i === 1) {
    scaffold(
      F,
      ringFaces([-w / 2, w / 2, back, L.hall - 2], 1.2, [false, true, false, true]),
      0,
      walls + 1,
    )
    scaffold(
      F,
      [
        {
          a: [-hu - 1, mid - hv - 1],
          b: [-hu - 1, mid + hv + 1],
          inward: [1, 0],
          reach: 0.9,
        },
      ],
      walls,
      eaves + 1.2,
    )
    hoist(
      F,
      { foot: [-21, mid], spread: [0, 1], head: [-31, mid, eaves + 5] },
      SITE.timber,
      P,
      7,
      0.3,
    )
  }
  if (i === 2)
    scaffold(
      F,
      [
        {
          a: [-hu, mid + hv + 1],
          b: [-4, mid + hv + 1],
          inward: [0, -1],
          reach: 0.9,
        },
      ],
      walls + 1,
      eaves + 0.6,
    )

  // The front: poles before the bays in hand.
  const poles = (a: number, b: number, z: number) =>
    scaffold(
      F,
      [{ a: [a, front + 1.5], b: [b, front + 1.5], inward: [0, -1], reach: 1 }],
      0,
      z,
    )
  if (i === 6 || i === 7) poles(bay(L, 0) - 1, bay(L, i === 6 ? 15 : 8) + 1, floor + 1)
  if (i > 8 && i < FLED)
    poles(bay(L, 0) - 1, bay(L, i < 11 ? 15 : i === 11 ? 9 : 6), top + 1)
  // Left standing where the last arches wait on their centering.
  if (idle) poles(bay(L, 2), bay(L, 6), top + 0.4)
  if (i === RESUMED) poles(bay(L, 0) - 1, bay(L, 7), top + 1.4)
  if (i === RESUMED + 1) poles(bay(L, 0) - 1, bay(L, 3), top + 1.4)
  if ((i > 2 && i < FLED) || i === RESUMED) {
    const u = [0, 0, 0, 30, 24, 14, 4, -4, 20, 8, -2, 0, -14][i] ?? 4
    const z = i < 6 ? P + 9 : i < 8 ? floor + 4 : top + 4
    hoist(
      F,
      { foot: [u, front + 10], spread: [1, 0], head: [u, front - 0.8, z] },
      STONE,
      0,
      i < 6 ? 3 : 3.6,
      0.4,
    )
    if (i > 5 && i < 12)
      hoist(
        F,
        {
          foot: [u - 26, front + 10],
          spread: [1, 0],
          head: [u - 26, front - 0.8, z - 1],
        },
        STONE,
        0,
        6,
        0.4,
      )
  }
  // A way up over the steps not yet laid.
  if (i > 3 && i <= RESUMED) ramp(F, -30, front, P)
  yard(F, i, yard0, idle)
}

/** A gangway of boards from the ground up to the floor. */
function ramp(F: Site, u: number, v: number, P: number) {
  const long = 5.5
  for (let k = 0; k < 8; k++) {
    const at = (t: number) => [v + long * t, (P + 0.1) * (1 - t) + 0.08]
    const [[a, za], [b, zb]] = [at(k / 8), at((k + 0.95) / 8)]
    F.quad(
      [u - 1.5, a, za],
      [u + 1.5, a, za],
      [u + 1.5, b, zb],
      [u - 1.5, b, zb],
      COL.plank[k % 3],
    )
  }
  for (const e of [-1.4, 1.4])
    beam(F, [u + e, v, P], [u + e, v + long, 0], 0.22, SITE.timber)
}

function yard(F: Site, i: number, v0: number, idle: boolean) {
  const at = (u: number, v: number, turn = 0) => F.sub(u, v0 + v, turn)
  // The old columns lying till their footings are ready, and the old roof's timber and tiles.
  if (i === 0) {
    for (let k = 0; k < 9; k++) {
      const [u, v] = [16 - Math.floor(k / 3) * 9, 2.6 + (k % 3) * 1.6]
      for (const e of [-2.6, 2.6])
        F.box(u + e - 0.1, u + e + 0.1, v0 + v - 0.6, v0 + v + 0.6, 0, 0.16, SITE.timber)
      drumDown(F.on(u, v0 + v, 0.16, (lag(k) - 0.5) * 0.05), THICK / 2, 7.2, TUFA)
    }
    timbers(at(-22, 4, Math.PI / 2), 9, 3)
    timbers(at(-22, 7, Math.PI / 2), 9, 8)
  }
  if (i < 2) {
    tileStacks(at(-34, 3), 3 + i * 3)
    pit(at(-36, 7.5))
    heap(at(26, 5), 1.9, 1.1, i ? COL.pozzolana : COL.rubble, 4)
  }
  if (i === 1) {
    timbers(at(4, 4, Math.PI / 2), 10, 2)
    timbers(at(4, 7, Math.PI / 2), 10, 5)
    tileStacks(at(-16, 3), 6)
    tileStacks(at(-16, 5.6), 5)
  }
  // Travertine and tufa for the front, and the lime and sand for its concrete.
  const many =
    [0, 0, 5, 9, 9, 9, 8, 7, 7, 6, 5, 4, 4][i] ?? (idle ? 4 : i === RESUMED ? 4 : 1)
  for (let k = 0; k < many; k++) {
    const u = 27 - k * 7.1 + (lag(k * 3) - 0.5) * 1.6
    const v = 4.2 + (k % 2) * 4.4
    if (Math.abs(u + 30) < 4) continue
    const red = k % 3 === 2 && i < 12
    stack(
      at(u, v, (lag(k + 9) - 0.5) * 0.2),
      red ? ANIO : STONE,
      3 + (k % 2),
      1 + Math.floor(lag(k * 5 + i) * 2.6),
      k + i,
    )
  }
  if (i > 2 && i < FLED) {
    pit(at(-39, 9.6))
    heap(at(-20, 10.4), 2.1, 1.3, COL.pozzolana, i)
    if (i < 9) heap(at(-14.5, 10.6), 1.9, 1, COL.rubble, i + 3)
    cubes(at(33, 9.4), i)
    timbers(at(16, 10.6, Math.PI / 2), 8, i)
  }
  if (i > 1 && i < YEARS - 1) shed(at(-42, idle ? 4 : 5, Math.PI))
  if (!idle && i < YEARS - 1) cart(at(22 - (i % 4) * 9, 9.2, 0.3 + (i % 3)), i % 2 === 0, i)
  if (i === YEARS - 1) heap(at(-36, 3), 1.6, 0.9, COL.chips, 7)
}
