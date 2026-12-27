import * as THREE from 'three/webgpu'
import {
  abs,
  attribute,
  clamp,
  cameraProjectionMatrix,
  cameraViewMatrix,
  float,
  length,
  max,
  mix,
  positionGeometry,
  select,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three/tsl'
import { advanceOf, loadFont, msdfInk, type FontData } from './msdf.ts'
import { type Evidence, LEVEL, paledNow } from '../rome/evidence.ts'
import type { CitedSource } from '../politics/PoliticalLayer.ts'
import { terrainUniforms } from '../terrain/material.ts'

/**
 * Settlements and seats (DESIGN.md §7.4, §7.5): a marker and a name for every place
 * that stood in the year shown and matters at the current zoom, placed so nothing
 * overlaps.
 *
 * Unlike territory names these are set at a fixed size on screen — a town is a point,
 * and its name is type, not land — so each is anchored to its place, on its ground
 * (lifted in Rome to its building's roof while the model stands, `anchorOf`), and
 * offset in pixels by the vertex shader.
 *
 * - **What shows.** A place's prominence (places.yaml, 1 overview … 4 close in) sets
 *   the zoom it appears from; its civic status sets its marker and its rank when names
 *   compete.
 * - **Collision** is greedy by rank over screen boxes, with each name trying the side
 *   its record prefers, then the others. Territory and sea names are obstacles. It
 *   runs when the zoom, tilt, size or year changes — never for a pan, which moves
 *   every box together — and names cross-fade in and out.
 * - **Seats.** A kingdom whose extent is unknown (seats.yaml) is marked at its capital
 *   in its power's colour, with its name above: the map says where power sat and
 *   nothing about where it ended.
 * - **Rome's monuments** are mostly left to be asked about, so the city is seen and not its
 *   labels: a few landmarks in view are named, and the rest have a faint dot, which tells
 *   a building on record from a generated one. The one under the cursor and the one open
 *   in the inspector (`ask`) have a paper tag, held over the building by a leader.
 */

export interface PlaceRecord {
  id: string
  name: string
  /** What else it is called, for search. */
  otherNames?: string[]
  pleiades?: string
  kind: string
  x: number
  y: number
  /** The ground under it, metres (Mapterhorn, pipeline labels/build.ts). */
  z?: number
  years: [number, number]
  prominence: { value: number; years: [number, number] }[]
  status: { value: string; years: [number, number] }[]
  /** A monument's building works and fires; absent, it stood throughout. */
  condition?: { value: string; years: [number, number] }[]
  /** For a monument, the settlement it stands in. */
  within?: string
  /** Drawn as an outline on the city plan (build/rome). */
  outlined?: boolean
  /** The ground its outline covers, m². */
  footprint?: number
  labelSide?: 'n' | 's' | 'e' | 'w'
  /** Share of land under a name on each side, at each of the file's `landScales`. */
  land?: Record<string, number[]>
  confidence: string
  review: string
  /**
   * `id` is the work's in sources.yaml (its entry on the sources page); `url` the work;
   * `passage` the place in it the locator cites, when it can be read online.
   */
  sources: {
    id?: string
    citation: string
    url?: string
    locator?: string
    passage?: string
  }[]
  note?: string
  /** How the record was worked out: its choices, and who holds what. */
  reasoning?: string
  /** For a building of Rome, how each part of it is known, from the ground up. */
  form?: FormPartRecord[]
}

/** How one part of a building is known: what its sources say, and what is drawn by guess. */
export interface FormPartRecord {
  part: 'base' | 'columns' | 'capitals' | 'walls' | 'roof' | 'sculpture' | 'court' | 'gates'
  known?: string
  guessed?: string
  years: [number, number]
  /** Each `supports` what is `known` or what is `guessed`. */
  sources: CitedSource[]
}

export interface SeatRecord {
  polity: string
  name: string
  place: string
  years: [number, number]
}

/** What the inspector shows for a place under the cursor. */
export interface PlaceHit {
  place: PlaceRecord
  status?: string
  /** A monument's condition this year, when it was not simply standing. */
  condition?: string
  /** On the plan of Rome, how its form is known this year. */
  form?: Evidence
  /** The kingdom seated here this year, if any. */
  seatOf?: { polity: string; name: string }
}

/** Obstacles from other layers: screen boxes, CSS px. */
export type Box = [number, number, number, number]

/**
 * A place appears once the map is at or closer than this, m per CSS px, by prominence.
 * Only Rome is on the map at every scale; zoomed right out the territories carry it.
 * Monuments (5) wait until the plan's hill names have given way to its quarters'
 * (LabelLayer), so the plan is read by its hills first and its buildings after.
 */
const TIER_MPP = [Infinity, 3000, 1500, 800, 400, 1.5]
/** Inside a city's plan, closer than this, the city's own mark gives way to it. */
const PLAN_NAMES_MPP = 6
/** Seats name their kingdom from the regional view in; further out the colours do. */
export const SEAT_MPP = 1700
/** How much nearer the eye another building is, metres, to hide the one behind it. */
const HIDDEN_M = 3
/** Name size, em in CSS px, by prominence. EB Garamond's x-height is small. */
const TIER_EM = [0, 18, 16.5, 16, 15, 14]
/** The monuments the city is read by, the best known first. */
const LANDMARKS = [
  'aedes-iovis-capitolini',
  'circus-maximus',
  'theatrum-pompei',
  'basilica-iulia',
  'basilica-aemilia',
  'forum-iulium',
  'forum-augustum',
  'aedes-martis-ultoris',
  'aedes-iovis-tonantis',
  'arcus-augusti-parthicus',
  'porticus-gai-et-lucii',
  'miliarium-aureum',
  'theatrum-marcelli',
  'theatrum-balbi',
  'tabularium',
  'curia-iulia',
  'curia-hostilia',
  'aedes-castoris',
  'aedes-saturni',
  'mausoleum-augusti',
  'ara-pacis',
  'circus-flaminius',
  'saepta-iulia',
  'pons-aemilius',
  'insula-tiberina',
  'porticus-metelli',
  'porticus-octaviae',
  'aedes-magnae-matris',
  'aedes-vestae',
  'aedes-concordiae',
  'ara-maxima-herculis',
  'obeliscus-campi-martii',
  'porticus-vipsania',
  'pons-agrippae',
  'villa-publica',
  'ovile',
  'aedes-dianae-aventinensis',
  'sepulcrum-cestii',
  'obeliscus-circi-maximi',
  'horrea-agrippiana',
  'porticus-liviae',
  'naumachia-augusti',
  'sepulcrum-eurysacis',
  'auditorium-maecenatis',
  'villa-farnesina',
  'aedes-quirini',
  'aedes-minervae-aventinensis',
  'emporium',
]
const landmark = new Map(LANDMARKS.map((id, i) => [id, i]))
/**
 * How many monuments a view names: `most` of its landmarks, and where it has fewer than
 * `least`, others to make that up. No two are nearer than `apart`, nor nearer the view's
 * edge than `edge`, px. One already named gives way only to a landmark `hold` places
 * better known, so names do not change with every small move.
 */
const NAMED = { most: 5, least: 3, apart: 130, edge: 40, hold: 4, em: 15.5, lift: 7 }
/** Monuments are dotted, and any but the landmarks named, from here in, m per CSS px. */
const DOTS_MPP = 0.9
/**
 * A monument's dot: its radius, px, how strong it is, and how near a click finds it, px.
 * One whose building is `under` px across or more has none: it is its own mark.
 */
const DOT = { r: 1.75, strength: 0.6, reach: 8, under: 90 }
/** How far a pan goes before the names in view are chosen again, of the view's width. */
const PANNED = 0.12
/**
 * A monument's tag, px: its type, its padding, how high its leader may hold it, tried in
 * turn (below the building only at the top of the view), how near its end the leader may
 * meet it, the clear edge it keeps to the view, how far from the cursor it may hang,
 * and how far under its middle its letters stand, em.
 */
const TAG = {
  em: 15.5,
  padX: 7,
  padY: 3.5,
  lifts: [16, 40, -39],
  end: 12,
  edge: 4,
  near: 160,
  baseline: 0.28,
}
/** The mark at a leader's foot, its radius, px. */
const FOOT = 2
/** Capitals are set in Cinzel, whose lowercase are small capitals, lightly tracked. */
const CAPITAL_TRACKING = 0.06
/** Rank of civic status when names compete; lower wins. */
const STATUS_RANK: Record<string, number> = {
  'caput mundi': 0,
  'provincial seat': 1,
  'royal seat': 1,
  conventus: 2,
  colonia: 3,
  'colonia latina': 3,
  municipium: 4,
  'civitas libera': 4,
  'civitas foederata': 4,
  emporium: 5,
}
/** Kinds the plan of Rome letters as engraved names, not as places with marks. */
const LETTERED_ON_PLAN = new Set(['hill', 'district', 'river', 'street', 'road'])
/** `none`: a monument, whose dot is drawn with the tags. */
const MARKER = { dot: 0, capital: 1, seat: 2, caput: 3, none: 4 } as const
const FADE_MS = 220
/** How much of its strength a name loses while its building is shown as plaster. */
const PALED_NAME = 0.75
/** Gap between a marker and its name, px. */
const GAP = 4

const INK = new THREE.Color('#2A241E')
const PAPER = new THREE.Color('#EDE6D6')
/** The tags' paper: the event plates' (EventMarks.tsx). */
const TAG_PAPER = new THREE.Color('#F4EFE3')
/**
 * Settlement names are light type with a dark halo, everywhere:
 * territories are dark capitals printed on the land, settlements float above it, seas
 * are gold italic. Light reads over busy relief where dark ink sinks into it.
 */
const NAME_INK = new THREE.Color('#F3EBDA')
const NAME_HALO = new THREE.Color('#1B1612')

export const placeUniforms = {
  /** Viewport, CSS px. */
  viewport: uniform(new THREE.Vector2(1, 1)),
  enabled: uniform(1),
  /** How much of a place's lift over its ground shows: the model of Rome's rise, 0 … 1. */
  lift: uniform(0),
}

/**
 * Where a place's marker and name hang: its ground, metres, and how far over it they
 * are lifted when the model stands (the top of the building at it), metres.
 */
export interface Anchor {
  /** Where on the plane, if not at its recorded point: a colonnade's, off the temple inside it. */
  on?: [number, number]
  ground: number
  lift: number
}

interface Item {
  key: string
  place: PlaceRecord
  seat?: SeatRecord
  tier: number
  rank: number
  status?: string
  marker: number
  markerPx: number
  em: number
  /** The kingdom's name, set beside a seat. */
  title?: string
  /** Which face the place's own name is set in: Garamond, or Cinzel for a capital. */
  nameFace: 'text' | 'title' | 'quiet' | 'tag'
  /** How a monument is shown. */
  as?: 'name' | 'dot' | 'tag'
  /** Fading out where it was: it has no place in the view last set. */
  gone?: boolean
  alpha: number
  target: number
  /** Where the name went: offset of its box's lower-left from the anchor, px. */
  nameAt?: [number, number]
  titleAt?: [number, number]
  /** A monument's tag: its box, px from the anchor. */
  tag?: Box
  /** Hung where the cursor came onto the building, not at its own anchor. */
  hung?: boolean
  anchor: Anchor
}

export class PlaceLayer {
  readonly group = new THREE.Group()
  private places: PlaceRecord[] = []
  private seats: SeatRecord[] = []
  private landScales: number[] = []
  private text: { font: FontData; atlas: THREE.Texture } | null = null
  private title: { font: FontData; atlas: THREE.Texture } | null = null
  private items = new Map<string, Item>()
  private last = { mpp: 0, pitch: -1, heading: NaN, w: 0, h: 0, year: NaN, x: 0, y: 0 }
  /** The monuments with a tag: the one under the cursor and the one inspected. */
  private asked: { hover: string | null; selected: string | null } = {
    hover: null,
    selected: null,
  }
  private askedAnew = false
  private meshes: {
    tags?: THREE.Mesh
    markers?: THREE.Mesh
    text?: THREE.Mesh
    title?: THREE.Mesh
    quiet?: THREE.Mesh
    tagText?: THREE.Mesh
  } = {}
  private materials: {
    tags?: THREE.Material
    markers?: THREE.Material
    text?: THREE.Material
    title?: THREE.Material
    quiet?: THREE.Material
    tagText?: THREE.Material
  } = {}
  /** Settlements with monuments of their own: on their plan, the plan names them. */
  private planned = new Set<string>()
  private lastTick = performance.now()
  /** The seat's colour, from the political layer: its power's, for the year. */
  seatColour: (polity: string, year: number) => THREE.Color = () => INK
  /**
   * Where a place hangs: on its ground, so a tilted view does not slide it off its
   * place; Rome's map lifts its monuments to their roofs while the model stands.
   */
  anchorOf: (p: PlaceRecord) => Anchor = (p) => ({ ground: p.z ?? 0, lift: 0 })
  /**
   * The building drawn at a point of the view, each way from -1 to 1, by its id, null for
   * a generated one, and how far it is from the eye, where Rome's model stands: a name
   * keeps off the roofs of other known ones, and off any that hides its own.
   */
  seenAt: (x: number, y: number) => { id: string | null; away: number } | null = () => null

  /** The breadth of the building a monument is drawn as, metres; null for none. */
  breadthOf: (id: string) => number | null = () => null

  /** How a place's form is known in a year, where Rome's plan says (evidence.ts). */
  formOf: (id: string, year: number) => Evidence | undefined = () => undefined

  /** Draws the names again as strong as they now are: another kind of evidence is shown. */
  restate() {
    this.writeAlpha()
  }

  /** How strongly an item is drawn: faint where its building has turned to plaster. */
  private strength(it: Item) {
    if (!it.place.within || it.as === 'tag') return it.alpha
    const form = this.formOf(it.place.id, this.last.year)
    return it.alpha * (1 - PALED_NAME * paledNow(form ? LEVEL[form] : 0))
  }

  /**
   * Where the cursor came onto a monument: the point of it, and of the view, CSS px, y up.
   * The tag of one whose own anchor is far from there, or out of view, hangs there.
   */
  pointedAt: { id: string; on: THREE.Vector3; x: number; y: number } | null = null

  /** Tags a monument, or none, as the one under the cursor or the one inspected. */
  ask(by: 'hover' | 'selected', id: string | null) {
    if (this.asked[by] === id) return
    this.asked[by] = id
    this.askedAnew = true
  }

  /** Places everything again: its anchors have changed (a year's buildings are shaded). */
  invalidate() {
    this.last.year = NaN
    this.anchors.clear()
  }

  /** Each place's anchor in the year last placed: it is the same from every view. */
  private anchors = new Map<string, Anchor>()
  private anchored(p: PlaceRecord) {
    let a = this.anchors.get(p.id)
    if (!a) this.anchors.set(p.id, (a = this.anchorOf(p)))
    return a
  }

  /** A place's anchor in the world, as the shader lifts it (`screenAnchored`). */
  private at(it: Item, v: THREE.Vector3) {
    const z =
      it.anchor.ground * terrainUniforms.verticalExaggeration.value +
      it.anchor.lift * placeUniforms.lift.value
    const [x, y] = it.anchor.on ?? [it.place.x, it.place.y]
    return v.set(x, y, z)
  }

  async load() {
    const [data, text, title] = await Promise.all([
      fetch('/labels/places.json')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      loadFont('garamond'),
      loadFont('cinzel'),
    ])
    if (!data || !text || !title) return
    this.places = data.places
    this.landScales = data.landScales ?? []
    this.seats = data.seats
    this.planned = new Set(
      this.places.flatMap((p: PlaceRecord) => (p.within ? [p.within] : [])),
    )
    this.text = text
    this.title = title
    this.materials.tags = tagMaterial()
    this.materials.markers = markerMaterial()
    this.materials.text = textMaterial(text.font, text.atlas, 0.05, 0.62)
    // Cinzel's hairlines are finer than Garamond's: more gain, and a stronger glow so a
    // capital lifts off the territory lettering it often sits on.
    this.materials.title = textMaterial(title.font, title.atlas, 0.25, 0.66)
    // Heavier than a town's, with a close dark edge: roofs are nearer to it in tone.
    this.materials.quiet = textMaterial(
      text.font,
      text.atlas,
      0.35,
      1,
      NAME_INK,
      NAME_HALO,
      3.4,
    )
    this.materials.tagText = textMaterial(text.font, text.atlas, 0.2, 0, INK, TAG_PAPER)
  }

  /**
   * Per frame. Re-runs placement when the view's scale changes or the year does, or in
   * Rome when a pan has brought other monuments into view, and
   * advances the fades; returns true while anything is still fading.
   */
  update(
    camera: THREE.PerspectiveCamera,
    w: number,
    h: number,
    mpp: number,
    pitch: number,
    heading: number,
    year: number,
    obstacles: () => Box[],
  ) {
    if (!this.text) return false
    placeUniforms.viewport.value.set(w, h)
    const l = this.last
    const eye = camera.position
    const panned =
      mpp <= TIER_MPP[5] && Math.hypot(eye.x - l.x, eye.y - l.y) > PANNED * w * mpp
    if (
      panned ||
      year !== l.year ||
      Math.abs(mpp / l.mpp - 1) > 0.04 ||
      pitch !== l.pitch ||
      heading !== l.heading ||
      w !== l.w ||
      h !== l.h
    ) {
      if (year !== l.year) this.anchors.clear()
      Object.assign(l, { mpp, pitch, heading, w, h, year, x: eye.x, y: eye.y })
      this.place(camera, w, h, mpp, year, obstacles())
    } else if (this.askedAnew) {
      this.tag(this.items, camera, w, h, year)
      this.rebuild()
    }
    this.askedAnew = false
    const now = performance.now()
    const step = (now - this.lastTick) / FADE_MS
    this.lastTick = now
    let moving = false
    for (const it of this.items.values()) {
      if (it.alpha === it.target) continue
      it.alpha =
        it.target > it.alpha
          ? Math.min(it.target, it.alpha + step)
          : Math.max(it.target, it.alpha - step)
      moving = true
    }
    if (moving) this.writeAlpha()
    return moving
  }

  /**
   * Screen boxes (CSS px, y up) of the names allowed over other lettering — Rome's —
   * for that lettering to knock out. Per frame, since a pan moves them.
   */
  knockouts(camera: THREE.PerspectiveCamera, w: number, h: number): Box[] {
    const out: Box[] = []
    const v = new THREE.Vector3()
    for (const it of this.items.values()) {
      if (it.status !== 'caput mundi' || !it.nameAt || it.alpha <= 0) continue
      this.at(it, v).project(camera)
      const sx = ((v.x + 1) / 2) * w
      const sy = ((v.y + 1) / 2) * h
      const [ox, oy] = it.nameAt
      const m = it.markerPx / 2 + 5
      out.push([
        Math.min(sx - m, sx + ox) - 4,
        Math.min(sy - m, sy + oy) - 5,
        Math.max(sx + m, sx + ox + this.nameWidth(it)) + 4,
        Math.max(sy + m, sy + oy + it.em * 0.72) + 5,
      ])
    }
    return out
  }

  /**
   * Screen boxes (CSS px, y up) of every marker and name shown, for what an app lays
   * over the map to keep off them.
   */
  boxes(camera: THREE.PerspectiveCamera, w: number, h: number): Box[] {
    const out: Box[] = []
    const v = new THREE.Vector3()
    for (const it of this.items.values()) {
      if (it.target < 1) continue
      this.at(it, v).project(camera)
      if (v.z > 1) continue
      const sx = ((v.x + 1) / 2) * w
      const sy = ((v.y + 1) / 2) * h
      const m = it.markerPx / 2
      out.push([sx - m, sy - m, sx + m, sy + m])
      const line = ([ox, oy]: [number, number], width: number, height: number) =>
        out.push([sx + ox, sy + oy, sx + ox + width, sy + oy + height])
      if (it.tag) line([it.tag[0], it.tag[1]], it.tag[2] - it.tag[0], it.tag[3] - it.tag[1])
      else if (it.nameAt) line(it.nameAt, this.nameWidth(it), it.em * 0.72)
      if (it.titleAt) line(it.titleAt, this.titleWidth(it), it.em * 0.6)
    }
    return out
  }

  /** The place whose name, or failing that whose marker, is under a client position. */
  pick(
    camera: THREE.PerspectiveCamera,
    el: HTMLElement,
    clientX: number,
    clientY: number,
    what: 'names' | 'markers',
  ): PlaceHit | null {
    const r = el.getBoundingClientRect()
    const x = clientX - r.left
    const y = r.height - (clientY - r.top)
    let best: Item | null = null
    let bestD = 10
    const v = new THREE.Vector3()
    for (const it of this.items.values()) {
      if (it.gone) continue
      // A name or dot under its own tag still answers, or pointing at it would take it
      // away; the tag of what is only pointed at does not, since it covers others.
      if (it.as === 'tag' ? it.place.id !== this.asked.selected : it.target < 1 && !it.as)
        continue
      this.at(it, v).project(camera)
      const sx = ((v.x + 1) / 2) * r.width
      const sy = ((v.y + 1) / 2) * r.height
      let d = what === 'markers' ? Math.hypot(sx - x, sy - y) : Infinity
      if (it.place.within && d > DOT.reach) d = Infinity
      if (what === 'markers') {
        // Its marker alone.
      } else if (it.tag) {
        const [x0, y0, x1, y1] = it.tag
        if (x >= sx + x0 && x <= sx + x1 && y >= sy + y0 && y <= sy + y1) d = 0
      } else if (it.nameAt) {
        const [ox, oy] = it.nameAt
        const wpx = this.nameWidth(it)
        if (x >= sx + ox && x <= sx + ox + wpx && y >= sy + oy && y <= sy + oy + it.em)
          d = 0
      }
      if (d < bestD) {
        best = it
        bestD = d
      }
    }
    if (!best) return null
    return {
      place: best.place,
      status: best.status,
      condition: conditionIn(best.place, this.last.year),
      form: this.formOf(best.place.id, this.last.year),
      seatOf: best.seat ? { polity: best.seat.polity, name: best.seat.name } : undefined,
    }
  }

  /** Every settlement in the data, whatever the year. */
  get all(): readonly PlaceRecord[] {
    return this.places
  }

  /** The kingdoms seated at settlements, whatever the year. */
  get allSeats(): readonly SeatRecord[] {
    return this.seats
  }

  /** What the inspector shows for a settlement in `year`, or null if it is not on the map. */
  hitFor(id: string, year: number): PlaceHit | null {
    const p = this.places.find((q) => q.id === id)
    if (!p || p.years[0] > year || p.years[1] < year) return null
    const seat = this.seats.find(
      (s) => s.place === id && s.years[0] <= year && year <= s.years[1],
    )
    return {
      place: p,
      status: at(p.status, year),
      condition: conditionIn(p, year),
      form: this.formOf(id, year),
      seatOf: seat ? { polity: seat.polity, name: seat.name } : undefined,
    }
  }

  /**
   * The scale (m per CSS px) a settlement shows from in `year`: its prominence's tier,
   * or the regional view for a seat. Rome shows at every scale.
   */
  showsFrom(id: string, year: number) {
    const p = this.places.find((q) => q.id === id)
    if (!p) return TIER_MPP[4]
    const tier = at(p.prominence, year) ?? 4
    const seated = this.seats.some(
      (s) => s.place === id && s.years[0] <= year && year <= s.years[1],
    )
    return Math.max(TIER_MPP[tier], seated ? SEAT_MPP : 0)
  }

  /** The kingdoms drawn by their seat in `year`, for the legend. */
  seatsIn(year: number): { polity: string; name: string }[] {
    return this.seats
      .filter((s) => s.years[0] <= year && year <= s.years[1])
      .map(({ polity, name }) => ({ polity, name }))
  }

  // --- placement --------------------------------------------------------------------

  private candidates(year: number, mpp: number): Item[] {
    const seatAt = new Map(
      this.seats
        .filter((s) => s.years[0] <= year && year <= s.years[1])
        .map((s) => [s.place, s]),
    )
    const out: Item[] = []
    for (const p of this.places) {
      if (p.years[0] > year || p.years[1] < year) continue
      // The plan of Rome letters its hills, quarters and river itself (LabelLayer).
      if (LETTERED_ON_PLAN.has(p.kind)) continue
      // Inside a city's plan the city's own mark gives way to it.
      if (this.planned.has(p.id) && mpp <= PLAN_NAMES_MPP) continue
      const tier = at(p.prominence, year) ?? 4
      const status = at(p.status, year)
      const seat = mpp <= SEAT_MPP ? seatAt.get(p.id) : undefined
      if (mpp > TIER_MPP[tier] && !seat && status !== 'caput mundi') continue
      const known = landmark.get(p.id)
      if (p.within && known === undefined && mpp > DOTS_MPP) continue
      const held = this.items.get(p.id)?.as === 'name' ? NAMED.hold : 0
      const capital =
        status === 'caput mundi' || status === 'provincial seat' || status === 'royal seat'
      out.push({
        key: p.id,
        place: p,
        anchor: this.anchored(p),
        seat,
        tier,
        // Seats rank with the provincial capitals: they are the only mark those
        // kingdoms have on the map.
        rank:
          (seat ? 1 : (STATUS_RANK[status ?? ''] ?? 6)) +
          tier * 10 +
          (p.within ? (known ?? LANDMARKS.length + NAMED.hold) - held : 0),
        status,
        marker: seat
          ? MARKER.seat
          : p.within
            ? MARKER.none
            : status === 'caput mundi'
              ? MARKER.caput
              : capital
                ? MARKER.capital
                : MARKER.dot,
        markerPx: seat
          ? 10
          : p.within
            ? 0
            : status === 'caput mundi'
              ? 10
              : capital
                ? 9
                : tier <= 2
                  ? 5.5
                  : 4.5,
        em: seat
          ? Math.max(TIER_EM[tier], 16)
          : status === 'caput mundi'
            ? 19
            : p.within
              ? NAMED.em
              : TIER_EM[tier],
        title: seat ? seat.name.toUpperCase() : undefined,
        // A seat's city is set in Garamond, so it does not read as a second kingdom.
        nameFace: p.within ? 'quiet' : capital && !seat ? 'title' : 'text',
        alpha: 0,
        target: 1,
      })
    }
    // Among equals the larger building first: a temple's name before its basin's.
    return out.sort(
      (a, b) =>
        a.rank - b.rank ||
        (b.place.footprint ?? 0) - (a.place.footprint ?? 0) ||
        a.place.name.localeCompare(b.place.name),
    )
  }

  private nameWidth(it: Item) {
    const f = (it.nameFace === 'title' ? this.title! : this.text!).font
    const tracking = it.nameFace === 'title' ? CAPITAL_TRACKING : 0
    return (advanceOf(f, it.place.name, tracking) / f.size) * it.em
  }

  private titleWidth(it: Item) {
    const f = this.title!.font
    return (advanceOf(f, it.title!, 0.12) / f.size) * it.em * 0.85
  }

  private place(
    camera: THREE.PerspectiveCamera,
    w: number,
    h: number,
    mpp: number,
    year: number,
    obstacles: Box[],
  ) {
    // Other layers' lettering, and what this pass has placed. Rome alone is set over a
    // territory name if it must be: a map without Rome on it is wrong, a name crossing
    // it only crowded.
    const placed: Box[] = []
    const hit = (b: Box, list: Box[]) =>
      list.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])
    const free = (b: Box, it: Item) =>
      !hit(b, placed) && (it.status === 'caput mundi' || !hit(b, obstacles))
    // Sides with land under them first, in the record's order of preference; a name
    // over water is a last resort, and is printed light when it comes to that.
    // The land shares measured at the scale nearest this one.
    let li = 0
    for (let i = 1; i < this.landScales.length; i++)
      if (
        Math.abs(Math.log(this.landScales[i] / mpp)) <
        Math.abs(Math.log(this.landScales[li] / mpp))
      )
        li = i
    const landOf = (it: Item, side: string) => it.place.land?.[side]?.[li] ?? 1
    const onLand = (it: Item, order: string[]) =>
      [...order].sort((a, b) => Number(landOf(it, a) < 0.5) - Number(landOf(it, b) < 0.5))
    /** What is drawn at a screen point, CSS px, y up. */
    const seen = (x: number, y: number) => this.seenAt((x / w) * 2 - 1, (y / h) * 2 - 1)
    /** The first side, in order, where a w×h box beside the marker is free; its lower-left offset. */
    const beside = (
      it: Item,
      sx: number,
      sy: number,
      w: number,
      h: number,
      order: string[],
    ) => {
      const off = it.markerPx / 2 + GAP
      const sides: Record<string, [number, number]> = {
        e: [off, -h / 2],
        w: [-off - w, -h / 2],
        n: [-w / 2, off],
        s: [-w / 2, -off - h],
      }
      for (const side of order) {
        const [ox, oy] = sides[side]
        const box: Box = [sx + ox - 1, sy + oy - 2, sx + ox + w + 1, sy + oy + h + 2]
        if (!free(box, it)) continue
        placed.push(box)
        return { at: [ox, oy] as [number, number], side }
      }
      return null
    }
    /** Where the monuments named so far stand on screen, and those left for dots. */
    const named: [number, number][] = []
    const unnamed: { it: Item; dot: Box }[] = []
    const v = new THREE.Vector3()
    const next = new Map<string, Item>()
    for (const it of this.candidates(year, mpp)) {
      const away = this.at(it, v).distanceTo(camera.position)
      v.project(camera)
      if (v.z > 1) continue
      const sx = ((v.x + 1) / 2) * w
      const sy = ((v.y + 1) / 2) * h
      if (it.place.within) {
        // Hidden behind another building, its name would seem to be that one's.
        const front = seen(sx, sy)
        if (front && front.id !== it.place.id && front.away < away - HIDDEN_M) continue
        const nw = this.nameWidth(it)
        const box: Box = [
          sx - nw / 2 - 6,
          sy + NAMED.lift - 4,
          sx + nw / 2 + 6,
          sy + NAMED.lift + it.em * 0.72 + 4,
        ]
        const quota = landmark.has(it.place.id) ? NAMED.most : NAMED.least
        const inView =
          box[0] > NAMED.edge &&
          box[2] < w - NAMED.edge &&
          sy > NAMED.edge &&
          box[3] < h - NAMED.edge
        const apart = named.every(([x, y]) => Math.hypot(x - sx, y - sy) > NAMED.apart)
        if (named.length < quota && inView && apart && free(box, it)) {
          named.push([sx, sy])
          placed.push(box)
          const alpha = this.items.get(it.key)?.alpha ?? 0
          const nameAt: [number, number] = [-nw / 2, NAMED.lift]
          next.set(it.key, { ...it, as: 'name', alpha, target: 1, nameAt })
        } else if (
          mpp <= DOTS_MPP &&
          (this.breadthOf(it.place.id) ?? 0) < DOT.under * mpp
        ) {
          const R = DOT.r + 1
          unnamed.push({ it, dot: [sx - R, sy - R, sx + R, sy + R] })
        }
        continue
      }
      const m = it.markerPx / 2 + 1
      const marker: Box = [sx - m, sy - m, sx + m, sy + m]
      if (!free(marker, it)) continue
      placed.push(marker)
      const order = [it.place.labelSide, 'e', 'w', 'n', 's'].filter(
        (s, i, a) => s && a.indexOf(s) === i,
      ) as string[]
      // A seat is lettered first with its kingdom's name, in the territory face; the
      // city's own name follows once the zoom would show that city anyway.
      let titleAt: [number, number] | undefined
      let rest = order
      if (it.title) {
        const t = beside(
          it,
          sx,
          sy,
          this.titleWidth(it),
          it.em * 0.85 * 0.7,
          onLand(it, ['e', 'w', 'n', 's']),
        )
        if (t) {
          titleAt = t.at
          rest = order.filter((s) => s !== t.side)
        }
      }
      let nameAt: [number, number] | undefined
      // (Not when the kingdom is named for its city: Emesa once is enough.)
      const sameName = it.title?.toLowerCase() === it.place.name.toLowerCase()
      if (!it.title || (mpp <= TIER_MPP[it.tier] && !sameName)) {
        const n = beside(it, sx, sy, this.nameWidth(it), it.em * 0.72, onLand(it, rest))
        nameAt = n?.at
      }
      // A town with no room for its name is left off entirely; a capital keeps its mark.
      if (!nameAt && !titleAt && it.marker === MARKER.dot) {
        placed.pop()
        continue
      }
      const prev = this.items.get(it.key)
      next.set(it.key, { ...it, alpha: prev?.alpha ?? 0, target: 1, nameAt, titleAt })
    }
    // Dotted once the names are down, and not under them.
    for (const { it, dot } of unnamed)
      if (!hit(dot, placed)) {
        const alpha = this.items.get(it.key)?.alpha ?? 0
        next.set(it.key, { ...it, as: 'dot', alpha, target: 1 })
      }
    this.tag(next, camera, w, h, year)
    // What no longer fits fades out where it was.
    for (const [key, it] of this.items) {
      if (!next.has(key) && it.alpha > 0) next.set(key, { ...it, target: 0, gone: true })
    }
    this.items = next
    this.rebuild()
  }

  /**
   * Tags the monuments asked about, over whatever else is drawn: their own name or dot
   * gives way to the tag, and a tag no longer asked for fades out. Where its name is shown
   * the paper comes in behind it, the letters staying where they are; and a tag already up
   * keeps its place, whether its building is pointed at or opened.
   */
  private tag(
    items: Map<string, Item>,
    camera: THREE.PerspectiveCamera,
    w: number,
    h: number,
    year: number,
  ) {
    const { hover, selected } = this.asked
    const asked = new Set([selected, hover].filter((id) => id !== null))
    for (const it of items.values())
      if (it.as && !it.gone) it.target = it.as !== 'tag' && !asked.has(it.key) ? 1 : 0
    const taken: Box[] = []
    const v = new THREE.Vector3()
    for (const id of asked) {
      const p = this.places.find((q) => q.id === id)
      if (!p?.within || LETTERED_ON_PLAN.has(p.kind)) continue
      if (p.years[0] > year || p.years[1] < year) continue
      const key = `tag:${id}`
      const was = items.get(key) ?? this.items.get(key)
      const up = was && was.alpha > 0 ? was : undefined
      const own = items.get(id)
      const named = !up && own?.as === 'name' && !own.gone
      const it: Item = {
        key,
        place: p,
        anchor: up?.hung ? up.anchor : this.anchored(p),
        hung: up?.hung,
        tier: 5,
        rank: 0,
        marker: MARKER.none,
        markerPx: 0,
        em: TAG.em,
        nameFace: 'tag',
        as: 'tag',
        alpha: was?.alpha ?? 0,
        target: 1,
      }
      this.at(it, v).project(camera)
      let sx = ((v.x + 1) / 2) * w
      let sy = ((v.y + 1) / 2) * h
      const there = this.pointedAt
      if (
        id === hover &&
        !up &&
        !named &&
        there?.id === id &&
        (v.z > 1 || sy > h - TAG.edge || Math.hypot(sx - there.x, sy - there.y) > TAG.near)
      ) {
        // Its height over the ground is the point's own, the model being risen.
        const vex = terrainUniforms.verticalExaggeration.value
        it.hung = true
        it.anchor = { on: [there.on.x, there.on.y], ground: there.on.z / vex, lift: 0 }
        this.at(it, v).project(camera)
        sx = ((v.x + 1) / 2) * w
        sy = ((v.y + 1) / 2) * h
      }
      if (v.z > 1) continue
      const tw = this.nameWidth(it) + TAG.padX * 2
      const th = it.em + TAG.padY * 2
      const aside = tw / 2 - TAG.end
      const lifted = TAG.lifts.flatMap((lift) =>
        [0, aside, -aside].map((dx): Box => [dx - tw / 2, lift, dx + tw / 2, lift + th]),
      )
      // About the name, as `nameAt` below sets the letters in it.
      const low = NAMED.lift + it.em * TAG.baseline - th / 2
      const about: Box = [-tw / 2, low, tw / 2, low + th]
      const tries = [...(up?.tag ? [up.tag] : []), ...(named ? [about] : []), ...lifted]
      const onScreen = (t: Box): Box => [sx + t[0], sy + t[1], sx + t[2], sy + t[3]]
      const tag =
        tries.find((t) => {
          const [x0, y0, x1, y1] = onScreen(t)
          return (
            x0 >= TAG.edge &&
            y0 >= TAG.edge &&
            x1 <= w - TAG.edge &&
            y1 <= h - TAG.edge &&
            !taken.some((o) => x0 < o[2] && x1 > o[0] && y0 < o[3] && y1 > o[1])
          )
        }) ?? lifted[0]
      taken.push(onScreen(tag))
      it.tag = tag
      // The small letters and capitals together sit in the middle of the tag.
      it.nameAt = [tag[0] + TAG.padX, (tag[1] + tag[3]) / 2 - it.em * TAG.baseline]
      // Laid last, so it is drawn over the dots and any other tag.
      items.delete(key)
      items.set(key, it)
    }
  }

  // --- geometry ---------------------------------------------------------------------

  /** Vertex order per item is recorded so alpha can be rewritten without a rebuild. */
  private ranges = new Map<
    string,
    {
      tags: [number, number]
      markers: [number, number]
      text: [number, number]
      title: [number, number]
      quiet: [number, number]
      tagText: [number, number]
    }
  >()

  private rebuild() {
    const tags = new Quads()
    const markers = new Quads()
    const text = new Quads()
    const title = new Quads()
    const quiet = new Quads()
    const tagText = new Quads()
    this.ranges.clear()
    for (const it of this.items.values()) {
      const [x, y] = it.anchor.on ?? [it.place.x, it.place.y]
      for (const q of [tags, markers, text, title, quiet, tagText]) q.at = it.anchor
      const r = {
        tags: [0, 0] as [number, number],
        markers: [0, 0] as [number, number],
        text: [0, 0] as [number, number],
        title: [0, 0] as [number, number],
        quiet: [0, 0] as [number, number],
        tagText: [0, 0] as [number, number],
      }
      r.tags[0] = tags.count
      // Each part's quad reaches a little past it for its paper edge and antialiasing;
      // its uv are pixels from its middle.
      const part = (
        [mx, my]: number[],
        [w, h]: number[],
        half: [number, number],
        shape: number,
        strength = 1,
      ) =>
        tags.quad(
          x,
          y,
          [mx - w, my - h, mx + w, my + h],
          [-w, -h, w, h],
          [half[0], half[1], shape, strength],
        )
      if (it.as === 'dot')
        part([0, 0], [DOT.r + 3, DOT.r + 3], [DOT.r, DOT.r], TAG_PART.foot, DOT.strength)
      if (it.tag) {
        const [x0, y0, x1, y1] = it.tag
        const [hw, hh] = [(x1 - x0) / 2, (y1 - y0) / 2]
        // One about a name lies at its anchor already, and is held by nothing.
        if (y0 > NAMED.lift || y1 < 0) {
          const end = y0 > 0 ? y0 : y1
          part([0, end / 2], [3, Math.abs(end) / 2], [0.5, 0], TAG_PART.leader)
          part([0, 0], [FOOT + 3, FOOT + 3], [FOOT, FOOT], TAG_PART.foot)
        }
        part([(x0 + x1) / 2, (y0 + y1) / 2], [hw + 1, hh + 1], [hw, hh], TAG_PART.plate)
      }
      r.tags[1] = tags.count
      r.markers[0] = markers.count
      // The quad covers the mark and its outer ring; the shader draws in pixels from
      // the offset, and reads the mark's radius from uv.x.
      const R = it.markerPx / 2
      const s = R + 4
      const colour = it.seat ? this.seatColour(it.seat.polity, this.last.year) : PAPER
      if (it.marker !== MARKER.none)
        markers.quad(
          x,
          y,
          [-s, -s, s, s],
          [R, 0, R, 0],
          [it.marker, colour.r, colour.g, colour.b],
        )
      r.markers[1] = markers.count
      r.text[0] = text.count
      if (it.nameAt && it.nameFace === 'text')
        glyphs(text, this.text!.font, it.place.name, x, y, it.nameAt, it.em, 0)
      r.text[1] = text.count
      r.title[0] = title.count
      if (it.nameAt && it.nameFace === 'title')
        glyphs(
          title,
          this.title!.font,
          it.place.name,
          x,
          y,
          it.nameAt,
          it.em,
          CAPITAL_TRACKING,
        )
      if (it.title && it.titleAt)
        glyphs(title, this.title!.font, it.title, x, y, it.titleAt, it.em * 0.85, 0.12)
      r.title[1] = title.count
      r.quiet[0] = quiet.count
      if (it.nameAt && it.nameFace === 'quiet')
        glyphs(quiet, this.text!.font, it.place.name, x, y, it.nameAt, it.em, 0)
      r.quiet[1] = quiet.count
      r.tagText[0] = tagText.count
      if (it.nameAt && it.nameFace === 'tag')
        glyphs(tagText, this.text!.font, it.place.name, x, y, it.nameAt, it.em, 0)
      r.tagText[1] = tagText.count
      this.ranges.set(it.key, r)
    }
    this.meshes.markers = markers.into(
      this.meshes.markers,
      this.materials.markers!,
      this.group,
      12,
    )
    this.meshes.text = text.into(this.meshes.text, this.materials.text!, this.group, 13)
    this.meshes.title = title.into(this.meshes.title, this.materials.title!, this.group, 13)
    this.meshes.quiet = quiet.into(this.meshes.quiet, this.materials.quiet!, this.group, 13)
    this.meshes.tags = tags.into(this.meshes.tags, this.materials.tags!, this.group, 14)
    this.meshes.tagText = tagText.into(
      this.meshes.tagText,
      this.materials.tagText!,
      this.group,
      15,
    )
    this.writeAlpha()
  }

  private writeAlpha() {
    for (const k of ['markers', 'text', 'title', 'quiet', 'tags', 'tagText'] as const) {
      const mesh = this.meshes[k]
      if (!mesh) continue
      const attr = mesh.geometry.getAttribute('alpha') as THREE.BufferAttribute
      for (const [key, r] of this.ranges) {
        const it = this.items.get(key)
        const a = it ? this.strength(it) : 0
        for (let i = r[k][0]; i < r[k][1]; i++)
          for (let v = 0; v < 4; v++) attr.setX(i * 4 + v, a)
      }
      attr.needsUpdate = true
    }
  }
}

