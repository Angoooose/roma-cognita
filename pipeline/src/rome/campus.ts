/**
 * What crosses the grass of the Campus Martius (DESIGN.md §7.7): its streams, cut into the
 * ground, the old flood channels across it, the paths trodden over the turf, the walks of
 * the Mausoleum's grove, and how wet it lies, with the reeds and willows that follow. The
 * engine draws the streams, paths and walks (campus.ts there) and its grass (grass.ts).
 *
 * The streams' lines are from their records (`petronia-amnis`, `aqua-sallustiana` and, for
 * the marsh's outlet, `palus-caprae`, data/places/rome.yaml), and each point says what it
 * rests on. The paths are illustrative but for the first, the way "ab porta Fontinali ad
 * Martis aram qua in Campum iter esset" (Livy 35.10.12), whose ends are attested and whose
 * line is not. Reeds and willows are what Ovid gives Rome's wet ground, "willows and hollow
 * canes" (_Fasti_ 6.405–406); which stood where nobody recorded.
 *
 * The plain was "percorsa da numerosi piccoli corsi d'acqua diretti verso il Tevere", and
 * the river in flood ran over it by channels down the Via del Corso and the Via del Campo
 * Marzio to the Largo Argentina (Facchin, p. 8 and n. 1, after Marconi 2006): those two are
 * drawn as hollows. Their lines between, the third, and how deep any was, are guesses.
 */
import { projection } from '@roma-cognita/world'
import type { Place } from '@roma-cognita/schema'
import { hash, noise, TREE, type RecordedGround, type Tree } from './fields.ts'

type Pt = [number, number]

interface Course {
  kind: 'stream' | 'hollow' | 'path' | 'walk'
  /** The record it is drawn for, whose years it takes. */
  id?: string
  /** The first year it is worn or laid, astronomical, where it has no record or that is later than its record's. */
  from?: number
  /** The last year, for one another takes the place of. */
  to?: number
  /** Half its width, metres. */
  half: number
  /** How bare it is worn, 0 to 1, where that is less than a way walked every day. */
  bare?: number
  /** Worn through in some places and hardly in others, as a way is that nobody keeps to. */
  patchy?: boolean
  /** A canal between walls: dug straight and to one width, its water in once its record says it stands. */
  walled?: boolean
  /** Over how far it comes in at its start and is lost at its end, metres. */
  fades: [number, number]
  /** Whether its start or its end is at a door or a yard, where it is trodden wide. */
  doors?: [boolean, boolean]
  points: { at: [number, number]; what: string }[]
}

/**
 * The Euripus from find to find of its channel (Kontokosta 2019, n. 81), all but the first
 * known only by the name of a street or a building, so each is good to some 30 m. The marsh's
 * own outlet is drawn along the same line before it: that Agrippa dug his canal along the
 * stream is a guess, as the stream's line is.
 */
const EURIPUS: Course['points'] = [
  {
    at: [12.47265, 41.8964],
    what: "near the Farnesina ai Baullari and Sant'Andrea della Valle",
  },
  { at: [12.47155, 41.89675], what: 'near the Palazzo della Cancelleria' },
  { at: [12.4699, 41.8974], what: 'the Via del Pellegrino' },
  { at: [12.4683, 41.8981], what: 'the Vicolo del Pavone' },
  { at: [12.4669, 41.8993], what: 'on the way north-west' },
  { at: [12.4658, 41.9006], what: 'the Via Paola' },
  {
    at: [12.46465, 41.9012],
    what: 'the Tiber, "forse all\'altezza del moderno ponte Vittorio" (Facchin, p. 9)',
  },
]

/**
 * A ring ridden round and round on the open plain, wide enough for "chariot-races and other
 * feats of horsemanship" (Strabo 5.3.8) and "a meadow for horses" long before (Dionysius
 * 5.13.2). No track is recorded: where it lies, its shape and its size are guesses. Its middle;
 * half its length and width, metres; and which way it lies, radians from north.
 */
const RIDDEN = { at: [12.47622, 41.90393], half: [92, 30], turn: 2.707 } as const
/** One line of it, `wider` than that by so many metres and pushed about as `seed` has it. */
function ridden(wider: number, seed: number): Course['points'] {
  const [x, y] = projection.forward(...(RIDDEN.at as [number, number]))
  const [long, wide] = RIDDEN.half
  const [s, c] = [Math.sin(RIDDEN.turn), Math.cos(RIDDEN.turn)]
  return Array.from({ length: 17 }, (_, i) => {
    const t = (i / 16) * Math.PI * 2
    // Straighter down its sides than an ellipse.
    const flat = (v: number) => Math.sign(v) * Math.abs(v) ** 0.75
    // Nobody laid it out, so no two bends are alike.
    const swell = 1 + (hash(i % 16, seed, 136) - 0.5) * 0.3
    const [u, v] = [
      flat(Math.cos(t)) * (long + wider) * swell,
      flat(Math.sin(t)) * (wide + wider) * swell,
    ]
    return {
      at: projection.inverse(x + u * s + v * c, y + u * c - v * s) as Pt,
      what: 'a guess',
    }
  })
}

