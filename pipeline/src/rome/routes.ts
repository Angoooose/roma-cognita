/**
 * The recorded streets whose course is drawn from the evidence rather than traced
 * along one modern street (DESIGN.md §7.7): the rest of a street whose first stretch
 * alone is mapped, and streets the sources place by what was found of them and by
 * the ground they crossed.
 *
 * Each is a line through stops, and each stop is a piece of evidence:
 *
 * - `sitar`: a piece of the street's paving that an excavation found, by its number
 *   in SITAR (data/geometry/rome-sitar.geojson). The street runs along it, end to end.
 * - `at`: a point the sources fix — a gate, the end of a mapped stretch, a street
 *   corner Platner & Ashby name.
 * - `onto`: where it meets another recorded street: the point of that street
 *   nearest `at`, or nearest the next stop.
 * - `gate`: a gate of the Servian Wall, by name, where servian.ts places it. The street
 *   runs straight through it, square to the wall.
 *
 * The consular roads (roads.ts) have three more:
 *
 * - `along`: a SITAR reconstruction of a road's course, drawn as a narrow band (by its
 *   number in data/geometry/rome-roads.geojson): the road runs along its middle line,
 *   from the point nearest where it has got to, to the point nearest `to` or the next
 *   stop.
 * - `itinere`: the map's own line for the road (Itiner-e, build/roads), by its name:
 *   from its point nearest `at`, the road runs on along it away from the city, past
 *   the edge of the board, so the board's road meets the map's where one gives way to
 *   the other. Always the last stop.
 * - `bridge`: the end of that bridge as it is built (bridges.ts), on the bank `at` is on.
 *
 * Between stops a street takes the easiest way over the ground, as the streets of
 * the valleys did, keeping off the monuments and the wall; or, where the finds lie on one line,
 * runs straight. Every line here is marked less certain than a surveyed one. The finds are
 * SITAR's (CC BY-SA 4.0); which streets there were and where they ran is Platner &
 * Ashby's, checked against Digital Augustan Rome.
 */

type LonLat = [number, number]

export interface Stop {
  at?: LonLat
  sitar?: number
  onto?: string
  gate?: string
  bridge?: string
  along?: number
  /** With `along`: where to leave the reconstruction, when not for the next stop. */
  to?: LonLat
  itinere?: string
  /** How the street goes on to the next stop: by the easiest ground, or straight. */
  next?: 'ground' | 'straight'
  /** Metres to stop short of this, the last stop: the front of a temple, not its steps. */
  short?: number
  what: string
}

export interface Route {
  id: string
  lines: Stop[][]
}

