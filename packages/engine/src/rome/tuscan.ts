import * as THREE from 'three/webgpu'
import { type Frame, PART, type Temple } from './architecture.ts'
import { C, CARVED, SKIN } from './builder.ts'
import { draped, fighter } from './statues.ts'

/**
 * An old temple of central Italy (`Temple.timber`): plastered walls, columns set far
 * apart, beams and a roof of timber, and the timber cased in painted terracotta.
 *
 * Its plan and its proportions are Vitruvius' Tuscan temple (4.7): the back half the
 * cella, or a cella between two open wings; the columns in two rows before it, the
 * corner ones in line with the outer walls, the middle ones with the cella's; as
 * thick as a seventh of their height; the eaves a quarter of a column's height out.
 *
 * Its gable is the older open one, as the terracottas and the clay models of temples
 * show it (Van Buren 1921, p. 35): no figures across it, but the ends of the ridge beam
 * and of a beam down each slope, cased in slabs in relief, over a little roof along
 * its foot with a row of antefixes. The slope is that of the slab from Satricum that
 * cased such a beam's end, 17 degrees (p. 48). The colours are the ones found on them:
 * red, black and cream.
 */
const CLAY = {
  red: new THREE.Color('#A65F48'),
  black: new THREE.Color('#574C42'),
  cream: new THREE.Color('#EADCBC'),
}
const SLOPE = Math.tan((17 * Math.PI) / 180)
/** How far apart antefixes stand along the eaves, metres. */
const APART = 0.95

