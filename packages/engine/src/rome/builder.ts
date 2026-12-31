import { free } from './free.ts'
import { EXAGGERATION } from '@roma-cognita/world'
import type { Built } from './capitals.ts'
import * as THREE from 'three/webgpu'
import { LEVEL } from './evidence.ts'
import type { Works } from './works.ts'

/**
 * The mesh the model of Rome is built of (buildModel.ts), and its vocabulary: the
 * primitives and the building types every monument is raised from.
 */
/** Years that span everything: the generated city, the wall, the trees. */
export const ALWAYS = [-100000, 100000, 1, 0]

/** Floats per generated building in model.bin, its kinds and roofs (pipeline city.ts `LOT_KIND`, `ROOF`). */
export const FABRIC_STRIDE = 15
export const LOT = {
  flats: 0,
  house: 1,
  warehouse: 2,
  suburb: 3,
  yard: 4,
  garden: 5,
  back: 6,
  wing: 7,
  walk: 8,
  court: 9,
  hut: 10,
  bath: 11,
}
export const ROOF = {
  along: 0,
  across: 1,
  flat: 2,
  lean: 3,
  hip: 4,
  hipLeft: 5,
  hipRight: 6,
}

/**
 * What the shader paints on a face (`Builder.look`, `skin` in `material`): a
 * generated house's front, its other walls or its tiled roof, or squared stone laid
 * in courses (the Servian Wall, wall.ts); or a stuccoed wall whose courses each stand
 * back a little from the one under it, so they show through as lines (the Tabularium's
 * Forum face); or a house's garden, its beds and paths (`Builder.beds`); or a known
 * building's wall or podium, in the blocks of its stone (`BLOCKS`, `Builder.blocks`); or a
 * court's paving in slabs (`Frame.paved`), its surface coordinates metres across and along;
 * or carved stone (`CARVED`).
 */
export const SKIN = {
  none: 0,
  front: 1,
  wall: 2,
  roof: 3,
  ashlar: 4,
  beds: 5,
  courses: 6,
  blocks: 7,
  paving: 8,
  carved: 9,
  /** Sculpted ground, rock where it is steep and turf where it is not (crag.ts). */
  crag: 10,
  /** What a great building site is made of (`RAW`, worksite.ts). */
  raw: 11,
}

/**
 * How far a house's walls go down below its floor, metres of ground, which is drawn out:
 * to the low side of a slope, whose depth the pipeline keeps within it (model.ts `UPHILL`).
 */
export const FOOTING = 6

/** A lift of the works of a great building site, metres, and a stretcher's length on it (mausoleum.ts). */
export const LIFT = 0.7
export const BLOCK = 1.4
/**
 * What a face of `SKIN.raw` is: the site's ground, trodden bare or turf by its third
 * surface coordinate, 1 to 0; the top of a lift of concrete, its rubble showing; a wall
 * faced in reticulate; earth thrown in and trodden down; or squared travertine in courses
 * of `LIFT`, headers and stretchers by turns. The first two coordinates are metres across
 * and along what lies flat, and along and up what stands.
 */
export const RAW = { ground: 0, concrete: 1, reticulate: 2, earth: 3, ashlar: 4 }

/**
 * `Builder.look` for plain things standing on the open earth, clear of anything built: the
 * terrain is drawn a little under the model (shading.ts `under`), and they go down with it.
 */
export const ON_EARTH = 9
/**
 * Added to the look of a plot's ground (`SKIN.beds`) or a square's paving (`SKIN.paving`) that
 * lies on the open earth, not in a house or a court: it goes down with it.
 */
export const IN_FIELD = 0.5

/**
 * What is carved on a face of `SKIN.carved`: a shaft's flutes, met at an edge (the Doric's)
 * or with a flat fillet between them, its surface coordinates how many flutes round and
 * metres up, and how long the shaft is; or on an entablature, coordinates along it and up,
 * and how high its face is: an architrave in three bands, the Doric's plain one with the
 * pegs under each triglyph, the Doric frieze of triglyphs (both along in triglyphs), a frieze
 * with a row of dentils over it.
 */
export const CARVED = {
  flutes: 0,
  edged: 1,
  bands: 2,
  pegs: 3,
  triglyphs: 4,
  dentils: 5,
}

/**
 * What the known buildings are faced with, as the records' sources say (model.ts
 * `STONE_OF`): `face` in the light, `shade` for the cella behind a colonnade.
 * - `stucco`: tufa or peperino rendered in white stucco, the Republic's usual finish,
 *   warm and a little soft;
 * - `marble`: white marble, cooler and brighter — rare until Augustus;
 * - `travertine`: the creamy limestone left bare.
 */
export const STONE = {
  stucco: { face: new THREE.Color('#E9DDC6'), shade: new THREE.Color('#D3C5AA') },
  marble: { face: new THREE.Color('#F7F5F0'), shade: new THREE.Color('#E4E0D8') },
  travertine: { face: new THREE.Color('#E3D6B8'), shade: new THREE.Color('#CDBF9F') },
}
export type Stone = keyof typeof STONE

/** How a wall's blocks show in each stone (`SKIN.blocks`, its lot's kind): `tufa` left bare. */
export const BLOCKS = { stucco: 0, marble: 1, travertine: 2, tufa: 3 }

export const C = {
  travertine: STONE.travertine.face,
  /**
   * The aqueducts, in the stones Ashby records for the Marcia's arcade (1935, pp.
   * 131–139): piers of reddish grey-brown tufa, spandrels of yellow tufa, voussoirs,
   * imposts and string-courses of grey peperino, its channel of dark red tufa; the
   * later channels on it in paler reticulate.
   */
  aqueduct: new THREE.Color('#B8A386'),
  tufaPier: new THREE.Color('#B39B80'),
  tufaYellow: new THREE.Color('#CDB88E'),
  peperino: new THREE.Color('#A8A399'),
  marciaChannel: new THREE.Color('#AE8C76'),
  aqueductShade: new THREE.Color('#8F8472'),
  /** A channel added on an older arcade: paler reticulate. */
  aqueductLater: new THREE.Color('#C3B8A4'),
  aqueductCap: new THREE.Color('#CFC6B3'),
  /** A shaft's grassed spoil heap: the ground's own green, a shade lighter. */
  mound: new THREE.Color('#9A9A62'),
  /** The bank round a field, under the grass of its margin. */
  bank: new THREE.Color('#9DA36A'),
  /** The earth banked over an aqueduct's channel where it goes into the ground. */
  earthBank: new THREE.Color('#8E8A5C'),
  earthBankShade: new THREE.Color('#7D7950'),
  /** Monte Verde tufa paving: a warm grey-brown. */
  tufa: new THREE.Color('#C7B597'),
  /** A theatre's seating: a warmer, darker stone than its walls. */
  seating: new THREE.Color('#CDBB98'),
  sand: new THREE.Color('#DCCBA6'),
  /** The known buildings' roofs: the same terracotta as the houses', a little fresher. */
  roofTemple: new THREE.Color('#BE8A70'),
  /**
   * The generated houses' walls and roofs: plainer and more muted than the known
   * buildings, so the eye reads them as the backdrop they are (DESIGN.md §7.7).
   */
  stucco: [
    // Lime plaster, old and newer.
    new THREE.Color('#CFC2AA'),
    new THREE.Color('#C9B99D'),
    new THREE.Color('#E3D9C6'),
    new THREE.Color('#DED2BC'),
    new THREE.Color('#E6DFD0'),
    new THREE.Color('#DACDB4'),
    // Ochre and red washes, a few.
    new THREE.Color('#DBC29C'),
    new THREE.Color('#D6B79A'),
  ],
  /** Rubble walls left bare (finish.ts): the tufas of Rome, yellow-grey, brown and reddish. */
  rubble: [
    new THREE.Color('#B7A88C'),
    new THREE.Color('#A8977B'),
    new THREE.Color('#B09880'),
    new THREE.Color('#AFA592'),
  ],
  /** A suburban yard's floor, trodden earth, and a garden's, its beds and greens. */
  yard: new THREE.Color('#BCA784'),
  garden: new THREE.Color('#98A06A'),
  /** A field hut's walls of clay, and its thatch, weathered. */
  hut: new THREE.Color('#B79F7C'),
  thatch: new THREE.Color('#A8926A'),
  /** The low wall round a yard or garden: rough stone under a coat of plaster. */
  yardWall: new THREE.Color('#D6C7AA'),
  /** A flat roof terrace: tiled or trodden mortar, greyer than the roofs. */
  terrace: new THREE.Color('#BFA894'),
  /** One terracotta for the generated roofs, varied a little lot by lot. */
  roof: new THREE.Color('#B8927D'),
  /** A balcony's boards. */
  timber: new THREE.Color('#8A6F52'),
  /** A shop's counter: masonry, plastered and painted. */
  counter: [
    new THREE.Color('#B07F6B'),
    new THREE.Color('#CBB084'),
    new THREE.Color('#D8CBB2'),
  ],
  /** A street basin's slabs, grey stone, and the water in it. */
  basin: new THREE.Color('#A39C90'),
  water: new THREE.Color('#7E9A9C'),
  /** Atrium houses: a warmer, paler render. */
  house: new THREE.Color('#E6D9C2'),
  /** Warehouses: bare tufa. */
  warehouse: new THREE.Color('#CFC1A2'),
  stone: new THREE.Color('#D2C4AA'),
  /**
   * The Servian Wall's Grotta Oscura tufa, a greyish yellow (Platner & Ashby, Murus
   * Servii Tullii; Lanciani 1897); the paler dressed slabs of its string-courses and
   * caps; its walk, trodden; the shade of its passages and of its slits; the voussoirs of
   * its gates; and those of the Aventine's openings, "a hard red tufa" (Middleton
   * 1892, vol. 1, p. 141).
   */
  wallTufa: new THREE.Color('#CDBD98'),
  wallCap: new THREE.Color('#D9CCAE'),
  wallDark: new THREE.Color('#5B5143'),
  wallVoussoir: [new THREE.Color('#DACDAF'), new THREE.Color('#C6B58F')],
  wallArch: [new THREE.Color('#B98A6C'), new THREE.Color('#AC7D62')],
  wallWalk: new THREE.Color('#B9AC8E'),
  /** The agger's top, as the walled city's trodden earth beside it is drawn (shading.ts). */
  bankTop: new THREE.Color('#BCA682'),
  wallShade: new THREE.Color('#8C8270'),
  /** A retaining wall of squared tufa, and its coping. */
  retaining: new THREE.Color('#C2AE8A'),
  retainingTop: new THREE.Color('#D0C0A0'),
  stoneLight: new THREE.Color('#DCD1BD'),
  tree: [
    new THREE.Color('#6F8052'),
    new THREE.Color('#62734A'),
    new THREE.Color('#7C8B5C'),
  ],
  cypress: new THREE.Color('#4F6040'),
  /** Olives: the grey-green of their leaves' undersides. */
  olive: new THREE.Color('#7E8E72'),
  /** Fruit trees: a fresher, darker green. */
  fruit: new THREE.Color('#62784A'),
  /** Willows, silvery under the leaf, and poplars. */
  willow: new THREE.Color('#8C9A6C'),
  poplar: new THREE.Color('#6D8049'),
  /** The bushes of a hedge, of several kinds together. */
  shrub: [
    new THREE.Color('#74854F'),
    new THREE.Color('#7F8E5A'),
    new THREE.Color('#6A7B4C'),
    new THREE.Color('#8A9263'),
  ],
  trunk: new THREE.Color('#7A6450'),
  paving: new THREE.Color('#E9E1D0'),
  /** The basalt of the paved streets (shading.ts), and of a road built up to a gate. */
  basalt: new THREE.Color('#9A948A'),
}

