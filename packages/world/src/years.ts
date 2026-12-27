/**
 * The years the map covers, astronomical (1 BCE is 0) and inclusive: 133 BCE, the
 * tribunate of Tiberius Gracchus, to 14 CE, the death of Augustus. Everything that
 * needs the map's first or last year takes it from here.
 */
export const WINDOW: readonly [number, number] = [-132, 14]

/**
 * The end an open record has while nobody has read the sources past it: 27 BCE. A record
 * that reads `after 27 BCE` says it was in force then and no more. One whose sources have
 * been read to the map's end says so: `after 14 CE`, or the year it ended.
 */
export const UNREAD_FROM = -26
