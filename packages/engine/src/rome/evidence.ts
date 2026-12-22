import { mix, select, uniform, vec3 } from 'three/tsl'
import type * as THREE from 'three/webgpu'

/**
 * How what stands in the model of Rome is known (DESIGN.md §7.7), and the view that
 * shows one kind alone: it keeps its colours, and everything else turns to plaster, as
 * an architect's model is. The legend asks for it (`RomeMap.showEvidence`).
 *
 * - `known`: it stood, and remains, texts, coins or the Marble Plan show its plan and
 *   something of what rose on it.
 * - `guessed`: it stood, but no source gives its form, or no more than its foundations
 *   are known (pipeline designs.ts `guessed`), or,
 *   for a street, its line; and the recorded gardens, whose planting is inferred.
 * - `generated`: no record of it. It is laid out to fit what is known of the city.
 */
export type Evidence = 'known' | 'guessed' | 'generated'
/** Each kind's number, as the model's vertices carry it; 0 is none of them. */
export const LEVEL: Record<Evidence, number> = { known: 1, guessed: 2, generated: 3 }

type F = THREE.Node<'float'>
type V3 = THREE.Node<'vec3'>

/**
 * How far each level has turned to plaster, 0 … 1, by its number. Each goes its own way
 * from wherever it is, so a reader running down the legend never sees one jump.
 */
export const evidenceUniforms = { paled: [0, 0, 0, 0].map((v) => uniform(v)) }
/**
 * How quickly a level closes on where it is going, per second, as a critically damped
 * spring: it starts gently, is nine tenths there in 0.35 s, and settles without a stop.
 */
const PACE = 11
/** What each level is going to, and its speed, per second. */
const target = [0, 0, 0, 0]
const speed = [0, 0, 0, 0]

/** How far something of a `level` has turned to plaster, 0 … 1. */
export function paled(level: F): F {
  const [none, known, guessed, generated] = evidenceUniforms.paled
  return select(
    level.lessThan(1.5),
    select(level.lessThan(0.5), none, known),
    select(level.lessThan(2.5), guessed, generated),
  )
}

/** `paled`, for what is not drawn by a shader of its own: names. */
export const paledNow = (level: number) => evidenceUniforms.paled[level].value

/** A building's colour turned to plaster by `amount`, `shade` keeping its corners dark. */
export const plaster = (colour: V3, amount: F, shade: F) =>
  mix(colour, vec3(0.8, 0.755, 0.68).mul(shade), amount.mul(0.93))
/** The ground's, darker than the buildings on it. */
export const plasterGround = (colour: V3, amount: F) =>
  mix(colour, vec3(0.66, 0.6, 0.5), amount.mul(0.8))

/** Asks for one kind alone, or all with null. */
export function showEvidence(kind: Evidence | null) {
  for (let i = 0; i < target.length; i++) target[i] = kind && LEVEL[kind] !== i ? 1 : 0
}

let last = 0
/** Carries the change on at time `now`, ms, each frame; true while it is under way. */
export function tickEvidence(now: number) {
  const dt = (now - last) / 1000
  last = now
  let moving = false
  evidenceUniforms.paled.forEach((u, i) => {
    if (u.value === target[i]) return
    moving = true
    // The spring's own solution, so it holds however long the frame was.
    const away = u.value - target[i]
    const push = speed[i] + PACE * away
    const left = Math.exp(-PACE * dt)
    u.value = Math.min(1, Math.max(0, target[i] + (away + push * dt) * left))
    speed[i] = (speed[i] - PACE * push * dt) * left
    if (Math.abs(u.value - target[i]) < 0.002 && Math.abs(speed[i]) < 0.05) {
      u.value = target[i]
      speed[i] = 0
    }
  })
  return moving
}
