/**
 * What each known building of the model of Rome was like (DESIGN.md §7.7): its type,
 * its size, its columns, its stairs, the way it faced — as its sources describe it for
 * 133–27 BCE, with those sources, so the model builds each one as itself and not as a
 * typical box of its kind. The engine's architecture (packages/engine/src/rome/
 * architecture.ts and monuments.ts) knows how such a building is put together; this
 * file says which building it is.
 *
 * A design places its building by the record's surveyed outline (its box and axis)
 * unless it says otherwise: `at` for a centre where there is no outline or the outline
 * is of later remains, `size` for its extent across its front and along its depth,
 * `bearing` for the way its front faces. Numbers are the sources' where they give
 * them; where they do not, the note says what is typical and why.
 */
import { type Crag, cragRings } from './crag.ts'
import type { Basin, Fill } from './dug.ts'
import { projection } from '@roma-cognita/world'
import type { Place } from '@roma-cognita/schema'
import { DESIGNS_CAMPUS } from './designs/campus.ts'
import { DESIGNS_CAPITOL } from './designs/capitol.ts'
import { DESIGNS_FORUM } from './designs/forum.ts'
import { DESIGNS_CITY } from './designs/city.ts'
import { DESIGNS_HILLS } from './designs/hills.ts'
import { DESIGNS_SOUTH } from './designs/south.ts'

export type Order = 'tuscan' | 'doric' | 'ionic' | 'corinthian'

