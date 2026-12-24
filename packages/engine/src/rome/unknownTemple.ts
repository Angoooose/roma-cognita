import type * as THREE from 'three/webgpu'
import { type Frame, grove, pillar, precinctWall } from './architecture.ts'
import { C, SKIN } from './builder.ts'

/**
 * A temple nobody can describe (pipeline designs.ts `DEFAULT_TEMPLE`): only what makes a
 * building read as a temple — a platform with steps up its front, a closed room, a porch
 * of four plain posts, a gabled roof — in the plaster and tiles of the houses round it,
 * and no more closely drawn than they are. It has no order, capitals, mouldings, stone
 * joints, ornament or paint, and every one is the same: it stands for a temple, and is
 * not a picture of one. What is recorded round it is drawn, though: its grove, its wall,
 * a column before it, a second door where it was two shrines in one, and an opening in
 * its roof.
 */
export function unknownTemple(F: Frame, d: UnknownTemple, w: number, l: number) {
  const wall = C.stucco[6]
  // The platform, its steps the width of the porch.
  const [P, H] = [1.8, 5.2]
  const [back, front] = [-l / 2, l / 2 - 2.2]
  plaster(F, [-w / 2, w / 2, back, front], -F.deep, P, wall)
  F.quad([-w / 2, back, P], [w / 2, back, P], [w / 2, front, P], [-w / 2, front, P], wall)
  F.steps(-w / 2 + 1, w / 2 - 1, front, l / 2, 0, P, '+v', wall)

  // The room behind, and the posts of the porch.
  const [u, wallV] = [w / 2 - 0.7, back + (front - back) * 0.66]
  const top = P + H
  plaster(F, [-u, u, back + 0.5, wallV], P, top, wall)
  for (const c of d.cellae === 2 ? [-u / 2, u / 2] : [0])
    F.quad(
      [c - 0.9, wallV + 0.03, P],
      [c + 0.9, wallV + 0.03, P],
      [c + 0.9, wallV + 0.03, P + 3.4],
      [c - 0.9, wallV + 0.03, P + 3.4],
      DOOR,
    )
  const [r, postV] = [0.36, front - 0.8]
  for (let k = 0; k < 4; k++)
    F.drum(-u + r + (k * 2 * (u - r)) / 3, postV, r, r * 0.88, P, top, 10, wall, null)

  // The beam over them, and the roof.
  F.box(-u, u, wallV - 0.1, postV + r, top, top + 0.7, wall, null, true)
  F.box(-u, u, back + 0.5, wallV - 0.1, top, top + 0.7, wall, null)
  F.roof(-u - 0.5, u + 0.5, back, postV + r + 0.5, top + 0.7, {
    along: 'v',
    pitch: 0.36,
    tiles: C.roof,
    gable: wall,
    acroteria: false,
    opening: d.opening,
  })

  if (d.precinct) precinctWall(F, d.precinct, 6)
  if (d.grove) grove(F, d.grove, w, back)
  if (d.pillar) pillar(F, d.pillar, l / 2)
}

/** What is recorded of such a temple besides its name and place. */
interface UnknownTemple {
  /** Two where it was a double temple. */
  cellae?: number
  /** An opening in its roof to the sky: half its side, metres. */
  opening?: number
  /** A wall round it, across and along, metres. */
  precinct?: [number, number]
  /** Its grove, across and along, metres. */
  grove?: [number, number]
  /** A column standing before it: across, out from its steps, and how high, metres. */
  pillar?: [number, number, number]
}

/** A house's shut door, as the plaster round it darkens to it (ModelLayer.ts `wallPaint`). */
const DOOR = C.timber.clone().multiplyScalar(0.55)

/**
 * Four walls round u0–u1 × v0–v1 in the houses' weathered plaster (`SKIN.wall`), with no
 * openings: their length is given as nothing, so none falls in it.
 */
function plaster(
  F: Frame,
  [u0, u1, v0, v1]: number[],
  z0: number,
  z1: number,
  col: THREE.Color,
) {
  const look = F.b.look
  F.b.look = SKIN.wall * 10 + 0.4
  const ring = [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ]
  let along = 10
  ring.forEach(([a, b], i) => {
    const [c, d] = ring[(i + 1) % 4]
    const to = along + Math.hypot(c - a, d - b)
    F.skinQuad(
      [a, b, z0, along, 1, z1],
      [c, d, z0, to, 1, z1],
      [c, d, z1, to, 1, z1],
      [a, b, z1, along, 1, z1],
      col,
    )
    along = to
  })
  F.b.look = look
}
