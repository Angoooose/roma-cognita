/**
 * The aqueducts of Rome in the window (DESIGN.md §7.7), laid out for the model:
 * each course a line of points with the level of its channel, cut into runs of
 * arcade (piers and arches) where the channel stands high over the ground, solid
 * wall where it is lower, and shafts over the stretches underground.
 */
import { projection } from '@roma-cognita/world'

type Pt = [number, number]

/** An arcade's proportions, metres. */
export interface ArcadeSize {
  span: number
  pier: number
  width: number
  band: number
}

export interface Course {
  id: string
  /**
   * Its channels, bottom to top: each an aqueduct record and the channel's height,
   * and the year it was first carried here (astronomical) if later than its record's.
   */
  channels: { id: string; h: number; from?: number }[]
  size: ArcadeSize
  /**
   * lon/lat, the level of the underside of the lowest channel (metres a.s.l.; NaN to
   * interpolate between its neighbours by distance), and the evidence for the point.
   */
  /** Bays another arch took the place of: the bay with its middle here, and the last year it stood. */
  replaced?: { at: Pt; half: number; until: number }[]
  pts: { at: Pt; level: number; what: string; across?: boolean }[]
  /**
   * Drawn by the engine's virgo.ts, its works year by year and a tank at its end; and laid
   * out round what passes under it (`Crossing`), its masonry running back into the hill it
   * comes out of until the ground covers it.
   */
  staged?: boolean
}

/** A road or a stream that may pass under a course's arches: its line, and how wide it needs. */
export interface Crossing {
  pts: Pt[]
  wide: number
}

/**
 * Shafts down to an underground channel, one every two actus, 240 feet: 71 m
 * ("putei ... uti inter binos sint actus", Vitruvius 8.6.3). The Augustan boundary
 * stones along the aqueducts stand at the same interval (Ashby 1935, p. 128).
 */
const SHAFT_M = 71
/** Below this clearance, metres, a channel runs underground; above it, on a solid wall until there is room for arches. */
const CLEAR = { wall: 1 }

/**
 * The Marcia's arcade, as Ashby measured its Republican work (1935, pp. 131–139):
 * arches of about 5.4 m between piers about 2.4 m wide (7.5 m centre to centre at
 * Le Vignaccie, p. 133; piers of 2.70 m, p. 134, narrowing to 1.60 m, p. 139), piers
 * 3.25 m long across the line, voussoirs 0.65 m deep and a string-course under the
 * channel (p. 139).
 */
const MARCIA_ARCADE: ArcadeSize = { span: 5.4, pier: 2.4, width: 3.25, band: 1.3 }

/**
 * The Virgo's, as Ashby gives the arches found in the Palazzo Sciarra: "The span of each arch
 * was 3·15 m. and the total width of the aqueduct was 3·60 m.", and two piers by the Via delle
 * Vergini "2·50 m. wide" (1935, pp. 176–177). The fifteen Augustan ones under the Rinascente
 * span about 3 m too (Amadasi 2022, p. 190). The masonry over the crown is a guess.
 */
const VIRGO_ARCADE: ArcadeSize = {
  span: 3.15,
  pier: 2.5,
  width: 3.6,
  band: 1.1,
}

/**
 * The widest an arch over a crossing is opened, metres; and the least left between one and a
 * bend for an arch of its own, as a share of a bay.
 */
const OPEN = { most: 8.5, left: 0.7 }
/** How far under the ground the head of a staged course's masonry goes before it stops being drawn. */
const COVERED_M = 0.3

/**
 * The channel floor stands this far above the underside of the conduit: its bed of
 * masonry. Ashby's levels are of the floor.
 */
const BED_M = 0.3

/**
 * The courses drawn. Of those before the Virgo only the Marcia's stood above ground near Rome: the Appia and
 * the Anio Vetus ran underground all the way into the city (Frontinus 1.5, 1.6; the
 * Appia's "sixty paces" of arches near the Porta Capena Ashby thinks a mistake,
 * p. 53), so they are not drawn.
 *
 * The Marcia came out of the ground at Capannelle, rose from its substructures onto
 * its arcade, and came in past Roma Vecchia, Tor Fiscale and Porta
 * Furba, along the line of the Via del Mandrione to just outside the (later) Porta
 * Maggiore, north along the line of the (later) Aurelian wall to the Porta
 * Tiburtina, and north-west along the Via Marsala, before going underground to
 * pass under the agger at the Porta Viminalis (Ashby pp. 134–148; Platner & Ashby,
 * Aqua Marcia). From 33 BCE the Tepula and the Julia rode on it, "Julia topmost;
 * next below is Tepula; then Marcia" (Frontinus 1.19); where the Tepula ran before
 * then is not known (Platner & Ashby, Aqua Tepula), so it is not drawn before.
 *
 * Its line between the remains follows OpenStreetMap's reconstruction of the route
 * (relation 17803357, way 1299078816, tagged "approximate"), and the levels are
 * Ashby's surveyed levels of the Marcia's channel floor, interpolated between.
 */
