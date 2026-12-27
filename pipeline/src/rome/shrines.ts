/**
 * Where the shrines of the crossroads, the compita, stand in the model of Rome
 * (DESIGN.md §7.7). Every neighbourhood had one: "erected in every street by the
 * inhabitants of the neighbourhood" (Dionysius of Halicarnassus 4.14.3). By 73 CE
 * Rome counted 265 (Pliny, Natural History 3.66), over a city that had long outgrown
 * its wall and after Augustus had set its neighbourhoods in order; how many there were
 * before him nobody says, so their spacing is a guess. The forms are engine shrines.ts's.
 */
type Pt = [number, number]

export const SHRINE = {
  /** An altar against a house's wall, with a painting over it. */
  painted: 0,
  /** The same, with a niche in the wall in place of the painting. */
  niche: 1,
  /** A square altar of travertine standing free, a low wall and a column by it. */
  altar: 2,
  /** A little temple with two columns, on a podium. */
  chapel: 3,
} as const

/**
 * Each shrine: x, y, the bearing it faces, radians clockwise from north, its form and its
 * ground; and the year its marble one is set up, astronomical, if it has one.
 */
export type Shrine = [number, number, number, number, number, number?]
/** No generated shrine stands so near one that has a record of its own, metres. */
export const COMPITUM_APART_M = 70

/**
 * The marble shrines of Augustus' neighbourhoods. In 7 BCE he put the wards under "magistri
 * elected by the inhabitants of the respective neighbourhoods" (Suetonius, Aug. 30). The dated
 * shrines begin with one refurbished in marble in 10 BCE and run on through 5 BCE and about 2
 * CE (Digital Augustan Rome, Compitum: S. Martino ai Monti; Compitum Acili; Compitum: Vicus
 * Aesc(u)leti). So each generated one, by chance, is made anew in marble in one of the years
 * 7 BCE – 3 CE, or is left as it was. Which, and what share, are guesses.
 */
const RENEWED = { free: 0.8, wall: 0.4, years: [-6, 3] }
export function renewed(shrines: Shrine[], rand: () => number): Shrine[] {
  const [y0, y1] = RENEWED.years
  return shrines.map((s) => {
    const [roll, when] = [rand(), rand()]
    const share =
      s[3] === SHRINE.altar || s[3] === SHRINE.chapel ? RENEWED.free : RENEWED.wall
    if (roll >= share) return s
    // Most in the first years, fewer after.
    return [s[0], s[1], s[2], s[3], s[4], y0 + Math.floor(when * when * (y1 - y0 + 1))]
  })
}

/** The closest two shrines stand, metres: about one to a neighbourhood. */
const APART_M = 125
/** How far down a lane from the main street's edge an altar may stand, metres. */
const DOWN_LANE_M = [1.6, 16]
/** Half the wall an altar and its painting take, and the least that wall is high, metres. */
const WALL_HALF_M = 1.25
const WALL_HIGH_M = 3.4
/** How far from the crossing's middle a shrine standing free may be, metres. */
const FREE_REACH_M = 12
/**
 * No shrine blocks a way. One standing free keeps wholly off the main streets'
 * carriageway and off the lanes (half as wide as `LANE_HALF_M` at most), and this far
 * from any front with a shop or door in it; an altar against a wall leaves this much
 * of its lane clear before it, room for a cart, metres.
 */
const LANE_HALF_M = 2.2
const OFF_FRONT_M = 2.6
const PASSAGE_M = 2.4
/** How far an altar against a wall stands out from it, metres. */
const OUT_M = 0.8
/** Half the ground, across and along, that each free form takes, metres. */
const FREE_HALF: Record<number, Pt> = {
  [SHRINE.altar]: [1.3, 1.3],
  [SHRINE.chapel]: [1.35, 2.1],
}
/** Of the crossings with room, the share with a shrine standing free; and of those, with a chapel. */
const FREE = 0.5
const CHAPELS = 0.45
/** Of the altars against a wall, the share with a niche. */
const NICHES = 0.25

export interface Wall {
  a: Pt
  b: Pt
  h: number
  /** Whether shops or a door open in it. */
  opens?: boolean
}

/**
 * Lays them where a lane comes into a main street. Most stand a few steps down the
 * lane against the side of the corner building, as Pompeii's do; a few stand free
 * on the open ground beside a crossing, clear of the street. `known` are the crossings where a
 * shrine older than Augustus is recorded, given theirs first: the nearest crossing
 * within `KNOWN_REACH_M`. `wallsNear` gives the walls about a point that no shop or
 * door opens in; `open` says whether a point is open street, and `at` its height.
 */
