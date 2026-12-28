/**
 * How far the city was built up, year by year, 133 BCE – 14 CE (DESIGN.md §7.7, "The city
 * growing"; the evidence is in research/city-extent.md): how much of the looser hills
 * lay under a roof, how much of the wall had houses against it, and how far its
 * battlements had gone. The texts and digs give the direction and a few fixed points,
 * never a percentage: every share here is a guess held to them.
 *
 * A share is met and not merely aimed at. What could be built is put in an order and
 * built in it until the year's share is reached (`fillTo`), so the city measured is the
 * city these curves describe, and a house once built stays.
 */
import { projection } from '@roma-cognita/world'
import { AREAS, areaAt } from './areas.ts'

type Pt = [number, number]

/**
 * A share, year by year: [astronomical year, share], held before the first year and after
 * the last, and straight between.
 */
export type Curve = [number, number][]

/** The first year a draw `t` is built under `c`, or null if never: -100000 if from before the window. */
export function builtFrom(c: Curve, t: number): number | null {
  if (t < c[0][1]) return -100000
  for (let k = 1; k < c.length; k++) {
    const [[y0, s0], [y1, s1]] = [c[k - 1], c[k]]
    if (t < s1) return Math.ceil(y0 + ((t - s0) / (s1 - s0)) * (y1 - y0))
  }
  return null
}

/** The share of `c` in a year. */
export function shareIn(c: Curve, year: number) {
  if (year <= c[0][0]) return c[0][1]
  for (let k = 1; k < c.length; k++) {
    const [[y0, s0], [y1, s1]] = [c[k - 1], c[k]]
    if (year <= y1) return s0 + ((s1 - s0) * (year - y0)) / (y1 - y0)
  }
  return c[c.length - 1][1]
}

/**
 * The first year each of `items` is built, so that together they come to the curve's
 * share of `whole`: taken by `key`, least first, each built once the share passes what
 * stands before it. One that is `passing`, gone again within the window, comes in its
 * turn but does not count, so what is lost to a garden or a monument is not made up
 * for elsewhere.
 */
export function fillTo(
  items: { size: number; key: number; passing?: boolean }[],
  whole: number,
  curve: Curve,
): (number | null)[] {
  const years = new Array<number | null>(items.length).fill(null)
  let sum = 0
  for (const i of items.map((_, k) => k).sort((a, b) => items[a].key - items[b].key)) {
    years[i] = builtFrom(curve, (sum + items[i].size / 2) / whole)
    if (!items[i].passing) sum += items[i].size
  }
  return years
}

/**
 * How far what `fillTo` built falls short of its curve or runs past it, at worst, as a share of
 * `whole`, in the years the curve gives. A share there is no room for is missed with nothing
 * else to show it, so the build asks (model.ts).
 */
export function missedBy(
  items: { size: number; passing?: boolean }[],
  years: (number | null)[],
  whole: number,
  curve: Curve,
) {
  return Math.max(
    ...curve.map(([year, share]) => {
      const built = items.reduce((t, b, i) => {
        const from = years[i]
        return b.passing || from === null || from > year ? t : t + b.size
      }, 0)
      return Math.abs(built / whole - share)
    }),
  )
}
/** The most a share may be missed by before the build stops. */
export const MISSED_MOST = 0.03

/**
 * The hills with houses in gardens rather than streets built wall to wall: the share of
 * each one's ground, its streets with it, that lay under a roof. The other areas are
 * built as full as their streets and courts allow, some three fifths.
 *
 * - The Quirinal and the Viminal: "large intramural areas of both the Quirinal and Viminal
 *   were free of dense urban development" (Digital Augustan Rome, Continentia). Of the
 *   Viminal's crest, within `within` metres of its line, "little development is attested
 *   atop this small, narrow tongue of land" (Viminalis, Collis).
 * - The south of the Quirinal, where Atticus's house had its charm from its trees (Nepos,
 *   Atticus 13), and the Caelian, "moderately built up by the early 1st c. A.D." (Digital
 *   Augustan Rome, Caelius Mons).
 * - The Caelian east of the Porta Caelimontana: tombs and the open Campus Martialis, until a
 *   row of shops "over 40 m long" and a house by it lined "an Augustan-era street" there
 *   (Digital Augustan Rome, Caelius Mons: Building 5; its place is `first`, and what is built
 *   within 30 m of it comes before the rest). That record puts them "well outside the
 *   Servian Wall", whose course over the hill "remains hypothetical due to the absence of
 *   secure physical remains" (Caelius Mons); SITAR's, which the map draws, takes them in. The
 *   ground is kept open to 27 BCE whichever is right.
 * - The Little Aventine, where nothing of the window is found: loose because it is far from
 *   the centre, a guess.
 */
interface Loose {
  id: string
  /** The area it is, or is part of (areas.ts), or its own outline, lon/lat. */
  area?: string
  within?: number
  ring?: Pt[]
  /** Its empty plots are open ground, not gardens walled round. */
  open?: boolean
  /** Where its first buildings stood, lon/lat. */
  first?: Pt
  curve: Curve
}
const LOOSE: Loose[] = (() => {
  const curve = (...s: number[]): Curve =>
    [-132, -79, -49, -26, 13].map((y, i) => [y, s[i]])
  const [crest, gardens, middling] = [
    curve(0.3, 0.32, 0.34, 0.36, 0.38),
    curve(0.35, 0.37, 0.4, 0.42, 0.45),
    curve(0.42, 0.44, 0.46, 0.48, 0.5),
  ]
  return [
    {
      id: 'caelian-east',
      ring: [
        [12.4956, 41.8854],
        [12.4966, 41.8866],
        [12.4985, 41.8879],
        [12.501, 41.8884],
        [12.5035, 41.888],
        [12.503, 41.8845],
        [12.4975, 41.884],
      ],
      open: true,
      first: [12.49952, 41.88679],
      curve: [
        [-27, 0],
        [13, 0.35],
      ],
    },
    { id: 'viminal-crest', area: 'viminal', within: 60, curve: crest },
    { id: 'viminal', area: 'viminal', curve: gardens },
    { id: 'quirinal-north', area: 'quirinal-north', curve: gardens },
    { id: 'quirinal-south', area: 'quirinal-south', curve: middling },
    { id: 'caelian', area: 'caelian', curve: middling },
    { id: 'little-aventine', area: 'little-aventine', curve: crest },
  ]
})()

