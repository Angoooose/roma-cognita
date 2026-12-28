/**
 * The records of DESIGN §5.1. Each schema parses the authored YAML and yields
 * the normalised form: era strings become astronomical endpoints (time.ts),
 * shorthand becomes the full dated list. `z.input<>` is what an author writes;
 * `z.output<>` is what the pipeline and engine read.
 *
 * Geometry never lives here. Atoms, routes, landscape changes and physical
 * features carry their shapes in GeoJSON under data/geometry/, keyed by the
 * same ids (§5.6).
 */
import { z } from 'zod'
import {
  ConfidenceSchema,
  historical,
  LonLatSchema,
  PleiadesIdSchema,
  SlugSchema,
  SourceRefSchema,
} from './common.ts'
import { EndSchema, StartSchema, intervalFields, type Endpoint } from './time.ts'

// --- source ------------------------------------------------------------------

export const SourceSchema = z
  .strictObject({
    id: SlugSchema,
    /** `ancient`: a text from antiquity. `modern`: scholarship, atlases. `dataset`: machine-readable data we ingest. */
    kind: z.enum(['ancient', 'modern', 'dataset']),
    citation: z.string().min(1),
    url: z.url().optional(),
    /** The text quotes are copied from: "Cary's Loeb translation, on ToposText". */
    edition: z.string().min(1).optional(),
    /** Required for datasets: the attribution screen and any re-licensing build are generated from it. */
    licence: z.string().min(1).optional(),
    /**
     * For a dataset a build reads directly, with no record between (Itiner-e's roads):
     * the pipeline step that uses it. Stands in for a citation.
     */
    usedBy: z.string().min(1).optional(),
    note: z.string().optional(),
  })
  .refine((s) => s.kind !== 'dataset' || s.licence, {
    message: 'a dataset source must state its licence',
    path: ['licence'],
  })
export type Source = z.output<typeof SourceSchema>

// --- name --------------------------------------------------------------------

/**
 * A dated, language-tagged name, written inline on the record it names. A name
 * with no dates inherits its target's interval; one with no sources inherits
 * its target's. The loader flattens these into `NameRecord`s.
 */
export const NameSchema = z.strictObject({
  text: z.string().min(1),
  /** BCP 47: `la`, `grc`, `grc-Latn`. Omitted where nobody has yet recorded it. */
  lang: z
    .string()
    .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, 'a BCP 47 tag such as "la" or "grc"')
    .optional(),
  preferred: z.boolean().optional(),
  from: StartSchema.optional(),
  to: EndSchema.optional(),
  sources: z.array(SourceRefSchema).min(1).optional(),
  note: z.string().optional(),
})
export type Name = z.output<typeof NameSchema>

export type NameTarget = {
  kind: 'polity' | 'place' | 'feature' | 'event' | 'faction'
  id: string
}

/** The flattened `name` entity of §5.1, with every inherited field filled in. */
export interface NameRecord {
  target: NameTarget
  text: string
  lang?: string
  preferred: boolean
  from: Endpoint
  to: Endpoint
  sources: z.output<typeof SourceRefSchema>[]
  note?: string
}

// --- atom --------------------------------------------------------------------

/**
 * One vertex of an outline, and how the frontier reaches it from the vertex
 * before. A bare `[lon, lat]` is a routing point joined by a straight line: out
 * over the sea, where the coast will cut it, or across ground where the
 * frontier is a convention and a straight line says so.
 */
export const LegSchema = z.union([
  LonLatSchema,
  z.strictObject({
    at: LonLatSchema,
    /**
     * `line` (the default): straight from the previous vertex.
     * `river`: down or up the modern main channel (HydroRIVERS) from the previous
     *   vertex to this one — for a frontier the sources put on a river.
     * `crest`: along the ridge in the DEM from the previous vertex to this one —
     *   for a frontier the sources put on a watershed or a range.
     * `curve`: a smooth curve through this run of `curve` vertices, for a zone
     *   whose edge nobody surveyed; it passes through every vertex.
     */
    via: z.enum(['line', 'river', 'crest', 'curve']).optional(),
    /** The Pleiades place the vertex stands on, if it is one; the build checks it is near. */
    pleiades: PleiadesIdSchema.optional(),
    /** What the vertex is: "Rubicon mouth", "Saltus Castulonensis". */
    note: z.string().optional(),
  }),
])
export type Leg = z.infer<typeof LegSchema>

