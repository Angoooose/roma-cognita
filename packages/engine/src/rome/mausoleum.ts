/**
 * The Mausoleum of Augustus, which the model's years only ever see going up.
 *
 * Its plan is von Hesberg's (Hesberg and Panciera, Das Mausoleum des Augustus, 1994, figs
 * 1 and 2, reproduced in the METU thesis `ozdengiz-mausoleum`, fig. 27), which numbers
 * its ring walls 0 to 5 from the middle out, with the buttresses and chambers between them
 * from the survey of Cordingley and Richmond (PBSR 10, 1927, pp. 23–35, pls X and XIV):
 * twelve half-round niches behind the outer wall, each split by a rib, twelve wedge-shaped
 * chambers within them, and a passage from the door on the south through the first three walls.
 *
 * How it goes up is theirs too, read off the marks in its concrete: the stone facing laid
 * "course by course, the concrete followed"; walls with no stone face built behind short
 * planks "kept firm and parallel by ties at the top and supported at the bottom by the
 * earth-filling"; the whole "rising layer by layer evenly over its whole area", and earth
 * rammed into the compartments as each layer hardened. So it has no scaffold. The courses of
 * the passage were 2 ft 3 in to 2 ft 6 in high, and the lifts are drawn at the same (`LIFT`).
 * Its passages were vaulted over wooden centring.
 *
 * What no source gives, and is drawn by guess: which year each part was reached, the order
 * the gangs went round in, the cranes' places, the ramp of earth, and the yard. Those follow
 * how Romans built: cranes from Vitruvius 10.2; sand, lime and stone sorted into heaps as on
 * the site at Pompeii left half done in 79 CE (Vaserman et al., Nature Communications 16,
 * 2025); a ramp as Chersiphron's at Ephesus (Pliny, NH 36.96); travertine come by river
 * (Strabo 5.3.11), so its stacks lie towards the Tiber.
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { ALWAYS, BLOCK, LIFT, type Pt, RAW, SKIN } from './builder.ts'
import { cart, timbers } from './harbour.ts'
import { beam, hoist, lag, SITE_COLOURS as SITE } from './works.ts'

/** The faces of its rings, metres from the middle, inner and outer, and what is between them. */
const RING = {
  core: 4.5,
  one: [7.35, 9.8],
  two: [12.3, 18],
  three: [20.9, 23.9],
  four: [29.6, 31.6],
  /** The concrete of the outer wall, and the travertine in front of it. */
  five: [39.3, 43.05],
  face: 44.5,
} as const
/** The top of its bed of concrete, the floor inside it, over the ground. */
const FLOOR = 1.8
/** Where the outer wall's courses start, over its steps and base. */
const SPRING = 2.5
/** Its whole height, to the top of the cornice (Sovrintendenza Capitolina, "alto circa m 12"). */
const COURSES = 12
const TOP = 12
/** The passage: half as wide between its walls' faces, bare and lined with travertine, and those walls' outer sides. */
const PASSAGE = { lined: 1.625, bare: 2.45, side: 4.9 }
/** The door, half as wide, and how many courses up its head is. */
const DOOR = { half: 1.75, courses: 7 }
/** The niches: how far they reach in, and half the thickness of the ribs between their halves. */
const NICHE = { r: 7.4, rib: 1 }
/** Half the thickness of the walls between the wedge-shaped chambers: "eight-foot radiating walls". */
const SPOKE = 1.22
/** The crown of the vaults over the ring passages, 11.5 m over their floor. */
const CROWN = FLOOR + 11.5
/** Half-bays round it: a niche's half each. */
const HALVES = 24
const STEP = (Math.PI * 2) / HALVES
const SOUTH = Math.PI / 2

/** How far each part had got, a year a line: by guess, but for all rising together. */
interface Stage {
  /** Courses of the outer face; lifts of rings 4, 3, 2, 1 and the core. */
  face: number
  four: number
  three: number
  two: number
  one: number
  core: number
  /** How far the gangs working round it are apart, in courses. */
  uneven: number
}
const YEARS: (Stage | null)[] = [
  // The bed of concrete.
  null,
  { face: 2, four: 2, three: 2, two: 2, one: 3, core: 3, uneven: 0.8 },
  { face: 6, four: 6, three: 7, two: 8, one: 8, core: 9, uneven: 1.1 },
  { face: 9.6, four: 11, three: 12, two: 13, one: 13, core: 14, uneven: 1.2 },
  { face: 12, four: 17, three: 19, two: 21, one: 21, core: 23, uneven: 0.6 },
]

const COL = {
  concrete: new THREE.Color('#B7A78F'),
  earth: new THREE.Color('#A0865F'),
  pit: new THREE.Color('#957C57'),
  pozzolana: new THREE.Color('#8A7060'),
  rubble: new THREE.Color('#A8967C'),
  lime: new THREE.Color('#F1EDE4'),
  chips: new THREE.Color('#D2C2A0'),
  water: new THREE.Color('#7F9AA0'),
  plank: [
    new THREE.Color('#A98C66'),
    new THREE.Color('#9A7E5B'),
    new THREE.Color('#B39770'),
  ],
  white: new THREE.Color('#FFFFFF'),
}

const at = (r: number, a: number): Pt => [Math.cos(a) * r, Math.sin(a) * r]
/** The angle a point `t` off a line from the middle lies round from it, at radius r. */
const off = (t: number, r: number) => Math.asin(t / r)
const arc = (r: number, a0: number, a1: number, n: number): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => at(r, a0 + ((a1 - a0) * i) / n))

export function mausoleum(F: Frame, face: THREE.Color) {
  const b = F.b
  const W = b.works
  // Never seen finished: with no works it stands as they left it.
  if (!W) return raise(F, face, YEARS.length - 1)
  const occludes = b.occludes
  b.rise = null
  for (let y = Math.max(W.from, W.first); y <= Math.min(W.to, W.last); y++) {
    b.dates = [y, y, 1, 0]
    const i = Math.round(((y - W.from) / Math.max(1, W.years - 1)) * (YEARS.length - 1))
    raise(F, face, i)
  }
  b.dates = ALWAYS
  b.occludes = occludes
}

/** Paints what `build` builds as one of the site's stuffs (`RAW`). */
function as(F: Frame, kind: number, build: () => void) {
  const look = F.b.look
  F.b.look = SKIN.raw * 10 + kind
  build()
  F.b.look = look
}

/** A polygon lying at `z`, or at each corner's own height. */
function flat(
  F: Frame,
  ring: Pt[],
  z: number | ((p: Pt) => number),
  kind: number,
  col: THREE.Color,
) {
  const pts = ring.map(([x, y]) => new THREE.Vector2(x, y))
  const p = (i: number) => {
    const [u, v] = ring[i]
    return [u, v, typeof z === 'number' ? z : z(ring[i]), u, v, 0]
  }
  as(F, kind, () => {
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(pts, []))
      F.tri(p(i), p(j), p(k), col)
  })
}

