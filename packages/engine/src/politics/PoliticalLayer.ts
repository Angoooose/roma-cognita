import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import { ROOT, TILE_TEXELS } from '@roma-cognita/world'
import { toHalf } from '../terrain/half.ts'
import { polityStyle } from './palette.ts'

/**
 * Who held what, when — the half of the political layer that changes with the year
 * (DESIGN.md §7.3). Terrain tiles carry only which atoms meet where; this turns the
 * claims table into per-atom colour tables for a year, which the terrain shader
 * reads. Changing the year rewrites a 2048×7 texture, never a tile.
 *
 * Two tables, `from` and `to`, and a row holding how far each atom has faded from
 * one to the other, all in one texture: a shader may read only sixteen. Each atom fades
 * on its own clock, from the moment its holder changes, so a year step never restarts or
 * disturbs a fade already under way: dragging the timeline, each change of hands
 * dissolves once and is gone.
 */

/** Width of the tables: one column per label. Labels are exact in half floats to 2048. */
export const TABLE_WIDTH = 2048
/** Rows: 0 fill (linear rgb, alpha), 1 ids (polity, power, evidence, is-sea), 2 border ink (rgb, is-client). */
const ROWS = 3

const tables = new Uint16Array(TABLE_WIDTH * (2 * ROWS + 1) * 4)
const rows = (first: number, count: number) =>
  tables.subarray(TABLE_WIDTH * first * 4, TABLE_WIDTH * (first + count) * 4)

function tablesTexture() {
  const t = new THREE.DataTexture(
    tables,
    TABLE_WIDTH,
    2 * ROWS + 1,
    THREE.RGBAFormat,
    THREE.HalfFloatType,
  )
  t.minFilter = t.magFilter = THREE.NearestFilter
  t.generateMipmaps = false
  t.colorSpace = THREE.NoColorSpace
  t.needsUpdate = true
  return t
}

/** Shared by every terrain tile's material. */
export const politicsTables = {
  texture: tablesTexture(),
  /** Each table's rows of it, and the first of them. */
  from: { data: rows(0, ROWS), row: 0 },
  to: { data: rows(ROWS, ROWS), row: ROWS },
  /**
   * One row, eased, 0 to 1: per label, how far `from` has faded into `to` (x), and how
   * far its claim has thinned (y, `showKind`).
   */
  mix: { data: rows(2 * ROWS, 1), row: 2 * ROWS },
}

/** How long one atom's change of hands takes to dissolve, ms. */
export const FADE_MS = 350

export const politicsUniforms = {
  /** 1 while any atom is fading, so at rest the shader skips the `from` lookups. */
  fading: uniform(0),
  /** 1 while any claim is thinned or turning, so otherwise the shader skips the lookup. */
  thinning: uniform(0),
  /** How far the legend is showing one kind of claim, 0 to 1: its colours grow richer. */
  showing: uniform(0),
  /** How strongly fills cover the ground; set from the zoom (§7.6). */
  fill: uniform(0.6),
  /** Border glow strength; rises as fills fade out close in. */
  glow: uniform(0.5),
  /** Master switch, for a physical-only view. */
  enabled: uniform(1),
  /** The focused polity's index in the tables (row 1, x), 0 for none. */
  focus: uniform(0),
  /** How far the focus has faded in, 0 to 1. */
  focusAmount: uniform(0),
}

// --- data.json, as written by pipeline/src/politics/build.ts ----------------------