export const COURSES: Course[] = [
  {
    kind: 'stream',
    id: 'petronia-amnis',
    half: 1.5,
    // Into the marsh, whose wet ground it ends in.
    fades: [70, 25],
    points: [
      {
        at: [12.4845, 41.8989],
        what: "the Quirinal's foot, below the spring, whose place is disputed: a guess",
      },
      { at: [12.4838, 41.8978], what: 'on the way south-west (Platner & Ashby): a guess' },
      { at: [12.483, 41.8969], what: 'the same' },
      { at: [12.4822, 41.8964], what: 'the Piazza Venezia (Platner & Ashby; Facchin)' },
      { at: [12.4812, 41.89622], what: 'the Via del Plebiscito (Facchin)' },
      { at: [12.4801, 41.89608], what: 'the same, to the Piazza del Gesù' },
      { at: [12.479, 41.89597], what: 'the Corso Vittorio Emanuele, its first part' },
      {
        at: [12.4778, 41.896],
        what: 'where the Via di S. Nicola dei Cesarini met it, "da qui non è chiaro" (Facchin)',
      },
      {
        at: [12.47712, 41.8961],
        what: 'west into the marsh (Coarelli, in Facchin): one of two ways it may have gone',
      },
      { at: [12.4768, 41.8966], what: 'the same' },
      { at: [12.47625, 41.89705], what: "the marsh's wet ground" },
    ],
  },
  {
    kind: 'stream',
    // Its record ends with the marsh it fed: led off underground from then on, a guess.
    id: 'aqua-sallustiana',
    half: 1.3,
    fades: [70, 25],
    points: [
      { at: [12.488, 41.9034], what: 'the valley between the Quirinal and the Pincian' },
      { at: [12.4862, 41.90305], what: 'under the Via del Tritone (Lanciani, in DAR)' },
      { at: [12.4838, 41.9024], what: 'the same' },
      {
        at: [12.4803, 41.9012],
        what: 'over the Via Lata "near the Piazza Colonna" (Platner & Ashby)',
      },
      {
        at: [12.4788, 41.90095],
        what: 'by Montecitorio, where a stretch was found in 1913',
      },
      { at: [12.4774, 41.9004], what: '"then turned southward to the Pantheon"' },
      { at: [12.4767, 41.8995], what: 'the same' },
      { at: [12.4761, 41.8987], what: "the marsh's wet ground" },
      { at: [12.47562, 41.89803], what: 'the same' },
    ],
  },
  {
    // The marsh's outlet.
    kind: 'stream',
    id: 'palus-caprae',
    half: 1.7,
    fades: [25, 0],
    points: [{ at: [12.4746, 41.8971], what: "the marsh's wet ground" }, ...EURIPUS],
  },
  {
    // Agrippa's canal, from the lake's quay.
    kind: 'stream',
    id: 'euripus',
    half: 1.68,
    walled: true,
    fades: [0, 0],
    points: [
      {
        at: [12.474486, 41.896539],
        what: 'the lake "near its SW corner" (Digital Augustan Rome, Nemus: Agrippa)',
      },
      ...EURIPUS,
    ],
  },
  {
    kind: 'hollow',
    half: 11,
    fades: [70, 30],
    points: [
      { at: [12.4782, 41.9072], what: 'west of the Via del Corso (Marconi, in Facchin)' },
      { at: [12.4788, 41.9042], what: 'the same' },
      { at: [12.4797, 41.9018], what: 'the same' },
      { at: [12.48, 41.8995], what: 'the same' },
      { at: [12.4806, 41.8977], what: 'round the Villa Publica: a guess' },
      { at: [12.4802, 41.8962], what: 'the Petronia: a guess' },
    ],
  },
  {
    kind: 'hollow',
    half: 14,
    fades: [80, 20],
    points: [
      { at: [12.4742, 41.9044], what: 'a guess' },
      { at: [12.4755, 41.903], what: 'the Via del Campo Marzio (Marconi, in Facchin)' },
      { at: [12.4757, 41.9012], what: 'the same, short of S. Maria sopra Minerva' },
      { at: [12.4752, 41.8991], what: 'the marsh' },
    ],
  },
  {
    kind: 'hollow',
    half: 12,
    fades: [80, 20],
    points: [
      { at: [12.4735, 41.9027], what: 'a guess: one of the "piccoli corsi d\'acqua"' },
      { at: [12.4722, 41.9013], what: 'a guess' },
      { at: [12.4704, 41.9008], what: 'a guess' },
      { at: [12.4692, 41.8998], what: "the marsh's outlet: a guess" },
    ],
  },
  {
    kind: 'path',
    half: 1.7,
    fades: [0, 2],
    doors: [false, true],
    points: [
      { at: [12.4825, 41.89588], what: 'the Via Flaminia, outside the Porta Fontinalis' },
      { at: [12.4812, 41.8959], what: 'south of the stream, beside it (Facchin, p. 15)' },
      { at: [12.4799, 41.89578], what: 'the same' },
      { at: [12.4787, 41.89572], what: 'the same' },
      { at: [12.4782, 41.8959], what: 'over the stream, which the magistrates crossed' },
      { at: [12.4781, 41.89626], what: "the voting ground's south end" },
    ],
  },
  {
    kind: 'path',
    half: 1.1,
    fades: [2, 50],
    doors: [true, false],
    points: [
      { at: [12.4779, 41.89902], what: "the voting ground's north end" },
      { at: [12.4771, 41.9003], what: 'over the plain: a guess' },
      { at: [12.4757, 41.9012], what: 'the same' },
      { at: [12.4742, 41.9022], what: 'the same, towards the river' },
      { at: [12.4735, 41.903], what: 'the river' },
    ],
  },
  {
    // The theatre was dedicated in 55 BCE.
    kind: 'path',
    from: -54,
    half: 1.6,
    fades: [8, 3],
    doors: [false, true],
    points: [
      { at: [12.47625, 41.89338], what: 'the road by the Circus' },
      { at: [12.4756, 41.89375], what: 'a guess' },
      {
        at: [12.4748, 41.89402],
        what: "along the south wall of Pompey's portico: a guess",
      },
      { at: [12.4737, 41.89408], what: 'the same' },
      { at: [12.4732, 41.8942], what: "to the arches under the theatre's seats: a guess" },
      { at: [12.473, 41.8945], what: 'the arches' },
    ],
  },
  {
    kind: 'path',
    id: 'pons-agrippae',
    half: 1.7,
    fades: [0, 6],
    points: [
      { at: [12.47056, 41.89335], what: "the bridge's end on the city's bank" },
      { at: [12.4712, 41.89355], what: 'over the plain: a guess' },
      { at: [12.4723, 41.89385], what: 'the same' },
      { at: [12.4732, 41.8942], what: "the path by Pompey's theatre: a guess" },
    ],
  },
  {
    kind: 'path',
    id: 'pons-agrippae',
    half: 1.7,
    fades: [0, 0],
    points: [
      { at: [12.46941, 41.89296], what: "the bridge's end on the far bank" },
      { at: [12.4685, 41.8926], what: 'between the farms across the river: a guess' },
      { at: [12.46735, 41.8921], what: 'the lane along that bank: a guess' },
    ],
  },
  {
    // To the steps in the middle of its north side.
    kind: 'path',
    id: 'naumachia-augusti',
    half: 2.2,
    fades: [0, 0],
    doors: [false, true],
    points: [
      { at: [12.47232, 41.88938], what: 'the Via Aurelia' },
      { at: [12.47222, 41.88906], what: "the basin's quay: a guess" },
    ],
  },
  {
    // To the island's bridge, which starts from the middle of its east side.
    kind: 'path',
    id: 'naumachia-augusti',
    half: 2.2,
    fades: [0, 0],
    doors: [false, true],
    points: [
      { at: [12.47555, 41.88606], what: 'the Via Campana' },
      { at: [12.4751, 41.8862], what: 'between the gardens: a guess' },
      { at: [12.47412, 41.88655], what: "the basin's quay: a guess" },
    ],
  },
  {
    // From the lake's steps to the paving before the Pantheon.
    kind: 'walk',
    id: 'horti-agrippae',
    from: -18,
    half: 2,
    fades: [0, 0],
    points: [
      { at: [12.47521, 41.89839], what: "the lake's quay, by its steps" },
      { at: [12.47513, 41.89906], what: 'a guess' },
      { at: [12.47655, 41.89914], what: 'the paving before the Pantheon' },
    ],
  },
  {
    kind: 'path',
    id: 'pantheon',
    from: -24,
    half: 1.6,
    fades: [0, 2],
    doors: [true, false],
    points: [
      { at: [12.47698, 41.89921], what: 'the paving before the Pantheon' },
      { at: [12.4774, 41.89922], what: 'a guess' },
      { at: [12.4779, 41.8991], what: "the voting ground's north end" },
    ],
  },
  {
    // Between the lake's quay and the baths on one side and the Hecatostylum on the other.
    kind: 'walk',
    id: 'horti-agrippae',
    from: -18,
    half: 3,
    fades: [6, 2],
    points: [
      { at: [12.4742, 41.89612], what: "the lake's south-west corner: a guess" },
      { at: [12.47705, 41.89622], what: 'the south end of the baths: a guess' },
    ],
  },
  {
    // Through the grove, by the lion.
    kind: 'walk',
    id: 'nemus-agrippae',
    half: 1.7,
    fades: [0, 8],
    points: [
      { at: [12.47424, 41.89742], what: "the lake's quay" },
      { at: [12.47315, 41.89729], what: "before Lysippus' lion: a guess" },
      { at: [12.4719, 41.89715], what: 'a guess' },
    ],
  },
  {
    kind: 'walk',
    id: 'nemus-agrippae',
    half: 1.7,
    fades: [6, 6],
    points: [
      { at: [12.47334, 41.8967], what: 'a guess' },
      { at: [12.47326, 41.89731], what: 'the walk by the lion' },
      { at: [12.47312, 41.89825], what: 'a guess' },
    ],
  },
  {
    // The works on the Mausoleum begin in 31 BCE on the map.
    kind: 'path',
    from: -30,
    to: -22,
    half: 1.7,
    fades: [0, 8],
    doors: [false, true],
    points: [
      { at: [12.47853, 41.9056], what: 'the Via Flaminia' },
      { at: [12.4779, 41.90548], what: 'a guess' },
      // Short of the pavement laid over the yard at the end of the works.
      { at: [12.47716, 41.90561], what: "the edge of the Mausoleum's yard" },
    ],
  },
  {
    // Once the tomb is done, to the pavement before its door.
    kind: 'path',
    from: -21,
    half: 1.7,
    fades: [0, 3],
    doors: [false, true],
    points: [
      { at: [12.47853, 41.9056], what: 'the Via Flaminia' },
      { at: [12.4779, 41.90538], what: 'a guess' },
      { at: [12.4771, 41.90523], what: 'the same' },
      { at: [12.47648, 41.90547], what: "the pavement before the Mausoleum's door" },
    ],
  },
  {
    // Over the park to the obelisk. That the two were joined is a guess.
    kind: 'path',
    id: 'obeliscus-campi-martii',
    from: -9,
    half: 1.5,
    fades: [1, 1],
    doors: [true, true],
    points: [
      { at: [12.47642, 41.90547], what: "the pavement before the Mausoleum's door" },
      { at: [12.4768, 41.9048], what: 'a guess' },
      { at: [12.47745, 41.90385], what: 'the same' },
      { at: [12.47793, 41.90301], what: "the end of the obelisk's pavement" },
    ],
  },
  {
    kind: 'path',
    id: 'ara-pacis',
    from: -8,
    half: 1.5,
    fades: [1, 1],
    doors: [true, true],
    points: [
      { at: [12.47794, 41.90244], what: "the obelisk's foot" },
      { at: [12.4784, 41.9025], what: 'a guess' },
      { at: [12.47884, 41.90268], what: "the steps to the altar's west door" },
    ],
  },
  {
    kind: 'path',
    id: 'obeliscus-campi-martii',
    from: -9,
    half: 1.3,
    fades: [1, 6],
    doors: [true, false],
    points: [
      { at: [12.47788, 41.90243], what: "the obelisk's foot" },
      { at: [12.4776, 41.9016], what: 'a guess' },
      { at: [12.47722, 41.90085], what: 'the same' },
      { at: [12.4771, 41.9003], what: 'the path from the voting ground to the river' },
    ],
  },
  {
    // Along the river, near the line of the Via di Ripetta, whose road may be ancient.
    kind: 'path',
    half: 1,
    bare: 0.7,
    fades: [12, 30],
    points: [
      { at: [12.4742, 41.9022], what: 'the path to the river: a guess' },
      { at: [12.4742, 41.9032], what: 'a guess' },
      { at: [12.4746, 41.9043], what: 'the same' },
      { at: [12.4754, 41.9052], what: 'the same' },
    ],
  },
  {
    kind: 'path',
    half: 2.6,
    bare: 0.85,
    patchy: true,
    fades: [0, 0],
    points: ridden(0, 1),
  },
  {
    // A second line round it, where the first was cut up.
    kind: 'path',
    half: 1.4,
    bare: 0.65,
    patchy: true,
    fades: [0, 0],
    points: ridden(4, 2),
  },
  {
    // Paved from the altar's east door to the road (Frischer 2017, 1:24): over its terrace
    // the altar's own model draws it, laid like this in the last year of its works.
    kind: 'walk',
    id: 'ara-pacis',
    from: -9,
    half: 1.8,
    fades: [0, 1.5],
    points: [
      { at: [12.47965, 41.90288], what: 'the Via Flaminia' },
      { at: [12.479231, 41.902772], what: "the foot of the altar's terrace" },
    ],
  },
  {
    // Laid when the portico was done; that the gate was here is a guess.
    kind: 'walk',
    id: 'porticus-vipsania',
    from: -3,
    half: 3.4,
    fades: [0, 0],
    points: [
      { at: [12.48081, 41.900123], what: 'the Via Lata' },
      { at: [12.480958, 41.900162], what: "the portico's gate" },
    ],
  },
  {
    kind: 'walk',
    id: 'silvae-mausolei-augusti',
    half: 2,
    fades: [3, 6],
    points: [
      {
        at: [12.4764, 41.9066],
        what: 'the Mausoleum: "charming promenades" (Strabo 5.3.8)',
      },
      { at: [12.47625, 41.9074], what: 'a guess' },
      { at: [12.4756, 41.9097], what: 'a guess' },
    ],
  },
  {
    kind: 'walk',
    id: 'silvae-mausolei-augusti',
    half: 1.6,
    fades: [0, 0],
    points: [
      { at: [12.47625, 41.9074], what: 'a guess' },
      { at: [12.47705, 41.9074], what: 'a guess' },
      { at: [12.47665, 41.9086], what: 'a guess' },
      { at: [12.47545, 41.9086], what: 'a guess' },
      { at: [12.4753, 41.9074], what: 'a guess' },
      { at: [12.47625, 41.9074], what: 'a guess' },
    ],
  },
]