/**
 * How an atom's outline is made, so the pipeline can rebuild it from its parts
 * (npm run atoms -w pipeline) without re-deciding anything. Every outline is
 * drawn out over the sea and clipped to land, so the coast is exact and only the
 * inland frontier is authored; then the atoms earlier in atoms.yaml are cut out
 * of it, so a frontier two atoms share is drawn once, by the earlier one, and
 * the later one is drawn to overlap it.
 */
export const ConstructionSchema = z.discriminatedUnion('method', [
  z.strictObject({
    method: z.literal('outline'),
    /** The frontier, vertex by vertex, closed back to the first. */
    edge: z.array(LegSchema).min(3),
  }),
  z.strictObject({
    method: z.literal('box'),
    /** West, south, east, north: an island, whose coast is its boundary. */
    bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  }),
])

export const AtomSchema = z.strictObject({
  id: SlugSchema,
  /**
   * How far the outline can be trusted, which sets how its borders are drawn:
   * `surveyed` solid, `derived` lighter, `schematic` a soft band with a dashed core.
   */
  evidence: z.enum(['surveyed', 'derived', 'schematic']),
  /** Set when this atom is a child of a split (§5.5); claims on the parent were rewritten onto it. */
  splitFrom: SlugSchema.optional(),
  /** The atom is the union of these parts — Hispania Citerior is the mainland outline plus a box round the Baliares. */
  construction: z.array(ConstructionSchema).min(1),
  /** Overrides where a polity's name hangs on this ground. The pipeline checks it stays inside. */
  anchor: z.strictObject({ at: LonLatSchema, note: z.string().optional() }).optional(),
  ...historical,
})
export type Atom = z.output<typeof AtomSchema>

// --- polity ------------------------------------------------------------------

export const PolityKindSchema = z.enum([
  'state',
  'province',
  'citizen-territory',
  'kingdom',
  'city-state',
  'league',
  'people',
  /**
   * A Roman commander holding ground against the government at Rome, as Sextus
   * Pompeius held Sicily in 43–36: not a state, and the provinces under him did not
   * stop being provinces, so his claims are occupation.
   */
  'command',
])

/**
 * A political unit, independent of ground. `kind` says what sort of thing it
 * is; how it stood to Rome is a `relation`, and what ground it held is a
 * `claim`, so each can be dated on its own.
 */
export const PolitySchema = z.strictObject({
  id: SlugSchema,
  kind: PolityKindSchema,
  names: z.array(NameSchema).min(1),
  ...intervalFields,
  /** Free text until rulers are records of their own. */
  ruler: z.string().optional(),
  ...historical,
})
export type Polity = z.output<typeof PolitySchema>

// --- claim -------------------------------------------------------------------

export const ClaimRelationSchema = z.enum([
  'province',
  'citizen-territory',
  'client',
  'allied',
  'independent',
  'occupied',
])
export type ClaimRelation = z.infer<typeof ClaimRelationSchema>

/**
 * Claims on one atom must not overlap within a layer. Holding and occupation
 * are separate layers: when Parthia overran Syria in 40 BCE the province did
 * not cease to be one, so both rows stand, and the map chooses which to draw.
 */
export const claimLayer = (r: ClaimRelation): 'holding' | 'occupation' =>
  r === 'occupied' ? 'occupation' : 'holding'

/** The time series: this atom, held by this polity, in this way, over these years. */
export const ClaimSchema = z.strictObject({
  atom: SlugSchema,
  polity: SlugSchema,
  relation: ClaimRelationSchema,
  ...intervalFields,
  /** The events that began it: the war, law or treaty the ground changed hands by. */
  startedBy: z.array(SlugSchema).default([]),
  /** The events that ended it, only where no claim follows: a successor's `startedBy` says it otherwise. */
  endedBy: z.array(SlugSchema).default([]),
  ...historical,
})
export type Claim = z.output<typeof ClaimSchema>

// --- relation ----------------------------------------------------------------

export const RelationTypeSchema = z.enum([
  'province-of',
  'citizen-territory-of',
  'client-of',
  'allied-to',
  'subject-of',
])

/** A polity-to-polity link over time: `numidia` is `client-of` `rome`. */
export const RelationSchema = z.strictObject({
  polity: SlugSchema,
  type: RelationTypeSchema,
  of: SlugSchema,
  ...intervalFields,
  ...historical,
})
export type Relation = z.output<typeof RelationSchema>

// --- seat --------------------------------------------------------------------

/** A polity drawn as its capital because nobody knows its extent. */
export const SeatSchema = z.strictObject({
  polity: SlugSchema,
  place: SlugSchema,
  ...intervalFields,
  ...historical,
})
export type Seat = z.output<typeof SeatSchema>

// --- place -------------------------------------------------------------------

