/**
 * The small things of the ordinary city that have a record of their own: three shrines of the
 * crossroads and three tombs for urns, in the form of designs.ts.
 */
import type { Design } from '../designs.ts'

export const DESIGNS_CITY: Record<string, Design> = {
  'compitum-acili': {
    model: 'compitum',
    // A metre off its published point, clear of the house beside it.
    at: [12.490573, 41.891218],
    size: [2.9, 4.6],
    bearing: 135,
    form: 'chapel',
    why: 'A "small distyle shrine atop a square podium (c. 2.75 x 3 m) reached by a short flight of 4 steps", dated by its inscriptions to 5 BCE, at a crossing of the Sacra Via (DAR, Compitum Acili). Drawn at Bakker\'s 2.38 by 2.80 m and 1.40 m high (engine shrines.ts). Guessed: which way it faced and all above the podium.',
  },
  'compitum-ad-s-martini': {
    model: 'compitum',
    at: [12.49747, 41.89535],
    size: [4.6, 8.6],
    bearing: 160,
    form: 'old',
    phases: [{ from: -9, form: 'mercury' }],
    why: 'A structure standing alone in the paving of a street: a marble statue base for Mercury "behind a marble-revetted podium (c. 4 x 5 m)", and behind the base "an older, altar-like structure of travertine", kept (DAR, Compitum: S. Martino ai Monti). Guessed: the heights, the statue, which way it faced, and that the podium was open: DAR has it "perhaps for an aedicular shrine".',
  },
  'compitum-vici-aesculeti': {
    model: 'compitum',
    at: [12.474797, 41.892138],
    size: [3.2, 7.2],
    bearing: 45,
    open: true,
    form: 'altar',
    why: 'A marble altar and travertine pavement found in place, facing "an ancient NW-SE thoroughfare", with remains of its small chapel (DAR, Compitum: Vicus Aesc(u)leti). Faced to the north-east, across that street. Guessed: which side of the street it stood, the sizes, the altar\'s carving, and that the chapel, restored under Domitian, was like the Compitum Acilium.',
  },
  'sepulcrum-arruntiorum': {
    model: 'tomb',
    form: 'urns',
    ownWorks: 'urns',
    at: [12.513062, 41.892455],
    size: [15, 6],
    bearing: 205,
    h: 3.2,
    rooms: [3, 1],
    why: 'Three rooms in net-faced concrete with vaulted, stuccoed roofs (DAR, Sepulcrum: Arruntii), north of the Labicana-Praenestina, which it is faced to. Guessed: its size, its height, and that the rooms stood in a row.',
  },
  'sepulcrum-statiliorum': {
    model: 'tomb',
    form: 'urns',
    ownWorks: 'urns',
    at: [12.513883, 41.892104],
    size: [19, 17],
    bearing: 205,
    h: 2.7,
    rooms: [4, 2],
    why: 'The columbaria of the Statilii Tauri and those round them, north of the Labicana-Praenestina (DAR, Sepulcrum: Statilii). Their plan, printed in CIL VI, p. 982, has not been read, so this is eight plain urn-houses in two rows, low because Mancioli puts the Augustan ones about 9 m down (DAR). Guessed: the number, sizes and arrangement.',
  },
  'sepulcrum-vineae-codinianae': {
    model: 'tomb',
    form: 'urns',
    ownWorks: 'urns',
    at: [12.501574, 41.874376],
    size: [6, 5],
    bearing: 60,
    h: 2.45,
    rooms: [1, 1],
    why: 'A net-faced columbarium "of square plan (c. 6 x 5 m, 7 m deep) with over 300 loculi" (DAR, Sepulcrum: Via Appia). Most of its 7 m was underground, so only a low vaulted head shows. Guessed: how much stood over the ground, its door and which way it faced.',
  },
}