export interface Ribbon {
  kind: Course['kind']
  id?: string
  years: [number, number]
  /** A canal between walls: the first year of its works. */
  walled?: { from: number }
  /**
   * x, y in plane metres; how much of it shows there, 0 to 1; half its width; and for a
   * stream its water's level, metres over the sea (`setLevels`), otherwise 0.
   */
  pts: [number, number, number, number, number][]
}

/** Metres between a ribbon's points. */
const STEP_M = 3
/** How far each strays from its line, metres, and over how long. */
const STRAY = { stream: [8, 34], hollow: [12, 90], path: [2.5, 45], walk: [0, 1] } as const
/** A path is lost before the river's bank, and either before a paved road, metres. */
const BANK_M = 14
const ROAD_M = 5.5
const SOFT_M = 3
/** How much wider than itself a path spreads to at a door, and from how far off, metres. */
const DOOR = { wider: 3, reach: 24 }
/** How much wider a stream runs where a path fords it, and how far either side, metres. */
const FORD = { wider: 1, reach: 7 }

/** The first year a record's works are over. */
function stands(p: Place) {
  const c = Array.isArray(p.condition) ? p.condition : []
  return c.find((s) => s.value === 'standing')?.from?.year ?? p.from.year
}

/**
 * The ribbons, smoothed and in even steps. `water` is how far a point is from the river;
 * `road` how far from the middle of a paved one, which the stream passes under and the
 * paths start from.
 */
