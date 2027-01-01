/**
 * The ancient ground of Rome's valleys (DESIGN.md §7.7): how much lower the valley
 * floors lay in the late Republic than the terrain the map is laid on.
 *
 * The terrain is today's, and since antiquity the valleys have filled up. Where an
 * excavation found the ground people walked on then, and SITAR records its height
 * (rome-levels.geojson, sitar.ts), the valley floor is set to it: each correction
 * below is one valley floor, its height the median of the levels of the pieces it
 * cites. Most are dated to span 68–27 BCE; where only a level from just after is
 * known, it is a ceiling for the Republican one and taken as it is.
 *
 * A correction follows its valley rather than spreading round its point: from the
 * point it runs out over the ground no more than RELIEF_M above the valley floor
 * (a geodesic, round the hills), up to REACH_M along it, and lowers ground on the
 * floor by the whole change, though never past the level found, and ground up the
 * valley's sides less, to nothing RELIEF_M up. So the valley deepens and the hills beside it stand higher. Where no
 * valley floor was excavated — the Subura, the valleys of the north — the terrain is
 * left as it is. Hillsides and the Velia are left out: there the terrain model is
 * itself too uncertain to measure a change against.
 *
 * A ridge whose terrain carries modern work and whose ancient level is published
 * (`RIDGES`) is capped at that level along its line instead, the ground beside it
 * rising at a hillside's slope to meet the terrain.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { projection } from '@roma-cognita/world'
import { DATA_DIR } from '../load.ts'

type Pt = [number, number]

export interface Correction {
  /** The valley floor it sets, and where. */
  what: string
  at: [number, number]
  /** The SITAR pieces whose levels give its height. */
  pieces: number[]
}

/** The paving of the Forum's square and the street beside it, by the Lacus Iuturnae. */
export const FORUM_PAVING_PIECES = [17854, 17890]

export const CORRECTIONS: Correction[] = [
  {
    what: 'the Forum valley at the mouth of the Argiletum: a street and the lane between two houses, later under the Forum of Caesar, in use 380–101 BCE and until 55 BCE',
    at: [12.48567, 41.89345],
    pieces: [16681, 16671],
  },
  {
    what: "the Forum's square by the Lacus Iuturnae: its travertine paving and the street west of the Lacus, of the early 2nd century CE, a ceiling for the Republican level",
    at: [12.48591, 41.89158],
    pieces: FORUM_PAVING_PIECES,
  },
  {
    what: 'the valley of the Colosseum at the head of the street from the Porta Capena: the paved square and street there of 7 BCE to 64 CE, a ceiling for the Republican level',
    at: [12.49057, 41.88991],
    pieces: [15456, 15428],
  },
  {
    what: "the Via Appia just inside the Porta Capena, paved in 312 BCE and found by Gatti in 1939, 7.2 m under today's ground",
    at: [12.48949, 41.88481],
    pieces: [17004],
  },
  {
    what: "the Via Appia at the Porta Capena, on Parker and Gori's plan of the excavation",
    at: [12.49062, 41.88398],
    pieces: [16624],
  },
  {
    what: 'the Via Flaminia at the foot of the Capitol, under the Piazza Venezia: its paving, 220 BCE to 1 BCE, and the square beside it, 200 BCE to 50 CE',
    at: [12.48254, 41.89587],
    pieces: [6627, 6628],
  },
]

/**
 * A line the terrain stands too high along — a col between two hills, or a street
 * climbing to one, or the edge of a plain under a hill — where it carries modern work and the ancient level is published
 * rather than in SITAR: the ground along the line, and `flat` metres either side,
 * capped at `level` (or at levels from its first end to its last, straight between
 * them along it), beyond that rising no more steeply than `rise` (a share of the distance) to
 * meet the terrain. On a plain whose edge no level gives, it first climbs gently for
 * `apron` metres, so the change does not end in a bank across open ground. Only ever lowered.
 */
export interface Ridge {
  what: string
  /** Its line, lon/lat: its points, or a street's drawn line in rome.geojson, by id. */
  line: [number, number][] | { street: string }
  level: number | [number, number]
  flat: number
  rise: number
  apron?: { over: number; rise: number }
  /**
   * Its change blurred over about this many metres, so that a wide one over open country
   * meets the terrain in a slope, not at a crease. Those that have it are capped before the
   * rest, together, so that a sharp one inside a wide one leaves no trough of its own.
   */
  soft?: number
  source: string
}

