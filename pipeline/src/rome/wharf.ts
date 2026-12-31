/**
 * The riverfront of Rome's port (DESIGN.md §7.7): the quays that ran along the left bank
 * either side of the Emporium, and the ways worn between the docks and the streets.
 *
 * What the sources give is in the records of the Emporium and the Portus Tiberinus
 * (data/places/rome.yaml). Quays of tufa blocks, probably of the 2nd century BCE,
 * "stretched from the Porta Trigemina to the bend of the Via Ostiensis" (Digital
 * Augustan Rome, Emporium), and quays and warehouses "extended along the left bank of the
 * river for a kilometre south from the porta Trigemina" (Platner & Ashby, Emporium,
 * p. 200). A street ran between the Porticus Aemilia and the warehouses before it (Digital
 * Augustan Rome, after Gatti). The quays' line is not published in detail: they are drawn
 * along the bank as it is mapped. The lines of the other ways are guessed.
 */
import { projection } from '@roma-cognita/world'
import { DESIGNS, planeBearing } from './designs.ts'

type Pt = [number, number]

export interface Wharf {
  /** The record it belongs to, and is dated by. */
  id: string
  /** Along the top of its wall, x, y and the height of its top over the sea, the river on the left. */
  line: [number, number, number][]
  /** Whether each of its ends stands free, and not against another quay. */
  free: [boolean, boolean]
}

/** How far before the mapped shore the wall stands, so that the river meets it, metres. */
const OUT_M = 1
/** Between the line's points, and how far each is averaged with its neighbours, metres. */
const STEP_M = 6
const SMOOTH_M = 24
/** How far short of another quay's corner the bank's own line gives way to one straight to it, metres. */
const JOIN_M = 16
/** A quay's top over its ground, metres (engine harbour.ts `quay`). */
const TOP_M = 0.3
/** At a free end the top comes down to the bank over this, by as much, metres. */
const END = { over: 22, by: 2.5 }
/** How far the quays ran, from the Forum Boarium's embankment by the Porta Trigemina, metres (Platner & Ashby). */
const REACH_M = 1000
/** A point of the bank farther down than that, lon/lat. */
const BELOW: Pt = [12.47065, 41.8793]
/** How far behind its edge a wharf's ground is trodden, and where the way along it runs, metres. */
const TRODDEN_M = 34
const WAY_M = 17

/** A design's own frame on the plane: `u` to the right of its front, `v` before it. */
function placed(id: string) {
  const d = DESIGNS[id]
  if (!d.at || !d.size || d.bearing === undefined)
    throw new Error(`wharf.ts: ${id} needs a place, a size and a bearing`)
  const [cx, cy] = projection.forward(...d.at)
  const b = planeBearing(d.bearing, d.at)
  const [s, c] = [Math.sin(b), Math.cos(b)]
  const out = (d as { landing?: { out: number } }).landing?.out ?? 0
  return {
    w: d.size[0],
    l: d.size[1],
    edge: d.size[1] / 2 + out,
    level: d.level as number,
    p: (u: number, v: number): Pt => [cx + c * u + s * v, cy - s * u + c * v],
  }
}

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Along `line`, a point every `step` metres, and its last. */
export function evenly(line: Pt[], step: number): Pt[] {
  const total = line.slice(1).reduce((s, q, i) => s + dist(line[i], q), 0)
  const n = Math.max(1, Math.round(total / step))
  const out: Pt[] = [line[0]]
  let [k, before] = [0, 0]
  for (let i = 1; i < n; i++) {
    const want = (total * i) / n
    while (k + 2 < line.length && before + dist(line[k], line[k + 1]) < want)
      before += dist(line[k], line[++k])
    const t = (want - before) / (dist(line[k], line[k + 1]) || 1)
    out.push([
      line[k][0] + (line[k + 1][0] - line[k][0]) * t,
      line[k][1] + (line[k + 1][1] - line[k][1]) * t,
    ])
  }
  return [...out, line[line.length - 1]]
}

/** The unit vector to the left of `line` at its point `k`: over the river, along a wharf. */
export function leftOf(line: number[][], k: number): Pt {
  const [a, b] = [line[Math.max(0, k - 1)], line[Math.min(line.length - 1, k + 1)]]
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]
}

/** A line moved `by` metres to its left. */
const moved = (line: Pt[], by: number): Pt[] =>
  line.map((p, k) => {
    const n = leftOf(line, k)
    return [p[0] + n[0] * by, p[1] + n[1] * by]
  })