export function layRibbons(
  places: Map<string, Place>,
  water: (p: Pt) => number,
  road: (p: Pt) => number,
): Ribbon[] {
  const ribbons = COURSES.map((c, k): Ribbon => {
    const record = c.id ? places.get(c.id) : undefined
    if (c.id && !record) throw new Error(`campus: no place "${c.id}"`)
    const points = c.points.map((p) => projection.forward(...p.at))
    // The walks were laid out, so they run straight; what wore or ran its way bends.
    const line = even(c.kind === 'walk' ? points : curve(points), STEP_M)
    const L = (line.length - 1) * STEP_M
    const [far, long] = c.walled ? STRAY.walk : STRAY[c.kind]
    return {
      kind: c.kind,
      id: c.id,
      ...(c.walled && record && { walled: { from: record.from.year } }),
      years: record
        ? [
            c.walled ? stands(record) : Math.max(record.from.year, c.from ?? -Infinity),
            Math.min(record.to.year, c.to ?? Infinity),
          ]
        : ([c.from ?? -100000, c.to ?? 100000] as [number, number]),
      pts: line.map(([x, y], i) => {
        const s = i * STEP_M
        const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]]
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        // Held to its line at its ends, where it meets something.
        const free = Math.min(1, s / 30, (L - s) / 30)
        const wander = noise(s / long, k * 7.3, 101) - 0.5
        const off = (wander + (noise(s / 13, k * 3.1, 102) - 0.5) * 0.3) * 2 * far * free
        const p: Pt = [x - ((b[1] - a[1]) / l) * off, y + ((b[0] - a[0]) / l) * off]
        const [start, end] = c.fades
        const shown = Math.min(
          start ? s / start : 1,
          end ? (L - s) / end : 1,
          // A stream runs out into the river; the rest stop at its bank.
          c.kind === 'stream' ? (water(p) + 5) / SOFT_M : (water(p) - BANK_M) / SOFT_M,
          c.kind === 'hollow' ? 1 : (road(p) - ROAD_M) / SOFT_M,
        )
        const thin = c.patchy
          ? 0.25 + 0.75 * rise(noise(s / 26, k * 2.9, 137), 0.25, 0.7)
          : 1
        const bare = (c.bare ?? 1) * thin
        return [p[0], p[1], Math.min(1, Math.max(0, shown)) * bare, widthAt(c, k, s, L), 0]
      }),
    }
  })
  // Where a path crosses a stream it is a ford: wide and shallow, the path lost in it.
  const paths = ribbons.filter((r) => r.kind === 'path')
  const toPath = toRibbons(ribbons, (r) => r.kind === 'path')
  for (const r of ribbons.filter((r) => r.kind === 'stream'))
    for (const q of r.pts) {
      const near = Math.max(0, 1 - (toPath([q[0], q[1]]) / FORD.reach) ** 2)
      q[3] *= 1 + FORD.wider * near
    }
  const streams = ribbons.filter((r) => r.kind === 'stream').flatMap((r) => r.pts)
  for (const r of paths)
    for (const q of r.pts)
      for (const s of streams)
        if (s[2] > 0) {
          const out = Math.hypot(q[0] - s[0], q[1] - s[1]) - s[3]
          if (out < 1.2) q[2] = Math.min(q[2], Math.max(0.12, out / 1.2))
        }
  return ribbons
}

