/**
 * The first Monte Testaccio: the oil jars of the river port, emptied, broken and piled in
 * terraces, each held in by a wall of jars filled with sherds.
 *
 * That dumping began under Augustus is argued from the dates of Baetica's oil trade; the lower
 * layers have not been dug (Digital Augustan Rome, Monte Testaccio). Its site is known. Its size
 * in any year, the ramp, the lime strewn over it and the men's things are guesses.
 */
import * as THREE from 'three/webgpu'
import { type Frame, PART } from './architecture.ts'
import { type Pt, RAW } from './builder.ts'
import { cart } from './harbour.ts'
import { shards } from './ceres.ts'
import { lag } from './works.ts'
import { clutter, flat, heap } from './worksite.ts'

export interface Testaccio {
  /** Its terraces from the ground up: across, along, the top's height, and where on the one below. */
  terraces: { w: number; l: number; h: number; at?: Pt }[]
}

const SHERD = [
  new THREE.Color('#B4937A'),
  new THREE.Color('#A68468'),
  new THREE.Color('#C2A68A'),
]
const TREAD = new THREE.Color('#B39A80')
/** Sherds with lime strewn over them. */
const LIMED = new THREE.Color('#D3C3AC')

export function testaccio(F: Frame, d: Testaccio) {
  let z = 0
  for (const [i, t] of d.terraces.entries()) {
    const [u, v] = t.at ?? [0, 0]
    terrace(F.sub(u, v), t.w, t.l, z, t.h, i)
    z = t.h
  }
  const low = d.terraces[0]
  const [u, v] = low.at ?? [0, 0]
  // The way up its side for the carts, a slope of beaten sherds.
  const run = low.h * 6
  const [a, b] = [u - low.w / 2 + 2, v + low.l / 2]
  F.quad(
    [a, b + 0.4, 0.02],
    [a + run, b + 0.4, low.h],
    [a + run, b + 3.4, low.h],
    [a, b + 3.4, 0.02],
    TREAD,
  )
  F.quad(
    [a, b + 3.4, 0],
    [a + run, b + 3.4, 0],
    [a + run, b + 3.4, low.h],
    [a, b + 3.4, 0.02],
    SHERD[1],
  )
  F.quad(
    [a + run, b, 0],
    [a + run, b + 3.4, 0],
    [a + run, b + 3.4, low.h],
    [a + run, b, low.h],
    SHERD[0],
  )
  clutter(F, () => {
    cart(F.sub(a - 5, b + 3, 1.2), true, 3)
    heap(F.sub(a - 3, b - 6), 2.2, 1, SHERD[0], 4)
    shards(F, [a - 9, a + run, b + 4, b + 10], 0, 40, 5)
    for (let k = 0; k < 9; k++)
      jar(F.sub(a - 8 + (k % 3) * 0.8, b - 2 + Math.floor(k / 3) * 0.9), 0, lag(k) < 0.4)
  })
}

/** Points round a terrace's edge, `n` of them: a square with its corners worn round, and ragged. */
function edge(w: number, l: number, n: number, seed: number): Pt[] {
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const r = ((Math.abs(c) * 2) / w) ** 3.2 + ((Math.abs(s) * 2) / l) ** 3.2
    const m =
      r ** (-1 / 3.2) *
      (1 + 0.035 * Math.sin(3 * a + seed) + 0.03 * Math.sin(5 * a + seed * 2.7))
    return [c * m, s * m]
  })
}

/** One terrace: a low bank of sherds behind rows of jars, slumped here and there, its top heaped. */
function terrace(F: Frame, w: number, l: number, z0: number, z1: number, i: number) {
  const rows = Math.max(1, Math.round((z1 - z0) / 0.62))
  const h = (z1 - z0) / rows
  const n = Math.round((w + l) * 1.65)
  const ring = (k: number) => edge(w - k * 0.8, l - k * 0.8, n, i * 1.9 + 0.7)
  for (let k = 0; k < rows; k++) {
    const line = ring(k)
    const [a, b] = [k || i ? z0 + k * h : -1, z0 + (k + 1) * h]
    line.forEach(([u, v], j) => {
      const [p, q] = line[(j + 1) % n]
      F.quad([u, v, a], [p, q, a], [p, q, b], [u, v, b], SHERD[(k + i) % 3])
      // The jars that hold it in, shoulder to shoulder, their bellies outwards.
      if (lag(j * 3 + k * 17 + i) < 0.14) return
      const S = F.sub((u + p) / 2, (v + q) / 2)
      const col = SHERD[Math.floor(lag(j + k * 7) * 3)]
      S.drum(0, 0, 0.42, 0.34, a, b - lag(j + k) * 0.12, 6, col, col)
    })
    flat(F, line, b - 0.02, RAW.concrete, TREAD)
  }
  // Where it has slumped, and what was tipped since.
  const foot = ring(0)
  for (let k = 0; k < 7; k++) {
    const [u, v] = foot[Math.floor(lag(k * 7 + i * 3) * n)]
    heap(
      F.sub(u * 1.01, v * 1.01),
      1.8 + lag(k) * 1.6,
      (z1 - z0) * 0.75,
      SHERD[k % 3],
      k,
      z0,
      RAW.concrete,
    )
  }
  for (let k = 0; k < 9; k++) {
    const [u, v] = [
      (lag(k * 7 + i) - 0.5) * w * 0.66,
      (lag(k * 5 + i + 3) - 0.5) * l * 0.66,
    ]
    heap(
      F.sub(u, v),
      2 + lag(k) * 2.6,
      0.5 + lag(k + 2) * 0.5,
      k % 4 ? SHERD[k % 3] : LIMED,
      k + i,
      z1,
      RAW.concrete,
    )
  }
  shards(F, [-w * 0.36, w * 0.36, -l * 0.36, l * 0.36], z1, 50, i * 31)
}

/** A round-bellied oil jar of Baetica, upright or on its side. */
function jar(F: Frame, z: number, lying: boolean) {
  const col = SHERD[lying ? 1 : 2]
  if (lying) return F.box(-0.3, 0.3, -0.42, 0.42, z, z + 0.52, col)
  F.drum(0, 0, 0.16, 0.36, z, z + 0.3, 8, col, col)
  F.drum(0, 0, 0.36, 0.3, z + 0.3, z + 0.62, 8, col, col)
  F.drum(0, 0, 0.12, 0.15, z + 0.62, z + 0.82, 8, col, PART.dark)
}