/** In order: a street a later one runs `onto` comes first. */
export const ROUTES: Route[] = [
  {
    id: 'vicus-tuscus',
    lines: [
      [
        {
          at: [12.4851771, 41.8913924],
          what: 'the south end of its mapped stretch, between the Basilica Iulia and the temple of Castor (OSM way/998877106)',
        },
        {
          at: [12.484925, 41.891185],
          what: 'the north corner of the Horrea Agrippiana (OSM relation/13426221), which stood "between the clivus Victoriae and the vicus Tuscus" (Platner & Ashby, Horrea Agrippiana, p. 260)',
        },
        {
          at: [12.484455, 41.890815],
          what: 'their west corner',
        },
        {
          at: [12.4821, 41.8875],
          what: 'the forum Boarium, by the north-west end of the Circus Maximus: it ran "south along the west side of the Palatine" to "the forum Boarium and circus Maximus" (Platner & Ashby, Vicus Tuscus, pp. 579–580)',
        },
      ],
    ],
  },
  {
    id: 'street-to-pons-aemilius',
    lines: [
      [
        {
          at: [12.48037, 41.88951],
          bridge: 'pons-aemilius',
          next: 'straight',
          what: 'the city end of the Pons Aemilius, whose bridgehead is excavated (Digital Augustan Rome, Pons Aemilius)',
        },
        {
          gate: 'Porta Flumentana',
          next: 'straight',
          what: 'the River Gate, "widely agreed to have spanned the street leading to the Pons Aemilius" (Digital Augustan Rome, Porta Flumentana)',
        },
        {
          at: [12.48185, 41.88966],
          what: 'the far side of the open market, which the street crossed on its way to the Velabrum',
        },
        {
          onto: 'vicus-tuscus',
          at: [12.483, 41.8897],
          what: 'the Velabrum: the forum Boarium reached "to the road leading from the pons Sublicius (or pons Aemilius) towards the Velabrum" (Platner & Ashby, Forum Boarium, p. 223)',
        },
      ],
    ],
  },
  {
    id: 'vicus-iugarius',
    lines: [
      [
        {
          at: [12.4840476, 41.8921193],
          what: 'the south-west end of its mapped stretch, by the temple of Saturn (OSM way/1000529940)',
        },
        {
          gate: 'Porta Carmentalis',
          what: 'the Porta Carmentalis, "very near the intersection of the present Via della Consolazione and the Via della Bocca della Verità" (Platner & Ashby, Porta Carmentalis, pp. 405–406)',
        },
      ],
    ],
  },
  {
    id: 'argiletum',
    lines: [
      [
        {
          at: [12.4856769, 41.892955],
          what: 'the north-east end of its mapped stretch, between the Curia and the Basilica Aemilia (OSM way/1000529923)',
        },
        {
          onto: 'clivus-suburanus',
          at: [12.4940061, 41.8948526],
          what: 'the Subura, "connected with the forum by the Argiletum, and continued eastward … by the Clivus Suburanus" (Platner & Ashby, Subura, pp. 500–501): where the Clivus Suburanus begins',
        },
      ],
    ],
  },
  {
    id: 'vicus-longus',
    lines: [
      [
        {
          onto: 'argiletum',
          what: 'the Subura, from which the valley between the Viminal and the Quirinal runs north (Platner & Ashby, Subura, pp. 500–501)',
        },
        {
          sitar: 8782,
          next: 'straight',
          what: "its paving under the Banca d'Italia, from Lanciani's Forma Urbis sheet 16 (SITAR 8782): found \"on a line that crosses the via Nazionale at an angle of twenty degrees near the Banca d'Italia, at various points between the bank and the baths of Diocletian, a distance of one kilometre\" (Platner & Ashby, vici, p. 575)",
        },
        {
          onto: 'alta-semita',
          at: [12.4972491, 41.9064742],
          what: 'the Alta Semita "inside the porta Collina, very near where the via Quintino Sella runs into the via Venti Settembre" (Platner & Ashby, vici, p. 575; OSM way/27434109)',
        },
      ],
    ],
  },
  {
    id: 'clivus-capitolinus',
    lines: [
      [
        {
          at: [12.483044, 41.892065],
          next: 'straight',
          what: 'the upper end of its mapped stretch, by the east corner of the Area Capitolina (OSM way/1101836685)',
        },
        {
          at: [12.482985, 41.892028],
          what: 'the foot of the road up to the precinct\'s gate: the clivus "reached the substructures of the area Capitolina on its north-east side, then turned at right angles" (Platner & Ashby, Clivus Capitolinus, p. 123, who call it probable)',
        },
      ],
    ],
  },
  {
    id: 'clivus-publicius',
    lines: [
      [
        {
          gate: 'Porta Trigemina',
          next: 'straight',
          what: 'its foot at the Porta Trigemina: "Incipit distribui Appia imo Publicii Clivo ad Portam Trigeminam" (Frontinus 1.5)',
        },
        {
          at: [12.48152, 41.88784],
          next: 'straight',
          what: 'round the back of the podium taken for the Ara Maxima, on which no street can have run',
        },
        {
          onto: 'vicus-tuscus',
          at: [12.4821, 41.8875],
          what: 'the forum Boarium, "near the west end of the circus Maximus and the porta Trigemina" (Platner & Ashby, cliva, p. 124)',
        },
        {
          at: [12.4834, 41.88325],
          short: 20,
          what: 'past the temple of Diana: it "must have extended across the Aventine in a southerly direction … past the temple of Diana" (Platner & Ashby, cliva, p. 124). It goes on to the Vicus Piscinae Publicae, which nobody places, so it is drawn only to the temple',
        },
      ],
    ],
  },
  {
    id: 'clivus-victoriae',
    lines: [
      [
        {
          at: [12.485005, 41.889014],
          next: 'straight',
          what: 'the stairs of Cacus: it "descended the hill at the Scalae Caci, before turning at a right angle to run below the platform of the Temple of Magna Mater" (Digital Augustan Rome, Clivus Victoriae)',
        },
        {
          at: [12.484529, 41.889332],
          what: 'the north-west end of the terrace, where the vaults over it open again (capitol.ts, area-magnae-matris): "after the street reached the edge of the hill, its course is open to debate" (Digital Augustan Rome, Clivus Victoriae)',
        },
      ],
    ],
  },
  {
    id: 'street-from-porta-capena',
    lines: [
      [
        {
          gate: 'Porta Capena',
          what: "the Porta Capena, where the Via Appia left the city (Platner & Ashby, Porta Capena, p. 405), its paving at the gate on Parker and Gori's plan of the excavation (SITAR 16624)",
        },
        {
          sitar: 16983,
          what: 'a paved street 5.77 m wide with footways, under the Via di S. Gregorio, whose republican level was raised some 4 m in the early empire (SITAR 16983)',
        },
        {
          onto: 'sacra-via',
          what: 'the Sacra Via at the head of the valley, below the Velia',
        },
      ],
    ],
  },
]
