/**
 * Diana's temple on the Aventine as Cornificius rebuilt it, in its colonnades.
 *
 * Known from the Marble Plan (fragment 22): eight columns across the front, two rings of them
 * round the cella, steps across the front only, and along one side of the precinct a colonnade
 * of two rows. That plan was carved some 220 years later, and the footprint is "presumably
 * still that of Cornificius' building"; the colonnades on its other side and behind it are
 * Digital Augustan Rome's own suggestion (Diana Aventina, Aedes). Its columns' spacing and the
 * room round it are measured on the fragment, against Minerva's temple beside it.
 *
 * Guessed: its order, every height, the colonnades' roofs, and its years and their stages
 * (marmor.ts `dianaWorks`).
 */
import type * as THREE from 'three/webgpu'
import { Frame, PART, type Temple, temple } from './architecture.ts'
import { C, SKIN } from './builder.ts'
import { dianaWorks } from './marmor.ts'
import { beam, SITE_COLOURS as SITE } from './works.ts'
import { type Site, yearly } from './worksite.ts'

export interface Cornificia extends Temple {
  /** The temple itself, across and along, and how far its middle lies behind its precinct's. */
  temple: [number, number]
  back: number
  /** Its colonnades: how deep, their two rows' height, and the bays between columns. */
  walk: { deep: number; h: number; bay: number }
}

export function cornificia(
  F: Frame,
  d: Cornificia,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  F.box(-w / 2, w / 2, -l / 2, l / 2, -1, 0.1, C.travertine, null)
  F.paved(-w / 2, w / 2, -l / 2, l / 2, 0.12, C.travertine)
  walks(F, d, w, l, face, 1, 1)
  temple(F.sub(0, -d.back), d, d.temple[0], d.temple[1], face, shade)
}

export function cornificiaWorks(
  F: Frame,
  d: Cornificia,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  dianaWorks(F.sub(0, -d.back), d, d.temple[0], d.temple[1], face, shade)
  // The colonnades once the temple is out of the ground, their far side first.
  yearly(F, 6, (S, i) => {
    const [columns, roof] = [
      [0, 0],
      [0, 0],
      [0, 0],
      [0.45, 0],
      [1, 0.3],
      [1, 0.8],
    ][i]
    if (columns) walks(S, d, w, l, face, columns, roof)
  })
}

/** Colonnades down both sides and across the back, two rows of columns under one roof. */
function walks(
  F: Frame | Site,
  d: Cornificia,
  w: number,
  l: number,
  face: THREE.Color,
  columns: number,
  roofed: number,
) {
  const { deep, h, bay } = d.walk
  const D = Frame.diameter(h, 'tuscan')
  for (const [k, S, a, b] of [
    [0, F.sub(-w / 2, 0, -Math.PI / 2), -l / 2, l / 2],
    [1, F.sub(w / 2, 0, Math.PI / 2), -l / 2, l / 2],
    [2, F.sub(0, -l / 2, Math.PI), -w / 2 + deep, w / 2 - deep],
  ] as [number, Frame, number, number][]) {
    // Each seen from outside it, v running out: so the walk lies at v from -deep to 0.
    const end = a + (b - a) * columns
    S.box(a, b, -deep, 0, -S.deep, 0.35, C.travertine)
    const n = Math.max(2, Math.round((b - a) / bay))
    for (let j = 0; j <= n; j++) {
      const u = a + D * 0.7 + ((b - a - D * 1.4) * j) / n
      if (u > end) break
      for (const v of [-deep + D * 0.7, -D * 0.7])
        S.column(u, v, D, 0.35, h, 'tuscan', face)
    }
    const z = h + 0.35
    const over = a + (b - a) * (roofed > 0 ? 1 : 0)
    if (over <= a) continue
    for (const v of [-deep + D * 0.7, -D * 0.7])
      S.box(a, over, v - D * 0.45, v + D * 0.45, z, z + 0.7, face)
    const tiled = a + (b - a) * roofed
    if (roofed < 1)
      for (let u = tiled; u < b; u += 1.8)
        beam(S, [u, -deep, z + 0.8], [u, 0, z + 0.8], 0.18, SITE.timber)
    const look = S.b.look
    S.b.look = SKIN.roof * 10 + 0.4
    S.roof(
      a - (k < 2 ? 0.4 : -0.2),
      tiled + (roofed < 1 ? 0 : k < 2 ? 0.4 : -0.2),
      -deep - 0.4,
      0.4,
      z + 0.7,
      {
        along: 'u',
        tiles: C.roofTemple,
        gable: face,
        tympanum: PART.tufa,
        acroteria: false,
        pitch: 0.3,
      },
    )
    S.b.look = look
  }
}
