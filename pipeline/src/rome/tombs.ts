/**
 * The types of tomb the generated ones along the roads out of Rome are built as, each
 * one found there, with the sizes and stones it was found in and the years it was built
 * (the shapes themselves are drawn in the engine's rome/tombs.ts). Which tomb stood
 * where is not known: the types, their dates, their stones and the rough mix are
 * evidence, and every single tomb is a guess.
 *
 * PA numbers are SITAR's (data/sources.yaml `sitar`), whose funerary finds within about
 * 5 km of the city, read through its WFS, also give the mix. Of 89 that begin before
 * 80 BCE, 16 are described as built of blocks, 14 as walled plots and 4 as tombs for urns
 * (columbaria); of 84 that begin in 80–28 BCE, 36 are such tombs for urns, 31 are in
 * net-faced concrete and 20 have boundary stones. Of 93 that begin in 30 BCE – 14 CE, 39 are
 * tombs for urns, 26 in net-faced concrete and 5 of blocks: the great ones "were almost
 * exclusively constructed under Augustus" (Mayer, AJA, on Borbonus 2014). Many finds are too broken to
 * tell, and a tomb of poor stuff is found less often than one of great blocks, so the
 * shares lean on these counts and are not taken from them.
 */
export type TombStone = 'peperino' | 'tufa' | 'aniene' | 'travertine' | 'reticulate'

export interface TombType {
  /** Its share of the tombs built before 80 BCE, in 80–51, in 50–27 and from 26. */
  share: [number, number, number, number]
  /** Metres along the road, back from it (null: as wide), and high: the least and the most. */
  w: [number, number]
  l: [number, number] | null
  h: [number, number]
  /** Its stones, before 50 BCE and from then; one named twice is twice as common. */
  stone: [TombStone[], TombStone[]]
  /** Whether stones at the front corners of its plot are found with it. */
  marked?: boolean
}

