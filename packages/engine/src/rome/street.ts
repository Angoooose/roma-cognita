import type * as THREE from 'three/webgpu'
import { C, LOT, type Pt, ROOF, STONE } from './builder.ts'
import { hash } from './finish.ts'

/**
 * The detail of the generated streets, drawn only close in (ModelLayer): the beams,
 * sills, counters and doors of the shop fronts the walls have painted on them, the
 * joists under what hangs over the street, and the basins of water at the main
 * streets' corners. All of it is boxes, each `BOX_STRIDE` numbers, drawn as copies of
 * one, so that some hundred thousand cost a few megabytes.
 *
 * What it shows follows Pompeii's shops and streets (Mau 1902, on the shops and
 * on the streets) and what the texts say of Rome's; where each stands is
 * generated. Not drawn, for want of evidence in these years: arcades along the
 * streets, which Nero put before the houses (Suetonius, Nero 16.1), awnings, and
 * shutters.
 */
export interface StreetDetail {
  /** The boxes, those of one tile together. */
  boxes: Float32Array
  /** Each tile's boxes, and a sphere round them in the mesh's local plane metres. */
  tiles: { start: number; count: number; x: number; y: number; r: number }[]
}

/**
 * A box: its middle, x and y; half its length, as a vector along it; its width; its
 * foot and its top over its ground; its ground; its colour; the years it stands; and
 * whether jars are set in its top, their mouths showing (a shop's counter).
 */
export const BOX_STRIDE = 14
/** A box's ground where it stands on the street itself: the shader reads it there. */
export const ON_GROUND = -9999
const TILE_M = 220
/** The share of open shops with a counter: illustrative. */
const COUNTERS = 0.4
/** The share of counters with jars set in them, and with steps for cups: illustrative. */
const JARS = 0.7
const STEPS = 0.5
/** The narrowest front with a shop in it, metres. */
export const SHOP_FRONT_M = 2.4
/** How far a house's shops keep from the middle of its door, metres. */
export const DOOR_CLEAR_M = 1.3

/**
 * A warehouse's storerooms: how wide each is at least, half its door and the door's height,
 * metres, as the shader paints them too (ModelLayer `wallPaint`). Generated: rooms some 4 to 5 m
 * wide with one tall door are the common kind at Ostia and on the Marble Plan.
 */
export const STORE = { bay: 4.2, half: 0.75, high: 2.45 }

export class StreetBuilder {
  private rows: number[][] = []
  private ox: number
  private oy: number
  /** The years of what is being built now. */
  years: [number, number] = [-100000, 100000]
  constructor(ox: number, oy: number) {
    this.ox = ox
    this.oy = oy
  }

  /** A box along `a`–`c`, `w` wide about that line, from `z0` to `z1` over `ground`. */
  box(
    a: Pt,
    c: Pt,
    w: number,
    z0: number,
    z1: number,
    ground: number,
    col: THREE.Color,
    jars = false,
  ) {
    this.rows.push([
      (a[0] + c[0]) / 2 - this.ox,
      (a[1] + c[1]) / 2 - this.oy,
      (c[0] - a[0]) / 2,
      (c[1] - a[1]) / 2,
      w,
      z0,
      z1,
      ground,
      col.r,
      col.g,
      col.b,
      ...this.years,
      jars ? 1 : 0,
    ])
  }

