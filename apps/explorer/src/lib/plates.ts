/**
 * Where the plates that name events go on the map: each at the end of a leader from its
 * point, clear of the town names, the other points and plates, and the panels. Pure, in
 * CSS px with y down, so it can be tested; EventMarks.tsx measures and draws.
 */

/** [left, top, right, bottom] */
export type Box = [number, number, number, number]

export interface Point {
  id: string
  x: number
  y: number
  /** Lower is placed first, and leads where points coincide. */
  rank: number
}

/** Points this close, px, are one mark. */
export const TOGETHER = 20

/** One mark: the event whose plate it shows, and the others at the same spot. */
export interface Cluster<P extends Point> {
  lead: P
  rest: P[]
}

/** Points that would sit on top of each other, gathered under the first of them by rank. */
export function gather<P extends Point>(points: P[]): Cluster<P>[] {
  const out: Cluster<P>[] = []
  for (const p of [...points].sort((a, b) => a.rank - b.rank)) {
    const near = out.find((c) => Math.hypot(c.lead.x - p.x, c.lead.y - p.y) < TOGETHER)
    if (near) near.rest.push(p)
    else out.push({ lead: p, rest: [] })
  }
  return out
}

/** Where a plate hangs from its point: its near edge's middle, and which way it runs. */
export interface Offset {
  side: 'e' | 'w'
  /** Along to the elbow, and up (−) or down to it. */
  run: number
  dy: number
}

/** The leader's level stretch, from the elbow to the plate. */
export const STUB = 10

/** Nearest first, and above before below: the closer the plate, the easier to follow. */
const NEAR: [run: number, dy: number][] = [
  [28, -20],
  [28, 20],
  [28, -38],
  [28, 38],
  [44, -56],
  [44, 56],
  [60, -80],
  [60, 80],
]
/**
 * Over or under its own point, reaching back past it on an upright leader: for a phone's
 * width, where a plate may fit to neither side of a point in the middle.
 */
const BACK: [run: number, dy: number][] = [-30, -70, -110].flatMap(
  (run): [number, number][] => [
    [run, -34],
    [run, 34],
  ],
)

export const plateBox = (p: Point, o: Offset, w: number, h: number): Box => {
  const near = o.side === 'e' ? p.x + o.run + STUB : p.x - o.run - STUB
  const x = o.side === 'e' ? near : near - w
  return [x, p.y + o.dy - h / 2, x + w, p.y + o.dy + h / 2]
}

export interface ToPlace extends Point {
  w: number
  h: number
  /** Drawn even with no clear spot: the one the reader is looking at. */
  must?: boolean
  /** Where it is now, kept if it still fits, so a plate does not hop about. */
  was?: Offset
}

/**
 * An offset for each plate, by rank; none for one with no room, whose point then stands
 * alone. Panels and other plates are never covered. A town's name may be, but only by a
 * plate with nowhere else to go. Where the ranks' order leaves a plate over a name or
 * without room, those plates choose first instead, if that leaves fewer so.
 */
export function placePlates(plates: ToPlace[], opts: Around): Map<string, Offset> {
  const ranked = [...plates].sort((a, b) => a.rank - b.rank)
  const first = placeInOrder(ranked, opts)
  if (!first.poor.size) return first.out
  const turn = (p: ToPlace) => (p.must ? 0 : first.poor.has(p.id) ? 1 : 2)
  const second = placeInOrder(
    ranked.sort((a, b) => turn(a) - turn(b)),
    opts,
  )
  // A plate missing is worse than any number over names.
  const cost = ({ out, poor }: typeof first) => (plates.length - out.size) * 100 + poor.size
  return cost(second) < cost(first) ? second.out : first.out
}

interface Around {
  view: [number, number]
  panels: Box[]
  names: Box[]
  points: Point[]
  /** The view is a phone's: a plate may also hang over or under its point. */
  narrow?: boolean
}