/** Upright faces along a line of points, from z0 to z1. */
function upright(
  F: Frame,
  line: Pt[],
  z0: number,
  z1: number,
  kind: number,
  col: THREE.Color,
) {
  if (z1 <= z0) return
  as(F, kind, () => {
    let s = 0
    for (let i = 0; i + 1 < line.length; i++) {
      const [p, q] = [line[i], line[i + 1]]
      const e = s + Math.hypot(q[0] - p[0], q[1] - p[1])
      F.skinQuad(
        [...p, z0, s, z0, 0],
        [...q, z0, e, z0, 0],
        [...q, z1, e, z1, 0],
        [...p, z1, s, z1, 0],
        col,
      )
      s = e
    }
  })
}

/**
 * A curved run of travertine between radii r0 and r1, from course height z0 to z1, its
 * joints counted from the angle `from`; its outer face shaded round.
 */
function stones(
  F: Frame,
  [r0, r1]: readonly [number, number],
  [a0, a1]: [number, number],
  [z0, z1]: [number, number],
  col: THREE.Color,
  from = a0,
  /** Whether its inner face shows. */
  back = true,
) {
  const n = Math.max(1, Math.ceil(((a1 - a0) * r1) / 4.4))
  const p = (i: number, r: number, z: number) => {
    const a = a0 + ((a1 - a0) * i) / n
    return [...at(r, a), z, (a - from) * r1, z, 0]
  }
  const out = (i: number) => {
    const [x, y] = at(1, a0 + ((a1 - a0) * i) / n)
    return [F.r[0] * x + F.f[0] * y, F.r[1] * x + F.f[1] * y, 0]
  }
  as(F, RAW.ashlar, () => {
    for (let i = 0; i < n; i++) {
      const [o0, o1] = [out(i), out(i + 1)]
      F.tri(p(i, r1, z0), p(i + 1, r1, z0), p(i + 1, r1, z1), col, [o0, o1, o1])
      F.tri(p(i, r1, z0), p(i + 1, r1, z1), p(i, r1, z1), col, [o0, o1, o0])
      if (back)
        F.skinQuad(p(i, r0, z0), p(i + 1, r0, z0), p(i + 1, r0, z1), p(i, r0, z1), col)
      // Seen from above: rows of blocks, breaking joint from one to the next.
      const rows = Math.max(1, Math.round((r1 - r0) / 0.75))
      for (let j = 0; j < rows; j++) {
        const [ra, rb] = [r0 + ((r1 - r0) * j) / rows, r0 + ((r1 - r0) * (j + 1)) / rows]
        const t = (q: number[], h: number) => [...q.slice(0, 4), SPRING + j * LIFT + h, 0]
        F.skinQuad(
          t(p(i, ra, z1), 0.001),
          t(p(i + 1, ra, z1), 0.001),
          t(p(i + 1, rb, z1), LIFT - 0.001),
          t(p(i, rb, z1), LIFT - 0.001),
          col,
        )
      }
    }
    for (const i of [0, n])
      F.skinQuad(
        [...p(i, r0, z0).slice(0, 3), 0, z0, 0],
        [...p(i, r1, z0).slice(0, 3), r1 - r0, z0, 0],
        [...p(i, r1, z1).slice(0, 3), r1 - r0, z1, 0],
        [...p(i, r0, z1).slice(0, 3), 0, z1, 0],
        col,
      )
  })
}

/** Runs of equal values of `of` over 0 to n, as [value, first, one past last]. */
function runs<T>(n: number, of: (i: number) => T): [T, number, number][] {
  const out: [T, number, number][] = []
  for (let i = 0; i < n; i++) {
    const v = of(i)
    const last = out[out.length - 1]
    if (last && last[0] === v) last[2] = i + 1
    else out.push([v, i, i + 1])
  }
  return out
}

/**
 * A ring of travertine going up in courses from z0, each block's own number of courses
 * given by `up`; open at `gaps`, [middle, half-width], as angles, up to `gap` courses.
 */
function ring(
  F: Frame,
  r: readonly [number, number],
  z0: number,
  up: (a: number) => number,
  col: THREE.Color,
  gaps: [number, number][] = [],
) {
  // Whole blocks between one opening and the next.
  const ends = gaps.length ? [...gaps, [gaps[0][0] + Math.PI * 2, gaps[0][1]]] : []
  const spans: [number, number][] = gaps.length
    ? gaps.map(([m, h], i) => [m + h, ends[i + 1][0] - ends[i + 1][1]])
    : [[SOUTH, SOUTH + Math.PI * 2]]
  for (const [s0, s1] of spans) {
    const n = Math.max(1, Math.round(((s1 - s0) * r[1]) / BLOCK))
    const w = (s1 - s0) / n
    const c = (j: number) => up(s0 + (j + 0.5) * w)
    const all = Array.from({ length: n }, (_, j) => c(j))
    const low = Math.min(...all)
    if (low > 0) stones(F, r, [s0, s1], [z0, z0 + low * LIFT], col, s0)
    for (let k = low; k < Math.max(...all); k++)
      for (const [on, j0, j1] of runs(n, (j) => all[j] > k))
        if (on)
          stones(
            F,
            r,
            [s0 + j0 * w, s0 + j1 * w],
            [z0 + k * LIFT, z0 + (k + 1) * LIFT],
            col,
            s0,
          )
  }
}

/** The whole of it and its site, in stage `i` of its years. */
function raise(F: Frame, face: THREE.Color, i: number) {
  const s = YEARS[i]
  F.b.occludes = true
  if (s) building(F, face, s, i)
  else bed(F, face)
  // What lies about a site is too slight to darken what is round it.
  F.b.occludes = false
  ground(F)
  yard(F, face, i)
}

/**
 * The bed of concrete it all stands on, 3.7 m thick in von Hesberg's section and the half
 * of that over the ground: poured in lifts behind planks from the south both ways round,
 * the first stones of the inner walls set on what is done.
 */
