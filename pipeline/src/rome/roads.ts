/**
 * The consular roads out of Rome on the plan (DESIGN.md §7.7): each from the gate of
 * the Servian Wall it left by, or the bridge it crossed the Tiber on, out past the
 * edge of the board, where it runs on as the map's own road (Itiner-e).
 *
 * Each is a line through stops, as the streets drawn from the evidence are (routes.ts,
 * which says what each kind of stop is): the gate, SITAR's reconstructions of its
 * course where it has made one (the Via Flaminia, the Appia's first mile, the
 * Latina), the pieces of its paving that excavations found, the points the sources
 * fix — the gates of the later Aurelian Wall, which stand on the older roads, the
 * forks, the bridges — and then Itiner-e's line, from where it keeps to the ancient
 * road. Between them, the easiest way over the ground, or straight where the sources
 * say the road ran straight.
 *
 * Which gate each road left by, and where it ran, is Platner & Ashby's and Ashby's
 * (data/sources.yaml); the finds and reconstructions are SITAR's (CC BY-SA 4.0,
 * data/geometry/rome-roads.geojson, fetched by sitar.ts); the modern roads that keep to
 * the ancient lines are OpenStreetMap's, read for where they run, not copied.
 *
 * After them, the roads of the southern Campus Martius, drawn as trodden earth: their
 * courses are argued from the buildings beside them, and no surface of the period is known.
 *
 * Left out, and why: the Via Ardeatina, not attested in the window and its start
 * disputed (Platner & Ashby, Via Ardeatina, pp. 560–561); the Laurentina, known only
 * from later sources; the Via Vitellia, which nobody can place (Ashby 1927, p. 227);
 * the Triumphalis and the Cornelia, which no bridge reached from the city before
 * Nero's; the Collatina, of which nothing is found within 4 km; the road from the Porta
 * Viminalis, "of minor importance" and not traceable beyond the Porta Chiusa.
 */
import type { Stop } from './routes.ts'

export interface Road {
  /** Its record in data/places/rome.yaml. */
  id: string
  /**
   * Its line is fixed by a reconstruction, a survey or the sources along its whole
   * length on the board; otherwise marked less certain.
   */
  known: boolean
  /** Drawn as trodden earth: no paving of the period is known on it. */
  earth?: boolean
  lines: Stop[][]
}

