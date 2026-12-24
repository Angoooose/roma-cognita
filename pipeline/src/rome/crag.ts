/**
 * Sculpted ground: rock faces and the turf over them, in finer detail than the terrain
 * can carry (its mesh over Rome turns no quicker than every 5 m or so). A design that
 * stands against a cliff, or is cut into one, describes it as a line along the rock's
 * foot (`crag`, designs.ts); the pipeline shapes a patch of ground along the line, lowers
 * the terrain under it, and sinks the patch's rim into the terrain round it, so the two
 * meet without a seam. The engine draws it as rock where it is steep and turf where it is
 * not (engine crag.ts).
 *
 * Where a hill stood and how high its rock was come from the design, which says what is
 * known of them; the ledges, the breaks and the scrub are illustrative.
 */

export type Pt = [number, number]

export interface Crag {
  /**
   * The foot of the rock, in the building's own axes: across, along, and how high the rock
   * stands there, metres over the building's level. The hill is on the building's side
   * away from its front; the line runs from one end of the rock to the other, and at a
   * height of 0 the rock has given way to an even slope.
   */
  foot: [number, number, number][]
  /**
   * A front built against the rock, whose own wall is drawn in its place: from and to
   * across, and the line of its face. The turf comes over its top.
   */
  front?: [number, number, number]
}

/** A patch of ground: rows of heights along the building's axes, in centimetres, null where there is none. */
export interface Patch {
  id: string
  centre: Pt
  bearing: number
  /** The first point, across and along, and the distance between points, metres. */
  from: Pt
  step: number
  across: number
  heights: (number | null)[]
  /** The years it stands, astronomical, where it does not always (`uncut`). */
  years?: [number, number]
}

export interface Site {
  id: string
  centre: Pt
  bearing: number
  base: number
  crag: Crag
}

/** Metres: between a patch's points; how far it runs out from the foot, and in; and its rim, sunk into the terrain. */
const STEP = 0.7
const OUT = 3.4
const IN = 18
const RIM = 2
const RIM_DROP = 1
/** How far behind the foot the terrain stays down at the foot's level, and by where it has come up under the patch. */
const HOLD: Pt = [7, 13]
/** How far under the patch the terrain is kept, metres. */
const UNDER = 0.8
/** How many ledges a rock face breaks into, and how much of its height they take. */
const LEDGES = 3
const LEDGED = 0.62

const clamp = (t: number) => Math.min(1, Math.max(0, t))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

const hash = (i: number, j: number, seed: number) => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(seed, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** Value noise, −1…1, over cells a unit across. */
export function noise(x: number, y: number, seed: number) {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [u, v] = [smooth(0, 1, x - i), smooth(0, 1, y - j)]
  const row = (k: number) => lerp(hash(i, k, seed), hash(i + 1, k, seed), u)
  return lerp(row(j), row(j + 1), v) * 2 - 1
}

/** The larger of two heights, rounded over where they are within `k`. */
const over = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.max(a, b) + (h * h * k) / 4
}

/** The building's axes as the plane's: a point across and along. */
export const onPlane = ({ centre, bearing }: { centre: Pt; bearing: number }) => {
  const [s, c] = [Math.sin(bearing), Math.cos(bearing)]
  return ([u, v]: Pt): Pt => [centre[0] + c * u + s * v, centre[1] - s * u + c * v]
}
const offPlane = ({ centre, bearing }: { centre: Pt; bearing: number }) => {
  const [s, c] = [Math.sin(bearing), Math.cos(bearing)]
  return ([x, y]: Pt): Pt => {
    const [dx, dy] = [x - centre[0], y - centre[1]]
    return [dx * c - dy * s, dx * s + dy * c]
  }
}