export type Pt = [number, number]

/** The depth of an arch's ring of voussoirs, and of the string-course under a channel, metres (Ashby 1935, p. 131). */
/** A shaft's spoil heap: its radius and height, metres, and how far from the masonry they fade out. */
export const MOUND_R_M = 4
export const MOUND_H_M = 0.9
export const MOUND_FADE_M = 260

const VOUSSOIR_M = 0.65
const STRING_M = 0.35

/** An arcade's proportions, metres (pipeline aqueducts.ts `ARCADE`). */
export interface ArcadeSize {
  span: number
  pier: number
  width: number
  /** The band of voussoirs and masonry between the crown of an arch and the channel. */
  band: number
}

/**
 * An aqueduct as the pipeline laid it out (model.ts): its channels, bottom to top,
 * each with its own years; and its course in runs — piers of an arcade, a solid
 * wall, or shafts over an underground channel — as points of x, y, ground and the
 * underside of the lowest channel.
 */
export interface Aqueduct {
  id: string
  size: ArcadeSize
  /** Drawn by virgo.ts, its works year by year, and with a tank at its end. */
  staged?: boolean
  /** Bays another arch took the place of, and the last year each stood. */
  replaced?: { at: [number, number]; half: number; until: number }[]
  channels: {
    id: string
    h: number
    years: [number, number]
    unfinished: [number, number] | null
  }[]
  runs: { kind: 'arcade' | 'wall' | 'shafts'; pts: number[][] }[]
}

/**
 * A growing array of floats, doubled as it fills: the model runs to millions of
 * vertices, and plain arrays of numbers cost twice the memory and a copy at the end.
 */
class Floats<T extends Float32Array | Float64Array> {
  n = 0
  a: T
  private make: (n: number) => T
  constructor(a: T, make: (n: number) => T) {
    this.a = a
    this.make = make
  }
  /** Room for `k` more, returning where they start. */
  take(k: number) {
    if (this.n + k > this.a.length) {
      const next = this.make(Math.max(this.a.length * 2, this.n + k))
      next.set(this.a.subarray(0, this.n))
      free(this.a)
      this.a = next
    }
    const at = this.n
    this.n += k
    return at
  }
  /** Starts again, with room for `k`. */
  reset(k: number) {
    free(this.a)
    this.a = this.make(k)
    this.n = 0
  }
  /** Just what was written. */
  done() {
    return this.a.slice(0, this.n) as T
  }
}
const f32 = (n: number) => new Floats(new Float32Array(n), (k) => new Float32Array(k))
const f64 = (n: number) => new Floats(new Float64Array(n), (k) => new Float64Array(k))

/** Colours of tufa left bare, whose walls show their blocks whatever a building's own stone. */
export const BARE_TUFA = new Set<THREE.Color>([C.tufa, C.retaining])

/** The least a face is across and high, metres, to be a wall and show its blocks: a column's is less. */
const WALL_FACE_M: [number, number] = [1.2, 1.4]

/** The highest level: a vertex's is stored as a share of it, beside its colour. */
export const LEVELS = LEVEL.generated

/** How many corners are built before `settle` packs them: some 30 MB of them at full precision. */
const SETTLE_CORNERS = 1 << 18

/** A mesh in the making: triangles with a base, a height above it, a normal and a colour. */
export class Builder {
  // Positions and the tops are kept at full precision until they are packed (`settle`):
  // `finish` works on them, and the footprints are taken from the tops.
  private pos = f64(1 << 16)
  private base = f32(1 << 14)
  private years = f32(1 << 16)
  /** The years of what is being built now: from, to, and a span part-built (from > to for none). */
  get dates() {
    return this.when
  }
  set dates(d: number[]) {
    const h = this.held
    this.when = h && d[1] === h.from ? [d[0], h.to, ...d.slice(2)] : d
  }
  private when = ALWAYS
  /**
   * While building works nobody has read the end of: what stands in their last year on
   * record (`from`) goes on standing as it was to the map's (`to`).
   */
  held: { from: number; to: number } | null = null
  /** How what is being built now is known (evidence.ts `LEVEL`), a triangle's in `levels`. */
  level = LEVEL.known
  private levels = f32(1 << 14)
  /** The stone of what is being built now, in the light and in shade (`STONE`). */
  face = STONE.stucco.face
  shade = STONE.stucco.shade
  /** The stone whose blocks the walls being built now show (`BLOCKS`); null for none. */
  blocks: number | null = null
  /** Whether the columns being built are fluted (`Frame.column`), or by how many flutes. */
  fluted: boolean | number = false
  private normal = f32(1 << 16)
  private colour = f32(1 << 16)
  /**
   * What a face is painted with in the shader (`skin` in `material`): its surface —
   * none, a building's front, its other walls, or tiled roof — the lot's kind and a
   * seed for it. A point's 4th to 6th values are its coordinates on that surface.
   */
  private skin = f32(1 << 16)
  look = 0
  /**
   * How much of a building stands while it is part-built (its years' third and
   * fourth values): the height it has risen to, metres over its ground, in its first
   * year and in its last — it rises between them a course at a time — or, for a
   * burnt shell, the height it is cut off at and -1. A vertex never part-built has
   * 1e5 for both. Set per monument once it is built (`finish`), or as it is built
   * (`rise`).
   */
  private part = f32(1 << 15)
  /** How what is being built now rises over its part-built years (`part`); null: it is not cut. */
  rise: [number, number] | null = null
  /** The works a monument is being built in, while it is (works.ts); null otherwise. */
  works: Works | null = null
  /** Whether what is being built now overshadows its neighbours (`Occlusion`). */
  occludes = true
  /**
   * Whether what is being built now spans the ground's own rises and falls, and is drawn
   * out with them whole: a bridge between its banks, a wall against a cut slope.
   */
  spansGround = false
  private topsOf = f64(1 << 16)
  /** The trees, each x, y, size, ground, kind and years (trees.ts `treeForm`). */
  trees: number[][] = []
  private ox: number
  private oy: number
  constructor(ox: number, oy: number) {
    this.ox = ox
    this.oy = oy
  }

