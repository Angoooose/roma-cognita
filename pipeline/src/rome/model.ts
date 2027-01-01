/**
 * The model of Rome (DESIGN.md §7.7): what the engine needs to build the city as a
 * museum model when the map is zoomed right into it — build/rome/ground.png,
 * model.json and model.bin.
 *
 * The model is an illustration, and the one place the atlas draws what no source
 * records (DESIGN.md §1, the exception in §7.7). It keeps the two apart:
 *
 * - **What is known** is built from the records: each monument's outline raised by
 *   its design (designs.ts: its type, size, columns and stairs, from its sources),
 *   the bridges, and the Servian Wall on its course (servian.ts, `WALL`). A temple with no
 *   design of its own is a plain shape, the same for each (`DEFAULT_TEMPLE`).
 * - **The city around them is generated** — houses and blocks of flats that nobody
 *   can map building by building for this period. Inside the wall city.ts lays out
 *   streets, blocks and the lots round them; the recorded streets, the monuments and
 *   the open squares are kept clear. Outside the wall a thinner suburb of detached
 *   houses.
 *   Where a monument was built within the window (Caesar's forum on the houses he
 *   bought up), houses stand on its site until the year it was begun.
 *   Beyond them the country (fields.ts): trees on the rows of its olive groves and
 *   orchards, scattered on its scrub, and in the recorded gardens and groves. All of
 *   it is seeded, so every build is the same.
 *
 * The ground under the model is the plate's smoothed relief with the river cut into
 * it (ground.png, heights in centimetres over two bytes), so the terrain can be laid
 * smooth there and everything sits on it exactly.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import polygonClipping from 'polygon-clipping'
import sharp from 'sharp'
import { EXAGGERATION, projection, WINDOW } from '@roma-cognita/world'
import type { Place } from '@roma-cognita/schema'
import { excavatedPieces, type StreetLine } from './streets.ts'
import {
  HALF,
  HOUSE_TERRACE_M,
  layCity,
  LOT_KIND,
  overlaps,
  ROOF,
  storeys,
} from './city.ts'
import {
  excavatedHouses,
  BANKSIDE,
  OUTSIDE,
  profileAt,
  SUBURBAN,
  GATE_SUBURB,
  TRANSTIBERIM,
  type Profile,
} from './areas.ts'
import { cragRings, noise, onPlane, type Patch, sculpt, scrubOn, uncut } from './crag.ts'
import { unread } from '../load.ts'
import { basinBank, digBasin, patchGround, raiseGround, endedAt, outside } from './dug.ts'
import type { GroundChange } from './dug.ts'
import {
  AGAINST_WALL,
  FANTI,
  WALL_DECAY,
  builtFrom,
  fillTo,
  missedBy,
  MISSED_MOST,
  looseAt,
  OPEN_HILLS,
  type Curve,
} from './extent.ts'
import { fords, joined, wornLanes, zeroLines, type WornLane } from './network.ts'
import { pathsFrom, type PathsInput } from './paths.ts'
import { layFurniture } from './furniture.ts'
import { mulberry32 } from './random.ts'
import {
  boundaries,
  inPoly,
  openGround,
  rowsIn,
  shareOut,
  sizeOf,
  spanOf,
  without,
} from './holdings.ts'
import {
  type Field,
  layField,
  layPlot,
  orchardRows,
  type Plot,
  portUse,
  USE,
  useOf,
  usesOf,
  vineRows,
} from './plots.ts'
import { COMPITUM_APART_M, layShrines, renewed, SHRINE, type Wall } from './shrines.ts'
import { COURSES, type Crossing, layCourse } from './aqueducts.ts'
import {
  DEFAULT_TEMPLE,
  designFootprints,
  DESIGNS,
  type Design,
  planeBearing,
} from './designs.ts'
import { ARCH_HALF_M, BREACHES, type Course, type CourseGate, STEP_M } from './servian.ts'
import {
  type Fields,
  fieldTrees,
  LAND,
  type RecordedGround,
  RIVERSIDE_M,
  TREE,
} from './fields.ts'
import { FORUM_PAVING_PIECES, levelOf } from './ground.ts'
import { ISLAND, islandAt, islandRing } from './island.ts'
import { bankOf, type BridgeSite, deckProfile } from './bridges.ts'
import { type FarmKind, farmKind, layFarm, rangeCorners } from './farms.ts'
import { tombOf } from './tombs.ts'
import { bankPlants } from './riverside.ts'
import {
  cutGround,
  type Ribbon,
  ribbonRing,
  setLevels,
  toRibbons,
  parkTrees,
  wetPlants,
} from './campus.ts'
import { bandBehind, type Wharf, wharfGround } from './wharf.ts'
import { MENDS } from './mends.ts'
import { bench, chain, type Held, HOLD, slide, trim } from './relief.ts'

type Pt = [number, number]

export interface ModelInput {
  out: string
  grid: { x0: number; y1: number; width: number; height: number; texel: number }
  raw: Float32Array
  smooth: Float32Array
  circuit: Pt[]
  /** The wall's course and gates (servian.ts). */
  course: Course
  streets: StreetLine[]
  riverRings: Pt[][]
  /** What the suburbs' outlines (`builtGround`) take in over the Tiber from the city, where they were not built. */
  overRiver: Pt[][]
  /** The river's course, downstream, in even steps (riverside.ts). */
  riverCourse: Pt[]
  /** The bridges placed over the river, which is fitted to them (bridges.ts). */
  bridges: BridgeSite[]
  /** The ways from a bridge's end to the street it met (bridges.ts `landings`), and round the docks (wharf.ts). */
  landings: Pt[][]
  /** The quays along the river port (wharf.ts). */
  wharves: Wharf[]
  /** Signed distance to the river, metres, clamped (plate.ts). */
  water: Float32Array
  /** Signed distance to the hull of the plan, metres (plate.ts). */
  reach: Float32Array
  reachM: number
  outlines: { id: string; kind: string; polys: Pt[][][] }[]
  places: Map<string, Place>
  /** The country outside the wall (fields.ts), whose groves and orchards the model plants. */
  fields: Fields
  grounds: RecordedGround[]
  /** The streams, hollows and paths of the Campus (campus.ts); the streams' levels are set here. */
  ribbons: Ribbon[]
}

/** How far off its middle a stream is picked, metres: wider than its water, to be hit. */
const STREAM_PICK_M = 4

/**
 * How each kind of monument is raised: the body's height and roof over it, metres,
 * and a podium under it. Typical heights for the type, not measurements — the
 * model's one liberty with the known buildings.
 */
const MASSING: Record<
  string,
  { body: number; roof: 'gable' | 'hip' | 'flat'; podium?: number }
> = {
  temple: { body: 12, roof: 'gable', podium: 4 },
  basilica: { body: 14, roof: 'hip' },
  curia: { body: 18, roof: 'gable' },
  archive: { body: 16, roof: 'flat' },
  library: { body: 13, roof: 'gable' },
  house: { body: 8, roof: 'hip' },
  prison: { body: 5, roof: 'flat' },
  portico: { body: 8, roof: 'hip' },
  sanctuary: { body: 2, roof: 'flat' },
  fountain: { body: 1.2, roof: 'flat' },
  rostra: { body: 3.5, roof: 'flat' },
  tomb: { body: 12, roof: 'flat' },
  warehouse: { body: 9, roof: 'hip' },
}

/**
 * Temples placed by a point (the records with no outline): the size of one, width by
 * length in metres, a typical mid-Republican temple on its podium, until its design
 * (designs.ts) gives its own. Its point and the slope place it.
 */
const POINT_TEMPLE: {
  size: [number, number]
  sizes: Record<string, [number, number]>
  /** Temples whose remains fix how they lie: the direction their fronts face, radians from east. */
  facing: Record<string, number>
} = {
  size: [12, 20],
  sizes: {},
  facing: {},
}

/**
 * What the known buildings were faced with in the window, where Platner & Ashby say
 * (checked against each article), from the year given, astronomical.
 * A building not listed, or before its first entry, is drawn in white stucco over
 * tufa or peperino, the Republic's usual finish: Rome's first marble temple was
 * Metellus's of 146 BCE (Iuppiter Stator, p. 304), and marble only became the rule
 * under Augustus. Where the article's marble is of a later rebuilding (Castor,
 * Concord, Vesta, the Basilica Aemilia, the Curia), it is not taken.
 */
const STONE_OF: Record<
  string,
  { from: number; stone: 'stucco' | 'marble' | 'travertine'; why: string }[]
> = {
  'ara-pacis': [
    {
      from: -100000,
      stone: 'marble',
      why: '"constructed entirely of Luna marble" (DAR, Pax Augusta, Ara)',
    },
  ],
  pantheon: [
    {
      from: -100000,
      stone: 'marble',
      why: 'a guess from its bronze capitals (Pliny, NH 34.13) and the marble floor found under the later one (DAR, Pantheum)',
    },
  ],
  'saepta-iulia': [
    {
      from: -25,
      stone: 'marble',
      why: 'dedicated by Agrippa in 26 BCE, "adorned with marble tablets" (Dio 53.23.1–2)',
    },
  ],
  diribitorium: [
    {
      from: -100000,
      stone: 'travertine',
      why: 'a guess: squared stone, of a kind not said, with a travertine floor (DAR, Diribitorium)',
    },
  ],
  'pons-fabricius': [
    {
      from: -100000,
      stone: 'travertine',
      why: '"built of tufa and peperino faced with travertine" (Pons Fabricius, p. 400)',
    },
  ],
  'pons-cestius': [
    {
      from: -100000,
      stone: 'travertine',
      why: 'as the Fabricius: "the general appearance and form of the two bridges were doubtless about the same" (Pons Cestius, p. 400)',
    },
  ],
  'pons-agrippae': [
    {
      from: -100000,
      stone: 'travertine',
      why: 'its pier and abutment "composto di grandi blocchi di travertino" (Borsari 1887, p. 326)',
    },
  ],
  'porticus-vipsania': [
    {
      from: -100000,
      stone: 'stucco',
      why: 'a guess: no stone of it is known',
    },
  ],
  'aedes-saturni': [
    {
      from: -41,
      stone: 'marble',
      why: 'rebuilt from 42 BCE by Plancus; "the existing podium belongs to the temple of Plancus … covered with marble facing" (Aedes Saturni, p. 464)',
    },
  ],
  regia: [
    {
      from: -35,
      stone: 'marble',
      why: 'rebuilt by Domitius Calvinus in 36 BCE "of solid blocks of white marble", its walls before of cappellaccio (Regia, pp. 441–442)',
    },
  ],
  'forum-iulium': [
    {
      from: -53,
      stone: 'marble',
      why: "fragments of its porticoes' order, of the moment when, the Luna quarries open, 'l'uso del tradizionale tufo o travertino stuccato fu rimpiazzato da quello del marmo' (Mercati di Traiano, Sezione del Foro di Cesare)",
    },
  ],
  'forum-augustum': [
    {
      from: -100000,
      stone: 'marble',
      why: "its square and temple of white Luna marble (Ungaro 2025, p. 53), its porticoes' columns yellow (Dal Monte 2021, p. 265)",
    },
  ],
  'aedes-martis-ultoris': [
    {
      from: -100000,
      stone: 'marble',
      why: 'its columns "are of white marble" and its cella lined with it (Forum Augustum, p. 222)',
    },
  ],
  'basilica-aemilia': [
    {
      from: -12,
      stone: 'marble',
      why: 'its front and its steps of white marble (Gorski & Packer 2015, p. 105; Basilica Aemilia, p. 74)',
    },
  ],
  'basilica-iulia': [
    {
      from: -9,
      stone: 'marble',
      why: '"the entire outside of the building was constructed originally of white marble" (Basilica Julia, pp. 79–80)',
    },
  ],
  'fornix-augusti': [
    {
      from: -100000,
      stone: 'marble',
      why: '"Remnants of a marble arch" (DAR, Fornix Augusti)',
    },
  ],
  'arcus-lentuli-et-crispini': [
    {
      from: -100000,
      stone: 'travertine',
      why: 'a guess: as the arch of Dolabella, whose inscription has the same wording',
    },
  ],
  'arcus-augusti-parthicus': [
    {
      from: -100000,
      stone: 'marble',
      why: 'its piers of Proconnesian marble, the rest of Luna marble (Gorski & Packer 2015, pp. 305–306)',
    },
  ],
  'porticus-gai-et-lucii': [
    {
      from: -100000,
      stone: 'marble',
      why: 'the blocks of the porch at that corner are of white marble (Basilica Aemilia, p. 74)',
    },
  ],
  'miliarium-aureum': [
    {
      from: -100000,
      stone: 'marble',
      why: 'its base "a round, white marble podium" (Gorski & Packer 2015, p. 159)',
    },
  ],
  'aedes-vestae': [
    {
      from: -12,
      stone: 'marble',
      why: 'a guess, with the other temples rebuilt in the Forum in those years; its podium is Augustan (DAR, Vesta, Aedes)',
    },
  ],
  'aedes-castoris': [
    {
      from: -6,
      stone: 'marble',
      why: 'its podium "covered with marble", its columns and entablature of Luna marble (Aedes Castoris, p. 104; Gorski & Packer 2015, p. 294)',
    },
  ],
  'aedes-concordiae': [
    {
      from: -6,
      stone: 'marble',
      why: '"entirely covered with marble" (Concordia, p. 140)',
    },
  ],
  'sepulcrum-cestii': [
    {
      from: -100000,
      stone: 'marble',
      why: 'cased in slabs of Luna marble (Soprintendenza Speciale di Roma)',
    },
  ],
  'aedes-dianae-aventinensis': [
    {
      from: -25,
      stone: 'marble',
      why: 'a guess: no stone of it is known, and marble was the rule for a great temple under Augustus',
    },
  ],
  'aedes-minervae-aventinensis': [
    { from: -15, stone: 'marble', why: 'a guess, as Diana beside it' },
  ],
  'aedes-cereris-liberi-liberae': [
    { from: 8, stone: 'marble', why: 'a guess, as the other temples Augustus rebuilt' },
  ],
  'aedes-iovis-tonantis': [
    {
      from: -100000,
      stone: 'marble',
      why: 'its walls of solid blocks of marble (Pliny, NH 36.50)',
    },
  ],
  'aedes-veneris-genetricis': [
    {
      from: -100000,
      stone: 'marble',
      why: '"pycnostyle … and built of solid marble" (Forum Iulium, p. 226)',
    },
  ],
  'aedes-iovis-statoris-metelli': [
    {
      from: -100000,
      stone: 'marble',
      why: 'Metellus was "the first to build a temple in Rome entirely of marble" (Iuppiter Stator, p. 304)',
    },
  ],
  'porticus-octaviae': [
    {
      from: -100000,
      stone: 'marble',
      why: 'its entrance\'s columns "tre rocchi di marmo lunense" (Ciancio Rossetto 2022, n. 40), and marble possible on the front\'s too (§ 37)',
    },
  ],
  'ianus-statuae-pompei': [
    { from: -100000, stone: 'marble', why: '"a marble arch" (Suetonius, Augustus 31)' },
  ],
  'aedes-divi-iulii': [
    {
      from: -100000,
      stone: 'marble',
      why: '"Prächtige Marmorverkleidung zierte den Tempelbau" (Digitales Forum Romanum, Caesartempel)',
    },
  ],
  'aedes-martis-in-circo': [
    {
      from: -100000,
      stone: 'marble',
      why: "Hermodorus's temple of about 133 BCE, its columns of Greek marble 1.10–1.15 m thick, the second marble temple in Rome after Jupiter Stator's (Cavallero 2018, pp. 325–327)",
    },
  ],
  'aedes-apollinis-palatini': [
    {
      from: -100000,
      stone: 'marble',
      why: '"constructed of solid blocks of white Luna marble" (Aedes Apollinis Palatini, p. 17)',
    },
  ],
  'aedes-apollinis': [
    {
      from: -33,
      stone: 'marble',
      why: "Sosius's rebuilding from about 34 BCE: its porch of Luna marble, the rest plastered to match (DAR, Apollo Medicus Sosianus; Grawehr 2022, p. 168)",
    },
  ],
  'aedes-herculis-olivarii': [
    {
      from: -100000,
      stone: 'marble',
      why: 'its colonnade and cella of Pentelic marble, "the blocks of the cella being solid" (Platner & Ashby, Portunium, p. 430)',
    },
  ],
  'sepulcrum-bibuli': [
    {
      from: -100000,
      stone: 'travertine',
      why: 'travertine for the visible parts, tufa behind (Platner & Ashby, Sepulcrum Bibuli, p. 477)',
    },
  ],
  'mausoleum-augusti': [
    {
      from: -100000,
      stone: 'travertine',
      why: '"faced with travertine, or, as some think, marble" (Mausoleum Augusti, p. 332)',
    },
  ],
}

/**
 * The Forum's paving: Monte Verde tufa at the Sullan level, and travertine slabs at
 * Caesar's, on which the altar of the Divus Julius was set (Forum Romanum, pp.
 * 232–233; Aedes Divi Juli, p. 287). The year of Caesar's relaying is not recorded;
 * it is taken as 44 BCE, when his works in the Forum (the Rostra, the Curia) began.
 * The travertine that survives is Augustan, Surdinus's (Forum Romanum, p. 234).
 */
const FORUM_PAVING = [
  { from: -100000, stone: 'tufa' },
  { from: -43, stone: 'travertine' },
]

/**
 * The Arx's summit and the Asylum, lon/lat and radius, metres: open ground, no houses.
 * The Asylum is the saddle between the summits, under the Piazza del Campidoglio, out
 * to the halls of the Tabularium on its Forum side.
 */
const CAPITOL_OPEN: [[number, number], number][] = [
  [[12.4835, 41.8948], 60],
  [[12.48285, 41.89325], 65],
]
/**
 * The ground between the foot of the Capitol and the Forum's head, kept open: the
 * Area Volcani, at whose level the Tabularium's substructure began (Platner & Ashby,
 * Tabularium, p. 507), and the Clivus Capitolinus climbing past Saturn and turning up
 * the hill (Clivus Capitolinus, p. 122): the ground the Tabularium's front, Concord
 * and Saturn close round.
 */
const FORUM_HEAD = ['tabularium', 'aedes-concordiae', 'aedes-saturni']
/**
 * The slope the Tabularium was cut into, before it: "older buildings, constructed on
 * multiple levels along the slope of the hill and probably destroyed by fire in 83 B.C."
 * (Musei Capitolini, Foundation area). Floors of three rooms are all that is known of
 * them, so they are generated houses, in rows across the slope down from the saddle, in
 * the Tabularium's own frame: `v` a row's front and back edge, metres before its middle,
 * `u` its ends, `floors` its storeys. The top row stops short of Veiovis's temple.
 */
const TABULARIUM_SLOPE = {
  site: 'tabularium',
  from: -100000,
  to: -83,
  rows: [
    { v: [20.5, 12.5], u: [-34, 34], floors: [2, 3] },
    { v: [10.5, 2.5], u: [-34, 33], floors: [2, 3] },
    { v: [0.5, -8], u: [-34, 3], floors: [1, 2] },
  ],
  /**
   * A house's frontage, and the stair up the slope left after every second or third.
   * They look on a slope and not a street, so they are houses with a door and no shops:
   * under the 12 m from which a house's front has them (ModelLayer `wallPaint`).
   */
  width: [7.5, 11.5],
  stair: 2.2,
} as const
/**
 * The buildings of the Vestals' precinct, the ground among them kept open, and the pool
 * of Juturna, whose own precinct bounded it on the west (Van Deman 1909, p. 12).
 */
const VESTALS = [
  'aedes-vestae',
  'regia',
  'atrium-vestae',
  'domus-publica',
  'lacus-iuturnae',
]
/**
 * More of that ground, lon/lat: the grove of Vesta behind the two houses, down from the
 * Nova Via (its extent is not known; drawn as the ground between them and the street),
 * and the shops along the Sacra Via before the chief priest's.
 */
const VESTALS_GROUND: [number, number][] = [
  [12.48612, 41.89132],
  [12.48665, 41.89114],
  [12.48681, 41.8911],
  [12.48663, 41.89182],
  [12.48689, 41.89173],
]
/** Where the grove's trees gather, lon/lat. */
const VESTALS_GROVE: [number, number][] = [
  [12.48633, 41.89137],
  [12.48656, 41.89129],
]
/** The Asylum's two groves, lon/lat: trees towards each summit. */
const ASYLUM_GROVES: [number, number][] = [
  [12.48238, 41.89352],
  [12.48288, 41.89308],
]

/** How far out from a pit's edge the ground's height is told to its building, metres. */
const RIM = [-2.5, 0, 2.5, 5, 7.5]

/**
 * A levelled site (`bakeModel`), metres: the walk round a building at its level, and how
 * far beyond it the ground eases back.
 */
const SITE = { walk: 3, ease: 10 }
/** How near a house stands to a lane that serves it, metres. */
const LANE_SERVES_M = 7
/** The designs that are open ground, with no walls of their own to go down to lower ground. */
const UNBUILT = new Set<string>(['square', 'quay'])
/**
 * A site built up as a terrace over falling ground (a design's `level: 'top'`): the
 * terrain's mesh cannot turn as sharply as its wall, so its edge would show outside as a
 * ragged bank. The ground under it instead keeps the height it has outside the wall for
 * `inside` metres in, wider than the mesh's step, and climbs to its level by `level`,
 * hidden under its floor; `step` is the least drop, metres, this is done for.
 */
const TERRACE = { inside: 6, level: 12, step: 1.5 }

/**
 * A hill raised behind a front cut into it (a design's `bank`), metres: how far behind
 * the front it starts to climb, how far its top runs on level, and how near a street
 * its foot comes and how far from it the hill is whole; how far round the front it is
 * left as the rock needs it, and beyond that how much of its height it varies by, and
 * how far its slopes are worn into each other.
 */
const BANK = { foot: 2.5, top: 40, road: 6, clear: 16, brow: 12, uneven: 0.3, round: 14 }

/**
 * A circus's sunk arena (a design's `arena`), metres: how far its floor runs level beyond
 * its edge, under the stands, and how far the ground lies under its sand. The bank
 * climbs evenly, so it meets the sand in a clean line.
 */
const ARENA = { flat: 4, under: 0.7 }

/**
 * A site cut into a hillside on some sides only (a design's `cut`): how far beyond its
 * other sides today's higher ground is taken down to its level, how steeply, as a
 * share of the distance, the hill rises again from the top of its retaining wall, and
 * that wall's thickness (the engine's, buildModel.ts), standing against the building;
 * how far in from such a wall the ground under a building built out over lower
 * ground follows the hill outside it (wider than the terrain mesh's step); and how
 * far across it, as a share of its depth from its open sides, that ground climbs from
 * its foot to its level, the hillside's top under the rest of it.
 */
const CUT = { lower: 30, rise: 0.5, wall: 1.4, inside: 10, slope: 0.6 }
/**
 * The buildings round the Forum's square: those of the Forum proper, then those of
 * the Comitium at its north-west end.
 */
const FORUM_FRONTS = [
  'aedes-saturni',
  'aedes-castoris',
  'basilica-iulia',
  'basilica-aemilia',
  'curia-iulia',
  'regia',
  'aedes-vestae',
  'aedes-divi-iulii',
  'aedes-concordiae',
  'carcer',
  'curia-hostilia',
  'rostra-vetera',
  'rostra',
]
/** The Forum's square: how far round it its level eases back to the ground, metres. */
const FORUM = { ease: 30 }

/**
 * The Servian Wall as it was built (DESIGN.md §7.7), metres:
 * - `thick`: the curtain of squared Grotta Oscura tufa, 3.5–4 m thick where it stands
 *   free (Termini; the Via di Sant'Anselmo on the Aventine), laid dry in courses of two
 *   Roman feet (Platner & Ashby, Murus Servii Tullii; Middleton 1892).
 * - `walk`: its wall-walk over the ground, where it stands free or crowns a hill's
 *   brow, which with the parapet makes it a little over 10 m high: the stretch at
 *   Termini still stands "more than 10 metres high" (Museo Virtuale delle Mura), and the
 *   Aventine's 13–15 m on its outer face (Lanciani 1897; Middleton 1892).
 * - `parapet` over the walk, with battlements `merlon` wide every `bay`: a reasonable
 *   reconstruction, not a survival. Strabo (5.3.7) has the agger carry "a wall with
 *   towers", and the city's walls and towers were repaired in 353, 217 and 212 BCE
 *   (Livy 7.20, 22.8, 25.7).
 * - `clear`: how far the generated houses keep from its inner face, and `clearOut`
 *   from its outer face, where the ground at its foot was kept open.
 * - `gate`: a gatehouse, two bastions `bastion` wide either side of its openings, each
 *   `passage` wide (the one early opening measured is 3.3 m, Platner & Ashby, Porta
 *   Trigemina) with a `pier` between two of them. They stand out `proud` of the wall's outer
 *   face; behind it a court closes in to an inner gate `court` deep, after the plans of the
 *   Portae Collina, Viminalis and Sanqualis.
 * - `tower`: the agger's towers, how far apart (the spacing is not recorded).
 * - `buttress`: the agger's buttresses, `wide` along the wall and standing out `deep` from
 *   it, `gap` apart: 9 ft, 7 ft 9 in and 11 ft 6 in (Middleton 1892, vol. 1, fig. 18).
 */
const WALL = {
  thick: 3.8,
  walk: 8.5,
  parapet: 1.8,
  merlon: 1.6,
  bay: 2.8,
  clear: 3,
  clearOut: 12,
  gate: { passage: 3.6, pier: 1.8, bastion: 6.2, proud: 4, court: 11 },
  tower: 36,
  buttress: { wide: 2.74, gap: 3.5, deep: 2.36 },
}
/** Half a gatehouse's length along the wall. */
const gateHalf = (openings: number) =>
  (openings * WALL.gate.passage + (openings - 1) * WALL.gate.pier) / 2 + WALL.gate.bastion
/**
 * The middle of a gatehouse, on the wall. Its road runs through the middle opening, or
 * with two of them the left as one leaves the city: the right one of the Porta Carmentalis was
 * unlucky, the Fabii having gone out by it to their deaths (Livy 2.49).
 */
const gateMiddle = (gt: CourseGate): Pt => {
  const side = gt.openings % 2 ? 0 : (WALL.gate.passage + WALL.gate.pier) / 2
  return [gt.at[0] + gt.out[1] * side, gt.at[1] - gt.out[0] * side]
}
/** How far the curtain runs on into a gatehouse's bastions, so no gap shows between them. */
const INTO_BASTION_M = 4
/**
 * The row of arched openings in the wall's upper part on the Aventine: at the surveyed
 * stretch along the Via di Sant'Anselmo, whose wall is thought to have carried them
 * for catapults. Of the row one arch stands whole and the start of the next, 11 ft
 * 6 in wide with about 9 ft of wall between (Middleton 1892, vol. 1, pp. 140–141,
 * fig. 20); how many there were is not known. They are drawn from 87 BCE, when the consuls "planted
 * engines" on the walls (Appian, Civil Wars 1.66); Platner & Ashby date them 90–80 BCE, Middleton with
 * the wall itself.
 */
const ENGINES = { near: [12.48208, 41.880409], bays: 5, bay: 6.25, from: -86 } as const
/**
 * The agger on the Esquiline plateau, from the Porta Collina to the Porta Esquilina,
 * metres: in front of the wall a `berm`, then a ditch `ditch` wide and `depth` deep
 * ("more than a hundred feet broad where it is narrowest, and thirty feet deep",
 * Dionysius 9.68; the section Lanciani saw cut in 1861–62 agrees); behind it a bank of
 * earth `bank` high with a flat top `top` wide, sloping down to the city over `run`
 * (Middleton 1892, fig. 18; Platner & Ashby, Agger). The ground rises to it only from
 * `behind` the wall, over `rise`: the terrain's cells are too coarse for its height to
 * stop at the wall's inner face, and it would stand out through the outer one. The
 * wall lays the bank's top over the gap itself (engine wall.ts `bankTop`). It runs out over `ends` at the
 * gates at its ends; each of its gates crosses the ditch on a causeway `causeway`
 * wide either side of its road, and cuts through the bank `cut` wide. A road runs along the
 * ditch's outer edge, its middle `brink` beyond it (`ditchRoad`).
 */
const AGGER = {
  berm: 4,
  ditch: 30,
  depth: 9,
  bank: 10,
  behind: 4,
  rise: 1,
  top: 13,
  run: 16,
  brink: 7,
  ends: 40,
  causeway: 7,
  cut: 5,
}
/** A year past the window's end, for what is not lost within it. */
const NEVER = 9999
/** How far behind the wall's inner face the terrain has reached the bank's top, metres. */
const BANK_TOP_M = 9

/**
 * The agger's berm and ditch, stretch by stretch between its gates: a ring round each,
 * plane metres, and a point in it. Turf, not fields (plate.ts).
 */
export function aggerDitches(course: Course): { ring: Pt[]; at: Pt }[] {
  const { gates } = course
  const [a0, a1] = course.agger
  const out = (i: number, d: number) => offAgger(course, i, d)
  const far = WALL.thick / 2 + AGGER.berm + AGGER.ditch + 4
  const stops = [a0, ...gates.map((g) => g.i).filter((i) => i > a0 && i < a1), a1]
  return [...new Set(stops)]
    .sort((a, b) => a - b)
    .flatMap((from, k, all) => {
      const to = all[k + 1]
      if (to === undefined || to - from < 4) return []
      const along = Array.from({ length: to - from + 1 }, (_, j) => from + j)
      const line = [
        ...along.map((i) => out(i, 0)),
        ...along.reverse().map((i) => out(i, far)),
      ]
      return [
        {
          ring: [...line, line[0]],
          at: out(
            Math.round((from + to) / 2),
            WALL.thick / 2 + AGGER.berm + AGGER.ditch / 2,
          ),
        },
      ]
    })
}

/**
 * The road along the outer brink of the agger's ditch, between the gates at its ends: "a
 * road ran along the top edge of the fossa" (Middleton 1892, vol. 1, p. 137 and fig. 18;
 * Lanciani 1897, p. 62).
 */
export function ditchRoad(course: Course): Pt[] {
  const [a0, a1] = course.agger
  const d = WALL.thick / 2 + AGGER.berm + AGGER.ditch + AGGER.brink
  const off: Pt[] = []
  // From where the ditch has run out to its full width.
  const clear = Math.round(AGGER.ends / STEP_M)
  for (let i = a0 + clear; i <= a1 - clear; i += 4) off.push(offAgger(course, i, d))
  return off.map((q, i) => {
    const [p, r] = [off[Math.max(0, i - 1)], off[Math.min(off.length - 1, i + 1)]]
    return [(p[0] + 2 * q[0] + r[0]) / 4, (p[1] + 2 * q[1] + r[1]) / 4]
  })
}

/** A point `d` metres out from the agger's course at `i`, square to it over ~100 m, so its bends do not fold the far side on itself. */
function offAgger({ ring, agger: [a0, a1] }: Course, i: number, d: number): Pt {
  const [p, q] = [ring[Math.max(a0, i - 12)], ring[Math.min(a1, i + 12)]]
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
  return [ring[i][0] + ((q[1] - p[1]) / L) * d, ring[i][1] - ((q[0] - p[0]) / L) * d]
}

/** The suburb's detached houses: their spacing, the gap between them, and where they may stand. */
const FABRIC = { spacing: 9.5, gap: 1.4, streetClear: 4, monumentClear: 5, maxSlope: 0.45 }
/**
 * The sun the model is lit by (ModelLayer: north-west, 45° up), as the offset of a
 * shadow per metre of height.
 */
const SHADOW = { dx: 0.707, dy: -0.707 }
/**
 * Floats per generated building in model.bin: its lot's four corners (front left,
 * front right, back right, back left), wall height, ground, the last year it
 * stands, its kind (city.ts `LOT_KIND`), its roof (`ROOF`), its building's tone
 * (city.ts `Lot.tone`), shared by the lots of one building, and the first year it stands.
 */
const FABRIC_STRIDE = 15
/**
 * A house on a slope, metres as drawn: how much of its wall shows at its highest corner;
 * how high a storey is, and how many it may gain for that; the most its street may climb
 * from the middle of its front to a corner for it to have shops; and how far its walls reach
 * down below its floor (engine builder.ts `lot`).
 */
const UPHILL = { shows: 2.2, storey: 2.9, storeys: 2, shop: 1, reach: 8.5 }
/** The kinds of lot that are open ground, not buildings. */
const OPEN_GROUND = new Set<number>([LOT_KIND.yard, LOT_KIND.garden, LOT_KIND.court])
/**
 * Where the city is known to have grown within the window (DESIGN.md §7.7, "The city
 * growing"): in an area (`where`), a `share` of its lots of these `kinds`, chosen by
 * a hash of each lot's place so every build is the same, stands only from `from`.
 * - The Capitol's slopes, within `reach` metres of its open summits and inside the
 *   wall: "loca publica quae in circuitu Capitolii pontificibus auguribus
 *   decemviris et flaminibus in possessionem tradita erant, cogente inopia vendita
 *   sunt" (Orosius 5.18.27), the priests' land round the Capitol sold in 89 BCE (not
 *   93, as Platner & Ashby have it), and houses climbed until by 69 CE they "reached
 *   the level of the Capitol" (Tacitus, Histories 3.71). That the land had stood open
 *   is inferred from its being sold; the share is illustrative.
 */
const GROWTH: {
  where: 'capitol-slopes'
  reach: number
  share: number
  from: number
  kinds: number[]
}[] = [
  {
    where: 'capitol-slopes',
    reach: 120,
    share: 0.5,
    from: -88,
    kinds: [LOT_KIND.flats, LOT_KIND.house],
  },
]
/**
 * The plots left open on the loosely built hills (plots.ts), metres: the least worth laying
 * out, m²; the most ground a garden laid out in beds may fall across, and the fall past which
 * a plot is left to grass; how near a great house such a garden is; how far apart the holdings
 * of one use lie, and the share of plots that differ from those round them; and the share with
 * a tree.
 */
const PLOT = {
  least: 24,
  level: 1.4,
  steep: 4,
  beside: 12,
  alike: 32,
  own: 0.35,
  tree: 0.3,
}
/**
 * The holdings on the open east of the Caelian (extent.ts `caelian-east`) and between the
 * suburbs' lanes (`QUARTERS` `roofed`), which holdings.ts shares out: the way they lie where no
 * lane is near, degrees; how far they keep from the middle of a lane, metres; the share of them
 * with a hut; and the share of those outside the Porta Esquilina dug for sand, till the year
 * `dugTo`: Cicero has sandpits there (_For Cluentius_ 37), and quarries dug there were worked to
 * about 50 BCE (SITAR 3335, 13374). The sizes and shares are guesses.
 */
const HOLDING = { turn: -24, lane: 2.7, hut: 0.3, pits: 0.035, dugTo: -49 }
/** The last year that ground is all holdings: its first houses come after. */
const OPEN_HILL_TO = -27
/** How far from a gate's middle no shrine stands, metres: the gate, its court and its traffic. */
const GATE_CLEAR_M = 30
/**
 * Crossings with a shrine older than Augustus' neighbourhoods, lon/lat (Digital
 * Augustan Rome), which the generated ones are given to first:
 * - by S. Martino ai Monti, "an older, altar-like structure of travertine" kept when
 *   the shrine was refurbished in 10 BCE (Compitum: S. Martino ai Monti);
 * - the Alta Semita and the Vicus Salutis, "restored by Agrippa while aedile in 33"
 *   (Compitum: Vicus Salutis); what it looked like is not known.
 */
const OLD_SHRINES: { at: [number, number]; form: number }[] = [
  { at: [12.49747, 41.89535], form: SHRINE.altar },
  { at: [12.4877, 41.89936], form: SHRINE.chapel },
]
/**
 * The suburb beyond the wall: houses along the roads out of the gates, as far as
 * `reach` metres from the wall and within `road` of the road; and how much is built.
 */
const SUBURB = {
  reach: 450,
  road: 38,
  density: [0.55, 0.25],
  /** How far every part of a suburban building keeps from a road's or street's line: its drawn half-width, about 5 m, and a margin. */
  roadClear: 8,
  /** How near that line a house of a suburb laid out in lanes comes, on the road's edge. */
  kerb: 5.5,
  /** The same from a way of trodden earth, whose edge is worn, not kerbed. */
  wayClear: 6,
  /** The most the ground may fall across a house and its yard, metres: they stand on one level. */
  fall: 2.6,
  /** How far from a gate the road is lined with rows of shops, metres. */
  shops: 320,
  /** Over how far along a road its buildings tend to be of one kind, metres, and the share of the rows of shops under a portico. */
  alike: 46,
  porticoes: 0.35,
  /** The parts of a plot's front tried in turn till a building fits, and the narrowest, metres. */
  fronts: [
    [0, 1],
    [0.2, 1],
    [0, 0.8],
    [0.42, 1],
    [0, 0.58],
  ],
  least: 10,
  /** How near the middle of a suburb's own lane a house may stand, metres. */
  path: 0.9,
  /** The sharpest corner between two of its lanes, radians. */
  sharpest: 0.75,
  /** How far a building or its yard keeps from the middle of a lane between the fields, metres. */
  lane: 3,
  /** How far houses off the roads keep from a garden, clear of the trees along its edge, metres. */
  garden: 12,
}
/**
 * The Emporium's grid: a cell `cell` along the Porticus Aemilia and `deep` across it,
 * `street` between them; a block is a cell or two, cut back by up to `trim` metres a side
 * to fit beside a road or the river, and never under `least` across; a court with room for
 * them has porticoes `portico` deep, as the Horrea Galbana's had colonnades.
 */
const HORREA = {
  cell: 30,
  deep: 34,
  street: 5,
  trim: [0, 5, 10, 15],
  least: 13,
  portico: 2.5,
  /**
   * A block's one level on a slope: built up over its lowest ground by up to `up` metres, the
   * hill cut back to it above that, `cut` metres out from its walls; where its ground falls
   * more than `fall`, it is cut smaller or not built.
   */
  terrace: { up: 3, fall: 5.5, cut: 3.5 },
  /**
   * The ground laid out on the line of the Horrea Galbana and not of the Porticus Aemilia,
   * lon/lat: every wall found south-east of the street behind the Porticus and east of the
   * one to the Horrea Lolliana runs so (Lanciani, Forma Urbis, sheet 40); those beyond run
   * with the Porticus.
   */
  turned: [
    [12.4795, 41.8819],
    [12.477255, 41.88109],
    [12.475741, 41.880582],
    [12.47478, 41.8802],
    [12.473582, 41.879441],
    [12.473855, 41.87812],
    [12.474164, 41.877296],
    [12.4746, 41.8745],
    [12.4815, 41.8745],
    [12.4815, 41.8819],
  ] as [number, number][],
}
/** A walk's roof column where rooms open on it, so that it has no wall of its own at its back (engine `Builder.walk`). */
const OPEN_BEHIND = 1

/**
 * The suburb as it grew, 133 BCE – 14 CE (DESIGN.md §7.7, "The city growing"; the research
 * behind it is summarised there). The texts that describe a suburb running on without
 * a break from the city (Dionysius 4.13.3–5; Strabo 5.3.7–8; Livy 1.44.4) are
 * Augustan; the one Republican witness, the law of about 45 BCE, regulates streets
 * "within a mile of Rome, where there is continuous habitation" (Tabula Heracleensis
 * ll. 20, 56). The excavations date suburban houses in only a few places (SITAR), and
 * the suburb was "less evenly distributed" than a ring round the wall (Digital
 * Augustan Rome, Continentia): built up along the Appia, in the Emporium and by the
 * bridges, thin elsewhere, with the Campus, the Caelian beyond the wall, the Vatican
 * plain and the Janiculum left to fields and tombs. After 27 BCE only the ground where SITAR
 * has houses or stores beginning by 14 CE fills further; along the Appia it has none, so
 * the shares there stay. Every share and reach is
 * inferred; what they rest on is said for each.
 */
const GROWN: {
  /** Houses along these roads, by distance from the wall: [out to, curve]. */
  roads: Record<string, [number, Curve][]>
  /** Areas built off the roads, lon/lat, filled with warehouses. */
  areas: {
    id: string
    ring: [number, number][]
    curve: Curve
  }[]
  /** Roads whose rows of shops run on past the gates' (`SUBURB.shops`), to this far from a gate, metres. */
  shops: Record<string, number>
  /** Ground kept open, lon/lat. */
  open: [number, number][][]
  /** The gates beyond which no suburb stood, and how far round them. */
  bare: { gate: string; r: number }[]
  /** Tombs along the roads: how many stand, as a share of the most (at 27 BCE). */
  tombs: Curve
} = {
  roads: {
    // A settlement along the Appia's first mile: the Vicus Sulpicius, and in 54 BCE
    // the flood that swept away "a great many shops" and gardens by the temple of Mars
    // (Cicero, Letters to Quintus 3.7.1; Tusculans 1.13); the mile of the law of
    // about 45 (1,480 m).
    'via-appia': [
      [
        600,
        [
          [-132, 0.35],
          [-79, 0.5],
          [-53, 0.65],
        ],
      ],
      [
        1500,
        [
          [-132, 0.15],
          [-79, 0.3],
          [-53, 0.45],
          [-26, 0.5],
        ],
      ],
    ],
    // The Latina shares the Appia's first stretch; beyond the fork, tombs only (SITAR).
    'via-latina': [
      [
        600,
        [
          [-132, 0.35],
          [-79, 0.5],
          [-53, 0.65],
        ],
      ],
    ],
    // Houses of the 2nd century BCE 216–440 m out of the Porta Esquilina (SITAR 2555,
    // 2770, 13830, 2748), and from about 100 BCE out to 1.2 km (15365, 3182).
    'via-labicana': [
      [
        450,
        [
          [-132, 0.25],
          [-79, 0.4],
          [-59, 0.5],
        ],
      ],
      [
        1200,
        [
          [-132, 0.2],
          [-79, 0.35],
        ],
      ],
    ],
    'via-praenestina': [
      [
        450,
        [
          [-132, 0.25],
          [-79, 0.4],
          [-59, 0.5],
        ],
      ],
      [
        1200,
        [
          [-132, 0.2],
          [-79, 0.35],
        ],
      ],
    ],
    // Beyond the Porta Collina a road of tombs: houses only by the gate (SITAR: 41 of
    // the Salaria's 56 dated tombs, and no houses; DAR, Sepulcra Salaria).
    'via-salaria': [[250, [[-132, 0.25]]]],
    'via-nomentana': [[200, [[-132, 0.25]]]],
    // The Tiburtina crossed the open common of the Campus Viminalis, bounded by the
    // praetor L. Sentius's stones of about 100–75 BCE (CIL VI 31614–31615): tombs, no houses.
    'via-tiburtina': [],
    // The Flaminia: nothing dates houses on its east side, which stays as it was; on
    // its west the open Campus (below).
    'via-flaminia': [[450, [[-132, 0.55]]]],
    // Beyond the Emporium the Ostiensis ran through fields and a few tombs (SITAR).
    'via-ostiensis': [],
    // Across the river, beyond the quarter at the bridge (`QUARTERS`): country houses and
    // farms along the Campana, more of them in the late Republic, in a district still
    // suburban (De Cristofaro, Di Mento and Rossi 2017, pp. 4–6), and the same guessed for
    // the Aurelia as far as the hill.
    'via-aurelia': [
      [
        900,
        [
          [-132, 0.06],
          [-59, 0.14],
          [-26, 0.18],
        ],
      ],
    ],
    'via-campana': [
      [
        1200,
        [
          [-132, 0.06],
          [-59, 0.16],
          [-26, 0.22],
          // Warehouses south of the quarter from about then (SITAR 6025, 6027, 4425).
          [13, 0.32],
        ],
      ],
    ],
  },
  areas: [
    // The Emporium, filled with warehouses mostly after 100 BCE: the Horrea Galbana of
    // about 100, others from about 80 (SITAR 3944, 4526), "extensively built through
    // the first half of the 1st c. B.C." (DAR, Emporium).
    {
      id: 'emporium',
      ring: [
        [12.4812, 41.888],
        [12.478, 41.887],
        [12.4735, 41.883],
        [12.4705, 41.879],
        [12.4715, 41.876],
        [12.4745, 41.875],
        [12.477, 41.87715],
        // Both sides of the Ostia road, along which Lanciani maps rooms and paving (Forma
        // Urbis, sheet 40).
        [12.4794, 41.8772],
        [12.4795, 41.882],
        [12.4812, 41.886],
      ],
      // By Augustus "the entire area must already have … been developed into a vast
      // industrial and commercial zone" (Digital Augustan Rome, Emporium). The share is of
      // the roofs its blocks would have were every one built: what the river, the roads and
      // its great halls leave of its ground is all the grid can fill.
      curve: [
        [-132, 0.2],
        [-79, 0.5],
        [-49, 0.87],
        [-26, 0.95],
        [13, 1],
      ],
    },
  ],
  // The shops the flood of 54 swept away stood along the Appia "as far as the temple of
  // Mars" (Cicero, Letters to Quintus 3.7.1), over a kilometre out.
  shops: { 'via-appia': 700 },
  open: [
    // Monte Testaccio: the dumping of oil jars began under Augustus (DAR).
    [
      [12.4745, 41.8745],
      [12.478, 41.8745],
      [12.478, 41.8765],
      [12.4745, 41.8765],
    ],
    // The Campus west of the Flaminia, north of the Circus Flaminius: public land,
    // unbuilt in 45 (Caesar's plan "campum Martium coaedificari", Cicero, Letters to
    // Atticus 13.33a.1, came to nothing), up to the road itself; and the open ground of
    // the Villa Publica, "bounded on its S side by the residential district of the
    // Pallacinae" (Digital Augustan Rome, Villa Publica).
    [
      [12.4705, 41.8965],
      [12.4775, 41.8965],
      [12.4775, 41.895],
      [12.4783, 41.8949],
      [12.4797, 41.8951],
      [12.4812, 41.8957],
      [12.4825, 41.8957],
      [12.4822, 41.8967],
      [12.47651, 41.9103],
      [12.476, 41.911],
      [12.469, 41.906],
    ],
  ],
  // The Caelian beyond the wall was tombs, the Campus Martialis and fields; its houses
  // are Augustan (DAR, Caelius Mons). The street east from the gate, with its shops, lies
  // within the wall as it is drawn (extent.ts, `caelian-east`).
  // (Kept to 300 m, short of the Porta Capena and the Appia's first stretch.)
  bare: [{ gate: 'Porta Caelimontana', r: 300 }],
  // Of the dated tombs within 4 km, 17 begin before 133, 45 in 133–81 (most "from
  // about 100") and 58 in 80–28 (most "from about 50"): so ×0.4 in 133, ×0.6 by 80,
  // ×1.0 by 45 and ×1.2 by 27, as a share of the most.
  tombs: [
    [-132, 0.33],
    [-79, 0.5],
    [-44, 0.83],
    [-26, 1],
  ],
}

/**
 * The tombs of 26 BCE to 14 CE, set in the gaps the older ones left: `share` of the older
 * ones' tries. SITAR has 93 funerary finds that begin in 30 BCE – 14 CE to 137 in 80–31 BCE,
 * within about 5 km: about two for every three.
 */
const LATE_TOMBS = { share: 0.42, years: [-25, 14] }

/**
 * Lanes laid inside the walls before the rest, which grow from them: generated like them, not
 * known streets (lon/lat). The way over the Palatine to the gate of Apollo's precinct, from the
 * head of the stretch that is known of the Clivus Palatinus: "its path across the heights of
 * the Palatine remains unknown" (Digital Augustan Rome, Clivus Palatinus), but Ovid's book goes
 * from the Sacra Via through the Palatine's gate to Augustus' door and Apollo's temple (Tristia
 * 3.1.27–60). And the way on behind the temple to the House of Livia.
 */
const LANES: [number, number][][] = [
  [
    [12.488093, 41.8901276],
    [12.48781, 41.889909],
    [12.487449, 41.88963],
    [12.487045, 41.889359],
    [12.486666, 41.889068],
    [12.486278, 41.888783],
  ],
  [
    [12.486296, 41.888795],
    [12.486132, 41.888952],
    [12.485998, 41.889056],
    [12.486016, 41.889122],
    [12.486133, 41.8892],
  ],
]

/**
 * The aqueducts' neighbours until the senate had them cleared. In 11 BCE its decree found the
 * routes "encumbered with tombs and edifices and planted with trees", and ordered that
 * "there shall be kept clear a space of fifteen feet on each side of the springs, arches, and
 * walls", the trees "taken out by the roots" (Frontinus 2.127). So trees stand by them, `out`
 * metres off, until then; which and how many are guesses. Houses and tombs keep 5 m off in
 * every year, which is more than the fifteen feet.
 */
const ENCROACHING = { step: 9, share: 0.34, out: [2.6, 4.3], until: -11 }

/**
 * Ways of trodden earth outside the wall that no record names, from the year each was in use,
 * `wide` metres either side of a lane's own width (lon/lat). A street that is older than the
 * window, and was found, is a record of its own (roads.ts).
 *
 * - Round the curve of Pompey's theatre, from the road on its south to its north side: "una
 *   via antica che girava intorno al teatro di Pompeo", whose paving was seen by the Biscione
 *   in the early 16th century (Montalbano 2018, p. 170, id 131). Its paving is undated; that
 *   it was there from the theatre's opening, and unpaved, is a guess.
 * - On along the north of the Hundred Columns to the road before the temples of the Largo
 *   Argentina: "un asse stradale orientato E-O, passante tra il complesso pompeiano e le terme
 *   di Agrippa" (Montalbano, p. 174, ids 158, 142, 28), from finds undated too.
 * - From the bridge street to the Ostia road, between the city wall and the Tiber: "un percorso
 *   paramuraneo esterno tra le porte Trigemina e Flumentana è più che verosimile", though not
 *   documented by finds (Montalbano, p. 205). Its line, clear of the temples, is a guess.
 */
const WAYS: { from: number; wide: number; pts: [number, number][] }[] = [
  {
    from: -200,
    wide: 2.2,
    pts: [
      [12.48066, 41.88955],
      [12.48062, 41.88936],
      [12.48059, 41.88913],
      [12.48051, 41.88889],
      [12.48047, 41.88869],
      [12.48048, 41.88848],
      [12.48052, 41.88829],
    ],
  },
  {
    from: -54,
    wide: 1.4,
    pts: [
      [12.472856, 41.894659],
      [12.472685, 41.894962],
      [12.472634, 41.89516],
      [12.472656, 41.89536],
      [12.472749, 41.89555],
      [12.472907, 41.895716],
      [12.473119, 41.895846],
      [12.47337, 41.895933],
      [12.473593, 41.895994],
      [12.473885, 41.896041],
      [12.474865, 41.896078],
      [12.475844, 41.896115],
      [12.476702, 41.896147],
      [12.477134, 41.896111],
      [12.47738, 41.89604],
    ],
  },
]

/**
 * Houses in one row along a street, where a strip of ground is too shallow for a quarter
 * (lon/lat, the line their fronts stand on, the street on its right): generated, one after
 * another, `depth` and `front` metres deep and wide.
 *
 * - Along the south of the vicus Pallacinae, against the Crypta Balbi's north wall. When it cut
 *   through this quarter the houses there "non vengono subitaneamente abbandonate, ma
 *   continuano a vivere facendo uso di spazi di dimensioni più ridotte", until a latrine and
 *   then a portico of the later 1st century CE (Facchin 2011, p. 43). Their fronts, sizes and
 *   heights are guesses.
 * - By the Tiber, between it and the round temple. A fire that began in the Forum Boarium in 192
 *   BCE burned "aedificia in Tiberim versa" and "tabernae … omnes cum magni pretii mercibus":
 *   the buildings that faced the river and every shop, with costly goods (Livy 35.40.8). Two
 *   rows back to back, one to the river and one to the way by the temples.
 * - At the market's north end, along the street from the Pons Aemilius: the market was "greatly
 *   encroached upon by buildings" in time (Platner & Ashby, Forum Boarium, p. 224), and one had
 *   a third floor as early as 218 BCE, when an ox climbed to it (Livy 21.62.3). The ground
 *   before the temples of Fortune and Mater Matuta is left open, as the arches of Stertinius
 *   stood "in foro bovario ante Fortunae aedem" (Livy 33.27.4).
 *
 * Which plots by the river and the market had buildings, and their sizes, are guesses. None is
 * put against the city wall's face there: Dionysius's "in many places" (4.13.5) is said of the
 * whole wall, and nothing says it of this stretch.
 */
const HOUSE_ROWS: {
  from: number
  line: [[number, number], [number, number]]
  depth: [number, number]
  front: [number, number]
  /** On the Forum Boarium's own ground, inside the wall, some of three floors. */
  market?: boolean
}[] = [
  {
    from: -87,
    line: [
      [12.47936, 41.894895],
      [12.47838, 41.894888],
    ],
    depth: [5, 6.4],
    front: [5.5, 9],
  },
  ...(
    [
      [
        [12.48015, 41.88893],
        [12.48015, 41.88869],
      ],
      [
        [12.4804, 41.88869],
        [12.48041, 41.88893],
      ],
      [
        [12.48015, 41.88847],
        [12.48015, 41.88826],
      ],
      [
        [12.48038, 41.88826],
        [12.4804, 41.88847],
      ],
    ] as [[number, number], [number, number]][]
  ).map((line) => ({
    from: -100000,
    line,
    depth: [7.6, 9.4] as [number, number],
    front: [5, 9] as [number, number],
  })),
  ...(
    [
      [
        [12.48123, 41.88973],
        [12.48178, 41.88976],
      ],
      [
        [12.48178, 41.88997],
        [12.48123, 41.88994],
      ],
    ] as [[number, number], [number, number]][]
  ).map((line) => ({
    from: -100000,
    line,
    depth: [8.5, 10.4] as [number, number],
    front: [6, 10] as [number, number],
    market: true,
  })),
]

/**
 * How the lanes of a quarter that filled ground between streets of several lines lie: the
 * share off their neighbours' line, by how much, and the sharpest corner between two, all
 * radians and all guesses. The Marble Plan's Subura has streets and blocks as slanted
 * (Stanford Digital Forma Urbis, fragments 10g and 11a).
 */
const ASKEW = { share: 0.6, by: [0.3, 0.65] as [number, number], sharpest: 0.6 }

/**
 * The quarters outside the wall on the southern Campus and by the river, each laid out as
 * the city is (city.ts `layCity`): crooked lanes grown from the roads, and buildings wall
 * to wall along them, a storey or two high. The lanes, like the houses, are generated;
 * none is a claim about a street. Each grew outward from `from`: `curve` is the share
 * of its reach built by a year. What is attested is that people lived there; the limits,
 * the shares and the houses are inferred.
 */
const QUARTERS: {
  id: string
  ring: [number, number][]
  from: [number, number]
  curve: Curve
  /** The last year its houses stand, astronomical, when they were cleared. */
  to?: number
  /** The lanes the rest grow from: generated like them, not known streets. */
  lanes?: [number, number][][]
  /** How it is built (areas.ts), where not as `OUTSIDE`. */
  profile?: Profile
  /** Its lanes meet at a slant as often as not, and its corner plots are wedges (`ASKEW`). */
  askew?: boolean
  /** Its ground is turf and earth, as a suburb's (`greenGround`), not a market's trodden earth. */
  green?: boolean
  /**
   * The share of its ground under a roof by year, for a suburb that thins out into gardens and
   * fields: it is filled to that share (extent.ts `fillTo`) and not to `curve`, nearest `from`
   * first but for a draw that scatters it, and the plots not built on are worked.
   */
  roofed?: Curve
  /**
   * How far in from its outline some buildings are missing, where not `QUARTER_EDGE.thin`:
   * less where streets and buildings bound it and it does not end in open ground.
   */
  thin?: number
  /** How much of a building's turn is a draw and not how near `from` it is, where not `SCATTER.draw`. */
  draw?: number
}[] = [
  // The Pallacinae, "inhabited at least since the time of Sulla" (Digital Augustan Rome):
  // baths and a dinner in 81 (Cicero, Pro Roscio 18), floors of late Republican buildings
  // under the Theatre of Balbus' portico. Bounded by the Villa Publica's ground on the
  // north, the Flaminia, the Capitol's foot, and that portico's site on the west. No source
  // shows it before Sulla's time, so none of it stands before his consulship in 88, the
  // year after the public land "in circuitu Capitolii" was sold (Orosius 5.18.27).
  //
  // Its lanes are `askew`. The regular streets of the southern Campus were round the Circus
  // Flaminius, and north and west of here (Digital Augustan Rome, Campus Martius); this ground
  // lies between buildings on their line, the Flaminia on another and the Capitol's foot. That
  // its lanes met at a slant, as those of the Subura do on the Marble Plan, is a guess.
  {
    id: 'pallacinae',
    askew: true,
    ring: [
      [12.4785, 41.8947],
      [12.4795, 41.89474],
      [12.4797, 41.8951],
      [12.4812, 41.8957],
      [12.4826, 41.8957],
      [12.4829, 41.8951],
      [12.4823, 41.8945],
      [12.4819, 41.8937],
      [12.4809, 41.8932],
      [12.4799, 41.8936],
      [12.4787, 41.8938],
    ],
    from: [12.4824, 41.8949],
    curve: [
      [-87, 0],
      [-80, 0.7],
      [-49, 1],
    ],
    lanes: [
      [
        [12.48265, 41.89535],
        [12.4822, 41.8951],
        [12.4816, 41.89505],
        [12.481, 41.8948],
        [12.4804, 41.89472],
        [12.4798, 41.89445],
        [12.479, 41.8943],
      ],
      [
        [12.4816, 41.89505],
        [12.4815, 41.8946],
        [12.4811, 41.8941],
        [12.48105, 41.8935],
      ],
      [
        [12.4804, 41.89472],
        [12.4803, 41.8942],
        [12.48, 41.8937],
      ],
    ],
  },
  // Between the Circus Flaminius and the river, round the temple of Castor and Pollux: the Marble
  // Plan from the Via Anicia "shows commercial horrea (warehouses) flanking the temple" (Digital
  // Augustan Rome, Circus Flaminius) along the street by the bank. That plan is imperial; that
  // warehouses stood here before it, and how many by when, are guesses.
  {
    id: 'circus-river',
    thin: 0,
    ring: [
      [12.47583, 41.89282],
      [12.4784, 41.89179],
      [12.47822, 41.89167],
      [12.47769, 41.89177],
      [12.47717, 41.89187],
      [12.47666, 41.8919],
      [12.47598, 41.89188],
      [12.47563, 41.89208],
      [12.47562, 41.89254],
    ],
    from: [12.4783, 41.89175],
    curve: [
      [-132, 0.4],
      [-49, 0.7],
      [-19, 1],
    ],
    profile: BANKSIDE,
  },
  // Along the Capitol's foot, east and north of the porticoes: the ground between the hill,
  // the Forum Boarium and the Tiber "fu in massima parte urbanizzata in età medio
  // repubblicana" (LaboratorioRoma, Teatro di Marcello), and an apartment block, undated,
  // stood near the Piazza Campitelli (Terrenato and others, Internet Archaeology 31). Which
  // houses stood is a guess.
  {
    id: 'campitelli',
    thin: 0,
    ring: [
      [12.47884, 41.89372],
      [12.47975, 41.89362],
      [12.4808, 41.89328],
      [12.48074, 41.89298],
      [12.48052, 41.8927],
      [12.48054, 41.89237],
      [12.48062, 41.89204],
      [12.48073, 41.89172],
      [12.48081, 41.89139],
      [12.48053, 41.89124],
      [12.48041, 41.8917],
      [12.48036, 41.89209],
      [12.48033, 41.89242],
      [12.48031, 41.89272],
      [12.48008, 41.89294],
      [12.47998, 41.89323],
    ],
    from: [12.4806, 41.892],
    curve: [
      [-132, 0.7],
      [-19, 1],
    ],
  },
  // North and west of the Porticus Philippi: by the late 1st century BCE the edges of the
  // porticoes "were already occupied by other structures" (Digital Augustan Rome, Porticus
  // Octaviae). What they were, and where, is not known: houses here are a guess.
  {
    id: 'philippi',
    thin: 6,
    ring: [
      [12.47637, 41.89345],
      [12.47597, 41.89371],
      // Up to the street under the Via dei Falegnami.
      [12.47656, 41.89394],
      [12.47743, 41.89387],
      [12.47805, 41.89379],
      [12.4786, 41.89374],
      [12.47847, 41.89356],
      [12.47788, 41.89379],
      [12.47731, 41.89309],
    ],
    from: [12.4786, 41.8939],
    curve: [
      [-132, 0.2],
      [-49, 0.5],
      [-19, 0.9],
      [13, 1],
    ],
  },
  // Along the road past Pompey's theatre and portico, south of them. The Marble Plan has
  // streets and blocks of houses and shops from there to the river two centuries on, some of
  // them on lines laid down by the late Republic (Montalbano 2018, p. 219); houses for 27 BCE
  // to 14 CE have not been found, and "residential housing did not rank prominently here"
  // (Digital Augustan Rome, Campus Martius). So these are a guess, and few: none before the
  // theatre, which brought people past.
  {
    id: 'pompeiana',
    thin: 14,
    ring: [
      [12.4738, 41.89438],
      [12.4748, 41.89446],
      [12.4762, 41.89449],
      [12.47632, 41.89412],
      [12.47596, 41.89378],
      [12.47555, 41.8936],
      [12.47482, 41.89362],
      [12.4744, 41.89395],
      [12.47375, 41.89408],
    ],
    from: [12.476, 41.8939],
    curve: [
      [-54, 0],
      [-43, 0.3],
      [-19, 0.6],
      [13, 0.95],
    ],
  },
  // Where the Theatre of Marcellus went up: Caesar was blamed "for tearing down the
  // dwellings and temples on the site" in 44 (Cassius Dio 43.49.3). When they were built
  // is not known.
  {
    id: 'theatre-site',
    ring: [
      [12.4785, 41.8914],
      [12.4786, 41.8919],
      [12.4796, 41.8922],
      [12.4801, 41.892],
      [12.47995, 41.8915],
      [12.4793, 41.8911],
    ],
    from: [12.4798, 41.8919],
    curve: [[-132, 1]],
    to: -44,
  },
  // By the river outside the Porta Flumentana: "many buildings, particularly about the
  // Flumentan gate" swept away in 192 (Livy 35.21), and people living there in Varro's day
  // (Res Rusticae 3.2.6). The ground is about where the gate is put, by the Pons
  // Aemilius.
  {
    id: 'flumentana',
    thin: 0,
    ring: [
      [12.47958, 41.89062],
      [12.48078, 41.89058],
      [12.48086, 41.8898],
      [12.48086, 41.88968],
      [12.4801, 41.88958],
      [12.47995, 41.88975],
    ],
    from: [12.4805, 41.8898],
    curve: [[-132, 1]],
    lanes: [
      [
        [12.4801, 41.89055],
        [12.48012, 41.8902],
        [12.48022, 41.88966],
      ],
      [
        [12.48056, 41.89055],
        [12.48052, 41.8902],
        [12.48056, 41.8897],
      ],
      [
        [12.4799, 41.89015],
        [12.48052, 41.8902],
        [12.4808, 41.89022],
      ],
    ],
  },
  // Across the river, where the Via Aurelia and the Via Campana "forked at the W foot of
  // the bridge", which shaped "the early Transtiberine urban topography and street pattern"
  // (Digital Augustan Rome, Pons Aemilius). The quarter was "rather modest" (Continentia),
  // half rural and thinly lived in until Augustus, though building picked up in the late
  // Republic (De Cristofaro, Di Mento and Rossi 2017, pp. 4–6). So it is houses along the two
  // roads and the way to the island's bridge, gardens behind them, and fields round it. The
  // one house found that can be placed is a record of its own (`domus-sub-s-caecilia`).
  {
    id: 'transtiberim',
    ring: [
      [12.4786, 41.8896],
      [12.4777, 41.8898],
      [12.4768, 41.8899],
      [12.4757, 41.8898],
      [12.4745, 41.8897],
      [12.4744, 41.8886],
      [12.4757, 41.8884],
      [12.4751, 41.8877],
      [12.4752, 41.887],
      [12.4763, 41.8868],
      [12.4774, 41.8876],
      [12.4784, 41.8885],
    ],
    from: [12.4785, 41.8892],
    curve: [
      [-132, 0.5],
      [-59, 0.8],
      [-26, 1],
    ],
    profile: TRANSTIBERIM,
    // The street under the Via Anicia, paved in basalt at some time before 27 BCE (SITAR
    // 27530): a piece of it was found, and its line on either side is that piece's.
    lanes: [
      [
        [12.47645, 41.8889],
        [12.475909, 41.888124],
        [12.475689, 41.887808],
        [12.475469, 41.887491],
        [12.47525, 41.88718],
      ],
    ],
    green: true,
  },
  // The neighbourhood of the vicus Aescleti by the river, which its shrine "firmly anchors",
  // on a street from north-west to south-east (Digital Augustan Rome, Compitum: Vicus
  // Aesc(u)leti). It had officials of its own by 7 BCE, by their count. No house of it has been
  // found: that there were some, how many and since when are guesses, as are its bounds.
  {
    id: 'vicus-aescleti',
    ring: [
      [12.4738, 41.8927],
      [12.4747, 41.8929],
      [12.4757, 41.8924],
      [12.4763, 41.8917],
      [12.4757, 41.8914],
      [12.4747, 41.8917],
      [12.4739, 41.8922],
    ],
    from: [12.47485, 41.89218],
    curve: [
      [-27, 0],
      [-6, 0.4],
      [13, 0.5],
    ],
  },
  // Outside the Porta Esquilina, south of the Labicana, where houses of the 2nd century BCE
  // were dug 216–440 m out (SITAR 2555, 2770, 13830, 2748). Few, though, until late: it was
  // ground of sandpits, where Cicero has a murder done outside the gate (Pro Cluentio 37) and
  // pozzolana was still dug to about 50 BCE (SITAR 3335, 13374), and most of its houses that are
  // dated are Augustan. By the later Via Merulana's far end one "edificata in età augustea"
  // was the first on its ground (SITAR 2945), and rooms of others in net-faced concrete stood
  // by it (2966, 7246). "The inhabited areas" outside the wall were "many and large" by about
  // 7 BCE (Dionysius 4.13.4), but there was no massive spread to the north-east and east
  // (Digital Augustan Rome, Continentia): so a fifth of its ground at the most, a guess, against
  // some three fifths in the Subura.
  {
    id: 'esquiline-south',
    ring: [
      [12.504, 41.8957],
      [12.5058, 41.8952],
      [12.5086, 41.894],
      [12.5101, 41.8927],
      [12.5094, 41.8903],
      [12.5086, 41.8881],
      [12.5056, 41.8878],
      [12.5036, 41.8884],
      [12.5017, 41.8893],
      [12.5016, 41.8911],
      [12.5036, 41.8917],
    ],
    from: [12.5036, 41.8945],
    curve: [[-132, 1]],
    roofed: [
      [-132, 0.03],
      [-79, 0.045],
      [-49, 0.06],
      [-26, 0.11],
      [13, 0.2],
    ],
    profile: SUBURBAN,
    green: true,
  },
  // The Caelian by the later Lateran, on ground of tombs and fields: a great house there
  // "presenta fasi dall'epoca augustea" (SITAR 3877), with net-faced walls partly of that
  // age (3876). None is known before.
  {
    id: 'caelian-outer',
    ring: [
      [12.5018, 41.8888],
      [12.5034, 41.8882],
      [12.5046, 41.8872],
      [12.504, 41.8853],
      [12.5012, 41.8851],
      [12.5008, 41.886],
      [12.5017, 41.887],
    ],
    from: [12.5018, 41.8882],
    curve: [[-132, 1]],
    roofed: [
      [-27, 0],
      [13, 0.13],
    ],
    profile: SUBURBAN,
    green: true,
  },
  // The valley between the Quirinal and the Pincian: a house of the late 2nd century
  // with fine floors (SITAR 2091, 2040), about 250 m from the wall and from any road
  // that is known, and walls and a fountain-house from about 27 BCE on (SITAR 1989). Large
  // houses standing apart in their gardens, then.
  {
    id: 'quirinal-pincian',
    ring: [
      [12.4832, 41.9008],
      [12.4856, 41.9011],
      [12.4882, 41.9022],
      [12.4885, 41.9045],
      [12.487, 41.9052],
      [12.4852, 41.9035],
      [12.4838, 41.9032],
    ],
    from: [12.4858, 41.9014],
    curve: [[-132, 1]],
    roofed: [
      [-132, 0.05],
      [-79, 0.07],
      [-26, 0.08],
      [13, 0.12],
    ],
    profile: SUBURBAN,
    green: true,
  },
  // Outside three gates on the south, where nothing dug shows houses in these years or rules
  // them out (SITAR dates its walls there no nearer than 509 BCE – 476 CE, or from 27 BCE on): Digital Augustan Rome leaves blank "the SE ridges of both the Caelian and Aventine
  // outside the wall" for want of evidence, and says further work "may substantiate more or less
  // intensive sprawl" there (Continentia). They are drawn on what the texts say of the whole city:
  // inhabited places round it "many and large", so joined to it that none could tell where it
  // ended (Dionysius 4.13.3–4, about 7 BCE), and a law on the streets, probably of Caesar's time, "within
  // one mile where there shall be continuous habitation" (Tabula Heracleensis 20). So close-built
  // at the gate, thinning to gardens. Their outlines, sizes and years are guesses.
  {
    id: 'aventine-raudusculana',
    ring: [
      [12.4798, 41.8816],
      [12.4814, 41.8809],
      [12.4837, 41.8802],
      [12.4838, 41.8789],
      [12.4844, 41.8781],
      [12.4833, 41.8774],
      [12.4818, 41.8777],
      [12.4802, 41.8783],
      [12.4793, 41.8796],
    ],
    from: [12.4833, 41.8798],
    curve: [[-132, 1]],
    roofed: [
      [-132, 0.01],
      [-79, 0.025],
      [-49, 0.05],
      [-26, 0.08],
      [13, 0.17],
    ],
    draw: 0.3,
    profile: GATE_SUBURB,
    green: true,
  },
  {
    id: 'aventine-naevia',
    ring: [
      [12.488, 41.8783],
      [12.4889, 41.8792],
      [12.4894, 41.8804],
      [12.4895, 41.8813],
      [12.4908, 41.8811],
      [12.4919, 41.8799],
      [12.4921, 41.8783],
      [12.4907, 41.8773],
      [12.489, 41.8774],
    ],
    from: [12.4892, 41.879],
    curve: [[-132, 1]],
    roofed: [
      [-79, 0],
      [-49, 0.025],
      [-26, 0.06],
      [13, 0.17],
    ],
    draw: 0.3,
    profile: GATE_SUBURB,
    green: true,
  },
  // The Caelian's houses are Augustan inside the wall and out (see `GROWN.bare`), so none before.
  {
    id: 'caelian-gate',
    ring: [
      [12.4937, 41.8848],
      [12.4952, 41.8857],
      [12.4964, 41.8848],
      [12.4977, 41.8843],
      [12.4976, 41.883],
      [12.4963, 41.8823],
      [12.4949, 41.8827],
      [12.494, 41.8836],
    ],
    from: [12.495, 41.8851],
    curve: [[-132, 1]],
    roofed: [
      [-27, 0],
      [13, 0.18],
    ],
    draw: 0.3,
    profile: GATE_SUBURB,
    green: true,
  },
]
/** The quarters that thin out into gardens and fields, and the share of each under a roof. */
export const SUBURBS = QUARTERS.flatMap(({ id, roofed }) =>
  roofed ? [{ id, roofed }] : [],
)
/** The largest building in a suburb or across the river with a flat terrace for a roof, m²: a guess. */
const TERRACE_M2 = 60
/**
 * The grove round a basin, beyond the rows on its quay: a tree in each square `step` across,
 * as many as `share` of them at the quay and fewer to none `reach` metres out. The Naumachia
 * "was soon surrounded by the nemus Caesarum" (Digital Augustan Rome); how far it reached, how
 * thick it was and its trees are guesses.
 */
const BASIN_GROVE = { step: 8, reach: 75, share: 0.8, seed: 2023 }
/** The roads out of the quarter across the river, whose houses are roofed as it is. */
const ACROSS_RIVER = new Set(['via-aurelia', 'via-campana'])
/** How far a quarter's outline wanders, metres, and how far in from it some buildings are missing. */
const QUARTER_EDGE = { wander: 9, thin: 22, share: 0.4 }
/**
 * How a suburb (`QUARTERS` `roofed`) is scattered: how much of a building's turn is a draw and
 * not how near it is; the share of the plots within `verge` metres of a road left to the
 * tombs that lined it; how near a house a garden's tree is planted, metres; and the least a
 * building's back may be of its front, or its front of its back, so none is a wedge.
 */
const SCATTER = { draw: 0.62, tombs: 0.35, verge: 26, tree: 28, tapers: 0.45 }

/** A quarter's outline, wandering a little, so its edge is no ruled line. */
function quarterRing(ring: [number, number][]): Pt[] {
  const pts = ring.map((c) => projection.forward(...c))
  return pts.flatMap((a, k) => {
    const b = pts[(k + 1) % pts.length]
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    const n = Math.max(1, Math.round(L / 28))
    return Array.from({ length: n }, (_, i): Pt => {
      const p: Pt = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]
      const d = (hash2(p[0], p[1]) - 0.5) * 2 * QUARTER_EDGE.wander
      return [p[0] - ((b[1] - a[1]) / L) * d, p[1] + ((b[0] - a[0]) / L) * d]
    })
  })
}

/** The market's edge along the inside of the city wall, lon/lat, where no house is crammed against it. */
const BOARIUM_WALL: [number, number][] = [
  [12.48096, 41.89058],
  [12.48133, 41.88825],
]

/**
 * The Forum Boarium, the cattle market by the river: its limits are not known, so
 * only the ground between its temples and the Ara Maxima, kept open (Platner & Ashby,
 * Forum Boarium, pp. 224–225).
 */
function boariumGround(places: Map<string, Place>): Pt[] | null {
  const at = [
    'aedes-portuni',
    'aedes-herculis-olivarii',
    'ara-maxima-herculis',
    'aedes-fortunae-foro-boario',
    'aedes-matris-matutae',
    'aedes-herculis-foro-boario',
    'fornices-stertinii',
  ]
    .map((id) => places.get(id))
    .filter((p): p is Place => !!p)
    .map((p) => projection.forward(...p.location))
  const inside = BOARIUM_WALL.map((q) => projection.forward(...q))
  return at.length > 2 ? hull([...at, ...inside]) : null
}

/**
 * The ways worn across the Forum Boarium, metres east and north of its middle, and how much
 * broader than a lane each is trodden, metres a side.
 *
 * That people crossed it is known. It was "an important centre of traffic", where the way from
 * the Vicus Tuscus to the bridge "intersected the road which ran from the campus Martius … on
 * to the porta Trigemina" (Platner & Ashby, Forum Boarium, pp. 223–224), and the procession of
 * 207 BCE went "by the Tuscan street and the Velabrum, through the cattle market" (Livy
 * 27.37.15). A paved street was found that led "dal foro Boario" to the Porta Trigemina
 * (Montalbano 2025, p. 331). No paving is recorded of the open square, so the ways over it are
 * trodden earth. Their lines are guesses, round what stands there: a broad one before the
 * shops, one behind the pens, and paths between them.
 */
const MARKET_WAYS: { pts: Pt[]; wide: number }[] = [
  {
    pts: [
      [21, 50],
      [17.5, 40],
      [16.6, 18],
      [16.6, -16],
      [17, -36],
      [15, -58],
      [8, -78],
      [-1, -96],
      [-11, -110],
      [-18, -127],
    ],
    wide: 1,
  },
  {
    pts: [
      [-17, 45],
      [-17.5, 26],
      [-17, 2],
      [-17.5, -24],
      [-20, -42],
      [-22, -62],
      [-20, -84],
      [-18, -104],
      [-18, -127],
    ],
    wide: 0.3,
  },
  {
    pts: [
      [2, 47],
      [0.6, 24],
      [0, 0],
      [0, -24],
      [4, -34],
      [10, -43],
      [15.8, -50],
    ],
    wide: 0,
  },
  {
    pts: [
      [-17.2, -26],
      [-8, -27.5],
      [0, -27],
      [10, -28],
      [16.8, -29],
    ],
    wide: -0.1,
  },
  {
    pts: [
      [-17.4, 22.6],
      [-6, 23],
      [6, 23],
      [16.6, 22],
    ],
    wide: -0.3,
  },
  {
    pts: [
      [16.6, 0],
      [21.5, -1.4],
    ],
    wide: -0.3,
  },
  {
    pts: [
      [10, -74],
      [17, -82],
      [23.4, -91.6],
    ],
    wide: -0.3,
  },
]

/** How far past a quarter's outline a house still counts as one of its own, metres. */
const PACKED_PAST = 45
/** How much harder a way between lanes is to make over a house's ground than beside it. */
const THROUGH_HOUSES = 8
/** Which of some rings a point is in, found by the squares of `cell` metres they lie over. */
class BoxGrid {
  private cells = new Map<string, Pt[][]>()
  private cell: number
  constructor(rings: Pt[][], cell = 20) {
    this.cell = cell
    for (const ring of rings) {
      const [x0, y0, x1, y1] = bounds(ring, 0).map((v) => Math.floor(v / cell))
      for (let i = x0; i <= x1; i++)
        for (let j = y0; j <= y1; j++) {
          const k = `${i},${j}`
          const had = this.cells.get(k)
          if (had) had.push(ring)
          else this.cells.set(k, [ring])
        }
    }
  }
  has(p: Pt) {
    const k = `${Math.floor(p[0] / this.cell)},${Math.floor(p[1] / this.cell)}`
    return (this.cells.get(k) ?? []).some((r) => inRing(p, r))
  }
}

/**
 * The ground outside the wall that was built over, not farmed: the areas of `GROWN`
 * filled with warehouses.
 * The country (fields.ts) is not drawn there, so it shows the city's own ground; the
 * suburb's houses stand on farm plots, and keep them.
 */
export function builtGround(): Pt[][] {
  return GROWN.areas.map((a) => a.ring.map((c) => projection.forward(...c)))
}

/** The `green` quarters' ground: turf between the houses, ending at the fields' hedges (fields.ts). */
export const greenGround = (): Pt[][] =>
  QUARTERS.filter((q) => q.green).map((q) => quarterRing(q.ring))

/**
 * Low ground by the river dug as gardens as well as mown: the plain across the Tiber, from
 * the river to the Janiculum's foot. Close-set furrows of a vegetable plot of 400–201 BCE
 * and a terraced garden of Augustus' time were dug there (SITAR 26809, 26811), and Cicero
 * thought of buying gardens (Letters to Atticus 12.19). Its outline is inferred.
 */
const GARDENED: [number, number][] = [
  [12.47, 41.8925],
  [12.477, 41.8905],
  [12.48, 41.888],
  [12.4785, 41.884],
  [12.474, 41.88],
  [12.468, 41.88],
  [12.4655, 41.886],
  [12.466, 41.891],
]
export const gardenedGround = (): Pt[] => GARDENED.map((c) => projection.forward(...c))

/**
 * The markets by the river outside the wall, trodden ground and not farmed: from the
 * Forum Holitorium, paved by the 2nd century BCE, to the Forum Boarium, which reached
 * from the Velabrum to the river (Platner & Ashby, pp. 223–225), drawn round their
 * temples and out to the bank; and the quarters on open ground (`QUARTERS`), whose
 * lanes are trodden too.
 */
export function marketGround(places: Map<string, Place>): Pt[][] {
  const markets = [
    'forum-boarium',
    'forum-holitorium',
    'aedes-portuni',
    'aedes-herculis-olivarii',
    'ara-maxima-herculis',
    'aedes-fortunae-foro-boario',
    'aedes-matris-matutae',
    'tiber-embankment-foro-boario',
    'portus-tiberinus',
    'aedes-iani-foro-holitorio',
    'aedes-spei-foro-holitorio',
    'aedes-iunonis-sospitae',
  ]
    .map((id) => places.get(id))
    .filter((p): p is Place => !!p)
    .map((p) => projection.forward(...p.location))
  return [
    ...(markets.length > 2 ? [grow(hull(markets), 90)] : []),
    ...QUARTERS.filter((q) => !q.green).map((q) => quarterRing(q.ring)),
  ]
}

/**
 * The tombs along the roads (`bakeModel`): tried every `step` metres each side,
 * from `from` metres beyond the wall out to `reach`, with a chance of `density` that
 * falls off over `fall`; set `gap` metres behind a road's edge.
 */
const TOMBS = {
  step: 7,
  from: 40,
  reach: 2600,
  density: 0.5,
  fall: 1100,
  roadHalf: 5,
  // How far they keep from the middle of a country lane, metres.
  lane: 4,
  // Clear of the road as it is drawn, which widens a little when seen from far off.
  gap: 2.5,
  // How much further back some stand, metres.
  stagger: 2,
}
/**
 * How high the Tiber Island's level top stands over the river, metres: an
 * illustration's, not a survey's — enough for its embankment to read as one.
 */
const ISLE_TOP_M = 5
/** How far in from its shore the Tiber Island's ground rises to its top, metres. */
const ISLE_BANK_M = 16
/** How far in from its shore that bank starts: behind the embankment's face. */
const ISLE_BANK_FROM_M = 4
/**
 * How far the river stands under the water the surface model records, metres: the
 * ancient river lay lower, and the quays' levels over it (designs/south.ts) are met here.
 */
export const RIVER_LOW_M = 3
/**
 * The river's strand, metres from its shore: level with the water to the first, and up
 * to the ground behind by the second. The terrain's cells are about 7 m, and a bank
 * that began at the shore would lift the river's edge up its side. Its end has to lie
 * within the reach of the river's distance field (`RIVER_CLAMP_M`, plate.ts): past that
 * every texel reads alike, and all of Rome would be taken for bank (`bakeModel` checks).
 */
const STRAND_M = [5, 14] as const
/** No quay's ground is laid farther than this from the river, and no house stands so near one's edge, metres. */
const RIVER_FAR_M = 40
const WHARF_CLEAR_M = 24
/**
 * How far the river's bed lies under its surface, metres: at the shore, and beyond that
 * `over` metres out. Only so the surface is drawn clear of it, not a sounding.
 */
const BED = { edge: 0.4, deep: 1.6, over: 12 }
/** How steeply a bank may rise from it at most, metres a metre. */
const BANK_STEEP = 0.9
/**
 * The made ground under a bridge's ramps and approaches, metres: its shoulder either
 * side of the deck, how far it eases back into the land, how far under the paving, and
 * between which heights over the land it gives way to the ramp's own walls.
 */
const MADE_GROUND = { shoulder: 2, ease: 10, under: 0.3, walled: [0.8, 2] as const }
/**
 * The farms out in the fields: one is looked for in each square of a grid `spacing` across,
 * and found in the share `near` the wall falling to `far` at `reach`, so about 10 a square
 * kilometre down to 5. Surveys find some 3 to 9 sites a square kilometre further out
 * (Witcher), and farms every 130 m along a ridge (Rathbone 2008): how much thicker they
 * stood by the city is inferred. `tries` spots are weighed in each; none is nearer than
 * `apart` to another, and a way to a lane or road is looked for within `way`.
 */
const FARMS = {
  spacing: 230,
  near: 0.68,
  far: 0.38,
  from: 420,
  reach: 2600,
  tries: 36,
  apart: 115,
  way: 90,
  huts: 0.3,
}

/**
 * How far beyond everything on the plan the country's houses, tombs and trees are raised,
 * metres: short of where the engine's ground goes back to the terrain's own heights
 * (rome/lift.ts `LAID_TO_M`), off which they would float or sink.
 */
const MODEL_REACH_M = 620

/** Where the ways across the island meet (designs/south.ts), its (lon, lat) in plane metres. */
function crossingOf(d: Design) {
  const c = (d as { crossing?: { at: Pt; r: number } }).crossing
  if (!c) return undefined
  const [x, y] = projection.forward(...c.at)
  return { at: [round(x), round(y)], r: c.r }
}

export function bakeModel(m: ModelInput) {
  const { grid: g } = m
  const rand = mulberry32(1753)
  const idx = (x: number, y: number) => {
    const c = Math.floor((x - g.x0) / g.texel)
    const r = Math.floor((g.y1 - y) / g.texel)
    return c < 0 || r < 0 || c >= g.width || r >= g.height ? -1 : r * g.width + c
  }
  const sample = (f: Float32Array, x: number, y: number, fallback = 0) => {
    const i = idx(x, y)
    return i < 0 ? fallback : f[i]
  }

  // --- the ground -------------------------------------------------------------------
  // The ground under the river is laid level at the water's surface: RIVER_LOW_M under the lowest tenth of what the surface model, which
  // records the water itself, gives it within the plan (the river falls on beyond it).
  // The banks rise from a narrow strand (`STRAND_M`), lightly blurred so they are not
  // cliffs.
  const reaches = m.water.reduce((a, b) => Math.max(a, b), 0)
  if (reaches <= STRAND_M[1])
    throw new Error(`the river's distances reach ${reaches} m, short of its strand's end`)
  const onRiver: number[] = []
  for (let i = 0; i < m.water.length; i++)
    if (m.water[i] < -4 && m.reach[i] < m.reachM) onRiver.push(m.raw[i])
  onRiver.sort((a, b) => a - b)
  const waterLevel = (onRiver[Math.floor(onRiver.length * 0.1)] ?? 8) - RIVER_LOW_M
  const cut = new Float32Array(m.smooth)
  for (let i = 0; i < cut.length; i++) {
    const s = (m.water[i] - STRAND_M[0]) / (STRAND_M[1] - STRAND_M[0])
    const t = Math.min(1, Math.max(0, s))
    cut[i] = waterLevel + (cut[i] - waterLevel) * t * t * (3 - 2 * t)
  }
  const ground = blur(cut, g.width, g.height, 2)
  for (let i = 0; i < ground.length; i++)
    if (m.water[i] < STRAND_M[0]) ground[i] = waterLevel
  // The Tiber Island (island.ts): its top level, ISLE_TOP_M over the water, and the
  // river round it to its shore. Between them a bank ISLE_BANK_M wide rising from its shore: the
  // terrain's cells are coarser than the texels, and a step at the shore would come
  // out through the embankment's face as a slope. From the wall's years the
  // embankment lays its own top over the bank (monuments.ts `island`).
  const isle = m.places.get(ISLAND)
  const shoreAt = isle ? islandRing(m.riverRings, islandAt(isle.location)) : -1
  const isleTop = waterLevel + ISLE_TOP_M
  if (shoreAt >= 0) {
    const shore = m.riverRings[shoreAt]
    const xs = shore.map((p) => p[0])
    const ys = shore.map((p) => p[1])
    // Out as far as the blur carried the island's old ground into the river.
    for (let x = Math.min(...xs) - 24; x <= Math.max(...xs) + 24; x += g.texel)
      for (let y = Math.min(...ys) - 24; y <= Math.max(...ys) + 24; y += g.texel) {
        const i = idx(x, y)
        if (i < 0) continue
        // Texel centres, so each is tested once.
        const [cx, cy] = [
          g.x0 + (Math.floor((x - g.x0) / g.texel) + 0.5) * g.texel,
          g.y1 - (Math.floor((g.y1 - y) / g.texel) + 0.5) * g.texel,
        ]
        if (inRing([cx, cy], shore)) {
          const d = distToRing([cx, cy], shore) - ISLE_BANK_FROM_M
          const t = Math.min(1, Math.max(0, d / ISLE_BANK_M))
          ground[i] = waterLevel + (isleTop - waterLevel) * t * t * (3 - 2 * t)
        } else if (m.water[i] < 0) ground[i] = waterLevel
      }
  }
  const at = (x: number, y: number) => sample(ground, x, y, waterLevel)
  /** The ground as it is drawn, sloping evenly from texel to texel: what lies on it follows this. */
  const drawnAt = (x: number, y: number) => {
    const [u, v] = [(x - g.x0) / g.texel - 0.5, (g.y1 - y) / g.texel - 0.5]
    const [s, t] = [u - Math.floor(u), v - Math.floor(v)]
    const T = g.texel
    const [x0, y0] = [x - s * T, y + t * T]
    return (
      (at(x0, y0) * (1 - s) + at(x0 + T, y0) * s) * (1 - t) +
      (at(x0, y0 - T) * (1 - s) + at(x0 + T, y0 - T) * s) * t
    )
  }
  const slopeAt = (x: number, y: number) =>
    Math.hypot(at(x + 4, y) - at(x - 4, y), at(x, y + 4) - at(x, y - 4)) / 8

  // --- the known buildings ------------------------------------------------------------
  const monuments: {
    id: string
    kind: string
    rings: Pt[][]
    base: number
    body: number
    roof: string
    podium: number
    approx?: boolean
    /** Its design (designs.ts), placed: centre, size across and along, and bearing once known. */
    design?: {
      d: Design
      centre: Pt
      size: Pt
      bearing: number | null
      axis: Pt
      drop: number
    }
    /** Whether it keeps the generated houses off its footprint (all but the island). */
    clear?: boolean
    /** More that its design needs from the ground: the island's shore, a bridge's banks. */
    extra?: Record<string, unknown>
  }[] = []
  const lowest = (rings: Pt[][]) => Math.min(...rings[0].map(([x, y]) => at(x, y)))
  for (const o of m.outlines) {
    const mass = MASSING[o.kind]
    if (
      !mass &&
      o.kind !== 'bridge' &&
      o.kind !== 'forum' &&
      o.kind !== 'circus' &&
      o.kind !== 'island'
    )
      continue
    for (const rings of o.polys) {
      if (o.kind === 'island') continue
      if (o.kind === 'bridge') {
        // A deck at the height of its banks over the water.
        const bank = Math.max(
          ...rings[0].map(([x, y]) => (sample(m.water, x, y, 99) > 0 ? at(x, y) : 0)),
        )
        monuments.push({
          id: o.id,
          kind: 'bridge',
          rings,
          base: waterLevel - 2,
          body: Math.max(bank, waterLevel + 8) - waterLevel + 2,
          roof: 'flat',
          podium: 0,
        })
        continue
      }
      const base = lowest(rings)
      if (o.kind === 'forum')
        monuments.push({
          id: o.id,
          kind: 'forum',
          rings,
          base,
          body: 9,
          roof: 'hip',
          podium: 0,
        })
      else if (o.kind === 'circus')
        monuments.push({
          id: o.id,
          kind: 'circus',
          rings,
          base,
          body: 11,
          roof: 'flat',
          podium: 0,
        })
      else
        monuments.push({
          id: o.id,
          kind: o.kind,
          rings,
          base,
          body: mass.body,
          roof: mass.roof,
          podium: mass.podium ?? 0,
        })
    }
  }
  // Temples the records place by a point only: a temple of a standard size (or the
  // size Platner & Ashby give) at the point, its long axis down the slope and its
  // front facing downhill, as a temple on a hillside faced out over the valley.
  // One that would stand on a surveyed monument, or in the river, is left out.
  const pointFacing = new Map<string, Pt>()
  const outlined = new Set(m.outlines.map((o) => o.id))
  const doubts: string[] = []
  for (const p of m.places.values()) {
    if (p.kind !== 'temple' || p.within !== 'roma' || outlined.has(p.id)) continue
    // One whose design places and sizes it is built from that (below).
    if (DESIGNS[p.id]?.size) continue
    const [cx, cy] = projection.forward(...p.location)
    const [w, d] = POINT_TEMPLE.sizes[p.id] ?? POINT_TEMPLE.size
    const gx = at(cx + 15, cy) - at(cx - 15, cy)
    const gy = at(cx, cy + 15) - at(cx, cy - 15)
    const fixed = POINT_TEMPLE.facing[p.id]
    const down: Pt =
      fixed !== undefined
        ? [Math.cos(fixed), Math.sin(fixed)]
        : Math.hypot(gx, gy) > 0.3
          ? [-gx, -gy]
          : [0, -1]
    const angle = Math.atan2(down[1], down[0]) - Math.PI / 2
    const ring = rect(cx, cy, w, d, angle)
    const clash = monuments.find((mo) => ring.some((q) => inRing(q, mo.rings[0])))
    if (clash) {
      doubts.push(`${p.id} would stand on ${clash.id}: left out`)
      continue
    }
    if (ring.some(([x, y]) => sample(m.water, x, y, 99) < 4)) {
      doubts.push(`${p.id} would stand in the river: left out`)
      continue
    }
    const l = Math.hypot(down[0], down[1])
    pointFacing.set(p.id, [cx + (down[0] / l) * 100, cy + (down[1] / l) * 100])
    monuments.push({
      id: p.id,
      kind: 'temple',
      rings: [ring],
      base: lowest([ring]),
      body: MASSING.temple.body,
      roof: 'gable',
      podium: MASSING.temple.podium ?? 3,
      approx: true,
    })
  }
  for (const d of doubts) console.log(`model: ${d}`)

  // Each building with a design (designs.ts) is built as itself: placed by its
  // outline's box unless the design gives its centre, size or bearing, and standing
  // on the footprint its design gives it, which keeps the houses off.
  const designed: [string, Design][] = [
    ...Object.entries(DESIGNS),
    // Every other temple of the plan is drawn as a plain shape.
    ...monuments
      .filter((mo) => mo.kind === 'temple' && !DESIGNS[mo.id])
      .map((mo) => [mo.id, DEFAULT_TEMPLE] as [string, Design]),
  ]
  for (const [id, d] of designed) {
    const p = m.places.get(id)
    if (!p) throw new Error(`designs.ts: no place "${id}"`)
    const own = monuments.filter((mo) => mo.id === id)
    const largest = own
      .map((mo) => mo.rings[0])
      .sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)))[0]
    const box = largest ? orientedBox(largest) : null
    const centre: Pt = d.at
      ? projection.forward(...d.at)
      : box
        ? [box.cx, box.cy]
        : projection.forward(...p.location)
    const bearing =
      d.bearing !== undefined ? planeBearing(d.bearing, d.at ?? p.location) : null
    let size: Pt | undefined = d.size
    if (!size && box) {
      // The box's long side runs along the building unless its front is on it.
      const across =
        bearing !== null &&
        Math.abs(Math.sin(bearing - Math.atan2(box.axis[0], box.axis[1]))) > 0.7
      size = across ? [box.long, box.short] : [box.short, box.long]
    }
    if (!size) throw new Error(`designs.ts: ${id} has no outline, so needs a size`)
    // Its depth runs along the bearing, or towards the downhill front of a temple placed
    // by its point, or along the box's long axis until the front is known.
    const facing = pointFacing.get(id)
    const run = facing && Math.hypot(facing[0] - centre[0], facing[1] - centre[1])
    const axis: Pt =
      bearing !== null
        ? [Math.sin(bearing), Math.cos(bearing)]
        : facing && run
          ? [(facing[0] - centre[0]) / run, (facing[1] - centre[1]) / run]
          : box!.axis
    if (d.atLocal) {
      // `at` is a point of it off its centre: across (to the right of its front) and along.
      const [du, dv] = d.atLocal
      centre[0] -= axis[1] * du + axis[0] * dv
      centre[1] -= -axis[0] * du + axis[1] * dv
    }
    const kind = own[0]?.kind ?? p.kind
    // A bridge at its sourced size, over the middle of the water it crosses, the river
    // fitted to it (bridges.ts); its deck from its design, coming down to each bank: on
    // the Tiber Island its level top, elsewhere the ground a little way in. Its footprint
    // runs the length of its ramps and approaches, so they keep the houses off.
    let deck: ReturnType<typeof deckProfile> | null = null
    let reach: Pt = size
    const site = kind === 'bridge' ? m.bridges.find((b) => b.id === id) : undefined
    if (site) {
      centre[0] = site.centre[0]
      centre[1] = site.centre[1]
      // Its - and + ends as the engine's u runs, against the model's axis.
      const inland = (s: number, d: number): Pt => [
        centre[0] - axis[0] * s * (site.water / 2 + d),
        centre[1] - axis[1] * s * (site.water / 2 + d),
      ]
      const walled = [-1, 1].map(
        (s) => shoreAt >= 0 && inRing(inland(s, 12), m.riverRings[shoreAt]),
      ) as [boolean, boolean]
      const banks = [-1, 1].map((s, i) => {
        const bank = walled[i] ? isleTop : bankOf(site, -s, (p) => at(p[0], p[1]))
        return Math.max(bank - waterLevel, 1)
      }) as [number, number]
      // The island was walled only from its ship; before that its shore sloped, and a
      // bridge ran on over it.
      const ship = (
        DESIGNS['insula-tiberina'] as { phases: { from: number; ship?: boolean }[] }
      ).phases.find((ph) => ph.ship)!.from
      const sheer = dates(p).years[1] >= ship
      deck = deckProfile(d, banks, [walled[0] && sheer, walled[1] && sheer])
      const half = Math.max(-deck.from, deck.from + deck.z.length - 1)
      reach = [size[0] + 2 * MADE_GROUND.shoulder, 2 * half]
    }
    // With the shops behind its porticoes and the open ground before it, which keep the
    // houses off too.
    const ring = footprint(d, centre, reach, axis).ring
    const rings =
      d.at || d.size || facing || !largest
        ? [ring]
        : own.find((mo) => mo.rings[0] === largest)!.rings
    for (const mo of own) monuments.splice(monuments.indexOf(mo), 1)
    // The island's own shore, for its embankment: the hole in the river the island is
    // (OpenStreetMap's outline of it is the modern embankments, wider than its land).
    const shore =
      kind === 'island'
        ? m.riverRings
            .filter((r) => inRing(centre, r))
            .sort((a, b) => Math.abs(ringArea(a)) - Math.abs(ringArea(b)))[0]
        : undefined
    // A bridge stands on the water; the rest on the lowest ground under them, or, where
    // the design says it is a terrace built out on a slope, its highest or middle
    // ground, its foundations running down to the lowest.
    const wet = kind === 'bridge' || kind === 'island'
    const heights = rings[0].map(([x, y]) => at(x, y))
    const low = Math.min(...heights)
    const level =
      typeof d.level === 'number'
        ? d.level
        : d.level === 'top'
          ? Math.max(...heights)
          : d.level === 'mean'
            ? heights.reduce((a, b) => a + b, 0) / heights.length
            : low
    monuments.push({
      id,
      kind,
      rings,
      base: wet ? waterLevel - 2 : level,
      body: 0,
      roof: 'flat',
      podium: 0,
      approx: !outlined.has(id) || own.some((mo) => mo.approx),
      design: { d, centre, size, bearing, axis, drop: wet ? 0 : level - low },
      // The island keeps no houses off: its embankment is round its shore. A basin takes
      // no ground from what was there in the years before it.
      clear: kind !== 'island' && !d.pool,
      extra: {
        // The island's level top, and the river round it, over its base, for its
        // embankment.
        ...(kind === 'island' && {
          top: round(isleTop - (waterLevel - 2)),
          river: 2,
          crossing: crossingOf(d),
        }),
        ...(shore && {
          // Each shore point with the island's ground a few metres inland, over its base.
          outline: shore.map(([x, y]) => {
            const [dx, dy] = [centre[0] - x, centre[1] - y]
            const l = Math.hypot(dx, dy) || 1
            return [
              round(x),
              round(y),
              round(at(x + (dx / l) * 5, y + (dy / l) * 5) - (waterLevel - 2)),
            ]
          }),
        }),
        // A bridge's deck over its base, every metre along it from `from` (the
        // engine's u), where its ramps reach its banks, and each arch's springing.
        ...(deck && {
          deck: {
            from: deck.from,
            z: deck.z.map((z) => round(z + 2, 100)),
            ramps: deck.ramps.map((r) => round(r)),
          },
          springs: deck.springs.map((s) => round(s + 2, 100)),
        }),
      },
    })
  }

  // --- the wall's course ----------------------------------------------------------------
  const ring = m.course.ring
  const N = ring.length - 1
  const pt = (i: number) => ring[((i % N) + N) % N]
  /** Outward, away from the city: the course runs counter-clockwise, the city on its left. */
  const outward = (i: number): Pt => {
    const [p, q] = [pt(i - 1), pt(i + 1)]
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    return [(q[1] - p[1]) / L, -(q[0] - p[0]) / L]
  }
  // A building placed only roughly (by its record's point, or a disputed site) that
  // would stand on the wall is moved in off it, the wall being the better known.
  for (const mo of monuments) {
    if (!mo.approx || mo.clear === false || mo.design?.d.inWall) continue
    const r0 = mo.rings[0]
    const hits = ring.map((q, i) => (inRing(q, r0) ? i : -1)).filter((i) => i >= 0)
    if (!hits.length) continue
    const n = outward(hits[Math.floor(hits.length / 2)])
    let shift = 0
    const moved = (d: number) =>
      mo.rings.map((r) => r.map(([x, y]) => [x - n[0] * d, y - n[1] * d] as Pt))
    while (
      shift < 60 &&
      ring.some(
        (q) =>
          inRing(q, moved(shift)[0]) ||
          distToRing(q, moved(shift)[0]) < WALL.thick / 2 + WALL.clear,
      )
    )
      shift += 1
    mo.rings = moved(shift)
    if (mo.design)
      mo.design.centre = [
        mo.design.centre[0] - n[0] * shift,
        mo.design.centre[1] - n[1] * shift,
      ]
    mo.base = lowest(mo.rings)
    console.log(`model: ${mo.id} moved ${shift} m in off the wall`)
  }

  // --- the Forum's square --------------------------------------------------------------
  const locate = (ids: string[]) =>
    ids
      .map((id) => m.places.get(id))
      .filter((p): p is Place => !!p)
      .map((p) => projection.forward(...p.location))
  const forum = locate(FORUM_FRONTS.slice(0, 8))
  // Its north-west end was public ground too: the Comitium before the senate house,
  // with the old Rostra on its edge, the new Rostra, and the ground before Concord
  // and the Carcer (Platner & Ashby, Comitium). Cato bought up the last private halls
  // and shops on this side in 184 BCE for his basilica (Livy 39.44.7).
  const comitium = locate(FORUM_FRONTS.slice(8))
  // Drawn through the buildings' middles, so pushed out to take in their fronts.
  const forumHull = forum.length > 2 ? grow(hull([...forum, ...comitium]), 6) : []
  // The Forum proper: a temple on it faces its middle, and the city is laid out round it.
  const forumCore = forum.length > 2 ? hull(forum) : []
  // The square was paved level: its travertine lies at 13.5 m by the Lacus Iuturnae,
  // and the street at the Argiletum's mouth at 13.9 m (ground.ts). Today's ground,
  // smoothed, rises 11 m across it to the foot of the Capitol, so the square is cut
  // and filled to its paving's level, easing back to the ground round it over
  // `FORUM.ease`; the buildings on it stand on it (the sites, below).
  const forumLevel = levelOf(FORUM_PAVING_PIECES)
  const onForum = new Set(
    monuments
      .filter((mo) => {
        const r = mo.rings[0]
        const c: Pt = [
          r.reduce((s, q) => s + q[0], 0) / r.length,
          r.reduce((s, q) => s + q[1], 0) / r.length,
        ]
        return (
          FORUM_FRONTS.includes(mo.id) ||
          (forumHull.length > 2 && inRing(c, [...forumHull, forumHull[0]]))
        )
      })
      .map((mo) => mo.id),
  )
  if (forumHull.length > 2) {
    const ring = [...forumHull, forumHull[0]]
    const [x0, y0, x1, y1] = bounds(ring, FORUM.ease + g.texel)
    const c0 = Math.max(0, Math.floor((x0 - g.x0) / g.texel))
    const c1 = Math.min(g.width - 1, Math.ceil((x1 - g.x0) / g.texel))
    const r0 = Math.max(0, Math.floor((g.y1 - y1) / g.texel))
    const r1 = Math.min(g.height - 1, Math.ceil((g.y1 - y0) / g.texel))
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const p: Pt = [g.x0 + (c + 0.5) * g.texel, g.y1 - (r + 0.5) * g.texel]
        const k = r * g.width + c
        if (m.water[k] < 4) continue
        const d = inRing(p, ring) ? 0 : distToRing(p, ring)
        if (d >= FORUM.ease) continue
        ground[k] = forumLevel + (ground[k] - forumLevel) * smoothstep(0, FORUM.ease, d)
      }
    // What stands on the square without a site of its own stands on its paving.
    for (const mo of monuments) if (onForum.has(mo.id) && !mo.design) mo.base = forumLevel
  }

  // --- the sites, levelled -----------------------------------------------------------
  // A Roman building stood on ground cut and filled level for it — Caesar's forum cut
  // into the Capitol's slope behind a wall of peperino 12 m high (Platner & Ashby,
  // Forum Iulium, p. 227) — and the ground under the model is today's, smoothed. So
  // each designed building's site is levelled into the ground everything stands on
  // (DESIGN.md §7.7): the larger first, so a temple in a forum stands on the forum.
  // Round each, a walk `SITE.walk` wide at its level; beyond it, where the ground is
  // near the level it eases back over `SITE.ease`; where the site is cut deep into
  // rising ground a retaining wall of tufa holds it back, and where it is built out
  // over falling ground its own walls and podium stand on foundations to the ground.
  const yearsOf = (id: string) => dates(m.places.get(id)).years
  const cuts: { id: string; base: number; years: number[]; line: Held[] }[] = []
  const sites = monuments
    .filter(
      (mo) =>
        mo.design &&
        !mo.design.d.on &&
        mo.clear !== false &&
        mo.kind !== 'bridge' &&
        // A crossroads shrine stands on the street as it slopes.
        mo.design.d.model !== 'compitum',
    )
    .sort((a, b) => Math.abs(ringArea(b.rings[0])) - Math.abs(ringArea(a.rings[0])))
  for (const mo of sites) {
    const d = mo.design!.d
    // Dug once the rest are levelled, below.
    if (d.pit) continue
    const cut = d.cut
    const ease = d.ease ?? SITE.ease
    const walk = d.apron ?? SITE.walk
    // A site cut in on some sides only: its footprint with the shops behind its
    // porticoes, which were cut into the hill with it, and which side of it each point
    // is beyond (front, right, back, left).
    const { axis } = mo.design!
    const {
      mid,
      w: sw,
      l: sl,
      ring: box,
    } = footprint(d, mo.design!.centre, mo.design!.size, axis)
    const right: Pt = [axis[1], -axis[0]]
    const ring = cut ? box : mo.rings[0]
    // How far a point is beyond each side (front, right, back, left): negative inside.
    const beyondOf = (p: Pt) => {
      const [x, y] = [p[0] - mid[0], p[1] - mid[1]]
      const [u, v] = [x * right[0] + y * right[1], x * axis[0] + y * axis[1]]
      return [v - sl / 2, u - sw / 2, -v - sl / 2, -u - sw / 2]
    }
    const sideOf = (p: Pt) => {
      const beyond = beyondOf(p)
      return beyond.indexOf(Math.max(...beyond))
    }
    const alongside = (p: Pt, side: number) => {
      const beyond = beyondOf(p)
      return beyond[(side + 1) % 4] <= 0 && beyond[(side + 3) % 4] <= 0
    }
    const outOf: Pt[] = [axis, right, [-axis[0], -axis[1]], [-right[0], -right[1]]]
    const [x0, y0, x1, y1] = bounds(
      ring,
      walk + (cut ? Math.max(ease, CUT.lower) : ease) + g.texel,
    )
    // Its level: of the ground under it now (the larger sites round it already level).
    const under: number[] = []
    for (let y = y0; y <= y1; y += g.texel)
      for (let x = x0; x <= x1; x += g.texel) if (inRing([x, y], ring)) under.push(at(x, y))
    if (!under.length) under.push(...ring.map(([x, y]) => at(x, y)))
    const lowUnder = Math.min(...under)
    // Cut and fill balanced, unless the design says it was cut in (`low`) or built out
    // as a terrace (`top`), or gives the level its excavators found.
    // On the Forum's square, the square's own level.
    const level = onForum.has(mo.id)
      ? forumLevel
      : typeof d.level === 'number'
        ? d.level
        : d.level === 'top'
          ? Math.max(...under)
          : d.level === 'low'
            ? lowUnder
            : under.reduce((a, b) => a + b, 0) / under.length
    const foot = Math.min(level, cut?.foot ?? level)
    // The ground under a building built out over lower ground, where the terrain's
    // coarse mesh is hidden inside it: a slope rising from its foot's level at its
    // open sides to its own level CUT.slope of the way across, as the hillside it was
    // set into, so that before it was built the ground reads as a slope and not a cliff;
    // and within CUT.inside of a wall cut into the hill, eased to the hill's own
    // height just outside that wall, so the mesh never dips along it.
    const underBuilt = (p: Pt) => {
      const beyond = beyondOf(p)
      const sides = cut!.sides
      const half = (i: number) => (i % 2 ? sw : sl) / 2
      const open = [0, 1, 2, 3].filter((i) => !sides[i])
      const t = Math.min(1, ...open.map((i) => -beyond[i] / (2 * half(i))))
      const slope = foot + (level - foot) * smoothstep(0, CUT.slope, t)
      let near = -1
      for (let i = 0; i < 4; i++)
        if (sides[i] && -beyond[i] < CUT.inside && (near < 0 || beyond[i] > beyond[near]))
          near = i
      if (near < 0) return slope
      const o = outOf[near]
      const reach = -beyond[near] + CUT.wall + 3
      const edge = Math.max(
        foot,
        Math.min(level, sample(before, p[0] + o[0] * reach, p[1] + o[1] * reach, level)),
      )
      return edge + (slope - edge) * smoothstep(0, CUT.inside, -beyond[near])
    }
    const before = new Float32Array(ground)
    // On its sides and back a building's own foundations go down to lower ground; before its
    // front the earth is banked up to its steps, unless it was built out as a terrace.
    const built = d.level === 'top' || d.ledge
    const plain =
      !cut && !d.ease && !d.arena && !onForum.has(mo.id) && !UNBUILT.has(d.model ?? '')
    const falls = (p: Pt) => (built && !cut) || (plain && sideOf(p) !== 0)
    let lowOutside = Infinity
    // Of a terrace, the ground just outside the wall nearest a point under it, if lower.
    const belowWall = (p: Pt) => {
      const q = nearestOnRing(p, ring)
      const L = Math.hypot(q[0] - p[0], q[1] - p[1])
      if (L >= TERRACE.level) return null
      const o = L > 0.01 ? [(q[0] - p[0]) / L, (q[1] - p[1]) / L] : [0, 0]
      const out = sample(before, q[0] + o[0] * 3, q[1] + o[1] * 3, level)
      return level - out > TERRACE.step ? { out, L } : null
    }
    const c0 = Math.max(0, Math.floor((x0 - g.x0) / g.texel))
    const c1 = Math.min(g.width - 1, Math.ceil((x1 - g.x0) / g.texel))
    const r0 = Math.max(0, Math.floor((g.y1 - y1) / g.texel))
    const r1 = Math.min(g.height - 1, Math.ceil((g.y1 - y0) / g.texel))
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const p: Pt = [g.x0 + (c + 0.5) * g.texel, g.y1 - (r + 0.5) * g.texel]
        const k = r * g.width + c
        if (m.water[k] < 4) continue
        const dist = inRing(p, ring) ? 0 : distToRing(p, ring)
        // Where it was cut into the hill its own back wall is the retaining wall's face:
        // no walk round it there.
        const side = sideOf(p)
        const hill = !!cut && cut.sides[side]
        // Beside its other sides the ground is only ever lowered, to its level or to the
        // ground at its foot (`cut.foot`): where it stands over lower ground its own
        // walls go down to meet it.
        const edge = dist === 0 && falls(p) ? belowWall(p) : null
        if (edge) {
          ground[k] =
            edge.out +
            (level - edge.out) * smoothstep(TERRACE.inside, TERRACE.level, edge.L)
          lowOutside = Math.min(lowOutside, edge.out)
        } else if (dist > 0 && level - before[k] > TERRACE.step && falls(p)) continue
        else if (dist === 0 && cut && foot < level) ground[k] = underBuilt(p)
        else if (cut?.street?.[side] && dist > 0 && alongside(p, side)) {
          // A street along it at its level, where today's ground is lower: raised to
          // it, and eased back down beyond; only alongside it, not past its corners.
          const out = Math.max(0, dist - walk)
          ground[k] =
            before[k] >= level
              ? Math.min(before[k], level + cut.h + out * CUT.rise)
              : level + (before[k] - level) * smoothstep(0, CUT.lower, out)
        } else if (hill && dist <= (cut.behind?.[side] ?? 0))
          ground[k] = Math.min(before[k], level)
        else if (dist <= (hill ? CUT.wall : walk))
          // Outside a building cut into a hill the ground is only ever lowered: the hill
          // meets its walls at its own height, and on its open sides it is taken down to
          // the ground at its foot.
          ground[k] = cut && dist > 0 ? Math.min(before[k], hill ? level : foot) : level
        else if (cut) {
          // Where it was cut into the hill, the hill rising from its retaining wall's top;
          // elsewhere today's higher ground, the fill of later centuries, taken down and
          // eased back.
          const out = dist - (hill ? CUT.wall : walk)
          if (hill) ground[k] = Math.min(before[k], level + cut.h + out * CUT.rise)
          else if (before[k] > foot && out < CUT.lower)
            ground[k] = foot + (before[k] - foot) * smoothstep(0, CUT.lower, out)
        } else if (d.ease && dist < walk + ease) {
          // On open, nearly level ground: all the way back to the land, however far off
          // the level it is, with no crease at either end.
          ground[k] = level + (before[k] - level) * smoothstep(0, ease, dist - walk)
        } else if (dist < walk + SITE.ease) {
          // Eased back where the ground is near the level; left where it is not, for the
          // wall or the building's own foundations to meet it.
          const off = before[k] - level
          const near = Math.min(1, Math.max(0, 1 - (Math.abs(off) - 1) / 2))
          const t = 1 - (dist - walk) / SITE.ease
          ground[k] = before[k] - off * t * near
        }
      }
    const landing = (d as { landing?: unknown }).landing
    if (landing) {
      // A quay's landing stands in the river: before its wall the ground is the water's.
      const c = mo.design!.centre
      for (let r = r0; r <= r1; r++)
        for (let col = c0; col <= c1; col++) {
          const [x, y] = [
            g.x0 + (col + 0.5) * g.texel - c[0],
            g.y1 - (r + 0.5) * g.texel - c[1],
          ]
          const [u, v] = [x * right[0] + y * right[1], x * axis[0] + y * axis[1]]
          if (Math.abs(u) > sw / 2 + 1 || v < sl / 2 - 5 || v > sl / 2 + 25) continue
          const k = r * g.width + col
          ground[k] = Math.min(ground[k], waterLevel)
        }
    }
    if (d.arena) {
      // An arena sunk below the street outside it: its floor a little under the sand
      // laid in it, rising from its edge under the stands, and behind the gates.
      const { half, depth, bank, ramp } = d.arena
      const c = mo.design!.centre
      const [end, turn] = [-sl / 2, sl / 2 - sw / 2]
      for (let r = r0; r <= r1; r++)
        for (let col = c0; col <= c1; col++) {
          const [x, y] = [
            g.x0 + (col + 0.5) * g.texel - c[0],
            g.y1 - (r + 0.5) * g.texel - c[1],
          ]
          const [u, v] = [x * right[0] + y * right[1], x * axis[0] + y * axis[1]]
          const out = (v > turn ? Math.hypot(u, v - turn) : Math.abs(u)) - half
          const up = Math.max(
            Math.max(0, (out - ARENA.flat) / (bank - ARENA.flat)),
            smoothstep(0, ramp, end - v),
          )
          if (up >= 1) continue
          const k = r * g.width + col
          const floor = level - depth - ARENA.under
          ground[k] = Math.min(ground[k], floor + (level - floor) * up)
        }
    }
    const ramp = (d as { ramp?: Ramp }).ramp
    if (ramp) {
      // The road up to its gate starts from the ground outside its left corner.
      const [w, l] = mo.design!.size
      const [u, v] = [-w / 2 - 2, l / 2 + 0.9 + ramp.w / 2]
      const c = mo.design!.centre
      const p: Pt = [c[0] + right[0] * u + axis[0] * v, c[1] + right[1] * u + axis[1] * v]
      mo.extra = { ...mo.extra, foot: round(sample(before, p[0], p[1], level) - level) }
    }
    mo.base = level
    mo.design!.drop = Math.max(
      mo.design!.drop,
      level - Math.min(lowUnder, foot, lowOutside),
    )
    // Retaining walls: along each edge, where the ground just beyond the walk stands
    // more than `WALL.least` (relief.ts) over the level.
    // Each edge's right-hand normal, which points out of a ring wound anticlockwise.
    const outward = ringArea(ring) > 0 ? 1 : -1
    // Where another building stands on the ground behind, its own walls hold that
    // ground once it is begun: the wall stands only until then. A building smaller
    // than its site at first (`extent`) is walled from the phase that fills it: the
    // old temple of Concord stood on a site cut wider for Opimius's.
    const own = [...yearsOf(mo.id)]
    const fits = (e: unknown) =>
      !e || !d.size || ((e as number[])[0] >= d.size[0] && (e as number[])[1] >= d.size[1])
    if (!fits(d.extent)) {
      const filled = d.phases?.find((ph) => ph.extent && fits(ph.extent))
      if (filled) own[0] = Math.max(own[0], filled.from)
    }
    const coverOf = (p: Pt) =>
      sites.find(
        (o) =>
          o !== mo &&
          yearsOf(o.id)[1] >= own[0] &&
          yearsOf(o.id)[0] <= own[1] &&
          inRing(p, o.rings[0]),
      )
    // Points along its outline in order, every 3 m and at the corners, where two edges'
    // walls meet: each where the wall's middle runs, at the walk's edge, or on a cut side
    // against the building's back.
    const face = cut ? CUT.wall / 2 : SITE.walk - 0.6
    const behind = (cut ? CUT.wall : SITE.walk) + 3
    const edges = ring
      .slice(1)
      .map((b, i) => {
        const a = ring[i]
        const L = Math.hypot(b[0] - a[0], b[1] - a[1])
        const n: Pt = [((b[1] - a[1]) / L) * outward, (-(b[0] - a[0]) / L) * outward]
        const side = sideOf([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
        return { a, b, L, n, walled: cut ? cut.sides[side] : !(landing && side === 0) }
      })
      .filter((e) => e.L >= 0.5)
    const banked = MENDS.filter((s) => s.site === mo.id).map(({ near }) =>
      near ? { at: projection.forward(...near.at) as Pt, within: near.within } : null,
    )
    const open = (q: Pt) =>
      banked.some((s) => !s || Math.hypot(q[0] - s.at[0], q[1] - s.at[1]) < s.within)
    const line: (Held & { walled: boolean })[] = []
    for (const [i, e] of edges.entries()) {
      const prev = edges[(i + edges.length - 1) % edges.length]
      const put = (q: Pt, n: Pt, stretch: number, walled: boolean) =>
        line.push({
          at: [round(q[0] + n[0] * face * stretch), round(q[1] + n[1] * face * stretch)],
          back: [q[0] + n[0] * behind * stretch, q[1] + n[1] * behind * stretch],
          high: cut?.h ?? Infinity,
          walled: walled && !open(q),
        })
      // Its first corner, on the line that halves the two edges'.
      const half = 1 + prev.n[0] * e.n[0] + prev.n[1] * e.n[1]
      const m2: Pt = [prev.n[0] + e.n[0], prev.n[1] + e.n[1]]
      const size = Math.hypot(...m2) || 1
      put(
        e.a,
        half > 0.1 ? [m2[0] / size, m2[1] / size] : e.n,
        half > 0.1 ? Math.min(2, size / half) : 1,
        e.walled || prev.walled,
      )
      const steps = Math.max(1, Math.round(e.L / 3))
      for (let k = 1; k < steps; k++) {
        const s = k / steps
        put(
          [e.a[0] + (e.b[0] - e.a[0]) * s, e.a[1] + (e.b[1] - e.a[1]) * s],
          e.n,
          1,
          e.walled,
        )
      }
    }
    const covers = line.map((h) => coverOf(h.back))
    for (const cover of new Set(covers)) {
      const years = [own[0], cover ? Math.min(own[1], yearsOf(cover.id)[0] - 1) : own[1]]
      if (years[0] > years[1]) continue
      cuts.push({
        id: mo.id,
        base: level,
        years,
        line: line.map((h, i) => ({
          ...h,
          high: h.walled && covers[i] === cover ? h.high : 0,
        })),
      })
    }
  }
  // The stairs cut down into a terrace (a design's `stair`): the ground under one taken
  // down below its steps, as far to either side as its own coarse mesh would show in it,
  // and no lower than its foot.
  for (const mo of sites) {
    const { centre, axis } = mo.design!
    const stair = (mo.design!.d as { stair?: Stair }).stair
    if (!stair) continue
    const { u, v, fall } = stair
    const reach = Math.hypot(...u, ...v) + g.texel
    for (let y = centre[1] - reach; y <= centre[1] + reach; y += g.texel)
      for (let x = centre[0] - reach; x <= centre[0] + reach; x += g.texel) {
        const k = idx(x, y)
        if (k < 0) continue
        const dx = g.x0 + ((k % g.width) + 0.5) * g.texel - centre[0]
        const dy = g.y1 - (Math.floor(k / g.width) + 0.5) * g.texel - centre[1]
        const [a, b] = [dx * axis[1] - dy * axis[0], dx * axis[0] + dy * axis[1]]
        if (a < u[0] - g.texel || a > u[1] + g.texel || b < v[0] || b > v[1]) continue
        const down = Math.min(1, (b + g.texel - v[0]) / (v[1] - v[0]))
        ground[k] = Math.min(ground[k], mo.base - Math.min(fall, fall * down + 0.2))
      }
  }
  // The pits dug for foundations (a design's `pit`), after every site near them, whose
  // walks they were cut into: a half-round and what lies before it, at its level, the
  // ground outside coming down to it over `bank`. The building is told how high that
  // ground stands round it (`rim`: across, along, out across, out along, and its heights
  // `RIM` metres out).
  for (const mo of sites) {
    const { d, centre, size, axis } = mo.design!
    const pit = d.pit
    if (!pit) continue
    if (typeof d.level !== 'number')
      throw new Error(`designs.ts: ${mo.id}'s pit needs a level`)
    const level = d.level
    const front = size[1] / 2
    const beyond = (u: number, v: number) =>
      Math.max((v < pit.v ? Math.hypot(u, v - pit.v) : Math.abs(u)) - pit.r, v - front)
    const others = sites.filter((o) => o !== mo && yearsOf(o.id)[1] >= yearsOf(mo.id)[0])
    const before = new Float32Array(ground)
    const reach = Math.hypot(pit.r, size[1]) + pit.bank
    for (let y = centre[1] - reach; y <= centre[1] + reach; y += g.texel)
      for (let x = centre[0] - reach; x <= centre[0] + reach; x += g.texel) {
        const k = idx(x, y)
        if (k < 0 || m.water[k] < 4) continue
        const dx = g.x0 + ((k % g.width) + 0.5) * g.texel - centre[0]
        const dy = g.y1 - (Math.floor(k / g.width) + 0.5) * g.texel - centre[1]
        const out = beyond(dx * axis[1] - dy * axis[0], dx * axis[0] + dy * axis[1])
        // Not from under what stands beside it, or within 1 m of that, but at the very
        // edge, where the ground's own coarse mesh would bulge into the pit.
        const p: Pt = [centre[0] + dx, centre[1] + dy]
        const kept = others.some(
          (o) =>
            inRing(p, o.rings[0]) ||
            o.rings[0].slice(1).some((q, i) => segDist(p, o.rings[0][i], q) < 1),
        )
        if (out < pit.bank && !(kept && out > 2.5))
          ground[k] = level + (before[k] - level) * Math.max(0, out / pit.bank)
      }
    const rim: number[][] = []
    const mark = (u: number, v: number, ou: number, ov: number) => {
      const h = RIM.map((t) => {
        const [a, c] = [u + ou * t, v + ov * t]
        const x = centre[0] + axis[1] * a + axis[0] * c
        return sample(ground, x, centre[1] - axis[0] * a + axis[1] * c, level) - level
      })
      rim.push([u, v, ou, ov, ...h].map((x) => round(x)))
    }
    const side = Math.round((front - pit.v) / 2.5)
    for (let i = side; i > 0; i--) mark(-pit.r, pit.v + ((front - pit.v) * i) / side, -1, 0)
    const n = Math.round((Math.PI * pit.r) / 2.5)
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * (1 + i / n)
      mark(pit.r * Math.cos(a), pit.v + pit.r * Math.sin(a), Math.cos(a), Math.sin(a))
    }
    for (let i = 1; i <= side; i++) mark(pit.r, pit.v + ((front - pit.v) * i) / side, 1, 0)
    mo.extra = { ...mo.extra, rim }
    mo.base = level
    mo.design!.drop = 0
  }
  // What stands on another monument stands at its level, with no site of its own.
  for (const mo of monuments) {
    const on = mo.design?.d.on
    if (!on) continue
    const under = monuments.find((o) => o.id === on)
    if (!under)
      throw new Error(`designs.ts: ${mo.id} stands on "${on}", which is not drawn`)
    mo.base = under.base
    // One on a terrace of its own reaches down to the lowest ground round that.
    mo.design!.drop = mo.design!.d.rise
      ? Math.max(
          0,
          under.base -
            Math.min(...mo.rings[0].map(([x, y]) => sample(ground, x, y, under.base))),
        )
      : 0
  }
  // The walls that hold the ground back (relief.ts `chain`), once every site is levelled,
  // since a smaller one can take down the ground a larger one's would hold: each no higher
  // than the ground behind it.
  const retained = () =>
    cuts.flatMap(({ id, base, years, line }) =>
      chain(
        line.map((h) => ({
          ...h,
          high: Math.min(h.high, sample(ground, h.back[0], h.back[1], base) - base),
        })),
      ).map((pts) => ({
        id,
        base: round(base),
        pts: pts.map((q) => q.map((v) => round(v))),
        years,
      })),
    )
  let retaining = retained()

  const beforeHills = new Float32Array(ground)
  // The hills fronts were cut into (a design's `bank`), raised where the terrain,
  // smoothed, has lost them: from `BANK.foot` metres behind the front, under the
  // building's own rock, and clear of the streets that ran past the hill's foot.
  for (const mo of sites) {
    const bank = mo.design!.d.bank
    if (!bank) continue
    const { centre, size, axis } = mo.design!
    const reach = size[0] / 2 + bank.side + bank.back
    const [x0, y0, x1, y1] = [
      centre[0] - reach,
      centre[1] - reach,
      centre[0] + reach,
      centre[1] + reach,
    ]
    const near = m.streets.flatMap((l) =>
      l.pts
        .slice(1)
        .map((q, i) => [l.pts[i], q] as [Pt, Pt])
        .filter(([a, b]) => segDist(centre, a, b) < reach),
    )
    const raised = new Float32Array(ground.length)
    const spots: { k: number; off: number; road: number }[] = []
    for (let y = y0; y <= y1; y += g.texel)
      for (let x = x0; x <= x1; x += g.texel) {
        const k = idx(x, y)
        if (k < 0) continue
        const p: Pt = [
          g.x0 + ((k % g.width) + 0.5) * g.texel,
          g.y1 - (Math.floor(k / g.width) + 0.5) * g.texel,
        ]
        const [dx, dy] = [p[0] - centre[0], p[1] - centre[1]]
        const road = Math.min(Infinity, ...near.map(([a, b]) => segDist(p, a, b)))
        spots.push({ k, off: Math.hypot(dx, dy) - Math.hypot(...size) / 2, road })
        const u = Math.abs(dx * axis[1] - dy * axis[0]) - size[0] / 2
        const v = size[1] / 2 - (dx * axis[0] + dy * axis[1])
        if (v < BANK.foot || v > bank.back || u > bank.side) continue
        // The hill ends at a street: none of it on the far side.
        if (near.some(([a, b]) => crosses(centre, p, a, b))) continue
        const share =
          smoothstep(BANK.foot, bank.run, v) *
          (1 - smoothstep(bank.run + BANK.top, bank.back, v)) *
          (1 - smoothstep(0, bank.side, u)) *
          smoothstep(BANK.road, BANK.road + BANK.clear, road)
        const top = mo.base + bank.h
        // Its top is uneven, as earth lies, but for the brow over the front.
        const rough = smoothstep(BANK.brow, BANK.brow * 3, Math.hypot(dx, dy))
        const lie = 1 - rough * BANK.uneven * noise(p[0] / 45, p[1] / 45, 71)
        if (top > ground[k]) raised[k] = (top - ground[k]) * share * lie
      }
    // Away from the front its slopes are worn round, where two would meet in a crease.
    const worn = blur(raised, g.width, g.height, BANK.round / g.texel)
    for (const { k, off, road } of spots) {
      const t = smoothstep(BANK.brow, BANK.brow * 3, off)
      const clear = smoothstep(BANK.road, BANK.road + BANK.clear, road)
      ground[k] += raised[k] + (worn[k] * clear - raised[k]) * t
    }
  }
  // The rock they were cut into (a design's `crag`): each patch shaped on the ground as it
  // is now, and the ground let down under it.
  const crags: Patch[] = []
  const scrub: number[][] = []
  for (const mo of sites) {
    const crag = mo.design!.d.crag
    if (!crag) continue
    const { centre, axis } = mo.design!
    const site = {
      id: mo.id,
      centre,
      bearing: Math.atan2(axis[0], axis[1]),
      base: mo.base,
      crag,
    }
    const hills = new Float32Array(ground)
    // Between the ground's points, as the terrain's own mesh takes it.
    const between = (f: Float32Array) => (x: number, y: number) => {
      const [fx, fy] = [(x - g.x0) / g.texel - 0.5, (g.y1 - y) / g.texel - 0.5]
      const [i, j] = [Math.floor(fx), Math.floor(fy)]
      const [u, v] = [fx - i, fy - j]
      const k = j * g.width + i
      return (
        (f[k] * (1 - u) + f[k + 1] * u) * (1 - v) +
        (f[k + g.width] * (1 - u) + f[k + g.width + 1] * u) * v
      )
    }
    const { patch, under, height } = sculpt(site, between(hills), between(beforeHills))
    crags.push(patch)
    // Before a front built inside the window, the rock stood whole.
    const begun = yearsOf(mo.id)[0]
    if (crag.front && begun > WINDOW[0])
      crags.push(uncut(site, begun, between(hills), between(beforeHills)))
    const rings = cragRings(site)
    const [x0, y0, x1, y1] = bounds(rings.flat(), g.texel)
    for (let y = y0; y <= y1; y += g.texel)
      for (let x = x0; x <= x1; x += g.texel) {
        const k = idx(x, y)
        if (k < 0) continue
        const z = under(
          g.x0 + ((k % g.width) + 0.5) * g.texel,
          g.y1 - (Math.floor(k / g.width) + 0.5) * g.texel,
        )
        if (z !== null) ground[k] = z
      }
    const to = onPlane(site)
    for (const [u, v, r] of scrubOn(site, height))
      // Bushes, not trees: down on the ground, with no trunk to see.
      scrub.push([...to([u, v]), r, height(u, v) - r * 0.6])
  }

  // Known buildings standing on one another in the same years are a mistake in their
  // placing: the build says so.
  for (let i = 0; i < monuments.length; i++)
    for (let j = i + 1; j < monuments.length; j++) {
      const [a, b] = [monuments[i], monuments[j]]
      if (a.id === b.id || a.clear === false || b.clear === false) continue
      const [ya, yb] = [dates(m.places.get(a.id)).years, dates(m.places.get(b.id)).years]
      if (ya[1] < yb[0] || yb[1] < ya[0]) continue
      const inter = polygonClipping.intersection([a.rings[0]], [b.rings[0]])
      const area = inter.reduce((s, poly) => s + Math.abs(ringArea(poly[0] as Pt[])), 0)
      const least = Math.min(Math.abs(ringArea(a.rings[0])), Math.abs(ringArea(b.rings[0])))
      if (area > least * 0.04)
        console.log(
          `model: ${a.id} and ${b.id} overlap by ${Math.round((area / least) * 100)}%`,
        )
    }

  // --- the agger ---------------------------------------------------------------------
  // Where the wall crossed the flat plateau with no brow to stand on, its ditch was
  // dug in front of it and its earth heaped behind (`AGGER`): cut into the ground
  // everything stands on, and raised on it, so the houses and trees keep off them.
  const [a0, a1] = m.course.agger
  const aggerGates = m.course.gates.filter((gt) => gt.i >= a0 && gt.i <= a1)
  const g0 = ring.map(([x, y]) => at(x, y))
  /** The ditch's texels where it is filled in again (`FANTI`), and how high the fill comes. */
  const filled = new Map<number, number>()
  {
    const pad = WALL.thick / 2 + AGGER.berm + AGGER.ditch + AGGER.top + AGGER.run + 8
    const span = ring.slice(a0, a1 + 1)
    const [bx0, by0, bx1, by1] = bounds(span, pad)
    const before = new Float32Array(ground)
    for (let y = by0; y <= by1; y += g.texel)
      for (let x = bx0; x <= bx1; x += g.texel) {
        const k = idx(x, y)
        if (k < 0) continue
        let best = { i: a0, d: Infinity }
        for (let i = a0; i <= a1; i++) {
          const d = Math.hypot(ring[i][0] - x, ring[i][1] - y)
          if (d < best.d) best = { i, d }
        }
        const i = best.i
        const n = outward(i)
        const across = (x - ring[i][0]) * n[0] + (y - ring[i][1]) * n[1]
        // Along the wall, whose direction is the outward normal turned left.
        const along = Math.abs(-(x - ring[i][0]) * n[1] + (y - ring[i][1]) * n[0])
        if (along > STEP_M) continue
        const fromEnd = Math.min(i - a0, a1 - i) * STEP_M
        const fromGate = Math.min(...aggerGates.map((gt) => Math.abs(i - gt.i) * STEP_M))
        const ends = smoothstep(0, AGGER.ends, fromEnd)
        const e = across - WALL.thick / 2 - AGGER.berm
        if (e > 0 && e < AGGER.ditch) {
          const w = ends * smoothstep(AGGER.causeway, AGGER.causeway + 10, fromGate)
          // Its lips and floor rounded, as earth lies.
          const depth =
            AGGER.depth * smoothstep(0, AGGER.ditch / 2, Math.min(e, AGGER.ditch - e))
          ground[k] = Math.min(before[k], before[k] - (before[k] - (g0[i] - depth)) * w)
          const fill = 1 - smoothstep(FANTI.reach - 24, FANTI.reach, (i - a0) * STEP_M)
          if (fill > 0 && before[k] - ground[k] > 0.1)
            filled.set(k, ground[k] + (before[k] - ground[k]) * fill)
        }
        const f = -across - WALL.thick / 2
        if (f > AGGER.behind && f < AGGER.top + AGGER.run) {
          const w = ends * smoothstep(AGGER.cut, AGGER.cut + 12, fromGate)
          const h =
            AGGER.bank *
            smoothstep(AGGER.behind, AGGER.behind + AGGER.rise, f) *
            (1 - smoothstep(AGGER.top, AGGER.top + AGGER.run, f))
          ground[k] = Math.max(before[k], before[k] + (g0[i] + h - before[k]) * w)
        }
      }
  }

  // The made ground under each bridge's ramps and approaches (bridges.ts): laid just
  // under its deck across its width and a shoulder, and eased back into the land round
  // it, so the ground meets the bridge rather than the bridge the ground. It rises from
  // the river's strand, as its banks do; where the deck stands high over the land, it is
  // the abutment's walls that show and not a mound against them; and it is not on
  // the Tiber Island, whose embankment lays its own top.
  for (const mo of monuments) {
    const deck = mo.extra?.deck as { from: number; z: number[] } | undefined
    if (!deck || !mo.design || m.bridges.find((b) => b.id === mo.id)?.after) continue
    const { centre, size, axis } = mo.design
    const side: Pt = [axis[1], -axis[0]]
    const zAt = (u: number) => {
      const f = Math.min(deck.z.length - 1, Math.max(0, u - deck.from))
      const i = Math.min(deck.z.length - 2, Math.floor(f))
      return mo.base + deck.z[i] + (deck.z[i + 1] - deck.z[i]) * (f - i)
    }
    const [u0, u1] = [deck.from, deck.from + deck.z.length - 1]
    const half = size[0] / 2 + MADE_GROUND.shoulder
    const E = MADE_GROUND.ease
    const r = Math.max(-u0, u1) + E
    for (let x = centre[0] - r; x <= centre[0] + r; x += g.texel)
      for (let y = centre[1] - r; y <= centre[1] + r; y += g.texel) {
        const k = idx(x, y)
        if (k < 0 || m.water[k] < 0) continue
        const [cx, cy] = [
          g.x0 + (Math.floor((x - g.x0) / g.texel) + 0.5) * g.texel,
          g.y1 - (Math.floor((g.y1 - y) / g.texel) + 0.5) * g.texel,
        ]
        const [dx, dy] = [cx - centre[0], cy - centre[1]]
        // The engine's u runs against the model's axis (monuments.ts `bridge`).
        const u = -(dx * axis[0] + dy * axis[1])
        const v = Math.abs(dx * side[0] + dy * side[1])
        if (u < u0 - E || u > u1 + E || v > half + E) continue
        if (shoreAt >= 0 && inRing([cx, cy], m.riverRings[shoreAt])) continue
        const w =
          (1 - smoothstep(half, half + E, v)) *
          (1 - smoothstep(0, E, Math.max(u0 - u, u - u1, 0))) *
          smoothstep(...STRAND_M, m.water[k])
        // Up to the paving where the approach ends, and on past it.
        const inside = Math.min(u - u0, u1 - u)
        const line = zAt(u) - MADE_GROUND.under * smoothstep(0, 8, inside)
        const lift = line - ground[k]
        ground[k] += lift * (1 - smoothstep(...MADE_GROUND.walled, lift)) * w
      }
  }

  // The ground behind the river port's quays, level with their tops.
  for (let i = 0; i < ground.length; i++) {
    if (m.water[i] < -8 || m.water[i] >= RIVER_FAR_M) continue
    const p: Pt = [
      g.x0 + ((i % g.width) + 0.5) * g.texel,
      g.y1 - (Math.floor(i / g.width) + 0.5) * g.texel,
    ]
    if (sites.some((s) => s.kind !== 'bridge' && inRing(p, s.rings[0]))) continue
    ground[i] = wharfGround(m.wharves, p, ground[i], waterLevel) ?? ground[i]
  }

  // The Campus' hollows, and the beds of its streams, which run in under the engine's own
  // surface for them.
  setLevels(m.ribbons, (p) => at(...p), waterLevel)
  const cutBeds = (land: Float32Array, ribbons: typeof m.ribbons) =>
    cutGround(land, ribbons, ([x, y], reach, each) => {
      for (let dy = -reach; dy <= reach; dy += g.texel)
        for (let dx = -reach; dx <= reach; dx += g.texel) {
          const i = idx(x + dx, y + dy)
          if (i < 0) continue
          each(i, [
            g.x0 + ((i % g.width) + 0.5) * g.texel,
            g.y1 - (Math.floor(i / g.width) + 0.5) * g.texel,
          ])
        }
    })
  /**
   * The streams' beds filled in again, from the year after each stops running in the open:
   * the texels, and the height the ground has without them.
   */
  const dry: { from: number; cells: Map<number, number> }[] = []
  {
    const uncut = ground.slice()
    cutBeds(ground, m.ribbons)
    const ends = m.ribbons.flatMap((r) =>
      r.kind === 'stream' && r.years[1] < WINDOW[1] ? [r.years[1]] : [],
    )
    for (const end of [...new Set(ends)].sort((a, b) => a - b)) {
      const land = uncut.slice()
      cutBeds(
        land,
        m.ribbons.filter((r) => r.kind !== 'stream' || r.years[1] > end),
      )
      const cells = new Map<number, number>()
      // Not by the river, whose bank is laid after this.
      for (let i = 0; i < land.length; i++)
        if (land[i] > ground[i] + 0.02 && m.water[i] >= RIVER_FAR_M) cells.set(i, land[i])
      if (cells.size) dry.push({ from: end + 1, cells })
    }
  }

  // Whatever was levelled beside the river, its strand stays at the water and the ground
  // rises from it no steeper than a bank, or the terrain's cells would carry the water's
  // edge up with them: a quay's wall or an abutment's stands in front of what is higher.
  // The Tiber Island's embankment is on its shore, and lays its own top.
  for (let i = 0; i < ground.length; i++) {
    const off = m.water[i]
    if (off >= STRAND_M[1] || ground[i] <= waterLevel) continue
    if (shoreAt >= 0) {
      const [c, r] = [i % g.width, Math.floor(i / g.width)]
      const p: Pt = [g.x0 + (c + 0.5) * g.texel, g.y1 - (r + 0.5) * g.texel]
      if (inRing(p, m.riverRings[shoreAt])) continue
    }
    ground[i] = Math.min(
      ground[i],
      waterLevel + Math.max(0, off - STRAND_M[0]) * BANK_STEEP,
    )
  }

  // --- the earth between ---------------------------------------------------------------
  // Everything levelled, the ground between lies as earth does (relief.ts): what is cut
  // steeper slides, but not from under a building, through a wall, or into the river.
  const hold = new Uint8Array(ground.length)
  const [hx0, hy0, hx1, hy1] = bounds(m.circuit, 300)
  {
    const held = (ring: Pt[], out: number, kind: number, only?: (k: number) => boolean) => {
      const [x0, y0, x1, y1] = bounds(ring, out + g.texel)
      for (let y = y0; y <= y1; y += g.texel)
        for (let x = x0; x <= x1; x += g.texel) {
          const k = idx(x, y)
          if (k < 0 || hold[k] === HOLD.built || (only && !only(k))) continue
          const p: Pt = [
            g.x0 + ((k % g.width) + 0.5) * g.texel,
            g.y1 - (Math.floor(k / g.width) + 0.5) * g.texel,
          ]
          if (inRing(p, ring) || (out > 0 && distToRing(p, ring) < out)) hold[k] = kind
        }
    }
    for (let k = 0; k < ground.length; k++)
      if (m.water[k] < STRAND_M[1]) hold[k] = HOLD.built
    for (const w of m.wharves) held(bandBehind(w, -4, WHARF_CLEAR_M), 0, HOLD.built)
    if (forumHull.length > 2) held([...forumHull, forumHull[0]], 0, HOLD.built)
    if (shoreAt >= 0) held(m.riverRings[shoreAt], 0, HOLD.built)
    for (const mo of monuments) {
      if (mo.clear === false) continue
      const d = mo.design?.d
      const ring = mo.rings[0]
      if (mo.kind === 'bridge') {
        held(ring, MADE_GROUND.shoulder + MADE_GROUND.ease, HOLD.built)
        continue
      }
      held(ring, d?.pit ? d.pit.bank + g.texel : 0, HOLD.built)
      if (d?.crag && mo.design) {
        const { centre, axis } = mo.design
        const site = { centre, bearing: Math.atan2(axis[0], axis[1]), crag: d.crag }
        for (const r of cragRings(site)) held([...r, r[0]], 2 * g.texel, HOLD.built)
      }
      // The walk round it, where it is level with it: earth is banked against that.
      held(ring, SITE.walk, HOLD.soil, (k) => Math.abs(ground[k] - mo.base) < 0.3)
    }
    // The agger's bank and ditch.
    for (let i = a0; i < a1; i++)
      held(
        [ring[i], ring[i + 1], ring[i]],
        Math.max(AGGER.top + AGGER.run, AGGER.berm + AGGER.ditch) + WALL.thick,
        HOLD.built,
      )
  }
  const settled = () =>
    slide(
      ground,
      g,
      hold,
      retaining.map((r) => r.pts.map(([x, y]) => [x, y] as Pt)),
      [hx0, hy0, hx1, hy1],
    )
  settled()

  // --- the wall ------------------------------------------------------------------------
  // Along its course, every `STEP_M`: the ground just outside and just inside its
  // faces, which each face runs down to, and the height of its walk. It stands `walk`
  // over its ground where it stands free, and crowning a brow, at least a little over
  // the hill behind it; on the agger its walk is the bank's top. Smoothed along the
  // wall, so it rises and falls with the ground in long runs, not a step at a time.
  const face = WALL.thick / 2 + 1
  // On the agger the ground inside is the bank's top, past where it rises to it.
  const bankAt = WALL.thick / 2 + BANK_TOP_M
  const sides = ring.slice(0, N).map((p, i) => {
    const n = outward(i)
    const inside = i >= a0 && i <= a1 ? bankAt : face
    return {
      out: at(p[0] + n[0] * face, p[1] + n[1] * face),
      in: at(p[0] - n[0] * inside, p[1] - n[1] * inside),
      mid: at(p[0], p[1]),
      fallen: at(p[0] + n[0] * (face + 0.7), p[1] + n[1] * (face + 0.7)),
    }
  })
  const rawWalk = sides.map((sd) => Math.max(sd.mid + WALL.walk, sd.in + 0.4))
  const walk = smoothCyclic(rawWalk, 3).map((v, i) => Math.max(v, sides[i].mid + 5.5))
  /** Within `more` metres of a gatehouse, along the wall. */
  const nearGate = (i: number, more: number) =>
    m.course.gates.some((gt) => {
      const d = Math.min(Math.abs(i - gt.i), N - Math.abs(i - gt.i)) * STEP_M
      return d < gateHalf(gt.openings) + more
    })
  // Where it was cut through later, and the points of the course the gap runs from and to.
  const breaches = BREACHES.map((q) => {
    const at = projection.forward(...q.at) as Pt
    let [to, d] = [0, Infinity]
    for (let i = 0; i < N; i++) {
      const e = Math.hypot(ring[i][0] - at[0], ring[i][1] - at[1])
      if (e < d) [to, d] = [i, e]
    }
    return { ...q, at, from: to - Math.round((q.back ?? 0) / STEP_M), to }
  })
  const breached = (i: number) =>
    breaches.some((q) => i >= q.from - 2 && i <= q.to + Math.ceil(q.half / STEP_M) + 2)
  // How soon each point of the course wears, 0 the first to 1 the last (`WALL_DECAY`): by a
  // pattern of stretches, ranked, so that a year's share of the wall's length has worn.
  const wear = (() => {
    const spans = Math.round((N * STEP_M) / WALL_DECAY.stretch)
    const rank = Array.from({ length: N }, (_, i) => {
      const s = (i / N) * spans
      const [k, t] = [Math.floor(s), s - Math.floor(s)]
      const [a, c] = [hash2(k * 3.7, 41), hash2(((k + 1) % spans) * 3.7, 41)]
      return a + (c - a) * t * t * (3 - 2 * t)
    })
    const order = rank.map((_, i) => i).sort((a, b) => rank[a] - rank[b])
    const out = rank.map(() => 1)
    order.forEach((i, k) => (out[i] = Math.round((k / N) * 1000) / 1000))
    return out
  })()
  // The curtain in runs between the gatehouses.
  const wall: { pts: number[][]; agger: boolean; until?: number }[] = []
  {
    const start = m.course.gates[0].i
    let run: number[][] = []
    let runAgger = false
    // Where it was cut through later, those stretches are runs of their own.
    const cuts: { at: Pt; half: number; until: number; from?: number; to?: number }[] = [
      ...breaches,
      ...m.course.gates.flatMap((gt) =>
        gt.until === undefined
          ? []
          : [{ at: gateMiddle(gt), half: ARCH_HALF_M, until: gt.until }],
      ),
    ]
    const untilAt = (p: Pt, i: number) =>
      cuts.find(
        (q) =>
          Math.hypot(p[0] - q.at[0], p[1] - q.at[1]) < q.half ||
          (q.from !== undefined && i >= q.from && i <= q.to!),
      )?.until
    let runUntil: number | undefined
    const put = () => {
      if (run.length > 1)
        wall.push({
          pts: run,
          agger: runAgger,
          ...(runUntil !== undefined && { until: runUntil }),
        })
    }
    for (let k = 0; k <= N; k++) {
      const i = (start + k) % N
      if (nearGate(i, -INTO_BASTION_M) || k === N) {
        put()
        run = []
        runAgger = false
        continue
      }
      const p = ring[i]
      const until = untilAt(p, i)
      if (!run.length) runUntil = until
      else if (runUntil === undefined && until !== undefined) {
        // One cut through later begins at the last point of the wall that is left.
        put()
        run = [run[run.length - 1]]
        runUntil = until
      }
      const pt = [
        round(p[0]),
        round(p[1]),
        round(sides[i].out),
        round(sides[i].in),
        round(walk[i]),
        wear[i],
        round(sides[i].fallen),
      ]
      run.push(pt)
      runAgger ||= i >= a0 && i <= a1
      if (until !== runUntil) {
        // The point where one ends is where the next begins.
        put()
        run = [pt]
        runUntil = until
      }
    }
  }
  const gates = m.course.gates.map((gt) => ({
    name: gt.name,
    at: gateMiddle(gt).map((v) => round(v)),
    out: gt.out.map((v) => Math.round(v * 1e4) / 1e4),
    openings: gt.openings,
    bronze: gt.bronze,
    half: round(gateHalf(gt.openings)),
    ground: round(sides[gt.i % N].mid),
    walk: round(walk[gt.i % N]),
    surveyed: gt.surveyed,
    ...(gt.until !== undefined && { until: gt.until }),
  }))
  // The arched openings for engines on the Aventine, a bay each along the course.
  const engines: { at: number[]; out: number[]; ground: number; walk: number }[] = []
  {
    const near = projection.forward(...(ENGINES.near as unknown as [number, number]))
    let mid = 0
    let best = Infinity
    for (let i = 0; i < N; i++) {
      const d = Math.hypot(ring[i][0] - near[0], ring[i][1] - near[1])
      if (d < best) [best, mid] = [d, i]
    }
    for (let k = 0; k < ENGINES.bays; k++) {
      const s = mid + ((k - (ENGINES.bays - 1) / 2) * ENGINES.bay) / STEP_M
      const i = Math.floor(s)
      const t = s - i
      const [p, q] = [pt(i), pt(i + 1)]
      const along = Math.hypot(q[0] - p[0], q[1] - p[1])
      const mix = (a: number, b: number) => round(a + (b - a) * t)
      const [j, l] = [(i + N) % N, (i + 1 + N) % N]
      engines.push({
        at: [mix(p[0], q[0]), mix(p[1], q[1])],
        out: [(q[1] - p[1]) / along, -(q[0] - p[0]) / along].map(
          (v) => Math.round(v * 1e4) / 1e4,
        ),
        ground: mix(sides[j].out, sides[l].out),
        walk: mix(walk[j], walk[l]),
      })
    }
  }
  // Towers along the agger, clear of its gates.
  const towers: { at: number[]; out: number[]; ground: number; walk: number }[] = []
  for (let i = a0; i <= a1; i += Math.round(WALL.tower / STEP_M)) {
    if (nearGate(i, 16)) continue
    towers.push({
      at: ring[i].map((v) => round(v)),
      out: outward(i).map((v) => Math.round(v * 1e4) / 1e4),
      ground: round(sides[i].out),
      walk: round(walk[i]),
    })
  }
  // Where the wall and its agger lie: no house, street or tree on them. Inside, the
  // wall's own width and, on the agger, the bank behind it; outside, its foot and the
  // agger's ditch.
  const wallGrid = new SegmentGrid(
    ring.slice(0, N).map((p, i) => [p, pt(i + 1)] as [Pt, Pt]),
    40,
  )
  const aggerGrid = new SegmentGrid(
    ring.slice(a0, a1).map((p, i) => [p, ring[a0 + i + 1]] as [Pt, Pt]),
    40,
  )
  const aggerBack = WALL.thick / 2 + AGGER.top + AGGER.run * 0.7
  const aggerFront = WALL.thick / 2 + AGGER.berm + AGGER.ditch + 4
  const onWall = (p: Pt) => {
    const inside = inRing(p, m.circuit)
    if (wallGrid.nearest(p).d < WALL.thick / 2 + (inside ? WALL.clear : WALL.clearOut))
      return true
    return aggerGrid.nearest(p).d < (inside ? aggerBack : aggerFront)
  }
  // The same, as outlines the generated city (city.ts) keeps off: the wall's width,
  // and on the agger the bank behind it.
  const wallBands: Pt[][] = ring.slice(0, N).map((p, i) => {
    const q = pt(i + 1)
    const n = outward(i)
    const back = i >= a0 && i < a1 ? aggerBack - WALL.clear : WALL.thick / 2
    const front = WALL.thick / 2
    const mid: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    const c: Pt = [
      mid[0] + (n[0] * (front - back)) / 2,
      mid[1] + (n[1] * (front - back)) / 2,
    ]
    return rect(
      c[0],
      c[1],
      front + back,
      Math.hypot(q[0] - p[0], q[1] - p[1]) + 1,
      Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.PI / 2,
    )
  })
  // And the gatehouses, their courts and their bastions.
  for (const gt of m.course.gates) {
    const [front, back] = [
      WALL.thick / 2 + WALL.gate.proud,
      WALL.thick / 2 + 1 + WALL.gate.court,
    ]
    const c = gateMiddle(gt)
    const v = (front - back) / 2
    wallBands.push(
      rect(
        c[0] + gt.out[0] * v,
        c[1] + gt.out[1] * v,
        gateHalf(gt.openings) * 2,
        front + back,
        Math.atan2(gt.out[1], gt.out[0]) - Math.PI / 2,
      ),
    )
  }
  // Known buildings on the wall's line: the build says so.
  for (const mo of monuments) {
    if (mo.clear === false || mo.kind === 'bridge') continue
    const hit = ring.find((q) => inRing(q, mo.rings[0]))
    if (hit) console.log(`model: the wall runs through ${mo.id}`)
  }

  // --- where the generated city may stand ------------------------------------------------
  // The wall's outline has thousands of points and the suburb asks this of every point
  // of a wide grid, row by row, so where the wall crosses a row is found once for it.
  let rowY = NaN
  let crossings: number[] = []
  const inCircuit = (x: number, y: number) => {
    if (y !== rowY) {
      rowY = y
      crossings = []
      for (let i = 0, j = m.circuit.length - 1; i < m.circuit.length; j = i++) {
        const [xi, yi] = m.circuit[i]
        const [xj, yj] = m.circuit[j]
        if (yi > y !== yj > y) crossings.push(((xj - xi) * (y - yi)) / (yj - yi) + xi)
      }
    }
    return crossings.filter((c) => x < c).length % 2 === 1
  }
  const streetGrid = new SegmentGrid(
    m.streets.flatMap((l) => l.pts.slice(1).map((q, i) => [l.pts[i], q] as [Pt, Pt])),
    40,
  )
  /** The ways of trodden earth from the docks, the bridges' ends and the gates. */
  const wayGrid = new SegmentGrid(
    m.landings.flatMap((l) => l.slice(1).map((q, i) => [l[i], q] as [Pt, Pt])),
    40,
  )
  // Monuments standing from before the window keep houses off their sites for good;
  // later ones take their site from the houses in the year they were begun.
  const clearing = monuments.filter((mo) => mo.clear !== false)
  // So do those whose design says their site was open ground before them (`open`).
  // A crossroads shrine stands in the street, so the streets are not laid out round it.
  const keptOpen = (mo: (typeof monuments)[number]) =>
    mo.design?.d.model !== 'compitum' &&
    (yearsOf(mo.id)[0] <= WINDOW[0] || mo.design?.d.open === true)
  const early = clearing.filter(keptOpen)
  const late = clearing.filter((mo) => !keptOpen(mo))
  const inside = (p: Pt, mo: (typeof monuments)[number]) =>
    inRing(p, mo.rings[0]) && !mo.rings.slice(1).some((h) => inRing(p, h))
  const monumentGrid = new SegmentGrid(
    early
      .flatMap((mo) => mo.rings)
      .flatMap((r) => r.slice(1).map((q, i) => [r[i], q] as [Pt, Pt])),
    40,
  )
  const insideMonument = (p: Pt) => early.some((mo) => inside(p, mo))
  /**
   * The ground a basin with banks of its own takes (`pool.bank`), and its height there once
   * it is dug: no farm, track or tomb is laid on it, and a tree is planted again at its level.
   */
  const banked = monuments.filter((mo) => mo.design?.d.pool?.bank)
  const dugTo = ([x, y]: Pt) => {
    for (const mo of banked) {
      const { d, centre, size, axis } = mo.design!
      const out = outside([x, y], centre, size, axis)
      const z = basinBank(d.pool!, d.level as number, out, at(x, y))
      if (z !== undefined) return { z, out, walk: d.pool!.walk, from: yearsOf(mo.id)[0] }
    }
  }
  /** The last year a house at `p` stands: the year before a later monument took its site. */
  // A garden laid out within the window (Lucullus', Maecenas') takes the houses on
  // its ground when it comes, as a monument does.
  const laidOut = m.grounds.filter((gr) => gr.years[0] > WINDOW[0] && gr.of === undefined)
  // And a building that spreads takes the ground beside it (`taken`).
  const spread = monuments.flatMap((mo) => {
    const t = mo.design?.d.taken
    if (!t) return []
    const { centre, axis } = mo.design!
    const [u0, u1, v0, v1] = t.ground
    const ring = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ].map(([u, v]): Pt => [
      centre[0] + axis[1] * u + axis[0] * v,
      centre[1] - axis[0] * u + axis[1] * v,
    ])
    return [{ ring, from: t.from }]
  })
  // A building that stood first beyond its site (`size`) keeps houses off that ground
  // until the phase that moves it: the old Curia reached behind Sulla's.
  const freed = early.flatMap((mo) => {
    const first = mo.design && firstBeyond(mo.design.d)
    if (!first) return []
    const { centre, axis } = mo.design!
    const ring = first.box.map(([u, v]): Pt => [
      centre[0] + axis[1] * u + axis[0] * v,
      centre[1] - axis[0] * u + axis[1] * v,
    ])
    return [{ ring, from: first.to }]
  })
  /** The first year a house at `pts` may stand: once an earlier building is off its ground. */
  const freeFrom = (pts: Pt[]) =>
    Math.max(
      -100000,
      ...freed.filter((f) => overlaps(f.ring, pts.slice(0, 4))).map((f) => f.from),
    )
  // An old crossroads shrine stood in the open street, as did one whose design says so
  // (`open`), so no house stands over or against it.
  const streetShrineIn = (mo: (typeof monuments)[number], pts: Pt[]) =>
    mo.design?.d.model === 'compitum' &&
    (yearsOf(mo.id)[0] <= WINDOW[0] || mo.design.d.open === true) &&
    (distToRing(mo.design.centre, [...pts, pts[0]]) < Math.max(...mo.design.size) / 2 + 1 ||
      inRing(mo.design.centre, pts))
  const until = (pts: Pt[], own?: RecordedGround, banks = true) =>
    Math.min(
      100000,
      ...(banks ? pts : []).flatMap((q) => {
        const dug = dugTo(q)
        return dug ? [dug.from - 1] : []
      }),
      ...spread.filter((s) => pts.some((q) => inRing(q, s.ring))).map((s) => s.from - 1),
      ...late
        .filter((mo) => pts.some((q) => inside(q, mo)) || streetShrineIn(mo, pts))
        .map((mo) => yearsOf(mo.id)[0] - 1),
      ...laidOut
        .filter((gr) => gr !== own && pts.some((q) => inRing(q, gr.ring)))
        .map((gr) => gr.years[0] - 1),
    )
  /**
   * The last year a tree at `q` stands: until a later monument takes the ground its
   * crown spreads over. A garden's own trees are not cleared by the garden.
   */
  const crownUntil = ([x, y]: Pt, r = 3, own?: RecordedGround) =>
    until(
      [
        [x, y],
        [x + r, y],
        [x - r, y],
        [x, y + r],
        [x, y - r],
      ],
      own,
      // Planted again on a basin's banks, below.
      false,
    )
  /**
   * The first year a house at `pts` stands (DESIGN.md §7.7, "The city growing"). The
   * city inside the wall was full by 133 BCE: private houses of the 2nd century BCE
   * are found in every quarter excavated (SITAR), and Livy already has three-storey
   * blocks in 218 (21.62.3). So a lot inside the wall stands from before the window,
   * except where a source dates the building, `GROWTH`, and on the loosely built hills,
   * which fill slowly (extent.ts).
   */
  const since = (pts: Pt[], kind: number) => {
    const c: Pt = [
      pts.reduce((s, q) => s + q[0], 0) / pts.length,
      pts.reduce((s, q) => s + q[1], 0) / pts.length,
    ]
    const roll = hash2(c[0], c[1])
    let from = -100000
    for (const g of growth)
      if (g.kinds.includes(kind) && g.at(c) && roll < g.share) from = Math.max(from, g.from)
    return from
  }
  // Squares no house stands in: the Forum between its buildings, the Capitol's
  // precinct round its temple, and the Circus' arena (inside its outline already).
  const open: Pt[][] = []
  // Nobody lived on the Capitol's summits: "ne quis patricius in arce aut Capitolio
  // habitaret" (Livy 6.20.13), and in practice both were sacred ground — the Area
  // Capitolina, the Arx with its Auguraculum and Juno Moneta — and so was the Asylum
  // between them, "inter duos lucos"; houses climbed the slopes only (Platner & Ashby,
  // Arx and Asylum, p. 55; Tacitus, Histories 3.71).
  const boarium = boariumGround(m.places)
  if (boarium) open.push(boarium)
  // A temple's own terrace (`[w, l, h, u, v]`) was sacred ground.
  for (const mo of monuments) {
    const t = (mo.design?.d as Record<string, unknown> | undefined)?.terrace as
      number[] | undefined
    if (!t) continue
    const { centre, axis } = mo.design!
    const at = (u: number, v: number): Pt => [
      centre[0] + axis[1] * u + axis[0] * v,
      centre[1] - axis[0] * u + axis[1] * v,
    ]
    const [w, l, , u, v] = t
    open.push([
      at(u - w / 2, v - l / 2),
      at(u + w / 2, v - l / 2),
      at(u + w / 2, v + l / 2),
      at(u - w / 2, v + l / 2),
    ])
  }
  const keptBeside: Pt[][] = []
  for (const mo of monuments) {
    const k = mo.design?.d.kept
    if (!k) continue
    const { centre, axis } = mo.design!
    const at = (u: number, v: number): Pt => [
      centre[0] + axis[1] * u + axis[0] * v,
      centre[1] - axis[0] * u + axis[1] * v,
    ]
    keptBeside.push([at(k[0], k[2]), at(k[1], k[2]), at(k[1], k[3]), at(k[0], k[3])])
  }
  // Nothing stands on sculpted rock but its scrub.
  for (const mo of monuments) {
    const crag = mo.design?.d.crag
    if (!crag) continue
    const { centre, axis } = mo.design!
    keptBeside.push(...cragRings({ centre, bearing: Math.atan2(axis[0], axis[1]), crag }))
  }
  open.push(...keptBeside)
  // Nor houses on the river port's quays.
  open.push(...m.wharves.map((w) => bandBehind(w, -4, WHARF_CLEAR_M).slice(0, -1)))
  // The way into the Circus from the Forum Boarium, down to its starting gates.
  for (const mo of monuments) {
    const a = mo.design?.d.arena
    if (!a) continue
    const { centre, size, axis } = mo.design!
    const at = (u: number, v: number): Pt => [
      centre[0] + axis[1] * u + axis[0] * v,
      centre[1] - axis[0] * u + axis[1] * v,
    ]
    const v = -size[1] / 2
    open.push([
      at(-a.half, v),
      at(a.half, v),
      at(a.half * 0.6, v - a.ramp),
      at(-a.half * 0.6, v - a.ramp),
    ])
  }
  const head = monuments.filter((mo) => FORUM_HEAD.includes(mo.id))
  if (head.length === FORUM_HEAD.length) open.push(hull(head.flatMap((mo) => mo.rings[0])))
  // The Vestals' precinct: no private house stood between the temple of Vesta, the
  // Regia, Juturna's pool, the Vestals' house and the chief priest's, nor on the ground
  // behind the two houses, where the grove of Vesta ran down from the Palatine to the
  // Nova Via (Cicero, On Divination 1.101; Platner & Ashby, Atrium Vestae, pp. 58–60).
  const vestals = monuments.filter((mo) => VESTALS.includes(mo.id))
  if (vestals.length === VESTALS.length)
    open.push(
      hull([
        ...vestals.flatMap((mo) => mo.rings[0]),
        ...VESTALS_GROUND.map((q) => projection.forward(...q)),
      ]),
    )
  // Before a precinct's gateway the ground is kept open, so it does not open onto a
  // house: 20 m out, a little wider than the gate.
  for (const mo of monuments) {
    const d = mo.design
    const opening = (d?.d as Record<string, unknown> | undefined)?.gate as
      number | { w: number } | undefined
    const gate = typeof opening === 'object' ? opening.w : opening
    if (!d || !gate || !d.bearing) continue
    const sides = ((d.d as Record<string, unknown>).sides as boolean[] | undefined) ?? [
      true,
      true,
      true,
      true,
    ]
    const f: Pt = [Math.sin(d.bearing), Math.cos(d.bearing)]
    const r: Pt = [f[1], -f[0]]
    // Each side left without a portico has the gate: front, right, back, left.
    const outs: Pt[] = [f, r, [-f[0], -f[1]], [-r[0], -r[1]]]
    const half = [d.size[1] / 2, d.size[0] / 2, d.size[1] / 2, d.size[0] / 2]
    sides.forEach((has, i) => {
      if (has) return
      const n = outs[i]
      const c: Pt = [
        d.centre[0] + n[0] * (half[i] + 10),
        d.centre[1] + n[1] * (half[i] + 10),
      ]
      open.push(rect(c[0], c[1], gate + 8, 20, Math.atan2(n[1], n[0]) - Math.PI / 2))
    })
  }
  // Each is the hilltop round its point: out to `r`, as far as the ground stays
  // within a few metres of the top, so the clearing follows the hill.
  for (const [c, r] of CAPITOL_OPEN) {
    const [cx, cy] = projection.forward(...c)
    let top = -Infinity
    for (let a = 0; a < 24; a++)
      for (let d = 0; d <= r; d += 4)
        top = Math.max(
          top,
          at(
            cx + Math.cos((a / 24) * Math.PI * 2) * d,
            cy + Math.sin((a / 24) * Math.PI * 2) * d,
          ),
        )
    open.push(
      Array.from({ length: 32 }, (_, k) => {
        const a = (k / 32) * Math.PI * 2
        let d = 12
        while (
          d < r &&
          at(cx + Math.cos(a) * (d + 3), cy + Math.sin(a) * (d + 3)) > top - 9
        )
          d += 3
        return [cx + Math.cos(a) * d, cy + Math.sin(a) * d] as Pt
      }),
    )
  }
  // What the city grew into within the window, by the sources (`GROWTH`).
  const capitolTops = open.slice(-CAPITOL_OPEN.length)
  const growth = GROWTH.map((g) => ({
    ...g,
    at:
      g.where === 'capitol-slopes'
        ? (p: Pt) =>
            inCircuit(p[0], p[1]) &&
            capitolTops.some((r) => !inRing(p, [...r, r[0]]) && distToRing(p, r) < g.reach)
        : (_p: Pt) => false,
  }))
  /**
   * The point a building faces: a temple in a forum faces into it, one on the Forum's
   * edge faces the Forum, and the Capitol's temple faces south, down to the city.
   */
  const forumMiddle: Pt | null = forumCore.length
    ? [
        forumCore.reduce((s, q) => s + q[0], 0) / forumCore.length,
        forumCore.reduce((s, q) => s + q[1], 0) / forumCore.length,
      ]
    : null
  const courts = monuments.filter((mo) => mo.kind === 'forum')
  const facing = (mo: (typeof monuments)[number]): Pt => {
    const c = mo.rings[0]
      .reduce((s, q) => [s[0] + q[0], s[1] + q[1]], [0, 0])
      .map((v) => v / mo.rings[0].length) as Pt
    if (mo.id === 'aedes-iovis-capitolini') return [c[0], c[1] - 500]
    const own = pointFacing.get(mo.id)
    if (own) return own
    const court = courts.find((f) => f !== mo && inRing(c, f.rings[0]))
    if (court) {
      const r = court.rings[0]
      return [
        r.reduce((s, q) => s + q[0], 0) / r.length,
        r.reduce((s, q) => s + q[1], 0) / r.length,
      ]
    }
    return forumMiddle ?? [c[0], c[1] - 100]
  }
  const isOpen = (p: Pt) =>
    (forumHull.length && inRing(p, [...forumHull, forumHull[0]])) ||
    open.some((o) => inRing(p, [...o, o[0]]))

  // The aqueducts (aqueducts.ts): their arcades and walls keep houses and trees off
  // their line, and the roads and the stream under them have arches wide enough.
  const passing: Crossing[] = [
    ...m.streets.map((l) => ({ pts: l.pts, wide: l.road ? 7 : 5 })),
    ...m.landings.map((pts) => ({ pts, wide: 5 })),
    ...m.ribbons
      .filter((r) => r.kind !== 'hollow' && r.years[1] > -20 && r.pts.length > 1)
      .map((r) => ({
        pts: r.pts.map((q) => [q[0], q[1]] as Pt),
        wide: 1 + 2 * Math.max(...r.pts.map((q) => q[3])),
      })),
  ]
  const aqueducts = COURSES.map((c) => ({
    course: c,
    runs: layCourse(c, at, passing),
  }))
  const aqueductGrid = new SegmentGrid(
    aqueducts.flatMap(({ runs }) =>
      runs
        .filter((r) => r.kind !== 'shafts')
        .flatMap((r) =>
          r.pts.slice(1).map((q, i) => [r.pts[i].slice(0, 2), q.slice(0, 2)] as [Pt, Pt]),
        ),
    ),
    40,
  )
  const bandOf: number[] = []
  const aqueductBands: Pt[][] = aqueducts.flatMap(({ course, runs }, n) =>
    runs
      .filter((r) => r.kind !== 'shafts')
      .flatMap((r) =>
        r.pts.slice(1).map((q, i) => {
          const [a, b] = [r.pts[i], q]
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
          bandOf.push(n)
          return rect(
            (a[0] + b[0]) / 2,
            (a[1] + b[1]) / 2,
            course.size.width + 6,
            L + 1,
            Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2,
          )
        }),
      ),
  )

  // The stream and the paths over the Campus (campus.ts), which nothing is built on.
  const { ribbons } = m
  const toStream = toRibbons(ribbons, (r) => r.kind === 'stream')
  const toPath = toRibbons(ribbons, (r) => r.kind === 'path' || r.kind === 'walk')

  const allowed = (p: Pt, suburb: boolean, market = false) => {
    if (suburb && (toStream(p) < 10 || toPath(p) < 5)) return false
    if (aqueductGrid.nearest(p).d < 5) return false
    if (sample(m.water, p[0], p[1], -1) < 6) return false
    if (streetGrid.nearest(p).d < FABRIC.streetClear) return false
    if (monumentGrid.nearest(p).d < FABRIC.monumentClear || insideMonument(p)) return false
    if (!market && isOpen(p)) return false
    if (onWall(p)) return false
    if (
      m.landings.some((l) =>
        l.slice(1).some((q, i) => segDist(p, l[i], q) < FABRIC.streetClear * 2),
      )
    )
      return false
    if (slopeAt(p[0], p[1]) > FABRIC.maxSlope) return false
    // Nothing is built in a grove or garden that stood through the window.
    if (m.grounds.some((gr) => gr.years[0] <= WINDOW[0] && inRing(p, gr.ring))) return false
    return suburb ? !inCircuit(p[0], p[1]) : inCircuit(p[0], p[1])
  }

  // --- the generated city ------------------------------------------------------------------
  const fabric: number[] = []
  /** Trees in gardens and groves, and the years they stand (a house's, its garden's). */
  const courtyardTrees: { at: Pt; years?: number[]; kind?: number; r?: number }[] = []
  const placed = new SpatialHash(30)
  /** Every building's footprint, so a tree keeps off a long one as well as a short one. */
  const lots = new FootprintGrid(30)
  /** The ground a building is set on: the years' own, where it stands on a fill. */
  let groundOf = at
  /** The one level a great house or a warehouse stands on. */
  const levelUnder = (whole: Pt[]) => {
    const grounds = whole.map((c) => groundOf(c[0], c[1]))
    return (
      plots.get(whole) ??
      Math.min(Math.max(...grounds), Math.min(...grounds) + HOUSE_TERRACE_M)
    )
  }
  const lot = (
    pts: Pt[],
    h: number,
    kind: number,
    roof: number,
    tone: number,
    from?: number,
    to = Infinity,
    whole?: Pt[],
  ) => {
    if (kind !== LOT_KIND.yard && kind !== LOT_KIND.garden) lots.add(pts.slice(0, 4))
    // Its floor is at its street, at the middle of its front: up the hill behind it its
    // walls are let into the slope, a storey higher where the ground would reach its eaves,
    // and down it they stand on foundations. A great house's parts share one level, and
    // open ground lies at its lowest.
    const site = whole ?? pts
    const grounds = site.map((c) => groundOf(c[0], c[1]))
    const lowest = Math.min(...grounds)
    const walled = h > UPHILL.shows && kind !== LOT_KIND.yard && kind !== LOT_KIND.garden
    let floor = lowest
    if (whole) floor = levelUnder(whole)
    else if (walled) {
      floor = Math.min(
        groundOf((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2),
        lowest + UPHILL.reach / EXAGGERATION,
      )
      const eaves = (Math.max(...grounds) - floor) * EXAGGERATION + UPHILL.shows
      if (h < eaves) {
        const more = Math.min(UPHILL.storeys, Math.ceil((eaves - h) / UPHILL.storey))
        h += more * UPHILL.storey
        floor += Math.max(0, eaves - h) / EXAGGERATION
      }
    }
    fabric.push(
      ...pts.slice(0, 4).flatMap(([x, y]) => [round(x), round(y)]),
      round(h),
      round(floor),
      Math.min(until(site), to),
      kind,
      roof,
      Math.round(tone * 1000) / 1000,
      Math.max(from ?? since(site, whole ? LOT_KIND.house : kind), freeFrom(pts)),
    )
  }

  // Inside the wall: streets, blocks and lots (city.ts), each area by its profile (areas.ts).
  const toRiver = (p: Pt) => Math.min(...m.riverRings.map((r) => distToRing(p, r)))
  const found = excavatedHouses()
  const city = layCity({
    circuit: m.circuit,
    gates: m.course.gates,
    lanes: LANES.map((l) => l.map(([lon, lat]) => projection.forward(lon, lat) as Pt)),
    // The street of the vicus Aescleti lies out by the river, so none in the city grows from it.
    streets: m.streets.filter((l) => l.id !== 'road-vicus-aescleti'),
    pieces: excavatedPieces(),
    forum: forumCore,
    squares: open,
    monuments: [...early.map((mo) => mo.rings[0]), ...aqueductBands, ...wallBands],
    blank: [...aqueductBands, ...wallBands],
    at,
    slopeAt,
    wet: (x, y) => sample(m.water, x, y, -1) < 6,
    profileAt: (p) => profileAt(p, at(p[0], p[1]), () => toRiver(p)),
    houses: found.map((h) => h.at),
    extras: mulberry32(1701),
    rand,
  })
  // A lane goes as far as what it serves (relief.ts `trim`).
  {
    const edges = (l: Pt[]) => l.slice(1).map((q, i) => [l[i], q] as [Pt, Pt])
    const houses = new SegmentGrid(
      city.lots.flatMap((l) => edges([...l.pts, l.pts[0]])),
      20,
    )
    const others = [...city.mains, ...m.streets.map((s) => s.pts as Pt[]), ...m.landings]
    const known = new SegmentGrid(others.flatMap(edges), 20)
    const lanes = new Map<string, Set<number>>()
    const cell = (v: number) => Math.floor(v / 8)
    for (const [i, l] of city.locals.entries())
      for (const [a, b] of edges(l)) {
        const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)
        for (let k = 0; k <= n; k++) {
          const t = n ? k / n : 0
          const key = `${cell(a[0] + (b[0] - a[0]) * t)},${cell(a[1] + (b[1] - a[1]) * t)}`
          lanes.set(key, (lanes.get(key) ?? new Set()).add(i))
        }
      }
    const meets = (p: Pt, i: number) => {
      for (const u of [-1, 0, 1])
        for (const v of [-1, 0, 1])
          for (const j of lanes.get(`${cell(p[0]) + u},${cell(p[1]) + v}`) ?? [])
            if (j !== i && edges(city.locals[j]).some(([a, b]) => segDist(p, a, b) < 6))
              return true
      return known.nearest(p).d < 6
    }
    const cutBack = city.locals.map((l, i) =>
      trim(l, (p) => houses.nearest(p).d < LANE_SERVES_M || meets(p, i)),
    )
    city.locals.splice(0, Infinity, ...cutBack.filter((l) => l.length > 1))
  }
  // Its streets cut level across the slope (relief.ts `bench`), and the houses on them
  // stand on the ground so made; near the wall and its gates, and against a retaining
  // wall, the ground stays as they were built to it.
  {
    const kept = new Uint8Array(hold)
    const lines = [
      ...retaining.map((r) => r.pts.map(([x, y]) => [x, y] as Pt)),
      ring.slice(0, N + 1),
    ]
    for (const l of lines)
      for (let i = 0; i + 1 < l.length; i++) {
        const [a, b] = [l[i], l[i + 1]]
        const [x0, y0, x1, y1] = bounds([a, b], 8)
        for (let y = y0; y <= y1; y += g.texel)
          for (let x = x0; x <= x1; x += g.texel) {
            const k = idx(x, y)
            if (k >= 0 && segDist([x, y], a, b) < 7) kept[k] = HOLD.built
          }
      }
    bench(ground, g, kept, [
      ...city.mains.map((pts) => ({ pts, half: HALF.main })),
      ...city.locals.map((pts) => ({ pts, half: HALF.local[1] })),
      ...m.streets
        .filter((l) => l.pts.some((p) => inCircuit(p[0], p[1])))
        .map((l) => ({ pts: l.pts as Pt[], half: l.road ? HALF.road : HALF.street })),
    ])
    settled()
    // What the walls hold now the earth lies; and where that needs none, it lies free.
    retaining = retained()
    settled()
  }
  // Where the street climbs along a front, its shops' counters would be under it.
  for (const l of city.lots) {
    const [a, b] = l.pts
    const mid = at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    const climb = (Math.max(at(a[0], a[1]), at(b[0], b[1])) - mid) * EXAGGERATION
    if (l.kind === LOT_KIND.flats && climb > UPHILL.shop) l.inner = true
  }
  // A great house stands on one level, its street's, its plot cut into the hill behind and
  // built out over it below.
  const plots = new Map<Pt[], number>()
  for (const l of city.lots) {
    if (!l.whole || plots.has(l.whole)) continue
    const [a, b] = l.whole
    const level = Math.min(
      at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2),
      Math.min(...l.whole.map((q) => at(q[0], q[1]))) + UPHILL.reach / EXAGGERATION,
    )
    plots.set(l.whole, level)
    const [x0, y0, x1, y1] = bounds(l.whole, 0)
    const ring = [...l.whole, l.whole[0]]
    for (let y = y0; y <= y1; y += g.texel)
      for (let x = x0; x <= x1; x += g.texel) {
        const k = idx(x, y)
        const p: Pt = [
          g.x0 + ((k % g.width) + 0.5) * g.texel,
          g.y1 - (Math.floor(k / g.width) + 0.5) * g.texel,
        ]
        if (k >= 0 && !hold[k] && inRing(p, ring)) ground[k] = Math.min(ground[k], level)
      }
  }
  for (const h of found)
    if (!city.sited.get(h.at))
      console.warn(`model: no plot for the excavated house ${h.investigation}`)
  // On the hills loosely built (extent.ts `looseAt`), the year each building comes, or null
  // where its plot stays a garden: the streets and plots are the same either way. The
  // houses along the main streets come first and those behind the frontages last, but for
  // a draw that leaves gardens between houses on every street.
  const settledIn = new Map<number, number | null>()
  /** Stops the build where the city laid out does not have the share its curve asks for. */
  const asAsked = (
    name: string,
    items: { size: number; passing?: boolean }[],
    years: (number | null)[],
    whole: number,
    curve: Curve,
  ) => {
    const off = missedBy(items, years, whole, curve)
    if (off > MISSED_MOST)
      throw new Error(`model: ${name} misses its share by ${Math.round(off * 100)}%`)
  }
  {
    const ground = new Map<string, number>()
    const [x0, y0, x1, y1] = bounds(m.circuit, 0)
    const gone = (p: Pt) => laidOut.some((gr) => inRing(p, gr.ring))
    const texelM2 = 100
    for (let y = y0; y <= y1; y += 10)
      for (let x = x0; x <= x1; x += 10) {
        if (!inCircuit(x, y) || gone([x, y])) continue
        const hill = looseAt([x, y])
        if (hill) ground.set(hill.id, (ground.get(hill.id) ?? 0) + texelM2)
      }
    const majors = new SegmentGrid(
      [...city.mains, ...m.streets.map((s) => s.pts as Pt[])].flatMap((l) =>
        l.slice(1).map((q, i) => [l[i], q] as [Pt, Pt]),
      ),
      40,
    )
    const buildings = new Map<number, typeof city.lots>()
    for (const l of city.lots) {
      if ((l.whole ?? l.pts).some((q) => isOpen(q))) continue
      const parts = buildings.get(l.tone)
      if (parts) parts.push(l)
      else buildings.set(l.tone, [l])
    }
    const byHill = new Map<
      string,
      {
        curve: Curve
        items: { tone: number; size: number; key: number; passing: boolean }[]
      }
    >()
    const middle = (pts: Pt[]): Pt => [
      pts.reduce((t, q) => t + q[0], 0) / pts.length,
      pts.reduce((t, q) => t + q[1], 0) / pts.length,
    ]
    for (const [tone, parts] of buildings) {
      const pts = parts.flatMap((l) => l.whole ?? l.pts)
      const c = middle(pts)
      const hill = looseAt(c)
      if (!hill) continue
      // A house that excavation found stands through the window.
      if (parts[0].whole && [...city.sited.values()].some((q) => q && inRing(c, q)))
        continue
      const behind = parts.every((l) => l.kind === LOT_KIND.back)
      const front = majors.nearest(middle(parts[0].pts.slice(0, 2))).d < 9
      const list = byHill.get(hill.id) ?? { curve: hill.curve, items: [] }
      byHill.set(hill.id, list)
      list.items.push({
        tone,
        size: parts
          .filter((l) => !OPEN_GROUND.has(l.kind))
          .reduce((t, l) => t + lotArea(l.pts), 0),
        key:
          hill.first && Math.hypot(c[0] - hill.first[0], c[1] - hill.first[1]) < 30
            ? -1
            : hash2(tone * 811, tone * 97) + (behind ? 0.45 : 0) - (front ? 0.4 : 0),
        passing: until(pts) < WINDOW[1],
      })
    }
    for (const [id, { curve, items }] of byHill) {
      const years = fillTo(items, ground.get(id)!, curve)
      asAsked(id, items, years, ground.get(id)!, curve)
      items.forEach((b, i) => settledIn.set(b.tone, years[i]))
    }
  }
  /** Whether a generated building stands from before the window to its end's start: a loose hill's may not. */
  const throughout = (l: { tone: number }) => {
    const from = settledIn.get(l.tone)
    return from === undefined || (from !== null && from <= WINDOW[0])
  }
  /** The ground of the plots not built on, or not yet. */
  const gardenPlots = new FootprintGrid(30)
  const plotsOf: Plot[] = []
  // The great houses standing on the loose hills: only beside one is a plot laid out in beds.
  const great = new FootprintGrid(30)
  for (const l of city.lots)
    if (l.whole && settledIn.get(l.tone) !== null) great.add(l.whole.slice(0, 4))
  const middleOf = (q: Pt[]): Pt => [
    q.reduce((t, p) => t + p[0], 0) / q.length,
    q.reduce((t, p) => t + p[1], 0) / q.length,
  ]
  /** The use of the ground at `c`: alike over some `PLOT.alike` metres, so that plots side by side are often one holding. */
  const useAt = (c: Pt, open: boolean) => {
    const cell = (v: number) => Math.floor(v / PLOT.alike)
    const own = hash2(c[0] * 1.7, c[1] * 1.3) < PLOT.own
    return useOf(
      own ? hash2(c[0] * 0.9, c[1] * 1.9) : hash2(cell(c[0]) * 5.3, cell(c[1]) * 7.9),
      open,
    )
  }
  /** Lays a plot out for its use, with its trees. */
  const plant = (ring: Pt[], use: number, tone: number, years: [number, number]) => {
    plotsOf.push(layPlot(ring, use, years, tone, drawnAt))
    const last = (p: Pt) => Math.min(years[1], crownUntil(p))
    const draw = (p: Pt) => hash2(p[0] * 2.1, p[1] * 3.3)
    if (use === USE.orchard)
      for (const p of orchardRows(ring))
        if (draw(p) > 0.12)
          courtyardTrees.push({
            at: p,
            years: [years[0], last(p)],
            kind: draw([p[1], p[0]]) < 0.75 ? TREE.fruit : TREE.olive,
            r: 1.4 + draw(p) * 0.7,
          })
    if (use === USE.vines)
      for (const p of vineRows(ring))
        if (draw(p) > 0.1)
          courtyardTrees.push({
            at: p,
            years,
            kind: TREE.fruit,
            r: 0.5 + draw([p[1], p[0]]) * 0.25,
          })
    const c = middleOf(ring)
    if (use !== USE.orchard && use !== USE.vines && draw(c) < PLOT.tree)
      courtyardTrees.push({ at: c, years: [years[0], last(c)] })
  }
  const gardenOf = (plot: Pt[], tone: number, to?: number) => {
    const open = !!looseAt(plot[0])?.open
    const levels = plot.map((q) => at(q[0], q[1]))
    const fall = Math.max(...levels) - Math.min(...levels)
    const c = middleOf(plot)
    const size = lotArea(plot)
    // Before its houses the open hill has holdings of its own, below.
    const years: [number, number] = [open ? OPEN_HILL_TO + 1 : -100000, to ?? NEVER]
    if (size < PLOT.least || years[0] > years[1]) return
    gardenPlots.add(plot.slice(0, 4))
    if (
      !open &&
      fall < PLOT.level &&
      great.near(c, PLOT.beside) &&
      hash2(c[0], c[1]) < 0.6
    ) {
      lot(plot, 1.5, LOT_KIND.garden, USE.beds, tone, undefined, to)
      courtyardTrees.push({ at: c, years: [-100000, Math.min(crownUntil(c), to ?? NEVER)] })
      return
    }
    plant(plot, fall > PLOT.steep ? USE.rough : useAt(c, false), tone, years)
  }
  // The city is laid out round the Forum proper, then cleared off the Comitium, so
  // the ground kept open there does not reshuffle the streets across the city.
  const gardened = new Set<Pt[]>()
  for (const l of city.lots) {
    const site = l.whole ?? l.pts
    if (site.some((q) => isOpen(q))) continue
    const settles = settledIn.get(l.tone)
    if ((settles === null || (settles ?? -Infinity) > WINDOW[0]) && !gardened.has(site)) {
      gardened.add(site)
      gardenOf(site, l.tone, settles === null ? undefined : settles! - 1)
    }
    if (settles === null) continue
    lot(
      l.pts,
      l.h,
      frontKind(l),
      l.roof,
      l.tone,
      settles !== undefined
        ? Math.max(settles, since(site, l.whole ? LOT_KIND.house : l.kind))
        : // It grew up with the rest of its building.
          l.inner
          ? since(l.pts, l.kind)
          : undefined,
      undefined,
      l.whole,
    )
  }
  // The houses on the ground a rebuilt temple took (`before`), until its works. They are laid
  // once the city stands, so that its streets are the same with or without them.
  const pulledDown: WornLane[] = []
  for (const [n, mo] of monuments.entries()) {
    const d = mo.design
    const before = d?.d.before
    if (!d || !before) continue
    const filled = d.d.phases?.find((ph) => ph.extent)?.from ?? yearsOf(mo.id)[0]
    const on = ([u, v]: Pt): Pt => [
      d.centre[0] + d.axis[1] * u + d.axis[0] * v,
      d.centre[1] - d.axis[0] * u + d.axis[1] * v,
    ]
    const draw = mulberry32(6200 + n)
    const between = ([lo, hi]: Pt) => lo + (hi - lo) * draw()
    const homes: { ring: Pt[]; h: number; roof: number; tone: number }[] = []
    for (const [a, b, depth] of before.rows)
      for (const ring of rowOf(a, b, depth, draw)) {
        const plot = ring.map(on)
        const floors = draw() < 0.3 ? 1 : draw() < 0.7 ? 2 : 3
        const roof = [ROOF.along, ROOF.along, ROOF.across, ROOF.hip][Math.floor(draw() * 4)]
        const home = {
          ring: plot,
          h: storeys(floors) + between([0, 0.5]),
          roof,
          tone: draw(),
        }
        if (!plot.some((q) => lots.near(q, 0.6))) homes.push(home)
      }
    for (const { ring, h, roof, tone } of homes)
      lot(ring, h, LOT_KIND.house, roof, tone, undefined, filled - 1)
    if (before.plots && d.d.size) {
      const { across, along, lane } = before.plots
      const [w, l] = [(d.d.size[0] + lane) / across, (d.d.size[1] + lane) / along]
      const uses = [USE.vegetables, USE.vines, USE.orchard, USE.vegetables]
      for (let i = 0; i < across; i++)
        for (let j = 0; j < along; j++) {
          const [u, v] = [-d.d.size[0] / 2 + i * w, -d.d.size[1] / 2 + j * l]
          const [a, b] = [u + w - lane, v + l - lane]
          const ring = (
            [
              [u, v],
              [a, v],
              [a, b],
              [u, b],
            ] as Pt[]
          ).map(on)
          plant(ring, uses[Math.floor(draw() * uses.length)], draw(), [-100000, filled - 1])
        }
    }
    for (const l of before.lanes)
      pulledDown.push({ pts: l.map(on), years: [-100000, filled - 1], wide: -0.2 })
  }
  // The slope under the Tabularium: its houses until the fire, and no street across it.
  const slopeSite = monuments.find((mo) => mo.id === TABULARIUM_SLOPE.site)
  if (slopeSite?.design) {
    const { centre, axis } = slopeSite.design
    const on = (u: number, v: number): Pt => [
      centre[0] + axis[1] * u + axis[0] * v,
      centre[1] - axis[0] * u + axis[1] * v,
    ]
    const draw = mulberry32(8378)
    const between = ([a, b]: readonly [number, number]) => a + (b - a) * draw()
    for (const { v, u, floors } of TABULARIUM_SLOPE.rows) {
      let left = u[1]
      while (left - u[0] >= TABULARIUM_SLOPE.width[0]) {
        const houses = draw() < 0.5 ? 2 : 3
        for (let k = 0; k < houses; k++) {
          const room = left - u[0]
          if (room < TABULARIUM_SLOPE.width[0]) break
          const drawn = between(TABULARIUM_SLOPE.width)
          // What is left over, too narrow for a house, goes to the last one.
          const last = room - drawn < TABULARIUM_SLOPE.width[0]
          const w = last ? Math.min(room, TABULARIUM_SLOPE.width[1]) : drawn
          const back = v[1] + draw() * 1.2
          lot(
            [on(left, v[0]), on(left - w, v[0]), on(left - w, back), on(left, back)],
            storeys(draw() < 0.5 ? floors[0] : floors[1]) + draw() * 0.4,
            LOT_KIND.house,
            ROOF.along,
            draw(),
            TABULARIUM_SLOPE.from,
            TABULARIUM_SLOPE.to,
          )
          left -= w
        }
        left -= TABULARIUM_SLOPE.stair
      }
    }
    city.mains = city.mains.flatMap((l) => outsideRing(l, slopeSite.rings[0]))
  }
  // A garden's tree stands as long as its house: a monument that takes the house's
  // site takes its garden too.
  for (const q of city.gardens)
    if (!isOpen(q))
      courtyardTrees.push({ at: q, years: [since([q], LOT_KIND.house), crownUntil(q)] })

  // The streets' basins (furniture.ts), on open street inside the wall.
  const lotsAt = new Map<string, Pt[][]>()
  const cellKey = (x: number, y: number) => `${Math.floor(x / 30)},${Math.floor(y / 30)}`
  for (const l of city.lots) {
    const [x0, y0, x1, y1] = bounds(l.pts, 0)
    for (let x = Math.floor(x0 / 30); x <= Math.floor(x1 / 30); x++)
      for (let y = Math.floor(y0 / 30); y <= Math.floor(y1 / 30); y++)
        lotsAt.set(`${x},${y}`, [...(lotsAt.get(`${x},${y}`) ?? []), l.pts])
  }
  const inLot = (p: Pt) => (lotsAt.get(cellKey(p[0], p[1])) ?? []).some((q) => inRing(p, q))
  const wide = [
    ...city.mains.map((pts) => ({ pts, half: HALF.main })),
    ...m.streets
      .filter((l) => !l.road)
      .map(({ pts }) => ({ pts: pts as Pt[], half: HALF.street })),
  ]
  const lanes = [
    ...city.locals,
    ...m.streets.filter((l) => l.road).map((l) => l.pts as Pt[]),
  ]
  const openStreet = (p: Pt) =>
    inCircuit(p[0], p[1]) &&
    !isOpen(p) &&
    !inLot(p) &&
    !monuments.some((mo) => inRing(p, mo.rings[0]))
  const furniture = layFurniture(wide, lanes, openStreet, mulberry32(4127))
  // The crossroads' shrines (shrines.ts), against walls no shop or door opens in.
  const walls = new Map<string, Wall[]>()
  for (const l of city.lots) {
    if (l.kind === LOT_KIND.court || l.kind === LOT_KIND.walk) continue
    if (until(l.whole ?? l.pts) < WINDOW[1] || !throughout(l)) continue
    const shut = frontKind(l) === LOT_KIND.back || l.kind === LOT_KIND.wing
    for (let i = shut ? 0 : 1; i < 4; i++) {
      const [a, b] = [l.pts[i], l.pts[(i + 1) % 4]]
      const k = cellKey((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      walls.set(k, [...(walls.get(k) ?? []), { a, b, h: l.h }])
    }
    // A shop front stops the eye before a wall behind it does.
    if (!shut) {
      const [a, b] = l.pts
      const k = cellKey((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      walls.set(k, [...(walls.get(k) ?? []), { a, b, h: 0, opens: true }])
    }
  }
  const wallsNear = ([x, y]: Pt) =>
    [-30, 0, 30].flatMap((dx) =>
      [-30, 0, 30].flatMap((dy) => walls.get(cellKey(x + dx, y + dy)) ?? []),
    )
  const laidShrines = layShrines(
    wide,
    lanes,
    OLD_SHRINES.map(({ at: q, form }) => ({ at: projection.forward(...q) as Pt, form })),
    // Out of the gates and their courts.
    (p) =>
      openStreet(p) &&
      m.course.gates.every(
        (g) => Math.hypot(g.at[0] - p[0], g.at[1] - p[1]) > GATE_CLEAR_M,
      ),
    wallsNear,
    (p) => at(p[0], p[1]),
    furniture.basins.map((b): Pt => [b[0], b[1]]),
    mulberry32(2657),
  )
  // Those near one with a record of its own give way to it.
  const recorded = monuments.filter((mo) => mo.design?.d.model === 'compitum')
  const shrines = renewed(
    laidShrines.filter((s) =>
      recorded.every(
        ({ design }) =>
          Math.hypot(design!.centre[0] - s[0], design!.centre[1] - s[1]) > COMPITUM_APART_M,
      ),
    ),
    mulberry32(2658),
  )

  // Outside it the suburb (`GROWN`), built on the country's own plots (fields.ts): a
  // built plot has its building at the road end — a row of shops by the gates, a
  // house, a workshop, a farmstead further out — and a walled yard or garden behind
  // it, the rest of the plot left to its crop, so the buildings keep the plots' lines
  // and face the roads. In the Emporium, warehouses round courts on a grid of their
  // own. Each plot is built from the year its share of the zone passes its draw.
  const roadSegs = new Map<string, [Pt, Pt][]>()
  for (const l of m.streets.filter((l) => l.road && !l.earth))
    roadSegs.set(l.id, [
      ...(roadSegs.get(l.id) ?? []),
      ...l.pts.slice(1).map((q, i) => [l.pts[i], q] as [Pt, Pt]),
    ])
  const roadGrids = new Map(
    [...roadSegs].map(([id, segs]) => [id, new SegmentGrid(segs, 40)]),
  )
  const ringOf = (r: [number, number][]) => r.map((c) => projection.forward(...c))
  const areas = GROWN.areas.map((a) => ({ ...a, pts: ringOf(a.ring) }))
  const overRiver = (p: Pt) => m.overRiver.some((r) => inRing(p, r))
  const quarters = QUARTERS.map((q) => ({ ...q, pts: quarterRing(q.ring) }))
  const kept = [...GROWN.open.map(ringOf), ...quarters.map((q) => q.pts)]
  /** Of those, the ground no house is put against the wall on: a suburb's houses may reach it. */
  const keptFoot = [
    ...GROWN.open.map(ringOf),
    ...quarters.filter((q) => !q.roofed).map((q) => q.pts),
  ]
  const gateAt = new Map(m.course.gates.map((gt) => [gt.name, gt.at]))
  const bare = GROWN.bare.flatMap(({ gate, r }) => {
    const at = gateAt.get(gate)
    return at ? [{ at, r }] : []
  })
  const gatePts = m.course.gates.map((gt) => gt.at)
  const toGate = (p: Pt) =>
    Math.min(...gatePts.map((g) => Math.hypot(g[0] - p[0], g[1] - p[1])))
  /** How far from the wall, truly: its grid finds only what is near it. */
  const wallDistAt = (p: Pt) => {
    const d = wallGrid.nearest(p).d
    return d < Infinity ? d : distToRing(p, m.circuit)
  }
  /** Clear of every road, street and earth way by their drawn width and a margin, all along its outline. */
  const clearOfRoads = (ring: Pt[], clear = SUBURB.roadClear) =>
    ring.every((a, k) => {
      const c = ring[(k + 1) % ring.length]
      const L = Math.hypot(c[0] - a[0], c[1] - a[1])
      for (let t = 0; t <= L; t += 2.5) {
        const q: Pt = [
          a[0] + ((c[0] - a[0]) * t) / (L || 1),
          a[1] + ((c[1] - a[1]) * t) / (L || 1),
        ]
        if (streetGrid.nearest(q).d < clear) return false
        if (wayGrid.nearest(q).d < SUBURB.wayClear) return false
      }
      return true
    })
  /** Clear of some lines by a margin, all along its outline, and not across one. */
  const offLines = (lines: SegmentGrid, ring: Pt[], clear: number) =>
    ring.every((a, k) => {
      const c = ring[(k + 1) % ring.length]
      const n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 2))
      return Array.from({ length: n }, (_, i): Pt => [
        a[0] + ((c[0] - a[0]) * i) / n,
        a[1] + ((c[1] - a[1]) * i) / n,
      ]).every((q) => lines.nearest(q).d >= clear)
    })
  /** Clear of the lanes between the fields, all along its outline. */
  const clearOfLanes = (ring: Pt[]) =>
    ring.every((a, k) => {
      const c = ring[(k + 1) % ring.length]
      const n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 2))
      return Array.from({ length: n }, (_, i): Pt => [
        a[0] + ((c[0] - a[0]) * i) / n,
        a[1] + ((c[1] - a[1]) * i) / n,
      ]).every((q) => m.fields.toLane(q) >= SUBURB.lane)
    })
  /** Outside every garden and grove, whenever it was laid out, and off its edge. */
  const clearOfGardens = (ring: Pt[]) =>
    !m.grounds.some((gr) =>
      ring.some((c) => inRing(c, gr.ring) || distToRing(c, gr.ring) < SUBURB.garden),
    )
  const fits = (ring: Pt[]) =>
    ring.every((c) => allowed(c, true)) &&
    clearOfRoads(ring) &&
    !keptBeside.some((k) => overlaps(ring, k)) &&
    !kept.some((k) => ring.some((c) => inRing(c, k)))
  /** A lot's corners, round from the front left, and whether it can stand. */
  const put = (
    ring: Pt[],
    h: number,
    kind: number,
    roof: number,
    from: number,
    tone: number,
    to?: number,
    whole?: Pt[],
  ) => {
    lot(ring, h, kind, roof, tone, from, to, whole)
    const c: Pt = [
      ring.reduce((s, q) => s + q[0], 0) / 4,
      ring.reduce((s, q) => s + q[1], 0) / 4,
    ]
    placed.add(c, Math.hypot(ring[0][0] - ring[2][0], ring[0][1] - ring[2][1]) / 2)
  }
  const emporiumAngle = ((d) =>
    d?.bearing !== undefined
      ? -planeBearing(d.bearing, d.at ?? m.places.get('porticus-aemilia')!.location)
      : 0)(DESIGNS['porticus-aemilia'])

  /** Trees in the gardens behind the quarters' houses, planted after the rest so that they move none. */
  const quarterTrees: typeof courtyardTrees = []
  /** The lanes of the suburbs and the quarter across the river, joined to the roads (network.ts). */
  /** The houses of each suburb, by its quarter, and where its buildings are in `fabric`. */
  const suburbs = new Map<
    string,
    { homes: { ring: Pt[]; years: [number, number] }[]; fabric: [number, number] }
  >()
  /** Those lanes as they are worn, each stretch in its years (network.ts). */
  const worn: WornLane[] = [...pulledDown]
  /** What a lane outside the wall leads to: the roads and streets, and the ways of trodden earth. */
  const leadsTo: Pt[][] = [...m.streets.map((l) => l.pts), ...m.landings]
  /** How hard a metre of ground outside the wall is to lay a lane over: a stream is forded only where it must be. */
  const crossing = (p: Pt) => {
    if (onWall(p) || inCircuit(p[0], p[1]) || insideMonument(p) || isOpen(p))
      return Infinity
    if (monumentGrid.nearest(p).d < 2 || sample(m.water, p[0], p[1], -1) < 6)
      return Infinity
    if (m.grounds.some((gr) => inRing(p, gr.ring))) return Infinity
    return toStream(p) < 6 ? 5 : 1
  }
  /** A lane but for what lies under a known building, whenever it stands. */
  const offKnown = (l: Pt[]) => {
    const runs: Pt[][] = [[]]
    for (const [i, b] of l.entries()) {
      const a = l[Math.max(0, i - 1)]
      const n = i ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3)) : 1
      for (let k = 1; k <= n; k++) {
        const p: Pt = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
        if (!clearing.some((mo) => inside(p, mo))) runs[runs.length - 1].push(p)
        else if (runs[runs.length - 1].length) runs.push([])
      }
    }
    return runs.filter((r) => r.length > 1)
  }
  /** The tracks between the fields where a quarter has grown over them: its oldest lanes. */
  const tracksIn = (ring: Pt[]) => {
    const closed = [...ring, ring[0]]
    const box = bounds(ring, 30) as [number, number, number, number]
    return zeroLines(m.fields.laneSide, box, 6, 8).flatMap((l) => {
      const runs: Pt[][] = [[]]
      for (const p of l)
        if (
          // On past its edge, to where the fields' own are drawn.
          (inRing(p, closed) || distToRing(p, closed) < 26) &&
          crossing(p) < Infinity &&
          streetGrid.nearest(p).d > 1
        )
          runs[runs.length - 1].push(p)
        else if (runs[runs.length - 1].length) runs.push([])
      return runs.filter((r) => r.length > 4)
    })
  }
  /** Builds a suburb out from `from` to the share of its ground its curve asks for (`QUARTERS` `roofed`). */
  const suburb = (
    id: string,
    ring: Pt[],
    from: Pt,
    reach: number,
    curve: Curve,
    buildings: Map<number, typeof city.lots>,
    gardens: Pt[],
    lanes: SegmentGrid,
    scatter: number,
  ) => {
    const closed = [...ring, ring[0]]
    const inGarden = (p: Pt) => m.grounds.some((gr) => inRing(p, gr.ring))
    let ground = 0
    const [x0, y0, x1, y1] = bounds(ring, 0)
    for (let y = y0; y <= y1; y += 10)
      for (let x = x0; x <= x1; x += 10)
        if (inRing([x, y], ring) && !inCircuit(x, y) && !inGarden([x, y])) ground += 100
    const toRoad = (p: Pt) =>
      Math.min(...[...roadGrids.values()].map((g) => g.nearest(p).d))
    const items = [...buildings].flatMap(([tone, parts]) => {
      const sites = [...new Set(parts.map((l) => l.whole ?? l.pts))]
      const corners = sites.flat()
      if (!corners.every((p) => allowed(p, true) && at(p[0], p[1]) > 0)) return []
      if (
        !sites.every(
          (site) =>
            clearOfRoads(site, SUBURB.kerb) &&
            offLines(lanes, site, SUBURB.path) &&
            clearOfGardens(site) &&
            !keptBeside.some((k) => overlaps(site, k)),
        )
      )
        return []
      const wedge = parts.some(({ pts: [a, b, c, d] }) => {
        const long = (p: Pt, q: Pt) => Math.hypot(q[0] - p[0], q[1] - p[1])
        const least = (p: number, q: number) => Math.min(p, q) / (Math.max(p, q) || 1)
        return (
          least(long(a, b), long(c, d)) < SCATTER.tapers ||
          least(long(b, c), long(d, a)) < SCATTER.tapers
        )
      })
      if (wedge) return []
      const c = middleOf(corners)
      const roll = hash2(tone * 977, tone * 313)
      const tombs = toRoad(c) < SCATTER.verge && roll < SCATTER.tombs
      const frayed = distToRing(c, closed) < QUARTER_EDGE.thin && roll < QUARTER_EDGE.share
      const near = Math.hypot(c[0] - from[0], c[1] - from[1]) / reach
      return tombs
        ? []
        : [
            {
              tone,
              parts,
              sites,
              c,
              frayed,
              size: parts
                .filter((l) => !OPEN_GROUND.has(l.kind))
                .reduce((t, l) => t + lotArea(l.pts), 0),
              key:
                near * (1 - scatter) +
                hash2(tone * 811, tone * 97) * scatter +
                (frayed ? 1 : 0),
              passing: until(corners) < WINDOW[1],
            },
          ]
    })
    const years = fillTo(items, ground, curve)
    asAsked(id, items, years, ground, curve)
    const houses: { c: Pt; from: number; sites: Pt[][]; to: number }[] = []
    // The ground no house stands on yet is worked (holdings.ts, below).
    items.forEach(({ tone, parts, sites, c }, i) => {
      const year = years[i]
      if (year === null) return
      houses.push({ c, from: year, sites, to: until(sites.flat()) })
      for (const l of parts) {
        // No large building has a flat roof: tiled, as the rest are.
        const terrace = l.roof === ROOF.flat && !OPEN_GROUND.has(l.kind)
        const roof = terrace && lotArea(l.pts) > TERRACE_M2 ? ROOF.along : l.roof
        put(l.pts, l.h, frontKind(l), roof, year, tone, undefined, l.whole)
      }
    })
    for (const p of gardens) {
      const first = Math.min(
        ...houses
          .filter((h) => Math.hypot(h.c[0] - p[0], h.c[1] - p[1]) < SCATTER.tree)
          .map((h) => h.from),
      )
      if (first < Infinity && allowed(p, true) && !inGarden(p))
        quarterTrees.push({ at: p, years: [first, crownUntil(p)] })
    }
    const room = items.reduce((t, b) => t + b.size, 0) / ground
    console.log(
      `model: ${id}, ${houses.length} of ${items.length} buildings on ${Math.round(ground / 1e4)} ha, room for ${Math.round(room * 100)}%`,
    )
    return houses.flatMap(({ sites, from, to }) =>
      sites.map((ring) => ({ ring, years: [from, to] as [number, number] })),
    )
  }
  for (const { from, wide, pts } of WAYS)
    worn.push({
      pts: pts.map((q) => projection.forward(...q)),
      years: [from, 100000],
      wide,
    })
  for (const [n, row] of HOUSE_ROWS.entries()) {
    const rnd = mulberry32(8800 + n)
    const [a, b] = row.line.map((q) => projection.forward(...q) as Pt)
    const L = Math.hypot(b[0] - a[0], b[1] - a[1])
    const along: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
    const back: Pt = [-along[1], along[0]]
    const between = ([lo, hi]: [number, number]) => lo + (hi - lo) * rnd()
    let stand = 0
    for (let s = 0; ;) {
      const w = between(row.front)
      if (s + w > L) break
      const deep = between(row.depth)
      const on = (t: number, d: number): Pt => [
        a[0] + along[0] * t + back[0] * d,
        a[1] + along[1] * t + back[1] * d,
      ]
      const ring = [on(s, 0), on(s + w, 0), on(s + w, deep), on(s, deep)]
      s += w
      if (!ring.every((p) => allowed(p, !row.market, row.market))) continue
      const low = rnd() < 0.55 ? 6.4 + rnd() : 3.6 + rnd() * 0.6
      const h = row.market && rnd() < 0.4 ? 9.4 + rnd() : low
      put(ring, h, LOT_KIND.flats, ROOF.along, row.from, rnd())
      stand++
    }
    console.log(`model: house row ${n + 1}, ${stand} houses`)
  }
  // The quarters on open ground, laid out as the city is, each from a seed of its own so
  // the city's streets do not depend on them.
  const crowded: Pick<PathsInput, 'houses' | 'lanes'>[] = []
  for (const [n, q] of quarters.entries()) {
    const rnd = mulberry32(4100 + n)
    const from = projection.forward(...q.from)
    const tracks = q.roofed ? tracksIn(q.pts) : []
    const laid = layCity({
      circuit: q.pts,
      gates: [],
      streets: m.streets,
      pieces: [],
      // The tracks between the fields run on through a suburb, which grew along them.
      lanes: [...tracks, ...(q.lanes ?? []).map(ringOf)],
      forum: [from],
      squares: [],
      monuments: [...early.map((mo) => mo.rings[0]), ...aqueductBands, ...wallBands],
      blank: [...aqueductBands, ...wallBands],
      at,
      slopeAt,
      sharpest: q.green ? SUBURB.sharpest : q.askew ? ASKEW.sharpest : undefined,
      askew: q.askew ? ASKEW : undefined,
      wet: (x, y) => sample(m.water, x, y, -1) < 6,
      profileAt: () => q.profile ?? OUTSIDE,
      rand: rnd,
    })
    const away = (p: Pt) => Math.hypot(p[0] - from[0], p[1] - from[1])
    const reach = Math.max(...q.pts.map(away))
    const closed = [...q.pts, q.pts[0]]
    let stand = 0
    // A building's parts, its wings and lean-tos and a house's rooms, share a tone: it
    // stands whole or not at all.
    const buildings = new Map<number, typeof laid.lots>()
    for (const l of laid.lots) buildings.set(l.tone, [...(buildings.get(l.tone) ?? []), l])
    // Its lanes, joined to the roads round it, and worn from its houses to them.
    const leaves = (p: Pt) => distToRing(p, closed) < 10 || !inRing(p, closed)
    const edges = tracks.flatMap((l) => [l[0], l[l.length - 1]]).filter(leaves)
    // A way made to join them goes round the houses where it can.
    const built = new BoxGrid(laid.lots.map((l) => l.pts))
    const lanes = joined(
      [...laid.mains, ...laid.locals].flatMap(offKnown),
      [...leadsTo, ...edges.map((p): Pt[] => [p, p])],
      q.green ? crossing : (p) => crossing(p) * (built.has(p) ? THROUGH_HOUSES : 1),
    )
    const ways = segmentsOf(lanes, 40)
    const wear = (houses: { ring: Pt[]; years: [number, number] }[]) => {
      // Between hedged plots people keep to the lanes. Elsewhere they take the shortest way,
      // found once all the quarters' houses stand, since it goes round them (paths.ts).
      if (!q.green) return void crowded.push({ houses, lanes })
      worn.push(
        ...wornLanes(lanes, leadsTo, houses, {
          lines: tracks,
          always: [-100000, 100000],
          leaves,
        }),
      )
    }
    if (q.roofed) {
      const start = fabric.length
      const homes = suburb(
        q.id,
        q.pts,
        from,
        reach,
        q.roofed,
        buildings,
        laid.gardens,
        ways,
        q.draw ?? SCATTER.draw,
      )
      wear(homes)
      suburbs.set(q.id, { homes, fabric: [start, fabric.length] })
      continue
    }
    const homes: { ring: Pt[]; years: [number, number] }[] = []
    for (const [tone, parts] of buildings) {
      const corners = parts.flatMap((l) => l.pts)
      if (!corners.every((p) => allowed(p, true))) continue
      if (!parts.every((l) => offLines(ways, l.pts, SUBURB.path))) continue
      const c = corners.reduce(
        (s, p) => [s[0] + p[0] / corners.length, s[1] + p[1] / corners.length],
        [0, 0],
      ) as Pt
      const roll = hash2(tone * 977, tone * 313)
      const thin = q.thin ?? QUARTER_EDGE.thin
      if (distToRing(c, closed) < thin && roll < QUARTER_EDGE.share) continue
      const year = builtFrom(
        q.curve,
        Math.min(0.999, (away(c) / reach) * 0.85 + roll * 0.15),
      )
      if (year === null) continue
      for (const l of parts) {
        // Across the river no large building has a flat roof: tiled, as the rest are.
        const terrace = q.green && l.roof === ROOF.flat && !OPEN_GROUND.has(l.kind)
        const roof = terrace && Math.abs(ringArea(l.pts)) > TERRACE_M2 ? ROOF.along : l.roof
        put(l.pts, l.h, frontKind(l), roof, year, tone, q.to, l.whole)
      }
      const to = Math.min(q.to ?? Infinity, until(corners))
      homes.push(
        ...parts.map((l) => ({ ring: l.pts, years: [year, to] as [number, number] })),
      )
      stand++
    }
    wear(homes)
    // A tree comes with the houses round it.
    if (q.profile?.gardens)
      for (const p of laid.gardens) {
        const year = builtFrom(q.curve, Math.min(0.999, (away(p) / reach) * 0.85 + 0.15))
        if (year !== null && allowed(p, true))
          quarterTrees.push({
            at: p,
            years: [year, Math.min(crownUntil(p), q.to ?? Infinity)],
          })
      }
    console.log(`model: ${q.id}, ${stand} buildings along ${laid.locals.length} lanes`)
  }

  // The crowded quarters' paths, round whatever stands on the ground in any year.
  const standing = Array.from({ length: fabric.length / FABRIC_STRIDE }, (_, k) =>
    [0, 1, 2, 3].map((c): Pt => {
      const at = k * FABRIC_STRIDE + 2 * c
      return [fabric[at], fabric[at + 1]]
    }),
  )
  for (const { houses, lanes } of crowded) {
    const [x0, y0, x1, y1] = bounds([...lanes.flat(), ...houses.flatMap((h) => h.ring)], 70)
    const walls = standing.filter((r) =>
      r.some(([x, y]) => x > x0 && y > y0 && x < x1 && y < y1),
    )
    worn.push(...pathsFrom({ houses, lanes, walls, roads: leadsTo, ground: crossing }))
  }

  // The ways worn across the cattle market, from its middle.
  const market = m.places.get('forum-boarium')
  if (market) {
    const [x, y] = projection.forward(...market.location)
    for (const { pts, wide } of MARKET_WAYS)
      worn.push({
        pts: pts.map(([e, n]): Pt => [x + e, y + n]),
        years: [-100000, 100000],
        wide,
      })
  }

  // Which zone a plot's front is in, and its curve: an area, a road's stretch, or the
  // foot of the wall by a gate.
  const zoneOf = (p: Pt, iv: number) => {
    if (inCircuit(p[0], p[1])) return null
    if (kept.some((r) => inRing(p, r))) return null
    if (bare.some((b) => Math.hypot(b.at[0] - p[0], b.at[1] - p[1]) < b.r)) return null
    if (areas.some((a) => inRing(p, a.pts) && !overRiver(p))) return null
    if (iv > 0) return null
    let best: { id: string; d: number } | null = null
    for (const [id, grid] of roadGrids) {
      const d = grid.nearest(p).d
      if (d < SUBURB.road + 10 && (!best || d < best.d)) best = { id, d }
    }
    const fromWall = wallDistAt(p)
    if (best) {
      const stretches = GROWN.roads[best.id] ?? [
        [SUBURB.reach, [[-132, SUBURB.density[0]]]],
      ]
      const st = stretches.find(([out]) => fromWall < out)
      const shops = GROWN.shops[best.id] ?? SUBURB.shops
      return st
        ? {
            curve: st[1],
            fromWall,
            shops,
            tiled: ACROSS_RIVER.has(best.id),
          }
        : null
    }
    return null
  }

  /** The yards, floors, stacks and tracks of the farms, for the engine to draw. */
  const farms: Record<string, unknown>[] = []
  const flat = ([x, y]: Pt): Pt => [round(x), round(y)]

  /** A draw alike over `span` metres of ground, so that neighbours share it. */
  const alongRoad = (p: Pt, span: number) =>
    hash2(Math.floor(p[0] / span) * 3.7 + 11, Math.floor(p[1] / span) * 5.3 - 7)
  /** How many of each kind of building stand along the roads, of those there was a turn for. */
  const roadside = new Map<string, { stand: number; tried: number }>()
  const seenPlot = new Set<string>()
  const [ux0, uy0, ux1, uy1] = bounds(
    m.circuit,
    Math.max(
      SUBURB.reach,
      ...Object.values(GROWN.roads).flatMap((r) => r.map(([o]) => o)),
    ) + 40,
  )
  for (let y = uy0; y < uy1; y += 6)
    for (let x = ux0; x < ux1; x += 6) {
      if (inCircuit(x, y)) continue
      const P = m.fields.plotAt([x, y])
      if (seenPlot.has(P.key)) continue
      seenPlot.add(P.key)
      // The plot's frame: `a` along the road from its left edge, `b` back from the road.
      const U0 = P.iu * P.w - P.off
      // The part of its frontage being built on: from `left0`, `W` wide.
      let [left0, W] = [0, P.w]
      const toWorld = (a: number, b: number): Pt => [
        P.foot[0] + P.dir[0] * (U0 + left0 + a) + P.n[0] * P.s * b,
        P.foot[1] + P.dir[1] * (U0 + left0 + a) + P.n[1] * P.s * b,
      ]
      // Counter-clockwise from its front left, whichever side of the road the plot is on.
      const box = (a0: number, a1: number, b0: number, b1: number): Pt[] => {
        const [l, r] = P.s < 0 ? [a1, a0] : [a0, a1]
        return [toWorld(l, b0), toWorld(r, b0), toWorld(r, b1), toWorld(l, b1)]
      }
      const front0 = P.iv * P.d
      const zone = zoneOf(toWorld(P.w / 2, front0 + SUBURB.roadClear + 4), P.iv)
      if (!zone) continue
      const draw = hash2(P.foot[0] + P.iu * 7.3 + P.iv * 1.9, P.foot[1] + P.iu * 3.1)
      // The shares are of tries about 10 m apart along the road; a plot's frontage is
      // about two of them, so it is built if either would be.
      const plotCurve = zone.curve.map(
        ([yr, sh]) => [yr, 1 - (1 - sh) ** 2] as [number, number],
      )
      const from = builtFrom(plotCurve, draw)
      if (from === null) continue
      // Neighbours along a road are often of a kind, so shops stand in rows.
      const pick = alongRoad(toWorld(P.w / 2, front0), SUBURB.alike)
      const inPlot = (ring: Pt[]) => ring.every((c) => m.fields.plotAt(c).key === P.key)
      // Its front: on the road's row, clear of the road; deeper rows, off their front.
      const b0 = P.iv === 0 ? SUBURB.roadClear + 0.5 : front0 + 2
      const bMax = front0 + P.d - 1
      const nearGate = toGate(toWorld(W / 2, b0)) < zone.shops
      const type =
        nearGate && P.iv === 0
          ? pick < 0.6
            ? 'row'
            : 'house'
          : zone.fromWall > 650
            ? pick < 0.45
              ? 'farm'
              : pick < 0.8
                ? 'house'
                : 'workshop'
            : pick < 0.62
              ? 'house'
              : 'workshop'
      const tally = roadside.get(type) ?? { stand: 0, tried: 0 }
      roadside.set(type, tally)
      tally.tried++
      const build = () => {
        const r = mulberry32(Math.floor(draw * 1e9))
        const tone = r()
        const parts: [Pt[], number, number, number][] = []
        let yardOf: { ring: Pt[]; walls: { pts: Pt[]; h: number }[] } | undefined
        /** The worked ground behind the buildings, and its use. */
        let behind: { ring: Pt[]; use: number } | undefined
        /** The same ground with its front away from the road: a yard entered from the house. */
        const back = (ring: Pt[]) => [...ring.slice(2), ...ring.slice(0, 2)]
        /** Ground from `b` back is worked: beds round paths by a few houses, food by most. */
        const work = (b: number, formal: boolean) => {
          const deep = Math.min(bMax, b + 12 + r() * 14)
          if (deep - b < 6) return
          const ring = box(0.6, W - 0.6, b, deep)
          behind = { ring, use: formal ? USE.beds : useAt(middleOf(ring), false) }
        }
        const goods = [USE.timber, USE.jars, USE.stone][Math.floor(r() * 3)]
        if (type === 'row') {
          // Shops two rooms deep across the plot's whole frontage, so neighbours make a row;
          // some rows under a portico, some shops with a room over them, some with a yard behind.
          const under =
            alongRoad(toWorld(W / 2, front0 + 3), SUBURB.alike) < SUBURB.porticoes
              ? HORREA.portico
              : 0
          const f = b0 + under
          const depth = 8.5 + r() * 3
          const h = r() < 0.45 ? 6.7 + r() * 0.5 : 4.3 + r() * 0.5
          parts.push([box(0.2, W - 0.2, f, f + depth), h, LOT_KIND.flats, ROOF.along])
          if (under)
            parts.push([back(box(0.2, W - 0.2, b0, f)), 3, LOT_KIND.walk, OPEN_BEHIND])
          const yd = 7 + r() * 6
          if (r() < 0.55 && f + depth + yd < bMax) {
            parts.push([
              back(box(0.4, W - 0.4, f + depth, f + depth + yd)),
              1.9,
              LOT_KIND.yard,
              goods,
            ])
            work(f + depth + yd + 0.5, false)
          } else work(f + depth + 0.3, false)
        } else if (type === 'house') {
          // A range along the road and a wing or two behind it round a small court, then the
          // house's ground: the plan of a modest house with no atrium, all under tiles.
          const full = r() < 0.6
          const bw = full ? W - 0.6 : Math.max(8, W * (0.6 + r() * 0.25))
          const a0 = full ? 0.3 : 0.6 + r() * Math.max(0, W - 1.2 - bw)
          const depth = 7 + r() * 2.5
          const h = r() < 0.4 ? 6.5 + r() * 0.7 : 4.1 + r() * 0.8
          parts.push([box(a0, a0 + bw, b0, b0 + depth), h, LOT_KIND.suburb, ROOF.along])
          const wd = 6 + r() * 5
          const ww = 3.6 + r() * 1.4
          const sides = bw > 13 && r() < 0.45 ? [0, 1] : [r() < 0.5 ? 0 : 1]
          const low = Math.min(h - 0.5, 3.7 + r() * 0.5)
          const [m0, m1] = [b0 + depth, b0 + depth + wd]
          for (const side of sides) {
            // Its high side out, its eaves over the court.
            const [w0, w1] = side ? [a0 + bw - ww, a0 + bw] : [a0, a0 + ww]
            parts.push([box(w0, w1, m0, m1), low, LOT_KIND.suburb, ROOF.across])
          }
          const c0 = a0 + (sides.includes(0) ? ww : 0)
          const c1 = a0 + bw - (sides.includes(1) ? ww : 0)
          if (c1 - c0 > 3 && m1 < bMax)
            parts.push([back(box(c0, c1, m0, m1)), 2, LOT_KIND.yard, ROOF.flat])
          work(m1 + 0.4, bw > 13 && r() < 0.2)
        } else if (type === 'workshop') {
          // A shed along one side of a walled yard with its stock in it, a room or two at the gate.
          const bw = 5 + r() * 2.5
          const left = r() < 0.5
          const [a0, a1] = left ? [0.5, 0.5 + bw] : [W - 0.5 - bw, W - 0.5]
          const depth = Math.min(bMax - b0, 13 + r() * 8)
          const front = 5 + r() * 2
          parts.push([
            box(a0, a1, b0 + front, b0 + depth),
            3.8 + r() * 0.6,
            LOT_KIND.suburb,
            ROOF.across,
          ])
          parts.push([
            box(a0, a1, b0, b0 + front),
            r() < 0.4 ? 6.4 : 4.6,
            LOT_KIND.suburb,
            ROOF.along,
          ])
          const [ya0, ya1] = left ? [a1, W - 0.5] : [0.5, a0]
          if (ya1 - ya0 > 4)
            parts.push([box(ya0, ya1, b0, b0 + depth), 1.9, LOT_KIND.yard, goods])
          work(b0 + depth + 0.5, false)
        } else {
          // A farm with its yard to the road, square to the plot, set back.
          const farm = layFarm('yard', r, [W - 2, 17])
          const fb = b0 + 4 + r() * 6
          const fa = (W - farm.w) / 2
          for (const g of farm.ranges)
            parts.push([
              rangeCorners(g).map(([u, v]) =>
                toWorld(P.s < 0 ? W - fa - u : fa + u, fb + v),
              ),
              g.h,
              g.kind,
              g.roof,
            ])
          const [y0, y1, z0, z1] = farm.yard!
          yardOf = {
            ring: [
              [y0, z0],
              [y1, z0],
              [y1, z1],
              [y0, z1],
            ].map(([u, v]) => toWorld(P.s < 0 ? W - fa - u : fa + u, fb + v)),
            walls: farm.walls.map(([p, q, h]) => ({
              pts: [p, q].map(([u, v]) => toWorld(P.s < 0 ? W - fa - u : fa + u, fb + v)),
              h,
            })),
          }
        }
        // The buildings first: if they cannot stand, nothing does; a yard that cannot, goes.
        const buildings = parts.filter((q) => !OPEN_GROUND.has(q[2]))
        // The plots do not overlap, so only the plot, the ground, the roads and the lanes decide.
        const ok = (ring: Pt[]) => inPlot(ring) && fits(ring) && clearOfLanes(ring)
        if (!buildings.length || !buildings.every(([ring]) => ok(ring))) return false
        // Nor does a house stand round ground that is kept, its wings either side of it.
        const outline = hull(buildings.flatMap(([ring]) => ring))
        if (keptBeside.some((k) => overlaps(outline, k))) return false
        // The house and its yard stand on one level, so no slope comes up through its garden.
        const stands = parts.filter(([ring, , kind]) => !OPEN_GROUND.has(kind) || ok(ring))
        const whole = stands.flatMap(([ring]) => ring)
        const levels = whole.map((c) => at(c[0], c[1]))
        if (Math.max(...levels) - Math.min(...levels) > SUBURB.fall) return false
        tally.stand++
        for (const [ring, h, kind, roof] of stands)
          put(ring, h, kind, roof, from, tone, undefined, whole)
        if (behind && ok(behind.ring)) {
          const last = until(whole)
          if (last > from) plant(behind.ring, behind.use, tone, [from, last])
        }
        if (yardOf)
          farms.push({
            from,
            to: until(whole),
            base: round(Math.max(...levels)),
            tone: round(tone, 1000),
            floors: [yardOf.ring.map(flat)],
            walls: yardOf.walls.map(({ pts: [p, q], h }) => [...flat(p), ...flat(q), h]),
          })
        return true
      }
      // A bent road or a lane cuts a corner off some plots: there it takes part of the front.
      for (const [from0, to0] of SUBURB.fronts) {
        ;[left0, W] = [P.w * from0, P.w * (to0 - from0)]
        if (W >= SUBURB.least && build()) break
      }
    }

  console.log(
    `model: along the roads, ${[...roadside].map(([k, t]) => `${t.stand} of ${t.tried} ${k}`).join(', ')}`,
  )

  // The Emporium (DESIGN.md §7.7): a grid of blocks square to the Porticus Aemilia, a
  // street between each, a block one cell or two, each built as one of the kinds of
  // building a river port's warehouse quarter had — on the Marble Plan and at Ostia:
  // storerooms round a court, one or two (the Horrea Galbana has three); a long range
  // of storerooms on the street; two ranges back to back along a corridor; an open
  // yard for timber or stone, walled, with a shed ("inter lignarios", the timber
  // merchants' quarter by the Porta Trigemina, Livy 35.41.10); and a merchant's house
  // with shops on the street. Which, and how big, is generated.
  const gateways: { at: Pt; along: Pt; base: number; years: [number, number] }[] = []
  const portLanes: Pt[][] = []
  const emporium = areas.find((a) => a.id === 'emporium')
  if (emporium) {
    const [ex, ey] = [
      emporium.pts.reduce((s, q) => s + q[0], 0) / emporium.pts.length,
      emporium.pts.reduce((s, q) => s + q[1], 0) / emporium.pts.length,
    ]
    const { cell, deep, street: gap, trim, least, terrace } = HORREA
    // Its two grids: the Porticus Aemilia's, and the Horrea Galbana's, laid from its sides.
    const turned = HORREA.turned.map(([lon, lat]) => projection.forward(lon, lat) as Pt)
    turned.push(turned[0])
    const galbana = monuments.find((mo) => mo.id === 'horrea-galbana')?.design
    const lines = [{ from: [ex, ey] as Pt, angle: emporiumAngle, seed: 0, on: false }]
    if (galbana) {
      const angle = -Math.atan2(galbana.axis[0], galbana.axis[1])
      const [c, s] = [Math.cos(angle), Math.sin(angle)]
      const [u, v] = [
        galbana.size[0] / 2 + gap + cell / 2,
        galbana.size[1] / 2 + gap + deep / 2,
      ]
      const [x, y] = galbana.centre
      lines.push({
        from: [x + c * u - s * v, y + s * u + c * v],
        angle,
        seed: 5e5,
        on: true,
      })
    }
    const planned = new FootprintGrid(30)
    /** The one level a block's ground is made, or null where it falls too far. */
    const terraced = ([a, b, , d]: Pt[]) => {
      let [lo, hi] = [Infinity, -Infinity]
      for (let u = 0; u <= 1; u += 0.125)
        for (let v = 0; v <= 1; v += 0.125) {
          const z = at(
            a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v,
            a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v,
          )
          lo = Math.min(lo, z)
          hi = Math.max(hi, z)
        }
      return hi - lo > terrace.fall ? null : Math.min(hi, lo + terrace.up)
    }
    /** The blocks with room to stand, each with its roofs, before the years are given out. */
    const blocks: {
      key: number
      size: number
      tone: number
      parts: [Pt[], number, number, number][]
      /** Its whole ground, one level; and whether it has a gateway on the street. */
      whole: Pt[]
      gate: boolean
    }[] = []
    const reach = Math.max(...emporium.pts.map((q) => Math.hypot(q[0] - ex, q[1] - ey)))
    /** Whether a block's ground is free of the houses outside the grid: no part of it may lie over one. */
    const unbuilt = (ring: Pt[]) => {
      const [a, b, , d] = ring
      for (let u = 0; u <= 1; u += 0.125)
        for (let v = 0; v <= 1; v += 0.125) {
          const p: Pt = [
            a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v,
            a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v,
          ]
          if (lots.near(p, 1) || planned.near(p, gap - 2)) return false
        }
      return true
    }
    for (const {
      from: [ox, oy],
      angle,
      seed,
      on,
    } of lines) {
      const [ca, sa] = [Math.cos(angle), Math.sin(angle)]
      const taken = new Set<string>()
      for (let j = -16; j <= 16; j++)
        for (let i = -24; i <= 24; i++) {
          if (taken.has(`${i},${j}`)) continue
          const r = mulberry32(i * 1000 + j * 7 + 99 + seed)
          // Some blocks take the next cell along too.
          const span = r() < 0.35 && !taken.has(`${i + 1},${j}`) ? 2 : 1
          const w = cell * span + gap * (span - 1)
          const d = deep
          const [u, v] = [i * (cell + gap) + (w - cell) / 2, j * (deep + gap)]
          const c: Pt = [ox + ca * u - sa * v, oy + sa * u + ca * v]
          if (!inRing(c, emporium.pts) || overRiver(c)) continue
          if (lines.length > 1 && inRing(c, turned) !== on) continue
          const at = (a: number, b: number): Pt => [
            c[0] + ca * a - sa * b,
            c[1] + sa * a + ca * b,
          ]
          // A box in the block's frame: `a` along the street, `b` across, from its middle. Its
          // front is its side to the street before it, or as `facing` turns it: a quarter turn
          // at a time, towards the right, the back and the left.
          const box = (
            a0: number,
            a1: number,
            b0: number,
            b1: number,
            facing = 0,
          ): Pt[] => {
            const q = [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)]
            return [...q.slice(facing), ...q.slice(0, facing)]
          }
          const [RIGHT, BACK, LEFT] = [1, 2, 3]
          // The largest it can be here, cut back on the sides where something stands or runs.
          const cuts = trim
            .flatMap((a0) =>
              trim.flatMap((a1) =>
                trim.flatMap((b0) => trim.map((b1) => [a0, a1, b0, b1])),
              ),
            )
            .map((q) => [q, (w - q[0] - q[1]) * (d - q[2] - q[3])] as [number[], number])
            .filter(([q]) => w - q[0] - q[1] >= least && d - q[2] - q[3] >= least)
            .sort((p, q) => q[1] - p[1])
          const cut = cuts.find(([[a0, a1, b0, b1]]) => {
            const ring = box(-w / 2 + a0, w / 2 - a1, -d / 2 + b0, d / 2 - b1)
            return fits(ring) && terraced(ring) !== null && unbuilt(ring)
          })?.[0]
          if (!cut) continue
          // Its middle, moved as it was cut back, and its own small set-back from the street.
          const [du, dv] = [(cut[0] - cut[1]) / 2, (cut[2] - cut[3]) / 2]
          c[0] += ca * du - sa * dv
          c[1] += sa * du + ca * dv
          const [sw, sd] = [w - cut[0] - cut[1] - r() * 1.5, d - cut[2] - cut[3] - r() * 2]
          for (let k = 0; k < span; k++) taken.add(`${i + k},${j}`)
          const tone = r()
          const storeys = r() < 0.4 ? 2 : 1
          const h = storeys === 2 ? 7.5 + r() * 1.5 : 4.8 + r() * 1.2
          const rd = Math.min(6 + r() * 3, sw * 0.36, sd * 0.36)
          const [A, B] = [sw / 2, sd / 2]
          const parts: [Pt[], number, number, number][] = []
          const add = (ring: Pt[], hh: number, kind: number, roof: number) =>
            parts.push([ring, hh, kind, roof])
          // Built outward from the wharf and its great hall, unevenly.
          const from = Math.hypot(c[0] - ex, c[1] - ey) / reach
          const block = {
            key: from * 0.6 + hash2(i * 13.1 + 5, j * 7.7 - 3) * 0.4,
            size: 0,
            tone,
            parts,
            whole: box(-A, A, -B, B),
            gate: false,
          }
          blocks.push(block)
          planned.add(block.whole)
          plots.set(block.whole, terraced(block.whole)!)
          const pick = r()
          /** What a yard is for: timber most of all near the Porta Trigemina (Livy 35.41.10). */
          const store = [USE.timber, USE.jars, USE.stone][Math.floor(r() * 3)]
          /** A court from `a0` to `a1`, and the porticoes round it where there is room. */
          const court = (a0: number, a1: number) => {
            const [b0, b1] = [-B + rd, B - rd]
            add(box(a0, a1, b0, b1), 0, LOT_KIND.yard, USE.court)
            if (Math.min(a1 - a0, b1 - b0) < HORREA.portico * 2 + 5) return
            const t = HORREA.portico
            const high = Math.min(3.1, h - 1.4)
            const outer = [at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)]
            const inner = [
              at(a0 + t, b0 + t),
              at(a1 - t, b0 + t),
              at(a1 - t, b1 - t),
              at(a0 + t, b1 - t),
            ]
            for (let k = 0; k < 4; k++) {
              const l = (k + 1) % 4
              add(
                [outer[k], outer[l], inner[l], inner[k]],
                high,
                LOT_KIND.walk,
                OPEN_BEHIND,
              )
            }
          }
          if (pick < 0.52) {
            // Storerooms round a court, or two courts with a range between them, each room's
            // door on the court, and one gateway to the street.
            block.gate = true
            const low = h - 0.25
            add(box(-A, A, -B, -B + rd, BACK), h, LOT_KIND.warehouse, ROOF.hip)
            add(box(-A, A, B - rd, B), h, LOT_KIND.warehouse, ROOF.hip)
            add(
              box(-A, -A + rd, -B + rd, B - rd, RIGHT),
              low,
              LOT_KIND.warehouse,
              ROOF.along,
            )
            add(box(A - rd, A, -B + rd, B - rd, LEFT), low, LOT_KIND.warehouse, ROOF.along)
            if (sw > 40) {
              add(
                box(-rd / 2, rd / 2, -B + rd, B - rd, RIGHT),
                low,
                LOT_KIND.warehouse,
                ROOF.along,
              )
              court(-A + rd, -rd / 2)
              court(rd / 2, A - rd)
            } else court(-A + rd, A - rd)
          } else if (pick < 0.74) {
            // Two ranges back to back along a corridor open to the sky, the doors on it.
            const cw = 3 + r() * 2
            add(box(-A, A, -B, -cw / 2, BACK), h, LOT_KIND.warehouse, ROOF.hip)
            add(box(-A, A, cw / 2, B), h, LOT_KIND.warehouse, ROOF.hip)
            add(box(-A, A, -cw / 2, cw / 2), 0, LOT_KIND.yard, ROOF.flat)
          } else if (pick < 0.87) {
            // A long range of storerooms along the street, opening on its yard behind.
            const dd = Math.min(sd - 6, 8 + r() * 4)
            add(box(-A, A, -B, -B + dd, BACK), h, LOT_KIND.warehouse, ROOF.hip)
            add(box(-A + 0.6, A - 0.6, -B + dd, B, BACK), 1.9, LOT_KIND.yard, store)
          } else if (pick < 0.94) {
            // An open yard, walled, a shed along one side and a lodge at its gate.
            const side = r() < 0.5 ? -1 : 1
            add(
              box(-A, A, -B, B),
              2.2,
              LOT_KIND.yard,
              store === USE.jars ? USE.timber : store,
            )
            const sh = 5 + r() * 2
            add(
              box(
                -A + 1,
                A - 1,
                side < 0 ? -B + 1 : B - 1 - sh,
                side < 0 ? -B + 1 + sh : B - 1,
                side < 0 ? BACK : 0,
              ),
              4 + r(),
              LOT_KIND.warehouse,
              ROOF.lean,
            )
            const lw = 5 + r() * 3
            add(box(-A + 1, -A + 1 + lw, -sh / 2, sh / 2), 4.5, LOT_KIND.suburb, ROOF.along)
          } else {
            // A merchant's house, shops on the street, a court behind.
            const dd = 10 + r() * 3
            add(box(-A, A, -B, -B + dd), 6.8 + r() * 3, LOT_KIND.flats, ROOF.along)
            add(box(-A + 0.6, A - 0.6, -B + dd, B, BACK), 1.9, LOT_KIND.yard, store)
          }
        }
    }
    for (const b of blocks)
      b.size = b.parts
        .filter(([, , kind]) => !OPEN_GROUND.has(kind))
        .reduce((t, [ring]) => t + lotArea(ring), 0)
    const room = blocks.reduce((t, b) => t + b.size, 0)
    const years = fillTo(blocks, room, emporium.curve)
    asAsked('emporium', blocks, years, room, emporium.curve)
    blocks.forEach(({ tone, parts, whole, gate }, k) => {
      const from = years[k]
      if (from === null) return
      // The hill cut back to its floor, and far enough beyond its walls that none of the
      // slope behind comes through them.
      const [mx, my] = middleOf(whole)
      const cut = whole.map(([x, y]): Pt => {
        const [dx, dy] = [x - mx, y - my]
        const out = 1 + (terrace.cut * Math.SQRT2) / Math.hypot(dx, dy)
        return [mx + dx * out, my + dy * out]
      })
      cut.push(cut[0])
      const floor = levelUnder(whole)
      const [x0, y0, x1, y1] = bounds(cut, g.texel)
      for (let y = y0; y <= y1; y += g.texel)
        for (let x = x0; x <= x1; x += g.texel) {
          const i = idx(x, y)
          const p: Pt = [
            g.x0 + ((i % g.width) + 0.5) * g.texel,
            g.y1 - (Math.floor(i / g.width) + 0.5) * g.texel,
          ]
          if (i >= 0 && !hold[i] && inRing(p, cut)) ground[i] = Math.min(ground[i], floor)
        }
      for (const [ring, h, kind, roof] of parts)
        put(ring, h, kind, roof, from, tone, undefined, whole)
      if (gate) {
        const [a, b] = whole
        gateways.push({
          at: [round((a[0] + b[0]) / 2), round((a[1] + b[1]) / 2)],
          along: [b[0] - a[0], b[1] - a[1]].map(
            (v) => Math.round((v / Math.hypot(b[0] - a[0], b[1] - a[1])) * 1e4) / 1e4,
          ) as Pt,
          base: round(levelUnder(whole)),
          years: [from, until(whole)],
        })
      }
    })
    // Until its warehouse comes, each block's ground is a yard, a garden or rough grass.
    blocks.forEach(({ whole, tone }, k) => {
      const from = years[k]
      const [mx, my] = middleOf(whole)
      plant(
        whole.map(([x, y]): Pt => [x + (mx - x) * 0.04, y + (my - y) * 0.04]),
        portUse(hash2(mx * 0.7, my * 1.9)),
        tone,
        [-100000, from === null ? NEVER : from - 1],
      )
    })
    // The streets between the blocks, worn from the year the first block that needs each comes,
    // but where a block runs across two cells; and none past ground still open, but on the
    // way to a road.
    const standing = new FootprintGrid(30)
    for (const b of blocks) standing.add(b.whole)
    const street = (from: Pt, to: Pt, its: (p: Pt) => boolean = () => true) => {
      const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 3)
      let run: Pt[] = []
      const end = () => {
        if (run.length > 2) portLanes.push(run)
        run = []
      }
      for (let k = 0; k <= n; k++) {
        const p: Pt = [0, 1].map((c) => from[c] + ((to[c] - from[c]) * k) / n) as Pt
        if (
          inRing(p, emporium.pts) &&
          its(p) &&
          !inCircuit(...p) &&
          wallGrid.nearest(p).d > 14 &&
          !overRiver(p) &&
          !insideMonument(p) &&
          !standing.near(p, 0.8)
        )
          run.push(p)
        else end()
      }
      end()
    }
    // The streets along the hall and to the quay, broad ones, worn in two tracks.
    for (const l of m.landings)
      for (let i = 1; i < l.length; i++) {
        const [a, b] = [l[i - 1], l[i]]
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        const out = (p: Pt, d: number): Pt => [
          p[0] - ((b[1] - a[1]) / L) * d,
          p[1] + ((b[0] - a[0]) / L) * d,
        ]
        for (const d of [-3, 3]) street(out(a, d), out(b, d))
      }
    const far = reach * 2
    for (const {
      from: [ox, oy],
      angle,
      on,
    } of lines) {
      const [ca, sa] = [Math.cos(angle), Math.sin(angle)]
      const its = (p: Pt) => lines.length < 2 || inRing(p, turned) === on
      const at = (u: number, v: number): Pt => [ox + ca * u - sa * v, oy + sa * u + ca * v]
      for (let i = -24; i <= 24; i++) {
        const u = (i + 0.5) * (cell + gap)
        street(at(u, -far), at(u, far), its)
      }
      for (let j = -16; j <= 16; j++) {
        const v = (j + 0.5) * (deep + gap)
        street(at(-far, v), at(far, v), its)
      }
    }
    // Only those that lead from a block to a road, and what it takes to reach one.
    const footing = (p: Pt) => (standing.near(p, 1.5) ? Infinity : crossing(p))
    worn.push(
      ...wornLanes(
        joined(portLanes.map(straight), leadsTo, footing),
        leadsTo,
        blocks.flatMap(({ whole }, k) => {
          const from = years[k]
          return from === null ? [] : [{ ring: whole, years: [from, until(whole)] }]
        }),
        undefined,
        deep + gap + 1,
      ),
    )
    console.log(
      `model: the Emporium, ${blocks.length} blocks, ${round(room / 1e4)} ha of roofs at the most`,
    )
  }

  // --- the houses against the wall ------------------------------------------------------
  // A row of plots along each face of the wall (extent.ts `AGAINST_WALL`), each as deep as the
  // ground before it is free, up to the back of the house behind the strip if that is near.
  {
    const { inner, outer, near, fall, wide, deep, rooms } = AGAINST_WALL
    const [a0, a1] = m.course.agger
    const foot = WALL.thick / 2 - 0.1
    const alleys = new SegmentGrid(
      [...city.mains, ...city.locals].flatMap((l) =>
        l.slice(1).map((q, i) => [l[i], q] as [Pt, Pt]),
      ),
      40,
    )
    /** A point `d` metres out from the course at `s`, in steps along it: negative, into the city. */
    const by = (s: number, d: number): Pt => {
      const [i, t] = [Math.floor(s), s - Math.floor(s)]
      const [p, q, n, o] = [pt(i), pt(i + 1), outward(i), outward(i + 1)]
      return [
        p[0] + (q[0] - p[0]) * t + (n[0] + (o[0] - n[0]) * t) * d,
        p[1] + (q[1] - p[1]) * t + (n[1] + (o[1] - n[1]) * t) * d,
      ]
    }
    const onGround = (p: Pt, within: boolean) =>
      inCircuit(p[0], p[1]) === within &&
      !isOpen(p) &&
      !insideMonument(p) &&
      monumentGrid.nearest(p).d >= 2 &&
      sample(m.water, p[0], p[1], -1) >= 6 &&
      aqueductGrid.nearest(p).d >= 5 &&
      streetGrid.nearest(p).d >= (within ? HALF.road + 0.5 : SUBURB.roadClear) &&
      slopeAt(p[0], p[1]) <= FABRIC.maxSlope &&
      !m.grounds.some((gr) => gr.years[0] <= WINDOW[0] && inRing(p, gr.ring)) &&
      (within
        ? alleys.nearest(p).d >= HALF.local[1]
        : m.fields.toLane(p) >= SUBURB.lane && toStream(p) >= 10 && toPath(p) >= 5) &&
      !m.landings.some((l) => l.slice(1).some((q, i) => segDist(p, l[i], q) < 6))
    // The stairs up the inner face stay clear (engine wall.ts `STAIR`).
    const stairs: Pt[] = wall.flatMap(({ pts }) => {
      const spots: Pt[] = []
      let run = 0
      for (let i = 1; i < pts.length; i++) {
        const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
        for (let k = Math.ceil((run - 60) / 120); k * 120 + 60 < run + L; k++)
          if (k >= 0) {
            const t = (k * 120 + 60 - run) / L
            spots.push([
              pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t,
              pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t,
            ])
          }
        run += L
      }
      return spots
    })
    const gatesNear = m.course.gates.filter(
      (gt) => !GROWN.bare.some((b) => b.gate === gt.name),
    )
    /** Whether a point of the course counts in a face's length. */
    const counts = (i: number, within: boolean) => {
      if (nearGate(i, 3) || breached(i) || (i >= a0 && i <= a1)) return false
      if (within) return true
      const p = pt(i)
      const [z0, z1] = [by(i, foot + 1), by(i, foot + 9)].map((q) => at(q[0], q[1]))
      return (
        Math.abs(z1 - z0) <= fall &&
        !keptFoot.some((r) => inRing(by(i, foot + 4), r)) &&
        gatesNear.some((gt) => Math.hypot(gt.at[0] - p[0], gt.at[1] - p[1]) < near)
      )
    }
    for (const within of [true, false]) {
      const side = within ? -1 : 1
      const r = mulberry32(within ? 1441 : 4135)
      const plots: { ring: Pt[]; key: number; size: number; h: number; roof: number }[] = []
      let length = 0
      for (let i = 0; i < N; i++) if (counts(i, within)) length += STEP_M
      let s = 0
      while (s < N) {
        const w = (wide[0] + r() * (wide[1] - wide[0])) / STEP_M
        const [e, want, tall, draw] = [s + w, 5 + r() * 4, r(), r()]
        const start = s
        s = e
        if (![start, (start + e) / 2, e].every((q) => counts(Math.floor(q) % N, within))) {
          s = start + 0.4
          continue
        }
        const mid = by((start + e) / 2, side * foot)
        if (
          within &&
          stairs.some(
            (q) => Math.hypot(q[0] - mid[0], q[1] - mid[1]) < (w * STEP_M) / 2 + 5,
          )
        ) {
          s = start + 0.4
          continue
        }
        // Out from the wall till something stands in the way, with a hand's breadth between.
        let free = 0
        for (let d = 0.8; d <= deep[1] + 0.6; d += 0.4) {
          const row = [0.03, 0.25, 0.5, 0.75, 0.97].map((t) =>
            by(start + (e - start) * t, side * (foot + d)),
          )
          if (
            row.some(
              (p) => !onGround(p, within) || lots.near(p, 0.1) || gardenPlots.near(p, 0),
            )
          )
            break
          free = d
        }
        const depth = free < deep[1] - 1.5 ? free : Math.min(free, want)
        if (depth < (within ? deep[0] : rooms)) {
          // A little further on there may be room.
          s = start + 0.4
          continue
        }
        const [f0, f1] = [by(start, side * foot), by(e, side * foot)]
        const [b0, b1] = [start, e].map((q) => by(q, side * (foot + depth)))
        // A shallow one leans on the wall, its front the high side; a deeper has a ridge.
        const lean = depth < 5
        const ring = lean
          ? within
            ? [f0, f1, b1, b0]
            : [f1, f0, b0, b1]
          : within
            ? [b1, b0, f0, f1]
            : [b0, b1, f1, f0]
        plots.push({
          ring,
          // In stretches some 50 m long, as neighbours built against each other; outside,
          // nearest the gates first.
          key: within
            ? hash2(Math.floor(start / 12) * 5.3, 3) * 0.6 + draw * 0.4
            : hash2(Math.floor(start / 12) * 5.3, 9) * 0.4 +
              draw * 0.1 +
              Math.min(
                1,
                ...gatesNear.map(
                  (gt) => Math.hypot(gt.at[0] - mid[0], gt.at[1] - mid[1]) / near,
                ),
              ) *
                0.5,
          size: w * STEP_M,
          h: lean || tall < 0.55 ? 3.5 + tall : 6.3 + tall * 0.8,
          roof: lean ? ROOF.lean : ROOF.along,
        })
      }
      const curve = within ? inner : outer
      const years = fillTo(plots, length, curve)
      asAsked(`${within ? 'inside' : 'outside'} the wall`, plots, years, length, curve)
      plots.forEach((q, k) => {
        const from = years[k]
        if (from !== null) put(q.ring, q.h, LOT_KIND.back, q.roof, from, q.key)
      })
      const room = plots.reduce((t, q) => t + q.size, 0) / length
      console.log(
        `model: ${within ? 'inside' : 'outside'} the wall, ${years.filter((y) => y !== null).length} houses against ${Math.round(length)} m of it, room for ${Math.round(room * 100)}%`,
      )
    }
    // Over the ditch at Piazza Fanti (`FANTI`): the rooms against the wall, clear of its
    // towers, open ground before them, and two rows of houses back to back out to the road
    // along its old brink.
    groundOf = (x, y) => filled.get(idx(x, y)) ?? at(x, y)
    const r = mulberry32(13926)
    for (const [d0, d1, faces] of [
      [foot, foot + 6.2, 1],
      [foot + 12.5, foot + 21.5, -1],
      [foot + 22.5, foot + 31.5, 1],
    ]) {
      // North from the Porta Esquilina, where the agger's course begins.
      const end = a0 + (FANTI.reach - 24) / STEP_M
      let s = a0
      while (s < end) {
        const w = (d0 === foot ? 5 + r() * 1.5 : 7 + r() * 6) / STEP_M
        const [e, draw, tall, set, when] = [s + w, r(), r(), r(), r()]
        const start = s
        s = e
        if (e > end || nearGate(Math.round(e), 4) || draw > FANTI.share) continue
        const mid = by((start + e) / 2, 0)
        if (
          d0 === foot &&
          towers.some(
            (t) => Math.hypot(t.at[0] - mid[0], t.at[1] - mid[1]) < (w * STEP_M) / 2 + 4,
          )
        )
          continue
        const deepest = d1 - (d0 === foot ? 0 : set * 1.5)
        const [n0, n1, o0, o1] = [
          by(start, d0),
          by(e - 0.02, d0),
          by(start, deepest),
          by(e - 0.02, deepest),
        ]
        const ring = faces > 0 ? [o0, o1, n1, n0] : [n1, n0, o0, o1]
        if (
          !ring.every(
            (p) =>
              streetGrid.nearest(p).d >= SUBURB.roadClear &&
              !insideMonument(p) &&
              aqueductGrid.nearest(p).d >= 5 &&
              !lots.near(p, 0) &&
              !m.landings.some((l) => l.slice(1).some((q, i) => segDist(p, l[i], q) < 4.5)),
          )
        )
          continue
        put(
          ring,
          d0 === foot || tall < 0.5 ? 4 + tall : 6.4 + tall * 0.7,
          d0 === foot ? LOT_KIND.back : LOT_KIND.suburb,
          ROOF.along,
          FANTI.filled + Math.floor(when * 11),
          draw,
        )
      }
    }
    groundOf = at
  }

  // The open ground in holdings, edge to edge (holdings.ts): the east of the Caelian before its
  // street and houses, so that no street plan shows before there is one, and the suburbs'
  // ground between their lanes, a plot giving way to a house from the year it stands.
  const fields: Field[] = []
  const boundsOf: { kind: number; to: number; pts: number[] }[] = []
  {
    const footprints = (last: number, but: [number, number][] = []) => {
      const by = new FootprintGrid(30)
      for (let i = 0; i < fabric.length; i += FABRIC_STRIDE)
        if (fabric[i + 14] <= last && !but.some(([a, b]) => i >= a && i < b))
          by.add([0, 2, 4, 6].map((k): Pt => [fabric[i + k], fabric[i + k + 1]]))
      return by
    }
    const plotted = new FootprintGrid(30)
    for (const { across: n, pts } of plotsOf)
      plotted.add(
        [0, n - 1, pts.length / 3 - 1, pts.length / 3 - n].map((k): Pt => [
          pts[k * 3],
          pts[k * 3 + 1],
        ]),
      )
    const wornLines = worn.map((l) => l.pts)
    const lanesOut = segmentsOf(wornLines, 40)
    const early = footprints(OPEN_HILL_TO)
    const others = footprints(
      NEVER,
      [...suburbs.values()].map((q) => q.fabric),
    )
    const roads = m.streets.map((l) => l.pts)
    const opens = [
      ...OPEN_HILLS.map((r, k) => ({
        id: `open hill ${k + 1}`,
        ring: r.map((q) => projection.forward(...q) as Pt),
        last: OPEN_HILL_TO,
        lanes: roads,
        homes: [] as { ring: Pt[]; years: [number, number] }[],
        pits: 0,
        clear: (p: Pt) =>
          Math.min(
            streetGrid.nearest(p).d - SUBURB.wayClear,
            aqueductGrid.nearest(p).d - 5,
            inCircuit(p[0], p[1]) &&
              !onWall(p) &&
              !insideMonument(p) &&
              !isOpen(p) &&
              !early.near(p, 1.5)
              ? 9
              : -1.5,
          ),
      })),
      ...quarters
        .filter((q) => q.roofed)
        .map((q) => ({
          id: q.id,
          ring: q.pts,
          last: NEVER,
          lanes: [...roads, ...wornLines],
          homes: suburbs.get(q.id)!.homes,
          pits: q.id === 'esquiline-south' ? HOLDING.pits : 0,
          clear: (p: Pt) =>
            Math.min(
              lanesOut.nearest(p).d - HOLDING.lane,
              m.fields.toLane(p) - HOLDING.lane,
              // The verge of a road is the tombs'.
              streetGrid.nearest(p).d - (SCATTER.verge - 8),
              allowed(p, true) &&
                !m.grounds.some((gr) => inRing(p, gr.ring)) &&
                !others.near(p, 1.5) &&
                !plotted.near(p, 1)
                ? 9
                : -1.5,
            ),
        })),
    ]
    for (const [n, { id, ring, last, lanes, homes, clear, pits }] of opens.entries()) {
      const suburban = last === NEVER
      const closed = [...ring, ring[0]]
      // A suburb's turf ends at the hedges of the country's plots (fields.ts `green`).
      const mine = (p: Pt) =>
        suburban
          ? m.fields.use[idx(p[0], p[1])] === LAND.open &&
            (inRing(p, ring) || distToRing(p, closed) < 60)
          : inRing(p, ring)
      // Its edge drawn even across the fields' texels, not in steps along them.
      const within = (p: Pt) => {
        let t = 0
        for (let i = -2; i <= 2; i++)
          for (let j = -2; j <= 2; j++) if (mine([p[0] + i * 3.2, p[1] + j * 3.2])) t++
        return (t / 25 - 0.5) * 14
      }
      const [edges, ground] = openGround(
        (p) => Math.min(within(p), clear(p)),
        bounds(ring, suburban ? 65 : 5),
        [0, 0.65],
      )
      const [x0, y0, x1, y1] = bounds(ring, 160)
      const near = lanes.filter((l) =>
        l.some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1),
      )
      const shared = shareOut(
        ground,
        near,
        homes.map((h) => h.ring),
        (HOLDING.turn * Math.PI) / 180,
      )
      const stood = homes.map((h) => ({
        ring: h.ring,
        from: h.years[0],
        box: bounds(h.ring, 2),
      }))
      const taken = ([x, y]: Pt, r: number) =>
        Math.min(
          last,
          ...stood
            .filter(
              ({ ring: q, box: [a, b, c, d] }) =>
                x > a - r &&
                x < c + r &&
                y > b - r &&
                y < d + r &&
                (inRing([x, y], q) || distToRing([x, y], [...q, q[0]]) < r),
            )
            .map((h) => h.from - 1),
        )
      const grow = (p: Pt, kind: number, r: number, off: number) => {
        const to = Math.min(taken(p, off), crownUntil(p, r))
        if (to >= WINDOW[0]) quarterTrees.push({ at: p, years: [-100000, to], kind, r })
      }
      let worked = 0
      const hutted = new Set<number>()
      shared.plots.forEach((plot, k) => {
        const { poly, holding, angle } = plot
        const levels = poly[0].map((p) => at(p[0], p[1]))
        const steep = Math.max(...levels) - Math.min(...levels) > PLOT.steep * 2
        const use = steep ? USE.rough : usesOf(holding, k, n + 1, pits)
        const tone = hash2(k * 9.1 + n, holding * 4.3)
        worked += sizeOf(poly)
        // As it is till the first house on it, and what is left of it after each.
        const [bx0, by0, bx1, by1] = bounds(poly[0], 0)
        const on = stood.filter(
          ({ ring: q, box: [a, b, c, d] }) =>
            a < bx1 && c > bx0 && b < by1 && d > by0 && overlaps(poly[0], q),
        )
        const turns = [
          ...new Set([
            ...on.map((h) => h.from),
            ...(use === USE.pit ? [HOLDING.dugTo + 1] : []),
          ]),
        ].sort((a, b) => a - b)
        for (const [i, from] of [-100000, ...turns].entries()) {
          const to = Math.min(last, turns[i] === undefined ? last : turns[i] - 1)
          if (to < WINDOW[0] || to < from) continue
          const gone = on.filter((h) => h.from <= from).map((h) => h.ring)
          for (const left of without(poly, gone))
            if (sizeOf(left) > 6)
              fields.push(
                layField(
                  left,
                  poly[0],
                  angle,
                  {
                    use: use === USE.pit && from > HOLDING.dugTo ? USE.rough : use,
                    years: [from, to],
                    tone,
                  },
                  drawnAt,
                ),
              )
        }
        const draw = (p: Pt) => hash2(p[0] * 2.1, p[1] * 3.3)
        if (use === USE.orchard)
          for (const p of rowsIn(plot, 5, 5, 1.6))
            if (draw(p) > 0.1)
              grow(
                p,
                draw([p[1], p[0]]) < 0.75 ? TREE.fruit : TREE.olive,
                1.4 + draw(p) * 0.7,
                1.5,
              )
        if (use === USE.vines)
          for (const p of rowsIn(plot, 1.9, 2.6, 0.9))
            if (draw(p) > 0.08) grow(p, TREE.fruit, 0.5 + draw([p[1], p[0]]) * 0.25, 0.6)
        const c = middleOf(poly[0])
        if (use === USE.rough && inPoly(c, poly) && draw(c) < PLOT.tree * 2)
          grow(c, draw([c[1], c[0]]) < 0.7 ? TREE.oak : TREE.olive, 1.8 + draw(c) * 2, 2)
        // A holder's hut, thatched as the farms' are (farms.ts), in the corner of his ground by the lane.
        if (hutted.has(holding) || use === USE.pit || hash2(holding * 1.9, n) > HOLDING.hut)
          return
        const { u, v, from } = spanOf(poly[0], angle)
        for (const [fu, fv] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ]) {
          const a = fu ? u[1] - 6.2 : u[0] + 1.6
          const b = fv ? v[1] - 5.4 : v[0] + 1.6
          const q = [from(a, b), from(a + 4.6, b), from(a + 4.6, b + 3.8), from(a, b + 3.8)]
          if (!q.every((p) => inPoly(p, poly))) continue
          const levels = q.map((p) => at(p[0], p[1]))
          if (Math.max(...levels) - Math.min(...levels) > 0.35) continue
          const to = Math.min(...q.map((p) => taken(p, 1.5)))
          if (to < WINDOW[0]) continue
          hutted.add(holding)
          lot(q, 2.05, LOT_KIND.hut, ROOF.hip, tone, undefined, to)
          break
        }
      })
      const { bounds: lined, trees: along } = boundaries(edges, shared, stood, last)
      for (const { kind, to, pts } of lined)
        if (to >= WINDOW[0]) {
          // A point every three metres or so, over the ground there.
          const step = Math.max(1, Math.round((pts.length - 1) / 3))
          const at3 = Array.from(
            { length: step + 1 },
            (_, i) => pts[Math.round((i * (pts.length - 1)) / step)],
          )
          boundsOf.push({
            kind,
            to,
            pts: at3.flatMap(([x, y]) => [round(x), round(y), round(at(x, y), 100)]),
          })
        }
      for (const { at: p, to } of along) {
        const draw = hash2(p[0] * 1.3, p[1] * 2.7)
        if (to < WINDOW[0]) continue
        // An elm, for the most part, drawn as the oak is; here and there a cypress.
        grow(p, draw < 0.86 ? TREE.oak : TREE.cypress, 1.5 + draw * 1.1, 1.5)
      }
      const whole = edges.reduce((t, q) => t + sizeOf(q), 0)
      console.log(
        `model: ${id}, ${shared.plots.length} plots over ${Math.round((worked / whole) * 100)}% of ${(whole / 1e4).toFixed(1)} ha of open ground, ${lined.length} stretches of boundary`,
      )
    }
  }
  // No generated building, yard, garden or plot may lie over a road, a street or an earth way, nor
  // outside the wall on its edge; inside, houses front the narrower streets.
  const blocked = new Set<string>()
  const laid = new FootprintGrid(30)
  for (let i = 0; i < fabric.length; i += FABRIC_STRIDE)
    laid.add([0, 2, 4, 6].map((k): Pt => [fabric[i + k], fabric[i + k + 1]]))
  for (const { across: n, pts } of plotsOf)
    laid.add(
      [0, n - 1, pts.length / 3 - 1, pts.length / 3 - n].map((k): Pt => [
        pts[k * 3],
        pts[k * 3 + 1],
      ]),
    )
  for (const { id, pts } of [
    ...m.streets,
    ...m.landings.map((pts) => ({ id: 'an earth way', pts })),
  ])
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]]
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])))
      for (let k = 0; k <= n; k++) {
        const q: Pt = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
        if (laid.near(q, inCircuit(...q) ? 0.1 : SUBURB.wayClear - 2))
          blocked.add(`${id} at ${q.map(Math.round)}`)
      }
    }
  if (blocked.size) throw new Error(`model: built over ${[...blocked].join('; ')}`)

  // --- tombs along the roads ------------------------------------------------------------
  // No one was buried or burned in the city (the Twelve Tables, in Cicero, Laws 2.58),
  // so the roads out of it were lined with tombs, thickest near the gates (Purcell
  // 1987). Generated, like the houses, as the types found along them (tombs.ts), each
  // facing the road a few metres back from it.
  const roadTombs: Record<string, unknown>[] = []
  // Their own draws, so a change to them moves nothing else.
  const toss = mulberry32(2058)
  const reachOk = (p: Pt) => sample(m.reach, p[0], p[1], 1e9) < MODEL_REACH_M
  // Clear of the other roads where one crosses or forks from this, and of the country's
  // lanes, over the whole of its plot.
  const ways = [...m.streets.filter((s) => s.road), ...m.landings.map((pts) => ({ pts }))]
  const onAnyRoad = ([c, ...corners]: Pt[]) => {
    const across = [0.25, 0.5, 0.75].flatMap((s) =>
      corners.map((p, k): Pt => {
        const q = corners[(k + 1) % corners.length]
        return [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]
      }),
    )
    const at = [c, ...corners, ...across]
    return (
      at.some((p) => m.fields.toLane(p) < TOMBS.lane) ||
      ways.some(({ pts }) =>
        pts.slice(1).some((q, k) => at.some((p) => segDist(p, pts[k], q) < TOMBS.roadHalf)),
      )
    )
  }
  // Once for the tombs of `GROWN.tombs`, and again for the later ones between them.
  const later = mulberry32(2059)
  // (None is attested along the southern Campus' roads of earth.)
  for (const late of [false, true])
    for (const l of m.streets.filter((s) => s.road && !s.earth)) {
      for (let k = 0; k + 1 < l.pts.length; k++) {
        const [a, b] = [l.pts[k], l.pts[k + 1]]
        const L = Math.hypot(b[0] - a[0], b[1] - a[1])
        const [ux, uy] = [(b[0] - a[0]) / (L || 1), (b[1] - a[1]) / (L || 1)]
        for (let t = 0; t < L; t += TOMBS.step)
          for (const side of [-1, 1]) {
            const on: Pt = [a[0] + ux * t, a[1] + uy * t]
            const fromWall = distToRing(on, m.circuit)
            if (inCircuit(on[0], on[1]) || fromWall < TOMBS.from || fromWall > TOMBS.reach)
              continue
            // The tombs stood thickest at the end of the window (`GROWN.tombs`): the most
            // there were, a fifth more than the curve's ×1.0 of about 45 BCE.
            const draw = late ? later : toss
            const chance = 1.2 * TOMBS.density * Math.exp(-fromWall / TOMBS.fall)
            if (draw() > chance * (late ? LATE_TOMBS.share : 1)) continue
            const [y0, y1] = LATE_TOMBS.years
            const from = late
              ? y0 + Math.floor(draw() * (y1 - y0 + 1))
              : (builtFrom(GROWN.tombs, draw()) ?? -26)
            const { w, l: d, h, ...as } = tombOf(from, draw)
            const back = TOMBS.roadHalf + TOMBS.gap + d / 2 + draw() * TOMBS.stagger
            const c: Pt = [on[0] - uy * side * back, on[1] + ux * side * back]
            // Its front to the road: across it, towards the road's line.
            const angle = Math.atan2(uy, ux)
            const corners = rect(c[0], c[1], w + 1, d + 1, angle)
            if (!reachOk(c) || !corners.every((q) => allowed(q, true)) || !allowed(c, true))
              continue
            if (onAnyRoad([c, ...corners]) || corners.some(dugTo)) continue
            // Across the river the houses line the roads, and the tombs begin where they end.
            if (quarters.some((q) => q.green && !q.roofed && inRing(c, q.pts))) continue
            const rr = Math.hypot(w, d) / 2
            if (placed.near(c, rr + 1.5)) continue
            placed.add(c, rr)
            roadTombs.push({
              model: 'roadTomb',
              ...as,
              roll: round(as.roll, 100),
              h: round(h),
              centre: [round(c[0]), round(c[1])],
              size: [round(w), round(d)],
              // Radians clockwise from north, as designs.ts has it.
              bearing: round(Math.atan2(uy * side, -ux * side), 1000),
              base: round(Math.min(...corners.map((q) => at(q[0], q[1])))),
              // The first year it stands.
              from,
            })
          }
      }
    }

  // --- farms ---------------------------------------------------------------------------
  // Out in the farmland, farms of the kinds excavated (farms.ts), on the ground the farm
  // writers choose: high and not in a hollow, clear of the river's flats, facing east or
  // south (Varro 1.12; Cato 1), near a road or lane but not on it (Columella 1.5.6–7),
  // square to the plots. Which stood where is generated, from draws of their own.
  const pickFarm = mulberry32(5113)
  const FARMED = new Set([1, 2, 3, 4, 5, 6, 7, 8])
  const farmAt: Pt[] = []
  /** Trees by the houses, planted with the rest. */
  const farmTrees: { at: Pt; r: number; kind: number }[] = []
  /** How far the ground stands over the ground round it, metres. */
  const standsOver = (p: Pt) => {
    let sum = 0
    for (let k = 0; k < 12; k++) {
      const [a, d] = [(k / 6) * Math.PI, k < 6 ? 80 : 160]
      sum += at(p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d)
    }
    return at(p[0], p[1]) - sum / 12
  }
  /** The nearest lane or road, by the straightest way to it. */
  const wayOut = (c: Pt): Pt | undefined => {
    for (let d = 14; d < FARMS.way; d += 4)
      for (let k = 0; k < 24; k++) {
        const a = (k / 12) * Math.PI
        const q: Pt = [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d]
        if (m.fields.toLane(q) < 2 || streetGrid.nearest(q).d < 4) return q
      }
  }
  /** Where a building in the fields may stand: on farmland, off its lanes. */
  const onFarmland = (p: Pt) => {
    const i = idx(p[0], p[1])
    return i >= 0 && FARMED.has(m.fields.use[i]) && m.fields.toLane(p) > 3
  }
  const tracks: number[][] = []
  const settle = (kind: FarmKind, c: Pt, turn: number, r: () => number) => {
    const farm = layFarm(kind, r)
    const { w, l } = farm
    // Its front faces `turn`: `u` runs to its right as one looks at it, `v` back.
    const [fx, fy] = [Math.cos(turn), Math.sin(turn)]
    const to = ([u, v]: Pt): Pt => [
      c[0] - fy * (u - w / 2) - fx * (v - l / 2),
      c[1] + fx * (u - w / 2) - fy * (v - l / 2),
    ]
    const reachOf = farm.ranges.flatMap(rangeCorners)
    const [us, vs] = [reachOf.map((p) => p[0]), reachOf.map((p) => p[1])]
    const [u0, u1, v0, v1] = [
      Math.min(...us),
      Math.max(...us),
      Math.min(...vs),
      Math.max(...vs),
    ]
    const whole = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ].map((p) => to(p as Pt))
    // Weighed all over its ground, a few metres apart, and out to its threshing floor.
    const spots: Pt[] = []
    const near = 3
    for (let i = 0; i <= 6; i++)
      for (let j = 0; j <= 6; j++)
        spots.push(
          to([
            u0 - near + ((u1 - u0 + 2 * near) * i) / 6,
            v0 - near + ((v1 - v0 + 2 * near) * j) / 6,
          ]),
        )
    const house = spots.length
    if (farm.threshing) {
      const [u, v, d] = farm.threshing
      for (let k = 0; k < 8; k++) {
        const a = (k / 4) * Math.PI
        spots.push(to([u + Math.cos(a) * (d + 1), v + Math.sin(a) * (d + 1)]))
      }
    }
    if (!spots.every((p) => onFarmland(p) && allowed(p, true) && !placed.near(p, 3)))
      return false
    if (!clearOfRoads(whole)) return false
    const out = wayOut(c)
    const onWay = [0, 0.25, 0.5, 0.75, 1].map((t): Pt =>
      out ? [c[0] + (out[0] - c[0]) * t, c[1] + (out[1] - c[1]) * t] : c,
    )
    if ([...spots, ...onWay].some(dugTo)) return false
    const levels = [...whole, ...spots.slice(0, house)].map((p) => at(p[0], p[1]))
    const under = whole.map((p) => at(p[0], p[1]))
    if (Math.max(...levels) - Math.min(...levels) > farm.fall) return false
    const tone = r()
    for (const g of farm.ranges)
      lot(rangeCorners(g).map(to), g.h, g.kind, g.roof, tone, undefined, undefined, whole)
    for (const p of spots) placed.add(p, 4)
    // Trodden earth round it, ragged, following the ground: rings of points from the middle.
    const draped = (p: Pt) => [...flat(p), round(at(p[0], p[1]), 100)]
    const trodden = (mid: Pt, half: Pt, beyond: number, n: number) => {
      // Wearing out into the grass in slow bends.
      const [p1, p2] = [r() * 7, r() * 7]
      const ring = Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2
        const bend = 1 + 0.3 * Math.sin(2 * a + p1) + 0.2 * Math.sin(5 * a + p2)
        const [cu, sv] = [Math.cos(a), Math.sin(a)]
        const k4 = 1 / Math.max(Math.abs(cu) / half[0], Math.abs(sv) / half[1])
        const d = Math.min(k4, Math.hypot(...half) * 0.86) + beyond * bend
        return [cu * d, sv * d] as Pt
      })
      const middle = draped(to(mid))
      const from = (share: number) =>
        ring.flatMap(([u, v]) =>
          draped(to([mid[0] + u * share, mid[1] + v * share])).map((x, i) =>
            round(x - middle[i], i < 2 ? 10 : 100),
          ),
        )
      return [...middle, ...from(0.86), ...from(1.04)]
    }
    const earth = [
      trodden(
        [(u0 + u1) / 2, (v0 + v1) / 2],
        [(u1 - u0) / 2, (v1 - v0) / 2],
        kind === 'hut' ? 1.5 : 4,
        kind === 'hut' ? 12 : 28,
      ),
    ]
    const level = (p: Pt) => at(...to(p))
    if (farm.threshing) {
      const [u, v, d] = farm.threshing
      earth.push(trodden([u, v], [d + 0.5, d + 0.5], 3, 16))
    }
    // The track out to the nearest lane, from the edge of the trodden ground.
    if (out && kind !== 'hut') {
      const L = Math.hypot(out[0] - c[0], out[1] - c[1])
      const [dx, dy] = [(out[0] - c[0]) / L, (out[1] - c[1]) / L]
      const start = Math.min(w, l) / 2
      const bend = (r() - 0.5) * Math.min(8, (L - start) * 0.25)
      const n = Math.max(2, Math.ceil((L - start) / 4))
      const line: number[] = []
      for (let k = 0; k <= n; k++) {
        const t = k / n
        const d = start + (L - start) * t
        const o = Math.sin(t * Math.PI) * bend
        const p: Pt = [c[0] + dx * d - dy * o, c[1] + dy * d + dx * o]
        placed.add(p, -5)
        for (const s of [-1.2, 1.2]) line.push(...draped([p[0] - dy * s, p[1] + dx * s]))
      }
      tracks.push(line)
    }
    const yard = farm.yard
    farms.push({
      from: -100000,
      to: until(whole),
      base: round(Math.max(...under)),
      tone: round(tone, 1000),
      floors: yard
        ? [
            [
              [yard[0], yard[2]],
              [yard[1], yard[2]],
              [yard[1], yard[3]],
              [yard[0], yard[3]],
            ].map((p) => flat(to(p as Pt))),
          ]
        : [],
      walls: farm.walls.map(([p, q, h]) => [...flat(to(p)), ...flat(to(q)), h]),
      pond: farm.pond && [...flat(to([farm.pond[0], farm.pond[1]])), farm.pond[2]],
      threshing: farm.threshing && [
        ...flat(to([farm.threshing[0], farm.threshing[1]])),
        // Level with the highest ground under it.
        round(Math.max(...spots.slice(house).map((p) => at(p[0], p[1])))),
        round(farm.threshing[2]),
      ],
      stacks: farm.stacks.map(([u, v, d]) => [
        ...flat(to([u, v])),
        round(level([u, v])),
        round(d),
      ]),
      earth,
      track: out && kind !== 'hut' ? tracks[tracks.length - 1] : undefined,
    })
    if (kind !== 'hut') {
      // A few trees by the house, off its front.
      const n = 1 + Math.floor(r() * 4)
      const s = r() < 0.5 ? -1 : 1
      for (let k = 0; k < n; k++) {
        const q = to([s < 0 ? u0 - 4 - r() * 3 : u1 + 4 + r() * 3, v0 + (k + r()) * 6])
        const [u, v, d] = farm.threshing ?? [1e6, 0, 0]
        const f = to([u, v])
        if (Math.hypot(q[0] - f[0], q[1] - f[1]) < d + 4) continue
        if (onFarmland(q) && allowed(q, true) && streetGrid.nearest(q).d > 6)
          farmTrees.push({
            at: q,
            r: 2.2 + r() * 1.6,
            kind: r() < 0.7 ? TREE.fruit : TREE.oak,
          })
      }
    }
    return true
  }
  const beyond = FARMS.reach + FARMS.spacing
  const [gx0, gy0, gx1, gy1] = bounds(m.circuit, beyond)
  const kinds: Record<string, number> = {}
  for (let y = gy0; y < gy1; y += FARMS.spacing)
    for (let x = gx0; x < gx1; x += FARMS.spacing) {
      const r = mulberry32(Math.floor(pickFarm() * 1e9))
      const middle: Pt = [x + FARMS.spacing / 2, y + FARMS.spacing / 2]
      const far = distToRing(middle, m.circuit) / FARMS.reach
      if (r() > FARMS.near + (FARMS.far - FARMS.near) * Math.min(1, far)) continue
      const spots: { c: Pt; score: number }[] = []
      for (let k = 0; k < FARMS.tries; k++) {
        const c: Pt = [x + r() * FARMS.spacing, y + r() * FARMS.spacing]
        const luck = r()
        if (!reachOk(c) || inCircuit(c[0], c[1]) || !onFarmland(c)) continue
        const fromWall = distToRing(c, m.circuit)
        if (fromWall < FARMS.from || fromWall > FARMS.reach) continue
        if (at(c[0], c[1]) < waterLevel + 6) continue
        if (farmAt.some((q) => Math.hypot(q[0] - c[0], q[1] - c[1]) < FARMS.apart)) continue
        const over = standsOver(c)
        if (over < -2.5) continue
        const out = wayOut(c)
        const way = out ? 1 - Math.hypot(out[0] - c[0], out[1] - c[1]) / FARMS.way : -0.6
        spots.push({
          c,
          score: Math.max(-1, Math.min(1, over / 5)) * 1.2 + way * 0.8 + luck * 0.6,
        })
      }
      spots.sort((a, b) => b.score - a.score)
      const want = farmKind(r())
      // The best spot it fits on; a great house that fits on none is a smaller one.
      const smaller: FarmKind[] = ['villa', 'court', 'yard', 'cottage']
      let done = false
      for (const kind of smaller.slice(smaller.indexOf(want))) {
        for (const { c } of spots) {
          // Of the four ways the plot's rows allow, the one nearest south-east, or down
          // the slope where it is steep.
          const rows = m.fields.angle(idx(c[0], c[1]))
          const e = 20
          const down: Pt = [
            (at(c[0] - e, c[1]) - at(c[0] + e, c[1])) / (2 * e),
            (at(c[0], c[1] - e) - at(c[0], c[1] + e)) / (2 * e),
          ]
          const [wx, wy] = [0.85 + down[0] * 9, -0.5 + down[1] * 9]
          const turns = [0, 1, 2, 3].map((k) => rows + (k * Math.PI) / 2)
          turns.sort(
            (a, b) =>
              Math.cos(b) * wx + Math.sin(b) * wy - Math.cos(a) * wx - Math.sin(a) * wy,
          )
          if (!settle(kind, c, turns[0], r)) continue
          farmAt.push(c)
          kinds[kind] = (kinds[kind] ?? 0) + 1
          done = true
          break
        }
        if (done) break
      }
      // A hut out in the plots by itself, for tools and a watch on the crop.
      if (r() < FARMS.huts && spots.length) {
        const { c } = spots[Math.floor(r() * spots.length)]
        if (settle('hut', c, m.fields.angle(idx(c[0], c[1])), r))
          kinds.hut = (kinds.hut ?? 0) + 1
      }
    }
  console.log(
    `model: farms, ${Object.entries(kinds)
      .map(([k, n]) => `${n} ${k}`)
      .join(', ')}`,
  )

  // --- trees -------------------------------------------------------------------------------
  // x, y, radius, ground, kind (fields.ts `TREE`), and the years it stands.
  const trees: number[] = []
  const tree = (x: number, y: number, r: number, kind: number, years = [-100000, 100000]) =>
    trees.push(round(x), round(y), round(r), round(at(x, y)), kind, years[0], years[1])
  for (const [x, y, r, z] of scrub)
    trees.push(round(x), round(y), round(r), round(z), TREE.oak, -100000, 100000)
  const treeFree = (p: Pt, inCity?: boolean) =>
    (inCity || !inCircuit(p[0], p[1])) &&
    sample(m.water, p[0], p[1], -1) >= RIVERSIDE_M &&
    !placed.near(p, 8) &&
    !lots.near(p, 0) &&
    aqueductGrid.nearest(p).d >= 8 &&
    streetGrid.nearest(p).d >= 6 &&
    monumentGrid.nearest(p).d >= 10 &&
    !insideMonument(p) &&
    !onWall(p) &&
    toStream(p) >= 9 &&
    toPath(p) >= 3.5
  /** The Mausoleum's pavement and the altar's terrace, which their own models lay. */
  const laidRound = designFootprints(m.places).flatMap((d) => (d.covers ? [d.covers] : []))
  const park = m.grounds.find(
    (gr) => gr.id === 'silvae-mausolei-augusti' && gr.of === undefined,
  )
  const planted = fieldTrees(
    m.fields,
    g,
    m.reach,
    MODEL_REACH_M,
    m.grounds,
    m.circuit,
    treeFree,
  )
  if (park)
    planted.push(
      ...parkTrees(
        park,
        ribbons,
        (p) => treeFree(p) && !laidRound.some((ring) => inRing(p, ring)),
      ),
    )
  for (const t of planted)
    // Until a monument begun within the window takes its ground, as a house does.
    tree(t.x, t.y, t.r, t.kind, [
      t.years[0],
      Math.min(t.years[1], crownUntil([t.x, t.y], t.r, t.ground)),
    ])
  // Those by the aqueducts, until they were rooted out (`ENCROACHING`).
  const beside = mulberry32(1127)
  for (const { course, runs } of aqueducts) {
    if (yearsOf(course.channels[0].id)[0] > ENCROACHING.until) continue
    for (const run of runs) {
      if (run.kind === 'shafts') continue
      for (let i = 0; i + 1 < run.pts.length; i++) {
        const [a, b] = [run.pts[i], run.pts[i + 1]]
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        const [ux, uy] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
        for (let t = beside() * ENCROACHING.step; t < L; t += ENCROACHING.step)
          for (const side of [-1, 1]) {
            const [roll, far, size, sort] = [beside(), beside(), beside(), beside()]
            if (roll > ENCROACHING.share) continue
            const [o0, o1] = ENCROACHING.out
            const off = course.size.width / 2 + o0 + (o1 - o0) * far
            const p: Pt = [a[0] + ux * t - uy * side * off, a[1] + uy * t + ux * side * off]
            const r = 1.1 + size * 0.9
            if (
              m.reach[idx(p[0], p[1])] > MODEL_REACH_M ||
              inCircuit(p[0], p[1]) ||
              onWall(p) ||
              insideMonument(p) ||
              lots.near(p, 1) ||
              placed.near(p, 4) ||
              streetGrid.nearest(p).d < 7 ||
              monumentGrid.nearest(p).d < 8 ||
              toStream(p) < 6 ||
              toPath(p) < 3
            )
              continue
            tree(p[0], p[1], r, sort < 0.6 ? TREE.oak : TREE.olive, [
              -100000,
              Math.min(ENCROACHING.until, crownUntil(p, r)),
            ])
          }
      }
    }
  }
  // The banks: no trees on open ground, which is the Campus' meadow and the river port's.
  const docks = m.wharves.map((w) => bandBehind(w, -4, WHARF_CLEAR_M))
  const bank = bankPlants(g, m.water, (p, isTree) => {
    const i = idx(p[0], p[1])
    return (
      !docks.some((d) => inRing(p, d)) &&
      m.wharves.every((w) =>
        [w.line[0], w.line[w.line.length - 1]].every(
          (e) => Math.hypot(e[0] - p[0], e[1] - p[1]) > 16,
        ),
      ) &&
      m.reach[i] <= MODEL_REACH_M &&
      !inCircuit(p[0], p[1]) &&
      !(isTree && m.fields.use[i] === LAND.open) &&
      !placed.near(p, isTree ? 8 : 3) &&
      !lots.near(p, 0) &&
      aqueductGrid.nearest(p).d >= 8 &&
      streetGrid.nearest(p).d >= 7 &&
      monumentGrid.nearest(p).d >= 12 &&
      !insideMonument(p) &&
      !onWall(p)
    )
  })
  for (const t of bank) tree(t.x, t.y, t.r, t.kind)
  const wet = wetPlants(
    m.grounds,
    ribbons,
    (p) =>
      streetGrid.nearest(p).d >= 7 &&
      monumentGrid.nearest(p).d >= 6 &&
      !insideMonument(p) &&
      !lots.near(p, 0) &&
      !inCircuit(p[0], p[1]) &&
      toPath(p) >= 3,
  )
  // None in a basin, or on its quay, once it is begun.
  const basins = monuments.filter((mo) => mo.design?.d.pool || mo.design?.d.drains)
  const clearOf = (mo: (typeof basins)[number]) => mo.design!.d.pool?.walk ?? 1.5
  /**
   * A stream ends at the quay of a basin it ran into, once that is begun, and at the edge of
   * a building it was led under; a path ends at such a building.
   */
  const endedAtBasins = (r: Ribbon) =>
    r.kind !== 'stream' && r.kind !== 'path'
      ? [r]
      : basins.reduce(
          (runs, mo) => {
            const { d, centre, size, axis } = mo.design!
            const on = ([x, y]: Ribbon['pts'][number]) =>
              outside([x, y], centre, size, axis) < clearOf(mo)
            if (r.kind === 'path' && !d.drains) return runs
            // Below a building it was led under, it is gone from there on.
            const first = d.drains ? r.pts.find(on) : undefined
            const past = new Set(first ? r.pts.slice(r.pts.indexOf(first)) : [])
            const within = d.drains ? (p: Ribbon['pts'][number]) => past.has(p) : on
            return runs.flatMap((run) => endedAt(run, within, yearsOf(mo.id)[0]))
          },
          [r],
        )
  for (const t of wet)
    for (const mo of basins) {
      const { centre, size, axis } = mo.design!
      if (outside([t.x, t.y], centre, size, axis) < clearOf(mo) + 2)
        t.years = [t.years[0], Math.min(t.years[1], yearsOf(mo.id)[0] - 1)]
    }
  for (const t of wet)
    trees.push(
      ...[t.x, t.y, t.r, t.z ?? at(t.x, t.y)].map((v) => round(v)),
      ...[t.kind, ...t.years],
    )
  console.log(
    `model: ${wet.length} reeds and willows in the marsh, the hollows and along the streams`,
  )
  console.log(`model: ${bank.length} trees and clumps of reeds on the river's banks`)
  const TREE_STRIDE = 7
  // Those that stood where a basin was dug went with the digging.
  for (const mo of basins) {
    const { d, centre, size, axis } = mo.design!
    if (!d.pool) continue
    for (let i = 0; i < trees.length; i += TREE_STRIDE)
      if (outside([trees[i], trees[i + 1]], centre, size, axis) < clearOf(mo) + 1)
        trees[i + 6] = Math.min(trees[i + 6], yearsOf(mo.id)[0] - 1)
  }

  // --- shadows on the board ------------------------------------------------------------------
  // Each footprint swept away from the sun by its height, filled on the plate's grid
  // with 2×2 samples a texel and softened, so the board carries the model's shadows.
  const shadow = new Float32Array(g.width * g.height)
  const cast = (foot: Pt[], h: number) => {
    const swept = hull([
      ...foot,
      ...foot.map(([x, y]) => [x + SHADOW.dx * h, y + SHADOW.dy * h] as Pt),
    ])
    fill(shadow, g, [...swept, swept[0]])
  }
  // Only what stands through the whole window casts one: the shadow is baked, and
  // would outlast a house or come before a monument.
  for (let i = 0; i < fabric.length; i += FABRIC_STRIDE) {
    if (fabric[i + 10] < WINDOW[1] || fabric[i + 14] > WINDOW[0]) continue
    // A yard's or garden's low wall casts no shadow worth baking.
    if (OPEN_GROUND.has(fabric[i + 11])) continue
    const f = fabric.slice(i, i + 8)
    cast(
      [0, 2, 4, 6].map((k) => [f[k], f[k + 1]] as Pt),
      fabric[i + 8] + 2,
    )
  }
  for (const mo of early)
    if (yearsOf(mo.id)[1] >= WINDOW[1]) cast(mo.rings[0].slice(0, -1), mo.podium + mo.body)
  for (const w of wall) {
    if (w.until !== undefined) continue
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const [p, q] = [w.pts[k], w.pts[k + 1]]
      cast(
        [p.slice(0, 2) as Pt, q.slice(0, 2) as Pt],
        Math.max(p[4], q[4]) + WALL.parapet - Math.min(p[2], q[2]),
      )
    }
  }
  for (const t of roadTombs) {
    const [cx, cy] = t.centre as Pt
    const [w, d] = t.size as Pt
    cast(rect(cx, cy, w, d, -(t.bearing as number)).slice(0, 4), t.h as number)
  }
  for (let i = 0; i < trees.length; i += TREE_STRIDE) {
    const [x, y, r] = trees.slice(i, i + 3)
    // Only what stands through the whole window casts a baked shadow (above).
    if (trees[i + 5] > WINDOW[0] || trees[i + 6] < WINDOW[1]) continue
    cast(
      [0, 1, 2, 3, 4, 5].map(
        (k) => [x + Math.cos(k * 1.047) * r, y + Math.sin(k * 1.047) * r] as Pt,
      ),
      r * 2.6,
    )
  }
  const soft = blur(shadow, g.width, g.height, 0.8)

  for (const g of ASYLUM_GROVES) {
    const [gx, gy] = projection.forward(...g)
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4
      const rr = 3 + (k % 3) * 5
      courtyardTrees.push({ at: [gx + Math.cos(a) * rr, gy + Math.sin(a) * rr] })
    }
  }
  for (const g of VESTALS_GROVE) {
    const [gx, gy] = projection.forward(...g)
    for (let k = 0; k < 5; k++)
      courtyardTrees.push({
        at: [
          gx + Math.cos(k * 2.4) * (2 + k * 1.3),
          gy + Math.sin(k * 2.4) * (2 + k * 1.3),
        ],
      })
  }
  courtyardTrees.push(...quarterTrees)
  const fab = new Float32Array(fabric)
  for (const t of farmTrees) tree(t.at[0], t.at[1], t.r, t.kind)
  for (const {
    at: [x, y],
    years,
    kind,
    r,
  } of courtyardTrees)
    tree(x, y, r ?? 2.5 + rand() * 1.5, kind ?? TREE.mixed, years)
  // Those on its banks were felled for the digging, and stand again on the new ground; none on its quay.
  for (let i = 0, n = trees.length; i < n; i += TREE_STRIDE) {
    const [x, y, r, z, kind, first, last] = trees.slice(i, i + TREE_STRIDE)
    const dug = dugTo([x, y])
    if (!dug || last < dug.from || first >= dug.from) continue
    if (dug.out >= dug.walk + 1 && Math.abs(dug.z - z) < 0.1) continue
    trees[i + 6] = dug.from - 1
    if (dug.out >= dug.walk + 1) trees.push(x, y, r, round(dug.z), kind, dug.from, last)
  }
  // Nor does one outlast the filling of the ditch it stood in.
  for (let i = 0; i < trees.length; i += TREE_STRIDE)
    if (filled.has(idx(trees[i], trees[i + 1])))
      trees[i + 6] = Math.min(trees[i + 6], FANTI.filling - 1)
  // The grove round it, thinning out into the fields (`BASIN_GROVE`): its first rows are the
  // basin's own (engine basin.ts), and it keeps to the basin's side of the road on its north.
  const sown = mulberry32(BASIN_GROVE.seed)
  for (const mo of banked) {
    const { d, centre, size, axis } = mo.design!
    if (!('grove' in d) || !d.grove) continue
    const { from } = d.grove as { from: number }
    const { step, reach, share } = BASIN_GROVE
    const { walk } = d.pool!
    const [U, V] = [size[0] / 2 + walk + reach, size[1] / 2 + walk + reach]
    for (let v = -V; v < size[1] / 2 + walk; v += step)
      for (let u = -U; u < U; u += step) {
        const [du, dv, roll, big, sort] = [sown(), sown(), sown(), sown(), sown()]
        const [a, b] = [u + (du - 0.5) * step, v + (dv - 0.5) * step]
        const p: Pt = [
          centre[0] + axis[1] * a + axis[0] * b,
          centre[1] - axis[0] * a + axis[1] * b,
        ]
        const off = outside(p, centre, size, axis) - walk
        if (off < 1 || off > reach || roll > share * (1 - off / reach) ** 0.7) continue
        const r = 2.1 + big * 1.6
        if (
          streetGrid.nearest(p).d < 9 ||
          monumentGrid.nearest(p).d < 6 ||
          insideMonument(p) ||
          lots.near(p, r) ||
          placed.near(p, r) ||
          toPath(p) < 4 ||
          m.fields.toLane(p) < 3
        )
          continue
        const kind = sort < 0.3 ? TREE.pine : sort < 0.75 ? TREE.oak : TREE.mixed
        const z = dugTo(p)?.z ?? at(p[0], p[1])
        trees.push(round(p[0]), round(p[1]), round(r), round(z), kind, from, 100000)
      }
  }
  const tre = new Float32Array(trees)
  // Where the bridges land on the Tiber Island, so its embankment opens for them: each
  // bridge end on its shore, the way onto the island, and half the deck's width, from
  // the bridge's first year to its last. A phase of the island's design for each, carrying
  // the landings standing by then.
  const landings: { from: number; to: number; at: Pt; onto: Pt; half: number }[] = []
  if (shoreAt >= 0) {
    const shore = m.riverRings[shoreAt]
    for (const mo of monuments) {
      if (mo.kind !== 'bridge' || !mo.design) continue
      const { centre, size, axis } = mo.design
      for (const s of [-1, 1]) {
        const at: Pt = [
          centre[0] + (axis[0] * s * size[1]) / 2,
          centre[1] + (axis[1] * s * size[1]) / 2,
        ]
        if (distToRing(at, shore) > 6) continue
        const onto: Pt = [axis[0] * s, axis[1] * s]
        if (!inRing([at[0] + onto[0] * 8, at[1] + onto[1] * 8], shore)) continue
        const [from, to] = dates(m.places.get(mo.id)).years
        landings.push({
          from,
          to,
          at: [round(at[0]), round(at[1])],
          onto,
          half: size[0] / 2,
        })
      }
    }
  }
  const landingPhases = (phases: ({ from: number } & Record<string, unknown>)[]) => {
    const standing = (y: number) => landings.filter((l) => l.from <= y && y <= l.to)
    const froms = [
      ...new Set([
        ...phases.map((ph) => ph.from),
        ...landings.flatMap((l) => [l.from, ...(l.to < WINDOW[1] ? [l.to + 1] : [])]),
      ]),
    ]
    return {
      phases: froms
        .sort((a, b) => a - b)
        .map((from) => ({
          ...Object.assign({}, ...phases.filter((ph) => ph.from <= from)),
          from,
          landings: standing(from),
        })),
    }
  }
  const bin = Buffer.concat([Buffer.from(fab.buffer), Buffer.from(tre.buffer)])
  // The engine raises a monument from its design alone: one without is not drawn.
  const undesigned = monuments.filter((mo) => !mo.design).map((mo) => mo.id)
  if (undesigned.length)
    console.log(`model: no design for ${undesigned.join(', ')}; not drawn (designs.ts)`)
  writeFileSync(join(m.out, 'model.bin'), bin)
  // Where the roads of earth and the lanes meet a stream they go down through it.
  const whole = worn.reduce<{ pts: Pt[]; years: [number, number]; half: number }[]>(
    (all, { pts, years, wide }) => {
      const last = all[all.length - 1]
      const end = last?.pts[last.pts.length - 1]
      if (end && end[0] === pts[0][0] && end[1] === pts[0][1]) {
        last.pts.push(...pts.slice(1))
        last.years = [Math.max(last.years[0], years[0]), Math.min(last.years[1], years[1])]
      } else all.push({ pts: [...pts], years, half: 1.7 + wide })
      return all
    },
    [],
  )
  const forded = fords(
    [
      ...whole,
      ...[...m.streets.filter((l) => l.earth).map((l) => l.pts), ...m.landings].map(
        (pts) => ({ pts, years: [-100000, 100000] as [number, number], half: 4.2 }),
      ),
    ],
    ribbons.filter((r) => r.kind === 'stream' && !r.walled),
  )
  console.log(
    `model: ${worn.length} stretches of lane outside the wall, ${forded.length} fords`,
  )
  writeFileSync(
    join(m.out, 'model.json'),
    JSON.stringify({
      _comment:
        'The model of Rome (pipeline/src/rome/model.ts). Plane metres; heights are ground metres above sea level, before the terrain’s vertical exaggeration. model.bin: fabric (its lot’s corners: front left, front right, back right, back left, x and y each; wall height; base; the last year it stands; kind; roof; its building’s tone; the first year it stands) × fabricCount, then trees (x, y, radius, base, kind, first year, last year) × treeCount, float32.',
      waterLevel: round(waterLevel),
      fabricCount: fab.length / FABRIC_STRIDE,
      treeCount: tre.length / TREE_STRIDE,
      river: m.riverRings.map((r) => r.map(([x, y]) => [round(x), round(y)])),
      riverCourse: m.riverCourse.map(([x, y]) => [round(x), round(y)]),
      ribbons: [...ribbons.flatMap(endedAtBasins), ...forded].map((r) => ({
        ...r,
        pts: r.pts.map(([x, y, ...q]) => [
          round(x),
          round(y),
          ...q.map((v) => round(v, 100)),
        ]),
      })),
      monuments: monuments.map((mo) => ({
        ...mo,
        rings: mo.rings.map((r) => r.map(([x, y]) => [round(x), round(y)])),
        base: round(mo.base),
        faces: facing(mo).map((v) => round(v)),
        ...dates(m.places.get(mo.id)),
        stone: STONE_OF[mo.id]?.map(({ from, stone }) => ({ from, stone })),
        design: mo.design && {
          ...placedDesign(mo.design, facing(mo)),
          ...mo.extra,
          ...(mo.kind === 'island' && landingPhases(mo.design.d.phases ?? [])),
          // The water's surface over its ground, for what stands in the river; at a
          // quay, as it is seen there, painted on the bed.
          water: round(waterLevel - mo.base),
        },
      })),
      // The tombs along the roads, generated: designs as designs.ts gives them.
      roadTombs,
      farms,
      // The Servian Wall (`WALL`): its curtain in runs between the gates, each point
      // x, y, the ground outside and inside its faces and its walk; its gates, each
      // with the way out of the city; the agger's towers; and its build.
      wall,
      gates,
      towers,
      engines: { from: ENGINES.from, bay: ENGINES.bay, bays: engines },
      wallBuild: { ...WALL, decay: WALL_DECAY },
      // The retaining walls round the levelled sites: each a line along its edge at the
      // site's level, with the wall's height at each point, and its monument's years.
      retaining,
      // The rock faces, sculpted (crag.ts): each a grid of heights in centimetres over the
      // sea, `across` to a row, on the building's axes.
      crags,
      // The quays along the river port (wharf.ts): each the top of its wall, x, y and the
      // height, the river on its left, with its record's years and which ends stand free.
      wharves: m.wharves.map((w) => ({
        id: w.id,
        free: w.free,
        years: dates(m.places.get(w.id)).years,
        line: w.line.map((q) => q.map((v) => round(v, 100))),
      })),
      // The aqueducts, laid out (aqueducts.ts): each channel's years, bottom to top,
      // and the course in runs of arcade, wall and shafts.
      aqueducts: aqueducts.map(({ course, runs }) => ({
        id: course.id,
        size: course.size,
        ...(course.staged && { staged: true }),
        ...(course.replaced && {
          replaced: course.replaced.map((q) => ({
            ...q,
            at: projection.forward(...q.at).map((v) => round(v)),
          })),
        }),
        channels: course.channels.map((ch) => {
          const {
            burnt: _burnt,
            spans: _spans,
            held: _held,
            ...d
          } = dates(m.places.get(ch.id))
          const from = Math.max(d.years[0], ch.from ?? -Infinity)
          return { id: ch.id, h: ch.h, years: [from, d.years[1]], unfinished: d.unfinished }
        }),
        runs: runs.map((r) => ({
          kind: r.kind,
          pts: r.pts.map((q) => q.map((v) => round(v))),
        })),
      })),
      // The basins at the main streets' corners (furniture.ts).
      furniture,
      // The open plots between the houses, each for its use (plots.ts), and the warehouses'
      // gateways: the middle of each at its wall's face, along it, its level and its years.
      plots: plotsOf,
      fields,
      bounds: boundsOf,
      gateways,
      // The shrines of the crossroads (shrines.ts).
      shrines,
      // The generated streets: the main ones, for reference, and the local ones, which
      // the engine wears into the ground (engine lanes.ts).
      streets: {
        main: city.mains.map((l) => l.map(([x, y]) => [round(x), round(y)])),
        local: city.locals.map((l) => l.map(([x, y]) => [round(x), round(y)])),
        worn: worn.map(({ pts, years, wide }) => ({
          pts: pts.map(([x, y]) => [round(x), round(y)]),
          years,
          ...(wide && { wide }),
        })),
        // The quarters built wall to wall: the ground round their houses is trodden bare.
        packed: QUARTERS.filter((q) => !q.green).map((q) =>
          grow(quarterRing(q.ring), PACKED_PAST).map(([x, y]) => [round(x), round(y)]),
        ),
      },
    }),
  )
  console.log(
    `model: ${monuments.length} buildings known, ${city.mains.length} main streets and ${city.locals.length} local ones generated, ${city.blocks} blocks, ${furniture.basins.length} street basins, ${city.baths.length} small baths, ${shrines.length} shrines (${Object.entries(
      SHRINE,
    )
      .map(([k, f]) => `${shrines.filter((s) => s[3] === f).length} ${k}`)
      .join(
        ', ',
      )}), ${fab.length / FABRIC_STRIDE} buildings, ${tre.length / TREE_STRIDE} trees, the wall in ${wall.length} runs with ${gates.length} gates and ${towers.length} towers, water at ${waterLevel.toFixed(1)} m`,
  )
  // The footprints drawn for monuments with no surveyed outline, for picking.
  // The wall is picked along its course: a band its width, out one side and back.
  const wallPick: Pt[] = [
    ...ring.slice(0, N).map((p, i) => {
      const n = outward(i)
      return [p[0] + n[0] * face, p[1] + n[1] * face] as Pt
    }),
    ...ring
      .slice(0, N)
      .map((p, i) => {
        const n = outward(i)
        return [p[0] - n[0] * face, p[1] - n[1] * face] as Pt
      })
      .reverse(),
  ]
  const drawn = [
    ...monuments.filter((mo) => mo.approx).map((mo) => ({ id: mo.id, ring: mo.rings[0] })),
    ...ribbons
      .filter((r) => r.kind === 'stream' && m.places.get(r.id!)?.kind === 'river')
      .map((r) => ({ id: r.id!, ring: ribbonRing(r, STREAM_PICK_M) })),
    ...(m.places.has('murus-servii-tullii')
      ? [{ id: 'murus-servii-tullii', ring: [...wallPick, wallPick[0]] }]
      : []),
    // An aqueduct's arcade opens the aqueduct it was built for.
    ...aqueducts.flatMap(({ course }, n) =>
      aqueductBands
        .filter((_, k) => bandOf[k] === n)
        .map((ring) => ({ id: course.id, ring })),
    ),
  ]
  // The footprints the streets are kept off (plate.ts): the known buildings, but not
  // the bridges and the island they cross, nor the open squares; and only those that
  // stood throughout, since the plate is the same every year: a street runs on where a
  // building is not yet begun, or gone, and one standing covers it itself.
  const covered = monuments
    .filter(
      (mo) =>
        mo.clear !== false &&
        mo.kind !== 'bridge' &&
        yearsOf(mo.id)[0] <= WINDOW[0] &&
        yearsOf(mo.id)[1] >= WINDOW[1] &&
        mo.design?.d.model !== 'square' &&
        mo.design?.d.model !== 'quay',
    )
    .map((mo) => mo.rings[0])
  // The Forum's square, painted on the board (plate.ts): its outline, its paving by
  // year, and its length, from Caesar's rostra to his temple, which face each other
  // down it; its slabs are laid along it.
  const [ra, dv] = [m.places.get('rostra'), m.places.get('aedes-divi-iulii')].map(
    (p) => p && projection.forward(...p.location),
  )
  const length = ra && dv ? Math.atan2(dv[1] - ra[1], dv[0] - ra[0]) : 0
  const square = forumHull.length > 2 && {
    ring: [...forumHull, forumHull[0]],
    paving: FORUM_PAVING,
    axis: [Math.cos(length), Math.sin(length)] as Pt,
  }
  // The ground dug inside the map's years, over the rest, now that is done (dug.ts).
  // The agger's ditch at its south end, half filled and then level (`FANTI`).
  const refilled = (
    [
      [[FANTI.filling, FANTI.filled - 1], 0.5],
      [[FANTI.filled, WINDOW[1]], 1],
    ] as [[number, number], number][]
  ).map(([years, share]) =>
    patchGround(
      g,
      `ditch-${years[0]}`,
      years,
      filled,
      (k, to) => ground[k] + (to - ground[k]) * share,
    ),
  )
  const changes: GroundChange[] = dry.map(({ from, cells }) =>
    patchGround(g, `stream-${from}`, [from, WINDOW[1]], cells, (_, to) => to),
  )
  /** The ground as it is from a year on, the beds of the streams gone by then filled in. */
  const landFrom = (year: number) => {
    const land = ground.slice()
    for (const { from, cells } of dry)
      if (from <= year) for (const [k, z] of cells) land[k] = z
    return land
  }
  const dug = monuments.flatMap((mo) => {
    const { d, centre, size, axis } = mo.design ?? {}
    if (!d?.pool && !d?.fill) return []
    if (typeof d.level !== 'number')
      throw new Error(`designs.ts: ${mo.id}'s basin needs a level`)
    const years = yearsOf(mo.id) as [number, number]
    const others = sites.filter((o) => yearsOf(o.id)[1] >= years[0])
    const kept = (p: Pt) =>
      others.some((o) => inRing(p, o.rings[0]) || distToRing(p, o.rings[0]) < g.texel)
    if (d.fill) {
      const site = { id: mo.id, until: years[1], centre, size, axis, fill: d.fill }
      return [raiseGround(g, ground, site as Parameters<typeof raiseGround>[2], kept)]
    }
    const site = { id: mo.id, years, centre, size, axis, level: d.level, basin: d.pool }
    return [digBasin(g, landFrom(years[0]), site as Parameters<typeof digBasin>[2], kept)]
  })
  changes.push(...dug, ...refilled)
  // The river's bed, drawn under the water's own surface (engine river.ts), which lies
  // clear of it out to the end of the level strand. Everything above stands on `ground`,
  // at the water's level there.
  const png = new Uint8Array(g.width * g.height * 4)
  for (let i = 0; i < ground.length; i++) {
    const off = m.water[i]
    const bed =
      off < STRAND_M[0] && ground[i] <= waterLevel
        ? BED.edge * (1 - smoothstep(0, STRAND_M[0], off)) +
          BED.deep * (1 - smoothstep(-BED.over, 0, off))
        : 0
    const cm = Math.max(0, Math.min(65535, Math.round((ground[i] - bed) * 100)))
    png[i * 4] = cm >> 8
    png[i * 4 + 1] = cm & 255
    png[i * 4 + 3] = 255
  }

  return {
    png,
    changes,
    waterLevel,
    shadow: soft,
    drawn,
    mains: city.mains,
    covered,
    square,
  }
}

/** ground.png: heights in centimetres, high byte red, low byte green. */
export async function writeGround(
  out: string,
  png: Uint8Array,
  width: number,
  height: number,
) {
  await sharp(png, { raw: { width, height, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(join(out, 'ground.png'))
}

/**
 * When a monument stands in the model: its years, and each span within them when it
 * was building or lay burnt (the conditions that are not `standing`), in order, with
 * what works rebuilding it kept of it; the engine builds each (buildModel.ts). The
 * aqueducts' channels take the spans run together (`unfinished`). Astronomical years.
 * A building may be part-built more than once in the window — the Capitol's temple
 * standing, burnt in 83 BCE, rising again and dedicated in 69 — and each spell is its own.
 */
function dates(p: Place | undefined) {
  if (!p) return { years: [-10000, 10000], unfinished: null, burnt: false, spans: [] }
  const weak = p.condition.filter((c) => c.value !== 'standing')
  return {
    years: [p.from.year, p.to.year],
    // Works still going on where the sources have been read to: they stay as they were.
    held: weak.find((c) => c.value !== 'burnt' && unread(c.to))?.to.year,
    unfinished: weak.length
      ? [Math.min(...weak.map((c) => c.from.year)), Math.max(...weak.map((c) => c.to.year))]
      : null,
    // A shell left by fire, not works in progress, when fire is all it suffered.
    burnt: weak.length > 0 && weak.every((c) => c.value === 'burnt'),
    spans: weak
      .map((c) => ({
        kind:
          c.value === 'burnt'
            ? 'burnt'
            : c.value === 'being finished'
              ? 'finishing'
              : 'works',
        years: [c.from.year, c.to.year],
        ...(c.kept && { kept: c.kept }),
      }))
      .sort((x, y) => x.years[0] - y.years[0]),
  }
}

/**
 * A design as the engine takes it (buildModel.ts `Monument.design`): its own fields, and
 * where it stands — centre and size in plane metres, and the way its front faces,
 * radians clockwise from north: the design's, or its axis towards the point it
 * faces (`facing`).
 */
function placedDesign(
  p: { d: Design; centre: Pt; size: Pt; bearing: number | null; axis: Pt; drop: number },
  faces: Pt,
) {
  const {
    why: _,
    at: __,
    size: ___,
    bearing: ____,
    atLocal: _____,
    level: ______,
    ...fields
  } = p.d
  let bearing = p.bearing
  if (bearing === null) {
    const toward =
      (faces[0] - p.centre[0]) * p.axis[0] + (faces[1] - p.centre[1]) * p.axis[1]
    const s = toward < 0 ? -1 : 1
    bearing = Math.atan2(p.axis[0] * s, p.axis[1] * s)
  }
  return {
    ...fields,
    centre: p.centre.map((v) => round(v)),
    size: p.size.map((v) => round(v)),
    bearing: Math.round(bearing * 1e4) / 1e4,
    // How far its foundations run below its ground to the lowest ground under it.
    drop: round(p.drop),
  }
}

// --- geometry helpers ---------------------------------------------------------------------

function ringArea(r: Pt[]) {
  let s = 0
  for (let i = 0; i + 1 < r.length; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]
  return s / 2
}

/** A lot's area, m²: its corners need not come back to the first. */
const lotArea = (r: Pt[]) =>
  Math.abs(ringArea([...r, r[0]].map(([x, y]) => [x - r[0][0], y - r[0][1]] as Pt)))

/** The smallest rectangle round a ring, by its edges' directions: centre, its long axis (a unit vector), and its sides. */
export function orientedBox(r: Pt[]) {
  let best = { area: Infinity, cx: 0, cy: 0, axis: [0, 1] as Pt, long: 0, short: 0 }
  for (let i = 0; i + 1 < r.length; i++) {
    const a = Math.atan2(r[i + 1][1] - r[i][1], r[i + 1][0] - r[i][0])
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const us = r.map(([x, y]) => x * c + y * s)
    const vs = r.map(([x, y]) => -x * s + y * c)
    const [u0, u1, v0, v1] = [
      Math.min(...us),
      Math.max(...us),
      Math.min(...vs),
      Math.max(...vs),
    ]
    const area = (u1 - u0) * (v1 - v0)
    if (area < best.area) {
      const [mu, mv] = [(u0 + u1) / 2, (v0 + v1) / 2]
      const alongU = u1 - u0 >= v1 - v0
      best = {
        area,
        cx: mu * c - mv * s,
        cy: mu * s + mv * c,
        axis: alongU ? [c, s] : [-s, c],
        long: Math.max(u1 - u0, v1 - v0),
        short: Math.min(u1 - u0, v1 - v0),
      }
    }
  }
  return best
}

const round = (v: number, k = 10) => Math.round(v * k) / k

/** Shops behind a design's porticoes: how deep, on which sides, and where down the right side they start and end. */
interface Shops {
  depth: number
  sides: boolean[]
  from?: number
  to?: number
}

/** A terrace's stair as its design has it: across, along from head to foot, and its fall. */
interface Stair {
  u: [number, number]
  v: [number, number]
  fall: number
}

/** A road up along a precinct's front to its gate (the engine's `Porticus.ramp`). */
interface Ramp {
  w: number
  landing: number
}

/** A house's frontage in a row on a temple's old ground, and the passage after some, metres. */
const ROW = { front: [6.5, 11], least: 5.5, passage: 1.4, passages: 0.3 }

/**
 * A row of houses along a line, on its left: each its corners, its front first and
 * anticlockwise. They fill the line, the last taking what is left over.
 */
export function rowOf(a: Pt, b: Pt, depth: Pt, draw: () => number): Pt[][] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  const [du, dv] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
  const on = (s: number, d: number): Pt => [a[0] + du * s - dv * d, a[1] + dv * s + du * d]
  const out: Pt[][] = []
  for (let s = 0; L - s >= ROW.least;) {
    let w = ROW.front[0] + (ROW.front[1] - ROW.front[0]) * draw()
    if (L - s - w < ROW.least + ROW.passage) w = Math.min(L - s, ROW.front[1] + 1.5)
    const deep = depth[0] + (depth[1] - depth[0]) * draw()
    out.push([on(s, 0), on(s + w, 0), on(s + w, deep), on(s, deep)])
    s += w + (draw() < ROW.passages ? ROW.passage : 0)
  }
  return out
}

/**
 * The box a building stands in at first, across and along from its site's middle, and the
 * year it leaves it, where that box reaches out of its site (`size`); else nothing.
 */
export function firstBeyond(d: Design): { box: Pt[]; to: number } | undefined {
  const moves = d.phases?.filter((ph) => ph.offset || ph.extent).map((ph) => ph.from)
  const [ou, ov] = (d.offset as Pt | undefined) ?? [0, 0]
  if (!d.extent || !d.size || !moves?.length) return undefined
  const [w, l] = [d.extent[0] / 2, d.extent[1] / 2]
  if (Math.abs(ou) + w <= d.size[0] / 2 && Math.abs(ov) + l <= d.size[1] / 2)
    return undefined
  const box: Pt[] = [
    [ou - w, ov - l],
    [ou + w, ov - l],
    [ou + w, ov + l],
    [ou - w, ov + l],
  ]
  return { box, to: Math.min(...moves) }
}

/**
 * A design's footprint: its box, `size` across and along round `centre`, with the
 * shops behind its porticoes on the sides it has them (front, right, back, left), and
 * the open ground (`approach`) or the covered way (`gallery`) before its front.
 */
function footprint(d: Design, centre: Pt, size: Pt, axis: Pt) {
  const right: Pt = [axis[1], -axis[0]]
  const shops = (d as { shops?: Shops }).shops
  const margin = [0, 1, 2, 3].map((i) => (shops?.sides[i] ? shops.depth : 0))
  margin[0] += d.approach ?? 0
  margin[0] += (d as { gallery?: { depth?: number } }).gallery?.depth ?? 0
  const [du, dv] = [(margin[1] - margin[3]) / 2, (margin[0] - margin[2]) / 2]
  const [w, l] = [size[0] + margin[1] + margin[3], size[1] + margin[0] + margin[2]]
  const mid: Pt = [
    centre[0] + right[0] * du + axis[0] * dv,
    centre[1] + right[1] * du + axis[1] * dv,
  ]
  let ring = rect(mid[0], mid[1], w, l, Math.atan2(axis[1], axis[0]) - Math.PI / 2)
  if (d.shape)
    ring = [...d.shape, d.shape[0]].map(([u, v]): Pt => [
      centre[0] + right[0] * u + axis[0] * v,
      centre[1] + right[1] * u + axis[1] * v,
    ])
  const ramp = (d as { ramp?: Ramp; propylon?: { w: number } }).ramp
  if (ramp) {
    // The road up along its front, from its left corner to past its gate.
    const [x, y, v1] = [size[0] / 2, size[1] / 2, size[1] / 2 + 0.9 + ramp.w]
    const u2 = ((d as { propylon?: { w: number } }).propylon?.w ?? 8) / 2 + 1
    ring = [
      [-x, -y],
      [x, -y],
      [x, y],
      [u2, y],
      [u2, v1],
      [-x, v1],
      [-x, -y],
    ].map(([u, v]): Pt => [
      centre[0] + right[0] * u + axis[0] * v,
      centre[1] + right[1] * u + axis[1] * v,
    ])
  }
  if (shops?.to !== undefined && shops.sides[1]) {
    // Shops down the right side that stop short of its ends: a notch at each corner.
    const [x, y, u1] = [size[0] / 2, size[1] / 2, size[0] / 2 + shops.depth]
    ring = [
      [-x - margin[3], -y - margin[2]],
      [x, -y - margin[2]],
      [x, shops.from ?? -y - margin[2]],
      [u1, shops.from ?? -y - margin[2]],
      [u1, shops.to],
      [x, shops.to],
      [x, y + margin[0]],
      [-x - margin[3], y + margin[0]],
      [-x - margin[3], -y - margin[2]],
    ].map(([u, v]): Pt => [
      centre[0] + right[0] * u + axis[0] * v,
      centre[1] + right[1] * u + axis[1] * v,
    ])
  }
  return { mid, w, l, ring }
}

function rect(cx: number, cy: number, w: number, d: number, angle: number): Pt[] {
  const [c, s] = [Math.cos(angle), Math.sin(angle)]
  const pts: Pt[] = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c])
  return [...pts, pts[0]]
}

function inRing([x, y]: Pt, ring: Pt[]) {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

function segDist(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
  )
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1])
}

/** A fixed number in [0, 1) for a place, so a seeded choice does not depend on the build's order. */
function hash2(x: number, y: number) {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
  return v - Math.floor(v)
}

function distToRing(p: Pt, ring: Pt[]) {
  let d = Infinity
  for (let i = 0; i + 1 < ring.length; i++)
    d = Math.min(d, segDist(p, ring[i], ring[i + 1]))
  return d
}

/** The point of a ring's outline nearest `p`. */
function nearestOnRing(p: Pt, ring: Pt[]): Pt {
  let best: { q: Pt; d: number } = { q: ring[0], d: Infinity }
  for (let i = 0; i + 1 < ring.length; i++) {
    const [a, b] = [ring[i], ring[i + 1]]
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const along = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)
    const t = Math.max(0, Math.min(1, along))
    const q: Pt = [a[0] + dx * t, a[1] + dy * t]
    const d = Math.hypot(p[0] - q[0], p[1] - q[1])
    if (d < best.d) best = { q, d }
  }
  return best.q
}

function bounds(ring: Pt[], pad: number): [number, number, number, number] {
  return [
    Math.min(...ring.map((p) => p[0])) - pad,
    Math.min(...ring.map((p) => p[1])) - pad,
    Math.max(...ring.map((p) => p[0])) + pad,
    Math.max(...ring.map((p) => p[1])) + pad,
  ]
}

/** A ring pushed out from its centre by `m` metres. */
function grow(ring: Pt[], m: number): Pt[] {
  const cx = ring.reduce((s, q) => s + q[0], 0) / ring.length
  const cy = ring.reduce((s, q) => s + q[1], 0) / ring.length
  return ring.map(([x, y]) => {
    const l = Math.hypot(x - cx, y - cy) || 1
    return [x + ((x - cx) / l) * m, y + ((y - cy) / l) * m]
  })
}

function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: Pt, a: Pt, b: Pt) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: Pt[]) => {
    const out: Pt[] = []
    for (const q of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], q) <= 0)
        out.pop()
      out.push(q)
    }
    return out.slice(0, -1)
  }
  return [...half(p), ...half([...p].reverse())]
}

/** Adds a ring's coverage to a grid, 2×2 samples a texel, capped at 1. */
function fill(f: Float32Array, g: ModelInput['grid'], ring: Pt[]) {
  const ys = ring.map((p) => p[1])
  const r0 = Math.max(0, Math.floor((g.y1 - Math.max(...ys)) / g.texel))
  const r1 = Math.min(g.height - 1, Math.ceil((g.y1 - Math.min(...ys)) / g.texel))
  for (let r = r0; r <= r1; r++)
    for (const sy of [0.25, 0.75]) {
      const y = g.y1 - (r + sy) * g.texel
      const xs: number[] = []
      for (let i = 0; i + 1 < ring.length; i++) {
        const [a, b] = [ring[i], ring[i + 1]]
        if (a[1] > y !== b[1] > y)
          xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]))
      }
      xs.sort((p, q) => p - q)
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (const sx of [0.25, 0.75]) {
          const c0 = Math.max(0, Math.ceil((xs[k] - g.x0) / g.texel - sx))
          const c1 = Math.min(g.width - 1, Math.floor((xs[k + 1] - g.x0) / g.texel - sx))
          for (let c = c0; c <= c1; c++)
            f[r * g.width + c] = Math.min(1, f[r * g.width + c] + 0.25)
        }
    }
}

/** Segments bucketed on a grid, for the nearest one to a point. */
/** A straight line's points without those between its ends. */
const straight = (l: Pt[]): Pt[] => [l[0], l[l.length - 1]]

const segmentsOf = (lines: Pt[][], size: number) =>
  new SegmentGrid(
    lines.flatMap((l) => l.slice(1).map((q, i) => [l[i], q] as [Pt, Pt])),
    size,
  )

class SegmentGrid {
  private cells = new Map<string, [Pt, Pt][]>()
  private size: number
  constructor(segs: [Pt, Pt][], size: number) {
    this.size = size
    for (const s of segs) {
      const [x0, x1] = [Math.min(s[0][0], s[1][0]), Math.max(s[0][0], s[1][0])]
      const [y0, y1] = [Math.min(s[0][1], s[1][1]), Math.max(s[0][1], s[1][1])]
      for (let i = Math.floor(x0 / size); i <= Math.floor(x1 / size); i++)
        for (let j = Math.floor(y0 / size); j <= Math.floor(y1 / size); j++) {
          const k = `${i},${j}`
          const list = this.cells.get(k) ?? []
          list.push(s)
          this.cells.set(k, list)
        }
    }
  }
  nearest(p: Pt): { d: number; seg?: [Pt, Pt] } {
    let best: { d: number; seg?: [Pt, Pt] } = { d: Infinity }
    const [ci, cj] = [Math.floor(p[0] / this.size), Math.floor(p[1] / this.size)]
    for (let i = ci - 1; i <= ci + 1; i++)
      for (let j = cj - 1; j <= cj + 1; j++)
        for (const s of this.cells.get(`${i},${j}`) ?? []) {
          const d = segDist(p, s[0], s[1])
          if (d < best.d) best = { d, seg: s }
        }
    return best
  }
}

/** Points with a radius, bucketed, for "is anything within r of here". */
class SpatialHash {
  private cells = new Map<string, [number, number, number][]>()
  private size: number
  constructor(size: number) {
    this.size = size
  }
  add(p: Pt, r: number) {
    const k = `${Math.floor(p[0] / this.size)},${Math.floor(p[1] / this.size)}`
    const list = this.cells.get(k) ?? []
    list.push([p[0], p[1], r])
    this.cells.set(k, list)
  }
  near(p: Pt, r: number) {
    const [ci, cj] = [Math.floor(p[0] / this.size), Math.floor(p[1] / this.size)]
    for (let i = ci - 2; i <= ci + 2; i++)
      for (let j = cj - 2; j <= cj + 2; j++)
        for (const [x, y, rr] of this.cells.get(`${i},${j}`) ?? [])
          if (Math.hypot(x - p[0], y - p[1]) < r + rr) return true
    return false
  }
}

/** Footprints by the cells their bounds cross: whether a point is in one, or near. */
class FootprintGrid {
  private cells = new Map<string, Pt[][]>()
  private size: number
  constructor(size: number) {
    this.size = size
  }
  add(ring: Pt[]) {
    const closed = [...ring, ring[0]]
    const [x0, y0, x1, y1] = bounds(closed, 0)
    for (let i = Math.floor(x0 / this.size); i <= Math.floor(x1 / this.size); i++)
      for (let j = Math.floor(y0 / this.size); j <= Math.floor(y1 / this.size); j++) {
        const k = `${i},${j}`
        const list = this.cells.get(k) ?? []
        list.push(closed)
        this.cells.set(k, list)
      }
  }
  near(p: Pt, r: number) {
    const [ci, cj] = [Math.floor(p[0] / this.size), Math.floor(p[1] / this.size)]
    for (let i = ci - 1; i <= ci + 1; i++)
      for (let j = cj - 1; j <= cj + 1; j++)
        for (const ring of this.cells.get(`${i},${j}`) ?? [])
          if (inRing(p, ring) || distToRing(p, ring) < r) return true
    return false
  }
}

/**
 * The kind a lot of the generated city is drawn as. The renderer opens shops on the
 * front of flats: a part that fronts its yard or court is a back building, with none.
 */
function frontKind(l: { kind: number; inner?: boolean }) {
  return l.inner && l.kind === LOT_KIND.flats ? LOT_KIND.back : l.kind
}

/** The stretches of a line that lie outside a ring, resampled every metre. */
function outsideRing(line: Pt[], ring: Pt[]): Pt[][] {
  if (!line.some((p, i) => i > 0 && crossesRing(line[i - 1], p, ring))) return [line]
  const out: Pt[][] = []
  let run: Pt[] = []
  const flush = () => {
    if (run.length > 1) out.push(run)
    run = []
  }
  for (let i = 0; i < line.length; i++) {
    const [a, b] = [line[i], line[i + 1] ?? line[i]]
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])))
    for (let k = 0; k < n; k++) {
      const p: Pt = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]
      if (inRing(p, ring)) flush()
      else run.push(p)
    }
  }
  flush()
  return out
}

/** Whether the segments a–b and c–d cross. */
function crosses(a: Pt, b: Pt, c: Pt, d: Pt) {
  const side = (p: Pt, q: Pt, r: Pt) =>
    (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0
  return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)
}

/** Whether a segment runs into a ring, looked at every metre. */
function crossesRing(a: Pt, b: Pt, ring: Pt[]) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])))
  for (let k = 0; k <= n; k++)
    if (inRing([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], ring))
      return true
  return false
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Values round a ring smoothed along it, sigma in points. */
function smoothCyclic(v: number[], sigma: number) {
  const rad = Math.ceil(sigma * 3)
  const k = Array.from({ length: 2 * rad + 1 }, (_, i) =>
    Math.exp(-((i - rad) ** 2) / (2 * sigma * sigma)),
  )
  const sum = k.reduce((a, b) => a + b, 0)
  return v.map((_, i) => {
    let s = 0
    for (let o = -rad; o <= rad; o++) s += v[(i + o + v.length) % v.length] * k[o + rad]
    return s / sum
  })
}

/** A separable Gaussian blur, sigma in texels. */
function blur(src: Float32Array, w: number, hgt: number, sigma: number) {
  const rad = Math.ceil(sigma * 3)
  const k = Array.from({ length: 2 * rad + 1 }, (_, i) =>
    Math.exp(-((i - rad) ** 2) / (2 * sigma * sigma)),
  )
  const pass = (a: Float32Array, horizontal: boolean) => {
    const b = new Float32Array(a.length)
    for (let r = 0; r < hgt; r++)
      for (let c = 0; c < w; c++) {
        let s = 0
        let ws = 0
        for (let i = -rad; i <= rad; i++) {
          const cc = horizontal ? c + i : c
          const rr = horizontal ? r : r + i
          if (cc < 0 || rr < 0 || cc >= w || rr >= hgt) continue
          s += a[rr * w + cc] * k[i + rad]
          ws += k[i + rad]
        }
        b[r * w + c] = s / ws
      }
    return b
  }
  return pass(pass(src, true), false)
}