/** In order: a road another runs `onto` comes first. */
export const ROADS: Road[] = [
  {
    id: 'via-appia',
    known: true,
    lines: [
      [
        {
          gate: 'Porta Capena',
          what: 'the Porta Capena: "from it the Via Appia issued" (Platner & Ashby, Porta Capena, p. 405)',
        },
        {
          along: 19682,
          to: [12.4956, 41.8806],
          what: "its first stretch, which it shared with the Via Latina, on SITAR's reconstruction of the Latina's line (19682), to where SITAR's reconstruction of the Appia's first mile begins beside it",
        },
        {
          along: 19681,
          what: 'SITAR\'s reconstruction of "the first mile of the Via Appia between the 4th and the 1st century BCE", from excavations and the archive (19681): through the cutting of the Clivus Martis, "a little further north-east than the modern Via di Porta S. Sebastiano" (Platner & Ashby, Via Appia, pp. 559–560)',
        },
        {
          sitar: 12079,
          what: 'its paving and kerbs just outside the later Porta Appia, dated 312–201 BCE (SITAR 12079)',
        },
        {
          sitar: 11402,
          what: 'the squared-tufa wall that held up its embankment, dated 312–201 BCE (SITAR 11402), towards the crossing of the Almo',
        },
        {
          sitar: 22778,
          what: 'its paving by the steps of Domine Quo Vadis (SITAR 22778), where the Ardeatina later left it',
        },
        {
          itinere: 'Tarracinae-Rome',
          at: [12.503, 41.86697],
          what: 'Itiner-e\'s line, "absolutely straight … from just beyond the Almo" (Ashby 1927, p. 176)',
        },
      ],
    ],
  },
  {
    id: 'via-latina',
    known: true,
    lines: [
      [
        {
          onto: 'via-appia',
          at: [12.4956, 41.8806],
          what: '"The Latin Way begins … at the Appian Way, since near Rome it turns off from it to the left" (Strabo 5.3.9): it "branched off to the left from the via Appia 830 metres from the porta Capena" (Platner & Ashby, Via Latina, pp. 564–565)',
        },
        {
          along: 19682,
          what: "SITAR's reconstruction of its line (19682), to the later Porta Latina, along its paving in the Via di Porta Latina (SITAR 2268)",
        },
        {
          sitar: 12438,
          next: 'straight',
          what: 'its paving outside the Porta Latina (SITAR 12438): it ran straight "for the first 11 miles" (Platner & Ashby)',
        },
        {
          sitar: 9003,
          next: 'straight',
          what: 'its paving (SITAR 9003)',
        },
        {
          itinere: 'Rome-Tusculum',
          at: [12.51501, 41.8731],
          what: "Itiner-e's line, from by its paving at Via Latina 77d (SITAR 9018), along the modern Via Latina",
        },
      ],
    ],
  },
  {
    id: 'via-ostiensis',
    known: true,
    lines: [
      [
        {
          gate: 'Porta Trigemina',
          what: 'the Porta Trigemina: "the road from the porta Trigemina … is probably the original via Ostiensis" (Platner & Ashby, Via Ostiensis, pp. 565–566); where the gate stood is disputed (Porta Trigemina, p. 418), and it is drawn at SITAR\'s site',
        },
        {
          sitar: 4731,
          what: 'paving by the Arco di S. Lazzaro in the Via della Marmorata (SITAR 4731): it "kept under the north-west and south-west sides of the Aventine"',
        },
        {
          at: [12.47829, 41.87963],
          next: 'straight',
          what: "a scrap of paving dug up in 1886 at the north end of a row of ancient rooms, on Lanciani's plan (Forma Urbis, sheet 40, tied to coordinates by street crossings)",
        },
        {
          at: [12.4785, 41.87914],
          next: 'straight',
          what: 'the paving found at the south end of those rooms in 1884 (the same sheet)',
        },
        {
          at: [12.47885, 41.87858],
          next: 'straight',
          what: 'its paving further south, crossed by a row of ancient rooms (the same sheet)',
        },
        {
          at: [12.47939, 41.87771],
          what: "its paving at the sheet's south edge (the same sheet)",
        },
        {
          sitar: 4707,
          what: '"a piece of its pavement … found in the ditch surrounding the old Protestant cemetery in 1824" (Platner & Ashby), dated 260–240 BCE (SITAR 4707), by the later Porta S. Paolo',
        },
        {
          sitar: 22777,
          what: 'Roman paving south of the Porta S. Paolo (SITAR 22777): "the main road ran due south, and is followed by the modern road" (Platner & Ashby)',
        },
        {
          itinere: 'Rome-Ostia',
          at: [12.47731, 41.85504],
          what: 'Itiner-e\'s line; the modern road "coincided with it closely" (Ashby 1927, p. 214)',
        },
      ],
      [
        {
          gate: 'Porta Raudusculana',
          what: 'the Porta Raudusculana, from which a branch ran to the Ostiensis, "the latter (with which the Sepulcrum Cestii is orientated) falling into it a little beyond the tomb" (Platner & Ashby, Via Ostiensis)',
        },
        {
          at: [12.48143, 41.87665],
          what: 'the later Porta S. Paolo, beside the pyramid of Cestius',
        },
        {
          onto: 'via-ostiensis',
          at: [12.4803, 41.8755],
          what: 'the Ostiensis, a little beyond the pyramid',
        },
      ],
    ],
  },
  {
    id: 'via-praenestina',
    known: true,
    lines: [
      [
        {
          gate: 'Porta Esquilina',
          what: 'the Porta Esquilina: the Praenestina "began at the porta Esquilina of the Servian wall" (Platner & Ashby, Via Praenestina, pp. 566–567), and the Labicana with it (Strabo 5.3.9)',
        },
        {
          sitar: 13944,
          what: 'late Republican basalt paving, "part of the via Labicana-Praenestina in its first stretch outside the Porta Esquilina" (SITAR 13944)',
        },
        {
          sitar: 3582,
          what: 'basalt paving with a travertine kerb (SITAR 3582), by the later Porta Maggiore',
        },
        {
          at: [12.51492, 41.89138],
          what: 'the fork at the tomb of Eurysaces the baker, "which stood in the fork": the two roads "did not bifurcate until about three-quarters of a mile further on" (Ashby 1927, p. 128), "just before the Porta Praenestina" (Platner & Ashby)',
        },
        {
          at: [12.5154, 41.89159],
          what: "past the tomb's north side, which stood between the two roads (Platner & Ashby, Sepulcrum Eurysacis, p. 479)",
        },
        {
          itinere: 'Rome-Praeneste',
          at: [12.52726, 41.89124],
          what: 'Itiner-e\'s line, "almost due E." (Ashby 1902, p. 150), past its paving at Largo Preneste (SITAR 23992)',
        },
      ],
    ],
  },
  {
    id: 'via-labicana',
    known: true,
    lines: [
      [
        {
          onto: 'via-praenestina',
          at: [12.51492, 41.89138],
          what: 'the fork at the tomb of Eurysaces, where it left the Praenestina (Ashby 1927, p. 128; Platner & Ashby, Via Labicana, pp. 563–564)',
        },
        {
          at: [12.51538, 41.8912],
          what: "past the tomb's south side",
        },
        {
          itinere: 'Rome-Ad Bivium',
          at: [12.52472, 41.88775],
          what: "Itiner-e's line, along the modern Via Casilina, past its paving by the Marranella (SITAR 24216; Ashby 1902, pp. 220–221)",
        },
      ],
    ],
  },
  {
    id: 'via-tiburtina',
    known: false,
    lines: [
      [
        {
          gate: 'Porta Esquilina',
          what: 'the Porta Esquilina, which it "probably" left by (Platner & Ashby, Via Tiburtina, pp. 568–569), "the most probable" start (Ashby 1906, p. 86); others have it leave by the Porta Viminalis',
        },
        {
          at: [12.51012, 41.897436],
          what: "squarely up to the arch, which stood across the road's line",
        },
        {
          at: [12.51029, 41.89742],
          what: "the later Porta Tiburtina, the arch that carried Augustus' aqueducts over it, with its paving just outside at Via Tiburtina Antica 26 (SITAR 21288)",
        },
        {
          at: [12.51046, 41.897404],
          what: 'and squarely out of it',
        },
        {
          itinere: 'Rome-Tibur',
          at: [12.51748, 41.90012],
          what: "Itiner-e's line, along the modern Via Tiburtina, to its bridge of cappellaccio tufa over the Marranella, dated 600–301 BCE (SITAR 19400)",
        },
      ],
    ],
  },
  {
    id: 'via-salaria',
    known: true,
    lines: [
      [
        {
          gate: 'Porta Collina',
          what: 'the Porta Collina, which it passed through (Platner & Ashby, Via Salaria, pp. 567–568): "Salariam viam incipere … a porta, quae nunc Collina" (Festus, in Ashby 1906, p. 7); "immediately outside" it the Nomentana diverged (Ashby 1927, p. 59)',
        },
        {
          at: [12.4981, 41.911],
          next: 'straight',
          what: 'the later Porta Salaria, at the Piazza Fiume, "after less than a quarter of a mile" (Ashby 1927, p. 59): "the straight road from the Porta Collina to the Porta Salaria … and so on along the line followed by the modern road" (Ashby 1906, p. 9)',
        },
        {
          itinere: 'Rome-Reate',
          at: [12.49714, 41.9181],
          what: "Itiner-e's line, along the modern Via Salaria",
        },
      ],
    ],
  },
  {
    id: 'via-nomentana',
    known: false,
    lines: [
      [
        {
          gate: 'Porta Collina',
          what: 'the Porta Collina, "immediately outside" which it left the Salaria (Platner & Ashby, Via Nomentana, p. 565)',
        },
        {
          at: [12.5016, 41.9088],
          what: 'the later Porta Nomentana, 75 m south-east of the Porta Pia, reached "to the S.E. of the present Via Venti Settembre" (Ashby 1906, pp. 38–39)',
        },
        {
          itinere: 'Rome-Nomentum',
          at: [12.51493, 41.91837],
          what: 'Itiner-e\'s line, along the modern Via Nomentana, which it kept to "winding considerably" (Ashby 1906, pp. 39–41)',
        },
      ],
    ],
  },
  {
    id: 'via-flaminia',
    known: true,
    lines: [
      [
        {
          gate: 'Porta Fontinalis',
          what: 'the Porta Fontinalis, where "later topographers" place its start (Platner & Ashby, Via Flaminia, pp. 562–563)',
        },
        {
          along: 16890,
          to: [12.483811, 41.894946],
          what: "SITAR's reconstruction of its course from the Porta Fontinalis to the Ponte Milvio (16890), to its bend above the tomb of Bibulus",
          next: 'straight',
        },
        {
          at: [12.483152, 41.895158],
          what: 'past the tomb of Bibulus, whose south-west wall still stands: it was "on the east side of the via Flaminia" (Platner & Ashby, Sepulcrum Bibuli, p. 477). SITAR\'s band, under 5 m wide, brushes that wall, so the road as wide as it is drawn runs some 5 m south-west of it here, a guess',
          next: 'straight',
        },
        {
          at: [12.482838, 41.895523],
          what: "SITAR's reconstruction again (16890), 40 m past the tomb",
          next: 'straight',
        },
        {
          along: 16890,
          to: [12.4822077, 41.8966821],
          what: 'the same, past its paving under the Piazza Venezia (SITAR 6627), to where the Corso takes it up',
        },
      ],
      [
        {
          at: [12.4765059, 41.9103053],
          what: 'the north end of the Corso, at the Piazza del Popolo (OSM), which "coincides absolutely with the ancient line" (Platner & Ashby)',
        },
        {
          along: 16890,
          what: 'SITAR\'s reconstruction of its course on "in an absolutely straight line to the pons Mulvius" (16890; Platner & Ashby), past its paving at Viale delle Belle Arti, dated 220 BCE (SITAR 17882)',
        },
        {
          itinere: 'Fanum Fortunae-Rome',
          at: [12.46658, 41.93655],
          what: "Itiner-e's line, from the Ponte Milvio, past the edge of the board",
        },
      ],
    ],
  },
  {
    id: 'via-aurelia',
    known: false,
    lines: [
      [
        {
          at: [12.4786, 41.8892],
          bridge: 'pons-aemilius',
          what: 'the right-bank end of the Pons Aemilius: it "led from the pons Aemilius across the low ground on the right bank of the Tiber" (Platner & Ashby, Via Aurelia, p. 561)',
        },
        {
          at: [12.4735, 41.88929],
          next: 'straight',
          what: '"two arches of a viaduct belonging to it were found near S. Crisogono" (Platner & Ashby)',
        },
        {
          at: [12.47, 41.88948],
          what: 'by S. Maria in Trastevere, about where the map of Digital Augustan Rome has it, along the north side of the Naumachia',
        },
        {
          at: [12.4615, 41.8884],
          what: 'up the Janiculum to the later Porta Aurelia (S. Pancrazio), where it "passed through the Aurelian wall" (Platner & Ashby); its line up the hill is not known',
        },
        {
          at: [12.45748, 41.88735],
          next: 'straight',
          what: 'the modern Via Aurelia Antica, which follows it "for nearly 3 miles" (Ashby 1927, p. 225)',
        },
        {
          at: [12.45312, 41.88898],
          next: 'straight',
          what: 'the Via Aurelia Antica',
        },
        {
          sitar: 15753,
          next: 'straight',
          what: 'a stretch of the Via Aurelia Vetus (SITAR 15753)',
        },
        {
          at: [12.44288, 41.88918],
          what: 'the Via Aurelia Antica, past the edge of the board',
        },
      ],
    ],
  },
  {
    id: 'via-campana',
    known: false,
    lines: [
      [
        {
          at: [12.4786, 41.8892],
          bridge: 'pons-aemilius',
          what: 'the right-bank end of the Pons Aemilius: its first stretch was the later Via Portuensis\', which "started from the pons Aemilius" (Platner & Ashby, Via Campana, p. 561; Via Portuensis, p. 566)',
        },
        {
          at: [12.476172, 41.887322],
          what: 'clear of the east end of the house under S. Cecilia (SITAR 27527), whose floors reach some 24 m east of its atrium: that the road passed on this side of it is a guess',
        },
        {
          at: [12.47471, 41.88463],
          what: 'clear of the low ground by S. Francesco a Ripa, about where the map of Digital Augustan Rome has it',
        },
        {
          at: [12.47257, 41.88315],
          what: 'the same: by the later Porta Portuensis',
        },
        {
          sitar: 11922,
          what: 'a road running north–south, 4–5 m wide, beside a burial ground of the 1st century BCE (SITAR 11922), on the shared stretch before the Portuensis "diverged to the right into hilly country from a far older road, the Via Campana" (Ashby 1927, p. 217)',
        },
        {
          sitar: 21399,
          what: 'its paving (SITAR 21399), which keeps "to the valley of the Tiber" (Platner & Ashby, Via Portuensis)',
        },
        {
          sitar: 10390,
          what: 'the Via Campana along the foot of the slope, "at first gravelled", paved about the 1st century BCE (SITAR 10390, 10391)',
        },
        {
          sitar: 24568,
          what: 'its carriageway between tufa walls, about 3.40 m wide, with wheel ruts (SITAR 24568)',
        },
      ],
    ],
  },
  {
    id: 'road-circus-flaminius',
    known: false,
    earth: true,
    lines: [
      [
        {
          gate: 'Porta Carmentalis',
          next: 'straight',
          what: 'the Porta Carmentalis, by which two heifers "were led from the temple of Apollo into the city" (Livy 27.37)',
        },
        {
          at: [12.4805, 41.89125],
          next: 'straight',
          what: 'the Forum Holitorium, before the fronts of its temples (Vitti 2010, § 10), to about 15 m',
        },
        {
          at: [12.48032, 41.8917],
          next: 'straight',
          what: 'past the front of the temple of Pietas, to about 15 m',
        },
        {
          at: [12.48008, 41.89206],
          next: 'straight',
          what: 'the bend north of it, "poco dopo piegare verso sud" (Vitti)',
        },
        {
          at: [12.47955, 41.89213],
          next: 'straight',
          what: 'the south edge of the platform of Apollo\'s temple, which it "dovesse lambire" (Vitti)',
        },
        {
          at: [12.47913, 41.89221],
          next: 'straight',
          what: 'the south corner of the Porticus Metelli, parallel to the fronts of its temples (Vitti)',
        },
        {
          at: [12.47857, 41.8925],
          next: 'straight',
          what: "the middle of the portico's front",
        },
        {
          at: [12.47795, 41.89275],
          next: 'straight',
          what: "the portico's west corner",
        },
        {
          at: [12.47749, 41.89291],
          next: 'straight',
          what: "the Via del Portico d'Ottavia (OSM), under which Platner & Ashby report undated paving",
        },
        {
          at: [12.47686, 41.89314],
          next: 'straight',
          what: 'the Via di S. Maria del Pianto, the same',
        },
        {
          at: [12.47571, 41.89362],
          next: 'straight',
          what: 'the end of the Circus, to about 20 m',
        },
        {
          at: [12.47487, 41.89407],
          next: 'straight',
          what: 'on under the Via dei Giubbonari and the Via dei Cappellari, a way "replicato dalle attuali vie" of those names (Montalbano 2018, p. 168)',
        },
        {
          at: [12.473355, 41.894424],
          next: 'straight',
          what: "round the south of Pompey's theatre: its paving came up in the Via dei Giubbonari in 1886 (Montalbano, id 145), but the theatre as it is drawn reaches some 15 m over the modern street, so the road is put just outside it, a guess",
        },
        {
          at: [12.472856, 41.894659],
          next: 'straight',
          what: 'the same',
        },
        {
          at: [12.4715, 41.89576],
          next: 'straight',
          what: "the Campo de' Fiori, by the paving found in 1865 near the Via dei Balestrari (Montalbano, id 105)",
        },
        {
          at: [12.47034, 41.89644],
          what: 'along the Via dei Cappellari, where no paving is known, only a late portico on the line (Montalbano, id 160); short of the river, a guess, so it is lost in the grass',
        },
      ],
    ],
  },
  {
    id: 'road-falegnami',
    known: false,
    earth: true,
    lines: [
      [
        {
          onto: 'road-circus-flaminius',
          at: [12.47545, 41.89385],
          next: 'straight',
          what: 'the road by the Circus: before the Via Arenula was cut the street "confluiva direttamente su via dei Giubbonari" (Montalbano 2018, p. 169)',
        },
        {
          at: [12.47656, 41.894],
          next: 'straight',
          what: 'the Via dei Falegnami, under which its paving was seen 4.10 m down in 1894, running as the modern street does (Montalbano, id 34)',
        },
        {
          at: [12.47743, 41.89393],
          next: 'straight',
          what: 'the Piazza Mattei, as far as the paving was followed',
        },
        {
          at: [12.47805, 41.89385],
          what: "along the south of Balbus' theatre, short of its stage, a guess",
        },
      ],
    ],
  },
  {
    id: 'road-tiber-bank',
    known: false,
    earth: true,
    lines: [
      [
        {
          gate: 'Porta Carmentalis',
          next: 'straight',
          what: 'the Porta Carmentalis, where it "aveva origine" (Montalbano 2018, p. 216)',
        },
        {
          at: [12.48028, 41.89081],
          next: 'straight',
          what: 'the south side of the temple of Spes, a guess',
        },
        {
          at: [12.47955, 41.89081],
          next: 'straight',
          what: 'behind the temples of the Forum Holitorium, a guess',
        },
        {
          at: [12.47911, 41.891],
          next: 'straight',
          what: 'the bank behind the stage of the Theatre of Marcellus, where the street passed (Montalbano 2018, p. 215)',
        },
        {
          at: [12.47878, 41.89124],
          next: 'straight',
          what: 'the same',
        },
        {
          at: [12.47859, 41.89144],
          next: 'straight',
          what: 'the head of the Pons Fabricius',
        },
        {
          at: [12.47827, 41.8916],
          next: 'straight',
          what: 'along the river, "a pochi metri dalla riva" (Montalbano 2018, p. 216), to about 15 m',
        },
        {
          at: [12.4777, 41.89171],
          next: 'straight',
          what: 'the same',
        },
        {
          at: [12.47718, 41.89181],
          next: 'straight',
          what: 'the same',
        },
        {
          at: [12.47667, 41.89184],
          next: 'straight',
          what: 'the same',
        },
        {
          at: [12.47598, 41.89182],
          what: 'the street of the vicus Aescleti, a guess',
        },
      ],
    ],
  },
  {
    id: 'road-capitol-foot',
    known: false,
    earth: true,
    lines: [
      [
        {
          onto: 'road-circus-flaminius',
          at: [12.48018, 41.8919],
          next: 'straight',
          what: 'the road from the Porta Carmentalis, at its bend by the temples (SITAR 16428)',
        },
        {
          at: [12.48026, 41.89235],
          next: 'straight',
          what: "the east side of the precinct of Apollo and Bellona, on SITAR's reconstruction (16428) but some 8 m further east, clear of the portico drawn there",
        },
        {
          at: [12.48023, 41.89271],
          next: 'straight',
          what: "SITAR's reconstruction (16428), behind the temples",
        },
        {
          at: [12.48054, 41.89293],
          next: 'straight',
          what: "the same, along the Capitol's foot",
        },
        {
          at: [12.48186, 41.89379],
          next: 'straight',
          what: 'the same',
        },
        {
          at: [12.48262, 41.89552],
          what: 'its end, near the Via Flaminia',
        },
      ],
    ],
  },
  {
    id: 'road-vicus-aescleti',
    known: false,
    earth: true,
    lines: [
      [
        {
          at: [12.47385, 41.89278],
          next: 'straight',
          what: 'short of the fields of the Campus, a guess: how far it ran is not known, so it is lost in the grass',
        },
        {
          at: [12.47486, 41.8922],
          next: 'straight',
          what: 'before the shrine of the vicus Aescleti, which "faced an ancient NW-SE thoroughfare" (Digital Augustan Rome, Compitum: Vicus Aesc(u)leti), with a portico probably of the 2nd century BCE across it (Porticus: Vicus Aesc(u)leti)',
        },
        {
          at: [12.47598, 41.89182],
          what: 'its line carried on towards the river below the Circus, a guess',
        },
      ],
    ],
  },
  {
    id: 'road-largo-argentina',
    known: false,
    earth: true,
    lines: [
      [
        {
          onto: 'road-circus-flaminius',
          at: [12.4764, 41.8933],
          next: 'straight',
          what: 'the road by the Circus; where they met cannot be determined (de Caprariis), so the nearest point',
        },
        {
          at: [12.4765, 41.894],
          next: 'straight',
          what: 'ancient paving at the corner of the Via dei Falegnami, undated (de Caprariis), to about 15 m',
        },
        {
          at: [12.47648, 41.8947],
          what: 'the south end of the strip between the Largo Argentina temples and the ground of Pompey\'s portico, whose front gives "il terminus ante quem del 55" (de Caprariis)',
        },
      ],
    ],
  },
  {
    id: 'road-area-sacra-east',
    known: false,
    earth: true,
    lines: [
      [
        {
          at: [12.47738, 41.89604],
          next: 'straight',
          what: 'short of the stream, a guess: where the road led to the north is not known, so it is lost in the grass',
        },
        {
          at: [12.47741, 41.89582],
          next: 'straight',
          what: 'the north end of the eastern portico, whose edges "lined up with the edge of the road that ran along the eastern edge of the sacred area" (De Stefano, p. 544)',
        },
        {
          at: [12.47753, 41.89481],
          next: 'straight',
          what: 'the south end of the portico as it is drawn',
        },
        {
          at: [12.47757, 41.8944],
          next: 'straight',
          what: 'west of the Theatre of Balbus, a guess: the road ran before the fronts of the temples, about 35 feet wide (Facchin 2011, p. 33), and how far south is not known',
        },
        {
          onto: 'road-falegnami',
          at: [12.47762, 41.8939],
          what: 'the street under the Via dei Falegnami, which Montalbano (2018, p. 169) takes for the link between the ways that ran north',
        },
      ],
    ],
  },
  {
    id: 'vicus-pallacinae',
    known: false,
    earth: true,
    lines: [
      [
        {
          onto: 'road-capitol-foot',
          at: [12.48232, 41.8949],
          next: 'straight',
          what: "by the Porta Fontinalis, outside which it turned off west towards the Tiber (Facchin 2011, p. 19); drawn from the way along the Capitol's foot, a guess",
        },
        {
          at: [12.4808, 41.89497],
          next: 'straight',
          what: 'the Via delle Botteghe Oscure, a guess',
        },
        {
          at: [12.4793, 41.89494],
          next: 'straight',
          what: 'between the temple of the Via delle Botteghe Oscure, which it bounded on the south (Facchin, p. 34), and the houses against the north wall of the Crypta Balbi (p. 43): Gatti saw a stretch of basalt paving here in 1938 (p. 19)',
        },
        {
          at: [12.47832, 41.89493],
          next: 'straight',
          what: 'the same',
        },
        {
          onto: 'road-area-sacra-east',
          at: [12.47755, 41.8949],
          what: 'the road before the temples of the Largo Argentina, towards which it seems to have led (Facchin, p. 33)',
        },
      ],
    ],
  },
]