/** Half a course's width `s` metres along it: a stream's pools and narrows, a path's doors. */
function widthAt(c: Course, k: number, s: number, L: number) {
  if (c.walled) return c.half
  if (c.kind === 'stream') {
    const pool = noise(s / 21, k * 5.7, 121) * 0.65 + noise(s / 7, k * 9.1, 122) * 0.35
    return c.half * (0.55 + rise(pool, 0.3, 0.75) * 1.15)
  }
  if (c.kind === 'hollow') return c.half * (0.6 + noise(s / 45, k * 4.3, 123) * 0.9)
  const [start, end] = c.doors ?? [false, false]
  const near = Math.min(start ? s : Infinity, end ? L - s : Infinity)
  return c.half * (1 + DOOR.wider * Math.max(0, 1 - near / DOOR.reach) ** 2)
}

/** How far a stream's water lies under the land it runs through, metres: a guess. */
const DOWN_M = 1
/** The bed under the water, which the engine's own surface covers, metres. */
const BED_M = 0.8
/**
 * The bed is cut this far either side of the water, and is back at the land by the second,
 * metres: wide enough for the terrain's cells, some 7 m, to follow. Each metre the water
 * lies deeper than `DOWN_M` takes the slope `CUT_SLOPE` metres farther out.
 */