export function layShrines(
  mains: { pts: Pt[]; half: number }[],
  lanes: Pt[][],
  known: { at: Pt; form: number }[],
  open: (p: Pt) => boolean,
  wallsNear: (p: Pt) => Wall[],
  at: (p: Pt) => number,
  keepOff: Pt[],
  rand: () => number,
): Shrine[] {
  // Asked of the same ground many times over, so remembered to the half metre.
  const asked = new Map<number, boolean>()
  const clear = (p: Pt) => {
    const [i, j] = [Math.round(p[0] * 2), Math.round(p[1] * 2)]
    const k = i * 1e6 + j
    let v = asked.get(k)
    if (v === undefined) asked.set(k, (v = open([i / 2, j / 2])))
    return v
  }
  const crossings: { at: Pt; along: Pt; into: Pt; half: number; lane: Pt[] }[] = []
  for (const l of lanes)
    for (const lane of [l, [...l].reverse()]) {
      const end = lane[0]
      for (const { pts, half } of mains) {
        const i = pts.findIndex(
          (a, k) => k + 1 < pts.length && toSegment(end, a, pts[k + 1]) < half + 2,
        )
        if (i < 0 || lane.length < 2) continue
        const along = unit(pts[i], pts[i + 1])
        crossings.push({ at: end, along, into: unit(end, lane[1]), half, lane })
        break
      }
    }
  const out: Shrine[] = []
  const round = (v: number) => Math.round(v * 100) / 100
  const put = (p: Pt, face: Pt, form: number) =>
    out.push([
      round(p[0]),
      round(p[1]),
      Math.round(Math.atan2(face[0], face[1]) * 1000) / 1000,
      form,
      round(at(p)),
    ])
  const free = (p: Pt) =>
    out.every((s) => Math.hypot(s[0] - p[0], s[1] - p[1]) >= APART_M) &&
    keepOff.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) >= 3)

  /** Whether a point is off every street and lane. */
  const lines = [
    ...mains.map((m) => ({ pts: m.pts, half: m.half })),
    ...lanes.map((pts) => ({ pts, half: LANE_HALF_M })),
  ]
  const cells = new Map<string, [Pt, Pt, number][]>()
  for (const { pts, half } of lines)
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]]
      const [x0, x1] = [Math.min(a[0], b[0]) - half, Math.max(a[0], b[0]) + half]
      const [y0, y1] = [Math.min(a[1], b[1]) - half, Math.max(a[1], b[1]) + half]
      for (let x = Math.floor(x0 / 20); x <= Math.floor(x1 / 20); x++)
        for (let y = Math.floor(y0 / 20); y <= Math.floor(y1 / 20); y++) {
          const k = `${x},${y}`
          if (!cells.has(k)) cells.set(k, [])
          cells.get(k)!.push([a, b, half])
        }
    }
  const offStreets = (p: Pt) =>
    (cells.get(`${Math.floor(p[0] / 20)},${Math.floor(p[1] / 20)}`) ?? []).every(
      ([a, b, half]) => toSegment(p, a, b) >= half,
    )
  const offFronts = (p: Pt, fronts: Wall[]) =>
    fronts.every((w) => toSegment(p, w.a, w.b) >= OFF_FRONT_M)

  /** Whether nothing stands between a crossing and a point: a shrine is in the open by it, not in a yard behind. */
  const inSight = (a: Pt, b: Pt) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))
    for (let k = 0; k <= n; k++)
      if (!clear([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]))
        return false
    return true
  }

  /** An altar against a wall, a few steps down the lane. */
  const onWall = (c: (typeof crossings)[number]) => {
    const sides = rand() < 0.5 ? [1, -1] : [-1, 1]
    for (let t = c.half + DOWN_LANE_M[0]; t <= c.half + DOWN_LANE_M[1]; t += 0.5) {
      const p: Pt = [c.at[0] + c.into[0] * t, c.at[1] + c.into[1] * t]
      if (!clear(p)) continue
      for (const s of sides) {
        const d: Pt = [-c.into[1] * s, c.into[0] * s]
        const hit = strike(p, d, wallsNear(p), 4.6)
        if (!hit) continue
        const foot: Pt = [hit.at[0] + hit.face[0] * 0.02, hit.at[1] + hit.face[1] * 0.02]
        if (!free(foot)) continue
        const across = [-0.6, 0, 0.6].every((u) => {
          for (let k = OUT_M; k <= OUT_M + PASSAGE_M; k += 0.3) {
            const [x, y] = hit.face
            if (!clear([foot[0] + x * k - y * u, foot[1] + y * k + x * u])) return false
          }
          return true
        })
        if (!across) continue
        put(foot, hit.face, rand() < NICHES ? SHRINE.niche : SHRINE.painted)
        return true
      }
    }
    return false
  }
  /** One standing free on the open ground of the crossing, facing the most of it, with room to pass. */
  const standing = (c: (typeof crossings)[number], form: number) => {
    const [hu, hv] = FREE_HALF[form]
    let best: { p: Pt; f: Pt; room: number } | null = null
    const fronts = wallsNear(c.at).filter((w) => w.opens)
    for (let du = -FREE_REACH_M; du <= FREE_REACH_M; du += 1)
      for (let dv = -FREE_REACH_M; dv <= FREE_REACH_M; dv += 1) {
        const p: Pt = [
          c.at[0] + c.along[0] * du - c.along[1] * dv,
          c.at[1] + c.along[1] * du + c.along[0] * dv,
        ]
        if (!clear(p) || !free(p) || !inSight(c.at, p)) continue
        for (const f of [c.along, [-c.along[0], -c.along[1]], c.into] as Pt[]) {
          const r: Pt = [f[1], -f[0]]
          const on = (u: number, v: number): Pt => [
            p[0] + r[0] * u + f[0] * v,
            p[1] + r[1] * u + f[1] * v,
          ]
          const fits = [-1, 0, 1].every((u) =>
            [-1, -0.5, 0, 0.5, 1].every((v) => clear(on(u * hu, v * hv))),
          )
          if (!fits) continue
          const edge = [-1, 0, 1].flatMap((u) =>
            [-1, -0.5, 0, 0.5, 1].map((v) => on(u * hu, v * hv)),
          )
          if (!edge.every((e) => offStreets(e) && offFronts(e, fronts))) continue
          // Open ground before it, to stand on, and to one side.
          const reach = (u: number, v: number) => {
            let k = 0
            while (k < 9 && clear(on(u * (hu + k), v * (hv + k)))) k += 0.5
            return k
          }
          const pass = Math.max(reach(1, 0), reach(-1, 0))
          const before = reach(0, 1)
          if (pass < 1 || before < 2) continue
          const room = Math.min(pass, 5) + before
          if (!best || room > best.room) best = { p, f, room }
        }
      }
    if (!best) return false
    put(best.p, best.f, form)
    return true
  }

  for (const k of known) {
    const near = [...crossings]
      .map((c) => ({ c, d: Math.hypot(c.at[0] - k.at[0], c.at[1] - k.at[1]) }))
      .filter((x) => x.d < KNOWN_REACH_M)
      .sort((a, b) => a.d - b.d)
    if (!near.some(({ c }) => standing(c, k.form))) near.some(({ c }) => onWall(c))
  }
  // In a shuffled order, so that they do not keep to the order the lanes were laid in.
  for (let i = crossings.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[crossings[i], crossings[j]] = [crossings[j], crossings[i]]
  }
  for (const c of crossings) {
    if (!free(c.at)) continue
    const form = rand() < CHAPELS ? SHRINE.chapel : SHRINE.altar
    if (rand() < FREE && standing(c, form)) continue
    onWall(c)
  }
  return out
}