function bed(F: Frame, face: THREE.Color) {
  const R = 46.2
  const lift = FLOOR / 3
  const lifts = (k: number) => {
    const round = (k + 0.5) / HALVES
    return round < 0.3 || round > 0.86
      ? 3
      : round < 0.44
        ? 2
        : round < 0.55
          ? 1
          : round > 0.75
            ? 2
            : round > 0.67
              ? 1
              : 0
  }
  for (let k = 0; k < HALVES; k++) {
    const [a0, a1] = [SOUTH + k * STEP, SOUTH + (k + 1) * STEP]
    const h = lifts(k)
    if (!h) {
      flat(F, [[0, 0], ...arc(R, a0, a1, 4)], 0.07, RAW.earth, COL.pit)
      continue
    }
    const z = h * lift
    flat(F, [[0, 0], ...arc(R, a0, a1, 4)], z, RAW.concrete, COL.concrete)
    planks(F, arc(R + 0.05, a0, a1, 4), 0, z, k)
    for (const [side, a] of [
      [k - 1, a0],
      [k + 1, a1],
    ] as const) {
      const next = lifts((side + HALVES) % HALVES)
      if (next < h)
        planks(F, [at(0.5, a), at(16, a), at(31, a), at(R, a)], next * lift, z, k + 40)
    }
  }
  // The footings of the inner walls, of travertine: set so far.
  const set: [readonly [number, number], number, number][] = [
    [RING.two, 0.02, 0.3],
    [RING.one, -0.13, 0.28],
  ]
  for (const [r, from, to] of set)
    stones(
      F,
      r,
      [SOUTH + from * Math.PI * 2, SOUTH + to * Math.PI * 2],
      [FLOOR, FLOOR + 0.5],
      face,
    )
  const S = SOUTH + 2.05
  hoist(
    F,
    {
      foot: at(25.5, S),
      spread: at(1, S + Math.PI / 2),
      head: [...at(16.2, S), FLOOR + 9],
    },
    face,
    FLOOR,
    4,
  )
  // Stones brought up to be set, and what is next for the pour.
  for (let j = 0; j < 4; j++) {
    const a = SOUTH + 1.35 + j * 0.13
    const T = F.sub(
      ...at(29 + (j % 2) * 2.4, a),
      Math.PI / 2 - a + (lag(j + 60) - 0.5) * 0.5,
    )
    block(T, face, -0.7, 0.7, -0.36, 0.36, FLOOR + 0.12, FLOOR + 0.8)
  }
  for (let j = 0; j < 9; j++) {
    const k = HALVES * 0.6 + (lag(j * 3 + 5) - 0.5) * 2.1
    const r = 1.1 + lag(j + 9) * 1.3
    const p = at(15 + ((j * 7) % 27), SOUTH + k * STEP)
    heap(F.sub(...p), r, r * 0.55, j % 3 ? COL.rubble : COL.pozzolana, j + 3, 0.05)
  }
  // Boards for barrows over the bare ground to the pour.
  for (const [a, r0, r1] of [
    [SOUTH + 14.7 * STEP, 20, 47],
    [SOUTH + 13.9 * STEP, 27, 47],
  ])
    F.obox(...at((r0 + r1) / 2, a), a, r1 - r0, 0.9, 0.05, 0.14, COL.plank[2])
  // Setting out: a post at the middle, and pegs with a cord round where the walls will go.
  beam(F, [0, 0, 0], [0, 0, 3.4], 0.22, SITE.pole)
  for (const r of [RING.face, RING.four[1], RING.three[0]]) {
    const n = 48
    for (let k = 0; k < n; k++) {
      const [p, q] = [at(r, (k / n) * Math.PI * 2), at(r, ((k + 1) / n) * Math.PI * 2)]
      const on = (a: number) =>
        lifts(Math.floor(((((a - SOUTH) / STEP) % HALVES) + HALVES) % HALVES)) * lift
      const [z, y] = [
        on((k / n) * Math.PI * 2 + 1e-4),
        on(((k + 1) / n) * Math.PI * 2 + 1e-4),
      ]
      beam(F, [...p, z], [...p, z + 0.75], 0.1, SITE.pole)
      beam(F, [...p, z + 0.6], [...q, y + 0.6], 0.045, SITE.rope)
    }
  }
}

/** Shuttering: planks on edge along a line of points, held by posts. */
function planks(F: Frame, line: Pt[], z0: number, z1: number, seed: number) {
  const n = Math.max(1, Math.round((z1 - z0) / 0.3))
  for (let i = 0; i + 1 < line.length; i++) {
    const [p, q] = [line[i], line[i + 1]]
    for (let j = 0; j < n; j++) {
      const [a, c] = [z0 + ((z1 - z0) * j) / n, z0 + ((z1 - z0) * (j + 1)) / n]
      const col = COL.plank[Math.floor(lag(seed * 7 + i * 3 + j) * 3)]
      F.quad([...p, a], [...q, a], [...q, c], [...p, c], col)
    }
    beam(F, [...p, z0 - 0.1], [...p, z1 + 0.25], 0.13, SITE.timber)
  }
}

/** The building above its bed. */
function building(F: Frame, face: THREE.Color, s: Stage, i: number) {
  const last = i === YEARS.length - 1
  /** How far ahead or behind the gangs are at an angle: smoothly round it. */
  const ahead = (a: number, seed = 0) =>
    s.uneven *
    (Math.sin(a + 1.3 * i + seed) * 0.8 + Math.sin(2 * a + 2.1 * i + 1 + seed) * 0.5)
  const courses = (a: number) =>
    Math.max(1, Math.min(COURSES, Math.round(s.face + ahead(a) + (last ? 0.55 : 0))))
  /** Where its cornice is laid, in the last year: a share of the way round from the south. */
  const crowned = (a: number) => {
    const t = ((((a - SOUTH) / (Math.PI * 2)) % 1) + 1) % 1
    return last && t > 0.06 && t < 0.55 && courses(a) === COURSES
  }
  const mid = (k: number) => SOUTH + (k + 0.5) * STEP
  /** Lifts of a half-bay's concrete behind the face: one course after it. */
  const five = (k: number) => {
    let low = Infinity
    for (const t of [0.05, 0.3, 0.5, 0.7, 0.95]) {
      const a = SOUTH + (k + t) * STEP
      low = Math.min(low, crowned(a) ? COURSES + 2 : courses(a))
    }
    return low
  }
  const lifts = (of: number, seed: number) => (k: number) =>
    Math.max(1, Math.round(of + ahead(mid(k), seed) * 0.7))
  const four = lifts(s.four, 0.5)
  const three = lifts(s.three, 0.9)
  const z = (n: number) => FLOOR + n * LIFT
  /** The ends of a half-bay at radius r, clear of a line `t` to a side of the passage's axis. */
  const span = (k: number, r: number, t = PASSAGE.bare): [number, number] => [
    SOUTH + k * STEP + (k === 0 ? off(t, r) : 0),
    SOUTH + (k + 1) * STEP - (k === HALVES - 1 ? off(t, r) : 0),
  ]

  // The bed's edge and the floor of its passages; its steps and base.
  F.drum(0, 0, 46.2, 46.2, -F.deep, 0.5, 100, face, null)
  F.drum(0, 0, 43.5, 43.5, 0, FLOOR - 0.06, 60, PART.earth, PART.earth)
  F.box(-PASSAGE.bare, PASSAGE.bare, 20, 44, 0, FLOOR, face)
  const krepis: [number, number, number][] = [
    [47.4, 0, 0.5],
    [46.6, 0.5, 1],
    [45.8, 1, 1.5],
    [45.05, 1.5, 2.2],
  ]
  for (const [r, a, c] of krepis)
    stones(F, [r - 0.9, r], [0, Math.PI * 2], [a, c], face, 0, false)
  F.drum(0, 0, 45.05, RING.face, 2.2, SPRING, 100, face, null, 0, Math.PI * 2, true)
  F.steps(-2.6, 2.6, 44.6, 48.6, 0, FLOOR + 0.02, '+v', face)

  // The travertine, course by course, a little ahead of what is behind it.
  const door: [number, number] = [SOUTH, off(DOOR.half, RING.face)]
  ring(F, [RING.five[1], RING.face], SPRING, courses, face, [door])
  const [d0, d1] = [SOUTH - door[1], SOUTH + door[1]]
  if (courses(d0 - 0.02) > DOOR.courses) {
    // What stands over the door, on its flat arch: two of its voussoirs were found.
    const n = Math.min(courses(d0 - 0.02), courses(d1 + 0.02))
    const [a, c] = [SPRING + DOOR.courses * LIFT, SPRING + n * LIFT]
    stones(F, [RING.five[1], RING.face], [d0, d1], [a, c], face)
  }
  for (const e of [-1, 1])
    F.box(e * DOOR.half - 0.02, e * DOOR.half + 0.02, 42, 44.4, FLOOR, SPRING, face)
  if (last) cornice(F, face, crowned)

  for (let k = 0; k < HALVES; k++) {
    const next = (o: number) => (k + o + HALVES) % HALVES
    // The outer wall's concrete.
    wall(F, RING.five, span, k, z(five(k)), z(five(k) - 5), [
      z(five(next(-1))),
      z(five(next(1))),
    ])
    // The rings within, rising together.
    const lo = (n: number) => z(Math.max(0, n - 5))
    wall(F, RING.four, span, k, z(four(k)), last ? 9 : lo(four(k)), [
      z(four(next(-1))),
      z(four(next(1))),
    ])
    wall(F, RING.three, span, k, z(three(k)), FLOOR, [
      z(three(next(-1))),
      z(three(next(1))),
    ])
    niches(F, k, span, z(Math.min(12, five(k))), last ? z(four(k)) : null, i)
  }
  chambers(F, four, z, i)
  // The passage's lining.
  for (const e of [-1, 1]) {
    const top = z(Math.min(14, four(e > 0 ? HALVES - 1 : 0) + 1))
    const u = [e * PASSAGE.lined, e * PASSAGE.bare]
    lining(F, u, 20.9, 43.05, FLOOR, Math.min(top, z(five(0)) + LIFT), face)
  }
  // Rings 2 and 1 and the core, of travertine; ring 2 entered to either side of the
  // passage's end, ring 1 in line with it.
  const inner = (of: number, seed: number) => (a: number) =>
    Math.max(1, Math.round(of + ahead(a, seed) * 0.6))
  ring(F, RING.two, FLOOR, inner(s.two, 1.4), face, [
    [SOUTH - 0.75, 0.09],
    [SOUTH + 0.75, 0.09],
  ])
  ring(F, RING.one, FLOOR, inner(s.one, 2), face, [[SOUTH, 0.15]])
  // The core about its little chamber, 2.9 m square.
  const c = z(s.core)
  for (const q of [0, 1, 2, 3]) {
    const a = (q * Math.PI) / 2
    const sq: Pt[] = [
      at(1.45 * Math.SQRT2, a + Math.PI / 4),
      at(1.45 * Math.SQRT2, a - Math.PI / 4),
    ]
    flat(
      F,
      [...arc(RING.core, a - Math.PI / 4, a + Math.PI / 4, 6), ...sq],
      c,
      RAW.ashlar,
      face,
    )
    upright(F, sq, FLOOR, c, RAW.ashlar, face)
  }
  as(F, RAW.ashlar, () =>
    upright(F, arc(RING.core, 0, Math.PI * 2, 24), FLOOR, c, RAW.ashlar, face),
  )
  if (last) vaults(F)
  shutters(F, i, four, three, z)
  cranes(F, face, i, courses, (k) => z(four(k) - 1))
  if (i > 0) ramp(F, z(five(14)))
}