const CUT_M = [4, 10.5] as const
const CUT_SLOPE = 2.8
/** How deep the hollows lie, metres. */
const HOLLOW_M = 0.8

/**
 * Sets each stream's water a little under the land beside it, never running uphill, nor
 * under the river's `low` level, which the outlet comes down to.
 */
export function setLevels(ribbons: Ribbon[], ground: (p: Pt) => number, low: number) {
  for (const r of ribbons) {
    if (r.kind !== 'stream') continue
    const land = r.pts.map(([x, y]) => ground([x, y]))
    let level = Infinity
    r.pts.forEach((q, i) => {
      const near = land.slice(Math.max(0, i - 4), i + 5)
      const mean = near.reduce((a, b) => a + b, 0) / near.length
      level = Math.max(low + 0.03, Math.min(level, mean - DOWN_M))
      q[4] = level
    })
  }
}

/**
 * The ground with the hollows and the streams' beds cut into it: `each` runs over the
 * points of the ground within so far of a point, giving each one's index and place.
 */
export function cutGround(
  ground: Float32Array,
  ribbons: Ribbon[],
  each: (p: Pt, reach: number, at: (i: number, p: Pt) => void) => void,
) {
  /** The deepest cut asked of each point, by the ribbon's points round it. */
  const cut = new Map<number, number>()
  const deepen = (i: number, to: number) => cut.set(i, Math.min(cut.get(i) ?? Infinity, to))
  for (const r of ribbons)
    if (r.kind === 'hollow')
      for (const [x, y, shown, half] of r.pts)
        each([x, y], half * 1.7, (i, p) => {
          const d = Math.hypot(p[0] - x, p[1] - y)
          deepen(i, ground[i] - HOLLOW_M * shown * (1 - rise(d, half * 0.1, half * 1.7)))
        })
  for (const [i, z] of cut) ground[i] = z
  cut.clear()
  for (const r of ribbons)
    if (r.kind === 'stream')
      for (const [x, y, shown, half, level] of r.pts)
        each([x, y], half + CUT_M[1] + CUT_SLOPE * 5, (i, p) => {
          const d = Math.hypot(p[0] - x, p[1] - y) - half
          const deep = Math.min(5, Math.max(0, ground[i] - level - DOWN_M))
          const w = shown * (1 - rise(d, CUT_M[0], CUT_M[1] + CUT_SLOPE * deep))
          deepen(i, ground[i] + Math.min(0, level - BED_M - ground[i]) * w)
        })
  for (const [i, z] of cut) ground[i] = z
}

/** How wet the turf lies at the edge of the marsh and the grove, whose own runs on from it. */
const EDGE_WET = 0.58

/**
 * How wet the open ground lies at a point, 0 to 1, about a half on the level: wetter in the
 * hollows and by the streams, drier along a path. Where the rest lies damp
 * is generated.
 */
export function wetness(ribbons: Ribbon[], edges: Pt[][]) {
  const toHollow = toRibbons(ribbons, (r) => r.kind === 'hollow')
  // One lie of the land for every year, so not by a stream that is gone in some.
  const last = Math.max(...ribbons.map((r) => r.years[1]))
  const toStream = toRibbons(ribbons, (r) => r.kind === 'stream' && r.years[1] >= last)
  const toPath = toRibbons(ribbons, (r) => r.kind === 'path')
  return (p: Pt) => {
    const lie =
      (noise(p[0] / 95, p[1] / 95, 124) - 0.5) * 0.6 +
      (noise(p[0] / 31, p[1] / 31, 125) - 0.5) * 0.35
    const by = (d: number, a: number, b: number) => 1 - rise(d, a, b)
    const edge = by(Math.min(...edges.map((ring) => Math.max(0, -inside(p, ring)))), 0, 45)
    const wet =
      0.46 +
      lie +
      0.5 * by(toHollow(p), 1, 19) +
      0.25 * by(toStream(p), 2, 15) -
      0.2 * by(toPath(p), 1, 10)
    return Math.min(1, Math.max(0, wet + (EDGE_WET - wet) * edge))
  }
}

