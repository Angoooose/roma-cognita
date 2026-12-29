import type { Design } from '../designs.ts'
import { TRAVERTINE } from './stone.ts'

/** A statue in the Area Capitolina (the engine's `Standing`), and the years it stood, astronomical. */
interface Statue {
  what: 'jupiter' | 'hercules' | 'apollo' | 'resting' | 'togatus' | 'rider' | 'trophy'
  at: [number, number]
  h: number
  turn?: number
  base: number
  column?: boolean
  gilt?: boolean
  from?: number
  to?: number
}

const man = (u: number, v: number, turn = 0): Statue => ({
  what: 'togatus',
  at: [u, v],
  h: 2,
  turn,
  base: 1.4,
})

/** What the sources name in the open court; where each stood is a guess (`why`, below). */
const STATUES: Statue[] = [
  // The seven kings and Brutus, and from 45 BCE Caesar beside him; clear of the
  // builders' stone before the steps while the temple is rebuilt.
  ...Array.from({ length: 8 }, (_, k) => man(-25 + 2.2 * k, 21.5)),
  { ...man(-7.4, 21.5), from: -44 },
  // Carvilius's Jupiter, and Carvilius at his feet.
  { what: 'jupiter', at: [-22, 34], h: 8, base: 3.4 },
  man(-22, 37.6),
  // The Jupiter on a pillar, melted by lightning in 65 BCE; the larger one of 63,
  // turned to the east.
  { what: 'jupiter', at: [-41, 4], h: 2.4, base: 9, column: true, to: -65 },
  { what: 'jupiter', at: [-41, 4], h: 3.4, base: 9, column: true, turn: -63, from: -62 },
  { what: 'hercules', at: [-34, 43.5], h: 5, base: 2 },
  // Lysippus's Hercules from Tarentum, and Fabius, who took it, on his horse.
  { what: 'resting', at: [17, 38], h: 4.5, base: 1.8 },
  { what: 'rider', at: [22, 44.5], h: 1.8, base: 2.2 },
  // The Apollo of Apollonia, 45 Roman feet.
  { what: 'apollo', at: [-42, 29], h: 13.3, base: 3, from: -70 },
  { what: 'trophy', at: [35, 12], h: 3, base: 1.8, gilt: true, from: -100, to: -81 },
  { what: 'trophy', at: [41, 12], h: 3, base: 1.8, gilt: true, from: -100, to: -81 },
  { what: 'trophy', at: [35, 12], h: 3, base: 1.8, gilt: true, from: -64 },
  { what: 'trophy', at: [41, 12], h: 3, base: 1.8, gilt: true, from: -64 },
  ...[-6, -12, -18].map((v): Statue => ({
    what: 'rider',
    at: [-49, v],
    h: 1.75,
    turn: 90,
    base: 2,
    gilt: true,
    from: -49,
  })),
  // Other men of rank, their number not known.
  man(-10, 46),
  // Till Jupiter the Thunderer's temple needs the room.
  ...[-28, -24, -14].map((u): Statue => ({ ...man(u, 46), to: -26 })),
  ...[10, 14, 36, 40].map((v) => man(-51.5, v, 90)),
]

/** The statues standing in a year, as the engine takes them. */
const statuesIn = (year: number) =>
  STATUES.filter((s) => (s.from ?? -1e5) <= year && year <= (s.to ?? 1e5)).map(
    ({ from: _, to: __, ...s }) => s,
  )
/** The years the court's statues change. */
const CHANGES = [
  ...new Set(STATUES.flatMap((s) => [s.from ?? [], s.to === undefined ? [] : s.to + 1])),
]
  .flat()
  .sort((a, b) => a - b)

/**
 * The Capitol and the Palatine (designs.ts). Platner & Ashby (P&A) where they speak;
 * the Musei Capitolini and the Sovrintendenza for what the excavations since have
 * found; Digital Augustan Rome (DAR) for the Palatine's identifications.
 */