interface End {
  year: number
  text: string
}
interface SourceRef {
  source: string
  locator?: string
  /** The words relied on, copied from the text; `…` marks a cut. */
  quote?: string
  /** The record's fields the quote states; `[]`: cited for context. */
  supports?: string[]
}
export interface ClaimRecord {
  atom: string
  polity: string
  relation:
    'province' | 'citizen-territory' | 'client' | 'allied' | 'independent' | 'occupied'
  from: End
  to: End
  confidence: 'certain' | 'probable' | 'uncertain'
  review: string
  /** `passage`: the place in the work the locator cites, when it can be read online. */
  sources: (SourceRef & { passage?: string })[]
  note?: string
}
interface RelationRecord {
  polity: string
  type: 'province-of' | 'citizen-territory-of' | 'client-of' | 'allied-to' | 'subject-of'
  of: string
  from: End
  to: End
}
export interface PolityRecord {
  id: string
  kind: string
  name: string
  /** Preferred names with the years they are in force (astronomical, inclusive). */
  names?: { text: string; from: number; to: number }[]
  from: End
  to: End
  ruler?: string
  confidence: 'certain' | 'probable' | 'uncertain'
  sources: (SourceRef & { passage?: string })[]
  note?: string
}
interface AtomRecord {
  id: string
  evidence: 'surveyed' | 'derived' | 'schematic'
  confidence: string
}
interface PoliticsData {
  window: [number, number]
  sea: number
  atoms: AtomRecord[]
  polities: PolityRecord[]
  claims: ClaimRecord[]
  relations: RelationRecord[]
  sources: Record<string, { citation: string; url?: string }>
}

/** What the inspector shows for a point on the map. */
export interface PoliticalHit {
  atom: string
  /** The holding claim in force this year, if any. */
  claim?: ClaimRecord
  polity?: PolityRecord
  /** The top of the chain of `province-of` / `client-of` links. */
  power?: PolityRecord
  /** The chain itself, polity first. */
  chain: { polity: PolityRecord; type: RelationRecord['type'] }[]
  /** The claim's sources, with their works' citations. */
  sources: CitedSource[]
  /** The polity's sources, likewise: for its kind, its years and its rulers. */
  politySources: CitedSource[]
}

/**
 * A source as the inspector prints it: the work, the place in it, and the words read
 * there. `id` is the work's in sources.yaml: the sources page has an entry for it (a
 * place's carries it once its labels are rebuilt).
 */
export interface CitedSource {
  id?: string
  citation: string
  url?: string
  locator?: string
  passage?: string
  quote?: string
  supports?: string[]
}

/** What the legend can show alone: whose ground it is, or how well that is known. */
export type ClaimKind = 'rome' | 'client' | 'other' | 'uncertain' | 'schematic'
/** How long a claim takes to thin or come back, ms. */
const THIN_MS = 260

/** A power in the legend: its colour, and a sample of its clients'. */
export interface LegendPower {
  id: string
  name: string
  fill: string
  client?: string
  /** How many atoms it holds, for ordering. */
  atoms: number
}

export interface PoliticsLegend {
  powers: LegendPower[]
  /** Some claim is uncertain: drawn as any other, and shown alone by the legend. */
  uncertain: boolean
  /** Some held frontier is schematic: a soft margin, no line. */
  schematic: boolean
  /** Some land has no claim: left uncoloured. */
  unclaimed: boolean
}

const ease = (t: number) => t * t * (3 - 2 * t)
const covers = (r: { from: End; to: End }, year: number) =>
  r.from.year <= year && year <= r.to.year
const EVIDENCE = { surveyed: 0, derived: 1, schematic: 2 } as const
/** Relations that make a polity part of another power, rather than an ally of it. */
const SUBORDINATE = new Set([
  'province-of',
  'citizen-territory-of',
  'client-of',
  'subject-of',
])

export class PoliticalLayer {
  data: PoliticsData | null = null
  year = 0
  private polityIndex = new Map<string, number>()
  private polityById = new Map<string, PolityRecord>()
  /** Per label: linear progress of its fade from `from` to `to`; 1 at rest. */
  private progress = new Float32Array(TABLE_WIDTH).fill(1)
  private last = 0
  private focusFade: { start: number; ms: number; from: number; to: number } | null = null
  /** The one kind of ground in its colours, if the legend asks for one. */
  private kind: ClaimKind | null = null
  /** Per label: linear progress towards thinned, and where it is going, 0 or 1. */
  private thin = new Float32Array(TABLE_WIDTH)
  private thinTo = new Uint8Array(TABLE_WIDTH)
  /** Linear progress of holding the fills up while one kind is shown. */
  private held = 0
  private lastThin: number | null = null
  /** The focused polity, if any. */
  focused: string | null = null
  private index: {
    maxLevel: number
    distanceTexels: number
    levels: Uint16Array[]
    palettes: Record<string, number[]>
  } | null = null
  private pickTiles = new Map<string, Promise<ImageData | null>>()