export const RIDGES: Ridge[] = [
  {
    what: 'the floor of the Vallis Murcia under the Circus Maximus: the terrain at its north-west end stands 24–30 m, the smoothed buildings of the modern city and the fill 9–10 m deep over the ancient ground',
    // The Circus's axis, from its starting gates to its curved end.
    line: [
      [12.48282, 41.88747],
      [12.48786, 41.88469],
    ],
    level: 14,
    flat: 90,
    rise: 0.4,
    source:
      'Ciancio Rossetto and Buonfiglio, Orizzonti 8 (2007), p. 31 n. 74: the street outside the Circus and its outer arches at about 14 m above the sea, found at its curved end; taken for the length of the valley, since no level is published nearer the river',
  },
  {
    what: 'the mouth of the Vallis Murcia, from the starting gates of the Circus to the Forum Boarium by the river: the terrain stands 24–26 m, modern buildings',
    line: [
      [12.48282, 41.88747],
      [12.48071, 41.88875],
    ],
    level: [14, 12],
    flat: 45,
    rise: 0.4,
    source:
      'From the level of the street outside the Circus (above) to the Forum Boarium (below), as the valley drained to the Tiber',
  },
  {
    what: 'the Forum Boarium: the terrain stands 19–27 m, the smoothed buildings of the modern city',
    line: [
      [12.48127, 41.89055],
      [12.48148, 41.8887],
    ],
    level: 12,
    flat: 55,
    rise: 0.4,
    source:
      'Between two published levels: floods had raised it to 9 m above the sea by the mid-Republic, before it was built up, and the platform of the twin temples at S. Omobono on its north side stood at 13 (Brock, Motta and Terrenato, JRS 111, 2021). It lay "c. 9–10 m above the Tiber" (DAR, Portunus), whose dry-season level was about 2',
  },
  {
    what: 'the strip between the Forum Boarium and the Tiber: the terrain stands 15–20 m, the modern embankment road',
    line: [
      [12.4797, 41.8903],
      [12.4804, 41.8901],
      [12.4803, 41.8886],
    ],
    level: 12,
    flat: 40,
    rise: 0.4,
    source:
      "Inferred from the Forum Boarium beside it (above): a strip some 50–80 m wide, with Portunus's precinct on it lower than the market and the round temple's platform higher (DAR, Tiberis: Grand Embankment)",
  },
  {
    what: 'the Velabrum, from the Forum Boarium to the Forum: the terrain stands 20–27 m, modern buildings',
    line: [
      [12.48143, 41.88968],
      [12.48309, 41.89022],
      [12.48424, 41.89149],
    ],
    level: [12, 13.5],
    flat: 40,
    rise: 0.4,
    source:
      "Between the Forum Boarium (above) and the Forum's square at 13.5 m (SITAR 17854, 17890): an open valley between the two (DAR, Velabrum, after Ammerman)",
  },
  {
    what: 'the Forum Holitorium, north from the Forum Boarium under the Capitol, to its three temples: the terrain stands 22–27 m, modern buildings',
    line: [
      [12.48048, 41.89051],
      [12.480189, 41.890938],
    ],
    level: [12, 15.2],
    flat: 40,
    rise: 0.3,
    source:
      'Inferred from the Forum Boarium beside it, and eased up to the terrain of the Circus Flaminius, where no level is published',
  },
  {
    what: 'the Forum Holitorium before its three temples, which stood on one pavement',
    line: [
      [12.480189, 41.890938],
      [12.479908, 41.891352],
    ],
    level: [15.2, 15.2],
    flat: 40,
    rise: 0.3,
    source:
      'The paving between them lay "im selben Niveau" (Delbrück 1903, Die drei Tempel am Forum Holitorium, p. 23); the height is inferred, as above',
  },
  {
    what: 'the Forum Holitorium, north from its temples to the Circus Flaminius',
    line: [
      [12.479908, 41.891352],
      [12.47944, 41.89204],
    ],
    level: 15.2,
    flat: 40,
    rise: 0.3,
    source: 'Inferred, as above',
  },
  {
    what: 'the plain of the Circus Flaminius and the porticoes on it: the terrain stands 18–21 m, two thousand years of building and flood silt over the ancient ground',
    // The Circus's length, from the Theatre of Marcellus.
    line: [
      [12.47885, 41.89207],
      [12.47607, 41.8932],
    ],
    level: 15.2,
    flat: 70,
    // Steep enough to leave the Capitol, some 130 m from its east end, as it stands.
    rise: 0.3,
    source:
      'Inferred: one plain with the Forum Holitorium and the bridgehead beside it (above). Nothing published says how high the square was, but the ground lay low: at 11.33 m by the temple under the Via delle Botteghe Oscure, 250 m north, probably under Augustus (Facchin 2011, p. 45), and 13.2–13.9 m on the Via Flaminia at the Piazza Venezia (SITAR 6627, 6628)',
  },
  {
    what: 'the strip between the Circus Flaminius and the river, under its warehouses and the street along the bank: the terrain stands 19 m, the modern embankment road',
    line: [
      [12.47827, 41.8916],
      [12.4777, 41.89171],
      [12.47718, 41.89185],
      [12.47667, 41.89195],
      [12.4758, 41.89215],
    ],
    level: 15.2,
    flat: 35,
    rise: 0.3,
    apron: { over: 40, rise: 0.02 },
    source: 'Inferred: the same plain as the Circus (above) and the bridgehead (above)',
  },
  {
    what: 'the ground behind the porticoes of the Circus Flaminius, up to the Theatre of Balbus: the terrain stands 19–21 m, as above',
    line: [
      [12.47666, 41.8938],
      [12.4787, 41.89374],
    ],
    level: 16.5,
    flat: 60,
    rise: 0.3,
    // Out to the north and west, where no level is known, it climbs to the terrain.
    apron: { over: 90, rise: 0.02 },
    source:
      'Inferred, a little over the plain (above), for the drains and streets that fell from here to the river',
  },
  {
    what: "the street along the Capitol's foot, behind the temple of Bellona, from the Forum Holitorium towards the Via Flaminia: the terrain stands 18–25 m, the smoothed edge of the hill",
    line: [
      [12.48032, 41.8917],
      [12.48026, 41.89235],
      [12.48023, 41.89271],
      [12.48054, 41.89293],
      [12.48186, 41.89379],
    ],
    level: [15.2, 17],
    flat: 14,
    rise: 0.4,
    source:
      "Inferred from the ground at its two ends, on SITAR's reconstruction of the street (16428, after Vitti 2010)",
  },
  {
    what: 'the bank between the strip by the Tiber and the head of the Pons Fabricius: the terrain stands 16–18 m, the modern embankment road',
    line: [
      [12.4797, 41.8903],
      [12.4792, 41.8911],
    ],
    level: [12, 15.3],
    flat: 40,
    rise: 0.3,
    source:
      'Inferred from the ground at its two ends, the strip (above) and the bridgehead (below)',
  },
  {
    what: 'the left bank at the head of the Pons Fabricius, from the Forum Holitorium: the terrain stands 20–24 m, the modern embankment road',
    line: [
      [12.4792, 41.8911],
      [12.47855, 41.8917],
      [12.478, 41.8923],
    ],
    level: 15.3,
    flat: 30,
    rise: 0.4,
    source:
      'Inferred from the ground at its two ends: the Forum Holitorium beside it (above), and the Tiber Island, which the bridge joins to it',
  },
  {
    what: 'the right bank of the Tiber across from the Forum Boarium: the terrain stands 20–24 m, modern buildings and the embankment road',
    line: [
      [12.4752, 41.8903],
      [12.4768, 41.8891],
      [12.4779, 41.8878],
      [12.4781, 41.8866],
    ],
    level: 12,
    flat: 110,
    rise: 0.2,
    apron: { over: 200, rise: 0.03 },
    source:
      'Inferred between the Forum Boarium across the river (above) and the plain behind (below)',
  },
  {
    what: 'the plain of Trastevere: the terrain stands 18–22 m, modern buildings',
    line: [
      [12.4768, 41.8891],
      [12.4722, 41.885],
    ],
    level: 12,
    flat: 140,
    rise: 0.2,
    apron: { over: 200, rise: 0.03 },
    source:
      'SITAR 27552, a Roman building cored at its south-west end: its wall stood from about 8.8 m above the sea, on foundations below that, under some 7 m of later ground. Kept at the 12 m of the Forum Boarium, since the river is drawn at 10.3',
  },
  {
    what: 'the strip under the Aventine, from the Forum Boarium to the Emporium: the terrain stands 20–30 m, the modern embankment road and the smoothed hill',
    line: [
      [12.4803, 41.8886],
      [12.4801, 41.887],
      [12.4789, 41.8855],
      [12.4771, 41.884],
      [12.4749, 41.8826],
    ],
    level: [12, 13.8],
    flat: 25,
    rise: 0.6,
    source:
      'Inferred from the ground at its two ends, the Forum Boarium (above) and the quay of the Emporium (below): the way out of the Porta Trigemina to the river port ran along it (Livy 35.10.12). Its width is a judgement',
  },
  {
    what: 'the left bank at the Emporium: the terrain stands 28–33 m, the smoothed buildings of the modern Testaccio',
    line: [
      [12.4749, 41.8826],
      [12.4729, 41.881],
      [12.4713, 41.8795],
      [12.4707, 41.878],
      [12.4709, 41.8765],
      [12.4714, 41.875],
    ],
    level: 13.8,
    flat: 60,
    rise: 0.2,
    source:
      "The quay of the Emporium (designs/south.ts), about 3.5 m over the river on Gatti's section; carried down the bank past it",
  },
  {
    what: 'the plain of Testaccio behind the Emporium: the terrain stands 30–50 m, modern buildings and the hill of broken jars',
    line: [
      [12.4752, 41.8805],
      [12.4746, 41.8785],
      [12.4748, 41.876],
      [12.4752, 41.8745],
    ],
    level: 13.8,
    flat: 150,
    rise: 0.3,
    source:
      'SITAR 26702, a surface walked on beside the dump at 13.0 m, laid over jars of the 1st to 3rd centuries CE, so a ceiling for the Republican level; kept level with the quay (above). The hill, Monte Testaccio, is of those centuries',
  },
  {
    what: 'the plain between the Horrea Galbana and the Ostia road: the terrain stands 20–28 m, the smoothed buildings of the modern Testaccio',
    line: [
      [12.47695, 41.88084],
      [12.47701, 41.8803],
      [12.47773, 41.8794],
      [12.47832, 41.87832],
      [12.47912, 41.87715],
      [12.47888, 41.87625],
    ],
    level: 13.8,
    flat: 60,
    rise: 0.6,
    source:
      'Lanciani, Forma Urbis, sheet 40, which prints the heights of the streets laid out here in the 1880s: 14.00 m at four crossings, up to 14.75 m at others, and walls of ancient rooms all across it. A ceiling for the Republican level, kept level with the quay (above). South of the sheet its line is a judgement',
  },
  {
    what: 'the plain between the bank at the Emporium and the last: the terrain stands 18–24 m, modern buildings',
    line: [
      [12.4725, 41.8786],
      [12.4722, 41.8772],
      [12.4726, 41.8749],
    ],
    level: 13.8,
    flat: 75,
    rise: 0.6,
    source:
      'Lanciani, Forma Urbis, sheet 40: the streets at its north end stand at about 14 m. South of the sheet, level with the plain on either side (above and below): a judgement',
  },
  {
    what: 'the plain south of the Horrea Galbana: the terrain stands 16–22 m, modern buildings and the flank of the hill of broken jars',
    line: [
      [12.47695, 41.87814],
      [12.47692, 41.87742],
      [12.47677, 41.8749],
    ],
    level: 13.8,
    flat: 90,
    rise: 0.6,
    source:
      'Lanciani, Forma Urbis, sheet 40: the streets stand at 14.00 to 14.95 m as far south as the sheet goes, about 41.8774° N. Beyond it, level with the plain on either side (above): a judgement',
  },
  {
    what: 'the Ostia road under the Aventine, along the Via Marmorata: the terrain stands 20–30 m, the smoothed hill and modern buildings',
    line: [
      [12.47761, 41.8808],
      [12.478, 41.88035],
      [12.479, 41.87925],
      [12.47999, 41.87784],
    ],
    level: 13.8,
    flat: 30,
    rise: 0.6,
    source:
      'Lanciani, Forma Urbis, sheet 40: the street stands at 14.41, 14.30, 14.09 and 13.04 m from north to south, and the foot of the hill is drawn some 35 m east of it at the nearest. A ceiling for the Republican level, kept level with the quay (above)',
  },
  {
    what: 'the plain east of the Ostia road, below the Aventine: the terrain stands 18–28 m, the smoothed hill and modern buildings',
    line: [
      [12.479, 41.87925],
      [12.47988, 41.87898],
      [12.47999, 41.87784],
    ],
    level: 13.8,
    flat: 40,
    apron: { over: 130, rise: 0.07 },
    rise: 0.6,
    source:
      "Lanciani, Forma Urbis, sheet 40: 14.46 m and 14.00 m on the Viale del Testaccio, and no slope drawn until some 120 m north of it. How the ground climbs to the hill's foot is a judgement",
  },
  {
    what: 'the left bank below Testaccio, towards San Paolo: the terrain stands 20–28 m, modern buildings',
    line: [
      [12.4714, 41.875],
      [12.4723, 41.8735],
      [12.4731, 41.872],
      [12.4738, 41.8705],
      [12.4745, 41.869],
    ],
    level: [13.8, 12],
    flat: 90,
    rise: 0.2,
    source:
      'SITAR 7443, 7448 and 7452, a gravelled way, a mosaic floor and a herringbone one of the 1st century BCE to the 1st CE, 100–200 m from the river at 7.4–7.8 m. Kept at the 12 m of the Forum Boarium, since the river is drawn at 10.3',
  },
  {
    what: 'the right bank below Trastevere, along the Via Campana: the terrain stands 20–46 m, modern buildings',
    line: [
      [12.4766, 41.8855],
      [12.4748, 41.884],
      [12.4727, 41.8825],
      [12.4706, 41.881],
      [12.4693, 41.8795],
      [12.4687, 41.878],
      [12.469, 41.8765],
      [12.4694, 41.875],
      [12.47, 41.8735],
      [12.4707, 41.872],
      [12.4714, 41.8705],
      [12.4722, 41.869],
    ],
    level: 12,
    flat: 100,
    rise: 0.2,
    source:
      'Between two finds: SITAR 27552 in Trastevere (above), and at its south end SITAR 4505, a farmhouse of about 550–450 BCE whose walls stand to 7.9 m, and 11638 and 11640, a basin and a cistern of the 1st century BCE at 7.5–8.7 m. Kept at 12 m, as the plain of Trastevere is',
  },
  {
    what: 'the saddle between the Capitol and the Quirinal, along the Servian Wall by the Porta Fontinalis, before Trajan cut it away: the terrain there stands 33–36 m, the smoothed Vittoriano and the Capitol’s modern north slope',
    line: [
      [12.48415, 41.89412],
      [12.48503, 41.89486],
    ],
    level: 20,
    flat: 20,
    rise: 0.4,
    source:
      'Delfino, Forum Iulium (2014), II.3 and III.3.4: the saddle about 20 m above the sea, the first slopes behind the forum 18–20 m; the Via Flaminia just outside at 13.2–13.9 m (SITAR 6627)',
  },
  {
    what: 'the Clivus Argentarius, from the Forum by the Carcer up behind the shops of the Forum of Caesar to the Porta Fontinalis: the terrain beside the Carcer stands 25 m, the Vittoriano’s flank and the modern street',
    // Its excavated paving as OpenStreetMap traces it, from the saddle down to the
    // Forum.
    line: { street: 'clivus-argentarius' },
    // From the saddle (above) to the Forum's square as the model lays it; straight
    // between them, since no level on the street itself is published.
    level: [20, 13.5],
    flat: 5,
    rise: 0.4,
    source:
      'Platner & Ashby, Clivus Argentarius, p. 121: from the Forum by the Carcer to the Porta Fontinalis; Delfino, Forum Iulium (2014), III.3: the upper storey of the forum’s shops opening onto it, their cut face up to about 20 m',
  },
  {
    what: "the foot of the Quirinal's west slope, by the streets that climb it from the Campus: the terrain, smoothed between the hill and the plain, stands 26–31 m",
    line: [
      [12.482829, 41.901086],
      [12.483632, 41.900841],
      [12.483987, 41.900116],
    ],
    level: [19, 23],
    flat: 12,
    rise: 0.4,
    soft: 16,
    source:
      'The street there stood at 19, 20 and 23 m in 1909 (SITAR, elevation points of the Piano Regolatore Generale), a ceiling for the Republican level',
  },
  {
    what: 'the head of the valley under the Quirinal, north of the last: the terrain, smoothed, stands 26–34 m',
    line: [
      [12.484215, 41.902515],
      [12.484996, 41.901394],
    ],
    level: [22, 23],
    flat: 12,
    rise: 0.4,
    soft: 16,
    source:
      'The street there stood at 22 and 23 m in 1909 (SITAR, elevation points of the Piano Regolatore Generale), a ceiling for the Republican level',
  },
  {
    what: "the plain between the Via Lata and the hills, east of the road: the terrain, today's fill smoothed into the hills behind, stands 18–25 m",
    line: [
      [12.48205, 41.9004],
      [12.4822, 41.9028],
      [12.4818, 41.9046],
    ],
    level: [16.3, 18.4],
    flat: 55,
    rise: 0.07,
    apron: { over: 60, rise: 0.02 },
    soft: 16,
    source:
      "Inferred: one plain with the ground under the Aqua Virgo's arches (below) and the Campus west of the road, which the model lays at 16–17 m",
  },
  {
    what: "the ground under the Aqua Virgo's arches, along the foot of the hills from the Via del Nazareno to the Via Lata and on towards the Saepta: the terrain stands 18–28 m, over the channel itself in two places",
    line: [
      [12.4838, 41.9025],
      [12.48375, 41.9021],
      [12.4832, 41.9014],
      [12.4832, 41.9008],
      [12.4829, 41.9005],
      [12.4823, 41.9],
      [12.4814, 41.8995],
      [12.4803, 41.89926],
    ],
    level: [16.3, 16.3],
    flat: 25,
    rise: 0.25,
    apron: { over: 60, rise: 0.03 },
    soft: 16,
    source:
      'SITAR 20961, a paved street of the 4th or 5th century CE beside the first arches at 16.27–16.31 m, a ceiling for the Augustan ground; the paved streets under the Via del Tritone lay up to 10.5 m down (Montalbano 2017, p. 30). At the west end floors of the 2nd century CE stood at 12.4–13 m (SITAR 2485, 16309), but the whole Campus here is laid at 16–17 m, and this keeps level with it',
  },
  {
    what: 'the foot of the Pincian, where the Aqua Virgo came out of the hill onto its arches: the terrain stands 25 m',
    line: [
      [12.48462, 41.9032],
      [12.4838, 41.9025],
    ],
    level: [16.6, 16.2],
    flat: 14,
    rise: 0.34,
    apron: { over: 10, rise: 0.08 },
    soft: 16,
    source:
      "SITAR 20961 (above); and 20960, walls of about 100 BCE to 25 CE built against the hill's earth, standing to 18.7–19.3 m",
  },
]

