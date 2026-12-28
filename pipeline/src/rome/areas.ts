/**
 * The areas of the city inside the Servian Wall, and how the generated city is built in
 * each (DESIGN.md §7.7, "Areas"). An area is a hill, a valley or a stretch of one: a
 * point belongs to the area whose line runs nearest it (`areaAt`), an approximation,
 * since no source draws their edges.
 *
 * What the sources give is who lived where and roughly how, never a percentage: every
 * number is inferred, and `sure` says how well what it is inferred from is known.
 *
 * | sure   | the area's character is…                                             |
 * | ------ | -------------------------------------------------------------------- |
 * | high   | attested by texts and by excavated houses together                   |
 * | medium | attested by one of them, or by both but thinly                       |
 * | low    | argued from a few finds, or disputed                                 |
 * | guess  | not attested: drawn by likeness to its neighbours                    |
 *
 * Excavation favours the rich: a mosaic is recognised as a house's, a plain wall of
 * flats seldom is. The finds show that there were great houses, not how many.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { projection } from '@roma-cognita/world'
import { DATA_DIR } from '../load.ts'

type Pt = [number, number]
type Range = [number, number]

/** How a stretch of the city is built. */
export interface Profile {
  /** Its blocks' depth between parallel streets, and length along them, metres. */
  block: { depth: Range; length: Range }
  /** How wide a lot is on its street, metres. */
  frontage: Range
  storeys: Range
  /**
   * The share of a block left open, as courts, light-wells and gardens: the least, since
   * the gaps between its buildings come to near a fifth of any block. It stops the building
   * behind the frontages, which alone roof most of a block: a hill of houses in gardens is
   * thinned to its share of roofs by extent.ts.
   */
  open: number
  /**
   * The great houses, whose plots are placed before the others: `share`, of the places
   * along a block's streets where one fits, those that take one; how wide and deep
   * they are, metres.
   */
  great?: { share: number; width: Range; depth: Range }
  /** Of the other plots, the share that take a smaller house. */
  small?: number
  /** Of the buildings of flats, the share that stand `TALL_STOREYS` high whatever is round them. */
  tall?: number
  /** Of the places in open ground where a tree has room, the share that have one. */
  trees: number
  /** The ground behind the frontages is the houses' gardens, and not built over. */
  gardens?: boolean
  /** The plots are warehouses, on long lots. */
  warehouses?: boolean
}

export interface Area extends Profile {
  id: string
  /** The line the area lies along, lon/lat. */
  line: Pt[]
  sure: 'high' | 'medium' | 'low' | 'guess'
}

/** The blocks of the valleys, of the hills, and of the areas with many great houses. */
const CLOSE: Profile['block'] = { depth: [32, 42], length: [55, 80] }
const HILL: Profile['block'] = { depth: [40, 52], length: [65, 95] }
const WIDE: Profile['block'] = { depth: [48, 62], length: [70, 105] }
/** The frontages of crowded streets, and of the hills'. */
const SHOPS: Range = [6, 11]
const LOTS: Range = [7, 13]

const great = (share: number) => ({
  share,
  width: [15, 21] as Range,
  depth: [24, 34] as Range,
})

/**
 * The Palatine's top, the ground over `PALATINE_TOP_M`: the great houses "sprang up all
 * over the hill", and no Republican source puts a block of flats on it (Platner &
 * Ashby, Palatinus, p. 378) — Cicero's, Crassus's, Catulus's, Hortensius's, Clodius's,
 * Antony's.
 */
const PALATINE_TOP: Profile = {
  block: { depth: [62, 74], length: [75, 110] },
  frontage: [10, 16],
  storeys: [1, 2],
  open: 0.3,
  great: { share: 0.92, width: [17, 23], depth: [28, 38] },
  small: 0.9,
  trees: 0.35,
  gardens: true,
}
export const PALATINE_TOP_M = 30