/**
 * The park south of the Mausoleum, from its record's first year. Suetonius has groves and walks
 * all round the tomb (_Aug._ 100.4), and Digital Augustan Rome carries the park "probably" to
 * the obelisk's pavement. No tree is attested in it: how they stand, close by the tomb and
 * thinning southwards into the open plain, is a guess. Its outline, lon/lat.
 */
const PARK: [number, number][] = [
  [12.4744, 41.9068],
  [12.4749, 41.9053],
  [12.4757, 41.9046],
  [12.4768, 41.9029],
  [12.4785, 41.9029],
  [12.4792, 41.903],
  [12.4784, 41.9058],
  [12.4781, 41.9068],
  [12.4744, 41.9068],
]
/** Metres between its trees' places; the share planted beside the tomb and at its south; the latitudes between which it thins. */
const PARKED = { step: 7.5, share: [0.62, 0.1], lat: [41.9056, 41.903] } as const
/** How far trees keep off the ridden ring, and off the way from the tomb's door, metres. */
const PARK_CLEAR = { ridden: 9, way: 6 }

export function parkTrees(
  ground: RecordedGround,
  ribbons: Ribbon[],
  free: (p: Pt) => boolean,
): Tree[] {
  const ring = PARK.map((q) => projection.forward(...q) as Pt)
  const [xs, ys] = [ring.map((q) => q[0]), ring.map((q) => q[1])]
  const [near, off] = PARKED.lat.map((lat) => projection.forward(12.4765, lat)[1])
  const track = ridden(4, 1).map((q) => projection.forward(...q.at) as Pt)
  const toPath = toRibbons(ribbons, (r) => r.kind === 'path' || r.kind === 'walk')
  const toHollow = toRibbons(ribbons, (r) => r.kind === 'hollow')
  const trees: Tree[] = []
  const S = PARKED.step
  for (let j = Math.floor(Math.min(...ys) / S); j * S < Math.max(...ys); j++)
    for (let i = Math.floor(Math.min(...xs) / S); i * S < Math.max(...xs); i++) {
      const p: Pt = [
        (i + 0.5 + (hash(i, j, 131) - 0.5) * 0.8) * S,
        (j + 0.5 + (hash(i, j, 132) - 0.5) * 0.8) * S,
      ]
      if (inside(p, ring) < 0) continue
      const [close, open] = PARKED.share
      const share = close + (open - close) * rise(near - p[1], 0, near - off)
      // In clumps, with glades between.
      const clump = rise(noise(p[0] / 38, p[1] / 38, 133), 0.3, 0.62)
      if (hash(i, j, 134) > share * (0.15 + clump * 0.85)) continue
      if (inside(p, track) > -PARK_CLEAR.ridden || toPath(p) < PARK_CLEAR.way) continue
      if (toHollow(p) < 7 || !free(p)) continue
      const q = hash(i, j, 135)
      trees.push({
        x: p[0],
        y: p[1],
        r: 1.5 + q * 1.1,
        kind: q < 0.85 ? TREE.oak : TREE.cypress,
        years: ground.years,
        ground,
      })
    }
  return trees
}

const ALWAYS: [number, number] = [-100000, 100000]
/** Clumps of reeds tried in a square of the marsh this wide, metres. */
const REED_STEP_M = 2.6

/** A plant by the water, and the level it stands at where that is not the ground's. */
export type WetPlant = Tree & { z?: number }

/**
 * The reeds in the marsh, in beds between open ground, along the streams and in the
 * hollows' lowest ground, and a few willows on the streams' banks.
 */