export function timberTemple(
  F: Frame,
  t: Temple,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  // Its walls are plastered brick: a colour of their own, so no blocks show in them.
  const wallC = shade.clone()
  const [P, H] = [t.podium, t.column]
  const D = H / 7
  const back = -l / 2
  const stair = Math.min(l * 0.25, (P / 0.3) * 0.36)
  const front = l / 2 - stair
  // The podium, and a flight up the middle of its front.
  F.box(-w / 2 - 0.2, w / 2 + 0.2, back - 0.2, front + 0.2, -F.deep, 0.4, face)
  F.box(-w / 2, w / 2, back, front, 0.4, P - 0.35, face)
  F.box(-w / 2 - 0.2, w / 2 + 0.2, back - 0.2, front + 0.2, P - 0.35, P, face, face, true)
  const flight = w * (t.stairWidth ?? 0.6) * 0.5
  F.steps(-flight, flight, front + 0.2, l / 2, 0, P, '+v', face)

  // The columns, in two rows, and the walls behind them.
  const edge = w / 2 - D * 0.9
  const us = t.front === 2 ? [-edge, edge] : [-edge, -w * 0.2, w * 0.2, edge]
  const v0 = front - D * 0.9
  const wall = back + (front - back) / 2
  const rows = t.front === 2 ? [v0] : [v0, (v0 + wall) / 2]
  F.b.fluted = false
  for (const v of rows) for (const u of us) F.column(u, v, D, P, H, 'tuscan', face)
  const out = edge + D / 2
  const doorH = H * 0.66
  if (t.alae) {
    // A cella between two wings, each open to the porch.
    const c = w * 0.2 + 0.3
    F.box(-c, c, back + 0.3, wall, P, P + H, wallC)
    F.box(-out, out, back + 0.3, back + 0.9, P, P + H, wallC)
    for (const s of [-1, 1])
      F.box(
        Math.min(s * out, s * (out - 0.6)),
        Math.max(s * out, s * (out - 0.6)),
        back + 0.3,
        wall,
        P,
        P + H,
        wallC,
      )
    F.door(0, wall, c * 0.95, P, doorH, face)
  } else {
    F.box(-out, out, back + 0.3, wall, P, P + H, wallC)
    F.door(0, wall, Math.min(out * 0.42, doorH * 0.5), P, doorH, face)
  }

  // The beams on the columns and walls, cased in painted slabs.
  const E = Math.max(0.6, H * 0.14)
  const z = P + H
  const [b0, b1] = [back + 0.3, v0 + D / 2]
  F.box(-out, out, b0, b1, z, z + E, CLAY.cream, null, true)
  F.carved(
    [-out - 0.03, out + 0.03, b0 - 0.03, b1 + 0.03],
    z,
    z + E,
    CLAY.cream,
    CARVED.palmettes,
    null,
  )

  // The roof: its eaves hang below the beams' top, a quarter of a column out from them.
  const M = H / 4
  const eave = out + M
  const [r0, r1] = [b0 - M * 0.6, b1 + M]
  const low = z + E + 0.2 - M * SLOPE
  const at = (u: number) => low + (eave - Math.abs(u)) * SLOPE
  const apex = F.roof(-eave, eave, r0, r1, low, {
    along: 'v',
    pitch: SLOPE,
    tiles: C.roofTemple,
    gable: CLAY.cream,
    open: true,
  })
  // The boards under it, and the beams that carry the eaves.
  for (const s of [-1, 1]) {
    const [a, m] = [
      [s * eave, low - 0.12],
      [0, apex - 0.12],
    ]
    F.quad(
      [a[0], r0, a[1]],
      [a[0], r1, a[1]],
      [m[0], r1, m[1]],
      [m[0], r0, m[1]],
      PART.timber,
    )
    const n = Math.max(4, Math.round((b1 - b0) / 1.5))
    for (let k = 0; k <= n; k++) {
      const v = b0 + 0.15 + ((b1 - b0 - 0.3) * k) / n
      const [lo, hi] = [s * out, s * (eave - 0.12)]
      F.box(
        Math.min(lo, hi),
        Math.max(lo, hi),
        v - 0.13,
        v + 0.13,
        low - 0.34,
        low - 0.06,
        PART.timber,
        PART.timber,
        true,
      )
    }
    // The slab hung along the eaves, and the antefixes over it.
    F.skinned(SKIN.carved * 10 + CARVED.strigils, () =>
      F.skinQuad(
        [s * eave, r0, low - 0.34, 0, 0, 0.4],
        [s * eave, r1, low - 0.34, r1 - r0, 0, 0.4],
        [s * eave, r1, low + 0.06, r1 - r0, 0.4, 0.4],
        [s * eave, r0, low + 0.06, 0, 0.4, 0.4],
        CLAY.cream,
      ),
    )
    const N = Math.round((r1 - r0) / APART)
    for (let k = 0; k < N; k++) {
      const v = r0 + ((k + 0.5) / N) * (r1 - r0)
      antefix(F.sub(s * (eave + 0.03), v, (s * Math.PI) / 2), 0, 0, low, 0.3, true)
    }
  }

  for (const [end, dir] of [
    [r1, 1],
    [r0, -1],
  ] as const) {
    const G = dir > 0 ? F : F.sub(0, 0, Math.PI)
    gable(G, Math.abs(end), dir > 0 ? b1 : -b0, dir > 0)
  }

  /** One gable, looking towards +v: its edge at `edgeV`, the beams' face at `beam`. */
  function gable(G: Frame, edgeV: number, beam: number, foremost: boolean) {
    const sill = z + E
    // The wall of the gable, back from the beams, and the little roof along its foot.
    const inner = beam - 0.9
    const half = eave - (sill - low) / SLOPE - 0.1
    G.tri([-half, inner, sill], [half, inner, sill], [0, inner, at(0) - 0.12], wallC)
    const lip = beam + 0.45
    const wide = out + 0.3
    // Its top ends where it meets the roof over it.
    const head = eave - (sill + 0.55 - low) / SLOPE
    G.skinned(SKIN.roof * 10 + 0.4, () =>
      G.skinQuad(
        [wide, lip, sill, 0, 1.5, 1.5],
        [-wide, lip, sill, wide * 2, 1.5, 1.5],
        [-head, inner, sill + 0.42, wide + head, 0, 1.5],
        [head, inner, sill + 0.42, wide - head, 0, 1.5],
        C.roofTemple,
      ),
    )
    G.box(-wide, wide, beam - 0.2, lip, sill - 0.12, sill, CLAY.red, CLAY.red, true)
    const n = Math.round((wide * 2) / APART)
    for (let k = 0; k < n; k++)
      antefix(G, -wide + ((k + 0.5) / n) * wide * 2, lip + 0.02, sill, 0.27)

    // The ends of the ridge beam and of the beam down each slope, in their slabs.
    const reach = edgeV - 0.25
    for (const u of [0, -out * 0.44, out * 0.44]) {
      const big = u === 0
      const hw = big ? D * 0.95 : D * 0.62
      // Clear of the slabs up the slope, which hang down in front of it.
      const top = at(Math.abs(u) + hw * 0.5) - 0.42
      const tall = Math.min(top - sill - 0.45, D * (big ? 1.9 : 1.35))
      if (tall < 0.35) continue
      G.box(u - hw, u + hw, inner, reach, top - tall, top, PART.timber, null, true)
      const slab = (x: number, y: number, c: THREE.Color, o: number) =>
        G.quad(
          [u - hw + x, reach + o, top - tall + y],
          [u + hw - x, reach + o, top - tall + y],
          [u + hw - x, reach + o, top - y],
          [u - hw + x, reach + o, top - y],
          c,
        )
      slab(0, 0, CLAY.cream, 0.02)
      slab(0.1, 0.1, CLAY.black, 0.04)
      if (!foremost) continue
      // Warriors on them, as on Satricum's.
      const h = tall * 0.76
      if (big) {
        fighter(G, u - hw * 0.4, reach + 0.12, top - tall + 0.1, h, 1, CLAY.cream)
        fighter(G, u + hw * 0.4, reach + 0.12, top - tall + 0.1, h, -1, CLAY.red)
      } else fighter(G, u, reach + 0.12, top - tall + 0.1, h, u < 0 ? 1 : -1, CLAY.cream)
    }

    // The slabs up its slopes, with a gutter's upturned edge over them.
    const len = Math.hypot(eave, apex - low)
    for (const s of [-1, 1])
      for (const [lo, hi, o, kind] of [
        [-0.42, 0.06, 0, CARVED.palmettes],
        [0, 0.4, 0.06, CARVED.strigils],
      ] as const) {
        const tall = hi - lo
        for (const v of [edgeV + o, edgeV + o - 0.14])
          G.skinned(SKIN.carved * 10 + kind, () =>
            G.skinQuad(
              [s * eave, v, low + lo, 0, 0, tall],
              [0, v, apex + lo, len, 0, tall],
              [0, v, apex + hi, len, tall, tall],
              [s * eave, v, low + hi, 0, tall, tall],
              CLAY.cream,
            ),
          )
      }
    // What stands on it: figures (Vitruvius 3.3.5), or a palmette at its peak and corners.
    const stand = edgeV - 0.45
    if (t.sculpture === 'tuscan' && foremost)
      for (const s of [-1, 0, 1]) {
        const u = s * (eave - 0.5)
        const foot = s ? low + 0.6 : apex + 0.42
        G.box(u - 0.4, u + 0.4, stand - 0.4, stand + 0.4, foot - 0.7, foot, CLAY.cream)
        draped(G, u, stand, foot, s ? 1.5 : 1.8, PART.terracotta, 'plain')
      }
    else
      for (const s of [-1, 0, 1])
        palmette(
          G,
          s * (eave - 0.3),
          edgeV - 0.02,
          s ? low + 0.45 : apex + 0.42,
          s ? 0.75 : 1.15,
        )
  }
}