  /** What has been packed (`settle`), in the order it was built, and how many corners that is. */
  private packed: Mesh[] = []
  private settled = 0
  private packedTops: Float32Array[] = []
  /** Where the tops packed so far lie, at full precision: x0, y0, x1, y1. */
  private over = [Infinity, Infinity, -Infinity, -Infinity]

  /**
   * Packs what has been built as the mesh keeps it, once there is enough of it to be worth
   * it: a corner takes some 90 bytes in the making and 35 in the mesh, and the city has
   * twenty million. What is packed can no longer be reached, so it is called between one
   * building and the next, when no `mark` before it is still to be used.
   */
  settle(least = SETTLE_CORNERS) {
    const n = this.pos.n / 3
    if (n >= least && n) {
      this.packed.push(this.pack())
      this.settled += n
      // One building in a hundred takes many times the room of the rest: it is not kept.
      const large = n > SETTLE_CORNERS * 2
      const all = [this.pos, this.base, this.years, this.normal, this.colour]
      for (const a of [...all, this.skin, this.part, this.levels])
        if (large) a.reset(1 << 14)
        else a.n = 0
    }
    if (this.topsOf.n < least && least) return
    const T = this.topsOf.a.subarray(0, this.topsOf.n)
    const over = this.over
    for (let i = 0; i < T.length; i += 11)
      for (const k of [0, 3, 6]) {
        over[0] = Math.min(over[0], T[i + k])
        over[1] = Math.min(over[1], T[i + k + 1])
        over[2] = Math.max(over[2], T[i + k])
        over[3] = Math.max(over[3], T[i + k + 1])
      }
    this.packedTops.push(new Float32Array(T))
    this.topsOf.n = 0
  }

  /**
   * Lets go of the room buildings are made in, once all are packed: as much as the largest
   * took, hundreds of megabytes.
   */
  private clear() {
    const all = [this.pos, this.base, this.years, this.normal, this.colour]
    for (const a of [...all, this.skin, this.part, this.levels, this.topsOf]) a.reset(1)
  }

  /** The tops of all that was built, packed, in runs, and the extent they lie in. */
  allTops() {
    this.settle(0)
    this.clear()
    return { runs: this.packedTops, over: this.over as [number, number, number, number] }
  }

  /** The tops of what overshadows, of what is not yet packed: triangles as x, y, height over the ground ×3, then its years. */
  get tops() {
    return this.topsOf.done()
  }
  /** The same, to be read at once: what is built next writes over it. */
  get topsNow() {
    return this.topsOf.a.subarray(0, this.topsOf.n)
  }
  /** How many numbers the tops not yet packed hold so far. */
  get topped() {
    return this.topsOf.n
  }

  /**
   * The height over its base, metres, a point `z` over it is drawn at. The ground is
   * drawn `EXAGGERATION` times its height, and what stands on it at its own; but what
   * runs below its base goes down as far as the ground beside it falls away.
   */
  private drawn(z: number) {
    return z < 0 || this.spansGround ? z * EXAGGERATION : z
  }

  /**
   * One triangle; points are [x, y, z above base], and the normal is its own. `base`
   * is the ground under all three, or under each (a long wall on sloping ground). A
   * rounded surface gives each point its own normal in `normals` (statues.ts), turned
   * the way the triangle winds. `looks` gives each point its own `look`: earth laid from
   * something built (0) out to the open ground (`ON_EARTH`), whose edge goes down with it.
   */
  tri(
    a: number[],
    b: number[],
    c: number[],
    base: number | number[],
    col: THREE.Color | THREE.Color[],
    normals?: number[][],
    looks?: number[],
  ) {
    const [az, bz, hz] = [this.drawn(a[2]), this.drawn(b[2]), this.drawn(c[2])]
    const ux = b[0] - a[0]
    const uy = b[1] - a[1]
    const uz = bz - az
    const vx = c[0] - a[0]
    const vy = c[1] - a[1]
    const vz = hz - az
    const cx = uy * vz - uz * vy
    const cy = uz * vx - ux * vz
    const cz = ux * vy - uy * vx
    const l = Math.hypot(cx, cy, cz) || 1
    const nx = cx / l
    const ny = cy / l
    const nz = cz / l
    const d = this.dates
    const pos = this.pos.take(9)
    const nrm = this.normal.take(9)
    const col3 = this.colour.take(9)
    const years = this.years.take(12)
    const skin = this.skin.take(12)
    const part = this.part.take(6)
    const b1 = this.base.take(3)
    const lv = this.levels.take(1)
    this.levels.a[lv] = this.level
    const look = this.look || this.blocksOn(a, b, c, nz, Array.isArray(col) ? col[0] : col)
    for (let k = 0; k < 3; k++) {
      const p = k === 0 ? a : k === 1 ? b : c
      const P = this.pos.a
      P[pos + k * 3] = p[0] - this.ox
      P[pos + k * 3 + 1] = p[1] - this.oy
      P[pos + k * 3 + 2] = k === 0 ? az : k === 1 ? bz : hz
      this.base.a[b1 + k] = typeof base === 'number' ? base : base[k]
      const Y = this.years.a
      Y[years + k * 4] = d[0]
      Y[years + k * 4 + 1] = d[1]
      Y[years + k * 4 + 2] = d[2]
      Y[years + k * 4 + 3] = d[3]
      const N = this.normal.a
      const own = normals?.[k]
      N[nrm + k * 3] = own ? own[0] : nx
      N[nrm + k * 3 + 1] = own ? own[1] : ny
      N[nrm + k * 3 + 2] = own ? own[2] : nz
      const C3 = this.colour.a
      const c3 = Array.isArray(col) ? col[k] : col
      C3[col3 + k * 3] = c3.r
      C3[col3 + k * 3 + 1] = c3.g
      C3[col3 + k * 3 + 2] = c3.b
      const S = this.skin.a
      S[skin + k * 4] = looks ? looks[k] : look
      S[skin + k * 4 + 1] = p[3] ?? 0
      S[skin + k * 4 + 2] = p[4] ?? 0
      S[skin + k * 4 + 3] = p[5] ?? 0
      this.part.a[part + k * 2] = this.rise ? this.rise[0] : 1e5
      this.part.a[part + k * 2 + 1] = this.rise ? this.rise[1] : 1e5
    }
    if (this.occludes && Math.abs(nz) > 0.3) {
      const t = this.topsOf.take(11)
      const T = this.topsOf.a
      T[t] = a[0]
      T[t + 1] = a[1]
      T[t + 2] = az
      T[t + 3] = b[0]
      T[t + 4] = b[1]
      T[t + 5] = bz
      T[t + 6] = c[0]
      T[t + 7] = c[1]
      T[t + 8] = hz
      T[t + 9] = d[0]
      T[t + 10] = d[1]
    }
  }

  /** The look of a triangle that is part of a wall or podium of a known building, or none. */
  private blocksOn(a: number[], b: number[], c: number[], nz: number, col: THREE.Color) {
    if (this.blocks === null || Math.abs(nz) > 0.02) return SKIN.none
    const kind = BARE_TUFA.has(col)
      ? BLOCKS.tufa
      : col === this.face || col === this.shade
        ? this.blocks
        : null
    if (kind === null) return SKIN.none
    const high = Math.max(a[2], b[2], c[2]) - Math.min(a[2], b[2], c[2])
    const across = Math.max(
      Math.hypot(b[0] - a[0], b[1] - a[1]),
      Math.hypot(c[0] - a[0], c[1] - a[1]),
      Math.hypot(c[0] - b[0], c[1] - b[1]),
    )
    if (across < WALL_FACE_M[0] || high < WALL_FACE_M[1]) return SKIN.none
    return SKIN.blocks * 10 + kind
  }

  quad(
    a: number[],
    b: number[],
    c: number[],
    d: number[],
    base: number | number[],
    col: THREE.Color,
  ) {
    if (typeof base === 'number') {
      this.tri(a, b, c, base, col)
      this.tri(a, c, d, base, col)
    } else {
      this.tri(a, b, c, [base[0], base[1], base[2]], col)
      this.tri(a, c, d, [base[0], base[2], base[3]], col)
    }
  }

  /** Vertical walls round a ring, from z0 to z1 (outward-facing for a CCW ring). */
  walls(
    ring: Pt[],
    z0: number,
    z1: number,
    base: number,
    col: THREE.Color,
    heights?: number[],
  ) {
    for (let i = 0; i + 1 < ring.length; i++) {
      const [a, b] = [ring[i], ring[i + 1]]
      const [ha, hb] = heights ? [heights[i], heights[i + 1]] : [z1, z1]
      this.quad(
        [a[0], a[1], z0],
        [b[0], b[1], z0],
        [b[0], b[1], hb],
        [a[0], a[1], ha],
        base,
        col,
      )
    }
  }

