/**
 * How the walls of a generated building are finished (DESIGN.md §7.7), after Vitruvius
 * on Rome's own houses: stucco; stucco fallen away in patches from the rubble under it;
 * rubble left bare ("opus incertum", 2.8.1); and stucco over upper floors of wattle and
 * daub, which cracks along the timbers inside (2.8.20). How common each was, no source
 * says: the shares are a guess, stucco the most. Left out are net-faced walls, which
 * "everybody" used by his day (2.8.1) but not at the start of the window, burnt brick,
 * and, inside the city, mud brick, whose walls were too thick for it (2.8.17–18).
 */
export const FINISH = { stucco: 0, worn: 1, rubble: 2, framed: 3 } as const

/** Where each finish ends on a building's draw, 0–1; the rest are stucco. */
export const FINISH_TO = { rubble: 0.16, worn: 0.34, framed: 0.48 }

/** The number added to a building's own for its draw, for the shader and `finishOf` alike. */
export const FINISH_SALT = 5003

/** The least height of a building with framed upper floors, metres: two storeys. */
export const FRAMED_FROM_M = 6

/** The finish of a building of `tone`, `h` metres high: what the shader paints on it. */
export function finishOf(tone: number, h: number) {
  const draw = hash(Math.floor(tone * 900) + FINISH_SALT)
  if (draw < FINISH_TO.rubble) return FINISH.rubble
  if (draw < FINISH_TO.worn) return FINISH.worn
  return draw < FINISH_TO.framed && h >= FRAMED_FROM_M ? FINISH.framed : FINISH.stucco
}

/** three's TSL `hash`, of a whole number: PCG, to 0–1. */
export function hash(n: number) {
  const state = (Math.imul(n, 747796405) + 2891336453) >>> 0
  const word = Math.imul((state >>> ((state >>> 28) + 4)) ^ state, 277803737) >>> 0
  return (((word >>> 22) ^ word) >>> 0) / 2 ** 32
}