/** Where a point lies by the rock's foot: how far behind it (negative in front), and the rock's height at the nearest point. */
export function byFoot({ foot }: Crag, [u, v]: Pt) {
  let best = { d: Infinity, h: 0 }
  for (let i = 0; i + 1 < foot.length; i++) {
    const [a, b] = [foot[i], foot[i + 1]]
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const t = clamp(((u - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy))
    const d = Math.hypot(u - a[0] - dx * t, v - a[1] - dy * t)
    if (d < best.d) best = { d, h: lerp(a[2], b[2], t) }
  }
  // Behind: within the line closed far to the back.
  const back = Math.min(...foot.map((p) => p[1])) - 1000
  const ring: Pt[] = [
    ...foot.map(([x, y]): Pt => [x, y]),
    [foot[foot.length - 1][0], back],
    [foot[0][0], back],
  ]
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[xi, yi], [xj, yj]] = [ring[i], ring[j]]
    if (yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) inside = !inside
  }
  return { d: inside ? best.d : -best.d, h: best.h }
}

/** How far a point behind the foot is from where the patch ends: straight back from the line's two ends. */
const fromEnds = ({ foot }: Crag, [u, v]: Pt) =>
  Math.min(
    ...[foot[0], foot[foot.length - 1]].map((e) =>
      Math.hypot(u - e[0], Math.max(0, v - e[1])),
    ),
  )

/** Every point of a grid of `step` over a crag's reach. */
function gridOf({ foot }: Crag) {
  const us = foot.map((p) => p[0])
  const vs = foot.map((p) => p[1])
  const from: Pt = [Math.min(...us) - IN, Math.min(...vs) - IN]
  const across = Math.ceil((Math.max(...us) + IN - from[0]) / STEP) + 1
  const along = Math.ceil((Math.max(...vs) + OUT - from[1]) / STEP) + 1
  return { from, across, along }
}

/** 1 if the hill is to the left of the foot as it is drawn, or -1. */
function hillSide({ foot }: Crag) {
  const back = Math.min(...foot.map((p) => p[1])) - 1000
  const ring = [...foot, [foot[foot.length - 1][0], back], [foot[0][0], back]]
  const turn = ring.reduce((sum, a, i) => {
    const b = ring[(i + 1) % ring.length]
    return sum + a[0] * b[1] - b[0] * a[1]
  }, 0)
  return turn > 0 ? 1 : -1
}

/**
 * The ground a crag takes, as rings on the plane, one for each part of its line. A part
 * shorter than its neighbours' overlap has none: it may face along the line, not out of it.
 */
export function cragRings(site: Pick<Site, 'centre' | 'bearing' | 'crag'>): Pt[][] {
  const to = onPlane(site)
  const { foot } = site.crag
  const s = hillSide(site.crag)
  return foot.slice(1).flatMap((b, i) => {
    const a = foot[i]
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (L < 2) return []
    const [x, y] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
    const p = (q: number[], t: number, n: number) =>
      to([q[0] + x * t - y * s * n, q[1] + y * t + x * s * n])
    return [[p(a, -2, -OUT), p(b, 2, -OUT), p(b, 2, IN), p(a, -2, IN)]]
  })
}

/**
 * Shapes a crag's patch and lowers the terrain under it. `hill` is the terrain's height at
 * a plane point as it stands behind the rock, `floor` before any hill was raised there.
 */
