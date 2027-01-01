/**
 * The lanes of the quarters outside the wall as a network (DESIGN.md §7.7): each leads from
 * the houses on it to a road.
 *
 * City.ts lays lanes over a quarter's ground without regard to what stands on them or what
 * lies beyond its edge. Here they are joined to the roads (`joined`), and then worn only
 * where somebody walks (`wornLanes`): from each house, from the year it stands, by the
 * shortest way along the lanes to a road. So no lane starts or stops in a field, a
 * stretch comes with the first house that needs it, and the more houses go by it the
 * broader it is trodden. The lines are generated; only the roads they lead to are known.
 */

type Pt = [number, number]
type Years = [from: number, to: number]

/** A stretch of lane, the years it is worn in, and how much broader than most, metres a side. */
export interface WornLane {
  pts: Pt[]
  years: Years
  wide: number
}

/** The spacing of the points along a lane, metres. */
const STEP = 5
/** An end this near another lane meets it, metres. */
const MEETS = 4
/** A lane this near a road's middle is on it, metres. */
const ON_ROAD = 7
/** The farthest a house stands from the lane it is reached by, metres. */
const REACH = 32
/** A gap no house needs, between two stretches in use, is walked too if no longer than this, metres. */
const THROUGH = 80
/** An end this near a road or another lane, with nothing between, runs on to it, metres. */
const RUN_ON = 40
/** The longest way made to join lanes to a road, metres walked, and the grid it is found on. */
const JOIN = { most: 420, cell: 4 }
/** How much broader a lane is trodden by the houses that use it, metres a side: a guess. */
export const TRODDEN: [houses: number, wide: number][] = [
  [30, 0.7],
  [10, 0.3],
  [3, -0.2],
  [0, -0.6],
]

interface Graph {
  nodes: Pt[]
  /** Each lane's nodes, in order. */
  runs: number[][]
  links: { to: number; d: number }[][]
}

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

function onto(p: Pt, a: Pt, b: Pt) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)
  const s = Math.max(0, Math.min(1, t))
  const at: Pt = [a[0] + dx * s, a[1] + dy * s]
  return { at, t: s, d: dist(p, at) }
}

/** The point of some lines nearest `p`. */
export function nearestOn(p: Pt, lines: Pt[][]) {
  let best = { at: p, d: Infinity }
  for (const l of lines)
    for (let i = 1; i < l.length; i++) {
      const q = onto(p, l[i - 1], l[i])
      if (q.d < best.d) best = q
    }
  return best
}

/** The lanes as points and the steps between them, sharing a point where they meet or cross. */
function graphOf(lanes: Pt[][]): Graph {
  const nodes: Pt[] = []
  const ids = new Map<string, number>()
  const id = (p: Pt) => {
    const k = `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`
    if (!ids.has(k)) {
      ids.set(k, nodes.length)
      nodes.push(p)
    }
    return ids.get(k)!
  }
  // Where each lane has to have a point: its own, evenly, and where others meet it.
  const segs = lanes.flatMap((l, lane) =>
    l.slice(1).map((b, i) => ({ lane, i, a: l[i], b, cuts: [] as { t: number; p: Pt }[] })),
  )
  const joins: [Pt, Pt][] = []
  for (const s of segs) {
    const n = Math.max(1, Math.round(dist(s.a, s.b) / STEP))
    for (let k = 0; k <= n; k++)
      s.cuts.push({
        t: k / n,
        p: [s.a[0] + ((s.b[0] - s.a[0]) * k) / n, s.a[1] + ((s.b[1] - s.a[1]) * k) / n],
      })
  }
  for (let x = 0; x < segs.length; x++)
    for (let y = x + 1; y < segs.length; y++) {
      const [s, o] = [segs[x], segs[y]]
      if (s.lane === o.lane) continue
      const [rx, ry] = [s.b[0] - s.a[0], s.b[1] - s.a[1]]
      const [qx, qy] = [o.b[0] - o.a[0], o.b[1] - o.a[1]]
      const det = rx * qy - ry * qx
      if (Math.abs(det) < 1e-9) continue
      const [wx, wy] = [o.a[0] - s.a[0], o.a[1] - s.a[1]]
      const t = (wx * qy - wy * qx) / det
      const u = (wx * ry - wy * rx) / det
      if (t < 0 || t > 1 || u < 0 || u > 1) continue
      const p: Pt = [s.a[0] + rx * t, s.a[1] + ry * t]
      s.cuts.push({ t, p })
      o.cuts.push({ t: u, p })
    }
  lanes.forEach((l, lane) => {
    for (const e of [l[0], l[l.length - 1]])
      for (const s of segs) {
        if (s.lane === lane) continue
        const q = onto(e, s.a, s.b)
        if (q.d > MEETS) continue
        s.cuts.push({ t: q.t, p: q.at })
        joins.push([e, q.at])
      }
  })
  const runs: number[][] = lanes.map(() => [])
  for (const s of segs)
    for (const { p } of s.cuts.sort((a, b) => a.t - b.t)) {
      const k = id(p)
      if (runs[s.lane][runs[s.lane].length - 1] !== k) runs[s.lane].push(k)
    }
  for (const [a, b] of joins) if (id(a) !== id(b)) runs.push([id(a), id(b)])
  const links: Graph['links'] = nodes.map(() => [])
  for (const run of runs)
    for (let i = 1; i < run.length; i++) {
      const [a, b] = [run[i - 1], run[i]]
      const d = dist(nodes[a], nodes[b])
      links[a].push({ to: b, d })
      links[b].push({ to: a, d })
    }
  return { nodes, runs, links }
}