/** The cornice where it is laid: a string over the wall, the slabs standing out over it. */
function cornice(F: Frame, face: THREE.Color, crowned: (a: number) => boolean) {
  const n = 200
  const from = SPRING + COURSES * LIFT
  for (const [on, j0, j1] of runs(n, (j) =>
    crowned(SOUTH + ((j + 0.5) / n) * Math.PI * 2),
  )) {
    if (!on) continue
    const a: [number, number] = [
      SOUTH + (j0 / n) * Math.PI * 2,
      SOUTH + (j1 / n) * Math.PI * 2,
    ]
    // Its slabs run on a little short of what they rest on, course by course.
    const back = (k: number): [number, number] => [a[0] + k * 0.03, a[1] - k * 0.05]
    stones(F, [43.05, 44.68], back(0), [from, from + 0.3], face)
    stones(F, [43.05, 45.2], back(1), [from + 0.3, from + 0.62], face)
    stones(F, [43.05, 45.45], back(1), [from + 0.62, from + 0.8], face)
    stones(F, [43.05, 44.3], back(2), [from + 0.8, TOP], face)
  }
}

type Span = (k: number, r: number, t?: number) => [number, number]

/** A stretch of a ring wall of concrete faced in reticulate, a half-bay long, up to `top`. */
function wall(
  F: Frame,
  [r0, r1]: readonly [number, number],
  span: Span,
  k: number,
  top: number,
  low: number,
  beside: [number, number],
) {
  const n = 4
  const [i0, i1] = span(k, r0)
  const [o0, o1] = span(k, r1)
  const [inside, outside] = [arc(r0, i0, i1, n), arc(r1, o0, o1, n)]
  flat(F, [...inside, ...[...outside].reverse()], top, RAW.concrete, COL.concrete)
  const z0 = Math.max(FLOOR, low)
  for (const line of [inside, outside])
    upright(F, line, z0, top, RAW.reticulate, PART.tufaGrey)
  // Its ends: where the next stretch is lower, or on the passage.
  const open = [k === 0, k === HALVES - 1]
  for (const e of [0, 1]) {
    const line = e ? [inside[n], outside[n]] : [inside[0], outside[0]]
    const from = open[e] ? FLOOR : Math.max(z0, beside[e])
    upright(F, line, from, top, RAW.reticulate, PART.tufaGrey)
  }
}

/**
 * Behind the outer wall: solid concrete but for half a niche, filled with earth a lift
 * behind; in the last year the ribs over it, and earth banked up to the next ring.
 */