/** The shorter way round `ring` from its point nearest `a` to its point nearest `b`. */
function shoreBetween(ring: Pt[], a: Pt, b: Pt): Pt[] {
  const pts = ring.slice(0, -1)
  const nearest = (p: Pt) =>
    pts.reduce((best, q, i) => (dist(q, p) < dist(pts[best], p) ? i : best), 0)
  const [i, j] = [nearest(a), nearest(b)]
  const walk = (d: number) => {
    const out: Pt[] = [pts[i]]
    for (let k = i; k !== j;) out.push(pts[(k = (k + d + pts.length) % pts.length)])
    return out
  }
  const long = (l: Pt[]) => l.slice(1).reduce((s, q, k) => s + dist(l[k], q), 0)
  const [on, back] = [walk(1), walk(-1)]
  return long(on) < long(back) ? on : back
}

/** The bank from `a` to `b` as a wall would follow it: even, smoothed, and out to its own ends. */
function alongShore(ring: Pt[], a: Pt, b: Pt): Pt[] {
  const shore = evenly(shoreBetween(ring, a, b), STEP_M)
  const reach = Math.round(SMOOTH_M / STEP_M)
  const smooth = shore.map((_, k): Pt => {
    const near = shore.slice(Math.max(0, k - reach), k + reach + 1)
    return [0, 1].map((i) => near.reduce((s, p) => s + p[i], 0) / near.length) as Pt
  })
  const own = moved(smooth, OUT_M).filter((p) => dist(p, a) > JOIN_M && dist(p, b) > JOIN_M)
  return evenly([a, ...own, b], STEP_M)
}

/** The wharves above and below the Emporium, on the river's outline (`rings`). */
export function layWharves(rings: Pt[][]): Wharf[] {
  const port = placed('emporium')
  const market = placed('tiber-embankment-foro-boario')
  const [left, right] = [-1, 1].map((s) => port.p((s * port.w) / 2, port.edge))
  const ringOf = (p: Pt) =>
    rings.reduce((best, r) => {
      const d = (q: Pt[]) => Math.min(...q.map((x) => dist(x, p)))
      return d(r) < d(best) ? r : best
    })
  const up = alongShore(ringOf(right), right, market.p(-market.w / 2, market.edge))
  const ring = ringOf(left)
  const far = projection.forward(...BELOW)
  const end = ring.reduce((best, q) => (dist(q, far) < dist(best, far) ? q : best))
  const below = alongShore(ring, end, left)
  const run = (line: Pt[]) => {
    let s = 0
    return line.map((p, k) => (s += k ? dist(line[k - 1], p) : 0))
  }
  const su = run(up)
  const total = su[su.length - 1]
  // As much of the bank below as is left of the whole.
  const sb = run(below)
  const from = sb[sb.length - 1] - (REACH_M - total - port.w)
  const down = below.filter((_, k) => sb[k] >= from)
  const sd = run(down)
  return [
    {
      id: 'emporium',
      free: [false, false],
      line: up.map(([x, y], k) => [
        x,
        y,
        TOP_M + port.level + ((market.level - port.level) * su[k]) / total,
      ]),
    },
    {
      id: 'emporium',
      free: [true, false],
      line: down.map(([x, y], k) => {
        const t = Math.min(1, sd[k] / END.over)
        return [x, y, TOP_M + port.level - END.by * (1 - t * t * (3 - 2 * t))]
      }),
    },
  ]
}

/** The ground behind a wharf's wall out to `to` metres, as a ring: from `from` metres. */
export function bandBehind({ line }: Wharf, from: number, to: number): Pt[] {
  const flat = line.map(([x, y]): Pt => [x, y])
  const ring = [...moved(flat, -from), ...moved(flat, -to).reverse()]
  return [...ring, ring[0]]
}
/** What of it is trodden bare. */
export const troddenBehind = (w: Wharf) => bandBehind(w, 0, TRODDEN_M)

/** How far the street behind the Porticus Aemilia runs on past its end, metres. */
const BEHIND_ON_M = 60
/** Its course on from the hall's middle, lon/lat, measured on Lanciani's sheet 40. */
const BEHIND_TURNS: [number, number][] = [
  [12.47478, 41.8802],
  [12.475247, 41.880413],
  [12.475741, 41.880582],
  [12.476178, 41.880752],
  [12.477255, 41.88109],
]

/**
 * The ways worn round the docks, but for their joining the streets: `lines` as they lie,
 * and `ends`, from which each goes on to the street nearest it (bridges.ts `landings`).
 * - The street before the Porticus Aemilia, known, along its river side.
 * - From the openings in the Emporium's fence up to it, two and two together: guessed.
 * - Along the back of the quays to the Porta Trigemina: that goods went that way is
 *   Livy's "extra portam Trigeminam" (35.10.12); its line is guessed.
 * - From the Portus Tiberinus to the street over the Pons Aemilius: guessed.
 */