export const TOMB_TYPES: Record<string, TombType> = {
  /**
   * A squared block with its front and its inscription to the road. Two of 224–101 BCE on
   * the Appia are of peperino blocks on a travertine base (PA 11979); one of the 1st
   * century at the Porta Salaria, 5 by 4.5 m, is peperino with cornices and pilasters of
   * limestone and a back of Aniene tufa (PA 18645); the "Sepolcro Dorico" on the Appia
   * has a Doric frieze (Parco Archeologico dell'Appia Antica; rebuilt by Canina).
   */
  dado: {
    share: [0.4, 0.27, 0.12, 0.07],
    w: [3.2, 6],
    l: [3, 5.2],
    h: [3, 4.6],
    stone: [
      ['peperino', 'peperino', 'aniene'],
      ['peperino', 'aniene', 'travertine'],
    ],
  },
  /**
   * An altar grown to a building. The Caesonii's by the Via Statilia, from 80 BCE, has a
   * base of peperino blocks, a moulded die with traces of the inscribed panel on the road
   * side, and had a crown "con coppia di pulvini", in a plot 18 Roman feet wide (PA
   * 13704); another stood beside it (PA 13706). The park at the Appia calls the type
   * "tipico dell'età repubblicana", so a few are older.
   */
  ara: {
    share: [0.06, 0.22, 0.14, 0.13],
    w: [2.7, 4.2],
    l: [2.3, 3.6],
    h: [3, 4.3],
    stone: [
      ['peperino', 'tufa'],
      ['peperino', 'travertine'],
    ],
    marked: true,
  },
  /**
   * A burial chamber behind a front of blocks: P. Quinctius' by the Via Statilia, of about
   * 100 BCE, with "una porta centrale, fiancheggiata da due scudi rotondi" and the names
   * cut over it (Sovrintendenza Capitolina, Sepolcri repubblicani di via Statilia).
   */
  chamber: {
    share: [0.24, 0.13, 0.05, 0.03],
    w: [3.6, 5],
    l: [3.4, 4.8],
    h: [3, 3.9],
    stone: [
      ['tufa', 'peperino', 'aniene'],
      ['tufa', 'peperino'],
    ],
  },
  /**
   * Its neighbour, a little later: two chambers under one front, a door to each, and over
   * them the dead looking out in relief, the women veiled, each head under a small arch
   * (the same page and its photographs).
   */
  pair: {
    share: [0.04, 0.11, 0.07, 0.03],
    w: [6, 7.4],
    l: [3.6, 4.8],
    h: [3.7, 4.3],
    stone: [['peperino'], ['peperino', 'travertine']],
  },
  /**
   * A plot walled in, open to the sky: tufa blocks with an inscribed front and a gate to
   * the road, 125–90 BCE (PA 13698), others of tufa blocks (PA 12564) and, in the 1st
   * century, of net-faced concrete (PA 12566). The pillars inside stand for one of tufa
   * 2.30 m high, 0.56 by 0.48 m, that held the ashes, of about 50 BCE on (PA 18166).
   */
  plot: {
    share: [0.26, 0.17, 0.1, 0.1],
    w: [6, 9.5],
    l: [5, 7.5],
    h: [1.6, 2.2],
    stone: [
      ['tufa', 'tufa', 'peperino'],
      ['reticulate', 'reticulate', 'tufa'],
    ],
    marked: true,
  },
  /**
   * A small temple front on a tall base, the dead's statues in it: "once popular in the
   * city's funerary landscape" (Corrado, Prieto and Goldman 2023), though almost nothing
   * of the upper parts is left in Rome, so they follow Pompeii's. A tall plain base with a
   * moulding on top, of the 2nd or 1st century, stood on the Salaria (PA 18009).
   */
  aedicula: {
    share: [0, 0.1, 0.1, 0.08],
    w: [2.7, 3.7],
    l: [2.8, 3.6],
    h: [6.2, 7.8],
    stone: [
      ['tufa', 'peperino'],
      ['travertine', 'peperino'],
    ],
  },
  /**
   * A drum under a mound of earth, only from about 50 BCE: about 11 m across for
   * Cornelia's on the Salaria, 17.5 m for the so-called Curiatii's with its drum about
   * 3 m high, 28.5 m for Casal Rotondo and 34.9 m for Lucilius Paetus' (Gerding 2002, who
   * also favours the mound). The generated ones keep to the smaller sizes.
   */
  drum: {
    share: [0, 0, 0.09, 0.06],
    w: [9, 16],
    l: null,
    h: [2.8, 4.2],
    stone: [['travertine'], ['travertine', 'travertine', 'peperino']],
  },
  /**
   * A small house for urns, of net-faced concrete under a barrel vault, from about 50 BCE:
   * one is 5 by 4.36 m (PA 17990), and stones giving the plot's measures were set up at
   * their fronts (PA 17619, 17764, 18508). Their outsides seldom stand to the top: the
   * height and how the vault showed are guessed.
   */
  columbarium: {
    share: [0, 0, 0.33, 0.5],
    w: [3.8, 5.4],
    l: [3.8, 5.4],
    h: [2.9, 3.6],
    stone: [['reticulate'], ['reticulate']],
    marked: true,
  },
}

/** The share of the tombs of a type found with boundary stones that have them, from 80 BCE: illustrative. */
const MARKED = 0.6

/** Of the tombs for urns from 26 BCE, the share that show only a low entrance: a guess. */
const SUNK = 0.45

/** A tomb's type, size and stone for the year it was built. */
export function tombOf(from: number, rand: () => number) {
  const age = from < -79 ? 0 : from < -49 ? 1 : from < -25 ? 2 : 3
  const between = ([a, b]: [number, number]) => a + (b - a) * rand()
  let left = rand()
  const types = Object.entries(TOMB_TYPES)
  const [kind, t] =
    types.find(([, { share }]) => (left -= share[age]) < 0) ?? types[types.length - 1]
  const w = between(t.w)
  // Many of the later tombs for urns lay mostly underground, with little to see over it.
  const sunk = kind === 'columbarium' && age === 3 && rand() < SUNK
  const stones = t.stone[age >= 2 ? 1 : 0]
  return {
    kind,
    w,
    l: t.l ? between(t.l) : w,
    h: sunk ? 2.45 : between(t.h),
    stone: stones[Math.floor(rand() * stones.length)],
    roll: rand(),
    cippi: !!t.marked && age > 0 && rand() < MARKED,
  }
}