export const COURSES: Course[] = [
  {
    id: 'aqua-marcia',
    channels: [
      // The Marcia's conduit, 1.35–1.65 m high inside (Ashby pp. 131, 139), with its
      // floor and walls; the Tepula's 1.17 m (p. 131), the Julia's 1.60 m (p. 147).
      { id: 'aqua-marcia', h: 1.8 },
      { id: 'aqua-tepula', h: 1.5, from: -32 },
      { id: 'aqua-iulia', h: 1.8 },
    ],
    size: MARCIA_ARCADE,
    // Augustus's arch of 5 BCE took the place of the bay over the Via Tiburtina.
    replaced: [{ at: [12.51029, 41.89742], half: 5, until: -5 }],
    pts: [
      // Capannelle, by the seventh milestone of the Via Latina: from here "528 paces on
      // substructures, and the remaining 6,472 paces on arches" (Frontinus 1.7). The
      // channel comes up out of the ground here onto its substructures (Ashby p. 129).
      {
        at: [12.57291, 41.83344],
        level: 67.73 - BED_M,
        what: 'Capannelle, where it comes out of the ground; level 67.73 m (Ashby p. 130); OSM route',
      },
      { at: [12.57248, 41.83481], level: NaN, what: 'OSM route' },
      { at: [12.57145, 41.83804], level: NaN, what: 'OSM route' },
      {
        at: [12.56746, 41.84316],
        level: NaN,
        what: 'OSM route, by Casale Roma Vecchia, where ten original arches survive (Ashby p. 131)',
      },
      { at: [12.55918, 41.85042], level: NaN, what: 'OSM route' },
      { at: [12.55703, 41.85233], level: NaN, what: 'OSM route' },
      { at: [12.55497, 41.85422], level: NaN, what: 'OSM route' },
      { at: [12.55085, 41.85435], level: NaN, what: 'OSM route, Le Vignaccie' },
      { at: [12.54604, 41.85441], level: NaN, what: 'OSM route' },
      {
        at: [12.54394, 41.85614],
        level: NaN,
        what: 'OSM route, the neck of land to Tor Fiscale (Ashby p. 134)',
      },
      { at: [12.54347, 41.85889], level: NaN, what: 'OSM route' },
      {
        at: [12.54137, 41.86221],
        level: 62.1 - BED_M,
        what: 'Tor Fiscale; level 62.10 m (Ashby p. 136 n. 1); OSM route',
      },
      { at: [12.53939, 41.86911], level: NaN, what: 'OSM route' },
      {
        at: [12.539, 41.87122],
        level: NaN,
        what: 'the Marcia at Porta Furba (OSM way 113758266, surveyed remains)',
      },
      {
        at: [12.53531, 41.87282],
        level: NaN,
        what: 'OSM route, the line of the Via del Mandrione',
      },
      {
        at: [12.5304, 41.88308],
        level: 59.4 - BED_M,
        what: 'the Mandrione; level 59.40 m (Ashby p. 139); OSM route',
      },
      { at: [12.52843, 41.88503], level: NaN, what: 'OSM route' },
      { at: [12.52722, 41.88552], level: NaN, what: 'the end of the OSM route' },
      {
        at: [12.516, 41.8912],
        level: 55.77 - BED_M,
        what: "just outside the Porta Maggiore, the pier carrying all three channels in Aurelian's wall; level 55.77 m (Ashby p. 141)",
      },
      // Turned here to cross the road squarely, which "resulted in a pronounced kink in the
      // course" (Digital Augustan Rome, Porta Tiburtina, Augustan Arch).
      {
        at: [12.510288, 41.897367],
        level: NaN,
        across: true,
        what: "the south pier of Augustus's arch over the Via Tiburtina",
      },
      {
        at: [12.510292, 41.897473],
        level: 54.146 - BED_M,
        what: 'the Porta Tiburtina (OSM way 345548487), carrying the three channels; level 54.146 m (Ashby p. 147)',
      },
      {
        at: [12.50855, 41.89848],
        level: NaN,
        what: 'the Via Marsala (OSM way 108327352), its piers (Ashby p. 146)',
      },
      { at: [12.50709, 41.89938], level: NaN, what: 'the Via Marsala' },
      {
        at: [12.50443, 41.90109],
        level: 52.57 - BED_M,
        what: 'the Via Marsala at the Via Castro Pretorio; level 52.57 m (Ashby p. 147)',
      },
      {
        at: [12.5017, 41.9027],
        level: 51.5 - BED_M,
        what: 'under the agger at the Porta Viminalis (Ashby p. 147): underground; level assumed, falling at the same rate',
      },
    ],
  },
  /**
   * The Virgo's arches in the city: "The arches of Virgo begin under the Lucullan Gardens,
   * and end on the Campus Martius in front of the Voting Porticoes" (Frontinus 1.22), 700
   * paces of them. Its line is Ashby's, from find to find (1935, pp. 175–182). No level of
   * its channel in the city is published in what was read, so the levels are worked out: the
   * piers under the Rinascente "about 4 m" high (Amadasi 2022, p. 190) and the arches on
   * them put the channel some 6.5 m over the ground, which is capped here at the levels
   * found (ground.ts), and it must stay under the springs' 24 m (Ashby p. 51). Its fall is a
   * guess, as gentle as that leaves. The arches found are taken as Agrippa's in form,
   * though Claudius rebuilt some of them in 46 CE.
   */
  {
    id: 'aqua-virgo',
    staged: true,
    // Its side walls stand "over two metres" in places, the vault springing at 1.65 m
    // (Amadasi 2022, p. 191).
    channels: [{ id: 'aqua-virgo', h: 2.2 }],
    size: VIRGO_ARCADE,
    pts: [
      {
        at: [12.4851, 41.9036],
        level: 23.1,
        what: '"about half-way to Via Due Macelli" from the Via di S. Giuseppe, where the arches began (p. 175); level worked out',
      },
      {
        at: [12.4838, 41.9025],
        level: NaN,
        what: 'the arch in the court of Via del Nazareno 14 (p. 175)',
      },
      {
        at: [12.48375, 41.9021],
        level: NaN,
        what: 'the corner of the Via della Stamperia and the Via del Tritone (p. 176)',
      },
      {
        at: [12.4832, 41.9014],
        level: NaN,
        what: 'the Palazzo Poli, in Piazza Poli (p. 176)',
      },
      { at: [12.4832, 41.9008], level: NaN, what: 'by the Fontana di Trevi (p. 176)' },
      {
        at: [12.4829, 41.9005],
        level: NaN,
        what: 'over the Via delle Muratte, where it turned (p. 176)',
      },
      { at: [12.4823, 41.9], level: NaN, what: 'west of the Via delle Vergini (p. 176)' },
      { at: [12.48198, 41.8998], level: NaN, what: 'the Galleria Sciarra (p. 176)' },
      {
        at: [12.4814, 41.8995],
        level: NaN,
        what: 'the court of the Palazzo Sciarra (p. 177)',
      },
      {
        at: [12.48118, 41.89942],
        level: NaN,
        across: true,
        what: 'over the Via Lata by one wide arch, "probably … from the first" (p. 177)',
      },
      { at: [12.48105, 41.89938], level: NaN, what: "the Via Lata's west side" },
      {
        at: [12.4803, 41.89926],
        level: NaN,
        what: 'the Via di Caravita, east of S. Ignazio (p. 180)',
      },
      {
        at: [12.47907, 41.89918],
        level: 22.6,
        what: 'before S. Macuto, where the last arches were found (p. 181); level worked out',
      },
    ],
  },
]