/** A monument's condition in `year`, when it was not simply standing. */
function conditionIn(p: PlaceRecord, year: number) {
  const c = p.condition && at(p.condition, year)
  return c === 'standing' ? undefined : c
}

/** The value of a dated list in `year`. */
function at<T>(list: { value: T; years: [number, number] }[], year: number): T | undefined {
  return list.find((d) => d.years[0] <= year && year <= d.years[1])?.value
}

/** Screen-offset quads: an anchor on the plane, corner offsets in px, uv, and one vec4 of data. */
class Quads {
  /** The anchor of the quads being laid now. */
  at: Anchor = { ground: 0, lift: 0 }
  anchor: number[] = []
  lift: number[] = []
  offset: number[] = []
  uvs: number[] = []
  data: number[] = []
  count = 0

  quad(
    x: number,
    y: number,
    [x0, y0, x1, y1]: number[],
    [u0, v0, u1, v1]: number[],
    d: number[],
  ) {
    const corners = [
      [x0, y0, u0, v1],
      [x1, y0, u1, v1],
      [x1, y1, u1, v0],
      [x0, y1, u0, v0],
    ]
    for (const [ox, oy, u, v] of corners) {
      this.anchor.push(x, y, this.at.ground)
      this.lift.push(this.at.lift)
      this.offset.push(ox, oy)
      this.uvs.push(u, v)
      this.data.push(...d)
    }
    this.count++
  }