interface Placing {
  /** Its centre, lon/lat, where the outline does not give it. */
  at?: [number, number]
  /** Where in its own frame `at` lies, if not at its centre: across and along, metres. */
  atLocal?: [number, number]
  /** Across its front and along its depth, metres. */
  size?: [number, number]
  /** The way its front faces, degrees clockwise from true north (not the plane's). */
  bearing?: number
  /** The building's own extent where it is smaller than its site (its site is `size`). */
  extent?: [number, number]
  /**
   * Its outline where it is not a rectangle, by points across and along from its centre,
   * metres: what houses keep clear of and the ground is levelled for.
   */
  shape?: [number, number][]
  /**
   * The level its site is cut and filled to (model.ts): the mean of the ground under
   * it (the default, cut and fill balanced); the lowest, where it was cut into a slope;
   * the highest, where it was built out as a terrace, its foundations running down;
   * or the height above the sea its excavators found, metres.
   */
  level?: 'low' | 'mean' | 'top' | number
  /**
   * Its site was built out over falling ground as a ledge (as `level: 'top'` is), at
   * another level: outside its walls the ground keeps its own height.
   */
  ledge?: boolean
  /**
   * How far beyond its walk the ground eases back, metres, where that is longer than
   * usual (model.ts `SITE`). There is one ground for every year, so a big site begun
   * inside the window on a nearly level plain would otherwise print its outline on the
   * grass before it was there.
   */
  ease?: number
  /** How far out from it the ground is level, metres: a building site's (3 m, without). */
  apron?: number
  /**
   * The sides (front, right, back, left) where its site was cut into a hillside, behind
   * retaining walls no higher than `h`, metres. On its other sides the ground stood
   * near its level, or at `foot` where it was built out over lower ground on its own
   * walls, and today's higher ground there, the fill of later centuries, is taken
   * down to it, or along a `street` at its level raised to it (model.ts).
   */
  cut?: {
    sides: [boolean, boolean, boolean, boolean]
    h: number
    foot?: number
    /**
     * The sides along which a street or terrace ran at its level, where today's ground
     * is lower: the ground there raised to its level and eased back down beyond.
     */
    street?: [boolean, boolean, boolean, boolean]
    /**
     * How far beyond each side the hill starts, metres, where only a thin wall stands
     * between it and an open floor: nearer than the terrain's mesh can turn, its slope
     * would come through the wall.
     */
    behind?: [number, number, number, number]
  }
  /**
   * The hill its front was cut into, where the smoothed terrain has lost it: raised
   * behind its front to `h` over its level, `run` metres back, and falling to the
   * terrain over `side` metres past its ends and `back` metres behind (model.ts).
   */
  bank?: { h: number; run: number; side: number; back: number }
  /** The rock it stands against or is cut into, sculpted finer than the terrain (crag.ts). */
  crag?: Crag
  /**
   * A circus's arena, sunk below the street outside (its level): `half` as wide across,
   * and `depth` under it, metres. The ground climbs from it under its stands over
   * `bank`, or as an open bank where it has none, and behind its starting gates as a
   * `ramp` this long, kept open, where the chariots came in (model.ts).
   */
  arena?: { half: number; depth: number; bank: number; ramp: number }
  /**
   * A pit dug for its foundations, its floor at its `level` (a height): a half-round of
   * radius `r` behind the line `v` along it and as wide before that, its sides sloping up
   * to the ground outside over `bank`, metres (model.ts).
   */
  pit?: { r: number; v: number; bank: number }
  /**
   * A basin dug in the ground within the map's years, its water at its `level` (a height):
   * the ground there is another in its years than before them (dug.ts).
   */
  pool?: Basin
  /** The ground round it raised within the map's years, once it had begun (dug.ts). */
  fill?: Fill
  /**
   * A stream ran over its ground, and was led off underground when it was begun: from its
   * edge on, the stream is gone, and a path that crossed it ends there (model.ts).
   */
  drains?: boolean
  /** It stood in the line of the old wall, where that was cut through for it: not moved in off it. */
  inWall?: boolean
  /** The monument it stands on, by id: at its level, on no site of its own (an arch over a precinct's road). */
  on?: string
  /** How far its floor stands over its level, on a terrace built up under it, metres. */
  rise?: number
  /** How far before its front the ground was kept open, at its level: a street it opened onto, metres. */
  approach?: number
  /**
   * Ground beside it kept clear of houses at its own height, across from and to and
   * along from and to: a street below it, a slope a stair went down.
   */
  kept?: [number, number, number, number]
  /**
   * Ground beside it built on from a later year than its own, across from and to and along
   * from and to: the houses there stand until then.
   */
  taken?: { from: number; ground: [number, number, number, number] }
  /**
   * What stood on the rest of its site until the phase that fills it: rows of houses, each by
   * the line of their fronts, across and along from the site's middle, the houses on its left,
   * and how deep they are, and the lanes between. They are pulled down as that phase begins.
   * Or, on open ground, garden plots, so many across and along with lanes this wide between,
   * until it was begun.
   */
  before?: {
    rows: [from: [number, number], to: [number, number], depth: [number, number]][]
    lanes: [number, number][][]
    plots?: { across: number; along: number; lane: number }
  }
  /**
   * Ground round it trodden bare, across from and to and along from and to (plate.ts
   * `trodden`): a port's or a warehouse's, outside the walled city.
   */
  worn?: [number, number, number, number]
  /**
   * Ground round it that its own model lays, across from and to and along from and to:
   * paving, a terrace. No tufts stand there (the engine's grass.ts) in any year, since they
   * would stand through it.
   */
  covers?: [number, number, number, number]
  /** How much of it stands while it is being built, as a share of its height. */
  progress?: number
  /**
   * Its site was open ground before it was built — a platform, a precinct, an estate's
   * grounds — so no generated houses stand there in the years before it.
   */
  open?: boolean
  /**
   * No source says what it looked like, or no more than its foundations are known, and
   * it is drawn as a likely one of its kind. The map says so (DESIGN.md §7.7). A building
   * whose size or height alone is inferred is not one of these; its note says which
   * numbers are. A phase can change it. Where the record lists its parts (`form`), this
   * agrees with them (test/designs.test.ts).
   */
  guessed?: boolean
  /** What the numbers rest on: the sources, and what is inferred. */
  why: string
}