/**
 * Something that can be written either as a single value holding for the
 * record's whole life, or as a dated list. The single form is what nearly
 * every row needs; the list is there for the colony founded half way through.
 */
const datedValue = <T extends z.ZodType>(value: T) =>
  z.union([
    value,
    z
      .array(z.strictObject({ value, ...intervalFields, note: z.string().optional() }))
      .min(1),
  ])

export const PlaceStatusSchema = z.enum([
  'caput mundi',
  'provincial seat',
  'royal seat',
  'conventus',
  'colonia',
  /**
   * A colony of Latin right: a self-governing ally of Rome, planted by Rome, whose
   * magistrates became Roman citizens. Italy's Latin colonies became municipia
   * under the lex Iulia of 90 BCE; many kept the title colonia.
   */
  'colonia latina',
  'municipium',
  'civitas libera',
  'civitas foederata',
  'emporium',
])

/**
 * 1 is the overview; 4 is a plate zoomed into one region; 5 is the plan of a city,
 * its monuments (DESIGN §7.7).
 */
export const TierSchema = z.number().int().min(1).max(5)

/**
 * What stood on a monument's site: `under construction` from the start of work to
 * the dedication, `being finished` where a source puts work on it after it was
 * dedicated, `burnt` from a fire until rebuilding began. Omitted, it stood
 * throughout its interval.
 */
export const PlaceConditionSchema = z.enum([
  'standing',
  'under construction',
  'being finished',
  'burnt',
])
/**
 * What of a monument survived to be built on again, on works rebuilding it: its
 * foundations only, its podium or base, or its walls (it was re-roofed and refitted).
 * Left out when the works began from bare ground, or the sources do not say.
 */
export const PlaceKeptSchema = z.enum(['footings', 'podium', 'walls'])

export interface Dated<T> {
  value: T
  from: Endpoint
  to: Endpoint
  note?: string
}

/** The parts a building's form is known by, in the order they are read out: from the ground up. */
export const FormPartSchema = z.enum([
  'base',
  'columns',
  'capitals',
  'walls',
  'roof',
  'sculpture',
  'court',
  'gates',
])

/**
 * How one part of a building of the model of Rome is known (DESIGN §7.7): what a source
 * says of it for this building, and what of it is drawn by guess. A part may have both.
 * `known` stands only on a quoted passage that `supports: [known]`, so what nobody has
 * cited can't pass for knowledge; `supports: [guessed]` cites the doubt.
 */
export const FormSchema = z
  .strictObject({
    part: FormPartSchema,
    known: z.string().min(1).optional(),
    guessed: z.string().min(1).optional(),
    /** The years it is so, for a building rebuilt; left out, all its years. */
    from: StartSchema.optional(),
    to: EndSchema.optional(),
    sources: z.array(SourceRefSchema).default([]),
  })
  .refine((f) => f.known || f.guessed, {
    message: 'say what of the part is known, or what is guessed',
  })
  .refine((f) => !f.known || f.sources.some((s) => s.supports?.includes('known')), {
    message: 'a part is known only on a quote that supports it; otherwise it is guessed',
    path: ['known'],
  })
export type FormPart = z.output<typeof FormSchema>