  /** A generated building's front, corners as a lot's. */
  front(
    q: Pt[],
    ground: number,
    kind: number,
    roof: number,
    tone: number,
    rand: () => number,
  ) {
    if (kind === LOT.warehouse) return this.stores(q, ground)
    if (kind !== LOT.flats && kind !== LOT.house) return
    // A lean-to's front, and that of a house's side rooms, are inside. A block of
    // flats with its gable to the street has shops as any other.
    if (roof === ROOF.lean || (roof === ROOF.across && kind === LOT.house)) return
    const [f0, f1] = q
    const L = Math.hypot(f1[0] - f0[0], f1[1] - f0[1])
    if (L < SHOP_FRONT_M) return
    const u: Pt = [(f1[0] - f0[0]) / L, (f1[1] - f0[1]) / L]
    // Points along the front, `out` metres into the street.
    const at = (s: number, out: number): Pt => [
      f0[0] + u[0] * s + u[1] * out,
      f0[1] + u[1] * s - u[0] * out,
    ]
    const bar = (
      s0: number,
      s1: number,
      out0: number,
      out1: number,
      z0: number,
      z1: number,
      col: THREE.Color,
      jars = false,
    ) => {
      const mid = (out0 + out1) / 2
      this.box(at(s0, mid), at(s1, mid), out1 - out0, z0, z1, ground, col, jars)
    }
    const { bay, shops, stair } = frontBays(kind, tone, L)
    const sill = STONE.travertine.shade
    for (const k of shops) {
      const [s0, s1] = [k * bay + 0.45, (k + 1) * bay - 0.45]
      // The beam over the opening, and the stone sill under it.
      bar(s0 - 0.2, s1 + 0.2, -0.05, 0.09, 2.66, 2.92, C.timber)
      bar(s0, s1, -0.05, 0.2, -0.6, 0.12, sill)
      if (rand() < COUNTERS) {
        // The counter of masonry across part of the opening, so that customers could
        // buy from the street, with a slab on it, often jars set in that, and at the
        // end by the wall sometimes little steps for cups (Mau 1902).
        const w = (s1 - s0) * (0.45 + rand() * 0.15)
        const left = rand() < 0.5
        const [c0, c1] = left ? [s0, s0 + w] : [s1 - w, s1]
        bar(c0, c1, -0.05, 0.3, 0, 0.92, C.counter[Math.floor(rand() * C.counter.length)])
        const steps = rand() < STEPS ? 0.34 : 0
        const [t0, t1] = left ? [c0 + steps, c1 + 0.04] : [c0 - 0.04, c1 - steps]
        bar(t0, t1, -0.05, 0.4, 0.92, 1, sill, rand() < JARS)
        if (steps) {
          const end = left ? c0 : c1
          const to = (w: number) => (left ? [end, end + w] : [end - w, end])
          bar(to(steps)[0], to(steps)[1], -0.05, 0.36, 0.92, 1.13, sill)
          bar(to(steps / 2)[0], to(steps / 2)[1], -0.05, 0.36, 1.13, 1.27, sill)
        }
      }
    }
    // A door to the stairs of the floors above (Livy 39.14): its lintel and a step.
    const doors: [number, number, number][] = stair.map((k) => [(k + 0.5) * bay, 0.45, 2.3])
    // A house's door, taller, between two posts.
    if (kind === LOT.house) doors.push([L / 2, 0.75, 2.9])
    for (const [s, half, top] of doors) {
      bar(s - half - 0.2, s + half + 0.2, -0.05, 0.1, top, top + 0.22, C.timber)
      bar(s - half - 0.1, s + half + 0.1, -0.05, 0.32, -0.6, 0.16, sill)
      if (kind === LOT.house)
        for (const e of [-1, 1]) {
          const p = s + e * (half + 0.16)
          bar(p - 0.16, p + 0.16, -0.05, 0.12, 0, top, STONE.stucco.face)
        }
    }
  }