/** From every point the way to the nearest of `from`, as the next point on it. */
function waysFrom(g: Graph, from: number[]) {
  const far = g.nodes.map(() => Infinity)
  const next = g.nodes.map(() => -1)
  const todo = new Set(from)
  for (const k of from) far[k] = 0
  while (todo.size) {
    let k = -1
    for (const q of todo) if (k < 0 || far[q] < far[k]) k = q
    todo.delete(k)
    for (const { to, d } of g.links[k])
      if (far[k] + d < far[to]) {
        far[to] = far[k] + d
        next[to] = k
        todo.add(to)
      }
  }
  return { far, next }
}

const exitsOf = (g: Graph, roads: Pt[][]) =>
  g.nodes.flatMap((p, k) => (nearestOn(p, roads).d < ON_ROAD ? [k] : []))

/**
 * The lanes with what joins them to the roads: an end that nearly reaches one runs on, and
 * lanes that lead to none are given a way to the nearest they can reach. `cost` is how hard
 * a metre of ground is to cross, 1 where it is open and Infinity where nobody can.
 */
export function joined(lanes: Pt[][], roads: Pt[][], cost: (p: Pt) => number): Pt[][] {
  const out = lanes.filter((l) => l.length > 1)
  const open = (a: Pt, b: Pt) => {
    const n = Math.max(1, Math.ceil(dist(a, b) / 2))
    for (let i = 1; i < n; i++)
      if (cost([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]) > 1)
        return false
    return true
  }
  for (const [i, l] of [...out].entries())
    for (const [end, before] of [
      [l[0], l[1]],
      [l[l.length - 1], l[l.length - 2]],
    ]) {
      const others = [...roads, ...out.filter((_, k) => k !== i)]
      const q = nearestOn(end, others)
      if (q.d <= MEETS || q.d > RUN_ON) continue
      const on = [end[0] - before[0], end[1] - before[1]]
      const to = [q.at[0] - end[0], q.at[1] - end[1]]
      const ahead = (on[0] * to[0] + on[1] * to[1]) / (Math.hypot(on[0], on[1]) * q.d || 1)
      if (ahead > 0.3 && open(end, q.at)) out.push([end, q.at])
    }

  if (!out.length || !roads.length) return out
  const { cell, most } = JOIN
  const pad = 120
  const ends = out.flat()
  const x0 = Math.min(...ends.map((p) => p[0])) - pad
  const y0 = Math.min(...ends.map((p) => p[1])) - pad
  const nx = Math.ceil((Math.max(...ends.map((p) => p[0])) + pad - x0) / cell)
  const ny = Math.ceil((Math.max(...ends.map((p) => p[1])) + pad - y0) / cell)
  const cellAt = (p: Pt) => {
    const [i, j] = [Math.floor((p[0] - x0) / cell), Math.floor((p[1] - y0) / cell)]
    return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i
  }
  const middle = (k: number): Pt => [
    x0 + ((k % nx) + 0.5) * cell,
    y0 + (Math.floor(k / nx) + 0.5) * cell,
  ]
  const costs = new Float64Array(nx * ny).fill(-1)
  const costOf = (k: number) => (costs[k] < 0 ? (costs[k] = cost(middle(k))) : costs[k])
  for (let round = 0; round < 60; round++) {
    const g = graphOf(out)
    const { far } = waysFrom(g, exitsOf(g, roads))
    const lost = new Map<number, number>()
    g.nodes.forEach((p, k) => {
      const c = cellAt(p)
      if (far[k] === Infinity && c >= 0) lost.set(c, k)
    })
    if (!lost.size) break
    // Outward from all that leads to a road, till a lane that does not is met.
    const d = new Float64Array(nx * ny).fill(Infinity)
    const back = new Int32Array(nx * ny).fill(-1)
    const start = new Map<number, Pt>()
    const buckets: number[][] = []
    const push = (k: number, v: number) => (buckets[Math.floor(v)] ??= []).push(k)
    const seed = (p: Pt) => {
      const c = cellAt(p)
      if (c < 0 || start.has(c)) return
      start.set(c, p)
      d[c] = 0
      push(c, 0)
    }
    g.nodes.forEach((p, k) => far[k] < Infinity && seed(p))
    for (const l of roads)
      for (let i = 1; i < l.length; i++) {
        const n = Math.max(1, Math.ceil(dist(l[i - 1], l[i]) / cell))
        for (let s = 0; s <= n; s++)
          seed([
            l[i - 1][0] + ((l[i][0] - l[i - 1][0]) * s) / n,
            l[i - 1][1] + ((l[i][1] - l[i - 1][1]) * s) / n,
          ])
      }
    let met = -1
    for (let b = 0; b < most && met < 0; b++)
      for (let q = 0; q < (buckets[b]?.length ?? 0) && met < 0; q++) {
        const k = buckets[b][q]
        if (Math.floor(d[k]) !== b) continue
        if (lost.has(k)) {
          met = k
          break
        }
        const [ci, cj] = [k % nx, Math.floor(k / nx)]
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const [i, j] = [ci + di, cj + dj]
            if ((!di && !dj) || i < 0 || j < 0 || i >= nx || j >= ny) continue
            const to = j * nx + i
            const v = d[k] + Math.hypot(di, dj) * cell * (lost.has(to) ? 1 : costOf(to))
            if (v < d[to]) {
              d[to] = v
              back[to] = k
              push(to, v)
            }
          }
      }
    if (met < 0) break
    const path: Pt[] = [g.nodes[lost.get(met)!]]
    let k = back[met]
    for (; k >= 0 && !start.has(k); k = back[k]) path.push(middle(k))
    path.push(start.get(k >= 0 ? k : met)!)
    out.push(eased(path, (a, b) => open(a, b)))
  }
  return out
}

