import type * as THREE from 'three/webgpu'
import { type Frame, grove, pillar, precinctWall, stoneAltar } from './architecture.ts'
import { C, SKIN } from './builder.ts'

/**
 * A temple nobody can describe (pipeline designs.ts `DEFAULT_TEMPLE`): only what makes a
 * building read as a temple — a platform with steps up its front, a closed room with a
 * wooden door, a porch of four plain posts, a gabled roof — in the plaster and tiles of
 * the houses round it,
 * and no more closely drawn than they are. It has no order, capitals, mouldings, stone
 * joints, ornament or paint, and every one is the same: it stands for a temple, and is
 * not a picture of one. What is recorded round it is drawn, though: its grove, its wall,
 * a column before it, a second door where it was two shrines in one, and an opening in
 * its roof.
 */
export function unknownTemple(F: Frame, d: UnknownTemple, w: number, l: number) {
  const wall = C.stucco[6]
  // A course at the foot of the platform and one at its head stand a hand out from it.
  const [P, H, OUT] = [1.8, 5.2, 0.1]
  const [back, front] = [-l / 2, l / 2 - 2.2]
  // Plain, without the band the houses have painted along the foot of their walls.
  F.box(-w / 2, w / 2, back, front, -F.deep, P, wall)
  F.box(-w / 2 - OUT, w / 2 + OUT, back - OUT, front + OUT, -F.deep, 0.3, wall)
  F.box(-w / 2 - OUT, w / 2 + OUT, back - OUT, front + OUT, P - 0.24, P, wall, wall, true)
  // The steps, between two plain blocks.
  const cheek = 1.1
  F.steps(-w / 2 + cheek, w / 2 - cheek, front, l / 2, 0, P, '+v', wall)
  for (const e of [-1, 1]) {
    const [a, b] = [e * (w / 2 - cheek), (e * w) / 2]
    F.box(Math.min(a, b), Math.max(a, b), front, l / 2 - 0.1, -F.deep, P - 0.24, wall)
  }

  // The room behind, its shut door, and the posts of the porch on their square pads.
  const [u, wallV] = [w / 2 - 0.7, back + (front - back) * 0.58]
  const top = P + H
  plaster(F, [-u, u, back + 0.5, wallV], P, top, wall)
  for (const c of d.cellae === 2 ? [-u / 2, u / 2] : [0]) door(F, c, wallV, P)
  const [r, postV] = [0.36, front - 0.75]
  const pad = r * 1.3
  for (let k = 0; k < 4; k++) {
    const c = -u + pad + (k * 2 * (u - pad)) / 3
    const square = (z0: number, z1: number, under: boolean) =>
      F.box(c - pad, c + pad, postV - pad, postV + pad, z0, z1, wall, wall, under)
    square(P, P + 0.16, false)
    F.drum(
      c,
      postV,
      r,
      r * 0.84,
      P + 0.16,
      top - 0.18,
      12,
      wall,
      null,
      0,
      Math.PI * 2,
      true,
    )
    square(top - 0.18, top, true)
  }

  // The beam over them with the plate the rafters lie on, the porch's ceiling, and the roof.
  const [beam, eaves] = [top + 0.62, top + 0.78]
  const fore = postV + pad
  F.box(-u, u, wallV - 0.1, fore, top, beam, wall, null, true)
  F.box(-u, u, back + 0.5, wallV - 0.1, top, beam, wall, null)
  F.box(-u - 0.12, u + 0.12, back + 0.38, fore + 0.12, beam, eaves, C.timber, null, true)
  const [over, pitch] = [0.85, 0.36]
  const [v0, v1] = [back - 0.1, fore + 0.7]
  F.roof(-u - over, u + over, v0, v1, eaves, {
    along: 'v',
    pitch,
    tiles: C.roof,
    gable: wall,
    acroteria: false,
    opening: d.opening,
  })
  // The rafters' ends under the eaves.
  const n = Math.round((v1 - v0) / 0.95)
  for (let k = 0; k <= n; k++) {
    const v = v0 + 0.2 + ((v1 - v0 - 0.4) * k) / n
    for (const e of [-1, 1]) {
      const [a, b] = [e * (u + 0.1), e * (u + over - 0.06)]
      F.box(
        Math.min(a, b),
        Math.max(a, b),
        v - 0.07,
        v + 0.07,
        eaves - 0.15,
        eaves - 0.01,
        C.timber,
        C.timber,
        true,
      )
    }
  }

  if (d.precinct) precinctWall(F, d.precinct, 6)
  if (d.yard) {
    const { size, at, altar } = d.yard
    precinctWall(F.sub(0, at), size, 4)
    if (altar) stoneAltar(F, 0, altar, 0.1, [2.4, 1.5, 1.3])
  }
  for (const [u, v, r] of d.myrtles ?? []) F.tree(u, v, r, 'oak')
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
  /**
   * The wall of its court, across and along, how far before the temple's middle the court's
   * lies, and its altar before the steps, metres before that middle. Only of the old temple:
   * a rebuilding has a court of its own.
   */
  yard?: { size: [number, number]; at: number; altar?: number }
  /** Single trees recorded before it: across, along and how broad, metres. */
  myrtles?: [number, number, number][]
  /** Its grove, across and along, metres. */
  grove?: [number, number]
  /** A column standing before it: across, out from its steps, and how high, metres. */
  pillar?: [number, number, number]
}

/** Two plain leaves of wood in a plain frame, on a sill, in the wall whose face is v. */
function door(F: Frame, u: number, v: number, z: number) {
  const [half, h, jamb] = [0.95, 3.5, 0.2]
  const face = (
    a: number,
    b: number,
    z0: number,
    z1: number,
    o: number,
    col: THREE.Color,
  ) => F.quad([a, v + o, z0], [b, v + o, z0], [b, v + o, z1], [a, v + o, z1], col)
  face(u - half, u + half, z, z + h, 0.03, DOOR)
  face(u - 0.03, u + 0.03, z, z + h, 0.04, SEAM)
  for (const e of [-1, 1]) {
    const [a, b] = [u + e * half, u + e * (half + jamb)]
    F.box(Math.min(a, b), Math.max(a, b), v, v + 0.1, z, z + h, C.timber)
  }
  F.box(u - half - jamb, u + half + jamb, v, v + 0.1, z + h, z + h + jamb, C.timber)
  F.box(u - half - jamb, u + half + jamb, v, v + 0.25, z, z + 0.12, C.stucco[6])
}

/** A house's shut door, as the plaster round it darkens to it (ModelLayer.ts `wallPaint`). */
const DOOR = C.timber.clone().multiplyScalar(0.55)
const SEAM = C.timber.clone().multiplyScalar(0.3)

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