  async load() {
    const [data, index] = await Promise.all([
      fetch('/politics/data.json')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch('/politics/index.json')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
    if (index) {
      this.index = {
        ...index,
        levels: (index.levels as string[]).map(
          (b) => new Uint16Array(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)).buffer),
        ),
      }
    }
    if (!data) return
    this.data = data as PoliticsData
    this.data.polities.forEach((p, k) => {
      this.polityIndex.set(p.id, k + 1)
      this.polityById.set(p.id, p)
    })
    this.year = this.data.window[0]
    this.show(this.year, false)
  }

  get window(): [number, number] | null {
    return this.data?.window ?? null
  }

  /** Shows `year`; with `animate`, each atom that changes hands cross-fades. */
  setYear(year: number, opts: { animate?: boolean } = {}) {
    if (!this.data) return
    year = Math.round(year)
    if (year === this.year) return
    this.year = year
    this.show(year, !!opts.animate)
  }

  /**
   * Writes `year` into the tables. Where an atom is still fading when it changes again,
   * whichever state it shows more of becomes its `from` and the new one fades in over
   * it; going back to the state it is leaving reverses the fade where it stands.
   */
  private show(year: number, animate: boolean) {
    const next = new Uint16Array(TABLE_WIDTH * ROWS * 4)
    this.write(next, year)
    const from = politicsTables.from.data
    const to = politicsTables.to.data
    const p = this.progress
    const same = (a: Uint16Array, b: Uint16Array, label: number) => {
      for (let r = 0; r < ROWS; r++) {
        const o = (r * TABLE_WIDTH + label) * 4
        for (let k = 0; k < 4; k++) if (a[o + k] !== b[o + k]) return false
      }
      return true
    }
    const copy = (dst: Uint16Array, src: Uint16Array, label: number) => {
      for (let r = 0; r < ROWS; r++) {
        const o = (r * TABLE_WIDTH + label) * 4
        dst.set(src.subarray(o, o + 4), o)
      }
    }
    for (let label = 0; label < TABLE_WIDTH; label++) {
      if (!animate) {
        copy(to, next, label)
        copy(from, next, label)
        p[label] = 1
        continue
      }
      if (same(to, next, label)) continue
      if (p[label] < 1 && same(from, next, label)) {
        copy(from, to, label)
        copy(to, next, label)
        p[label] = 1 - p[label]
        continue
      }
      // The state shown more becomes the one faded from (smoothstep is symmetric about ½).
      if (p[label] >= 0.5) copy(from, to, label)
      copy(to, next, label)
      p[label] = 0
    }
    this.last = performance.now()
    this.aimThin(year)
    this.writeMix()
  }

  /**
   * Shows one kind of ground alone: its colours grow a little richer, and every other claim thins
   * to a trace over the land, which is left as it is. Null shows everything. It holds across year
   * changes.
   */
  showKind(kind: ClaimKind | null) {
    if (kind === this.kind) return
    this.kind = kind
    if (this.data) this.aimThin(this.year)
  }

  /** How far the fills are to be held up at zooms where they fade, 0 to 1. */
  get holdFills() {
    return ease(this.held)
  }

  /** Sets which claims are to be thin in `year`. */
  private aimThin(year: number) {
    this.data!.atoms.forEach((atom, k) => {
      const claim = this.kind && this.holding(atom.id, year)
      this.thinTo[k + 1] = claim && !this.isKind(this.kind!, atom, claim, year) ? 1 : 0
    })
  }

  private isKind(kind: ClaimKind, atom: AtomRecord, claim: ClaimRecord, year: number) {
    if (kind === 'uncertain') return claim.confidence === 'uncertain'
    if (kind === 'schematic') return atom.evidence === 'schematic'
    const { power, client } = this.resolve(claim.polity, year)
    if (kind === 'other') return power !== 'rome'
    return (
      power === 'rome' && (client || claim.relation === 'client') === (kind === 'client')
    )
  }