/** How far up a valley's sides a correction reaches, metres above its floor. */
const RELIEF_M = 12
/** How far along its valley a correction reaches, metres. */
const REACH_M = 450
/** The most the ground is lowered or raised, metres. */
const CHANGE_M: [number, number] = [-15, 6]

export interface Grid {
  x0: number
  y1: number
  width: number
  height: number
  texel: number
}

/** The levels SITAR records on each of `pieces`, metres above the sea. */
function levelsOf(pieces: number[]): number[] {
  const geo = JSON.parse(
    readFileSync(join(DATA_DIR, 'geometry/rome-levels.geojson'), 'utf8'),
  )
  return geo.features
    .filter((f: { properties: { piece: number } }) => pieces.includes(f.properties.piece))
    .map((f: { properties: { level: number } }) => f.properties.level)
    .sort((a: number, b: number) => a - b)
}

/** The median of the levels SITAR records on `pieces`, metres above the sea. */
export function levelOf(pieces: number[]) {
  const levels = levelsOf(pieces)
  if (!levels.length) throw new Error(`ground.ts: no level for SITAR ${pieces.join(', ')}`)
  return levels[Math.floor(levels.length / 2)]
}

/** The change to the terrain at every texel of `grid`, metres, and what each correction found. */
export function ancientGround(grid: Grid, terrain: Float32Array) {
  const { width: W, height: H, texel: T } = grid
  const cellOf = ([x, y]: Pt) => {
    const c = Math.floor((x - grid.x0) / T)
    const r = Math.floor((grid.y1 - y) / T)
    return c < 0 || r < 0 || c >= W || r >= H ? -1 : r * W + c
  }
  const sum = new Float32Array(W * H)
  const weight = new Float32Array(W * H)
  const found: { what: string; level: number; floor: number; change: number }[] = []
  for (const k of CORRECTIONS) {
    const level = levelOf(k.pieces)
    const start = cellOf(projection.forward(...k.at))
    if (start < 0) continue
    const floor = terrain[start]
    const change = Math.max(CHANGE_M[0], Math.min(CHANGE_M[1], level - floor))
    found.push({ what: k.what, level, floor, change })
    // Out along the valley: a cheapest path over the texels no more than RELIEF_M
    // above its floor, by distance.
    const dist = new Float32Array(W * H).fill(Infinity)
    dist[start] = 0
    const queue: number[] = [start]
    for (let h = 0; h < queue.length; h++) {
      const i = queue[h]
      const [c, r] = [i % W, Math.floor(i / W)]
      for (const [dc, dr, len] of [
        [1, 0, 1],
        [-1, 0, 1],
        [0, 1, 1],
        [0, -1, 1],
        [1, 1, Math.SQRT2],
        [1, -1, Math.SQRT2],
        [-1, 1, Math.SQRT2],
        [-1, -1, Math.SQRT2],
      ]) {
        const [cc, rr] = [c + dc, r + dr]
        if (cc < 0 || rr < 0 || cc >= W || rr >= H) continue
        const j = rr * W + cc
        const d = dist[i] + len * T
        if (d >= dist[j] || d > REACH_M || terrain[j] > floor + RELIEF_M) continue
        dist[j] = d
        queue.push(j)
      }
    }
    for (let i = 0; i < W * H; i++) {
      if (!Number.isFinite(dist[i])) continue
      const up = Math.min(1, Math.max(0, (terrain[i] - floor) / RELIEF_M))
      const along = 1 - smoothstep(REACH_M * 0.4, REACH_M, dist[i])
      const w = (1 - up) * along
      // Down the valley the terrain may lie lower than at the find: nowhere is it
      // lowered past the level found.
      sum[i] +=
        w * (change < 0 ? Math.min(0, Math.max(change, level - terrain[i])) : change)
      weight[i] += w
    }
  }
  const change = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++)
    change[i] = weight[i] > 0 ? sum[i] / Math.max(weight[i], 1) : 0
  return { change: blur(change, W, H, 3), found }
}

