/**
 * The paths of the crowded quarters outside the wall (DESIGN.md §7.7): from each house the
 * shortest way to a road, over the ground as it is built.
 *
 * City.ts lays lanes over a quarter and its houses along them. People keep to a lane where
 * it goes their way, and leave it where the ground is open and it does not. So the ground is
 * a grid with a cost to each square, less on a lane, more through a yard, and none can cross
 * a house. The houses are taken in the order they were built. Each wears the cheapest way to
 * a road, and worn ground is cheaper to those who come after, so ways that run close
 * together become one, and one that is there does not move when a house is added. A way
 * found like this never turns back on itself, and none starts but at a house.
 *
 * Last, a stretch of lane nobody needs is walked too where it spares a long way round
 * (`THROUGH`), so that streets go on from one block to the next.
 *
 * All of it is a guess: how people walk is known, and none of these paths is.
 */
import { TRODDEN, type WornLane } from './network.ts'

type Pt = [number, number]
type Years = [from: number, to: number]

/** The side of a square of the grid, metres. */
const CELL = 2
/** How hard a metre is to walk: along a lane, over open ground, through a yard, where it is worn. */
const COST = { lane: 1, open: 1.15, yard: 1.7, worn: 0.45 }
/** This near the middle of a lane is on it, metres. */
const ON_LANE = 1.8
/** Ground this near a house is its yard, metres; and this near none can pass, but on a lane. */
const YARD = 6
const TIGHT = 0.9
/** A house this near a lane has its door on it, metres. */
const DOOR = 9
/** The farthest anyone is taken to walk to a road, in the grid's costs. */
const FARTHEST = 420
/**
 * A stretch of lane between two worn ones is walked if it is no longer than `most` metres,
 * the way round is `spares` times as long, and the ring they make `ring` metres round: less
 * would leave a sliver of grass.
 */
const THROUGH = { most: 80, spares: 2.2, ring: 130 }
/** A lane this near a path is the same way, metres. */
const SAME = 5
/** A dead end shorter than this is not drawn, metres: off a path, and off a road. */
const SPUR = { path: 15, road: 7 }
/** Paths this near each other with nothing between are one, metres. */
const APART = 12
/** How much farther than another lane a house's door may be from a path already worn, metres. */
const RATHER = 8
/** How often a path's points are drawn towards their neighbours, to ease its corners. */
const EASED = 14
/** The room a path's middle keeps from a wall as it is eased, metres. */
const ROOM = 1.3

export interface PathsInput {
  houses: { ring: Pt[]; years: Years }[]
  lanes: Pt[][]
  roads: Pt[][]
  /** Whatever stands on the ground in any year, the houses among it: nobody walks through. */
  walls: Pt[][]
  /** How hard the ground is to cross for what it is, 1 if open and Infinity where nobody can. */
  ground: (p: Pt) => number
}

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])
function toSegment(p: Pt, a: Pt, b: Pt) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)
  const s = Math.max(0, Math.min(1, t))
  return Math.hypot(p[0] - a[0] - dx * s, p[1] - a[1] - dy * s)
}
/** How far a point is from a ring, 0 inside it. */
function toRing(p: Pt, ring: Pt[]) {
  let [inside, near] = [false, Infinity]
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]]
    if (a[1] > p[1] !== b[1] > p[1])
      if (p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside
    near = Math.min(near, toSegment(p, a, b))
  }
  return inside ? 0 : near
}

/** The steps from a square: to the eight round it, and the eight a knight's move off. */
const STEPS: Pt[] = []
for (let j = -2; j <= 2; j++)
  for (let i = -2; i <= 2; i++) {
    const far = Math.abs(i) + Math.abs(j)
    if (far === 1 || far === 3 || (far === 2 && i && j)) STEPS.push([i, j])
  }

