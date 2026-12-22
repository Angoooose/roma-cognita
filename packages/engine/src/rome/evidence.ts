import { abs, clamp, float, mix, select, uniform, vec3 } from 'three/tsl'
import type * as THREE from 'three/webgpu'

/**
 * How what stands in the model of Rome is known (DESIGN.md §7.7), and the view that
 * shows one kind alone: it keeps its colours, and everything else turns to plaster, as
 * an architect's model is. The legend asks for it (`RomeMap.showEvidence`).
 *
 * - `known`: it stood, and its plan is known from remains, texts, coins or the Marble Plan.
 * - `guessed`: it stood, but no source gives its form (pipeline designs.ts `guessed`), or,
 *   for a street, its line; and the recorded gardens, whose planting is inferred.
 * - `generated`: no record of it. It is laid out to fit what is known of the city.
 */
export type Evidence = 'known' | 'guessed' | 'generated'
/** Each kind's number, as the model's vertices carry it; 0 is none of them. */
export const LEVEL: Record<Evidence, number> = { known: 1, guessed: 2, generated: 3 }

type F = THREE.Node<'float'>
type V3 = THREE.Node<'vec3'>

/** The kind shown alone before and after a change, 0 for all of them, and how far it has gone. */
export const evidenceUniforms = { from: uniform(0), to: uniform(0), turn: uniform(1) }
/** How long the change takes, ms. */
const TURN_MS = 260

const off = (shown: F, level: F) =>
  select(shown.lessThan(0.5).or(abs(shown.sub(level)).lessThan(0.5)), float(0), float(1))

/** How far something of a `level` has turned to plaster, 0 … 1. */
export function paled(level: F): F {
  const { from, to, turn } = evidenceUniforms
  return mix(off(from, level), off(to, level), clamp(turn, 0, 1))
}

/** `paled`, for what is not drawn by a shader of its own: names. */
export function paledNow(level: number) {
  const { from, to, turn } = evidenceUniforms
  const away = (shown: number) => (shown && shown !== level ? 1 : 0)
  return away(from.value) * (1 - turn.value) + away(to.value) * turn.value
}

/** A building's colour turned to plaster by `amount`, `shade` keeping its corners dark. */
export const plaster = (colour: V3, amount: F, shade: F) =>
  mix(colour, vec3(0.8, 0.755, 0.68).mul(shade), amount.mul(0.93))
/** The ground's, darker than the buildings on it. */
export const plasterGround = (colour: V3, amount: F) =>
  mix(colour, vec3(0.66, 0.6, 0.5), amount.mul(0.8))

/** Asks for one kind alone, or all with null. */
export function showEvidence(kind: Evidence | null) {
  const { from, to, turn } = evidenceUniforms
  const next = kind ? LEVEL[kind] : 0
  if (next === to.value) return
  // Turned back part-way, it goes on from as far as it had got.
  if (next === from.value) turn.value = 1 - turn.value
  else turn.value = 0
  from.value = to.value
  to.value = next
}

let last = 0
/** Carries the change on at time `now`, ms, each frame; true while it is under way. */
export function tickEvidence(now: number) {
  const { turn } = evidenceUniforms
  const step = (now - last) / TURN_MS
  last = now
  if (turn.value >= 1) return false
  turn.value = Math.min(1, turn.value + step)
  return true
}