export function wetPlants(
  grounds: RecordedGround[],
  ribbons: Ribbon[],
  free: (p: Pt) => boolean,
): WetPlant[] {
  const plants: WetPlant[] = []
  const put = (
    p: Pt,
    r: number,
    kind: number = TREE.reeds,
    z?: number,
    years: [number, number] = ALWAYS,
  ) => free(p) && plants.push({ x: p[0], y: p[1], r, kind, years, z })
  for (const gr of grounds) {
    if (gr.kind !== 'marsh' || gr.of !== undefined) continue
    const xs = gr.ring.map((q) => q[0])
    const ys = gr.ring.map((q) => q[1])
    const S = REED_STEP_M
    for (let j = Math.floor(Math.min(...ys) / S); j * S < Math.max(...ys); j++)
      for (let i = Math.floor(Math.min(...xs) / S); i * S < Math.max(...xs); i++) {
        const p: Pt = [(i + hash(i, j, 103)) * S, (j + hash(i, j, 104)) * S]
        const depth = inside(p, gr.ring)
        if (depth < 6) continue
        const bed =
          noise(p[0] / 34, p[1] / 34, 105) * 0.7 + noise(p[0] / 11, p[1] / 11, 106) * 0.3
        const thick = rise(bed, 0.42, 0.6) * rise(depth, 6, 30)
        if (hash(i, j, 107) < thick * 0.85)
          put(p, 0.55 + hash(i, j, 108) * 0.55, TREE.reeds, undefined, gr.years)
      }
  }
  ribbons.forEach((r, k) => {
    if ((r.kind !== 'stream' && r.kind !== 'hollow') || r.walled) return
    r.pts.forEach(([x, y, shown, half, level], i) => {
      const [a, b] = [r.pts[Math.max(0, i - 1)], r.pts[Math.min(r.pts.length - 1, i + 1)]]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (shown < 0.9 || !l) return
      const beside = (off: number, on = 0): Pt => [
        x - ((b[1] - a[1]) / l) * off + ((b[0] - a[0]) / l) * on,
        y + ((b[0] - a[0]) / l) * off + ((b[1] - a[1]) / l) * on,
      ]
      const roll = (n: number, side = 0) => hash(i * 7 + n, side + k * 13, 110)
      if (r.kind === 'hollow') {
        const bed = rise(noise(i / 8, k * 5, 109), 0.55, 0.72)
        for (let n = 0; n < 3; n++)
          if (roll(n) < bed * 0.8)
            put(
              beside((roll(n, 3) - 0.5) * half * 0.7, roll(n, 4) * 3),
              0.4 + roll(n, 5) * 0.4,
            )
        return
      }
      for (const side of [-1, 1]) {
        const bed = rise(noise(i / 9, side * 5 + k * 3, 109), 0.36, 0.58)
        for (let n = 0; n < 3; n++)
          if (roll(n, side) < bed * 0.8)
            put(
              beside(side * (half - 0.35 + roll(n, side + 3) * 0.9), roll(n, side + 6) * 3),
              0.35 + roll(n, side + 9) * 0.35,
              TREE.reeds,
              level,
              r.years,
            )
        if (
          roll(5, side) <
          WILLOW_SHARE * rise(noise(i / 20, side * 3 + k, 113), 0.55, 0.68)
        )
          put(
            beside(side * (half + 3.2 + roll(6, side) * 2)),
            2.4 + roll(7, side) * 1.8,
            TREE.willow,
            undefined,
            r.years,
          )
      }
    })
  })
  return plants
}

/** How likely a willow is by each point of a stream's bank, where they grow. */
const WILLOW_SHARE = 0.09

/** The ribbon's outline, for picking: out one side and back the other. */
export function ribbonRing(r: Ribbon, half: number): Pt[] {
  const pts = r.pts.filter((q) => q[2] > 0)
  const side = (s: number) =>
    pts.map(([x, y], i): Pt => {
      const [a, b] = [pts[Math.max(0, i - 1)], pts[Math.min(pts.length - 1, i + 1)]]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return [x - ((b[1] - a[1]) / l) * s, y + ((b[0] - a[0]) / l) * s]
    })
  const ring = [...side(half), ...side(-half).reverse()]
  return [...ring, ring[0]]
}

/** How far a point is from the nearest ribbon that `which` takes, metres. */
export function toRibbons(ribbons: Ribbon[], which: (r: Ribbon) => boolean) {
  const pts = ribbons.filter(which).flatMap((r) => r.pts.filter((q) => q[2] > 0))
  return (p: Pt) => {
    let best = Infinity
    for (const [x, y] of pts) best = Math.min(best, (x - p[0]) ** 2 + (y - p[1]) ** 2)
    return Math.sqrt(best)
  }
}

/** A line through every point, bending evenly (Catmull–Rom). */
function curve(p: Pt[]): Pt[] {
  const out: Pt[] = []
  for (let k = 0; k + 1 < p.length; k++) {
    const q = [p[Math.max(0, k - 1)], p[k], p[k + 1], p[Math.min(p.length - 1, k + 2)]]
    for (let i = 0; i < 24; i++) {
      const t = i / 24
      out.push(
        [0, 1].map((a) => {
          const [w, x, y, z] = q.map((v) => v[a])
          return (
            0.5 *
            (2 * x +
              (y - w) * t +
              (2 * w - 5 * x + 4 * y - z) * t * t +
              (3 * x - w - 3 * y + z) * t ** 3)
          )
        }) as Pt,
      )
    }
  }
  return [...out, p[p.length - 1]]
}

function even(line: Pt[], step: number): Pt[] {
  const out: Pt[] = [line[0]]
  let left = step
  for (let k = 0; k + 1 < line.length; k++) {
    const [[ax, ay], [bx, by]] = [line[k], line[k + 1]]
    const l = Math.hypot(bx - ax, by - ay)
    let t = left
    for (; t <= l; t += step) out.push([ax + ((bx - ax) * t) / l, ay + ((by - ay) * t) / l])
    left = t - l
  }
  return out
}

/** How far inside a ring a point is, metres: negative outside. */
function inside([x, y]: Pt, ring: Pt[]) {
  let [d, odd] = [Infinity, false]
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, ay], [bx, by]] = [ring[j], ring[i]]
    const [dx, dy] = [bx - ax, by - ay]
    const t = Math.min(
      1,
      Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)),
    )
    d = Math.min(d, Math.hypot(ax + dx * t - x, ay + dy * t - y))
    if (by > y !== ay > y && x < ((ax - bx) * (y - by)) / (ay - by) + bx) odd = !odd
  }
  return odd ? d : -d
}

function rise(v: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