export const DESIGNS_CAPITOL: Record<string, Design> = {
  'aedes-iovis-capitolini': {
    model: 'temple',
    at: [12.4819, 41.8924],
    size: [54, 62],
    bearing: 153,
    level: 'top',
    plan: 'sine-postico',
    front: 6,
    flank: 6,
    porch: 3,
    fullPorch: true,
    // The porch's rows in line with the columns down the flanks.
    porchGap: 8.89,
    order: 'tuscan',
    // Its works are drawn year by year (the engine's capitolinus.ts).
    ownWorks: 'jupiter-capitolinus',
    // Until the fire of 83 BCE the archaic temple, lower, under terracotta tiles.
    column: 12,
    podium: 4.5,
    stairs: 'front',
    cellae: 3,
    covering: 'tile',
    quadriga: true,
    sculpture: 'shields',
    // The great altar of Jupiter before the steps (P&A, p. 298).
    altar: 12,
    phases: [{ from: -80, column: 13.5, covering: 'gilt', sculpture: 'jupiter' }],
    why: 'Until 83 BCE the archaic temple on the same foundations: tufa under white stucco ("columnasque circa poliendas albo", Livy 40.51.3), its entablature of timber, a terracotta roof (the revetments found under the Ospedale Teutonico since 2014: Kaderka and Tucci, RM 127, 2021, §22), gilt shields on the pediment (Livy 35.10.12) and the Ogulnii\'s chariot of 296 on the apex (Livy 10.23.12); lower than its successor ("veteris Capitolii humilia tecta", Valerius Maximus 4.4.11; Catulus wanted more steps for his larger pediment, Varro in Gellius 2.10), by how much is not known: its columns drawn 1.5 m shorter, a guess. Burnt on 6 July 83 (Plutarch, Sulla 27.6), a ruin until Sulla took the city late in 82, rebuilt "on the same spot" (Tacitus, Hist. 3.72; "upon the same foundations", Dionysius 4.61.4). Then Catulus\'s temple of 69 BCE on the old podium, "about 55 metres" by "about 60" (P&A, Iuppiter Optimus Maximus, pp. 297–302; "62 x 54 mt, almost square", Musei Capitolini), "apparently from 4 to 5 metres" high, fronting south-south-east with its axis "about 26½ degrees to the east" of north–south. Hexastyle, "three rows of six columns" in the porch, a row down each flank and a closed back, three cellae (P&A; Musei Capitolini); areostyle (Vitruvius 3.3.5); Doric columns on the coins of 43 BCE, so plain Tuscan here; their height, 13.5 m, is a guess, about six of the 2.23 m that their bases measured across. Catulus "first gilded the bronze tiles of the Capitol" (Pliny, NH 33.57), and a chariot group stood on the apex. Its pediment as the denarii of Petillius Capitolinus show it about 43 BCE: "in the tympanum is a seated figure of Jupiter between two other figures, reclining (?)", "armed figures" standing up the slopes, and "demi-horses at the sides, and a demi-horseman at the apex", "between three of which [columns] are hanging ornaments" (Grueber 1910, vol. 1, pp. 571–572, nos. 4217–4225; the coins in Bochum, M 3332, and Stuttgart, MK 26376, looked at): the half-horses drawn as a pair at each corner, the chariots they stand for left out, and the pediment\'s figures gilt, as Vitruvius 3.3.5 has such gables. Before the fire the gilt shields of 193 are drawn as five, their number not known. Whether the temple filled the whole platform is disputed (Arata, MEFRA 122, 2010; Kaderka and Tucci 2021): it is drawn filling it, as P&A and the Musei Capitolini have it. Its works, 81 to 70 BCE, are drawn a year at a time (capitolinus.ts), and after them to 62 a scaffold and a small yard round the finished temple; how far each year had got is a guess.',
  },
  'area-capitolina': {
    model: 'porticus',
    // `at` is the temple's centre, towards the back of the precinct.
    at: [12.4819, 41.8924],
    atLocal: [0, -18],
    size: [119, 109],
    bearing: 153,
    level: 'top',
    depth: 5,
    h: 5.5,
    order: 'tuscan',
    paving: 'tufa',
    propylon: { w: 14, columns: 4, gate: 5 },
    raised: true,
    // The temple of Fides stands against the wall.
    gap: [19.5, 42.5],
    ramp: { w: 8, landing: 14.5 },
    statues: statuesIn(-1e4),
    phases: CHANGES.map((from) => ({ from, statues: statuesIn(from) })),
    why: 'The platform round the temple, "something more than one hectare", reaching "about 35 metres" east of it, "not more than 30" west and 40–45 in front, with only a narrow strip behind; porticoes along the inside of its wall from 159 BCE (Velleius 2.1.2), its gate in the middle of the south-east side (P&A, Area Capitolina, pp. 47–50). Drawn as a terrace on the summit, its walls down the slopes in squared stone ("the lower parts of the Capitol also were built of hewn stone" in 388 BCE, Livy 6.4). The way up to the gate has left no trace: it is drawn as P&A think probable (Clivus Capitolinus, p. 123), the clivus reaching the platform\'s substructures on the north-east, turning, and climbing along its south-east side to the gate; its slope, about 1 in 7, comes from the ground, where they give "perhaps 1:15", and its width is a guess. The statues are those the sources name in the open court, but where each stood is not known, except the kings, "at the door close by" the temple (Appian, BC 1.16): the kings and Brutus, and Caesar beside them (Dio 43.45.3–4); the colossal Jupiter of Carvilius with Carvilius at its feet (Pliny, NH 34.43); a Jupiter on a pillar, melted by lightning in 65 BCE (Dio 37.9.1) and replaced in 63 by a larger one looking to the east (Dio 37.34.3; Cicero, Cat. 3.20); the great Hercules of 305 (Livy 9.44); Lysippus\'s Hercules from Tarentum, with Fabius on horseback near it (Plutarch, Fabius 22), drawn sitting without his weapons, as it is said to have been seen later in Constantinople, a guess, since no source for that has been read; the Apollo Marcus Lucullus took from Apollonia, "45 ft. high" (Pliny, NH 34.39; Strabo 7.6.1), drawn from 71 BCE, when he came home; Marius\'s trophies, which Sulla threw down and Caesar put back as aedile in 65 (Suetonius, Iul. 11; Plutarch, Caesar 6), drawn as two; and the gilded horsemen of Metellus Scipio, there by 50 BCE (Cicero, Att. 6.1.17), drawn as three. Only the Apollo\'s height is recorded. The other men in togas stand for the many whose statues so filled the court that Augustus moved some out (Suetonius, Cal. 34). Not drawn, since where they stood is not known: the temple of Ops and the smaller temples and shrines, and the bronze tablets of laws and treaties.',
  },
  'aedes-iovis-tonantis': {
    model: 'temple',
    // Just inside the precinct's gate, on the right, facing the way in.
    at: [12.482519, 41.892029],
    on: 'area-capitolina',
    size: [13, 20],
    bearing: 243,
    plan: 'prostyle',
    front: 6,
    porch: 2,
    order: 'corinthian',
    column: 8.6,
    podium: 2.4,
    stairs: 'front',
    // Its works are drawn year by year (packages/engine/src/rome/marmor.ts).
    ownWorks: 'iuppiter-tonans',
    sculpture: 'bells',
    why: "On the north side of the entrance to the Area Capitolina, beside the road up, as DAR (Iuppiter Tonans, Aedes) thinks likely; others put it south of the road. Six columns across on Augustus's coins (P&A, p. 306); its walls of solid blocks of marble (Pliny, NH 36.50); bells hung along its gable (Suetonius, Aug. 91). Its size, order, height and the way it faced are guesses, taken small to fit between the road and the precinct's wall.",
  },
  'fornix-scipionis': {
    model: 'arch',
    // Over the road at the landing before the precinct's gate.
    at: [12.482446, 41.891831],
    on: 'area-capitolina',
    size: [7.8, 3],
    bearing: 63,
    span: 4.6,
    h: 6.6,
    attic: 1.8,
    statues: 7,
    horses: true,
    basins: true,
    guessed: true,
    why: 'Scipio Africanus\'s arch of 190 BCE "on the Capitol, facing the road by which we ascend to it, with seven gilded statues and two horses, and … two marble cisterns in the front of the arch" (Livy 37.3.7), "at the top of the clivus Capitolinus" (P&A, Fornix Scipionis, p. 212). Nothing of it survives: a plain single arch over the head of the road, its size taken from the road\'s, itself a guess.',
  },
  tabularium: {
    model: 'tabularium',
    at: [12.48356, 41.89293],
    size: [72, 45],
    bearing: 118,
    // Its levels as Delbrück measured them, from the threshold of the stair's door at
    // 20.48 m (Tafel VI, VII): the gallery's floor, the building's level, at 35.80 m.
    level: 35.8,
    // Cut into the saddle behind and at its ends; on the Forum side its substructure
    // stands from the ground at that door; along its north-east end a street at the
    // gallery's floor (Delbrück, p. 40).
    cut: {
      sides: [false, true, true, true],
      h: 12,
      foot: 20.5,
      street: [false, false, false, true],
    },
    gallery: { h: 10, order: 'doric', open: true, pier: 2.9, arch: 7.5 },
    bays: 11,
    windows: 6,
    // What stood on top is not known: a second arcade as high as the first, Ionic, and
    // ranges round a court behind it, as the Digitales Forum Romanum draws it.
    upper: { order: 'ionic', h: 6.5, set: 1.5 },
    // Veiovis's temple stands in its west corner, built round (Musei Capitolini).
    notch: [8, 36, -22.5, -4],
    why: 'Catulus\'s building of 78 BCE (CIL VI 1314) under the Palazzo Senatorio, whose outline it is, about 72 m along the Forum (OpenStreetMap, way 136630993), built from 78 BCE, probably to 65 (DAR, after Mura Sommella, LTUR). As Delbrück measured it (Hellenistische Bauten in Latium I, 1907, pp. 23–46, Tafeln III–IX), its heights from the threshold of the stair\'s door, "20,48 ü M" (Tafel VI, VII). The Forum side: a retaining wall from the ground below the saddle almost to the saddle\'s height (p. 29), "50 Fuß" against columns of 30 (p. 36), of 25 courses that "treten leicht zurück, die oberste — Binder — kragt vor", its free face stuccoed from the start (p. 29), the stucco "sehr dicht, blaßgelblich" (p. 28), its courses drawn showing through it as lines, with "six recesses with narrow windows" (P&A, Tabularium, p. 507), each "zwei Schichten hoch, außen eine Steinbreite weit", under the fourth to ninth bays from the north-east, the last "in Rücksicht auf den Concordientempel südwestlich verschoben" (Delbrück, p. 30, Tafel VIII); Concord\'s back "tight against" it (Richardson, p. 99), its blocks left rough behind the temple of 121 (Delbrück, p. 29); the door of the great stair of "sixty-six steps" (P&A, p. 507) "unter dem neunten Joche der Bogenhalle von Nordosten gezählt", its posts, lintel and cornice of travertine (Delbrück, p. 31, Tafel VII). On it the gallery, its floor at 15.32 over the threshold, 35.80 m (Tafel VI, VII): "5 m wide and 10 m high", eleven arches "7.50 metres in height" between Doric half-columns (P&A), vaulted, carrying "die Bettung des Pavimentes der Porticus" and over its entablature "eine niedrige Attika" (Delbrück, p. 35), closed at its south-west end by a barrel vault (p. 40), its back wall open "im dritten, vierten, neunten, zehnten, elften Joche von Nordosten" to square chambers (p. 33), mostly of sperone, travertine "für die Imposten der Pfeilerreihe, die Kapitelle und den Architrav der Halbsäulenordnung" (p. 33). The colonnade on it, of travertine, Corinthian, its columns "etwa 10 m" high (p. 44), is "etwa flavische Zeit, ist also ein nachträglicher Zusatz oder ein Erneuerungsbau, — welches von beiden, entzieht sich der Beurteilung" (p. 46): whether one stood there in 78 BCE, and its form if so, is not known, and it is left out. Behind it substructures and rooms whose floor "liegt … so hoch wie in der Bogenhalle" (p. 42), under a platform at the gallery\'s top, "47.5 m asl" in Tucci (2014, pp. 43–123, quoted, not read). On the platform "irgend ein Oberbau ist hier anzunehmen, kann aber nur leicht gewesen sein, da sich gar nichts erhalten hat"; halls behind the gallery\'s middle, "sehr hoch", are inferred from the substructures "mit geringerer Sicherheit", and one travertine block is thought to come from "der gemeinsamen Imposte zweier paralleler Tonnengewölbe", over voids in the substructures (pp. 44, 46). Its form not being known, it is drawn as the Digitales Forum Romanum (Humboldt-Universität zu Berlin; Holter 2014, p. 3 and Abb. 2) reconstructs it: "mit einem zweiten, gleich hohen Geschoss mit Arkadengalerie", in the Ionic order "alternierend zur dorischen Ordnung unten", and behind it ranges with colonnades round an open court. It leaves out the travertine Corinthian order found at the building\'s foot, too tall for a second storey, which some give to a temple on top. The height of the court\'s ranges and its size are drawn, and the platform is paved (p. 35). The south-west end "leicht geböscht", with three wall strips and between the two north-western a deep niche (pp. 37, 40), the Clivus Capitolinus climbing at its foot (p. 37); the north-east wall begins a course under the gallery\'s floor, a street along it climbing from that level (p. 40); the north-west front "etwas über dem Pflaster der Bogenhalle", on a socle of travertine over travertine paving (p. 40). Its walls stuccoed, travertine for "Stufen, Türeinfassungen, ungeschützte Zierglieder" (p. 26). Not given in what was read: the ground behind Concord (drawn at the door\'s level), the upper storey\'s form and size, the niche\'s height; the Musei Capitolini put the ancient saddle "circa 8 metri al di sotto dell\'attuale", against Delbrück\'s paving at the gallery\'s level along its north-west front. Its works, 78 to 66 BCE, are drawn a year at a time (tabularium.ts) on the plan of his fig. 23, by the method he read off its marks (pp. 26–30); how far each year had got is a guess. Facing about 118°, down the Forum.',
  },
  'aedes-iunonis-monetae': {
    model: 'unknownTemple',
    size: [12, 20],
    bearing: 135,
    level: 'top',
    guessed: true,
    why: 'Its site is disputed and its form unknown (P&A, Iuno Moneta, pp. 289–290; Arata, MEFRA 122, 2010), so it is the plain shape of DEFAULT_TEMPLE. It faces the saddle of the hill, a guess.',
  },
  'aedes-veiovis': {
    model: 'temple',
    at: [12.4833, 41.89285],
    // At the Tabularium's floor round it (Delbrück, Tafel VI, VII): its own level is
    // not published in the sources read.
    level: 35.8,
    size: [15, 18],
    bearing: 220,
    plan: 'prostyle',
    front: 4,
    // Four columns in all.
    porch: 1,
    order: 'ionic',
    column: 7,
    podium: 3,
    stairs: 'front',
    porchWidth: 9,
    cellaWidth: 15,
    cellaDepth: 8.9,
    baseColour: TRAVERTINE,
    why: 'Rebuilt with the Tabularium in the first quarter of the 1st century BCE and left standing in its west corner: a cella wider than deep, "15 m wide × 8.90 m deep", a porch of four travertine columns narrower than it, a high podium with a frontal flight (Sovrintendenza; Musei Capitolini; Vitruvius 4.8.4), facing the street up from the Clivus Capitolinus at about 220°.',
  },
  'aedes-fidei': {
    model: 'unknownTemple',
    // On the precinct's south-west side near its southern corner, over the Tarpeian
    // cliff, its back to the precinct wall, facing into the precinct.
    at: [12.4817, 41.89184],
    size: [20, 32],
    level: 'top',
    bearing: 63,
    // Until Scaurus's rebuilding the first temple, of unknown form, on part of the later site.
    extent: [12, 20],
    phases: [
      {
        from: -114,
        model: 'temple',
        extent: [20, 32],
        plan: 'sine-postico',
        front: 6,
        order: 'ionic',
        column: 11,
        podium: 2.5,
        stairs: 'front',
      },
    ],
    guessed: true,
    why: 'Scaurus\'s temple of 115 BCE on the south edge of the Area Capitolina: hexastyle, columns down the flanks and none behind, on a podium "at least 2 m high, about 20 × 30–35 m" (DAR, Fides, after Reusser 1993; Freyburger); columns of about 10–12 m. Rebuilt by Scaurus between 115 and 109 (Cicero, ND 2.61; DAR, after Reusser, pp. 55, 64); Calatinus\'s temple of the 250s before it is of unknown form, so it is the plain shape of DEFAULT_TEMPLE until then; Scaurus\'s rises 115–110. It stood "on the SW edge of the Area Capitolina", on the evidence of the statue base of Fides and the treaty tablets fallen into the Piazza della Consolazione, a Marble Plan temple "facing into the Area Capitolina" (DAR; Reusser 1993, 62, 78), near the Tarpeian cliff (Jordan, in P&A, p. 510): placed there against the precinct wall, facing across the precinct. Platner & Ashby call the same corner south-east in one article and south-west in another.',
  },
  // The sacred ground on the south-west Palatine, where the three temples stood together.
  'area-magnae-matris': {
    model: 'terrace',
    at: [12.485037, 41.88937],
    size: [57, 55],
    bearing: 222,
    level: 41.5,
    ledge: true,
    // The hill goes on rising behind it.
    ease: 16,
    paving: 'tufa',
    basin: { at: [18.5, 22.5], size: [3, 3.6] },
    // The Scalae Caci, down between the platform and Augustus's house from before Victory's
    // temple, to the ground's height where the street comes out from under the vaults.
    stair: { u: [-27, -23], v: [9.5, 29.4], fall: 5.9 },
    kept: [-29, 29, 27, 54],
    // After the fire of 111 BCE carried out over the street, on vaults with shops in them.
    // The street's heights are those of the ground along it.
    phases: [
      {
        from: -108,
        deck: { u: [-16.5, 21], out: 17, shops: 7, street: { wide: 4.4, z: [-6.1, -14] } },
      },
    ],
    why: 'The "large, paved platform" before the Magna Mater\'s steps where her games were played (DAR, Magna Mater, Aedes; Cicero, De haruspicum responso 24), one level with the shrine and temple of Victory beside it. It ended at the Clivus Victoriae until some time after the fire of 111 BCE, when "modest vaults" carried it over the street, with shops "opening onto the street" in them (DAR, after Pensabene): drawn as a barrel over the street and a row of vaulted rooms with their doors on it, stepping down with the slope; that they were open in the outer wall too is a guess. Its edges are drawn on Rose\'s plan after Carandini\'s Atlas (JRA 38, 2025, fig. 5, scale bar 40 m), laid on OpenStreetMap\'s outline of the Magna Mater\'s podium (the House of Livia then falls within a metre of its own): the street\'s inner side, and the outer side of the later building over it. Its south edge is "indeterminate" (DAR), its paving\'s stone, its height over the slope, the shops\' number and how steep the stair was are guessed. The stair ran "between the platform of the Temple of Magna Mater and a foundation wall belonging to Augustus\' residence" and its steps "intersect the Clivus Victoriae as it emerged from below the platform" (DAR, Scalae Caci): it is drawn down to the street there and no further, since how far it went on "is unknown". The basin, "3 x 3.6 m" of tufa, lay before the temple; its spot is a guess.',
  },
  'aedes-magnae-matris': {
    model: 'temple',
    at: [12.484959, 41.889458],
    size: [17.1, 40.5],
    bearing: 203,
    plan: 'prostyle',
    front: 6,
    porch: 3,
    order: 'corinthian',
    column: 11,
    // Until the fire of 111 BCE the temple of 191 on its lower podium of tufa blocks.
    podium: 4.5,
    stairs: 'front',
    ownWorks: 'magna-mater',
    phases: [{ from: -109, podium: 5.5 }],
    why: 'The temple of 191 BCE stood on a podium of "massive tufa blocks" (Nash 1961); burnt with "a very great part of the city" in 111 (Obsequens 39), it was rebuilt by a Metellus, probably Numidicus (consul 109), "on a higher podium" (Latham 2012, p. 94) of concrete faced in opus quasi reticulatum (Nash), on the same plan (DAR, after Pensabene); both heights are not published, the later taken from the fourteen steps on an Augustan relief and the ground\'s fall. The Metellan temple: "33.18 × 17.10 m" without the flight across its whole front, some 8 m more, six columns across a porch three bays deep (Rose 2025, fig. 6), of peperino (P&A, Magna Mater, pp. 323–326), drawn Corinthian as the Augustan temple was; facing about 203°. Placed on Rose\'s plan after Carandini\'s Atlas (JRA 38, 2025, fig. 5, scale bar 40 m), laid on OpenStreetMap\'s outline of the Magna Mater\'s podium (the House of Livia then falls within a metre of its own). The columns\' height is guessed. Burnt again in 3 CE and rebuilt by Augustus on the same foundations and podium, "a prostyle, hexastyle superstructure in the Corinthian order with a sculpted pediment" (DAR): drawn alike, its gable\'s figures left out, its works of 4 to 8 CE a guess.',
  },
  'aedicula-victoriae-virginis': {
    model: 'temple',
    at: [12.485212, 41.889478],
    size: [7.4, 12],
    bearing: 213,
    plan: 'prostyle',
    front: 4,
    porch: 1,
    order: 'ionic',
    column: 4.6,
    podium: 1.5,
    stairs: 'front',
    guessed: true,
    why: 'Cato\'s shrine of 193 BCE "near the temple of Victory" (Livy 35.9.6), whose foundations between that temple and the Magna Mater measure "ca. 12 x 7.40 m"; four columns across would fit them, and two Ionic capitals were found there (Rose 2025). Placed and turned on her fig. 5; its heights are guessed.',
  },
  'aedes-victoriae': {
    model: 'temple',
    at: [12.48528, 41.889335],
    size: [19.35, 33.4],
    level: 41.5,
    ease: 16,
    bearing: 219,
    plan: 'sine-postico',
    front: 6,
    flank: 9,
    porch: 2,
    fullPorch: true,
    // Tufa columns until its restoration in the third quarter of the 1st century BCE.
    order: 'tuscan',
    column: 11,
    podium: 3,
    stairs: 'front',
    phases: [{ from: -39, order: 'corinthian' }],
    why: "Identified by Pensabene beside the Magna Mater: 33.40 by 19.35 m on a high podium of tufa, six columns across in a double row and nine down each flank, none behind (DAR, Victoria, after Pensabene; Rose 2025, fig. 6), Corinthian from a restoration of \"the third quarter of the 1st c. B.C.\" (DAR, after Pensabene, LTUR), taken as about 40 BCE; before it its tufa columns are drawn Tuscan, their order not recorded. Placed and turned on Rose's plan after Carandini's Atlas (JRA 38, 2025, fig. 5, scale bar 40 m), laid on OpenStreetMap's outline of the Magna Mater's podium (the House of Livia then falls within a metre of its own). Its heights and the flight before it are guessed.",
  },
  'aedes-apollinis-palatini': {
    model: 'temple',
    ownWorks: 'apollo-palatinus',
    // `at` is the temple's centre, towards the back of its site, whose front its altar stands on.
    at: [12.48569, 41.8888],
    atLocal: [0, -15],
    size: [30, 74.2],
    // The ground its foundations were laid on, and how far its square was built up over that.
    level: 40.2,
    rise: 7.5,
    bearing: 228,
    extent: [25.4, 44.2],
    offset: [0, -15],
    plan: 'pseudoperipteral',
    front: 6,
    // Three rows deep, and its cella six bays long on the lines of its columns.
    porch: 3,
    porchGap: 3.92,
    margin: 2.32,
    middle: 4.28,
    brow: 1.4,
    order: 'corinthian',
    column: 14.8,
    diameter: 1.52,
    podium: 3.5,
    stairs: 'front',
    flight: 5.2,
    stairWidth: 0.8,
    quadriga: true,
    sculpture: 'angles',
    // The altar with Myron's four oxen before the steps (Propertius 2.31.5–8).
    altar: 8,
    why: "Begun after Octavian's victory of September 36 BCE on ground of his house struck by lightning, dedicated on 9 October 28 (Dio 49.15.5, 53.1.3). Its plan is Zink's from the ruin (JRA 25, 2012, pp. 388–402, figs. 6–7): six columns across and ten along, the first three of each flank free and the rest half-columns on the cella's walls; 4.28 m between the middle pair, 4.12 the others of the front and 3.92 along the flanks, 1.52 m thick; \"almost 15 m\" high, drawn 14.8, on a podium 3.5 m over its square, about 25.4 by 44.2 m with its steps between their cheeks (the last measured on fig. 6 by its scale), \"about 26 m\" in all; facing south-west over the Circus. Of solid Luna marble (Platner and Ashby, p. 17). On its roof the chariot of the Sun (Propertius 2.31.11), and at the angles of its gable marble statues by Bupalus and Athenis of Chios (Pliny 36.13), drawn as draped women, their subjects unknown. Its square stood 47.7 m above the sea (Pensabene and Gallocchio 2022, fig. 17), 7.5 m over the ground drawn for Octavian's house. Its works are drawn year by year by the engine's palatinus.ts, where their sources are.",
  },
  'porticus-apollinis-palatini': {
    model: 'danaids',
    ownWorks: 'danaids',
    on: 'aedes-apollinis-palatini',
    at: [12.48569, 41.8888],
    // Its middle lies before the temple's.
    atLocal: [0, -25.3],
    size: [101.4, 82.6],
    bearing: 228,
    rise: 7.5,
    depth: 7.5,
    h: 5.8,
    order: 'ionic',
    colour: '#D9C08C',
    wall: '#E2D6BE',
    temple: { half: 17, back: 7.6 },
    gate: { w: 4.4, porch: 4.2, fall: 2.4 },
    house: { w: 2.8, back: 6.6 },
    doors: [10.7, 31.3],
    altar: 4.8,
    street: { from: -46, to: 11, back: 15.5, fall: 2.4 },
    // The houses on the ground before its gate stand until it is begun.
    taken: { from: -34, ground: [-46, 52, -59.3, -41.3] },
    why: "The portico took in the temple, and its foundations on the east and west ran on along the temple's flanks (Pensabene and Gallocchio 2022, §§ 2, 19); on the north it kept to the paved street south of the House of Livia, and on the west to the line of that house's west side (§ 21): about 107 m across, measured on their plan, and drawn 101 so that its west wall, by that line, stands clear of the Scalae Caci as they are drawn. Its square stood 47.7 m above the sea (fig. 17). Its columns fluted, Ionic and of yellow Numidian marble (§ 19), statues of the daughters of Danaus between them (Ovid, Tristia 3.1.61–62), and Myron's four oxen round the altar (Propertius 2.31.7–8). Drawn closed on the south along the outer of the great walls before the temple, some 46 m from its steps, which leaves an open court near the 93 by 28 m Fleury and Madeleine restore before it (2019). Whether it closed there or further down the hill, on one terrace or two, is not settled; Quenemoen gives it two storeys (AJA 110, 2006, abstract), Digital Augustan Rome a terrace of about 70 by 30 m. Guessed: its height, 5.8 m to the capitals' tops, its depth of 7.5 m, its bays, the gate on the north with its porch and steps, the paved ground before it, where in the back wall Augustus' door stood (on the Sorrento base it opens in the portico, §§ 4, 20) and the passage from it to the House of Livia, the piers on its outer walls, and which bays the statues stood in. The engine's danaids.ts draws it and its works.",
  },
  'bibliotheca-apollinis': {
    model: 'bibliotheca',
    on: 'aedes-apollinis-palatini',
    at: [12.48569, 41.8888],
    // Against the portico's south-east side, its front turned to the temple's square.
    atLocal: [46.3, 61.6],
    size: [41.2, 19.6],
    bearing: 318,
    rise: 7.5,
    h: 13,
    wall: '#E2D6BE',
    why: 'On the south-east side of the portico. Two buildings already under Augustus (Pensabene and Gallocchio 2022, § 2); Fleury and Madeleine give him one, and the second to Domitian (2019). Each hall "environ 19,50 m sur 17,50 m" inside (Fleury and Madeleine 2019), placed on Pensabene and Gallocchio\'s plan, without the apses, which are Domitian\'s. Their height, 13 m to the eaves, their gabled roofs, windows and doors are guessed.',
  },
  'domus-liviae': {
    model: 'domus',
    size: [22, 40],
    at: [12.485735, 41.889212],
    bearing: 312,
    h: 6,
    // The court with the painted rooms, then the higher one among the service rooms.
    courts: [
      [12.5, 9.6, 1, 14.4, false],
      [5.5, 9, 4.2, -9.4, false],
    ],
    // Only the eastern court had a pool for rain, and the way in was from that side (DAR).
    pools: [1],
    rearDoor: true,
    halls: { n: 3, w: 2.6 },
    why: 'About 40 by 22 m (OpenStreetMap, relation 1860919; Rose 2025, fig. 5), in two parts, "each centered on a courtyard" (DAR, Domus: Livia): to the north-west a court about 13 by 10 m with three vaulted rooms on its far side (Pensabene and Gallocchio 2022, fig. 11), to the south-east a smaller one, with a pool, among small rooms; its first door "must have been from the E" (DAR), drawn in its south-east side. The first lay some 3 m below the ground round it, which the map\'s ground is too coarse to show. Its upper storeys came after Octavian took it, no source says when; its height and roofs are guessed. It stands for Augustus\'s house, burnt in 3 CE and rebuilt (Dio 55.12.4), whose own walls after that are not known: drawn as before.',
  },
  'domus-augusti': {
    model: 'domus',
    ownWorks: 'domus-augusti',
    at: [12.485188, 41.888867],
    size: [35, 49],
    bearing: 229,
    // The terrace that Apollo's square, partly over it, is built up from.
    level: 40.2,
    h: 7,
    courts: [[22, 22, 1, 9, false]],
    colonnade: 0,
    walk: 4,
    halls: { n: 3, w: 4 },
    // The second court, begun in 36 BCE on the ground of houses he had bought.
    taken: { from: -35, ground: [-55, -17, -13, 28] },
    why: "The house excavated by Carettoni below the House of Livia. Placed on Pensabene and Gallocchio's plan (2022, fig. 11), laid on OpenStreetMap's outlines of the House of Livia and of Apollo's temple, which both show: its rooms are west of the temple, about 19 m deep, the great ones side by side on a court about 22 m square with a walk about 4 m deep round it (fig. 6). The outline OpenStreetMap calls the Domus Augusti (way 132581385), before the temple, is where the second court was begun after 36 BCE. The small rooms on its west side, towards the Scalae Caci, some 11 m more, are left out: the platform of the Magna Mater and the stairs, whose own edges are guessed, are drawn over them. Its floors lay some 8 m below the House of Livia's; the ground here cannot follow that. Its height, roofs and south-west side are conjectural. Its two spells of building are drawn by the engine's octavian.ts, where their sources are.",
  },
  'casa-romuli': {
    model: 'hut',
    at: [12.484895, 41.888985],
    size: [3.6, 4.9],
    kept: [-7, 7, -5, 11],
    bearing: 225,
    h: 1.9,
    why: 'A thatched hut kept up as a relic and rebuilt in the same style when damaged (Dionysius 1.79.11); drawn as the excavated Iron Age huts on the Cermalus, "c. 5 x 4 m" (DAR), Hut A 4.9 by 3.6 m. Burnt in 38 BCE (Dio 48.43.4) and rebuilt. Its exact spot is not known: it is drawn beside the foot of the stretch of the Scalae Caci that is drawn.',
  },
}