  /** A box on an oriented rectangle with a gable or hipped roof, or none. */
  block(
    cx: number,
    cy: number,
    angle: number,
    w: number,
    d: number,
    z0: number,
    h: number,
    roof: 'gable' | 'hip' | 'flat',
    base: number,
    wall: THREE.Color,
    top: THREE.Color,
    eave = 0,
    pitchK = 0.27,
  ) {
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const at = (x: number, y: number, z: number) => [
      cx + x * c - y * s,
      cy + x * s + y * c,
      z,
    ]
    let [hw, hd] = [w / 2, d / 2]
    const corners = [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ]
    for (let i = 0; i < 4; i++) {
      const [a, b] = [corners[i], corners[(i + 1) % 4]]
      this.quad(
        at(a[0], a[1], z0),
        at(b[0], b[1], z0),
        at(b[0], b[1], h),
        at(a[0], a[1], h),
        base,
        wall,
      )
    }
    // The ridge runs along the longer side, as a Roman roof's does; the roof
    // overhangs the walls by `eave`.
    const pitch = Math.min(w, d) * pitchK
    const along = d >= w
    if (roof === 'flat') {
      this.quad(at(-hw, -hd, h), at(hw, -hd, h), at(hw, hd, h), at(-hw, hd, h), base, top)
      return
    }
    hw += eave
    hd += eave
    const r = h + pitch
    const e = roof === 'hip' ? Math.min(w, d) / 2 : 0
    if (along) {
      const [r0, r1] = [at(0, -hd + e, r), at(0, hd - e, r)]
      this.quad(at(-hw, -hd, h), at(-hw, hd, h), r1, r0, base, top)
      this.quad(at(hw, hd, h), at(hw, -hd, h), r0, r1, base, top)
      this.tri(at(hw, -hd, h), at(-hw, -hd, h), r0, base, roof === 'hip' ? top : wall)
      this.tri(at(-hw, hd, h), at(hw, hd, h), r1, base, roof === 'hip' ? top : wall)
    } else {
      const [r0, r1] = [at(-hw + e, 0, r), at(hw - e, 0, r)]
      this.quad(at(hw, -hd, h), at(-hw, -hd, h), r0, r1, base, top)
      this.quad(at(-hw, hd, h), at(hw, hd, h), r1, r0, base, top)
      this.tri(at(-hw, -hd, h), at(-hw, hd, h), r0, base, roof === 'hip' ? top : wall)
      this.tri(at(hw, hd, h), at(hw, -hd, h), r1, base, roof === 'hip' ? top : wall)
    }
  }