/** A way found on a grid, without its steps: straight where the ground is open, its corners rounded. */
function eased(path: Pt[], open: (a: Pt, b: Pt) => boolean): Pt[] {
  const line: Pt[] = [path[0]]
  for (let i = 0; i < path.length - 1;) {
    let j = i + 1
    for (let k = Math.min(path.length - 1, i + 14); k > i + 1; k--)
      if (open(path[i], path[k])) {
        j = k
        break
      }
    line.push(path[j])
    i = j
  }
  let l = line
  for (let pass = 0; pass < 2; pass++) {
    const r: Pt[] = [l[0]]
    for (let i = 1; i < l.length - 1; i++)
      for (const [q, t] of [
        [l[i - 1], 0.25],
        [l[i + 1], 0.25],
      ] as [Pt, number][])
        r.push([l[i][0] + (q[0] - l[i][0]) * t, l[i][1] + (q[1] - l[i][1]) * t])
    r.push(l[l.length - 1])
    l = r
  }
  return l
}

/**
 * The lanes as they are worn: from each house the shortest way to a road, in the years it
 * stands. `tracks` are ways older than any house, there in every year of `always`; a lane
 * may lead to one that goes on past the quarter's edge (`leaves`) as to a road. A gap of up to
 * `through` metres between two stretches in use is walked too.
 */