/**
 * An antefix `r` high and as wide each way, looking towards +v: a head in a shell whose
 * leaves are red and black by turns, edged in cream (Van Buren 1921, pp. 13–24). A `plain`
 * one, for the long sides, has fewer leaves and a flatter face.
 */
export function antefix(
  F: Frame,
  u: number,
  v: number,
  z: number,
  r: number,
  plain = false,
) {
  const n = plain ? 5 : 7
  const foot = [u, v + 0.02, z + r * 0.25]
  for (let k = 0; k < n; k++) {
    // Each leaf round at its tip, its cream edge standing out behind it.
    const on = (q: number, t: number, o: number) => {
      const a = Math.PI * (-0.08 + (1.16 * (k + 0.5 + t)) / n)
      return [u - Math.cos(a) * q, v + o, z + r * 0.25 + Math.sin(a) * q]
    }
    const leaf = (q: number, wide: number, o: number, c: THREE.Color) => {
      const [a, b] = [on(q * 0.88, -wide, o), on(q * 0.88, wide, o)]
      F.tri([foot[0], v + o, foot[2]], a, b, c)
      F.tri(a, on(q, 0, o), b, c)
    }
    leaf(r, 0.52, -0.02, CLAY.cream)
    leaf(r * 0.93, 0.36, 0.02, k % 2 ? CLAY.black : CLAY.red)
  }
  // The head: its hair, and the face standing out of it.
  const dome = (q: number, tall: number, up: number, o: number, c: THREE.Color) => {
    const g = (i: number, by: number, out: number) => {
      const a = (i / 8) * Math.PI * 2
      return [u + Math.cos(a) * q * by, v + out, z + up + Math.sin(a) * tall * by]
    }
    if (plain)
      for (const i of [0, 2, 4, 6])
        F.tri(g(i, 1, 0.02), g(i + 2, 1, 0.02), [u, v + o, z + up], c)
    else
      for (let i = 0; i < 8; i++) {
        F.quad(g(i, 1, 0.02), g(i + 1, 1, 0.02), g(i + 1, 0.6, o), g(i, 0.6, o), c)
        F.tri(g(i, 0.6, o), g(i + 1, 0.6, o), [u, v + o * 1.15, z + up], c)
      }
  }
  dome(r * 0.4, r * 0.42, r * 0.45, r * 0.22, CLAY.black)
  dome(r * 0.27, r * 0.35, r * 0.35, r * 0.36, CLAY.cream)
}