  /** An n-sided upright prism: a column, a drum, a round podium. */
  prism(
    cx: number,
    cy: number,
    r: number,
    z0: number,
    z1: number,
    sides: number,
    base: number,
    col: THREE.Color,
    cap = true,
  ) {
    const ring: Pt[] = []
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2
      ring.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
    }
    this.walls(ring, z0, z1, base, col)
    if (cap)
      for (let k = 0; k < sides; k++)
        this.tri(
          [cx, cy, z1],
          [ring[k][0], ring[k][1], z1],
          [ring[k + 1][0], ring[k + 1][1], z1],
          base,
          col,
        )
  }

  /** A cone over a circle: a round temple's roof. */
  cone(
    cx: number,
    cy: number,
    r: number,
    z0: number,
    h: number,
    sides: number,
    base: number,
    col: THREE.Color,
  ) {
    for (let k = 0; k < sides; k++) {
      const [a0, a1] = [(k / sides) * Math.PI * 2, ((k + 1) / sides) * Math.PI * 2]
      this.tri(
        [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, z0],
        [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, z0],
        [cx, cy, z0 + h],
        base,
        col,
      )
    }
  }

  /** A column: an eight-sided shaft with a square block for its capital. */
  column(x: number, y: number, r: number, z0: number, z1: number, base: number) {
    this.prism(x, y, r, z0, z1 - r * 0.6, 8, base, this.face, false)
    this.block(
      x,
      y,
      0,
      r * 2.6,
      r * 2.6,
      z1 - r * 0.6,
      z1,
      'flat',
      base,
      this.face,
      this.face,
    )
  }

  /**
   * One bay of an aqueduct's arcade, from pier `a` to pier `b` (x, y, ground, the
   * underside of the channel — all metres), as the Marcia's were built (Ashby 1935,
   * pp. 131–139): a semicircular arch springing between the two piers, ringed with
   * voussoirs of grey peperino, its spandrels of yellow tufa up to a peperino
   * string-course under the channel, and its underside in the shade of the vault.
   */
  arch(a: number[], b: number[], d: ArcadeSize, base: number) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (L < d.pier + 1) return
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
    const n = [-u[1], u[0]]
    const t = d.width / 2
    const [s0, s1] = [d.pier / 2, L - d.pier / 2]
    const r = (s1 - s0) / 2
    const deck = (s: number) => a[3] + ((b[3] - a[3]) * s) / L - base
    const ground = Math.min(a[2], b[2]) - base
    // The arch's crown sits the voussoirs and a course of masonry below the channel;
    // where the ground is too high for a full semicircle the arch is lower.
    const crown = Math.min(deck(s0), deck(s1)) - d.band
    const spring = Math.max(ground + 0.4, crown - r)
    const rise = crown - spring
    const ring = Math.min(VOUSSOIR_M, d.band * 0.6)
    const at = (s: number, z: number, side: number, proud = 0) => [
      a[0] + u[0] * s + n[0] * (t + proud) * side,
      a[1] + u[1] * s + n[1] * (t + proud) * side,
      z,
    ]
    const N = 12
    const arc = (extra: number) =>
      Array.from({ length: N + 1 }, (_, k) => {
        const ang = Math.PI * (1 - k / N)
        return [
          s0 + r + Math.cos(ang) * (r + extra),
          spring + Math.sin(ang) * (rise + extra),
        ]
      })
    const inner = arc(0)
    const outer = arc(ring)
    const top = (s: number) => deck(Math.min(Math.max(s, 0), L)) - STRING_M
    for (const side of [-1, 1]) {
      for (let k = 0; k < N; k++) {
        const [p, q, P, Q] = [inner[k], inner[k + 1], outer[k], outer[k + 1]]
        // The voussoirs, a hair proud of the face.
        this.quad(
          at(p[0], p[1], side, 0.03),
          at(q[0], q[1], side, 0.03),
          at(Q[0], Q[1], side, 0.03),
          at(P[0], P[1], side, 0.03),
          base,
          C.peperino,
        )
        // The spandrel, from the voussoirs up to the string-course.
        this.quad(
          at(P[0], P[1], side),
          at(Q[0], Q[1], side),
          at(Q[0], top(Q[0]), side),
          at(P[0], top(P[0]), side),
          base,
          C.tufaYellow,
        )
      }
      // The spandrel over the piers' halves, beside the voussoirs.
      this.quad(
        at(0, spring, side),
        at(outer[0][0], spring, side),
        at(outer[0][0], top(outer[0][0]), side),
        at(0, top(0), side),
        base,
        C.tufaYellow,
      )
      this.quad(
        at(outer[N][0], spring, side),
        at(L, spring, side),
        at(L, top(L), side),
        at(outer[N][0], top(outer[N][0]), side),
        base,
        C.tufaYellow,
      )
      // The string-course: a peperino band under the channel, standing a little proud.
      this.quad(
        at(0, deck(0) - STRING_M, side, 0.12),
        at(L, deck(L) - STRING_M, side, 0.12),
        at(L, deck(L), side, 0.12),
        at(0, deck(0), side, 0.12),
        base,
        C.peperino,
      )
    }
    // The underside of the arch, in the shade of its own vault.
    for (let k = 0; k < N; k++) {
      const [p, q] = [inner[k], inner[k + 1]]
      this.quad(
        at(p[0], p[1], -1),
        at(q[0], q[1], -1),
        at(q[0], q[1], 1),
        at(p[0], p[1], 1),
        base,
        C.aqueductShade,
      )
    }
  }

  /** A pier of an arcade at (x, y), of bossed tufa, from below its ground up to where its arches spring. */
  pier(p: number[], u: number[], d: ArcadeSize, top: number) {
    const angle = Math.atan2(u[1], u[0])
    const spring = Math.max(p[2] + 0.4, top - d.band - d.span / 2)
    this.block(
      p[0],
      p[1],
      angle,
      d.pier,
      d.width,
      -3,
      spring - p[2],
      'flat',
      p[2],
      C.tufaPier,
      C.tufaPier,
    )
    // An impost where the arches spring: a peperino band a little proud of the pier.
    if (spring - p[2] > 1.5)
      this.block(
        p[0],
        p[1],
        angle,
        d.pier + 0.25,
        d.width + 0.25,
        spring - p[2] - 0.35,
        spring - p[2],
        'flat',
        p[2],
        C.peperino,
        C.peperino,
      )
  }

  /**
   * An aqueduct's channel on its arcade or wall, from `a` to `b` (x, y, ground, its
   * underside), `h` high: a covered stone conduit, its cover slabs a little proud.
   */
  channel(
    a: number[],
    b: number[],
    width: number,
    z0: number,
    h: number,
    base: number,
    col: THREE.Color,
    cap: THREE.Color,
  ) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (L < 0.1) return
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
    const n = [-u[1], u[0]]
    const at = (s: number, side: number, z: number, w: number) => [
      a[0] + u[0] * s + n[0] * w * side,
      a[1] + u[1] * s + n[1] * w * side,
      z,
    ]
    const zA = a[3] - base + z0
    const zB = b[3] - base + z0
    const w = width / 2
    for (const side of [-1, 1])
      this.quad(
        at(0, side, zA, w),
        at(L, side, zB, w),
        at(L, side, zB + h, w),
        at(0, side, zA + h, w),
        base,
        col,
      )
    // The cover slabs, overhanging a hand's breadth.
    const c = w + 0.15
    this.quad(
      at(0, -1, zA + h, c),
      at(L, -1, zB + h, c),
      at(L, 1, zB + h, c),
      at(0, 1, zA + h, c),
      base,
      cap,
    )
    for (const side of [-1, 1])
      this.quad(
        at(0, side, zA + h, c),
        at(L, side, zB + h, c),
        at(L, side, zB + h + 0.25, c),
        at(0, side, zA + h + 0.25, c),
        base,
        cap,
      )
    this.quad(
      at(0, -1, zA + h + 0.25, c),
      at(L, -1, zB + h + 0.25, c),
      at(L, 1, zB + h + 0.25, c),
      at(0, 1, zA + h + 0.25, c),
      base,
      cap,
    )
  }

  /**
   * A bank of earth over an aqueduct's end at `end` (x, y, ground), away from `next`:
   * from the top of its channels, `h` over the ground, sloping down to the ground
   * over twice its height, as a channel is covered where it goes underground.
   */
  bank(end: number[], next: number[], width: number, h: number) {
    const L = Math.hypot(end[0] - next[0], end[1] - next[1]) || 1
    const u = [(end[0] - next[0]) / L, (end[1] - next[1]) / L]
    const n = [-u[1], u[0]]
    const run = Math.max(3, h * 2)
    const w = width / 2
    const at = (s: number, side: number, z: number, spread = 0) => [
      end[0] + u[0] * s + n[0] * (w + spread) * side,
      end[1] + u[1] * s + n[1] * (w + spread) * side,
      z,
    ]
    const g = end[2]
    const top = h
    // The slope, a little wider at its foot, and its two flanks.
    this.quad(
      at(-0.5, -1, top),
      at(-0.5, 1, top),
      at(run, 1, -0.2, 1.5),
      at(run, -1, -0.2, 1.5),
      g,
      C.earthBank,
    )
    for (const side of [-1, 1])
      this.tri(
        at(-0.5, side, top),
        at(run, side, -0.2, 1.5),
        at(-0.5, side, -1),
        g,
        C.earthBankShade,
      )
  }

  /** A low round mound of earth at (x, y) on the ground `base`: a shaft's spoil heap, grassed over. */
  mound(x: number, y: number, base: number, r: number, h: number, col = C.mound) {
    const sides = 10
    // Two tiers, so it reads as a soft dome rather than a cone.
    const ring = (rr: number, z: number) =>
      Array.from({ length: sides + 1 }, (_, k) => {
        const a = (k / sides) * Math.PI * 2
        return [x + Math.cos(a) * rr, y + Math.sin(a) * rr, z]
      })
    const [foot, shoulder] = [ring(r, -0.3), ring(r * 0.55, h * 0.75)]
    for (let k = 0; k < sides; k++) {
      this.quad(foot[k], foot[k + 1], shoulder[k + 1], shoulder[k], base, col)
      this.tri(shoulder[k], shoulder[k + 1], [x, y, h], base, col)
    }
  }

  /**
   * A garden's ground, `z` over `base`: a quad painted with beds and paths. A corner
   * carries how far it lies along and across, metres, and both the garden's sizes in
   * one number: the length in tenths before the point, the breadth in tenths after it.
   */
  beds(q: Pt[], z: number, base: number) {
    const [W, D] = [
      Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]),
      Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]),
    ]
    const size = Math.round(W * 10) + Math.round(D * 10) / 1000
    const look = this.look
    this.look = SKIN.beds * 10
    const [a, b, c, d] = [
      [0, 0],
      [W, 0],
      [W, D],
      [0, D],
    ].map(([u, v], i) => [q[i][0], q[i][1], z, u, v, size])
    this.quad(a, b, c, d, base, C.garden)
    this.look = look
  }

  /**
   * A tree (trees.ts), standing for the years being built: its kind, its size, the ground
   * under it, and how far `up` from that it is planted, on a terrace or a mound.
   */
  tree(kind: number, x: number, y: number, r: number, base: number, up = 0) {
    // A part of a work not standing in any year has none (works.ts).
    if (this.dates[0] > this.dates[1]) return
    this.trees.push([x, y, r, base, kind, this.dates[0], this.dates[1], this.level, up])
  }

  /** What a tree's crown, half-width `R` and `z` up, overshadows (`tops`): a square of it. */
  overshadow(x: number, y: number, R: number, z: number, from: number, to: number) {
    const w = R * 0.8
    const at = [
      [x - w, y - w, z],
      [x + w, y - w, z],
      [x + w, y + w, z],
      [x - w, y + w, z],
    ]
    for (const [p, q, s] of [
      [0, 1, 2],
      [0, 2, 3],
    ]) {
      const t = this.topsOf.take(11)
      this.topsOf.a.set([...at[p], ...at[q], ...at[s], from, to], t)
    }
  }

  /**
   * A retaining wall along `pts` (x, y and the height of its top), its middle on the line
   * and its corners mitred: from a metre under `base` to a coping that runs unbroken.
   */
  retainer(
    pts: number[][],
    thick: number,
    base: number,
    wall: THREE.Color,
    top: THREE.Color,
  ) {
    const dir = (i: number) => {
      const [a, c] = [pts[i], pts[i + 1]]
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1
      return [(c[0] - a[0]) / L, (c[1] - a[1]) / L]
    }
    // Each point's two edges, on the line that halves the stretches either side of it.
    const edge = (half: number) =>
      pts.map((p, i) => {
        const [a, c] = [dir(Math.max(0, i - 1)), dir(Math.min(pts.length - 2, i))]
        const m = [a[0] + c[0], a[1] + c[1]]
        const L = Math.hypot(m[0], m[1]) || 1
        const k = half / Math.max(0.5, L / 2)
        return [p[0] - (m[1] / L) * k, p[1] + (m[0] / L) * k]
      })
    const cap = 0.35
    const [l, r, cl, cr] = [thick / 2, -thick / 2, thick / 2 + 0.12, -thick / 2 - 0.12].map(
      edge,
    )
    const at = (p: number[], z: number) => [p[0], p[1], z]
    const end = (i: number, flip: boolean) => {
      const [p, q] = flip ? [r[i], l[i]] : [l[i], r[i]]
      const z = pts[i][2]
      this.quad(at(p, -1), at(q, -1), at(q, z), at(p, z), base, wall)
    }
    end(0, false)
    end(pts.length - 1, true)
    for (let i = 0; i + 1 < pts.length; i++) {
      const [z, y] = [pts[i][2], pts[i + 1][2]]
      this.quad(
        at(r[i], -1),
        at(r[i + 1], -1),
        at(r[i + 1], y - cap),
        at(r[i], z - cap),
        base,
        wall,
      )
      this.quad(
        at(l[i + 1], -1),
        at(l[i], -1),
        at(l[i], z - cap),
        at(l[i + 1], y - cap),
        base,
        wall,
      )
      this.quad(
        at(cr[i], z - cap),
        at(cr[i + 1], y - cap),
        at(cr[i + 1], y),
        at(cr[i], z),
        base,
        top,
      )
      this.quad(
        at(cl[i + 1], y - cap),
        at(cl[i], z - cap),
        at(cl[i], z),
        at(cl[i + 1], y),
        base,
        top,
      )
      this.quad(at(cr[i], z), at(cr[i + 1], y), at(cl[i + 1], y), at(cl[i], z), base, top)
    }
  }

  /**
   * A building on its lot (pipeline city.ts), corners front left, front right, back
   * right, back left. Walls round it, and a low tiled roof whose ridge runs along
   * the middle of the lot parallel to the street, at the same height for the same
   * depth: a row of lots of one height makes one long roof, and the rows round a
   * block meet on the mitred corners, hipped. Where a neighbour is lower, or there
   * is none, the gable end shows. `pitch` is the roof's rise over run; a
   * `thatch`ed one is drawn without tiles.
   */
  lot(
    q: Pt[],
    h: number,
    base: number,
    wall: THREE.Color,
    tiles: THREE.Color,
    roof = ROOF.along,
    pitch = 0.36,
    eave = 0.4,
    thatch = false,
  ) {
    const [f0, f1, b1, b0] = q
    const lot = this.look
    const as = (surface: number) =>
      (this.look = thatch && surface === SKIN.roof ? 0 : surface * 10 + lot)
    // Each wall with its own coordinates: along it from its left end, its length, and
    // the height of its eaves; the front to the street, the others behind.
    const side = (a: Pt, c: Pt, surface: number) => {
      const len = Math.hypot(c[0] - a[0], c[1] - a[1])
      as(surface)
      this.quad(
        [a[0], a[1], -FOOTING, 0, len, h],
        [c[0], c[1], -FOOTING, len, len, h],
        [c[0], c[1], h, len, len, h],
        [a[0], a[1], h, 0, len, h],
        base,
        wall,
      )
    }
    side(f0, f1, SKIN.front)
    side(f1, b1, SKIN.wall)
    side(b1, b0, SKIN.wall)
    side(b0, f0, SKIN.wall)
    const L = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]) || 1
    const u: Pt = [(f1[0] - f0[0]) / L, (f1[1] - f0[1]) / L]
    const n: Pt = [-u[1], u[0]]
    // Depth measured square to the street, so a mitred corner lot keeps the ridge level.
    const depth = (f: Pt, b: Pt) => (b[0] - f[0]) * n[0] + (b[1] - f[1]) * n[1]
    const deep = Math.max(1, (depth(f0, b0) + depth(f1, b1)) / 2)
    // A point on a wall (`at` along it, of `len`) or on the roof (`across` its tiles'
    // rows, `down` from the ridge, of `run` to the eaves).
    const w = (p: Pt, zz: number, at: number, len: number) => [p[0], p[1], zz, at, len, h]
    const t = (p: number[], across: number, down: number, run: number) => [
      p[0],
      p[1],
      p[2],
      across,
      down,
      run,
    ]
    const z = (p: Pt, zz: number) => [p[0], p[1], zz]
    const mid = (a: Pt, b: Pt, zz: number) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, zz]
    const sideB = Math.hypot(b0[0] - f0[0], b0[1] - f0[1])
    const sideF = Math.hypot(b1[0] - f1[0], b1[1] - f1[1])
    try {
      if (roof === ROOF.flat) {
        // A terrace behind a low parapet.
        as(SKIN.none)
        this.quad(z(f0, h), z(f1, h), z(b1, h), z(b0, h), base, tiles)
        return
      }
      if (roof === ROOF.lean) {
        // One slope from the street front down to the back.
        const top = h + pitch * deep * 0.6
        as(SKIN.front)
        this.quad(
          w(f0, h, 0, L),
          w(f1, h, L, L),
          w(f1, top, L, L),
          w(f0, top, 0, L),
          base,
          wall,
        )
        as(SKIN.wall)
        this.tri(
          w(f0, h, sideB, sideB),
          w(f0, top, sideB, sideB),
          w(b0, h, 0, sideB),
          base,
          wall,
        )
        this.tri(
          w(f1, h, 0, sideF),
          w(b1, h, sideF, sideF),
          w(f1, top, 0, sideF),
          base,
          wall,
        )
        as(SKIN.roof)
        this.quad(
          t(z(f0, top), 0, 0, deep),
          t(z(f1, top), L, 0, deep),
          t(z(b1, h), L, deep, deep),
          t(z(b0, h), 0, deep, deep),
          base,
          tiles,
        )
        return
      }
      if (roof === ROOF.across) {
        // The ridge from front to back, the gable to the street.
        const ridge = h + pitch * (L / 2)
        const [rf, rb] = [mid(f0, f1, ridge), mid(b0, b1, ridge)]
        as(SKIN.roof)
        this.quad(
          t(z(f0, h), 0, L / 2, L / 2),
          t(rf, 0, 0, L / 2),
          t(rb, deep, 0, L / 2),
          t(z(b0, h), deep, L / 2, L / 2),
          base,
          tiles,
        )
        this.quad(
          t(rf, 0, 0, L / 2),
          t(z(f1, h), 0, L / 2, L / 2),
          t(z(b1, h), deep, L / 2, L / 2),
          t(rb, deep, 0, L / 2),
          base,
          tiles,
        )
        as(SKIN.front)
        this.tri(w(f0, h, 0, L), w(f1, h, L, L), [...rf, L / 2, L, h], base, wall)
        as(SKIN.wall)
        this.tri(w(b1, h, 0, L), w(b0, h, L, L), [...rb, L / 2, L, h], base, wall)
        return
      }
      const ridge = h + pitch * (deep / 2)
      // A hipped end draws the ridge in by half the depth, so its slope is as steep as
      // the others, and its eaves come round the end.
      const [hl, hr] = [
        roof === ROOF.hip || roof === ROOF.hipLeft,
        roof === ROOF.hip || roof === ROOF.hipRight,
      ]
      const inset = Math.min(deep / 2, hl && hr ? L * 0.48 : L * 0.9)
      const along = (p: number[], s: number) => [p[0] + u[0] * s, p[1] + u[1] * s, p[2]]
      const r0 = along(mid(f0, b0, ridge), hl ? inset : 0)
      const r1 = along(mid(f1, b1, ridge), hr ? -inset : 0)
      const [i0, i1] = [hl ? inset : 0, hr ? L - inset : L]
      const [e0, e1] = [hl ? -eave : 0, hr ? eave : 0]
      const out = (p: Pt, s: number, e: number) => [
        p[0] + n[0] * s + u[0] * e,
        p[1] + n[1] * s + u[1] * e,
        h - pitch * eave,
      ]
      const run = deep / 2 + eave
      const [cf0, cf1] = [out(f0, -eave, e0), out(f1, -eave, e1)]
      const [cb0, cb1] = [out(b0, eave, e0), out(b1, eave, e1)]
      as(SKIN.roof)
      this.quad(
        t(cf0, e0, run, run),
        t(cf1, L + e1, run, run),
        t(r1, i1, 0, run),
        t(r0, i0, 0, run),
        base,
        tiles,
      )
      this.quad(
        t(r0, i0, 0, run),
        t(r1, i1, 0, run),
        t(cb1, L + e1, run, run),
        t(cb0, e0, run, run),
        base,
        tiles,
      )
      if (hl)
        this.tri(
          t(cb0, 0, run, run),
          t(cf0, 2 * run, run, run),
          t(r0, run, 0, run),
          base,
          tiles,
        )
      if (hr)
        this.tri(
          t(cf1, 0, run, run),
          t(cb1, 2 * run, run, run),
          t(r1, run, 0, run),
          base,
          tiles,
        )
      as(SKIN.wall)
      if (!hl)
        this.tri(
          w(f0, h, sideB, sideB),
          [...r0, sideB / 2, sideB, h],
          w(b0, h, 0, sideB),
          base,
          wall,
        )
      if (!hr)
        this.tri(
          w(f1, h, 0, sideF),
          w(b1, h, sideF, sideF),
          [...r1, sideF / 2, sideF, h],
          base,
          wall,
        )
    } finally {
      this.look = 0
    }
  }

  /**
   * A colonnaded walk round a garden, corners as a lot's: a wall along its front, open
   * columns along its back, and a roof falling from the one to the other. `h` is the
   * columns' height, near the walk's width (Vitruvius 6.3.7). One before a building's rooms
   * is not `backed`: its wall is theirs, with their doors.
   */
  walk(
    q: Pt[],
    h: number,
    base: number,
    wall: THREE.Color,
    tiles: THREE.Color,
    col: THREE.Color,
    backed = true,
  ) {
    const [f0, f1, b1, b0] = q
    const kind = this.look
    const L = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]) || 1
    // Square to its wall, since its ends may be mitred into the next walk's.
    const deep =
      Math.abs((b0[0] - f0[0]) * (f1[1] - f0[1]) - (b0[1] - f0[1]) * (f1[0] - f0[0])) / L
    const top = h + 0.3 * deep
    const at = (p: Pt, z: number) => [p[0], p[1], z]
    this.look = 0
    if (backed) {
      this.quad(at(f0, -FOOTING), at(f1, -FOOTING), at(f1, top), at(f0, top), base, wall)
      this.quad(at(f1, 0), at(f0, 0), at(f0, top), at(f1, top), base, wall)
    }
    // Its floor's edges, where the terrace stands over lower ground.
    this.quad(at(f1, -FOOTING), at(b1, -FOOTING), at(b1, 0.15), at(f1, 0.15), base, wall)
    this.quad(at(b0, -FOOTING), at(f0, -FOOTING), at(f0, 0.15), at(b0, 0.15), base, wall)
    this.quad(at(b1, -FOOTING), at(b0, -FOOTING), at(b0, 0.15), at(b1, 0.15), base, wall)
    this.quad(at(f0, 0.15), at(f1, 0.15), at(b1, 0.15), at(b0, 0.15), base, C.terrace)
    // The architrave the columns carry, seen from the garden.
    this.quad(at(b1, h - 0.35), at(b0, h - 0.35), at(b0, h), at(b1, h), base, wall)
    this.look = SKIN.roof * 10 + kind
    this.quad(
      [f0[0], f0[1], top, 0, 0, deep],
      [f1[0], f1[1], top, L, 0, deep],
      [b1[0], b1[1], h, L, deep, deep],
      [b0[0], b0[1], h, 0, deep, deep],
      base,
      tiles,
    )
    this.look = 0
    const n = Math.max(1, Math.round(Math.hypot(b1[0] - b0[0], b1[1] - b0[1]) / 2.4))
    for (let k = 0; k <= n; k++)
      this.prism(
        b0[0] + ((b1[0] - b0[0]) * k) / n,
        b0[1] + ((b1[1] - b0[1]) * k) / n,
        0.2,
        0,
        h - 0.35,
        6,
        base,
        col,
        false,
      )
    this.look = kind
  }

  /**
   * Upper floors that stand `out` over the street, along a front `f0`–`f1` under a
   * ridge along it: from `z` up to the eaves, which come down with the roof's slope.
   * The front goes on being painted as the wall behind it is (`SKIN.front`).
   */
  overhang(
    f0: Pt,
    f1: Pt,
    out: number,
    z: number,
    h: number,
    base: number,
    wall: THREE.Color,
    tiles: THREE.Color,
    pitch = 0.36,
    eave = 0.4,
  ) {
    const lot = this.look
    const L = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]) || 1
    const u: Pt = [(f1[0] - f0[0]) / L, (f1[1] - f0[1]) / L]
    const p = (f: Pt, o: number): Pt => [f[0] + u[1] * o, f[1] - u[0] * o]
    const [a, c] = [p(f0, out), p(f1, out)]
    const top = h - pitch * out
    this.look = SKIN.front * 10 + lot
    this.quad(
      [a[0], a[1], z, 0, L, top],
      [c[0], c[1], z, L, L, top],
      [c[0], c[1], top, L, L, top],
      [a[0], a[1], top, 0, L, top],
      base,
      wall,
    )
    this.look = 0
    this.quad(
      [f0[0], f0[1], z],
      [a[0], a[1], z],
      [a[0], a[1], top],
      [f0[0], f0[1], h],
      base,
      wall,
    )
    this.quad(
      [c[0], c[1], z],
      [f1[0], f1[1], z],
      [f1[0], f1[1], h],
      [c[0], c[1], top],
      base,
      wall,
    )
    this.quad(
      [f0[0], f0[1], z],
      [f1[0], f1[1], z],
      [c[0], c[1], z],
      [a[0], a[1], z],
      base,
      C.timber,
    )
    // The roof carried on down over it, from the eaves it had.
    const [e0, e1] = [p(f0, eave), p(f1, eave)]
    const [g0, g1] = [p(f0, out + eave), p(f1, out + eave)]
    const lo = h - pitch * (out + eave)
    const run = 100
    this.look = SKIN.roof * 10 + lot
    this.quad(
      [g0[0], g0[1], lo, 0, run, run],
      [g1[0], g1[1], lo, L, run, run],
      [e1[0], e1[1], h - pitch * eave, L, run - out, run],
      [e0[0], e0[1], h - pitch * eave, 0, run - out, run],
      base,
      tiles,
    )
    this.look = lot
  }

  /**
   * A timber balcony hung along a street front `f0`–`f1` at height `z`: its floor and
   * its parapet of boards, standing out over the street by `out`.
   */
  balcony(f0: Pt, f1: Pt, z: number, out: number, base: number, wood: THREE.Color) {
    const L = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]) || 1
    const u: Pt = [(f1[0] - f0[0]) / L, (f1[1] - f0[1]) / L]
    this.block(
      (f0[0] + f1[0]) / 2 + u[1] * (out / 2),
      (f0[1] + f1[1]) / 2 - u[0] * (out / 2),
      Math.atan2(u[1], u[0]),
      L,
      out,
      z - 0.2,
      z + 0.95,
      'flat',
      base,
      wood,
      wood,
    )
  }

  /** The capitals built (capitals.ts), whose carving is drawn close in. */
  capitals: Built[] = []

  /** A capital, its top `top` over its ground, its frame's `across` as long as its column is thick. */
  capital(
    order: Built['order'],
    [x, y]: Pt,
    top: number,
    ground: number,
    across: [number, number],
    col: THREE.Color,
  ) {
    this.capitals.push({
      order,
      at: this.mark() - 1,
      x,
      y,
      top: this.drawn(top),
      ground,
      across,
      colour: [col.r, col.g, col.b],
      level: this.level,
      dates: [...this.dates],
      part: this.rise ? [this.rise[0], this.rise[1]] : [1e5, 1e5],
    })
  }

  /** Where the vertices built from now on start, for `finish`. */
  mark() {
    return this.settled + this.pos.n / 3
  }

  /** Where a `mark` is among the corners not yet packed. */
  private since(mark: number) {
    if (mark < this.settled) throw new Error('What was built there is already packed')
    return mark - this.settled
  }

  /** The height of the highest vertex built since `from`, over its ground. */
  topSince(from: number) {
    const P = this.pos.a
    let top = 0
    for (let i = this.since(from); i < this.pos.n / 3; i++)
      top = Math.max(top, P[i * 3 + 2])
    return top
  }

  /** Sets how what was built since `from` rises over its part-built years (`rise`). */
  riseSince(from: number, rise: [number, number]) {
    const Q = this.part.a
    for (let i = this.since(from); i < this.pos.n / 3; i++) {
      Q[i * 2] = rise[0]
      Q[i * 2 + 1] = rise[1]
    }
    for (const c of this.capitals) if (c.at >= from) c.part = [...rise]
  }

  /**
   * Sets how much of what was built since `from` stands while part-built: `share` of
   * its full height, as works rising or a shell left by fire (`burnt`).
   */
  finish(from: number, share: number, burnt: boolean) {
    const [P, Q, n] = [this.pos.a, this.part.a, this.pos.n / 3]
    const start = this.since(from)
    let top = 0
    for (let i = start; i < n; i++) top = Math.max(top, P[i * 3 + 2])
    for (let i = start; i < n; i++) {
      Q[i * 2] = top * share
      Q[i * 2 + 1] = burnt ? -1 : top * share
    }
    for (const c of this.capitals)
      if (c.at >= from) c.part = [top * share, burnt ? -1 : top * share]
  }

  /**
   * Stores once what a building repeats from one of its forms to the next, of what was
   * built since `from`, its forms in the order of their years: a triangle the same in
   * two forms that follow on from each other is kept as one, standing for the years of
   * both, and one that never stands is dropped. What is drawn in any year is the same.
   */
  mergeForms(from: number) {
    const start = this.since(from)
    const n = this.pos.n / 3
    const [P, G, Y, Q] = [this.pos.a, this.base.a, this.years.a, this.part.a]
    const V = this.levels.a
    const [N, K, S] = [this.normal.a, this.colour.a, this.skin.a]
    const same = (i: number, j: number) => {
      if (V[i / 3] !== V[j / 3]) return false
      for (let c = 0; c < 9; c++) if (P[i * 3 + c] !== P[j * 3 + c]) return false
      for (let c = 0; c < 3; c++) if (G[i + c] !== G[j + c]) return false
      for (let c = 0; c < 9; c++)
        if (N[i * 3 + c] !== N[j * 3 + c] || K[i * 3 + c] !== K[j * 3 + c]) return false
      for (let c = 0; c < 12; c++) if (S[i * 4 + c] !== S[j * 4 + c]) return false
      return true
    }
    const partBuilt = (i: number) => Y[i * 4 + 2] <= Y[i * 4 + 3]
    const samePart = (i: number, j: number) => {
      for (let k = 0; k < 6; k++) if (Q[i * 2 + k] !== Q[j * 2 + k]) return false
      return Y[i * 4 + 2] === Y[j * 4 + 2] && Y[i * 4 + 3] === Y[j * 4 + 3]
    }
    // The triangles kept, by a number made of their corners: the first of each number, the
    // last, and after each the next, so that they are looked through in order.
    let size = 1024
    while (size < (n - start) / 3) size *= 2
    const heads = new Int32Array(size).fill(-1)
    const tails = new Int32Array(size)
    const nexts = new Int32Array((n - start) / 3).fill(-1)
    const bits = new Float32Array(9)
    const word = new Int32Array(bits.buffer)
    let to = start
    for (let i = start; i < n; i += 3) {
      const first = Y[i * 4]
      const last = Y[i * 4 + 1]
      if (first > last) continue
      for (let c = 0; c < 9; c++) bits[c] = P[i * 3 + c]
      let key = 0
      for (let c = 0; c < 9; c++) key = (Math.imul(key, 31) + word[c]) | 0
      const slot = (key ^ (key >>> 15)) & (size - 1)
      // One span part-built is all a triangle can hold: that of either form, or of both.
      let j = heads[slot]
      while (
        j >= 0 &&
        !(
          Y[j * 4 + 1] + 1 === first &&
          same(j, i) &&
          (!partBuilt(j) || !partBuilt(i) || samePart(j, i))
        )
      )
        j = nexts[(j - start) / 3]
      if (j >= 0) {
        const span = partBuilt(i)
        for (let v = 0; v < 3; v++) {
          Y[(j + v) * 4 + 1] = last
          if (!span) continue
          Y[(j + v) * 4 + 2] = Y[(i + v) * 4 + 2]
          Y[(j + v) * 4 + 3] = Y[(i + v) * 4 + 3]
          Q[(j + v) * 2] = Q[(i + v) * 2]
          Q[(j + v) * 2 + 1] = Q[(i + v) * 2 + 1]
        }
        continue
      }
      if (to !== i) {
        for (let c = 0; c < 9; c++) {
          P[to * 3 + c] = P[i * 3 + c]
          N[to * 3 + c] = N[i * 3 + c]
          K[to * 3 + c] = K[i * 3 + c]
        }
        for (let c = 0; c < 12; c++) {
          S[to * 4 + c] = S[i * 4 + c]
          Y[to * 4 + c] = Y[i * 4 + c]
        }
        for (let c = 0; c < 6; c++) Q[to * 2 + c] = Q[i * 2 + c]
        for (let c = 0; c < 3; c++) G[to + c] = G[i + c]
        V[to / 3] = V[i / 3]
      }
      if (heads[slot] < 0) heads[slot] = to
      else nexts[(tails[slot] - start) / 3] = to
      tails[slot] = to
      to += 3
    }
    free(heads, tails, nexts)
    for (const [a, size] of [
      [this.pos, 3],
      [this.base, 1],
      [this.years, 4],
      [this.normal, 3],
      [this.colour, 3],
      [this.skin, 4],
      [this.part, 2],
    ] as [Floats<Float32Array | Float64Array>, number][])
      a.n = to * size
    this.levels.n = to / 3
    // Told how they stand already: what is built next is counted from here.
    for (const c of this.capitals) if (c.at >= from) c.at = -1
  }

  /**
   * The mesh: its attributes, by name, and the index of its triangles. The two
   * triangles of a flat quad share two corners, as do adjacent facets of smooth
   * curved surfaces. What needs less precision is stored at less:
   * the years and the part-built height at half precision, the normal and the colour
   * as 16-bit integers; the rest as it was. 60 bytes a vertex, not 80. Half precision
   * holds a year exactly to ±2048; the model's "always" (±100000) becomes infinity,
   * which compares the same.
   */
  mesh(): Mesh {
    if (!this.packed.length) return this.pack()
    this.settle(1)
    const runs = this.packed
    this.packed = []
    this.clear()
    return joined(runs)
  }

  /** What is not yet packed, as `mesh` has it. */
  private pack(): Mesh {
    const [P, G, Y, N, C3, S, Q, V] = [
      this.pos.a,
      this.base.a,
      this.years.a,
      this.normal.a,
      this.colour.a,
      this.skin.a,
      this.part.a,
      this.levels.a,
    ]
    const levelOf = (i: number) => V[Math.floor(i / 3)]
    const n = this.pos.n / 3
    // The position first, which tells most corners apart; then the rest. An array
    // each, so every comparison reads one kind of array.
    const same = (i: number, j: number) =>
      P[i * 3] === P[j * 3] &&
      P[i * 3 + 1] === P[j * 3 + 1] &&
      P[i * 3 + 2] === P[j * 3 + 2] &&
      G[i] === G[j] &&
      sameRun(N, i, j, 3) &&
      sameRun(S, i, j, 4) &&
      sameRun(C3, i, j, 3) &&
      sameRun(Y, i, j, 4) &&
      sameRun(Q, i, j, 2) &&
      levelOf(i) === levelOf(j)
    // A ring of a shaft or a statue reappears a whole strip of faces
    // later. Hash the position into a small rolling table and check all the
    // attributes before sharing a corner. A collision only costs storage.
    // Only the high word of each float64 on little-endian machines. Either
    // word is safe because the comparison uses the original numbers.
    const bits = new Uint32Array(P.buffer, P.byteOffset, n * 6)
    const recent = new Int32Array(16384).fill(-1)
    const index = new Uint32Array(n)
    const kept = new Uint32Array(n)
    let count = 0
    for (let i = 0; i < n; i++) {
      const h =
        Math.imul(bits[6 * i + 1], 73856093) ^
        Math.imul(bits[6 * i + 3], 19349663) ^
        Math.imul(bits[6 * i + 5], 83492791)
      const slot = (h ^ (h >>> 18)) & (recent.length - 1)
      let found = recent[slot]
      if (found < 0 || !same(kept[found], i)) {
        recent[slot] = found = count++
        kept[found] = i
      }
      index[i] = found
    }
    const position = new Float32Array(count * 3)
    const ground = new Float32Array(count)
    const years = new Float16Array(count * 4)
    const normal = new Int16Array(count * 3)
    const colour = new Uint16Array(count * 4)
    const skin = new Float32Array(count * 4)
    const part = new Float16Array(count * 2)
    for (let v = 0; v < count; v++) {
      const i = kept[v]
      for (let c = 0; c < 3; c++) {
        position[v * 3 + c] = P[i * 3 + c]
        normal[v * 3 + c] = Math.round(N[i * 3 + c] * 32767)
        colour[v * 4 + c] = Math.round(Math.min(1, Math.max(0, C3[i * 3 + c])) * 65535)
      }
      colour[v * 4 + 3] = Math.round((levelOf(i) / LEVELS) * 65535)
      ground[v] = G[i]
      for (let c = 0; c < 4; c++) {
        years[v * 4 + c] = Y[i * 4 + c]
        skin[v * 4 + c] = S[i * 4 + c]
      }
      part[v * 2] = Q[i * 2]
      part[v * 2 + 1] = Q[i * 2 + 1]
    }
    free(kept)
    return {
      attributes: {
        position: { array: position, itemSize: 3 },
        ground: { array: ground, itemSize: 1 },
        years: { array: years, itemSize: 4 },
        normal: { array: normal, itemSize: 3, normalized: true },
        colour: { array: colour, itemSize: 4, normalized: true },
        skin: { array: skin, itemSize: 4 },
        part: { array: part, itemSize: 2 },
      },
      index,
    }
  }
}