  /** Carries the thinning on; true while any is under way. */
  private tickThin(now: number) {
    const step = this.lastThin === null ? 0 : (now - this.lastThin) / THIN_MS
    const toward = (v: number, to: number) =>
      v < to ? Math.min(to, v + step) : Math.max(to, v - step)
    const heldTo = this.kind ? 1 : 0
    let moving = this.held !== heldTo
    this.held = toward(this.held, heldTo)
    politicsUniforms.showing.value = this.holdFills
    let turned = false
    for (let label = 0; label < TABLE_WIDTH; label++) {
      if (this.thin[label] === this.thinTo[label]) continue
      this.thin[label] = toward(this.thin[label], this.thinTo[label])
      turned = true
    }
    moving ||= turned
    // At rest the clock stops, so the next change starts from its own first frame.
    this.lastThin = moving ? now : null
    if (turned) this.writeMix()
    return moving
  }

  /** Eases each label's progress into the mix table; true while any is changing hands. */
  private writeMix() {
    const buf = politicsTables.mix.data
    let any = false
    let thinning = false
    for (let label = 0; label < TABLE_WIDTH; label++) {
      const t = this.progress[label]
      if (t < 1) any = true
      const thin = this.thin[label]
      if (thin > 0) thinning = true
      buf[label * 4] = toHalf(ease(t))
      buf[label * 4 + 1] = toHalf(ease(thin))
    }
    politicsTables.texture.needsUpdate = true
    politicsUniforms.fading.value = any ? 1 : 0
    politicsUniforms.thinning.value = thinning ? 1 : 0
    return any
  }

  /**
   * Brings a polity forward: outlined, its fill held up, the rest of the map dimmed.
   * Null lets it go. The focus is by polity, so it holds across year changes, and draws
   * nothing in a year the polity holds no ground.
   */
  setFocus(polity: string | null) {
    if (polity === this.focused) return
    const index = polity ? (this.polityIndex.get(polity) ?? 0) : 0
    this.focused = index ? polity : null
    const amount = politicsUniforms.focusAmount
    if (index) {
      // From one polity straight to another, the new one fades in from nothing.
      if (politicsUniforms.focus.value !== index) amount.value = 0
      politicsUniforms.focus.value = index
      this.focusFade = { start: performance.now(), ms: 220, from: amount.value, to: 1 }
    } else {
      // The index stays set while it fades out, and is cleared at the end.
      this.focusFade = { start: performance.now(), ms: 220, from: amount.value, to: 0 }
    }
  }

  /** Advances a cross-fade, the thinning or a focus fade; true while one is running. */
  tick(now: number) {
    let running = this.tickThin(now)
    if (politicsUniforms.fading.value) {
      const step = (now - this.last) / FADE_MS
      this.last = now
      const from = politicsTables.from.data
      const to = politicsTables.to.data
      const p = this.progress
      for (let label = 0; label < TABLE_WIDTH; label++) {
        if (p[label] >= 1) continue
        p[label] = Math.min(1, p[label] + step)
        // At rest an atom's two states agree, so a neighbour's fade reads it the same.
        if (p[label] === 1)
          for (let r = 0; r < ROWS; r++) {
            const o = (r * TABLE_WIDTH + label) * 4
            from.set(to.subarray(o, o + 4), o)
          }
      }
      this.writeMix()
      running = true
    }
    const f = this.focusFade
    if (f) {
      const t = Math.min(1, (now - f.start) / f.ms)
      politicsUniforms.focusAmount.value = f.from + (f.to - f.from) * t * t * (3 - 2 * t)
      if (t >= 1) {
        this.focusFade = null
        if (f.to === 0) politicsUniforms.focus.value = 0
      }
      running = true
    }
    return running
  }