export interface Run {
  kind: 'arcade' | 'wall' | 'shafts'
  /** x, y, ground, the underside of the lowest channel. */
  pts: number[][]
}

/**
 * Where piers stand along a straight stretch of `L` metres from `a` to `b`, metres along it:
 * about a bay apart, but with an arch as wide as it needs over the middle of each crossing.
 */
function piers(a: Pt, b: Pt, L: number, size: ArcadeSize, crossings: Crossing[]) {
  const bay = size.span + size.pier
  const wide: [number, number][] = []
  for (const x of crossings)
    for (let k = 0; k + 1 < x.pts.length; k++) {
      const [p, q] = [x.pts[k], x.pts[k + 1]]
      const [r, s] = [
        [b[0] - a[0], b[1] - a[1]],
        [q[0] - p[0], q[1] - p[1]],
      ]
      const turn = r[0] * s[1] - r[1] * s[0]
      const l = Math.hypot(s[0], s[1])
      if (!turn || !l) continue
      const t = ((p[0] - a[0]) * s[1] - (p[1] - a[1]) * s[0]) / turn
      const u = ((p[0] - a[0]) * r[1] - (p[1] - a[1]) * r[0]) / turn
      if (t < 0 || t > 1 || u < 0 || u >= 1) continue
      const open = Math.max(size.span, x.wide / Math.max(0.35, Math.abs(turn) / (L * l)))
      const half = Math.min(L, Math.min(OPEN.most, open) + size.pier) / 2
      const mid = Math.max(half, Math.min(L - half, t * L))
      wide.push([mid - half, mid + half])
    }
  wide.sort((p, q) => p[0] - q[0])
  // Two that meet are one arch if it is not too wide, and otherwise the first keeps its own.
  const kept: [number, number][] = []
  for (const w of wide) {
    const last = kept[kept.length - 1]
    if (!last || w[0] >= last[1]) kept.push([...w])
    else if (w[1] - last[0] <= OPEN.most + size.pier) last[1] = Math.max(last[1], w[1])
  }
  const cuts = [0]
  const fill = (to: number) => {
    const from = cuts[cuts.length - 1]
    if (to - from < 0.01) return
    const n = Math.max(1, Math.round((to - from) / bay))
    for (let i = 1; i <= n; i++) cuts.push(from + ((to - from) * i) / n)
  }
  for (const [n, w] of kept.entries()) {
    const from = cuts[cuts.length - 1]
    const next = kept[n + 1]?.[0] ?? L
    // Too little beside it for another arch is taken into it.
    if (w[0] - from >= bay * OPEN.left) fill(w[0])
    cuts.push(next === L && L - w[1] < bay * OPEN.left ? L : w[1])
  }
  fill(L)
  return cuts
}