export function sculpt(
  site: Site,
  hill: (x: number, y: number) => number,
  floor: (x: number, y: number) => number,
) {
  const { crag, base } = site
  const to = onPlane(site)
  const from = offPlane(site)
  const front = crag.front
  /** How much a point is behind the built front: there the rock's edge is the wall's, cut straight. */
  const cutAt = (u: number) =>
    front ? 1 - smooth(-1.5, 0.5, Math.max(front[0] - u, u - front[1])) : 0
  /** How near a point is to the built front: the rock was dressed back sheer to take it. */
  const byFront = (u: number) =>
    front ? 1 - smooth(0.5, 4.5, Math.max(front[0] - u, u - front[1])) : 0
  const height = (u: number, v: number) => {
    const [x, y] = to([u, v])
    const cut = cutAt(u)
    const dressed = byFront(u)
    // The rock's line wanders, in bays and in blocks.
    const rough = (1 - cut) * (1 - dressed * 0.7)
    const du = (noise(u / 6, v / 6, 1) * 1.1 + noise(u / 2.1, v / 2.1, 2) * 0.8) * rough
    const dv = (noise(u / 6, v / 6, 3) * 1.1 + noise(u / 2.1, v / 2.1, 4) * 0.8) * rough
    const { d, h } = byFoot(crag, [u + du, v + dv])
    const plain = hill(x, y)
    const low = lerp(floor(x, y), base, cut)
    // From foot to brow over a few metres, the higher the rock the further.
    const slant = 0.7 + h * 0.3 + noise(u / 5, v / 5, 5) * 0.8
    const run = lerp(lerp(slant, 0.8, dressed), 0.5, cut)
    const t = clamp(d / run)
    const steps = t * LEDGES + noise(u / 7, v / 7, 6) * 0.35 * rough
    const ledge =
      (Math.floor(steps) + smooth(0.35, 0.95, steps - Math.floor(steps))) / LEDGES
    const face = t >= 1 ? 1 : lerp(t, clamp(ledge), LEDGED * rough)
    // Over the brow the turf climbs on into the hill, hummocky.
    const turf =
      Math.max(0, d - run) * 0.1 * clamp(h / 3) +
      (noise(u / 4.5, v / 4.5, 7) * 0.3 + noise(u / 1.7, v / 1.7, 8) * 0.1) *
        smooth(0, 3, d) *
        clamp(h / 3) *
        // Level where it comes to a built front's top.
        lerp(1, smooth(2, 5, d), cut)
    // With no hill behind it to climb into, the rock falls away again by the patch's rim.
    const rock = low + (h + turf) * face * (1 - smooth(8, IN - RIM - 1, d))
    // Earth and stones fallen to the foot.
    const fallen =
      clamp(h / 5) *
      rough *
      0.7 *
      Math.exp(Math.min(0, d) / 1.1) *
      (0.6 + noise(u / 2.4, v / 2.4, 9) * 0.6)
    const z =
      d > -OUT
        ? over(plain + (d <= 0 ? fallen : 0), rock, h > 0.5 ? lerp(1, 0.01, cut) : 0.01)
        : plain
    return { z, d: byFoot(crag, [u, v]).d, h, plain, low }
  }

  const { from: start, across, along } = gridOf(crag)
  const heights: (number | null)[] = []
  for (let j = 0; j < along; j++)
    for (let i = 0; i < across; i++) {
      const [u, v] = [start[0] + i * STEP, start[1] + j * STEP]
      const p = height(u, v)
      // Within a built front: the ground before it runs in under its wall, and the rock
      // starts again behind it.
      const within = front && u > front[0] + 0.5 && u < front[1] - 0.5 && v < front[2]
      const underWall = within && v > front[2] - STEP
      if (p.d > IN || p.d < -OUT || (within && !underWall && v > front[2] - STEP * 2.5)) {
        heights.push(null)
        continue
      }
      if (underWall) {
        heights.push(Math.round(Math.min(p.plain, base) * 100))
        continue
      }
      const rim = Math.max(
        smooth(IN - RIM, IN - STEP, p.d),
        smooth(OUT - RIM, OUT - STEP, -p.d),
        p.d > 0 ? 1 - smooth(STEP * 1.5, RIM + STEP, fromEnds(crag, [u, v])) : 0,
      )
      heights.push(Math.round((p.z - rim * RIM_DROP) * 100))
    }
  const patch: Patch = {
    id: site.id,
    centre: site.centre,
    bearing: site.bearing,
    from: start,
    step: STEP,
    across,
    heights,
  }
  return {
    patch,
    /** The terrain's height at a point under the patch, or null clear of it. */
    under: (x: number, y: number) => {
      const p = height(...from([x, y]))
      if (p.d < -1 || p.d > IN) return null
      const down = Math.min(p.low, p.z) - UNDER * 0.6
      const t = smooth(HOLD[0], HOLD[1], p.d)
      const deep = Math.min(lerp(down, p.z - UNDER, t), p.z - UNDER * 0.5)
      // Coming back up to its own height towards the patch's rim, inside and out.
      const own = Math.max(
        smooth(HOLD[1], IN - RIM, p.d),
        smooth(0, 1, -p.d),
        p.d > 0 ? 1 - smooth(RIM, RIM * 3, fromEnds(crag, from([x, y]))) : 0,
      )
      return Math.min(p.plain, lerp(deep, p.plain, own))
    },
    /** The patch's own height at a point across and along. */
    height: (u: number, v: number) => height(u, v).z,
    to,
  }
}