  into(
    mesh: THREE.Mesh | undefined,
    material: THREE.Material,
    group: THREE.Group,
    order: number,
  ) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.anchor, 3))
    g.setAttribute('offset', new THREE.Float32BufferAttribute(this.offset, 2))
    g.setAttribute('lift', new THREE.Float32BufferAttribute(this.lift, 1))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    g.setAttribute('data', new THREE.Float32BufferAttribute(this.data, 4))
    g.setAttribute(
      'alpha',
      new THREE.Float32BufferAttribute(new Float32Array(this.count * 4), 1),
    )
    const index: number[] = []
    for (let q = 0; q < this.count; q++)
      index.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3)
    g.setIndex(index)
    if (mesh) {
      mesh.geometry.dispose()
      mesh.geometry = g
      return mesh
    }
    const m = new THREE.Mesh(g, material)
    m.frustumCulled = false
    m.renderOrder = order
    group.add(m)
    return m
  }
}

/** Lays `text` in a line from `at` (the box's lower-left, px from the anchor). */
function glyphs(
  q: Quads,
  f: FontData,
  text: string,
  x: number,
  y: number,
  at: [number, number],
  em: number,
  tracking: number,
) {
  const k = em / f.size
  const cps = [...text].map((c) => c.codePointAt(0)!)
  // The box's bottom is the baseline.
  let pen = at[0]
  for (let i = 0; i < cps.length; i++) {
    const g = f.chars.get(cps[i])
    if (g && g.width > 0) {
      const left = pen + g.xoffset * k
      const top = at[1] + (f.base - g.yoffset) * k
      q.quad(
        x,
        y,
        [left, top - g.height * k, left + g.width * k, top],
        [
          g.x / f.scaleW,
          g.y / f.scaleH,
          (g.x + g.width) / f.scaleW,
          (g.y + g.height) / f.scaleH,
        ],
        [0, 0, 0, 0],
      )
    }
    pen += (g?.xadvance ?? f.size * 0.6) * k
    if (i + 1 < cps.length)
      pen += (f.kerning.get(`${cps[i]},${cps[i + 1]}`) ?? 0) * k + tracking * em
  }
}