/**
 * A course laid out: stations a bay apart, grouped into runs by how high the channel stands;
 * a staged one's set round the `crossings` that pass under it.
 */
export function layCourse(
  c: Course,
  at: (x: number, y: number) => number,
  crossings: Crossing[] = [],
): Run[] {
  const plane = c.pts.map((p) => ({
    xy: projection.forward(...p.at) as Pt,
    level: p.level,
    across: p.across,
  }))
  // Levels not given are interpolated by distance along the course.
  const chain = [0]
  for (let k = 1; k < plane.length; k++)
    chain.push(
      chain[k - 1] +
        Math.hypot(
          plane[k].xy[0] - plane[k - 1].xy[0],
          plane[k].xy[1] - plane[k - 1].xy[1],
        ),
    )
  for (let k = 0; k < plane.length; k++) {
    if (!Number.isNaN(plane[k].level)) continue
    let a = k - 1
    while (a > 0 && Number.isNaN(plane[a].level)) a--
    let b = k + 1
    while (b < plane.length - 1 && Number.isNaN(plane[b].level)) b++
    const f = (chain[k] - chain[a]) / (chain[b] - chain[a] || 1)
    plane[k].level = plane[a].level + (plane[b].level - plane[a].level) * f
  }
  const bay = c.size.span + c.size.pier
  const needed = c.size.span / 2 + c.size.band + 1.5
  const head = c.channels.reduce((h, x) => h + x.h + 0.25, 0)
  const under = c.staged ? -head - COVERED_M : CLEAR.wall
  const stations: { xy: Pt; g: number; d: number; kind: Run['kind'] }[] = []
  for (let k = 0; k + 1 < plane.length; k++) {
    const [a, b] = [plane[k], plane[k + 1]]
    const L = Math.hypot(b.xy[0] - a.xy[0], b.xy[1] - a.xy[1])
    // Over a road, one arch as wide as it needs.
    const n = a.across ? 1 : Math.max(1, Math.round(L / bay))
    const stops =
      c.staged && !a.across
        ? piers(a.xy, b.xy, L, c.size, crossings).map((s) => s / L)
        : Array.from({ length: n + 1 }, (_, i) => i / n)
    for (const f of k === 0 ? stops : stops.slice(1)) {
      const xy: Pt = [a.xy[0] + (b.xy[0] - a.xy[0]) * f, a.xy[1] + (b.xy[1] - a.xy[1]) * f]
      const g = at(xy[0], xy[1])
      const d = a.level + (b.level - a.level) * f
      const clear = d - g
      const kind = clear > needed ? 'arcade' : clear > under ? 'wall' : 'shafts'
      stations.push({ xy, g, d, kind })
    }
  }
  // Runs of one kind; neighbouring runs share their end station so the line is unbroken.
  const runs: Run[] = []
  let cur: Run | null = null
  let sinceShaft = SHAFT_M
  for (let i = 0; i < stations.length; i++) {
    const s = stations[i]
    const pt = [s.xy[0], s.xy[1], s.g, s.d]
    if (!cur || cur.kind !== s.kind) {
      if (cur && cur.kind !== 'shafts' && s.kind !== 'shafts') cur.pts.push(pt)
      cur = { kind: s.kind, pts: [] }
      runs.push(cur)
    }
    if (s.kind === 'shafts') {
      sinceShaft += bay
      if (sinceShaft < SHAFT_M) continue
      sinceShaft = 0
    }
    cur.pts.push(pt)
  }
  return runs.filter((r) => r.pts.length > (r.kind === 'shafts' ? 0 : 1))
}