export interface TempleDesign {
  model: 'temple'
  /** The builder of its works or its ruin, if it has its own (the engine's monuments.ts). */
  ownWorks?: string
  plan: 'peripteral' | 'sine-postico' | 'prostyle' | 'pseudoperipteral' | 'in-antis'
  front: number
  flank?: number
  porch?: number
  porchGap?: number
  margin?: number
  brow?: number
  middle?: number
  fullPorch?: boolean
  order: Order
  /** Column height, metres. */
  column: number
  /** Its columns' lower diameter, metres, where it is known. */
  diameter?: number
  /** False where its columns are known to be plain (the engine's `Temple.fluted`). */
  fluted?: boolean | number
  podium: number
  /** Steps on all four sides outside its footprint, this high in all. */
  crepis?: number
  stairs: 'front' | 'lateral' | 'corners' | 'none'
  /** Its cella on its columns' lines, and what follows (the engine's `Temple`). */
  inner?: number
  flight?: number
  steps?: number
  block?: [number, number, number?]
  baseColour?: string
  beams?: boolean
  pilasters?: number
  plainFrieze?: boolean
  entablature?: number
  sideFlight?: [number, number]
  pillar?: [number, number, number]
  platform?: number
  platformH?: number
  niche?: number
  cellae?: number
  cellaWidth?: number
  cellaDepth?: number
  porchWidth?: number
  stairWidth?: number
  apse?: boolean
  covering?: 'tile' | 'gilt'
  quadriga?: boolean
  /** What stood in and on its pediment (the engine's `Temple.sculpture`). */
  /** Windows in a crosswise cella's front, one each side of the porch: how wide, how high. */
  windows?: [number, number]
  sculpture?:
    | 'shields'
    | 'jupiter'
    | 'amazons'
    | 'angles'
    | 'star'
    | 'tuscan'
    | 'mars'
    | 'concordia'
    | 'bells'
  precinct?: [number, number]
  grove?: [number, number]
  terrace?: [number, number, number, number, number]
  forecourt?: {
    w: number
    l: number
    h: number
    order: Order
    colour?: string
    gate?: number
    raised?: boolean
    wall?: string
  }
  altar?: number
  /** An altar known by its size, how much of the podium later ground covered, half-columns on an inner cella (the engine's `Temple`). */
  ara?: { at: number; size: [number, number, number]; platform?: [number, number] }
  buried?: number
  engaged?: boolean
  plainBack?: boolean
  /** The building's place within its site, across and along, where it is not at the middle. */
  offset?: [number, number]
}

export interface TholosDesign {
  model: 'tholos'
  columns: number
  fluted?: boolean | number
  order: Order
  column: number
  podium: number
  crepis?: boolean
  steps?: number
  cella?: number
  covering?: 'tile' | 'gilt'
  walled?: boolean
  platform?: [number, number, number]
  /** A made platform round it, across and along, and its height, with a flight up its front (the engine's boarium.ts). */
  raised?: [number, number, number]
  statue?: number
  antefixes?: boolean
  porch?: [number, number]
  skirt?: number
  bases?: { size: [number, number, number]; at: [number, number]; statues: number }
  offset?: [number, number]
}

/** Any other building type the engine builds (monuments.ts), with its own fields. */
export interface OtherDesign {
  model:
    | 'unknownTemple'
    | 'divus-iulius'
    | 'basilica'
    | 'curia'
    | 'forum'
    | 'porticus'
    | 'theatre'
    | 'stone-theatre'
    | 'octaviae'
    | 'danaids'
    | 'bibliotheca'
    | 'augustum'
    | 'crypta'
    | 'hecatostylum'
    | 'sosianus'
    | 'circus'
    | 'mausoleum'
    | 'bridge'
    | 'arch'
    | 'tabularium'
    | 'regia'
    | 'domus'
    | 'atriumHouse'
    | 'courtHouse'
    | 'rostra'
    | 'shrine'
    | 'basin'
    | 'tomb'
    | 'navalia'
    | 'prison'
    | 'island'
    | 'amphitheatre'
    | 'hut'
    | 'enclosure'
    | 'square'
    | 'terrace'
    | 'villa'
    | 'musarum'
    | 'comitium'
    | 'quay'
    | 'horrea'
    | 'ara'
    | 'bull'
    | 'pantheon'
    | 'thermae'
    | 'diribitorium'
    | 'ara-pacis'
    | 'obelisk'
    | 'vipsania'
    | 'horti'
    | 'fallen-lion'
    | 'parthicus'
    | 'miliarium'
    | 'cornificia'
    | 'horreum'
    | 'pyramid'
    | 'testaccio'
    | 'plain'
    | 'livia'
    | 'porta'
    | 'pistor'
    | 'rotunda'
    | 'sunken'
    | 'farnesina'
    | 'compitum'
    | 'boarium'
    | 'piscarium'
    | 'lignarii'
    | 'precinct'
  [k: string]: unknown
}

export type Design = Placing &
  (TempleDesign | TholosDesign | OtherDesign) & {
    /** Later forms of it, from a year (astronomical): the fields that change then. */
    phases?: ({ from: number } & Record<string, unknown>)[]
  }