/**
 * Anchored on its ground (lifted, in Rome, to the roof of its building as the model
 * rises), offset in pixels: the clip position moves by px × 2 / viewport.
 */
function screenAnchored(mat: THREE.MeshBasicNodeMaterial) {
  const z = positionGeometry.z
    .mul(terrainUniforms.verticalExaggeration)
    .add(attribute('lift', 'float').mul(placeUniforms.lift))
  const clip = cameraProjectionMatrix
    .mul(cameraViewMatrix)
    .mul(vec4(vec3(positionGeometry.x, positionGeometry.y, z), 1))
  const px = attribute('offset', 'vec2').mul(2).div(placeUniforms.viewport)
  mat.vertexNode = vec4(clip.xy.add(px.mul(clip.w)), clip.z, clip.w)
  mat.transparent = true
  mat.depthTest = false
  mat.depthWrite = false
  mat.side = THREE.DoubleSide
  // Its two faces are never both seen: one draw, and one shader, for the pair.
  mat.forceSinglePass = true
}

/** The parts of a tag, as its shader tells them apart. */
const TAG_PART = { plate: 0, leader: 1, foot: 2 } as const

/**
 * A monument's tag: a sheet of paper with a fine ink edge, the leader down to its
 * building and the leader's foot, both ink edged with paper so they show on any ground.
 * A monument's dot is such a foot alone, fainter (`data.w`).
 */