export function dockWays(wharves: Wharf[]): { lines: Pt[][]; trodden: Pt[]; ends: Pt[] } {
  const port = placed('emporium')
  const hall = placed('porticus-aemilia')
  const old = placed('portus-tiberinus')
  const street: Pt[] = [
    hall.p(-hall.w / 2, hall.l / 2 + 8),
    hall.p(hall.w / 2, hall.l / 2 + 8),
  ]
  // The street behind the hall, between it and the Horrea Galbana, on towards the Horrea
  // Lolliana: "a major artery" southward (Digital Augustan Rome, Emporium, in short). Along
  // the hall's back wall as far as Galba's tomb, then turning with the Horrea: both are on
  // Lanciani's plan of the paving found (Forma Urbis, sheet 40). Its width, and that it was
  // still of earth, are guesses.
  const behind: Pt[] = [
    hall.p(-hall.w / 2 - BEHIND_ON_M, -hall.l / 2 - 8),
    hall.p(-5, -hall.l / 2 - 8),
    ...BEHIND_TURNS.map(([lon, lat]) => projection.forward(lon, lat) as Pt),
  ]
  // The ground between the hall and the streets either side of it, trodden like them.
  const [U, V] = [hall.w / 2 + 14, hall.l / 2 + 20]
  const trodden = [hall.p(-U, -V), hall.p(U, -V), hall.p(U, V), hall.p(-U, V)]
  /** Where the street passes a point, square on to it. */
  const onStreet = (p: Pt): Pt => {
    const [a, b] = street
    const L = dist(a, b)
    const d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
    const t = (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]
    return [a[0] + d[0] * t, a[1] + d[1] * t]
  }
  const stairs = (DESIGNS.emporium as unknown as { landing: { stairs: number } }).landing
    .stairs
  const gaps = Array.from(
    { length: stairs },
    (_, k) => -port.w / 2 + ((k + 0.5) * port.w) / stairs,
  )
  const back = -port.l / 2
  const carts: Pt[][] = []
  for (let k = 0; k + 1 < gaps.length; k += 2) {
    const mid = (gaps[k] + gaps[k + 1]) / 2
    const meet = port.p(mid, back - 26)
    for (const u of [gaps[k], gaps[k + 1]])
      carts.push([
        port.p(u, back),
        port.p(u, back - 7),
        port.p((u + mid) / 2, back - 19),
        meet,
      ])
    carts.push([meet, onStreet(meet)])
  }
  const up = wharves[0].line.map(([x, y]): Pt => [x, y])
  const along = moved(up, -WAY_M)
  const dock = old.p(0, -old.l / 2)
  return {
    lines: [
      street,
      behind,
      ...carts,
      [port.p(gaps[gaps.length - 1], back - 7), ...along.slice(3)],
      [dock, old.p(4, -old.l / 2 - 6)],
    ],
    trodden,
    ends: [
      street[1],
      behind[behind.length - 1],
      along[along.length - 1],
      old.p(4, -old.l / 2 - 6),
    ],
  }
}

/** How far behind a wharf's edge its ground is laid level with it, and eased back to the land, metres. */
const LEVELLED = { under: 0.35, flat: 20, ease: 26 }
/**
 * The ground at `p`, `before` it was built, with the wharves' laid behind their walls and
 * the river before them; null where they leave it.
 */
export function wharfGround(
  wharves: Wharf[],
  p: Pt,
  before: number,
  water: number,
): number | null {
  let best: { d: number; z: number } | null = null
  for (const { line } of wharves)
    for (let k = 0; k + 1 < line.length; k++) {
      const [a, b] = [line[k], line[k + 1]]
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const LL = dx * dx + dy * dy
      const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / LL
      // On the outside of a bend, by the point itself; past either end, nothing.
      if ((k === 0 && t < 0) || (k + 2 === line.length && t > 1)) continue
      const s = Math.max(0, Math.min(1, t))
      const d = Math.hypot(p[0] - a[0] - dx * s, p[1] - a[1] - dy * s)
      if (best && d >= Math.abs(best.d)) continue
      const side = dx * (p[1] - a[1]) - dy * (p[0] - a[0]) > 0 ? -1 : 1
      best = { d: d * side, z: a[2] + (b[2] - a[2]) * s }
    }
  if (!best || best.d > LEVELLED.flat + LEVELLED.ease || best.d < -4) return null
  if (best.d < 0) return Math.min(before, water)
  const t = Math.max(0, (best.d - LEVELLED.flat) / LEVELLED.ease)
  return before + (best.z - LEVELLED.under - before) * (1 - t * t * (3 - 2 * t))
}