  /** The power a polity answers to in `year`, and the chain of links to it. */
  resolve(polity: string, year: number) {
    const chain: { polity: string; type: RelationRecord['type'] }[] = []
    let client = false
    let at = polity
    for (let guard = 0; guard < 8; guard++) {
      const link = this.data!.relations.find(
        (r) => r.polity === at && SUBORDINATE.has(r.type) && covers(r, year),
      )
      if (!link) break
      chain.push({ polity: at, type: link.type })
      if (link.type === 'client-of' || link.type === 'subject-of') client = true
      at = link.of
    }
    return { power: at, chain, client }
  }

  /** The fill a polity is drawn in for `year`: its power's colour, washed if a client. */
  colourOf(polity: string, year: number): THREE.Color {
    if (!this.data) return new THREE.Color('#2A241E')
    const { power, client } = this.resolve(polity, year)
    return polityStyle(polity, power, { client }).fill
  }

  /**
   * What a legend keys for `year`, in the colours the map draws (sRGB hex): every
   * power holding ground, largest first, with a sample of its clients' shades; and
   * which of the drawn kinds of doubt occur that year.
   */
  legend(year: number): PoliticsLegend | null {
    const d = this.data
    if (!d) return null
    const hex = (c: THREE.Color) => `#${c.getHexString()}`
    const powers = new Map<string, LegendPower>()
    let uncertain = false
    let schematic = false
    let unclaimed = false
    for (const atom of d.atoms) {
      const claim = this.holding(atom.id, year)
      if (!claim) {
        unclaimed = true
        continue
      }
      if (claim.confidence === 'uncertain') uncertain = true
      if (atom.evidence === 'schematic') schematic = true
      const { power, client } = this.resolve(claim.polity, year)
      let entry = powers.get(power)
      if (!entry) {
        const name = this.named(this.polityById.get(power), year)?.name ?? power
        const fill = hex(polityStyle(power, power, { client: false }).fill)
        entry = { id: power, name, fill, atoms: 0 }
        powers.set(power, entry)
      }
      entry.atoms++
      // The same styling `write` gives the claim, so the samples are what is drawn.
      if (client || claim.relation === 'client')
        entry.client ??= hex(polityStyle(claim.polity, power, { client: true }).fill)
    }
    return {
      powers: [...powers.values()].sort((a, b) => b.atoms - a.atoms),
      uncertain,
      schematic,
      unclaimed,
    }
  }

  /** Every polity in the data, whatever the year. */
  get polities(): readonly PolityRecord[] {
    return this.data?.polities ?? []
  }

  /** The polity whose own claim holds `atom` in `year`, if any. */
  holderOf(atom: string, year: number) {
    return this.data ? this.holding(atom, year)?.polity : undefined
  }

  /** The polity as named in `year`, or its standing name. */
  nameOf(id: string, year: number) {
    const p = this.polityById.get(id)
    return p && (this.named(p, year)?.name ?? p.name)
  }

  /** A polity's record, for the inspector. */
  polity(id: string) {
    return this.polityById.get(id)
  }

  /** Every claim on an atom over the whole window, in order: who held it when, not only now. */
  claimsOf(atom: string): ClaimRecord[] {
    return (this.data?.claims ?? [])
      .filter((c) => c.atom === atom && c.relation !== 'occupied')
      .sort((a, b) => a.from.year - b.from.year)
  }

  private holding(atom: string, year: number) {
    // Occupation is a separate layer (packages/schema claimLayer); this draws holdings.
    return this.data!.claims.find(
      (c) => c.atom === atom && c.relation !== 'occupied' && covers(c, year),
    )
  }

  private write(buf: Uint16Array, year: number) {
    const d = this.data!
    buf.fill(0)
    const set = (label: number, row: number, v: [number, number, number, number]) => {
      const o = (row * TABLE_WIDTH + label) * 4
      for (let k = 0; k < 4; k++) buf[o + k] = toHalf(v[k])
    }
    const seaLabel = d.sea
    set(seaLabel, 1, [0, 0, 0, 1])
    d.atoms.forEach((atom, k) => {
      const label = k + 1
      const ev = EVIDENCE[atom.evidence] ?? 2
      const claim = this.holding(atom.id, year)
      if (!claim) {
        set(label, 1, [0, 0, ev, 0])
        return
      }
      const { power, client } = this.resolve(claim.polity, year)
      const isClient = client || claim.relation === 'client'
      const style = polityStyle(claim.polity, power, { client: isClient })
      set(label, 0, [style.fill.r, style.fill.g, style.fill.b, 1])
      set(label, 1, [
        this.polityIndex.get(claim.polity) ?? 0,
        this.polityIndex.get(power) ?? 0,
        ev,
        0,
      ])
      set(label, 2, [style.line.r, style.line.g, style.line.b, isClient ? 1 : 0])
    })
  }