/** Low ground by the river, but for the Velabrum's: warehouses. */
const RIVERSIDE: Profile = {
  block: { depth: [36, 46], length: [70, 100] },
  frontage: [30, 60],
  storeys: [2, 2],
  open: 0.2,
  trees: 0.06,
  warehouses: true,
}
const RIVERSIDE_LOW_M = 28
const RIVERSIDE_REACH_M = 220

/** The strip between the Circus Flaminius and the river (model.ts `QUARTERS`): warehouses, on shorter lots. */
export const BANKSIDE: Profile = {
  ...RIVERSIDE,
  block: { depth: [28, 38], length: [44, 70] },
  frontage: [18, 34],
}

/** A quarter outside the wall (model.ts `QUARTERS`): low, on small plots and lanes close together. */
export const OUTSIDE: Profile = {
  block: { depth: [30, 40], length: [42, 66] },
  frontage: [6, 12],
  storeys: [1, 2],
  open: 0.2,
  trees: 0.06,
}

/**
 * The quarter across the river (model.ts `QUARTERS`): half rural, so its houses are low and
 * stand along the streets with their gardens behind them, a few with an atrium.
 */
export const TRANSTIBERIM: Profile = {
  block: { depth: [44, 56], length: [60, 90] },
  frontage: [7, 13],
  storeys: [1, 2],
  open: 0.35,
  small: 0.2,
  trees: 0.35,
  gardens: true,
}

/**
 * The suburbs that grew among gardens and fields (model.ts `QUARTERS` `roofed`): low houses along
 * lanes further apart, some with an atrium, their gardens behind them.
 */
export const SUBURBAN: Profile = {
  block: { depth: [46, 58], length: [60, 95] },
  frontage: [8, 17],
  storeys: [1, 2],
  open: 0.35,
  small: 0.45,
  trees: 0.3,
  gardens: true,
}

/**
 * The suburbs at the gates (model.ts `QUARTERS`): houses on smaller plots and closer lanes than
 * `SUBURBAN`, for the ground nearest the city was built on first. A guess.
 */
export const GATE_SUBURB: Profile = {
  block: { depth: [38, 48], length: [48, 76] },
  frontage: [7, 14],
  storeys: [1, 2],
  open: 0.25,
  small: 0.45,
  trees: 0.25,
  gardens: true,
}