function niches(
  F: Frame,
  k: number,
  span: Span,
  top: number,
  bank: number | null,
  year: number,
) {
  const [r0, r1] = [RING.four[1], RING.five[0]]
  const m = SOUTH + (k % 2 ? k : k + 1) * STEP
  const side = k % 2 ? 1 : -1
  // Across from the niche's middle, and in from the wall, to a point.
  const [ax, ay] = [at(1, m), at(1, m + (Math.PI / 2) * side)]
  const p = (x: number, y: number): Pt => {
    const r = Math.sqrt(r1 * r1 - x * x) - y
    return [ax[0] * r + ay[0] * x, ax[1] * r + ay[1] * x]
  }
  const { r, rib } = NICHE
  const end = k === 0 || k === HALVES - 1 ? r1 * Math.sin(STEP) - PASSAGE.side : r
  const n = 7
  const curve: Pt[] = []
  const t1 = Math.asin(Math.min(1, end / r))
  const t0 = Math.asin(rib / r)
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n
    curve.push(p(Math.sin(t) * r, Math.cos(t) * r))
  }
  if (end < r) curve.push(p(end, 0))
  const back = [0.75, 0.5, 0.25].map((q) => p(rib + (end - rib) * q, 0))
  const hollow = [p(rib, 0), ...curve, ...back]
  const [s0, s1] = span(k, r0)
  const [e0, e1] = span(k, r1)
  const inner = arc(r0, s0, s1, 4)
  // Round the solid: along the inner ring to the niche's middle, out along it, round the niche.
  const solid: Pt[] =
    side < 0
      ? [...inner, at(r1, e1), p(rib, 0), ...curve, at(r1, e0)]
      : [...inner.reverse(), at(r1, e0), p(rib, 0), ...curve, at(r1, e1)]
  flat(F, solid, top, RAW.concrete, COL.concrete)
  const behind = lag(k * 3 + year * 17)
  const fill = Math.max(
    FLOOR + 0.05,
    top - (behind < 0.45 ? 0.12 : behind < 0.85 ? LIFT : 2 * LIFT),
  )
  upright(F, [p(rib, 0), ...curve], fill - 0.2, top, RAW.reticulate, PART.tufaGrey)
  // Where the next half-bay is lower.
  for (const line of [
    [at(r0, s0), at(r1, e0)],
    [at(r0, s1), at(r1, e1)],
  ])
    upright(F, line, top - 2 * LIFT, top, RAW.reticulate, PART.tufaGrey)
  if (k === 0 || k === HALVES - 1)
    upright(
      F,
      [at(r0, k ? s1 : s0), at(r1, k ? e1 : e0)],
      FLOOR,
      top,
      RAW.reticulate,
      PART.tufaGrey,
    )
  flat(F, hollow, fill, RAW.earth, COL.earth)
  if (behind > 0.6 && bank === null) tipped(F, p(end * 0.5, r * 0.3), fill, k + year)
  if (bank === null) return
  // The ribs on the buttresses and over the niches' middles, to hold the bank.
  const [out, high] = [TOP - 0.7, bank - 0.8]
  const slope = (q: Pt) => {
    const t = (Math.hypot(q[0], q[1]) - r0) / (r1 - r0)
    return high + (out - high) * t
  }
  for (const line of [k, k + 1]) {
    const door = line % HALVES === 0
    const a = SOUTH + line * STEP
    const half = 0.95
    const s = line === k ? 1 : -1
    const [w0, w1] = door ? [PASSAGE.bare, PASSAGE.side - 0.4] : [0, half]
    const q = (r: number, w: number) => at(r, a + s * off(w, r))
    const plan = [q(r0, w0), q(r1, w0), q(r1, w1), q(r0, w1)]
    flat(F, plan, (g) => slope(g) + 0.35, RAW.concrete, COL.concrete)
    as(F, RAW.reticulate, () => {
      for (const w of door ? [w0, w1] : [w1])
        F.skinQuad(
          [...q(r0, w), top, 0, top, 0],
          [...q(r1, w), top, r1 - r0, top, 0],
          [...q(r1, w), out + 0.35, r1 - r0, out + 0.35, 0],
          [...q(r0, w), high + 0.35, 0, high + 0.35, 0],
          PART.tufaGrey,
        )
    })
  }
  // The earth, heaped round from the north-east where the ramp comes up.
  if (k < 7 || k > 20) return
  const full = k > 8 && k < 19
  const ring = [...arc(r0, s0, s1, 4), ...arc(r1, e0, e1, 4).reverse()]
  flat(F, ring, (g) => slope(g) - (full ? 0 : 1.1), RAW.earth, COL.earth)
  if (!full)
    for (const e of [0, 1])
      upright(
        F,
        [at(r0, e ? s1 : s0), at(r1, e ? e1 : e0)],
        top - 0.1,
        out - 1.1,
        RAW.earth,
        COL.earth,
      )
}

/** The wedge-shaped chambers between rings 3 and 4, and the walls between them. */
function chambers(
  F: Frame,
  four: (k: number) => number,
  z: (n: number) => number,
  year: number,
) {
  const [r0, r1] = [RING.three[1], RING.four[0]]
  for (let c = 0; c < HALVES / 2; c++) {
    const top = z(Math.min(four(2 * c), four(2 * c + 1)))
    const [a0, a1] = [SOUTH + 2 * c * STEP, SOUTH + 2 * (c + 1) * STEP]
    const [t0, t1] = [c === 0 ? PASSAGE.side : SPOKE, c === 11 ? PASSAGE.side : SPOKE]
    const edge = (r: number): [number, number] => [a0 + off(t0, r), a1 - off(t1, r)]
    const behind = lag(c * 5 + year * 13)
    const down = behind < 0.5 ? 0.12 : behind < 0.85 ? LIFT : 2 * LIFT
    const fill = Math.max(FLOOR + 0.05, top - down)
    flat(
      F,
      [...arc(r0, ...edge(r0), 5), ...arc(r1, ...edge(r1), 5).reverse()],
      fill,
      RAW.earth,
      COL.earth,
    )
    if (behind > 0.55) tipped(F, at(26.6, (a0 + a1) / 2 + 0.05), fill, c + year * 3)
    // The wall on its first side, and on the passage's far side for the last.
    const walls: [number, number, number][] = c
      ? [[a0, -SPOKE, SPOKE]]
      : [
          [a0, PASSAGE.bare, PASSAGE.side],
          [a0, -PASSAGE.side, -PASSAGE.bare],
        ]
    for (const [a, w0, w1] of walls) {
      const h = Math.max(top, z(Math.min(four((2 * c + HALVES - 1) % HALVES), four(2 * c))))
      const q = (r: number, w: number) => at(r, a + off(w, r))
      flat(F, [q(r0, w0), q(r1, w0), q(r1, w1), q(r0, w1)], h, RAW.concrete, COL.concrete)
      for (const w of [w0, w1])
        upright(
          F,
          [q(r0, w), q(r1, w)],
          Math.abs(w) === PASSAGE.bare ? FLOOR : h - 5 * LIFT,
          h,
          RAW.reticulate,
          PART.tufaGrey,
        )
    }
  }
}

/** Earth tipped out and not yet spread. */
function tipped(F: Frame, [u, v]: Pt, z: number, seed: number) {
  for (let i = 0; i < 3; i++) {
    const [du, dv] = at(1.15 * Math.min(1, i), lag(seed + i * 5) * Math.PI * 2)
    const r = 0.85 + lag(seed + i * 7) * 0.6
    heap(F.sub(u + du, v + dv), r, r * 0.6, i % 2 ? COL.earth : COL.pit, seed + i, z)
  }
}

/** A side of the passage, lined with travertine. */
function lining(
  F: Frame,
  u: number[],
  v0: number,
  v1: number,
  z0: number,
  z1: number,
  face: THREE.Color,
) {
  const [a, c] = u
  upright(
    F,
    [
      [a, v1],
      [a, v0],
    ],
    z0,
    z1,
    RAW.ashlar,
    face,
  )
  upright(
    F,
    [
      [a, v0],
      [c, v0],
    ],
    z0,
    z1,
    RAW.ashlar,
    face,
  )
  flat(
    F,
    [
      [a, v0],
      [a, v1],
      [c, v1],
      [c, v0],
    ],
    z1,
    RAW.concrete,
    face,
  )
}

/**
 * The passages' vaults in the last year: over the ring passage between walls 3 and 2 done
 * for part of the way round, ribs of wooden centring up ahead of it, and up in the entrance.
 */