/**
 * The palmette on a gable's peak or corner, `r` high: its leaves apart from each other,
 * rising from a calyx between two volutes, cream with red and black on it, as the pieces
 * of Satricum's (Van Buren 1921, p. 47).
 */
export function palmette(F: Frame, u: number, v: number, z: number, r: number) {
  const t = r * 0.07
  const [hu, hz] = [u, z + r * 0.3]
  for (let k = -3; k <= 3; k++) {
    const a = k * 0.44
    const [dx, dz] = [Math.sin(a), Math.cos(a)]
    const long = r * (0.72 - Math.abs(k) * 0.05)
    // Along the leaf, and out to its side.
    const at = (l: number, w: number, o: number) => [
      hu + dx * l * long + dz * w * r,
      v + o,
      hz + dz * l * long - dx * w * r,
    ]
    const leaf = (l0: number, l1: number, w: number, o: number, c: THREE.Color) => {
      const m = l0 + (l1 - l0) * 0.7
      const q = l0 + (l1 - l0) * 0.9
      const ring = [at(l0, 0, o), at(m, w, o), at(q, w * 0.8, o), at(l1, 0, o)]
      const left = [at(l0, 0, o), at(m, -w, o), at(q, -w * 0.8, o), at(l1, 0, o)]
      for (const [e, f, g, h] of [ring, left]) {
        F.tri(e, f, g, c)
        F.tri(e, g, h, c)
      }
    }
    leaf(0.1, 1, 0.105, t, CLAY.cream)
    leaf(0.1, 1, 0.105, -t, CLAY.cream)
    leaf(0.3, 0.92, 0.06, t * 1.25, k % 2 ? CLAY.black : CLAY.red)
  }
  // The calyx, the volutes either side of it, and what it stands on.
  const disc = (x: number, y: number, q: number, o: number, c: THREE.Color) => {
    for (const w of [-o, o])
      for (let i = 0; i < 10; i++) {
        const g = (j: number) => {
          const a = (j / 10) * Math.PI * 2
          return [u + x + Math.cos(a) * q, v + w, z + y + Math.sin(a) * q]
        }
        F.tri([u + x, v + w, z + y], g(i), g(i + 1), c)
      }
  }
  disc(0, r * 0.28, r * 0.09, t * 1.3, CLAY.red)
  for (const s of [-1, 1]) {
    disc(s * r * 0.24, r * 0.2, r * 0.13, t * 1.2, CLAY.cream)
    disc(s * r * 0.4, r * 0.12, r * 0.1, t * 1.1, CLAY.cream)
  }
  const [b0, b1, foot, sill] = [u - r * 0.46, u + r * 0.46, z - r * 0.25, z + r * 0.12]
  F.box(b0, b1, v - t, v + t, foot, sill, CLAY.cream)
  F.carved(
    [b0 - 0.01, b1 + 0.01, v - t - 0.01, v + t + 0.01],
    foot,
    sill,
    CLAY.cream,
    CARVED.palmettes,
    null,
  )
}
