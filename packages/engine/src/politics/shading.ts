import * as THREE from 'three/webgpu'
import {
  abs,
  clamp,
  dot,
  float,
  floor,
  If,
  int,
  ivec2,
  max,
  min,
  mix,
  select,
  smoothstep,
  textureLoad,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { politicsTables, politicsUniforms } from './PoliticalLayer.ts'

/**
 * The political layer as the terrain shader draws it: fills, borders and glow, from
 * the tile's political field (which atoms meet at the nearest boundary, and how far
 * away it is) and the year's tables (who held each atom).
 *
 * Borders are drawn here, in the terrain's own pass, rather than as lines over it: they
 * sit on the relief at any tilt with nothing to z-fight, and one distance field gives
 * the line, its antialiasing and the glow together. The field is baked from the atom
 * outlines at 431 m texels (the outlines themselves are ~1 km), and its distance is
 * interpolated, so a line is placed to a fraction of that and never steps.
 *
 * Which borders show is decided per year, per pixel: none between two atoms of one
 * polity, a light line between provinces of one power, and a full border with its glow
 * between powers, around a client kingdom, or where claimed land meets unclaimed. The
 * sea draws nothing.
 */

export interface PoliticalNodes {
  /** Fill colour (linear) and coverage, 0 where nothing is claimed. */
  fill: THREE.Node<'vec3'>
  fillAlpha: THREE.Node<'float'>
  /** The glow along a border: the fill colour, more saturated. */
  glow: THREE.Node<'vec3'>
  glowAlpha: THREE.Node<'float'>
  line: THREE.Node<'vec3'>
  lineAlpha: THREE.Node<'float'>
  /**
   * The focused polity (PoliticalLayer.setFocus): how far this pixel is inside it, and
   * the outline around it (a bright line, and the ink casing that sets it off), all
   * scaled by the fade. Zero everywhere with no focus.
   */
  focusInside: THREE.Node<'float'>
  focusLineAlpha: THREE.Node<'float'>
  focusCaseAlpha: THREE.Node<'float'>
}

type V4 = THREE.Node<'vec4'>
type F = THREE.Node<'float'>

/** No border's line, nor the focus' outline, reaches this far from its boundary. */
const WIDEST_LINE_PX = 4

/** How much of its colour a claim keeps while the legend shows other ground (`showKind`). */
const THINNED = 0.16

/**
 * How much of the white in a claim's colour is taken out while the legend shows it. A pale
 * client grows richer, and a full colour, with little white in it, hardly changes: so the
 * pale ones stand out without passing for their power's own ground. It stays as light as it
 * was, as a darker pink is brown and no longer the legend's.
 */
const ENRICHED = 0.4

/** For use inside a `Fn`, where what it looks up is kept in variables. */
export function politicalShading(
  tex: THREE.TextureNode,
  n: number,
  pxKm: F,
): PoliticalNodes {
  // Texel centres sit at integer positions (the grid is vertex-aligned). Labels come
  // from the nearest texel — they can never be interpolated — and the distance from a
  // bilinear mix of the four around, each first expressed against the nearest texel's
  // pair of labels (see alignDistance in heightWorker.ts, which this mirrors).
  const pos = uv().mul(n - 1)
  const base = min(floor(pos), float(n - 2))
  const t = pos.sub(base)
  const at = (dx: number, dy: number) =>
    textureLoad(tex, ivec2(int(base.x.add(dx)), int(base.y.add(dy)))) as unknown as V4
  const c00 = at(0, 0)
  const c10 = at(1, 0)
  const c01 = at(0, 1)
  const c11 = at(1, 1)
  const right = t.x.greaterThan(0.5)
  const nearest = select(
    t.y.greaterThan(0.5),
    select(right, c11, c01),
    select(right, c10, c00),
  ) as V4
  const lo = nearest.x
  const hi = nearest.y
  const align = (c: V4) => {
    const same = c.x.equal(lo).and(c.y.equal(hi))
    const own = select(c.z.greaterThan(0), c.y, c.x)
    return select(same, c.z, select(own.equal(hi), abs(c.z), abs(c.z).negate())) as F
  }
  const d = mix(mix(align(c00), align(c10), t.x), mix(align(c01), align(c11), t.x), t.y)
  const dPx = abs(d).div(pxKm)

  // The border zone: in pixels at the overview, capped in kilometres close in, where it
  // becomes the main sign of the border as fills fade (§7.6). It must stay inside the
  // field's reach — 48 texels of the level drawn, never less than ~30 px or 21 km — or
  // it would be cut off where the field stops seeing the boundary.
  const zoneKm = min(pxKm.mul(26), float(15))

  // The two years' tables, looked up for both labels.
  type Table = { row: number }
  const row = (table: Table, label: F, r: number) =>
    textureLoad(
      politicsTables.texture,
      ivec2(int(label), int(table.row + r)),
    ) as unknown as V4
  const side = smoothstep(-0.6, 0.6, d.div(pxKm))
  const focus = politicsUniforms.focus
  const isFocus = (id: V4) =>
    select(id.x.equal(focus).and(focus.greaterThan(0)), float(1), float(0))
  const year = (table: Table) => {
    const fillLo = row(table, lo, 0)
    const fillHi = row(table, hi, 0)
    const idLo = row(table, lo, 1)
    const idHi = row(table, hi, 1)
    const inkLo = row(table, lo, 2)
    const inkHi = row(table, hi, 2)
    const sea = max(idLo.w, idHi.w)
    const differentPolity = select(idLo.x.equal(idHi.x), float(0), float(1))
    const differentPower = select(idLo.y.equal(idHi.y), float(0), float(1))
    // A client kingdom is its own realm inside its power's colour: its edge is a full
    // border, not the light line between two provinces.
    const client = max(inkLo.w, inkHi.w)
    const claimed = max(fillLo.w, fillHi.w).greaterThan(0)
    const live = select(claimed, float(1), float(0)).mul(float(1).sub(sea))
    const power = max(differentPower, differentPolity.mul(client)).mul(live)
    const province = differentPolity.mul(float(1).sub(power)).mul(live)
    const schematic = select(max(idLo.z, idHi.z).greaterThan(1.5), float(1), float(0))
    const fill = mix(fillLo, fillHi, side)
    const ink = select(fillHi.w.greaterThan(fillLo.w), inkHi, inkLo)
    return {
      fill,
      ink,
      // Whether a border is drawn, as which kind, and whether its line is a convention.
      kinds: vec3(power, province, schematic),
      // Whether either side is the focused polity.
      focused: vec2(isFocus(idLo), isFocus(idHi)),
    }
  }
  const { from, to, mix: faded } = politicsTables
  const fill = vec4(0).toVar()
  const ink = vec4(0).toVar()
  const kinds = vec3(0).toVar()
  const focused = vec2(0).toVar()
  const thin = float(0).toVar()
  const thinning = politicsUniforms.thinning.greaterThan(0)
  // The year shown, and only while some atom is fading the state it is leaving: at rest
  // the old year's lookups would be multiplied by nothing. Each atom fades on its own
  // clock (PoliticalLayer.show); an area takes its own atom's, and a boundary the less
  // far along of its two, so a border is not drawn before the atom that makes it.
  const fading = politicsUniforms.fading.greaterThan(0)
  // Beyond the border's zone and every line's width there is nothing but the fill of the
  // atom the pixel is in, which is nearly all of the map: only that is looked up there.
  If(abs(d).lessThan(zoneKm).or(dPx.lessThan(WIDEST_LINE_PX)), () => {
    const now = year(to)
    fill.assign(now.fill)
    ink.assign(now.ink)
    kinds.assign(now.kinds)
    focused.assign(now.focused)
    If(fading, () => {
      const was = year(from)
      const kLo = row(faded, lo, 0).x
      const kHi = row(faded, hi, 0).x
      const edge = min(kLo, kHi)
      fill.assign(mix(was.fill, now.fill, mix(kLo, kHi, side)))
      ink.assign(mix(was.ink, now.ink, edge))
      kinds.assign(mix(was.kinds, now.kinds, edge))
      focused.assign(mix(was.focused, now.focused, vec2(kLo, kHi)))
    })
    If(thinning, () => {
      thin.assign(mix(row(faded, lo, 0).y, row(faded, hi, 0).y, side))
    })
  }).Else(() => {
    const own = select(d.greaterThan(0), hi, lo).toVar()
    fill.assign(row(to, own, 0))
    focused.assign(vec2(isFocus(row(to, own, 1))))
    If(fading, () => {
      const k = row(faded, own, 0).x
      fill.assign(mix(row(from, own, 0), fill, k))
      focused.assign(mix(vec2(isFocus(row(from, own, 1))), focused, k))
    })
    If(thinning, () => {
      thin.assign(row(faded, own, 0).y)
    })
  })
  const power = kinds.x
  const province = kinds.y
  const schematic = kinds.z.mul(power)
  const on = politicsUniforms.enabled
  // Which side of the focused polity's edge this pixel is on, and whether the nearest
  // boundary is that edge at all (one side in, one out).
  const inLo = focused.x
  const inHi = focused.y
  const focusAmount = politicsUniforms.focusAmount.mul(on)
  const focusInside = mix(inLo, inHi, side).mul(focusAmount)
  const focusEdge = abs(inLo.sub(inHi)).mul(focusAmount)
  // A claim the legend is not showing thins out, with its glow: the land under it is left as
  // it is, so what is shown is the only strong colour on the map.
  const kept = mix(float(1), THINNED, thin)
  // What it does show grows richer: less white in its colour, at the same lightness.
  const LUMA = vec3(0.2126, 0.7152, 0.0722)
  const luma = dot(fill.xyz, LUMA)
  const white = min(min(fill.x, fill.y), fill.z)
    .mul(politicsUniforms.showing)
    .mul(float(1).sub(thin))
    .mul(ENRICHED)
  const colour = fill.xyz
    .sub(white)
    .mul(luma.div(max(luma.sub(white), 1e-4)))
    .toVar()

  const zone = float(1).sub(smoothstep(float(0), zoneKm, abs(d)))

  // Lines, in pixels. A schematic boundary is a convention, not a surveyed line
  // (DESIGN.md §7.3): no hard line and no glow, and the fill fades in across the zone
  // instead, so the edge reads as a region's margin rather than a frontier.
  const powerLine = float(1)
    .sub(smoothstep(0.55, 1.6, dPx))
    .mul(0.9)
  const schematicLine = float(1)
    .sub(smoothstep(0, 4, dPx))
    .mul(0.22)
  const provinceLine = float(1)
    .sub(smoothstep(0.35, 1.35, dPx))
    .mul(0.72)
  const lineAlpha = max(
    mix(powerLine, schematicLine, schematic).mul(power),
    provinceLine.mul(province),
  ).mul(on)
  const feather = mix(float(1), smoothstep(float(0), zoneKm, abs(d)), schematic)

  // Glow: a band of the realm's own colour, richer than its fill, along a power border
  // and on the claimed side only.
  const glow = clamp(mix(vec3(luma), colour, 1.15).mul(0.94), 0, 1)
  const glowAlpha = zone
    .mul(power)
    .mul(float(1).sub(schematic))
    .mul(fill.w)
    .mul(politicsUniforms.glow)
    .mul(kept)
    .mul(on)

  // The focus: a bright line, hard even on a schematic frontier (the outline marks the
  // selection, not the evidence), cased in a hairline of ink a pixel wider on each side
  // so it reads on pale ground too, and a full glow band just inside it.
  const focusLineAlpha = float(1)
    .sub(smoothstep(1.0, 2.0, dPx))
    .mul(focusEdge)
  const focusCaseAlpha = float(1)
    .sub(smoothstep(2.2, 3.2, dPx))
    .mul(focusEdge)
    .mul(0.85)
  const focusGlowAlpha = zone.mul(focusEdge).mul(focusInside).mul(0.85)

  return {
    fill: colour,
    fillAlpha: fill.w.mul(politicsUniforms.fill).mul(feather).mul(kept).mul(on),
    glow,
    glowAlpha: max(glowAlpha, focusGlowAlpha),
    line: ink.xyz,
    lineAlpha,
    focusInside,
    focusLineAlpha,
    focusCaseAlpha,
  }
}