/** The rings of the hills whose empty ground lay open (`open`). */
export const OPEN_HILLS = LOOSE.flatMap((l) => (l.open && l.ring ? [l.ring] : []))

const LINES = new Map(
  AREAS.map((a) => [a.id, a.line.map((p) => projection.forward(...p) as Pt)]),
)
const toLine = (p: Pt, line: Pt[]) => {
  let d = Infinity
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]]
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)
    const s = Math.max(0, Math.min(1, t))
    d = Math.min(d, Math.hypot(a[0] + dx * s - p[0], a[1] + dy * s - p[1]))
  }
  return d
}

const HILLS = LOOSE.map((l) => ({
  ...l,
  ring: l.ring?.map((p) => projection.forward(...p) as Pt),
  first: l.first && (projection.forward(...l.first) as Pt),
}))
const inRing = ([x, y]: Pt, r: Pt[]) => {
  let within = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if (
      r[i][1] > y !== r[j][1] > y &&
      x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]
    )
      within = !within
  return within
}

/** The loosely built ground a point inside the wall is on, with its curve, or null where the city is close-built. */
export function looseAt(p: Pt) {
  const { id } = areaAt(p)
  return (
    HILLS.find((l) =>
      l.ring
        ? inRing(p, l.ring)
        : l.area === id && (l.within === undefined || toLine(p, LINES.get(id)!) < l.within),
    ) ?? null
  )
}

/**
 * The houses against the wall: the share of its length that has them, on each face.
 *
 * - `inner`: on the strip inside the wall that had been kept free of them buildings "nunc volgo
 *   etiam coniungunt", are now commonly even joined to it (Livy 1.44.4, about 25 BCE); the share is of
 *   its length off the agger, whose bank stood open for people to stroll on (Horace,
 *   Satires 1.8.15). While the wall was a working defence, repaired in 87 (Appian, Civil Wars
 *   1.66), few are put there.
 * - `outer`: the wall was "hard to be discovered by reason of the buildings that surround it
 *   in many places" by about 7 BCE (Dionysius 4.13.5), and a row of rooms of 27 BCE or
 *   after stood "a ridosso del lato esterno delle mura", hard against its outer face, by
 *   the Porta Esquilina (SITAR 13926). The share is of its length off the agger within `near`
 *   metres of a gate, on ground that falls no more than `fall` over a house's depth. It is a
 *   half at the most, nearest the gates first, for "many places" leaves others bare, and he
 *   found traces of the wall in several. No source says how deep the buildings were: this is
 *   only the row that touches the wall, and the suburbs (model.ts `QUARTERS`) carry on from it.
 */
export const AGAINST_WALL = {
  inner: [
    [-132, 0.15],
    [-79, 0.15],
    [-49, 0.35],
    [-26, 0.6],
    [13, 0.7],
  ] as Curve,
  outer: [
    [-79, 0],
    [-49, 0.1],
    [-26, 0.25],
    [13, 0.5],
  ] as Curve,
  near: 320,
  fall: 2.6,
  /**
   * How wide a house is along the wall, and the least and most it stands out from it, metres:
   * inside, a lean-to may only join the house behind it to the wall; outside, the least is `rooms`.
   */
  wide: [5, 9] as [number, number],
  deep: [1.4, 9] as [number, number],
  rooms: 4,
}

/**
 * The agger's ditch north of the Porta Esquilina, at Piazza Manfredo Fanti: filled and
 * built on by the end of the window, `reach` metres of it from the gate. The row of rooms
 * against the wall there opened on ground with a portico (SITAR 13926, 27 BCE – 138 CE), and
 * more rooms with a drain along them stood beside it (2784, 2785, 25 BCE – 50 CE), so the
 * ditch before them was gone. The fill lies half its depth from `filling` and level from
 * `filled`; that it took a generation is a guess. The rest of the ditch stays open: the
 * agger was a wonder still to Pliny (Natural History 3.67).
 */
export const FANTI = { reach: 280, filling: -26, filled: 1, share: 0.85 }

/**
 * The wall's top: whole while it was kept in repair, then wearing away, faster in some
 * stretches, each some `stretch` metres long, than in others, its stone taken or fallen. The
 * shares are of its length, and the engine takes it apart block by block (wall.ts): the
 * `merlons` first, then the `parapet`, then, off the agger, the courses under the walk
 * (`broken`). Dionysius found only "some traces of
 * its ancient structure" in several parts (4.13.5). No source dates the loss or says how it looked:
 * the shares gone are guesses.
 */
export const WALL_DECAY = {
  stretch: 45,
  merlons: [
    [-81, 0],
    [-49, 0.25],
    [-26, 0.5],
    [13, 0.8],
  ] as Curve,
  parapet: [
    [-81, 0],
    [-49, 0.06],
    [-26, 0.22],
    [13, 0.5],
  ] as Curve,
  broken: [
    [-49, 0],
    [-26, 0.05],
    [13, 0.14],
  ] as Curve,
}