export const AREAS: Area[] = [
  // The slopes under the houses of the top: a shop on the street with a house of about
  // 50 BCE by it (SITAR, investigation 8336).
  {
    id: 'palatine-slopes',
    line: [
      [12.485, 41.8893],
      [12.489, 41.888],
    ],
    sure: 'medium',
    block: WIDE,
    frontage: SHOPS,
    storeys: [2, 3],
    open: 0.15,
    great: great(0.4),
    small: 0.08,
    trees: 0.3,
  },
  // Round the Forum, the north foot of the Palatine and the Sacra Via: an address the
  // leading families kept from the 6th century on (Digital Augustan Rome, Palatium;
  // SITAR 8309, 12517), with shops on the streets.
  {
    id: 'forum',
    line: [
      [12.4845, 41.8925],
      [12.4875, 41.8918],
    ],
    sure: 'medium',
    block: HILL,
    frontage: SHOPS,
    storeys: [2, 4],
    open: 0.1,
    great: great(0.3),
    small: 0.08,
    trees: 0.1,
  },
  // Three Republican houses excavated (Digital Augustan Rome, Domus: Velia 1–3; SITAR
  // 5638, 8372).
  {
    id: 'velia',
    line: [
      [12.4893, 41.8908],
      [12.4903, 41.892],
    ],
    sure: 'high',
    block: WIDE,
    frontage: LOTS,
    storeys: [2, 3],
    open: 0.15,
    great: great(0.4),
    small: 0.08,
    trees: 0.3,
  },
  // "During the republic many prominent Romans dwelt here" (Platner & Ashby, Carinae);
  // two houses under S. Pietro in Vincoli, one begun in the 3rd century BCE (Digital
  // Augustan Rome, Domus: Carinae).
  {
    id: 'carinae',
    line: [
      [12.4915, 41.893],
      [12.493, 41.8938],
    ],
    sure: 'high',
    block: WIDE,
    frontage: LOTS,
    storeys: [2, 3],
    open: 0.18,
    great: great(0.4),
    small: 0.08,
    trees: 0.3,
  },
  // Crowded, and not only poor: Caesar "lived at first in the Subura in a modest house"
  // (Suetonius, Iulius 46), an inscription marks
  // the wall of C. Sestius's property (Digital Augustan Rome, Domus: C. Sestius),
  // Cicero had rents from the Argiletum (Letters to Atticus 12.32), and houses are
  // excavated along its edges (SITAR 633, 714, 4555). Its noise and squalor are Martial's and
  // Juvenal's, over a century on. Its houses are smaller than the hills'.
  {
    id: 'subura',
    line: [
      [12.4875, 41.8938],
      [12.4925, 41.8952],
      [12.496, 41.8953],
    ],
    sure: 'medium',
    block: CLOSE,
    frontage: SHOPS,
    storeys: [3, 5],
    open: 0.06,
    great: { share: 0.06, width: [14, 17], depth: [18, 26] },
    small: 0.05,
    trees: 0.06,
  },
  // A market quarter in Plautus and Horace, with one large atrium house on the Vicus
  // Tuscus (Digital Augustan Rome, Velabrum; Domus: Vicus Tuscus).
  {
    id: 'velabrum',
    line: [
      [12.4805, 41.8885],
      [12.4812, 41.8893],
      [12.4838, 41.8905],
    ],
    sure: 'medium',
    block: CLOSE,
    frontage: SHOPS,
    storeys: [3, 5],
    open: 0.08,
    great: great(0.03),
    trees: 0.06,
  },
  // The slopes under the summits, which are kept clear.
  {
    id: 'capitoline-slopes',
    line: [
      [12.4815, 41.8918],
      [12.4832, 41.8935],
    ],
    sure: 'guess',
    block: HILL,
    frontage: LOTS,
    storeys: [2, 3],
    open: 0.12,
    great: great(0.05),
    trees: 0.06,
  },
  // Dense housing probably covered the hill (Digital Augustan Rome, Cispius Mons): greed
  // had narrowed its groves (Varro, De Lingua Latina 5.49). Terraced houses stood on its
  // crest (SITAR 2807, the House of the Odyssey Landscapes).
  {
    id: 'cispian',
    line: [
      [12.4945, 41.8964],
      [12.4985, 41.8973],
    ],
    sure: 'medium',
    block: HILL,
    frontage: LOTS,
    storeys: [2, 4],
    open: 0.1,
    great: great(0.15),
    small: 0.04,
    trees: 0.1,
  },
  // Two houses at its south foot (Digital Augustan Rome, Domus: Oppius Mons 1–2) and one
  // by the wall (SITAR 3552); the top is lost under the baths of the empire, and drawn
  // like the Viminal's.
  {
    id: 'oppian',
    line: [
      [12.495, 41.8932],
      [12.4985, 41.8936],
    ],
    sure: 'low',
    block: HILL,
    frontage: LOTS,
    storeys: [2, 3],
    open: 0.18,
    great: great(0.12),
    small: 0.04,
    trees: 0.15,
  },
  // Inside the rampart and the Porta Esquilina, where people fought Sulla in 88 BCE "by
  // hurling missiles from the roofs" (Appian, Civil Wars 1.58).
  {
    id: 'esquiline',
    line: [
      [12.5, 41.8945],
      [12.501, 41.8985],
    ],
    sure: 'low',
    block: HILL,
    frontage: LOTS,
    storeys: [2, 3],
    open: 0.12,
    great: great(0.06),
    small: 0.04,
    trees: 0.06,
  },
  // Mainly a hill of houses, little of its narrow top known to be built (Digital Augustan
  // Rome, Viminalis Collis, with four of them); C. Aquilius's was held the finest of its
  // day (Pliny, Natural History 17.1). SITAR 815, 844, 2805.
  {
    id: 'viminal',
    line: [
      [12.4925, 41.898],
      [12.5005, 41.9018],
    ],
    sure: 'medium',
    block: HILL,
    frontage: LOTS,
    storeys: [2, 3],
    open: 0.18,
    great: great(0.15),
    small: 0.04,
    trees: 0.15,
  },
  // Atticus's house, whose charm lay "non aedificio, sed silva", in its trees and not its
  // building (Nepos, Atticus 13), taken as the kind of house the hill's south had
  // (Digital Augustan Rome, Domus: T. Pomponius Atticus).
  {
    id: 'quirinal-south',
    line: [
      [12.4868, 41.8965],
      [12.4895, 41.8995],
    ],
    sure: 'medium',
    block: WIDE,
    frontage: LOTS,
    storeys: [2, 3],
    open: 0.25,
    great: great(0.3),
    small: 0.08,
    trees: 0.35,
  },
  // One house inside the wall (SITAR 3712) and three just outside it (415, 424, 8559);
  // most of what is known of its great houses is the empire's.
  {
    id: 'quirinal-north',
    line: [
      [12.4905, 41.901],
      [12.4985, 41.9058],
    ],
    sure: 'low',
    block: HILL,
    frontage: LOTS,
    storeys: [2, 3],
    open: 0.2,
    great: great(0.12),
    small: 0.04,
    trees: 0.15,
  },
  // The low ground between the Velia, the Oppian and the Caelian: the houses at the
  // Oppian's foot stood on its edge.
  {
    id: 'colosseum-valley',
    line: [
      [12.492, 41.89],
      [12.4975, 41.89],
    ],
    sure: 'low',
    block: CLOSE,
    frontage: SHOPS,
    storeys: [2, 4],
    open: 0.12,
    great: great(0.08),
    trees: 0.06,
  },
  // The sources disagree. "The hill was thickly populated during the republic" (Platner &
  // Ashby, Caelius Mons, p. 89); Digital Augustan Rome (Caelius Mons) finds its density
  // can only be guessed at, and that it was moderately built up. It is followed, being
  // the later and giving its reasons. Known are a block so high the augurs had it cut
  // down (Cicero, De Officiis 3.66), so a few stand tall; Mamurra's house, its place
  // unknown (Pliny, Natural History 36.48); and a shrine of Diana with neighbours
  // (Cicero, De Haruspicum Responsis 32).
  {
    id: 'caelian',
    line: [
      [12.4935, 41.8868],
      [12.503, 41.8852],
    ],
    sure: 'low',
    block: HILL,
    frontage: LOTS,
    storeys: [2, 3],
    open: 0.22,
    great: great(0.12),
    small: 0.04,
    tall: 0.04,
    trees: 0.15,
  },
  // "An essentially plebeian quarter until the empire" (Platner & Ashby, Aventinus Mons,
  // p. 67), or a mixed one (Mignone,
  // The Republican Aventine and Rome's Social Order, 2016, by its review in the Bryn
  // Mawr Classical Review): Caesar's secretary Faberius had a house with a
  // peristyle there (Vitruvius 7.9.2) and Cicero had tenants (Letters to Atticus 12.32).
  // SITAR 3195, 8500.
  {
    id: 'aventine',
    line: [
      [12.4797, 41.8845],
      [12.4835, 41.8815],
    ],
    sure: 'medium',
    block: HILL,
    frontage: LOTS,
    storeys: [2, 4],
    open: 0.12,
    great: great(0.08),
    small: 0.04,
    trees: 0.06,
  },
  // Far from the centre.
  {
    id: 'little-aventine',
    line: [
      [12.487, 41.88],
      [12.491, 41.8785],
    ],
    sure: 'guess',
    block: HILL,
    frontage: LOTS,
    storeys: [1, 3],
    open: 0.25,
    great: great(0.03),
    trees: 0.15,
  },
  // Either side of the Circus, and the valley beyond it to the Porta Capena.
  {
    id: 'circus-valley',
    line: [
      [12.4825, 41.887],
      [12.489, 41.8842],
    ],
    sure: 'guess',
    block: CLOSE,
    frontage: SHOPS,
    storeys: [2, 4],
    open: 0.12,
    great: great(0.02),
    trees: 0.06,
  },
  {
    id: 'piscina-publica',
    line: [
      [12.4895, 41.883],
      [12.4925, 41.8812],
    ],
    sure: 'guess',
    block: CLOSE,
    frontage: SHOPS,
    storeys: [2, 4],
    open: 0.12,
    great: great(0.02),
    trees: 0.06,
  },
]