/**
 * The rock as it stood where a front was later built against it, until the year before
 * `from`: over the front's own width, and a little past it into the rock either side.
 */
export function uncut(
  site: Site,
  from: number,
  hill: (x: number, y: number) => number,
  floor: (x: number, y: number) => number,
): Patch {
  const [a, b, face] = site.crag.front!
  const [u0, u1] = [a - STEP * 2, b + STEP * 2]
  // Its foot run straight across, from the rock on one side to the rock on the other.
  const foot = site.crag.foot.filter(([u]) => u < a - 0.2 || u > b + 0.2)
  const { patch } = sculpt({ ...site, crag: { foot } }, hill, floor)
  const cell = (at: number, k: 0 | 1) => (at - patch.from[k]) / STEP
  const [i0, i1] = [Math.ceil(cell(u0, 0)), Math.floor(cell(u1, 0))]
  const [j0, j1] = [
    Math.ceil(cell(face - STEP * 4, 1)),
    Math.floor(cell(face + STEP * 3, 1)),
  ]
  const across = i1 - i0 + 1
  const heights = Array.from({ length: across * (j1 - j0 + 1) }, (_, k) => {
    const [i, j] = [i0 + (k % across), j0 + Math.floor(k / across)]
    return patch.heights[j * patch.across + i] ?? null
  })
  return {
    ...patch,
    from: [patch.from[0] + i0 * STEP, patch.from[1] + j0 * STEP],
    across,
    heights,
    years: [-100000, from - 1],
  }
}

/** Bushes on a patch: on its ledges and along its brow, few on the open turf. Across, along and radius. */
export function scrubOn(site: Site, height: (u: number, v: number) => number) {
  const { foot, front } = site.crag
  const out: [number, number, number][] = []
  const s = hillSide(site.crag)
  let n = 0
  for (let i = 0; i + 1 < foot.length; i++) {
    const [a, b] = [foot[i], foot[i + 1]]
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (let t = 0; t < L; t += 1.6) {
      const k = n++
      const roll = (s: number) => hash(k, s, 41)
      const h = lerp(a[2], b[2], t / L)
      if (roll(1) > 0.42 * clamp(h / 3) + 0.08) continue
      const [x, y] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
      const at = h * 0.3 + 1.4 + roll(2) * roll(3) * 9
      const [u, v] = [a[0] + x * t - y * s * at, a[1] + y * t + x * s * at]
      // A short part of the line may face along it, and out over the foot.
      if (byFoot(site.crag, [u, v]).d < 0.5) continue
      if (front && u > front[0] && u < front[1] && v > front[2] - 2.4) continue
      // Not where it is too steep to root.
      const e = 0.8
      const steep =
        Math.hypot(
          height(u + e, v) - height(u - e, v),
          height(u, v + e) - height(u, v - e),
        ) /
        (2 * e)
      if (steep > 1.3) continue
      out.push([u, v, 0.45 + roll(4) ** 2 * 0.75])
    }
  }
  return out
}