  /** A warehouse's storerooms along its front: each door's jambs, lintel and sill of travertine. */
  private stores([f0, f1]: Pt[], ground: number) {
    const L = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]) || 1
    const u: Pt = [(f1[0] - f0[0]) / L, (f1[1] - f0[1]) / L]
    const at = (s: number, out: number): Pt => [
      f0[0] + u[0] * s + u[1] * out,
      f0[1] + u[1] * s - u[0] * out,
    ]
    const col = STONE.travertine.face
    const n = Math.max(1, Math.floor(L / STORE.bay))
    const { half, high } = STORE
    for (let k = 0; k < n; k++) {
      const s = ((k + 0.5) * L) / n
      const bar = (s0: number, s1: number, z0: number, z1: number, out: number) =>
        this.box(at(s0, out / 2), at(s1, out / 2), out, z0, z1, ground, col)
      bar(s - half - 0.22, s - half, 0, high, 0.09)
      bar(s + half, s + half + 0.22, 0, high, 0.09)
      bar(s - half - 0.36, s + half + 0.36, high, high + 0.28, 0.12)
      bar(s - half - 0.22, s + half + 0.22, -0.5, 0.12, 0.3)
    }
  }

  /** The joists under a floor that stands `out` over the street, along its front. */
  joists(f0: Pt, f1: Pt, out: number, z: number, ground: number) {
    const L = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]) || 1
    const u: Pt = [(f1[0] - f0[0]) / L, (f1[1] - f0[1]) / L]
    const n = Math.max(2, Math.round(L / 1.1))
    for (let k = 0; k < n; k++) {
      const s = 0.2 + ((L - 0.4) * k) / (n - 1)
      const p: Pt = [f0[0] + u[0] * s, f0[1] + u[1] * s]
      this.box(
        p,
        [p[0] + u[1] * (out + 0.12), p[1] - u[0] * (out + 0.12)],
        0.16,
        z - 0.2,
        z,
        ground,
        C.timber,
      )
    }
  }

  /** The basins the pipeline laid out (furniture.ts). */
  furniture(f: { basins: [number, number, number, number | null][] }) {
    for (const [x, y, angle, from] of f.basins) {
      this.years = [from ?? -100000, 100000]
      const u: Pt = [Math.cos(angle), Math.sin(angle)]
      const at = (s: number, t: number): Pt => [
        x + u[0] * s - u[1] * t,
        y + u[1] * s + u[0] * t,
      ]
      // Four slabs on edge, the water in them, and the standard its spout is in, at
      // the back by the street's edge.
      const [l, w] = [0.9, 0.6]
      this.box(at(-l, w), at(l, w), 0.18, -0.5, 0.78, ON_GROUND, C.basin)
      this.box(at(-l, -w), at(l, -w), 0.18, -0.5, 0.78, ON_GROUND, C.basin)
      this.box(at(-l, -w), at(-l, w), 0.18, -0.5, 0.78, ON_GROUND, C.basin)
      this.box(at(l, -w), at(l, w), 0.18, -0.5, 0.78, ON_GROUND, C.basin)
      this.box(at(-l, 0), at(l, 0), w * 2, -0.5, 0.6, ON_GROUND, C.water)
      this.box(at(-0.22, w), at(0.22, w), 0.24, 0.7, 1.35, ON_GROUND, C.basin)
    }
    this.years = [-100000, 100000]
  }

  /** The boxes, sorted into tiles. */
  done(): StreetDetail {
    const byTile = new Map<string, number[][]>()
    for (const r of this.rows) {
      const k = `${Math.floor(r[0] / TILE_M)},${Math.floor(r[1] / TILE_M)}`
      if (!byTile.has(k)) byTile.set(k, [])
      byTile.get(k)!.push(r)
    }
    const boxes = new Float32Array(this.rows.length * BOX_STRIDE)
    const tiles: StreetDetail['tiles'] = []
    let start = 0
    for (const [k, rows] of byTile) {
      rows.forEach((r, i) => boxes.set(r, (start + i) * BOX_STRIDE))
      const [i, j] = k.split(',').map(Number)
      tiles.push({
        start,
        count: rows.length,
        x: (i + 0.5) * TILE_M,
        y: (j + 0.5) * TILE_M,
        r: TILE_M * 0.75 + 5,
      })
      start += rows.length
    }
    return { boxes, tiles }
  }
}

/**
 * Where a front's shops and stair doors fall: the pattern the shader paints
 * (ModelLayer `wallPaint`), worked out the same way so the two agree. The front is
 * cut into bays `bay` metres wide; `shops` are the open ones, `stair` those with a
 * door to the floors above.
 */
export function frontBays(kind: number, tone: number, len: number) {
  const id = Math.floor(tone * 900)
  const seed = id / 900
  const n = Math.max(1, Math.floor(len / (seed * 0.9 + 3.2)))
  const bay = len / n
  const shops: number[] = []
  const stair: number[] = []
  for (let k = 0; k < n; k++) {
    const open = hash(id + k * 7 + 1) >= 0.25
    if (kind === LOT.flats) (open ? shops : stair).push(k)
    else if (open && len >= 12) {
      if (Math.abs((k + 0.5) * bay - len / 2) - bay / 2 > DOOR_CLEAR_M) shops.push(k)
    }
  }
  return { bay, shops, stair }
}