const LINES = AREAS.map((area) => ({
  area,
  line: area.line.map((p) => projection.forward(...p) as Pt),
}))

const toSegment = (p: Pt, a: Pt, b: Pt) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)
  const s = Math.max(0, Math.min(1, t))
  return Math.hypot(a[0] + dx * s - p[0], a[1] + dy * s - p[1])
}

/** The area a point of the plane inside the wall belongs to. */
export function areaAt(p: Pt): Area {
  let [best, bd] = [LINES[0].area, Infinity]
  for (const { area, line } of LINES)
    for (let i = 1; i < line.length; i++) {
      const d = toSegment(p, line[i - 1], line[i])
      if (d < bd) [best, bd] = [area, d]
    }
  return best
}

/** How the city is built at a point: its area's profile, but for the Palatine's top and the low ground by the river. */
export function profileAt(p: Pt, height: number, toRiver: () => number): Profile {
  const area = areaAt(p)
  if (area.id === 'palatine-slopes' && height >= PALATINE_TOP_M) return PALATINE_TOP
  if (area.id !== 'velabrum' && height < RIVERSIDE_LOW_M && toRiver() < RIVERSIDE_REACH_M)
    return RIVERSIDE
  return area
}

/**
 * The houses excavated inside the wall that may have stood in the window, by SITAR's
 * number for the investigation: those with a piece it calls a `domus`, begun before 27
 * BCE and not over by 133. Left out are those it dates only "Roman", and dwellings it
 * calls no more than that (3571, 3708). A generated great house stands at each
 * (city.ts `houses`): that there was one there is evidence, its plan and size are not.
 * It stands through the window, since what stood there before it is seldom known.
 */