export function wornLanes(
  lanes: Pt[][],
  roads: Pt[][],
  houses: { ring: Pt[]; years: Years }[],
  tracks: { lines: Pt[][]; always: Years; leaves: (p: Pt) => boolean } = {
    lines: [],
    always: [0, 0],
    leaves: () => false,
  },
  through = THROUGH,
): WornLane[] {
  const g = graphOf([...tracks.lines, ...lanes].filter((l) => l.length > 1))
  const trackNodes = new Set(
    g.runs.slice(0, tracks.lines.filter((l) => l.length > 1).length).flat(),
  )
  const exits = exitsOf(g, roads)
  for (const k of trackNodes) if (tracks.leaves(g.nodes[k])) exits.push(k)
  const { far, next } = waysFrom(g, exits)
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`)
  const used = new Map<string, { years: Years; houses: number }>()
  const walk = (from: number, years: Years, count: number) => {
    for (let k = from; next[k] >= 0; k = next[k]) {
      const e = key(k, next[k])
      const u = used.get(e)
      if (!u) used.set(e, { years: [...years], houses: count })
      else {
        u.years = [Math.min(u.years[0], years[0]), Math.max(u.years[1], years[1])]
        u.houses += count
      }
    }
  }
  for (const k of trackNodes) if (far[k] < Infinity) walk(k, tracks.always, 0)
  for (const { ring, years } of houses) {
    const rim = ring.flatMap((a, i): Pt[] => {
      const b = ring[(i + 1) % ring.length]
      return [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]
    })
    let [best, bd] = [-1, REACH]
    g.nodes.forEach((p, k) => {
      if (far[k] === Infinity || Math.abs(p[0] - ring[0][0]) > 90) return
      const d = Math.min(...rim.map((q) => dist(p, q)))
      if (d < bd) [best, bd] = [k, d]
    })
    if (best >= 0) walk(best, years, 1)
  }
  // A short gap between two stretches in use: people went straight on.
  const at = new Map<number, Years>()
  for (const [e, u] of used)
    for (const k of e.split(',').map(Number)) {
      const h = at.get(k)
      at.set(k, h ? [Math.min(h[0], u.years[0]), Math.max(h[1], u.years[1])] : u.years)
    }
  for (const run of g.runs) {
    let [start, length] = [-1, 0]
    for (let i = 0; i < run.length; i++) {
      if (i && used.has(key(run[i - 1], run[i]))) [start, length] = [i, 0]
      else if (i) length += dist(g.nodes[run[i - 1]], g.nodes[run[i]])
      const here = at.get(run[i])
      if (!here) continue
      if (start >= 0 && start < i && length <= through) {
        const there = at.get(run[start])!
        const years: Years = [Math.max(here[0], there[0]), Math.min(here[1], there[1])]
        if (years[0] <= years[1])
          for (let s = start + 1; s <= i; s++) {
            const e = key(run[s - 1], run[s])
            if (!used.has(e)) used.set(e, { years, houses: 0 })
            if (!at.has(run[s])) at.set(run[s], years)
          }
      }
      ;[start, length] = [i, 0]
    }
  }
  const out: WornLane[] = []
  const laid = new Set<string>()
  for (const run of g.runs) {
    let going: WornLane | null = null
    for (let i = 1; i < run.length; i++) {
      const e = key(run[i - 1], run[i])
      const u = used.get(e)
      if (!u || laid.has(e)) {
        going = null
        continue
      }
      laid.add(e)
      const wide = TRODDEN.find(([n]) => u.houses >= n)![1]
      const p = g.nodes[run[i]]
      if (
        going &&
        going.wide === wide &&
        going.years[0] === u.years[0] &&
        going.years[1] === u.years[1]
      )
        going.pts.push(p)
      else {
        going = { pts: [g.nodes[run[i - 1]], p], years: u.years, wide }
        out.push(going)
      }
    }
  }
  return out
}

/** The lines along which a signed field crosses zero within a box, found on a grid of `cell` metres. */
export function zeroLines(
  field: (p: Pt) => number,
  box: [number, number, number, number],
  cell: number,
  most: number,
): Pt[][] {
  const [x0, y0, x1, y1] = box
  const [nx, ny] = [Math.ceil((x1 - x0) / cell), Math.ceil((y1 - y0) / cell)]
  const at = (i: number, j: number): Pt => [x0 + i * cell, y0 + j * cell]
  const v = Array.from({ length: (nx + 1) * (ny + 1) }, (_, k) =>
    field(at(k % (nx + 1), Math.floor(k / (nx + 1)))),
  )
  const val = (i: number, j: number) => v[j * (nx + 1) + i]
  const points = new Map<string, Pt>()
  const links = new Map<string, string[]>()
  /** Where the line crosses a side of a square, if it does: a side is named by its first corner and its way. */
  const side = (i: number, j: number, up: boolean) => {
    const [a, b] = [val(i, j), up ? val(i, j + 1) : val(i + 1, j)]
    if (a > 0 === b > 0 || Math.abs(a) > most || Math.abs(b) > most) return null
    const k = `${i},${j},${up ? 1 : 0}`
    const t = a / (a - b)
    const [p, q] = [at(i, j), up ? at(i, j + 1) : at(i + 1, j)]
    points.set(k, [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    return k
  }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const hit = [
        side(i, j, false),
        side(i + 1, j, true),
        side(i, j + 1, false),
        side(i, j, true),
      ].filter((k) => k !== null)
      for (let s = 0; s + 1 < hit.length; s += 2) {
        const [a, b] = [hit[s], hit[s + 1]]
        links.set(a, [...(links.get(a) ?? []), b])
        links.set(b, [...(links.get(b) ?? []), a])
      }
    }
  const seen = new Set<string>()
  const lines: Pt[][] = []
  const starts = [...links.keys()].sort(
    (a, b) => links.get(a)!.length - links.get(b)!.length,
  )
  for (const s of starts) {
    if (seen.has(s)) continue
    const line: Pt[] = []
    for (let k: string | undefined = s; k; k = links.get(k)!.find((n) => !seen.has(n))) {
      seen.add(k)
      line.push(points.get(k)!)
    }
    if (line.length > 3) lines.push(line)
  }
  return lines
}

/** A stream or path as campus.ts has them: each point x, y, how much shows, half its width, its level. */
interface Line {
  kind: string
  years: Years
  pts: number[][]
}

/** How far a ford's trodden ground runs past the water's edge, metres: over the bank and onto the land. */
const FORD = { bank: 9, fade: 4, step: 1.5 }

/** Where ways cross the streams, a short path down the bank and up the other: no bridge over any is recorded. */
export function fords(
  ways: { pts: Pt[]; years: Years; half: number }[],
  streams: Line[],
): Line[] {
  const out: Line[] = []
  for (const { pts, years, half } of ways)
    for (const st of streams) {
      const span: Years = [Math.max(years[0], st.years[0]), Math.min(years[1], st.years[1])]
      if (span[0] > span[1]) continue
      let walked = 0
      const along = pts.map((p, i) => (walked += i ? dist(p, pts[i - 1]) : 0))
      for (let i = 1; i < pts.length; i++)
        for (let k = 1; k < st.pts.length; k++) {
          const [a, b] = [pts[i - 1], pts[i]]
          const [c, d] = [st.pts[k - 1], st.pts[k]]
          const [rx, ry] = [b[0] - a[0], b[1] - a[1]]
          const [qx, qy] = [d[0] - c[0], d[1] - c[1]]
          const det = rx * qy - ry * qx
          if (Math.abs(det) < 1e-9 || c[2] < 0.3) continue
          const t = ((c[0] - a[0]) * qy - (c[1] - a[1]) * qx) / det
          const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / det
          if (t < 0 || t >= 1 || u < 0 || u >= 1) continue
          const at = along[i - 1] + (along[i] - along[i - 1]) * t
          // Farther, where it crosses at a slant.
          const square = Math.abs(det) / (Math.hypot(rx, ry) * Math.hypot(qx, qy) || 1)
          const reach = (c[3] + FORD.bank) / Math.max(0.45, square)
          const line: number[][] = []
          for (let s = -reach; s <= reach; s += FORD.step) {
            const m = at + s
            if (m < 0 || m > walked) continue
            const j = Math.max(
              1,
              along.findIndex((v) => v >= m),
            )
            const f = (m - along[j - 1]) / (along[j] - along[j - 1] || 1)
            const shown = Math.min(1, (reach - Math.abs(s)) / FORD.fade)
            line.push([
              pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * f,
              pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * f,
              shown,
              half,
              0,
            ])
          }
          if (line.length > 3) out.push({ kind: 'path', years: span, pts: line })
        }
    }
  return out
}