/** How far from its find a recorded shrine's crossing may lie, metres: the streets are generated. */
const KNOWN_REACH_M = 60

/** Where a line from `p` towards `d` first meets a wall it can lean on, and the way that wall faces. */
function strike(p: Pt, d: Pt, walls: Wall[], reach: number) {
  let hit: { at: Pt; face: Pt; wall: Wall; t: number; s: number; L: number } | null = null
  for (const wall of walls) {
    const { a, b } = wall
    const e: Pt = [b[0] - a[0], b[1] - a[1]]
    const L = Math.hypot(e[0], e[1])
    const det = d[0] * e[1] - d[1] * e[0]
    if (Math.abs(det) < 1e-6) continue
    const t = ((a[0] - p[0]) * e[1] - (a[1] - p[1]) * e[0]) / det
    const s = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / det
    if (t < 0.9 || t > reach || s < 0 || s > 1 || (hit && t >= hit.t)) continue
    // A lot's corners run anticlockwise, so its walls face to the right of the way they run.
    hit = {
      at: [p[0] + d[0] * t, p[1] + d[1] * t],
      face: [e[1] / L, -e[0] / L],
      wall,
      t,
      s: s * L,
      L,
    }
  }
  if (!hit || hit.wall.h < WALL_HIGH_M) return null
  if (hit.s < WALL_HALF_M || hit.L - hit.s < WALL_HALF_M) return null
  return hit.face[0] * d[0] + hit.face[1] * d[1] < -0.8 ? hit : null
}

function unit(a: Pt, b: Pt): Pt {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
}

function toSegment(p: Pt, a: Pt, b: Pt) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
  )
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1])
}