/**
 * The ridges (`RIDGES`) capped on `terrain` once its valleys are corrected: the change
 * at every texel of `grid`, metres (never above nothing), and what each found. Its
 * level is published, so it is not held to `CHANGE_M`. One on a bank of the river
 * (`water`, metres to its edge, less than nothing in it) says nothing of the other.
 */
export function capRidges(grid: Grid, terrain: Float32Array, water: Float32Array) {
  const { width: W, height: H, texel: T } = grid
  const change = new Float32Array(W * H)
  const found: { what: string; level: number; floor: number; change: number }[] = []
  const sigma = Math.max(0, ...RIDGES.map((k) => k.soft ?? 0))
  const softs = RIDGES.filter((k) => k.soft)
  for (const [nth, k] of [...softs, ...RIDGES.filter((k) => !k.soft)].entries()) {
    if (sigma && nth === softs.length) change.set(blur(change, W, H, sigma / T))
    const pts = lineOf(k).map((q) => projection.forward(...q))
    // Each point's distance along the line, for a level that changes along it.
    const at = [0]
    for (let n = 1; n < pts.length; n++)
      at.push(at[n - 1] + Math.hypot(pts[n][0] - pts[n - 1][0], pts[n][1] - pts[n - 1][1]))
    const length = at[at.length - 1] || 1
    const levelOf = (t: number) =>
      typeof k.level === 'number' ? k.level : k.level[0] + (k.level[1] - k.level[0]) * t
    // Out to where the cap stands 60 m over its level, above any terrain near it.
    const apron = k.apron ?? { over: 0, rise: 0 }
    const reach = k.flat + apron.over + 60 / k.rise
    const xs = pts.map((q) => q[0])
    const ys = pts.map((q) => q[1])
    const [c0, c1] = [Math.min(...xs) - reach, Math.max(...xs) + reach].map((x) =>
      Math.round((x - grid.x0) / T),
    )
    const [r0, r1] = [Math.max(...ys) + reach, Math.min(...ys) - reach].map((y) =>
      Math.round((grid.y1 - y) / T),
    )
    const across = (p: Pt, q: Pt) => {
      const steps = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (4 * T))
      for (let s = 1; s < steps; s++) {
        const c = Math.floor((p[0] + ((q[0] - p[0]) * s) / steps - grid.x0) / T)
        const r = Math.floor((grid.y1 - p[1] - ((q[1] - p[1]) * s) / steps) / T)
        if (c >= 0 && r >= 0 && c < W && r < H && water[r * W + c] < 0) return true
      }
      return false
    }
    let deepest = 0
    let floor = -Infinity
    for (let r = Math.max(0, r0); r <= Math.min(H - 1, r1); r++)
      for (let c = Math.max(0, c0); c <= Math.min(W - 1, c1); c++) {
        const i = r * W + c
        const p: Pt = [grid.x0 + (c + 0.5) * T, grid.y1 - (r + 0.5) * T]
        // The nearest point of the line, and how far along it that is.
        let [d, along] = [Infinity, 0]
        let foot = p
        for (let n = 0; n + 1 < pts.length; n++) {
          const [dd, t] = segNear(p, pts[n], pts[n + 1])
          if (dd >= d) continue
          ;[d, along] = [dd, at[n] + t * (at[n + 1] - at[n])]
          foot = [
            pts[n][0] + t * (pts[n + 1][0] - pts[n][0]),
            pts[n][1] + t * (pts[n + 1][1] - pts[n][1]),
          ]
        }
        if (d < k.flat) floor = Math.max(floor, terrain[i])
        const out = Math.max(0, d - k.flat)
        const gentle = Math.min(out, apron.over)
        const cap = levelOf(along / length) + gentle * apron.rise + (out - gentle) * k.rise
        if (terrain[i] + change[i] > cap && !across(p, foot)) change[i] = cap - terrain[i]
        deepest = Math.min(deepest, change[i])
      }
    found.push({ what: k.what, level: levelOf(1), floor, change: deepest })
  }
  return { change, found }
}