export const PlaceSchema = z
  .strictObject({
    id: SlugSchema,
    pleiades: PleiadesIdSchema.optional(),
    kind: z.enum([
      'settlement',
      'fort',
      'sanctuary',
      'pass',
      'port',
      'villa',
      // The monuments of a city plan (DESIGN §7.7).
      'temple',
      'basilica',
      'forum',
      'curia',
      'theatre',
      'circus',
      'archive',
      'library',
      'tomb',
      'bridge',
      'city-wall',
      'island',
      'river',
      'portico',
      'house',
      'altar',
      'obelisk',
      'statue',
      'prison',
      'fountain',
      'rostra',
      'arch',
      'comitium',
      'baths',
      'warehouse',
      'street',
      'road',
      // An aqueduct: its course drawn where it stood above ground (DESIGN §7.7).
      'aqueduct',
      // Ground outlined on a city plan, not built (DESIGN §7.7): a garden, a
      // sacred grove, a burial ground, a marsh.
      'garden',
      'grove',
      'cemetery',
      'marsh',
      // A basin of still water made in a city.
      'pool',
      // A heap raised by people: a tip.
      'mound',
      // A hill or quarter of a city, lettered on its plan and never outlined.
      'hill',
      'district',
    ]),
    location: LonLatSchema,
    /** For a monument, the settlement it stands in: search says "Temple, Roma". */
    within: SlugSchema.optional(),
    names: z.array(NameSchema).min(1),
    ...intervalFields,
    /** How loudly the place is lettered — curated, because Pleiades has no measure of importance. */
    prominence: datedValue(TierSchema).optional(),
    /** Roman civic status or administrative role, which is what a political map ranks by. */
    status: datedValue(PlaceStatusSchema).optional(),
    /** A monument's state over its interval: building works, a fire; for works rebuilding it, what was `kept`. */
    condition: z
      .union([
        PlaceConditionSchema,
        z
          .array(
            z.strictObject({
              value: PlaceConditionSchema,
              ...intervalFields,
              note: z.string().optional(),
              kept: PlaceKeptSchema.optional(),
            }),
          )
          .min(1),
      ])
      .optional(),
    /** For a building of the model of Rome, how each part of it is known. */
    form: z.array(FormSchema).min(1).optional(),
    /**
     * How the record was worked out, where that is more than its note tells: why a year
     * or a line was chosen, who holds what, and where each was read.
     */
    reasoning: z.string().optional(),
    labelSide: z.enum(['n', 's', 'e', 'w']).optional(),
    ...historical,
  })
  .transform((p) => {
    const expand = <T, D extends Dated<T>>(v: T | D[] | undefined): D[] =>
      v === undefined
        ? []
        : Array.isArray(v)
          ? v
          : [{ value: v, from: p.from, to: p.to } as D]
    return {
      ...p,
      prominence: expand(p.prominence),
      status: expand(p.status),
      condition: expand(p.condition),
    }
  })
export type Place = z.output<typeof PlaceSchema>

// --- person, faction, event --------------------------------------------------

/**
 * Someone an event names: our id for them, so events never depend on DPRR's. What
 * they did is in the events, each citing its own sources; nothing DPRR says of them is
 * written here but its number (data/README.md, "People").
 */
export const PersonSchema = z.strictObject({
  id: SlugSchema,
  names: z.array(NameSchema).min(1),
  /** DPRR's number for them, as Wikidata's P6863 records it. Absent for those DPRR lacks: Vercingetorix. */
  dprr: z.number().int().positive().optional(),
  ...historical,
})
export type Person = z.output<typeof PersonSchema>

/**
 * A side in Rome's own quarrels, where both sides are Rome and no polity tells them
 * apart: Caesar's in 49, Pompey's. Who was on it, and when, is read from the events:
 * Labienus fought for one and then the other.
 */
export const FactionSchema = z.strictObject({
  id: SlugSchema,
  names: z.array(NameSchema).min(1),
  ...intervalFields,
  ...historical,
})
export type Faction = z.output<typeof FactionSchema>

export const EventKindSchema = z.enum([
  'war',
  'revolt',
  'battle',
  'siege',
  /** An army or fleet moving, where the move is itself the event: the Rubicon. */
  'march',
  'law',
  /** A decision of the senate or a magistrate, short of a law. */
  'decree',
  'treaty',
  'embassy',
  'annexation',
  /** A general's procession at Rome, on the days it was held. */
  'triumph',
  'death',
])
export type EventKind = z.infer<typeof EventKindSchema>

/**
 * Where an event happened, with its own confidence: that Munda was fought is certain,
 * and where is not. Exactly one of `place` (at it), `near` (a place it was fought
 * near), `feature` (a river crossed) or `at` (a point no record holds).
 */
export const EventWhereSchema = z
  .strictObject({
    place: SlugSchema.optional(),
    near: SlugSchema.optional(),
    feature: SlugSchema.optional(),
    at: LonLatSchema.optional(),
    confidence: ConfidenceSchema,
    note: z.string().optional(),
  })
  .refine((w) => [w.place, w.near, w.feature, w.at].filter(Boolean).length === 1, {
    message: 'give exactly one of place, near, feature or at',
  })
export type EventWhere = z.output<typeof EventWhereSchema>

export const PartyRoleSchema = z.enum([
  'attacker',
  'defender',
  'commander',
  'proposer',
  'signatory',
  'envoy',
  /** Who did it, where no closer role fits: an assassin, the magistrate who decreed it. */
  'agent',
  /** Whom a decision fell on, for good or ill: a king recognised, a man outlawed. */
  'recipient',
  'victim',
])
export type PartyRole = z.infer<typeof PartyRoleSchema>

/**
 * One side of an event, or one role in it: people, the faction or polity they acted
 * for, what they did and how it went for them. Two people with different roles are
 * two parties. `sources` and `confidence` are the event's unless it gives its own.
 */