export const DESIGNS: Record<string, Design> = {
  ...DESIGNS_FORUM,
  ...DESIGNS_CAPITOL,
  ...DESIGNS_CAMPUS,
  ...DESIGNS_SOUTH,
  ...DESIGNS_HILLS,
  ...DESIGNS_CITY,
}

/**
 * A temple of which no source gives even the outline: a name, a date and a place. It is a
 * plain shape in the houses' plaster and tiles (the engine's unknownTemple.ts), the same
 * size and shape for every such temple, so that it stands for one and does not claim to
 * show it. Its front is downhill where nothing says which way it faced, and a little ground
 * before its steps, by guess, is kept clear of houses, so that it can be seen and reached.
 */
export const DEFAULT_TEMPLE: Design = {
  model: 'unknownTemple',
  approach: 10,
  guessed: true,
  why: 'Nothing of its form is known: a plain shape, the same for every such temple.',
}

/** From which years a design's form is guessed or known (`guessed`), the earliest first. */
export function formsOf(d: Design): { from: number; guessed: boolean }[] {
  const out = [{ from: -100000, guessed: !!d.guessed }]
  for (const ph of [...(d.phases ?? [])].sort((a, b) => a.from - b.from))
    if (ph.guessed !== undefined) out.push({ from: ph.from, guessed: !!ph.guessed })
  return out
}

/**
 * The footprints of the designs that give their own size, with any shops behind
 * their porticoes, as rectangles in plane metres, for what must reach round them or keep off them before the model is built
 * (the plate's extent, the streets drawn from the evidence). Placed as the model
 * places them (model.ts), but without the outline's box, so a design with no `at`
 * is centred on its record's point.
 */
export function designFootprints(places: Map<string, Place>): {
  id: string
  ring: [number, number][]
  worn?: [number, number][]
  /** The ground its model lays round it (`Placing.covers`). */
  covers?: [number, number][]
  /** The sculpted ground round it (crag.ts). */
  crag?: [number, number][][]
}[] {
  return Object.entries(DESIGNS).flatMap(([id, d]) => {
    const p = places.get(id)
    if (!p || !d.size) return []
    const [cx, cy] = projection.forward(...(d.at ?? p.location))
    const b = planeBearing(d.bearing ?? 0, d.at ?? p.location)
    const f = [Math.sin(b), Math.cos(b)]
    const r = [f[1], -f[0]]
    const [du, dv] = d.atLocal ?? [0, 0]
    const [ox, oy] = [cx - r[0] * du - f[0] * dv, cy - r[1] * du - f[1] * dv]
    const [w, l] = d.size
    // With the shops behind its porticoes (front, right, back, left), or the covered
    // way before its front.
    const shops = (d as { shops?: { depth: number; sides: boolean[] } }).shops
    const [mf, mr, mb, ml] = [0, 1, 2, 3].map((i) => (shops?.sides[i] ? shops.depth : 0))
    const way = (d as { gallery?: { depth?: number } }).gallery?.depth ?? 0
    const box = (u0: number, u1: number, v0: number, v1: number) =>
      [
        [u0, v0],
        [u1, v0],
        [u1, v1],
        [u0, v1],
        [u0, v0],
      ].map(
        ([u, v]) =>
          [ox + r[0] * u + f[0] * v, oy + r[1] * u + f[1] * v] as [number, number],
      )
    const ring = box(-w / 2 - ml, w / 2 + mr, -l / 2 - mb, l / 2 + mf + way)
    return [
      {
        id,
        ring,
        ...(d.worn && { worn: box(...d.worn) }),
        ...(d.covers && { covers: box(...d.covers) }),
        ...(d.crag && {
          crag: cragRings({ centre: [ox, oy], bearing: b, crag: d.crag }).map((q) => [
            ...q,
            q[0],
          ]),
        }),
      },
    ]
  })
}

/**
 * A true compass bearing, degrees, as a bearing on the atlas's plane at a point,
 * radians: the plane's north is turned from true north away from its central
 * meridian (about 4.6° at Rome), so a design's bearing is turned by as much.
 */
export function planeBearing(degrees: number, [lon, lat]: [number, number]) {
  const a = projection.forward(lon, lat)
  const n = projection.forward(lon, lat + 0.001)
  return (degrees * Math.PI) / 180 + Math.atan2(n[0] - a[0], n[1] - a[1])
}