/** A ridge's line, lon/lat: its own points, or its street's drawn line. */
function lineOf(k: Ridge): [number, number][] {
  if (Array.isArray(k.line)) return k.line
  const id = k.line.street
  const geo = JSON.parse(readFileSync(join(DATA_DIR, 'geometry/rome.geojson'), 'utf8'))
  const f = geo.features.find((f: { id: string }) => f.id === id)
  if (!f) throw new Error(`ground.ts: no line for "${id}" in rome.geojson`)
  const g = f.geometry
  const parts: [number, number][][] =
    g.type === 'LineString'
      ? [g.coordinates]
      : g.type === 'MultiLineString'
        ? g.coordinates
        : []
  // Its pieces joined end to end, in their order.
  return parts.flatMap((part, n) => (n ? part.slice(1) : part))
}

/** The distance from `p` to the segment from `a` to `b`, and how far along it the nearest point is (0–1). */
function segNear(p: Pt, a: Pt, b: Pt): [number, number] {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(
    0,
    Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)),
  )
  return [Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), t]
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** A separable Gaussian blur, `sigma` in texels: so the change has no steps. */
function blur(src: Float32Array, w: number, h: number, sigma: number) {
  const rad = Math.ceil(sigma * 3)
  const k = Array.from({ length: rad * 2 + 1 }, (_, i) =>
    Math.exp(-((i - rad) ** 2) / (2 * sigma * sigma)),
  )
  const pass = (a: Float32Array, horizontal: boolean) => {
    const b = new Float32Array(a.length)
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++) {
        let [s, ws] = [0, 0]
        for (let i = -rad; i <= rad; i++) {
          const [cc, rr] = horizontal ? [c + i, r] : [c, r + i]
          if (cc < 0 || rr < 0 || cc >= w || rr >= h) continue
          s += a[rr * w + cc] * k[i + rad]
          ws += k[i + rad]
        }
        b[r * w + c] = s / ws
      }
    return b
  }
  return pass(pass(src, true), false)
}