function vaults(F: Frame) {
  const [r0, r1] = [RING.two[1], RING.three[0]]
  const half = (r1 - r0) / 2
  const spring = CROWN - half
  const top = CROWN + 0.55
  const [a0, a1] = [SOUTH + 1.5, SOUTH + 4.1]
  const n = 26
  flat(
    F,
    [...arc(r0, a0, a1, n), ...arc(r1, a0, a1, n).reverse()],
    top,
    RAW.concrete,
    COL.concrete,
  )
  // Its open ends: the arch's face.
  const bow = (t: number): [number, number] => [
    r0 + half - Math.cos(t) * half,
    spring + Math.sin(t) * half,
  ]
  for (const a of [a0, a1])
    as(F, RAW.concrete, () => {
      for (let i = 0; i < 8; i++) {
        const [p, q] = [bow((i / 8) * Math.PI), bow(((i + 1) / 8) * Math.PI)]
        F.skinQuad(
          [...at(p[0], a), p[1], p[0], p[1], 0],
          [...at(q[0], a), q[1], q[0], q[1], 0],
          [...at(q[0], a), top, q[0], top, 0],
          [...at(p[0], a), top, p[0], top, 0],
          COL.concrete,
        )
      }
    })
  // Centring: a rib of timber every metre and a half, boarded nearest the vault.
  const ribs = (from: number, to: number, boarded: number) => {
    const m = Math.round((Math.abs(to - from) * r1) / 1.5)
    const ang = (j: number) => from + ((to - from) * j) / m
    for (let j = 0; j <= m; j++) {
      const a = ang(j)
      for (let i = 0; i < 6; i++) {
        const [p, q] = [bow((i / 6) * Math.PI), bow(((i + 1) / 6) * Math.PI)]
        beam(
          F,
          [...at(p[0], a), p[1] - 0.1],
          [...at(q[0], a), q[1] - 0.1],
          0.16,
          SITE.timber,
        )
        if (j < boarded) {
          const a2 = ang(j + 1)
          F.quad(
            [...at(p[0], a), p[1]],
            [...at(q[0], a), q[1]],
            [...at(q[0], a2), q[1]],
            [...at(p[0], a2), p[1]],
            COL.plank[(i + j) % 3],
          )
        }
      }
      beam(F, [...at(r0, a), spring], [...at(r1, a), spring], 0.16, SITE.timber)
    }
  }
  ribs(a1, a1 + 0.62, 4)
  ribs(a0, a0 - 0.5, 3)
  // The entrance's.
  const w = PASSAGE.lined
  for (let j = 0; j < 11; j++) {
    const v = 24 + j * 1.6
    const c = (t: number) => [-Math.cos(t) * w, v, CROWN - w + Math.sin(t) * w]
    for (let i = 0; i < 6; i++) {
      const [p, q] = [c((i / 6) * Math.PI), c(((i + 1) / 6) * Math.PI)]
      beam(F, p, q, 0.16, SITE.timber)
      if (j < 5) {
        const on = (g: number[]) => [g[0], g[1] + 1.6, g[2] + 0.08]
        F.quad(p, q, on(q), on(p), COL.plank[(i + j) % 3])
      }
    }
    beam(F, [-w, v, CROWN - w], [w, v, CROWN - w], 0.16, SITE.timber)
    for (const e of [-1, 1])
      beam(F, [e * w * 0.94, v, FLOOR], [e * w * 0.94, v, CROWN - w], 0.16, SITE.pole)
  }
}

/** The planks of the lift being filled, on some stretches of its walls, with ties over the top. */
function shutters(
  F: Frame,
  i: number,
  four: (k: number) => number,
  three: (k: number) => number,
  z: (n: number) => number,
) {
  const put = (r: readonly [number, number], k: number, n: number) => {
    const [a0, a1] = [SOUTH + k * STEP + 0.03, SOUTH + (k + 1) * STEP - 0.03]
    const [low, top] = [z(n) - 0.05, z(n + 1)]
    planks(F, arc(r[0] - 0.05, a0, a1, 4), low, top, k)
    planks(F, arc(r[1] + 0.05, a0, a1, 4), low, top, k + 9)
    const m = 4
    for (let j = 0; j <= m; j++) {
      const a = a0 + ((a1 - a0) * j) / m
      beam(
        F,
        [...at(r[0] - 0.3, a), top + 0.06],
        [...at(r[1] + 0.3, a), top + 0.06],
        0.1,
        SITE.pole,
      )
    }
    // Some of it filled.
    if (lag(k + i * 3) < 0.6)
      flat(
        F,
        [
          ...arc(r[0], a0, a0 + (a1 - a0) * 0.6, 4),
          ...arc(r[1], a0, a0 + (a1 - a0) * 0.6, 4).reverse(),
        ],
        z(n) + LIFT * 0.6,
        RAW.concrete,
        COL.rubble,
      )
  }
  const start = (i * 7) % HALVES
  for (let j = 0; j < 5; j++) {
    const k = 1 + ((start + j) % (HALVES - 2))
    put(RING.four, k, four(k))
  }
  for (let j = 0; j < 4; j++) {
    const k = 1 + ((start + 11 + j) % (HALVES - 2))
    put(RING.three, k, three(k))
  }
}

/** The cranes: two at the outer wall, moved on each year, and one inside, on the fill. */
function cranes(
  F: Frame,
  face: THREE.Color,
  i: number,
  courses: (a: number) => number,
  floor: (k: number) => number,
) {
  for (const [n, deg] of [
    [0, [0, 52, 128, 40, 12][i]],
    [1, [0, 330, 350, 300, 322][i]],
  ]) {
    const a = (deg * Math.PI) / 180
    const top = SPRING + courses(a) * LIFT
    const h = Math.max(9, top + 6)
    hoist(
      F,
      {
        foot: at(RING.face + 4 + h * 0.18, a),
        spread: at(1, a + Math.PI / 2),
        head: [...at(RING.face - 0.6, a), h],
      },
      face,
      0,
      n ? 3.4 : 2.6,
    )
  }
  if (i < 2) return
  const a = SOUTH + [0, 0, 2.2, 3.6, 5.1][i]
  const k = Math.floor((a - SOUTH) / STEP)
  const z0 = floor(k)
  hoist(
    F,
    { foot: at(27, a), spread: at(1, a + Math.PI / 2), head: [...at(16.5, a), z0 + 10.5] },
    face,
    z0,
  )
}