/** Each plate at its best offset in turn, and those left with a poor one or none. */
function placeInOrder(plates: ToPlace[], opts: Around) {
  const [w, h] = opts.view
  const out = new Map<string, Offset>()
  const poor = new Set<string>()
  const taken: Box[] = [...opts.panels]
  const leaders: Segment[] = []
  const marks = (own: Point) =>
    opts.points.filter((p) => p.id !== own.id).map((p): Box => around(p, 9))
  const inView = (b: Box) => b[0] >= 8 && b[1] >= 8 && b[2] <= w - 8 && b[3] <= h - 8
  for (const p of plates) {
    // A point out of view, or under a panel, has nothing to hang a plate from.
    if (p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue
    if (!p.must && hits(around(p, 2), opts.panels)) continue
    // Towards the roomier side first.
    const order: Offset['side'][] = p.x > w / 2 ? ['w', 'e'] : ['e', 'w']
    const tries = (opts.narrow ? [...NEAR, ...BACK] : NEAR).flatMap(([run, dy]) =>
      order.map((side): Offset => ({ side, run, dy })),
    )
    if (p.was) tries.unshift(p.was)
    const others = marks(p)
    const box = (o: Offset) => plateBox(p, o, p.w, p.h)
    const clear = (o: Offset) =>
      inView(box(o)) &&
      !hits(grow(box(o), 4), taken) &&
      !leaders.some((l) => cuts(l, box(o)) || cross(l, leader(p, o))) &&
      !taken.some((b) => !holds(b, p) && cuts(leader(p, o), b))
    // The names a leader may run over are its own town's, whose mark it starts from.
    const legible = (o: Offset) =>
      !hits(box(o), opts.names) &&
      !opts.names.some((n) => !holds(grow(n, 6), p) && cuts(leader(p, o), n))
    const apart = (o: Offset) =>
      !hits(box(o), others) && !others.some((b) => !holds(b, p) && cuts(leader(p, o), b))
    const good = tries.find((o) => clear(o) && apart(o) && legible(o))
    if (!good) poor.add(p.id)
    const at =
      good ??
      tries.find((o) => clear(o) && apart(o)) ??
      (p.must
        ? (tries.find(clear) ?? tries.find((o) => inView(box(o))) ?? tries[0])
        : undefined)
    if (!at) continue
    out.set(p.id, at)
    taken.push(box(at))
    leaders.push(leader(p, at))
  }
  return { out, poor }
}

const around = (p: Point, r: number): Box => [p.x - r, p.y - r, p.x + r, p.y + r]
const grow = (b: Box, by: number): Box => [b[0] - by, b[1] - by, b[2] + by, b[3] + by]
const hits = (b: Box, others: Box[]) =>
  others.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])

type Segment = [x0: number, y0: number, x1: number, y1: number]

/** How far along its elbow stands from the point: an upright leader has none. */
export const along = (o: Offset) => (o.run < 0 ? 0 : o.side === 'e' ? o.run : -o.run)

/** A leader's slanting part, from the point to the elbow. */
const leader = (p: Point, o: Offset): Segment => [p.x, p.y, p.x + along(o), p.y + o.dy]

const holds = (b: Box, p: Point) => p.x >= b[0] && p.x <= b[2] && p.y >= b[1] && p.y <= b[3]

/** Whether two leaders cross. */
function cross([ax, ay, bx, by]: Segment, [cx, cy, dx, dy]: Segment) {
  const turn = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) =>
    Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px))
  return (
    turn(ax, ay, bx, by, cx, cy) !== turn(ax, ay, bx, by, dx, dy) &&
    turn(cx, cy, dx, dy, ax, ay) !== turn(cx, cy, dx, dy, bx, by)
  )
}

/** Whether a leader runs through a box: across either of its diagonals, or ending in it. */
const cuts = (l: Segment, b: Box) =>
  cross(l, [b[0], b[1], b[2], b[3]]) ||
  cross(l, [b[0], b[3], b[2], b[1]]) ||
  holds(b, { id: '', rank: 0, x: l[2], y: l[3] })