export function pathsFrom(o: PathsInput): WornLane[] {
  const all = [...o.lanes.flat(), ...o.houses.flatMap((h) => h.ring)]
  if (!all.length || !o.roads.length) return []
  const pad = 60
  const x0 = Math.min(...all.map((p) => p[0])) - pad
  const y0 = Math.min(...all.map((p) => p[1])) - pad
  const nx = Math.ceil((Math.max(...all.map((p) => p[0])) + pad - x0) / CELL)
  const ny = Math.ceil((Math.max(...all.map((p) => p[1])) + pad - y0) / CELL)
  const N = nx * ny
  const middle = (k: number): Pt => [
    x0 + ((k % nx) + 0.5) * CELL,
    y0 + (Math.floor(k / nx) + 0.5) * CELL,
  ]
  /** Every square within `r` metres of a box. */
  const each = (pts: Pt[], r: number, f: (k: number, p: Pt) => void) => {
    const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])]
    const i0 = Math.max(0, Math.floor((Math.min(...xs) - r - x0) / CELL))
    const i1 = Math.min(nx - 1, Math.floor((Math.max(...xs) + r - x0) / CELL))
    const j0 = Math.max(0, Math.floor((Math.min(...ys) - r - y0) / CELL))
    const j1 = Math.min(ny - 1, Math.floor((Math.max(...ys) + r - y0) / CELL))
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) f(j * nx + i, middle(j * nx + i))
  }
  const toLane = new Float32Array(N).fill(Infinity)
  const toWall = new Float32Array(N).fill(Infinity)
  const isRoad = new Uint8Array(N)
  const alongLines = (lines: Pt[][], r: number, f: (k: number, d: number) => void) => {
    for (const l of lines)
      for (let i = 1; i < l.length; i++) {
        const [a, b] = [l[i - 1], l[i]]
        // In lengths, since the squares round a long slanting line are mostly far from it.
        const n = Math.max(1, Math.ceil(dist(a, b) / 40))
        const at = (t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
        for (let s = 0; s < n; s++) {
          const [p, q] = [at(s / n), at((s + 1) / n)]
          each([p, q], r, (k, c) => {
            const d = toSegment(c, p, q)
            if (d <= r) f(k, d)
          })
        }
      }
  }
  alongLines(o.lanes, 4, (k, d) => (toLane[k] = Math.min(toLane[k], d)))
  alongLines(o.roads, CELL * 0.8, (k) => (isRoad[k] = 1))
  for (const w of o.walls)
    each(w, YARD, (k, p) => (toWall[k] = Math.min(toWall[k], toRing(p, w))))

  // --- what the ground costs, and the cheapest way from everywhere to a road ----------------
  const cost = new Float32Array(N).fill(-1)
  const costOf = (k: number) => {
    if (cost[k] >= 0) return cost[k]
    const lane = toLane[k] <= ON_LANE
    if (toWall[k] <= (lane ? 0 : TIGHT)) return (cost[k] = Infinity)
    const kind = lane ? COST.lane : toWall[k] < YARD ? COST.yard : COST.open
    return (cost[k] = kind * o.ground(middle(k)))
  }
  const far = new Float64Array(N).fill(Infinity)
  const next = new Int32Array(N).fill(-1)
  const heap = new Queue()
  const spread = () => {
    for (let top = heap.pop(); top; top = heap.pop()) {
      const [k, d] = top
      if (d > far[k] || d > FARTHEST) continue
      const [i, j] = [k % nx, Math.floor(k / nx)]
      for (const [di, dj] of STEPS) {
        const [a, b] = [i + di, j + dj]
        if (a < 0 || b < 0 || a >= nx || b >= ny) continue
        const to = b * nx + a
        const c = (costOf(k) + costOf(to)) / 2
        if (c === Infinity) continue
        // A knight's move passes between two squares, neither of them blocked.
        if (Math.abs(di) + Math.abs(dj) === 3) {
          const [hi, hj] = [Math.trunc(di / 2), Math.trunc(dj / 2)]
          const [p, q] = [(j + hj) * nx + i + hi, (b - hj) * nx + a - hi]
          if (costOf(p) === Infinity || costOf(q) === Infinity) continue
        } else if (di && dj)
          if (costOf(j * nx + a) === Infinity && costOf(b * nx + i) === Infinity) continue
        const v = d + Math.hypot(di, dj) * CELL * c
        if (v < far[to] - 1e-6) {
          far[to] = v
          next[to] = k
          heap.push(to, v)
        }
      }
    }
  }
  for (let k = 0; k < N; k++)
    if (isRoad[k]) {
      cost[k] = COST.worn
      far[k] = 0
      heap.push(k, 0)
    }
  spread()

  // --- each house's way, in the order they were built ----------------------------------------
  interface Tread {
    years: Years
    houses: number
  }
  const treads = new Map<number, Map<number, Tread>>()
  const tread = (a: number, b: number, years: Years, houses: number) => {
    const had = treads.get(a)?.get(b)
    if (had) {
      had.years = [Math.min(had.years[0], years[0]), Math.max(had.years[1], years[1])]
      had.houses += houses
      return
    }
    const t: Tread = { years: [...years], houses }
    for (const [p, q] of [
      [a, b],
      [b, a],
    ]) {
      if (!treads.has(p)) treads.set(p, new Map())
      treads.get(p)!.set(q, t)
    }
  }
  const wear = (cells: Iterable<number>) => {
    const fresh = [...cells].filter((k) => cost[k] > COST.worn)
    for (const k of fresh) cost[k] = COST.worn
    for (const k of fresh) if (far[k] < Infinity) heap.push(k, far[k])
    // What is worn is quicker to those already on it, so the way on from it is reckoned again.
    for (const k of [...fresh].reverse())
      if (next[k] >= 0) {
        const n = next[k]
        const v = far[n] + dist(middle(k), middle(n)) * ((cost[k] + cost[n]) / 2)
        if (v < far[k]) {
          far[k] = v
          heap.push(k, v)
        }
      }
    spread()
  }
  /** Where each worn square's way goes on to. */
  const onward = new Map<number, number>()
  /** A worn square next to this one, on the way to a road. */
  const beside = (k: number) => {
    let best: number | undefined
    for (const [di, dj] of STEPS) {
      const to = k + dj * nx + di
      if (Math.abs(di) + Math.abs(dj) > 2 || !onward.has(to) || far[to] >= far[k]) continue
      if (best === undefined || far[to] < far[best]) best = to
    }
    return best
  }
  const doorOf = (ring: Pt[]) => {
    let [best, least] = [-1, Infinity]
    each(ring, DOOR, (k, p) => {
      if (toLane[k] > ON_LANE || far[k] > FARTHEST || costOf(k) === Infinity) return
      const d = toRing(p, ring)
      const v = d + far[k] * 0.02 - (onward.has(k) ? RATHER : 0)
      if (d <= DOOR && v < least) [best, least] = [k, v]
    })
    if (best >= 0) return best
    each(ring, TIGHT + CELL, (k) => {
      if (far[k] < least && costOf(k) < Infinity) [best, least] = [k, far[k]]
    })
    return best
  }
  for (const { ring, years } of [...o.houses].sort((a, b) => a.years[0] - b.years[0])) {
    const door = doorOf(ring)
    if (door < 0) continue
    // Once on a worn way, or a step from one, it is followed to its end.
    const way = [door]
    for (let k = door; !isRoad[k];) {
      const to = onward.get(k) ?? beside(k) ?? next[k]
      if (to < 0) break
      tread(k, to, years, 1)
      way.push(to)
      k = to
    }
    way.slice(1).forEach((to, n) => {
      if (!onward.has(way[n])) onward.set(way[n], to)
    })
    wear(way)
  }

  // --- lanes that spare a long way round -----------------------------------------------------
  /** The worn square or road nearest a point, within `SAME`. */
  const wornBy = (p: Pt) => {
    let [best, least] = [-1, SAME]
    each([p], SAME, (k, c) => {
      if ((treads.has(k) || isRoad[k]) && dist(p, c) < least)
        [best, least] = [k, dist(p, c)]
    })
    return best
  }
  const wornNear = (p: Pt, r: number) => {
    let near = false
    each([p], r, (k, c) => {
      if (!near && treads.has(k) && dist(p, c) < r) near = true
    })
    return near
  }
  /**
   * How far it is from one square to another by what is worn, if under `most`. The way along
   * a road is not counted, or a lane would leave one only to come round to it again.
   */
  const round = (a: number, b: number, most: number) => {
    const d = new Map([[a, 0]])
    const q = new Queue()
    q.push(a, 0)
    for (let top = q.pop(); top; top = q.pop()) {
      const [k, v] = top
      if (k === b) return v
      if (v > d.get(k)! || v > most) continue
      const go = (to: number, free = false) => {
        const w = v + (free ? 0 : dist(middle(k), middle(to)))
        if (w < (d.get(to) ?? Infinity)) {
          d.set(to, w)
          q.push(to, w)
        }
      }
      for (const to of treads.get(k)?.keys() ?? []) go(to)
      if (isRoad[k])
        for (const [i, j] of STEPS) {
          const to = k + j * nx + i
          if (Math.abs(i) + Math.abs(j) < 3 && isRoad[to]) go(to, true)
        }
    }
    return Infinity
  }
  const yearsAt = (k: number): Years => {
    const by = [...(treads.get(k)?.values() ?? [])]
    if (!by.length) return [-Infinity, Infinity]
    return [Math.min(...by.map((t) => t.years[0])), Math.max(...by.map((t) => t.years[1]))]
  }
  for (const l of o.lanes) {
    const pts = l.slice(1).flatMap((b, i) => {
      const n = Math.max(1, Math.round(dist(l[i], b) / CELL))
      return Array.from({ length: n }, (_, s): Pt => {
        const t = (s + (i ? 1 : 0)) / n
        return [l[i][0] + (b[0] - l[i][0]) * t, l[i][1] + (b[1] - l[i][1]) * t]
      })
    })
    let last = -1
    for (let i = 0; i < pts.length; i++) {
      const here = wornBy(pts[i])
      if (here < 0) continue
      const from = last
      last = i
      if (from < 0) continue
      const start = wornBy(pts[from])
      const run = pts.slice(from + 1, i).map(cellOf)
      // One that keeps close to what is worn, but where it joins it, would only double it.
      const ends = [middle(start), middle(here)]
      const between = pts.slice(from + 1, i)
      const off = between.filter(
        (p) => ends.some((e) => dist(p, e) < APART) || !wornNear(p, APART),
      )
      if (off.length < between.length * 0.7) continue
      const way = [start, ...run, here].filter((k, n, a) => k !== a[n - 1])
      if (way.some((k) => costOf(k) === Infinity)) continue
      const long = way.slice(1).reduce((t, k, n) => t + dist(middle(way[n]), middle(k)), 0)
      if (start === here || long > THROUGH.most) continue
      const least = Math.max(long * THROUGH.spares, THROUGH.ring - long)
      if (round(start, here, least) < least) continue
      const [p, q] = [yearsAt(start), yearsAt(here)]
      const years: Years = [Math.max(p[0], q[0]), Math.min(p[1], q[1])]
      if (years[0] > years[1] || years[0] === -Infinity) continue
      way.slice(1).forEach((k, n) => tread(way[n], k, years, 0))
    }
  }
  function cellOf(p: Pt) {
    return Math.floor((p[1] - y0) / CELL) * nx + Math.floor((p[0] - x0) / CELL)
  }

  // A spur of a stride or two, from a door to the way before it, is only the way's edge.
  for (const [k, on] of [...treads]) {
    if (on.size !== 1 || isRoad[k]) continue
    const spur = [k]
    let long = 0
    for (let at = k; long < SPUR.path;) {
      const to = [...(treads.get(at)?.keys() ?? [])].find(
        (n) => n !== spur[spur.length - 2],
      )
      if (to === undefined) break
      long += dist(middle(at), middle(to))
      spur.push(to)
      at = to
      if (treads.get(to)!.size !== 2 || isRoad[to]) break
    }
    if (long >= (isRoad[spur[spur.length - 1]] ? SPUR.road : SPUR.path)) continue
    spur.slice(1).forEach((to, n) => {
      treads.get(spur[n])!.delete(to)
      treads.get(to)!.delete(spur[n])
    })
  }

  // --- as lines --------------------------------------------------------------------------------
  const out: WornLane[] = []
  const drawn = new Set<Tread>()
  const clear = (p: Pt) => {
    const k = cellOf(p)
    if (toWall[k] > ROOM + CELL) return true
    return o.walls.every(
      (w) =>
        w.every((q) => Math.abs(q[0] - p[0]) > 60 || Math.abs(q[1] - p[1]) > 60) ||
        toRing(p, w) >= ROOM,
    )
  }
  const draw = (start: number, first: number) => {
    const cells = [start]
    const by: Tread[] = []
    let [k, to] = [start, first]
    for (;;) {
      const t = treads.get(k)!.get(to)!
      if (drawn.has(t)) break
      drawn.add(t)
      by.push(t)
      cells.push(to)
      const on = [...treads.get(to)!.keys()].filter((n) => n !== k)
      if (on.length !== 1 || isRoad[to]) break
      ;[k, to] = [to, on[0]]
    }
    if (!by.length) return
    // Its corners eased, but its ends, where it meets others, kept.
    let pts = cells.map(middle)
    for (let n = 0; n < EASED; n++)
      pts = pts.map((p, i): Pt => {
        if (!i || i === pts.length - 1) return p
        const [a, b] = [pts[i - 1], pts[i + 1]]
        const q: Pt = [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]
        return clear(q) ? q : p
      })
    let going: WornLane | null = null
    for (const [i, { years, houses }] of by.entries()) {
      const wide = TRODDEN.find(([n]) => houses >= n)![1]
      if (
        going &&
        going.wide === wide &&
        going.years[0] === years[0] &&
        going.years[1] === years[1]
      )
        going.pts.push(pts[i + 1])
      else out.push((going = { pts: [pts[i], pts[i + 1]], years, wide }))
    }
  }
  for (const [k, on] of treads)
    if (on.size !== 2 || isRoad[k]) for (const to of on.keys()) draw(k, to)
  for (const [k, on] of treads) for (const to of on.keys()) draw(k, to)
  return out
}

/** Squares by how far they are, the nearest first. */
class Queue {
  private items: [k: number, d: number][] = []
  push(k: number, d: number) {
    const a = this.items
    a.push([k, d])
    for (let i = a.length - 1; i > 0;) {
      const up = (i - 1) >> 1
      if (a[up][1] <= a[i][1]) break
      ;[a[up], a[i]] = [a[i], a[up]]
      i = up
    }
  }
  pop() {
    const a = this.items
    const top = a[0]
    const last = a.pop()
    if (a.length && last) {
      a[0] = last
      for (let i = 0; ;) {
        let m = i
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < a.length && a[c][1] < a[m][1]) m = c
        if (m === i) break
        ;[a[m], a[i]] = [a[i], a[m]]
        i = m
      }
    }
    return top
  }
}