  /** The atom under a point on the plane, and what held it in the current year. */
  async pick(x: number, y: number): Promise<PoliticalHit | null> {
    const atom = await this.atomAt(x, y)
    return atom ? this.hitAt(atom) : null
  }

  /** The atom under a point on the plane; null over the sea or unclaimed land. */
  async atomAt(x: number, y: number): Promise<string | null> {
    const d = this.data
    const idx = this.index
    if (!d || !idx) return null
    const level = idx.maxLevel
    const size = ROOT.size / 2 ** level
    const i = Math.floor((x - ROOT.x) / size)
    const j = Math.floor((y - ROOT.y) / size)
    const n = 2 ** level
    if (i < 0 || j < 0 || i >= n || j >= n) return null
    let label = idx.levels[level][j * n + i]
    if (label === 0xffff) {
      const key = `${level}/${i}/${j}`
      const img = await this.pickTile(key)
      if (!img) return null
      const N = TILE_TEXELS
      const step = size / (N - 1)
      const c = Math.round((x - (ROOT.x + i * size)) / step)
      const r = N - 1 - Math.round((y - (ROOT.y + j * size)) / step)
      const k = (r * N + c) * 4
      const pal = idx.palettes[key]
      label = img.data[k + 2] > 127 ? pal[img.data[k + 1]] : pal[img.data[k]]
    }
    if (label === 0 || label === d.sea) return null
    return d.atoms[label - 1]?.id ?? null
  }

  /** What held an atom in `year` (the year shown by default), as `pick` reports it. */
  hitAt(atom: string, year = this.year): PoliticalHit | null {
    const d = this.data
    if (!d) return null
    const claim = this.holding(atom, year)
    if (!claim) return { atom, chain: [], sources: [], politySources: [] }
    const { power, chain } = this.resolve(claim.polity, year)
    const polity = (id: string) => this.named(this.polityById.get(id), year)
    return {
      atom,
      claim,
      polity: polity(claim.polity),
      power: polity(power),
      chain: chain
        .map((l) => ({ polity: polity(l.polity)!, type: l.type }))
        .filter((l) => l.polity),
      sources: this.cite(claim.sources),
      politySources: this.cite(this.polityById.get(claim.polity)?.sources ?? []),
    }
  }

  private cite(sources: ClaimRecord['sources']): CitedSource[] {
    const works = this.data!.sources
    return sources.map((s) => ({
      id: s.source,
      ...(works[s.source] ?? { citation: s.source }),
      locator: s.locator,
      passage: s.passage,
      quote: s.quote,
      supports: s.supports,
    }))
  }

  /** The polity as named in `year`: Bithynia is Bithynia et Pontus from 63. */
  private named(p: PolityRecord | undefined, year: number): PolityRecord | undefined {
    const dated = p?.names?.find((n) => n.from <= year && year <= n.to)
    return p && dated ? { ...p, name: dated.text } : p
  }

  private pickTile(key: string) {
    let p = this.pickTiles.get(key)
    if (!p) {
      p = fetch(`/politics/${key}.webp`)
        .then((r) => (r.ok ? r.blob() : null))
        .then(async (b) => {
          if (!b) return null
          const bmp = await createImageBitmap(b, {
            colorSpaceConversion: 'none',
            premultiplyAlpha: 'none',
          })
          const canvas = new OffscreenCanvas(bmp.width, bmp.height)
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!
          ctx.drawImage(bmp, 0, 0)
          bmp.close()
          return ctx.getImageData(0, 0, canvas.width, canvas.height)
        })
        .catch(() => null)
      this.pickTiles.set(key, p)
    }
    return p
  }
}
