import * as THREE from 'three/webgpu'
import { float, shadow, texture, vec2 } from 'three/tsl'
import {
  groundShadowed,
  openness,
  planTextures,
  planUniforms,
  plateMask,
} from './shading.ts'

type F = THREE.Node<'float'>

/** The model's sun (ModelLayer), and its shadow: one map, read by the model and by the ground. */
export const sun = new THREE.DirectionalLight('#FFEDD4', 3.24)
const sunShadow = shadow(sun)
// Only its depths are read. three gives every target a colour besides, 64 MB of it at this
// size: of one channel, a quarter of that.
const node = sunShadow as unknown as {
  setupRenderTarget(...of: unknown[]): { shadowMap: THREE.RenderTarget }
}
const whole = node.setupRenderTarget
node.setupRenderTarget = function (...of) {
  const made = whole.apply(this, of)
  made.shadowMap.texture.format = THREE.RedFormat
  return made
}
;(sun.shadow as THREE.DirectionalLightShadow & { shadowNode?: unknown }).shadowNode =
  sunShadow

/** What the ground's shade is mixed towards. */
export const SHADE = new THREE.Color('#221F1C')
/**
 * How dark the ground is in full shadow, as dark as the model's own level stone is with
 * the sky's light alone (ModelLayer `sky`), and where the houses round it shut out the sky.
 */
export const SHADOW_DEPTH = 0.58
export const SHUT_DEPTH = 0.7

/**
 * How dark the terrain is under the model, 0 to 1 towards `SHADE`: in the shadows its
 * buildings and trees cast, and between houses that shut out the sky. The terrain draws
 * it itself, on whatever mesh it has there, so no slope is too steep to be shaded. For
 * use outside any branch but one the whole draw takes: a shadow map cannot be compared
 * against in one that differs between pixels.
 */
export function groundShade(mx: F, my: F, pxM: F) {
  const shown = groundShadowed(mx, my).mul(plateMask(mx, my, pxM))
  const cast = float(1)
    .sub(sunShadow as unknown as F)
    .mul(SHADOW_DEPTH)
  // Mostly the narrow streets and the feet of walls; open courtyards only a little.
  const uv = vec2(mx, my).sub(planUniforms.shutOrigin).div(planUniforms.shutSize)
  const open = openness(texture(planTextures.shut, uv).level(float(0)), float(0), 0.3, 0.1)
  const shut = float(1).sub(open).mul(SHUT_DEPTH).mul(planUniforms.meshShown)
  return float(1).sub(
    float(1)
      .sub(cast.mul(shown))
      .mul(float(1).sub(shut.mul(shown))),
  )
}