/** A ramp of earth up round the outside to the top of the works, lengthened as they rise. */
function ramp(F: Frame, top: number) {
  const [r0, r1] = [RING.face + 0.05, RING.face + 5]
  const from = SOUTH + 1.15
  const run = (top * 5.6) / 47
  const n = Math.ceil(run / 0.05)
  const z = (t: number) => Math.max(0, Math.min(1, t)) * top
  const p = (t: number, w: number) => {
    const a = from + t * run
    const h = z(t)
    if (w === 0) return [...at(r0, a), h, a * r0, r0, 0]
    if (w === 1) {
      const e = r1 + (lag(Math.round(t * n) + 3) - 0.5) * 0.4
      return [...at(e, a), h + 0.02, a * r0, e, 0]
    }
    const e = r1 + (h + 0.9) * 1.15 + (lag(Math.round(t * n) + 31) - 0.5) * 0.9
    return [...at(e, a), -0.8, a * r0, e + h, 0]
  }
  const row = (w: number) => Array.from({ length: n + 1 }, (_, j) => p(j / n, w))
  moulded(F, [row(0), row(1)], RAW.earth, COL.earth)
  // Its side, slack and gullied, and its high end.
  const side = [0, 0.3, 0.65, 1].map((d) =>
    row(1).map((q, j) => {
      const e = p(j / n, 2)
      const m = q.map((x, k) => x + (e[k] - x) * d)
      m[2] -= Math.sin(d * Math.PI) * 0.07 * q[2] * (1 + Math.sin(j * 1.3))
      return m
    }),
  )
  moulded(F, side, RAW.earth, COL.pit)
  const end = [0, 0.35, 0.7, 1].map((d) =>
    side.map((q, k) => {
      const e = q[n]
      const r = Math.hypot(e[0], e[1])
      const g = at(r, from + run + ((e[2] + 0.8) * 1.1 * d) / 47)
      return [...g, e[2] + (-0.8 - e[2]) * d, d * 9, k, 0]
    }),
  )
  end.forEach((q, d) =>
    q.unshift([
      ...at(r0, from + run + ((top + 0.8) * 1.1 * [0, 0.35, 0.7, 1][d]) / 47),
      top + (-0.8 - top) * [0, 0.35, 0.7, 1][d],
      d * 3,
      9,
      0,
    ]),
  )
  moulded(F, end, RAW.earth, COL.pit)
  // Timbers laid across it to keep it from cutting up.
  for (let j = 1; j < n; j += 2) {
    const t = j / n
    const a = from + t * run
    beam(
      F,
      [...at(r0 + 0.8, a), z(t) + 0.03],
      [...at(r1 - 0.7, a), z(t) + 0.03],
      0.14,
      SITE.timber,
    )
  }
}

/** The ground of the site, trodden bare about the works and out towards the river, into turf. */
function ground(F: Frame) {
  const n = 96
  const rows: [number, number, number][] = [
    [40, 1, 0.03],
    [52, 1, 0.03],
    [58, 0.85, 0.02],
    [63, 0.5, 0],
    [68, 0.12, -0.25],
    [75, 0, -1.4],
  ]
  /** How much further out it is worn at an angle: to the river, and before the door. */
  const lobe = (a: number) => {
    const toward = (c: number, w: number) => {
      const d = Math.atan2(Math.sin(a - c), Math.cos(a - c))
      return Math.exp(-((d / w) ** 2))
    }
    return (
      0.28 * toward(0.05, 0.22) +
      0.3 * toward(SOUTH, 0.24) +
      0.1 * Math.sin(3 * a + 0.7) +
      0.08 * Math.sin(5 * a)
    )
  }
  const p = (j: number, i: number) => {
    const a = (i / n) * Math.PI * 2
    const [r, bare, z] = rows[j]
    const c = j > 1 && j < rows.length - 1 ? Math.min(1, Math.max(0, bare + lobe(a))) : bare
    const [u, v] = at(r, a)
    return [u, v, z, u, v, c]
  }
  as(F, RAW.ground, () => {
    for (let j = 0; j + 1 < rows.length; j++)
      for (let i = 0; i < n; i++)
        for (const t of [
          [p(j, i), p(j + 1, i + 1), p(j, i + 1)],
          [p(j, i), p(j + 1, i), p(j + 1, i + 1)],
        ])
          F.tri(t[0], t[1], t[2], COL.white, [
            [0, 0, 1],
            [0, 0, 1],
            [0, 0, 1],
          ])
  })
}

/** What lies about the works: each stuff heaped or stacked in its own place. */
function yard(F: Frame, face: THREE.Color, i: number) {
  /** A place on the site: its angle in degrees, metres out, and its own turn; +v outwards. */
  const spot = (deg: number, r: number, turn = 0) => {
    const a = (deg * Math.PI) / 180
    const [u, v] = at(r, a)
    return F.sub(u, v, Math.PI / 2 - a + turn)
  }
  // Travertine come up from the river, in rows with a way between them.
  const rows = [5, 8, 9, 8, 3][i]
  for (let j = 0; j < rows; j++) {
    const S = spot(
      8 + (j % 3) * 7 + Math.floor(j / 3) * 0.6 - 14,
      55 + Math.floor(j / 3) * 4.2,
      0.06 * (lag(j) - 0.5),
    )
    stack(S, face, 3, j < rows - 2 ? 2 : 1, j * 11 + i)
  }
  // Some being squared before the door, white chips round them.
  if (i > 0)
    for (let j = 0; j < 5; j++) {
      const S = spot(66 - j * 4.2, 53.5 + (j % 2) * 3, (lag(j + 40) - 0.5) * 1.1)
      F.b.look = 0
      heap(S, 1.5 + lag(j) * 0.5, 0.09, COL.chips, j + 2)
      block(S, face, -0.7, 0.7, -0.36, 0.36, 0.2, 0.9)
      for (const e of [-0.45, 0.45]) S.box(e - 0.1, e + 0.1, -0.5, 0.5, 0, 0.2, SITE.timber)
    }
  // Pozzolana, lime and rubble for the concrete, and the cut tufa for its faces.
  heap(spot(104, 54), 2.7, 1.5, COL.pozzolana, 3)
  heap(spot(110, 57.5), 3.1, 1.7, COL.pozzolana, 8)
  heap(spot(117, 53.8), 2.2, 1.2, COL.rubble, 5)
  heap(spot(121.5, 57), 2.6, 1.4, COL.rubble, 12)
  if (i > 0 && i < 4)
    for (let j = 0; j < 3; j++) cubes(spot(77 - j * 3.2, 59.5, 0.1 * j), j + i)
  pit(spot(98, 60))
  // Timber for shuttering and centring, and a shelter for the tools.
  timbers(spot(128, 58, 0.3), 7, 4)
  timbers(spot(132, 55, 0.2), 6, 9)
  shed(spot(138, 61, Math.PI))
  // Carts, coming from the landing and standing by.
  for (const [deg, r, turn, on] of [
    [2, 63.5, Math.PI - 0.1, 1],
    [355, 57.5, 0.25, 0],
    [84, 62, Math.PI + 0.35, 0],
  ]) {
    const S = spot(deg, r, turn)
    cart(S, false, deg)
    if (on) block(S, face, -0.4, 0.4, -0.75, 0.75, 0.9, 1.6)
  }
  // The earth to go in, dug here and brought: least at the end.
  if (i < 4) {
    heap(spot(146, 57), 4.4, 2.3, COL.earth, 21)
    heap(spot(152, 53.5), 3.2, 1.7, COL.pit, 25)
  }
  if (i === 0)
    for (const [deg, r, w] of [
      [200, 53, 4.6],
      [212, 54.5, 5.4],
      [225, 53, 4.2],
      [238, 54, 5],
      [252, 53, 4],
    ])
      heap(spot(deg, r), w, w * 0.5, COL.earth, deg)
}

/**
 * A surface over a grid of points, shaded as one rounded one; `round` joins its last
 * column to its first.
 */