function tagMaterial() {
  const mat = new THREE.MeshBasicNodeMaterial()
  screenAnchored(mat)
  const d = attribute('data', 'vec4')
  const p = uv()
  const cover = (sd: THREE.Node<'float'>) => clamp(float(0.5).sub(sd), 0, 1)
  const plate = max(abs(p.x).sub(d.x), abs(p.y).sub(d.y))
  const line = abs(p.x).sub(d.x)
  const foot = length(p).sub(d.x)
  const isPlate = d.z.lessThan(0.5)
  const sd = select(isPlate, plate, select(d.z.lessThan(1.5), line, foot))
  const ink = select(isPlate, cover(abs(sd.add(0.5)).sub(0.5)).mul(0.42), cover(sd))
  const paper = select(isPlate, cover(sd).mul(0.97), cover(sd.sub(1)).mul(0.7))
  mat.colorNode = mix(
    vec3(TAG_PAPER.r, TAG_PAPER.g, TAG_PAPER.b),
    vec3(INK.r, INK.g, INK.b),
    ink,
  )
  mat.opacityNode = max(ink, paper)
    .mul(d.w)
    .mul(attribute('alpha', 'float'))
    .mul(placeUniforms.enabled)
  return mat
}

function markerMaterial() {
  const mat = new THREE.MeshBasicNodeMaterial()
  screenAnchored(mat)
  const d = attribute('data', 'vec4')
  const shape = d.x
  const fill = vec3(d.y, d.z, d.w)
  // Drawn in pixels, from the interpolated offset: every stroke is a fixed width and
  // antialiased over one pixel, however large the mark, like an engraved symbol.
  const p = attribute('offset', 'vec2')
  const R = uv().x
  const r = length(p)
  const cover = (sd: THREE.Node<'float'>) => clamp(float(0.5).sub(sd), 0, 1)
  // Town: an ink dot with a paper hairline round it.
  const dotInk = cover(r.sub(R))
  const dotPaper = cover(r.sub(R.add(1)))
  // Capital: a fine ring round a dot, paper between them.
  const ringInk = cover(abs(r.sub(R.sub(0.7))).sub(0.65))
  const pip = cover(r.sub(R.mul(0.36)))
  const inside = cover(r.sub(R))
  // Rome: the capital's mark with a second, finer ring outside it.
  const outer = cover(abs(r.sub(R.add(2.3))).sub(0.45))
  const outerPaper = cover(r.sub(R.add(3.2)))
  // Seat: a diamond in its power's colour, outlined in ink.
  const dd = abs(p.x).add(abs(p.y)).sub(R).mul(0.7071)
  const dia = cover(dd.sub(0.5))
  const diaInk = cover(abs(dd).sub(0.6))
  const capitalInk = max(ringInk, pip)
  const ink = select(
    shape.greaterThan(2.5),
    max(capitalInk, outer),
    select(
      shape.greaterThan(1.5),
      diaInk,
      select(shape.greaterThan(0.5), capitalInk, dotInk),
    ),
  )
  const under = select(
    shape.greaterThan(2.5),
    max(inside, outerPaper.mul(0.5)),
    select(
      shape.greaterThan(1.5),
      dia,
      select(shape.greaterThan(0.5), inside, dotPaper.mul(0.55)),
    ),
  )
  const base = select(
    shape.greaterThan(1.5).and(shape.lessThan(2.5)),
    fill,
    vec3(PAPER.r, PAPER.g, PAPER.b),
  )
  mat.colorNode = mix(base, vec3(INK.r, INK.g, INK.b), ink)
  mat.opacityNode = max(ink, under)
    .mul(attribute('alpha', 'float'))
    .mul(placeUniforms.enabled)
  return mat
}

function textMaterial(
  f: FontData,
  atlas: THREE.Texture,
  gain: number,
  haloAlpha: number,
  inkColour = NAME_INK,
  haloColour = NAME_HALO,
  haloPx = 2.4,
) {
  const mat = new THREE.MeshBasicNodeMaterial()
  screenAnchored(mat)
  // One style everywhere, land or sea. (Choosing light or dark per name, by the ground
  // under it, reads as random: neighbours differ and names flip with the zoom.) The halo is wider than the land lettering's, and soft, so the
  // name holds on pale desert as well as on dark relief.
  const { ink, halo } = msdfInk(f, atlas, uv(), gain, haloAlpha, haloPx)
  mat.colorNode = mix(
    vec3(haloColour.r, haloColour.g, haloColour.b),
    vec3(inkColour.r, inkColour.g, inkColour.b),
    ink,
  )
  mat.opacityNode = max(ink.mul(0.97), halo)
    .mul(attribute('alpha', 'float'))
    .mul(placeUniforms.enabled)
  return mat
}