/** One mesh of several, their triangles one mesh's after another's. Theirs are let go of. */
export function joined(runs: Mesh[]): Mesh {
  const corners = runs.reduce((sum, m) => sum + m.index.length, 0)
  const index = new Uint32Array(corners)
  let [at, before] = [0, 0]
  for (const run of runs) {
    for (let i = 0; i < run.index.length; i++) index[at + i] = run.index[i] + before
    at += run.index.length
    before += run.attributes.ground.array.length
    free(run.index)
  }
  // An attribute at a time, letting go of its runs, so that there are never two of all.
  const attributes: Mesh['attributes'] = {}
  for (const [name, a] of Object.entries(runs[0].attributes)) {
    const own = a.array.constructor as Float32ArrayConstructor
    const array = new own(before * a.itemSize)
    let k = 0
    for (const run of runs) {
      array.set(run.attributes[name].array, k)
      k += run.attributes[name].array.length
      free(run.attributes[name].array)
    }
    attributes[name] = { ...a, array }
  }
  return { attributes, index }
}

/** Whether vertices `i` and `j` have the same `k` values in `a`. */
function sameRun(a: Float32Array, i: number, j: number, k: number) {
  for (let c = 0; c < k; c++) if (a[i * k + c] !== a[j * k + c]) return false
  return true
}

/** One of the mesh's attributes: its values, per vertex, and whether they are normalized integers. */
export interface MeshAttribute {
  array: Float32Array | Float16Array | Int16Array | Uint16Array
  itemSize: number
  normalized?: boolean
}

/** The model's mesh (`Builder.mesh`): its attributes by name, and its triangles' index. */
export interface Mesh {
  attributes: Record<string, MeshAttribute>
  index: Uint32Array
}