export const PartySchema = z
  .strictObject({
    people: z.array(SlugSchema).default([]),
    faction: SlugSchema.optional(),
    polity: SlugSchema.optional(),
    role: PartyRoleSchema,
    outcome: z.enum(['won', 'lost', 'indecisive']).optional(),
    sources: z.array(SourceRefSchema).min(1).optional(),
    confidence: ConfidenceSchema.optional(),
    note: z.string().optional(),
  })
  .refine((p) => p.people.length || p.faction || p.polity, {
    message: 'a party names people, a faction or a polity',
  })
export type Party = z.output<typeof PartySchema>

/** Something that happened, dated and cited. A war is an event the others are `partOf`. */
export const EventSchema = z
  .strictObject({
    id: SlugSchema,
    kind: EventKindSchema,
    names: z.array(NameSchema).min(1),
    /** What happened, in a sentence or two, for a reader who has never heard of it. */
    summary: z.string().min(1).max(160),
    from: StartSchema,
    /** Left out, it ended when it began. */
    to: EndSchema.optional(),
    /** The larger events it belongs to. Only events: where and who have their own fields. */
    partOf: z.array(SlugSchema).default([]),
    /** Events it began after, to order those a year alone does not. */
    after: z.array(SlugSchema).default([]),
    where: EventWhereSchema.optional(),
    parties: z.array(PartySchema).default([]),
    /** How far out the map marks it, as a settlement's. */
    prominence: z.number().int().min(1).max(4).optional(),
    ...historical,
  })
  .refine((e) => e.to || !e.from.open, {
    message: 'an open start needs its own end',
    path: ['to'],
  })
  .transform((e) => ({ ...e, to: e.to ?? e.from }))
export type HistoricalEvent = z.output<typeof EventSchema>

/**
 * One person, or a party with nobody named, in one event: the parties flattened by the
 * loader, with every inherited field filled in, so "what did Caesar take part in" is a
 * lookup.
 */
export interface ParticipationRecord {
  event: string
  person?: string
  faction?: string
  polity?: string
  role: PartyRole
  outcome?: 'won' | 'lost' | 'indecisive'
  confidence: z.output<typeof ConfidenceSchema>
  sources: z.output<typeof SourceRefSchema>[]
}

// --- route, landscape change, feature (schema only in v1) --------------------

/** A road segment. Only segments with a construction date ship: an undated road cannot move with the timeline. */
export const RouteSchema = z.strictObject({
  id: SlugSchema,
  class: z.enum(['main', 'secondary', 'minor']),
  /** The built interval. */
  ...intervalFields,
  name: z.string().optional(),
  ...historical,
})
export type Route = z.output<typeof RouteSchema>

/**
 * A correction to Itiner-e's dating of one of its lines: the sources show the road in
 * use by `from`, where Itiner-e leaves it undated or dates it later (the Salaria's
 * "Late Republic (72–30 BCE)", its paving, not the salt road). The roads build
 * (pipeline/src/roads/build.ts) dates every segment of that name from it, and says so.
 */
export const RoadCorrectionSchema = z.strictObject({
  id: SlugSchema,
  /** The Itiner-e line's `Name`, as the source spells it: "Rome-Nomentum". */
  itinere: z.string().min(1),
  /** The road the line is, as historians name it. */
  name: z.string().min(1),
  /** When it was in use: `from` is the first year the map draws it. */
  ...intervalFields,
  ...historical,
})
export type RoadCorrection = z.output<typeof RoadCorrectionSchema>

/** A dated correction to modern physical geography: silted bays, drained lakes, reservoirs. */
export const LandscapeChangeSchema = z.strictObject({
  id: SlugSchema,
  op: z.enum([
    'add-water',
    'remove-water',
    'add-marsh',
    'remove-marsh',
    'remove-reservoir',
    'river-course',
  ]),
  ...intervalFields,
  ...historical,
})
export type LandscapeChange = z.output<typeof LandscapeChangeSchema>

/** A named physical feature. "Always" is still a date range: `before …` to `after …`. */
export const FeatureSchema = z.strictObject({
  id: SlugSchema,
  kind: z.enum([
    'river',
    'mountain',
    'range',
    'cape',
    'sea',
    'gulf',
    'strait',
    'lake',
    'marsh',
    'plain',
    'island',
    /**
     * Ground watered by a great river's flood, drawn green where the river
     * crosses dry land. Its shape is derived offline from terrain
     * (pipeline/src/features/derive-floodplains.ts), never traced.
     */
    'floodplain',
  ]),
  pleiades: PleiadesIdSchema.optional(),
  names: z.array(NameSchema).min(1),
  ...intervalFields,
  ...historical,
})
export type Feature = z.output<typeof FeatureSchema>