export const EXCAVATED_HOUSES = [
  633, 714, 815, 831, 844, 2805, 2807, 3195, 3552, 3712, 4555, 5638, 8307, 8309, 8336, 8353,
  8364, 8365, 8372, 8500, 12517,
]

/** Where each excavated house was found, the middle of its pieces, on the plane. */
export function excavatedHouses(): { investigation: number; at: Pt }[] {
  const { features } = JSON.parse(
    readFileSync(join(DATA_DIR, 'geometry/rome-houses.geojson'), 'utf8'),
  ) as {
    features: {
      properties: { investigation: number }
      geometry: { coordinates: unknown }
    }[]
  }
  const flat = (c: unknown): Pt[] =>
    typeof (c as unknown[])[0] === 'number' ? [c as Pt] : (c as unknown[]).flatMap(flat)
  const mean = (pts: Pt[]): Pt => [
    pts.reduce((s, q) => s + q[0], 0) / pts.length,
    pts.reduce((s, q) => s + q[1], 0) / pts.length,
  ]
  return EXCAVATED_HOUSES.map((investigation) => {
    const pieces = features.filter((f) => f.properties.investigation === investigation)
    if (!pieces.length) throw new Error(`rome-houses.geojson: no house ${investigation}`)
    const at = mean(
      pieces.map((f) =>
        mean(flat(f.geometry.coordinates).map((q) => projection.forward(...q) as Pt)),
      ),
    )
    return { investigation, at }
  })
}
