/**
 * Places set by hand, where the rules that work the ground round a levelled site
 * (relief.ts, model.ts) give something no builder would have made: each says what is
 * there and why the rule is wrong for it. A mend only takes a retaining wall away, and
 * the earth it would have held lies as a bank; it is a judgement about the look of
 * generated ground, not evidence. A level that a source gives belongs in ground.ts, and
 * a site's own form in its design (designs.ts).
 */
export interface Mend {
  what: string
  /** The building whose site it is, by id. */
  site: string
  /** The part of its outline meant, all of it without: a point, lon/lat, and how far round it, metres. */
  near?: { at: [number, number]; within: number }
}

export const MENDS: Mend[] = [
  {
    what: 'the tomb was cut into the tuff of the hill, whose sculpted face stands round it: a built wall would run along the top of the rock',
    site: 'sepulcrum-scipionum',
  },
  {
    what: "the terrace of the temple's precinct was filled in over the hole cut for its foundations: a wall round that would stand up through the paving",
    site: 'aedes-apollinis-palatini',
  },
]