function moulded(
  F: Frame,
  rows: number[][][],
  kind: number,
  col: THREE.Color,
  round = false,
) {
  const [J, I] = [rows.length, rows[0].length]
  const cross = (p: number[], q: number[], r: number[]) => {
    const [a, c] = [p, r].map((e) => e.slice(0, 3).map((x, k) => x - q[k]))
    return [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]
  }
  const get = (j: number, i: number) =>
    rows[Math.max(0, Math.min(J - 1, j))][
      round ? (i + I) % I : Math.max(0, Math.min(I - 1, i))
    ]
  const normal = (j: number, i: number) => {
    const [a, c, d, e] = [get(j - 1, i), get(j + 1, i), get(j, i - 1), get(j, i + 1)]
    const n = cross(
      a.map((x, k) => x - c[k]),
      [0, 0, 0],
      d.map((x, k) => x - e[k]),
    )
    const l = Math.hypot(...n)
    // At a point where they all meet, a heap's top.
    if (l < 1e-6) return [0, 0, 1]
    const up = n[2] < 0 ? -1 / l : 1 / l
    return n.map((x) => x * up)
  }
  const put = (...c: [number, number][]) => {
    const p = c.map(([j, i]) => get(j, i))
    if (
      p[0].every((x, k) => k > 2 || x === p[2][k]) ||
      p[1].every((x, k) => k > 2 || x === p[2][k])
    )
      return
    // Turned the way the triangle winds.
    const way = cross(p[0], p[1], p[2])[2] > 0 ? -1 : 1
    const n = c.map(([j, i]) => {
      const [u, v, z] = normal(j, i).map((x) => x * way)
      return [F.r[0] * u + F.f[0] * v, F.r[1] * u + F.f[1] * v, z]
    })
    F.tri(p[0], p[1], p[2], col, n)
  }
  as(F, kind, () => {
    for (let j = 0; j + 1 < J; j++)
      for (let i = 0; i < (round ? I : I - 1); i++) {
        put([j, i], [j, i + 1], [j + 1, i + 1])
        put([j, i], [j + 1, i + 1], [j + 1, i])
      }
  })
}

/** A squared block with its corners at u0–u1, v0–v1, lying on z0. */
function block(
  F: Frame,
  col: THREE.Color,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z0: number,
  z1: number,
) {
  F.box(u0, u1, v0, v1, z0, z1, col)
}

/** Blocks stacked on bearers, `n` long and two across, `high` courses. */
function stack(F: Frame, face: THREE.Color, n: number, high: number, seed: number) {
  for (let h = 0; h < high; h++)
    for (let j = 0; j < n; j++)
      for (const e of [0, 1]) {
        if (h === high - 1 && lag(seed + j * 3 + e) < 0.3) continue
        const [du, dv] = [
          (lag(seed + j + h * 5) - 0.5) * 0.12,
          (lag(seed + j * 2 + e) - 0.5) * 0.14,
        ]
        const u = (j - (n - 1) / 2) * 1.55 + du
        const v = (e - 0.5) * 0.85 + dv
        const z = 0.14 + h * 0.76
        block(F, face, u - 0.7, u + 0.7, v - 0.36, v + 0.36, z, z + 0.68)
      }
  for (const u of [-1.5, 0, 1.5]) F.box(u - 0.08, u + 0.08, -0.9, 0.9, 0, 0.14, SITE.timber)
}

/** A heap, its side a slack curve and its foot ragged. */
function heap(
  F: Frame,
  r: number,
  h: number,
  col: THREE.Color,
  seed: number,
  z0 = 0,
  kind: number = RAW.earth,
) {
  // As fine as its size calls for.
  const n = r < 1.7 ? 8 : 18
  const rows: [number, number][] = [
    [1, 0],
    ...(r < 1.7 ? [] : ([[0.72, 0.3]] as [number, number][])),
    [0.45, 0.68],
    ...(r < 1.7 ? [] : ([[0.16, 0.97]] as [number, number][])),
  ]
  const p = (j: number, i: number) => {
    const [w, z] = rows[j]
    const a = (i / n) * Math.PI * 2
    const e = 1 + 0.16 * Math.sin(2 * a + seed) + 0.1 * Math.sin(3 * a + seed * 2.3)
    const [u, v] = at(r * w * e, a)
    return [u, v * 0.85, z0 + z * h - (j ? 0 : 0.1), u, v, 0]
  }
  const grid = rows.map((_, j) => Array.from({ length: n }, (_, i) => p(j, i)))
  grid.push(Array.from({ length: n }, () => [0, 0, z0 + h, 0, 0, 0]))
  moulded(F, grid, kind, col, true)
}

/** Cut tufa for the walls' faces, stacked square. */
function cubes(F: Frame, seed: number) {
  const h = 0.8 + lag(seed) * 0.5
  const side = (line: Pt[]) => upright(F, line, 0, h, RAW.reticulate, PART.tufa)
  const c: Pt[] = [
    [-1.1, -0.8],
    [1.1, -0.8],
    [1.1, 0.8],
    [-1.1, 0.8],
    [-1.1, -0.8],
  ]
  side(c)
  flat(F, c.slice(0, 4), h, RAW.concrete, PART.tufa)
}

/** A pit of lime slaking, boarded, and the trough of water by it. */
function pit(F: Frame) {
  const tank = (
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    h: number,
    col: THREE.Color,
  ) => {
    for (const [a, c, e, g] of [
      [u0, u1, v0 - 0.12, v0],
      [u0, u1, v1, v1 + 0.12],
      [u0 - 0.12, u0, v0 - 0.12, v1 + 0.12],
      [u1, u1 + 0.12, v0 - 0.12, v1 + 0.12],
    ])
      F.box(a, c, e, g, -0.2, h, COL.plank[1])
    F.quad(
      [u0, v0, h - 0.12],
      [u1, v0, h - 0.12],
      [u1, v1, h - 0.12],
      [u0, v1, h - 0.12],
      col,
    )
  }
  tank(-3.4, 0.4, -1.4, 1.4, 0.45, COL.lime)
  tank(1.2, 3.2, -0.8, 0.8, 0.6, COL.water)
  heap(F.sub(-5.2, 0.4), 1.3, 0.8, COL.lime, 17, 0, RAW.concrete)
}

/** A shelter of poles with a lean-to roof of boards. */
function shed(F: Frame) {
  const [w, d] = [3, 1.7]
  for (const u of [-w, 0, w]) {
    beam(F, [u, -d, 0], [u, -d, 2.3], 0.16, SITE.pole)
    beam(F, [u, d, 0], [u, d, 3], 0.16, SITE.pole)
  }
  for (let j = 0; j < 9; j++) {
    const [a, c] = [
      -w - 0.3 + (j * (2 * w + 0.6)) / 9,
      -w - 0.3 + ((j + 1) * (2 * w + 0.6)) / 9,
    ]
    F.quad(
      [a, -d - 0.4, 2.25],
      [c, -d - 0.4, 2.25],
      [c, d + 0.3, 3.1],
      [a, d + 0.3, 3.1],
      COL.plank[(j * 2) % 3],
    )
  }
  F.quad([-w, d, 0], [w, d, 0], [w, d, 3], [-w, d, 3], COL.plank[1])
}
