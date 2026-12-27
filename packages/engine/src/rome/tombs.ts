import * as THREE from 'three/webgpu'
import { beam, lag, SITE_COLOURS, scaffold } from './works.ts'
import { clutter, COL, cubes, dirt, heap, pit, yearly } from './worksite.ts'
import { Frame, PART } from './architecture.ts'
import { BARE_TUFA, C, type Pt, STONE } from './builder.ts'
import { bust, effigy } from './statues.ts'

/**
 * The tombs along the roads out of Rome, generated, each of a type found there (pipeline
 * tombs.ts, where the evidence for each is). They are built in the stones the
 * excavations record, left bare: peperino, tufa and travertine, and small-block concrete
 * from about 50 BCE. Each works in the tomb's frame (architecture.ts `Frame`), its front
 * to the road.
 */

/** The stones of the tombs: `trim`, the lighter one mouldings and panels are cut in. */
export const TOMB_STONE = {
  peperino: new THREE.Color('#ABA598'),
  tufa: PART.tufa,
  /** The reddish-brown tufa quarried by the Anio. */
  aniene: new THREE.Color('#B7A189'),
  travertine: STONE.travertine.face,
  /** Concrete faced with small squares of tufa set in a net (opus reticulatum). */
  reticulate: new THREE.Color('#C6B699'),
}
for (const c of [TOMB_STONE.peperino, TOMB_STONE.aniene]) BARE_TUFA.add(c)
export type TombStone = keyof typeof TOMB_STONE

export type TombKind =
  'dado' | 'ara' | 'chamber' | 'pair' | 'plot' | 'aedicula' | 'drum' | 'columbarium'

/** A tomb by the road as model.json carries it (pipeline tombs.ts). */
export interface RoadTomb {
  kind: TombKind
  h: number
  stone: TombStone
  /** From 0 to 1: which of its type's variations it has. */
  roll: number
  /** Whether stones mark the front corners of its plot. */
  cippi?: boolean
}

/** Letters cut in stone and in shadow: a shade under the pale stone they stand in. */
const LETTERS = new THREE.Color('#C0B090')
/** Letters cut straight in dark tufa or peperino. */
const LETTERS_DARK = new THREE.Color('#948A78')
/** The ground of a niche behind a portrait. */
const NICHE = new THREE.Color('#8E8474')
/** Lime concrete, the outer face of a vault. */
const CONCRETE = new THREE.Color('#C9BCA2')
/** Letters and reliefs stand this far off the wall they are on, metres. */
const PROUD = 0.03

/** A block round the middle, standing out `o` beyond w × l, its top left open unless `top`. */
const block = (
  F: Frame,
  w: number,
  l: number,
  o: number,
  z0: number,
  z1: number,
  col: THREE.Color,
  top = true,
  under = false,
) =>
  F.box(-w / 2 - o, w / 2 + o, -l / 2 - o, l / 2 + o, z0, z1, col, top ? col : null, under)

/** A sloping moulding round w × l, from `o0` out at z0 to `o1` out at z1. */
const splay = (
  F: Frame,
  w: number,
  l: number,
  [o0, o1]: Pt,
  [z0, z1]: Pt,
  col: THREE.Color,
) => {
  const at = (k: number, o: number, z: number) => {
    const [su, sv] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ][k % 4]
    return [su * (w / 2 + o), sv * (l / 2 + o), z]
  }
  for (let k = 0; k < 4; k++)
    F.quad(at(k, o0, z0), at(k + 1, o0, z0), at(k + 1, o1, z1), at(k, o1, z1), col)
}

/** A moulded foot: a plinth down into the ground, and a moulding in to the wall. Returns its top. */
const foot = (F: Frame, w: number, l: number, h: number, col: THREE.Color, o = 0.2) => {
  block(F, w, l, o, -F.deep, h * 0.6, col)
  block(F, w, l, o * 0.7, h * 0.6, h * 0.72, col, false)
  splay(F, w, l, [o * 0.7, 0], [h * 0.72, h], col)
  return h
}

/** A crowning cornice from z up: a moulding out from the wall, and its slab. Returns its top. */
const crown = (
  F: Frame,
  w: number,
  l: number,
  z: number,
  h: number,
  col: THREE.Color,
  o = h * 0.8,
) => {
  block(F, w, l, 0.05, z, z + h * 0.22, col, false, true)
  splay(F, w, l, [0.05, o * 0.75], [z + h * 0.22, z + h * 0.62], col)
  block(F, w, l, o, z + h * 0.62, z + h, col, true, true)
  return z + h
}

/** A flat relief on a wall facing the front at v: its face and its edges. */
const slab = (
  F: Frame,
  u0: number,
  u1: number,
  v: number,
  z0: number,
  z1: number,
  col: THREE.Color,
  t = 0.06,
) => {
  const f = v + t
  F.quad([u0, f, z0], [u1, f, z0], [u1, f, z1], [u0, f, z1], col)
  F.quad([u0, v, z0], [u0, f, z0], [u0, f, z1], [u0, v, z1], col)
  F.quad([u1, v, z0], [u1, f, z0], [u1, f, z1], [u1, v, z1], col)
  F.quad([u0, v, z1], [u1, v, z1], [u1, f, z1], [u0, f, z1], col)
  F.quad([u0, v, z0], [u1, v, z0], [u1, f, z0], [u0, f, z0], col)
}

/** Lines of letters filling u0–u1 × z0–z1 on a face at v, the first larger, each broken into words. */
const letters = (
  F: Frame,
  [u0, u1]: Pt,
  v: number,
  [z0, z1]: Pt,
  n: number,
  col = LETTERS,
) => {
  const [m, step] = [(u0 + u1) / 2, (z1 - z0) / n]
  for (let k = 0; k < n; k++) {
    const half = ((u1 - u0) / 2) * (1 - 0.13 * k)
    const z = z1 - step * (k + 0.72)
    const high = step * (k ? 0.34 : 0.46)
    // Where the words break along the line, from -1 to 1.
    const words = k % 2 ? [-1, 0.12, 0.2, 1] : [-1, -0.38, -0.3, 1]
    for (let i = 0; i < words.length; i += 2) {
      const [a, b] = [m + half * words[i], m + half * words[i + 1]]
      const f = v + PROUD
      F.quad([a, f, z], [b, f, z], [b, f, z + high], [a, f, z + high], col)
    }
  }
}

/** A framed panel with the dead's names, centred at u on a face at v. */
const tabula = (
  F: Frame,
  u: number,
  v: number,
  w: number,
  z0: number,
  z1: number,
  col: THREE.Color,
) => {
  slab(F, u - w / 2, u + w / 2, v, z0, z1, col, 0.08)
  letters(
    F,
    [u - w * 0.41, u + w * 0.41],
    v + 0.08,
    [z0 + (z1 - z0) * 0.12, z1 - (z1 - z0) * 0.1],
    3,
  )
}

/** A wall `t` thick facing the front at v, pierced by doors, each with its frame and its leaf set back in it. */
const doored = (
  F: Frame,
  [u0, u1]: Pt,
  v: number,
  [z0, z1]: Pt,
  doors: { u: number; w: number; sill: number; top: number }[],
  col: THREE.Color,
  trim: THREE.Color,
) => {
  const wall = (a: number, b: number, c: number, d: number) =>
    F.quad([a, v, c], [b, v, c], [b, v, d], [a, v, d], col)
  const t = 0.35
  let u = u0
  for (const d of doors) {
    const [a, b] = [d.u - d.w / 2, d.u + d.w / 2]
    wall(u, a, z0, z1)
    wall(a, b, z0, d.sill)
    wall(a, b, d.top, z1)
    F.quad([a, v, d.sill], [a, v - t, d.sill], [a, v - t, d.top], [a, v, d.top], trim)
    F.quad([b, v, d.sill], [b, v - t, d.sill], [b, v - t, d.top], [b, v, d.top], trim)
    F.quad([a, v, d.top], [b, v, d.top], [b, v - t, d.top], [a, v - t, d.top], trim)
    F.quad([a, v, d.sill], [b, v, d.sill], [b, v - t, d.sill], [a, v - t, d.sill], trim)
    F.quad(
      [a, v - t, d.sill],
      [b, v - t, d.sill],
      [b, v - t, d.top],
      [a, v - t, d.top],
      PART.door,
    )
    slab(F, a - 0.16, a, v, d.sill, d.top, trim)
    slab(F, b, b + 0.16, v, d.sill, d.top, trim)
    slab(F, a - 0.24, b + 0.24, v, d.top, d.top + 0.2, trim, 0.1)
    u = b
  }
  wall(u, u1, z0, z1)
}

/** The sides and back of a block w × l, for one whose front is `doored`. */
const sides = (
  F: Frame,
  w: number,
  l: number,
  z0: number,
  z1: number,
  col: THREE.Color,
) => {
  const p: Pt[] = [
    [w / 2, l / 2],
    [w / 2, -l / 2],
    [-w / 2, -l / 2],
    [-w / 2, l / 2],
  ]
  for (let k = 0; k < 3; k++)
    F.quad([...p[k], z0], [...p[k + 1], z0], [...p[k + 1], z1], [...p[k], z1], col)
}

/** A round boss cut on a face at v: a shield, or a flower. */
const boss = (
  F: Frame,
  u: number,
  v: number,
  z: number,
  r: number,
  col: THREE.Color,
  n = 12,
) => {
  const at = (k: number, rr: number, out: number) => {
    const a = (k / n) * Math.PI * 2
    return [u + Math.cos(a) * rr, v + out, z + Math.sin(a) * rr]
  }
  for (let k = 0; k < n; k++) {
    F.quad(
      at(k, r, 0),
      at(k + 1, r, 0),
      at(k + 1, r * 0.94, 0.07),
      at(k, r * 0.94, 0.07),
      col,
    )
    F.quad(
      at(k, r * 0.94, 0.07),
      at(k + 1, r * 0.94, 0.07),
      at(k + 1, r * 0.72, 0.04),
      at(k, r * 0.72, 0.04),
      col,
    )
    F.tri(at(k, r * 0.72, 0.04), at(k + 1, r * 0.72, 0.04), [u, v + 0.13, z], col)
  }
}

/**
 * A Doric frieze round w × l from z, `h` high: a flat band under it, grooved blocks at even
 * steps along its front and sides, and between them on the front flowers in relief.
 */
const frieze = (F: Frame, w: number, l: number, z: number, h: number, col: THREE.Color) => {
  block(F, w, l, 0.06, z - 0.09, z, col, true, true)
  const run = (L: Frame, half: number, v: number, front: boolean) => {
    const n = Math.max(2, Math.round((half * 2) / (h * 1.75)))
    const step = (half * 2 - h * 0.62) / n
    for (let k = 0; k <= n; k++) {
      const u = -half + h * 0.31 + step * k
      slab(L, u - h * 0.31, u + h * 0.31, v, z, z + h, col, 0.05)
      if (front)
        for (const s of [-1, 1])
          L.quad(
            [u + s * h * 0.11 - 0.02, v + 0.075, z],
            [u + s * h * 0.11 + 0.02, v + 0.075, z],
            [u + s * h * 0.11 + 0.02, v + 0.075, z + h * 0.86],
            [u + s * h * 0.11 - 0.02, v + 0.075, z + h * 0.86],
            LETTERS_DARK,
          )
      if (front && k < n) boss(L, u + step / 2, v, z + h * 0.48, h * 0.3, col, 7)
    }
  }
  run(F, w / 2, l / 2, true)
  run(F.sub(0, 0, Math.PI / 2), l / 2, w / 2, false)
  run(F.sub(0, 0, -Math.PI / 2), l / 2, w / 2, false)
}

/** Flat pillars at the corners of w × l, seen on its front and sides. */
const pilasters = (
  F: Frame,
  w: number,
  l: number,
  z0: number,
  z1: number,
  col: THREE.Color,
) => {
  const [t, p] = [Math.min(0.42, w * 0.11), 0.07]
  for (const s of [-1, 1]) {
    const post = (o: number, a: number, b: number) => {
      const u = [s * (w / 2 + p + o), s * (w / 2 - t - o)].sort((x, y) => x - y)
      F.box(u[0], u[1], l / 2 - t - o, l / 2 + p + o, a, b, col, col, true)
    }
    post(0.05, z0, z0 + 0.18)
    post(0, z0 + 0.18, z1 - 0.22)
    post(0.05, z1 - 0.22, z1 - 0.12)
    post(0.1, z1 - 0.12, z1)
  }
}

/** Two stones at the front corners of a plot, their tops rounded. */
const cippi = (F: Frame, w: number, v: number) => {
  for (const s of [-1, 1]) {
    const [u, half, t, h] = [s * (w / 2 - 0.1), 0.19, 0.09, 0.85]
    const top: Pt[] = [
      [-half, h - 0.16],
      [-half * 0.55, h],
      [half * 0.55, h],
      [half, h - 0.16],
    ]
    const ring: Pt[] = [[-half, -0.6], ...top, [half, -0.6]]
    for (let k = 0; k + 1 < ring.length; k++) {
      const [a, b] = [ring[k], ring[k + 1]]
      F.quad(
        [u + a[0], v - t, a[1]],
        [u + a[0], v + t, a[1]],
        [u + b[0], v + t, b[1]],
        [u + b[0], v - t, b[1]],
        C.travertine,
      )
    }
    for (const f of [v - t, v + t]) {
      F.quad(
        [u - half, f, -0.6],
        [u + half, f, -0.6],
        [u + half, f, h - 0.16],
        [u - half, f, h - 0.16],
        C.travertine,
      )
      F.quad(
        [u - half, f, h - 0.16],
        [u + half, f, h - 0.16],
        [u + half * 0.55, f, h],
        [u - half * 0.55, f, h],
        C.travertine,
      )
    }
    letters(F, [u - half * 0.7, u + half * 0.7], v + t, [h * 0.42, h * 0.8], 2)
  }
}

type Tomb = (F: Frame, w: number, l: number, d: RoadTomb, col: THREE.Color) => void

/**
 * A great squared block on a travertine foot, its front to the road with the names on it:
 * bare, or with pillars of limestone at its corners, or under a Doric frieze.
 */
const dado: Tomb = (F, w, l, d, col) => {
  const trim = C.travertine
  const z = foot(F, w, l, Math.min(0.7, d.h * 0.18), trim)
  const top = d.h - 0.42
  block(F, w, l, 0, z, top, col, false)
  const framed = d.roll < 0.35
  const doric = d.roll > 0.62
  const band = doric ? Math.min(0.5, d.h * 0.13) : 0
  if (framed) pilasters(F, w, l, z, top, trim)
  if (doric) frieze(F, w, l, top - band, band, col)
  crown(F, w, l, top, 0.42, framed ? trim : col)
  const mid = z + (top - band - z) * 0.62
  const half = Math.min(0.42, (top - band - z) * 0.2)
  tabula(F, 0, l / 2, Math.min(w * 0.55, 2.2), mid - half, mid + half, trim)
}

/** A giant altar: a base of blocks, the altar's moulded die with a panel, its crown and two rolled bolsters. */
const ara: Tomb = (F, w, l, d, col) => {
  const base = d.h * 0.24
  block(F, w, l, 0.22, -F.deep, base, col)
  const r = Math.min(0.34, w * 0.1)
  const [aw, al] = [w * 0.86, l * 0.86]
  const top = d.h - r * 1.7
  splay(F, aw, al, [0.16, 0], [base + 0.16, base + 0.42], col)
  block(F, aw, al, 0.16, base, base + 0.16, col, false)
  block(F, aw, al, 0, base + 0.42, top - 0.34, col, false)
  const z = crown(F, aw, al, top - 0.34, 0.34, col, 0.2)
  const [lo, hi] = [base + 0.42, top - 0.34]
  tabula(F, 0, al / 2, aw * 0.66, lo + (hi - lo) * 0.3, lo + (hi - lo) * 0.82, C.travertine)
  // The bolsters along its sides, narrowed in the middle by a band.
  const n = 9
  const half = al / 2 + 0.14
  for (const s of [-1, 1]) {
    const u = s * (aw / 2 - r * 0.7)
    const at = (k: number, v: number, rr: number) => {
      const a = (k / n) * Math.PI * 2
      return [u + Math.cos(a) * rr, v, z + r * 0.92 + Math.sin(a) * rr]
    }
    const run: [number, number][] = [
      [-half, r],
      [-0.09, r * 0.72],
      [0.09, r * 0.72],
      [half, r],
    ]
    for (let k = 0; k < n; k++) {
      for (let i = 0; i + 1 < run.length; i++)
        F.quad(
          at(k, ...run[i]),
          at(k + 1, ...run[i]),
          at(k + 1, ...run[i + 1]),
          at(k, ...run[i + 1]),
          col,
        )
      F.tri([u, -half, z + r * 0.92], at(k, -half, r), at(k + 1, -half, r), col)
    }
    boss(F, u, half, z + r * 0.92, r, col, n)
  }
  // The low ridge between them, its front a small gable.
  const g = aw / 2 - r * 1.5
  for (const s of [-1, 1])
    F.quad([s * g, -half, z], [0, -half, z + r], [0, half, z + r], [s * g, half, z], col)
  for (const v of [-half, half]) F.tri([-g, v, z], [g, v, z], [0, v, z + r], col)
}

/** A chamber behind a front of tufa blocks: a door in the middle, a round shield carved either side, the names above. */
const chamber: Tomb = (F, w, l, d, col) => {
  const z = foot(F, w, l, 0.5, col, 0.14)
  const top = d.h - 0.4
  const door = { u: 0, w: 0.85, sill: z, top: z + Math.min(1.75, (top - z) * 0.6) }
  sides(F, w, l, z, top, col)
  doored(F, [-w / 2, w / 2], l / 2, [z, top], [door], col, col)
  crown(F, w, l, top, 0.4, col, 0.22)
  const names = door.top + 0.3
  letters(F, [-w * 0.24, w * 0.24], l / 2, [names, top - 0.08], 3, LETTERS_DARK)
  const at = (door.top + 0.2 + top) / 2
  for (const s of [-1, 1])
    boss(F, s * w * 0.37, l / 2, at, Math.min(0.36, w * 0.09), col, 14)
}

/** Two chambers side by side under one front, a door to each and over it the dead looking out of a panel in relief. */
const pair: Tomb = (F, w, l, d, col) => {
  const z = foot(F, w, l, 0.62, col, 0.18)
  const top = d.h - 0.42
  const doorTop = z + Math.min(1.5, (top - z) * 0.5)
  const q = w / 4
  sides(F, w, l, z, top, col)
  doored(
    F,
    [-w / 2, w / 2],
    l / 2,
    [z, top],
    [-1, 1].map((s) => ({ u: s * Math.min(q, 0.95), w: 0.8, sill: z, top: doorTop })),
    col,
    col,
  )
  crown(F, w, l, top, 0.42, col, 0.26)
  // The joint between the two.
  slab(F, -0.05, 0.05, l / 2, z, top, col, 0.05)
  const wide = 0.44
  const p1 = top - 0.1
  const p0 = Math.max(doorTop + 0.5, p1 - 0.66)
  const faces = [2 + Math.floor(d.roll * 2), 2 + Math.floor((d.roll * 7) % 2)]
  faces.forEach((n, i) => {
    const mid = (i ? 1 : -1) * q
    const half = (n * wide) / 2
    // The panel: its sunk ground, its rim, and between the heads the piers of their arches.
    F.quad(
      [mid - half, l / 2 + PROUD, p0],
      [mid + half, l / 2 + PROUD, p0],
      [mid + half, l / 2 + PROUD, p1],
      [mid - half, l / 2 + PROUD, p1],
      NICHE,
    )
    slab(F, mid - half - 0.06, mid + half + 0.06, l / 2, p0 - 0.07, p0, col, 0.16)
    slab(F, mid - half - 0.06, mid + half + 0.06, l / 2, p1, p1 + 0.06, col, 0.16)
    for (let k = 0; k <= n; k++) {
      const u = mid - half + wide * k
      const f = l / 2 + 0.15
      const h = p1 - p0
      // A pier widening into the arches either side of it.
      for (const s of [-1, 1]) {
        if ((k === 0 && s < 0) || (k === n && s > 0)) continue
        F.quad(
          [u, f, p0],
          [u + s * 0.03, f, p0],
          [u + s * 0.03, f, p0 + h * 0.68],
          [u, f, p0 + h * 0.68],
          col,
        )
        F.quad(
          [u, f, p0 + h * 0.68],
          [u + s * 0.03, f, p0 + h * 0.68],
          [u + s * wide * 0.2, f, p1 - h * 0.08],
          [u, f, p1 - h * 0.08],
          col,
        )
        F.quad(
          [u, f, p1 - h * 0.08],
          [u + s * wide * 0.2, f, p1 - h * 0.08],
          [u + s * wide * 0.5, f, p1],
          [u, f, p1],
          col,
        )
      }
      if (k < n)
        bust(F, u + wide / 2, l / 2 + 0.05, p0, (p1 - p0) * 0.92, col, (k + i) % 3 === 0)
    }
    letters(
      F,
      [mid - q * 0.72, mid + q * 0.72],
      l / 2,
      [doorTop + 0.24, p0 - 0.09],
      2,
      LETTERS_DARK,
    )
  })
}

/** A plot walled in along the road, open to the sky: a gate in its front, the names beside it, and pillars over the ashes within. */
const plot: Tomb = (F, w, l, d, col) => {
  const [t, h] = [0.45, d.h]
  const trim = C.travertine
  const [u, v] = [w / 2, l / 2]
  const gate = 0.55
  const off = (d.roll - 0.5) * w * 0.3
  const wall = (a: number, b: number, c: number, e: number, z = h) => {
    F.box(a, b, c, e, -F.deep, z, col, null)
    F.box(a - 0.07, b + 0.07, c - 0.07, e + 0.07, z, z + 0.16, trim, trim, true)
  }
  wall(-u, u, -v, -v + t)
  wall(-u, -u + t, -v + t, v - t)
  wall(u - t, u, -v + t, v - t)
  // The front a course higher than the rest.
  wall(-u, off - gate, v - t, v, h + 0.3)
  wall(off + gate, u, v - t, v, h + 0.3)
  F.box(off - gate, off + gate, v - t, v, -F.deep, 0.12, trim)
  const left = off > 0
  const [a, b] = left ? [-u, off - gate] : [off + gate, u]
  tabula(F, (a + b) / 2, v, Math.min((b - a) * 0.72, 1.9), h * 0.42, h * 0.95, trim)
  // The ground within, and the pillars.
  F.quad(
    [-u + t, -v + t, 0.06],
    [u - t, -v + t, 0.06],
    [u - t, v - t, 0.06],
    [-u + t, v - t, 0.06],
    PART.earth,
  )
  const n = 2 + Math.floor(d.roll * 3)
  for (let k = 0; k < n; k++) {
    const at = -u + t + ((w - 2 * t) * (k + 0.5)) / n
    const high = 1.2 + ((d.roll * (k + 3) * 7) % 1) * 1.1
    F.box(
      at - 0.26,
      at + 0.26,
      -v + 1,
      -v + 1.48,
      -0.3,
      high,
      k % 2 ? TOMB_STONE.peperino : col,
    )
  }
}

/** A tall plain base with a little temple front on it, and in it the statues of the dead. */
const aedicula: Tomb = (F, w, l, d, col) => {
  const trim = C.travertine
  const base = d.h * 0.42
  const z0 = foot(F, w, l, 0.5, trim)
  block(F, w, l, 0, z0, base - 0.3, col, false)
  tabula(
    F,
    0,
    l / 2,
    w * 0.6,
    z0 + (base - 0.3 - z0) * 0.3,
    z0 + (base - 0.3 - z0) * 0.8,
    trim,
  )
  const z = crown(F, w, l, base - 0.3, 0.3, trim, 0.18)
  const [nw, nl] = [w - 0.3, l - 0.3]
  const H = d.h - base - nw * 0.21 - 0.42
  const [u, back, front] = [nw / 2, -nl / 2, nl / 2]
  const t = 0.3
  F.box(-u, u, back, back + t, z, z + H, trim, null)
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-u, -u + t] : [u - t, u]
    F.box(a, b, back + t, back + nl * 0.55, z, z + H, trim, null)
    F.column(
      s * (u - 0.2),
      front - 0.24,
      0.32,
      z,
      H,
      d.roll < 0.5 ? 'corinthian' : 'ionic',
      trim,
    )
  }
  const e = F.entablature(-u, u, back, front, z + H, 0.42, trim, 0.16)
  // The ceiling under it, and the gabled roof.
  F.quad(
    [-u, back, z + H],
    [u, back, z + H],
    [u, front, z + H],
    [-u, front, z + H],
    C.travertine,
  )
  F.roof(-u - 0.16, u + 0.16, back - 0.16, front + 0.16, e, {
    along: 'v',
    tiles: C.roofTemple,
    gable: trim,
    pitch: 0.42,
    seed: d.roll,
    acroteria: false,
  })
  const v = back + nl * 0.42
  const tall = Math.min(1.85, H * 0.82)
  const two = nw > 2.3
  F.box(-u + t, u - t, back + t, v + 0.4, z, z + 0.16, trim)
  for (const s of two ? [-1, 1] : [0])
    effigy(
      F,
      s * nw * 0.17,
      v,
      z + 0.16,
      tall * (s > 0 ? 0.95 : 1),
      PART.statue,
      two && s > 0,
    )
}

/** A drum of travertine under its cornice, and on it a mound of earth. */
const drum: Tomb = (F, w, _l, d, col) => {
  const R = w / 2
  // As many flat faces as leave each wide enough to show its blocks.
  const n = Math.max(16, Math.min(28, Math.floor((Math.PI * w) / 1.25)))
  const turn = Math.PI / 2 - Math.PI / n
  const ring = (r0: number, r1: number, z0: number, z1: number, c = col) =>
    F.drum(0, 0, r0, r1, z0, z1, n, c, null, turn, turn + Math.PI * 2)
  const top = d.h
  ring(R + 0.28, R + 0.28, -F.deep, 0.4)
  ring(R + 0.28, R, 0.4, 0.66)
  ring(R, R, 0.66, top - 0.6)
  // A flat band, and the cornice over it.
  ring(R + 0.05, R + 0.05, top - 0.62, top - 0.34)
  ring(R + 0.05, R + 0.3, top - 0.34, top - 0.16)
  ring(R + 0.36, R + 0.36, top - 0.16, top)
  ring(R + 0.36, R - 0.3, top, top + 0.03)
  // The mound, at the slope loose earth lies at, its foot inside the cornice.
  const rise = (R - 0.3) * 0.56
  const cone = (r0: number, r1: number, z0: number, z1: number, c: THREE.Color) =>
    F.drum(0, 0, r0, r1, z0, z1, n, c, null, 0, Math.PI * 2, true)
  cone(R - 0.3, R * 0.5, top, top + rise * 0.58, C.earthBank)
  cone(R * 0.5, R * 0.16, top + rise * 0.58, top + rise * 0.92, C.earthBank)
  cone(R * 0.16, 0.01, top + rise * 0.92, top + rise, C.earthBank)
  const half = Math.min(0.55, (top - 1.3) * 0.32)
  const face = R * Math.cos(Math.PI / n)
  tabula(F, 0, face, Math.min(2.6, w * 0.3), top - 0.8 - half * 2, top - 0.8, C.travertine)
}

/** A small house for urns in net-faced concrete: a door framed in travertine, the names over it, a slit of a window, a low vault. */
const columbarium: Tomb = (F, w, l, d, col) => {
  const trim = C.travertine
  block(F, w, l, 0.08, -F.deep, 0.3, TOMB_STONE.tufa)
  const top = d.h - 0.3
  sides(F, w, l, 0.3, top, col)
  const off = d.roll < 0.4 ? 0 : (d.roll - 0.7) * w * 0.5
  const door = { u: off, w: 0.85, sill: 0.3, top: 2.1 }
  doored(F, [-w / 2, w / 2], l / 2, [0.3, top], [door], col, trim)
  if (top - door.top > 0.75)
    tabula(F, off, l / 2, 1.3, door.top + 0.3, Math.min(top - 0.1, door.top + 0.8), trim)
  const wu = off > 0.3 ? -w * 0.28 : off < -0.3 ? w * 0.28 : 0
  for (const s of wu ? [wu] : [-w * 0.34, w * 0.34])
    F.quad(
      [s - 0.09, l / 2 + PROUD, 1.5],
      [s + 0.09, l / 2 + PROUD, 1.5],
      [s + 0.09, l / 2 + PROUD, 2.05],
      [s - 0.09, l / 2 + PROUD, 2.05],
      PART.dark,
    )
  crown(F, w, l, top, 0.3, trim, 0.16)
  // The back of its vault, running in from the front, plastered with lime.
  const n = 8
  const [half, rise] = [w / 2 - 0.12, w * 0.16]
  const at = (k: number): Pt => {
    const a = Math.PI * (k / n)
    return [-Math.cos(a) * half, d.h + Math.sin(a) * rise]
  }
  const [v0, v1] = [-l / 2 + 0.12, l / 2 - 0.12]
  for (let k = 0; k < n; k++) {
    const [[a, za], [b, zb]] = [at(k), at(k + 1)]
    F.quad([a, v0, za], [b, v0, zb], [b, v1, zb], [a, v1, za], CONCRETE)
    for (const v of [v0, v1]) F.tri([0, v, d.h], [a, v, za], [b, v, zb], col)
  }
}

const TOMBS: Record<TombKind, Tomb> = {
  dado,
  ara,
  chamber,
  pair,
  plot,
  aedicula,
  drum,
  columbarium,
}

/** Builds a tomb by the road in its frame, `w` along the road and `l` deep. */
export function roadTomb(F: Frame, w: number, l: number, d: RoadTomb) {
  TOMBS[d.kind](F, w, l, d, TOMB_STONE[d.stone])
  if (d.cippi) cippi(F, w + 0.7, l / 2 + 0.55)
}

/**
 * Ser. Sulpicius Galba's (pipeline designs/south.ts): a square block of tufa under a cornice
 * of peperino, its inscription on a panel to the street.
 */
export function galbasTomb(F: Frame, w: number, l: number, h: number) {
  const top = h - 0.42
  block(F, w, l, 0, -F.deep, top, TOMB_STONE.tufa, false)
  crown(F, w, l, top, 0.42, TOMB_STONE.peperino, 0.28)
  tabula(F, 0, l / 2, w * 0.6, h * 0.42, h * 0.72, C.travertine)
}

/** Its two years of works: the rooms' walls rising between the trenches, then up to their vaults' wooden forms. */
export function urnHousesWorks(F: Frame, w: number, l: number, h: number, [n, rows]: Pt) {
  const [cw, cl] = [w / n, l / rows]
  const deep = cl - (rows > 1 ? 1.4 : 0)
  yearly(F, 2, (S, i) => {
    dirt(S, [-w / 2 - 4, w / 2 + 4, -l / 2 - 3.5, l / 2 + 4.5], 4)
    for (let a = 0; a < n; a++)
      for (let k = 0; k < rows; k++) {
        const G = S.sub(-w / 2 + (a + 0.5) * cw, -l / 2 + (k + 0.5) * cl)
        // Not every wall is at the same height.
        const top = i ? h - 0.35 : 0.5 + lag(a + k * n) * 0.9
        const [u, v, t] = [(cw - 0.3) / 2, deep / 2, 0.45]
        const wall = (u0: number, u1: number, v0: number, v1: number, z: number) =>
          G.box(u0, u1, v0, v1, -G.deep, z, TOMB_STONE.reticulate, CONCRETE)
        wall(-u, u, -v, -v + t, top)
        wall(-u, -u + t, -v + t, v, top)
        wall(u - t, u, -v + t, v, top)
        wall(-u + t, -0.45, v - t, v, top)
        wall(0.45, u - t, v - t, v, top)
        if (!i) continue
        // The ribs its vault will be cast on.
        for (let r = 0; r <= 3; r++) {
          const y = -v + t + ((deep - 2 * t) * (r + 0.5)) / 4
          const at = (q: number): number[] => {
            const g = (Math.PI * q) / 6
            return [-Math.cos(g) * (u - t), y, top + Math.sin(g) * cw * 0.16]
          }
          for (let q = 0; q < 6; q++) beam(G, at(q), at(q + 1), 0.12, SITE_COLOURS.pole)
        }
      }
    clutter(S, () => {
      heap(S.sub(-w / 2 - 2.4, l / 2 + 1), 1.2, 0.8, COL.rubble, 3)
      cubes(S.sub(w / 2 + 2.2, l / 2 + 1.4, 0.3), 3)
      if (!i) pit(S.sub(w / 2 + 2, -l / 2 - 0.5))
      else {
        const v = l / 2 + 1.1
        const faces = [
          { a: [-w / 2, v] as Pt, b: [w / 2, v] as Pt, inward: [0, -1] as Pt, reach: 0.8 },
        ]
        scaffold(S, faces, 0, h + 0.6)
      }
    })
  })
}

/**
 * Houses for urns side by side, `n` across and `rows` deep over w × l (pipeline
 * designs/city.ts): the columbaria that have a record, each room a `columbarium`.
 */
export function urnHouses(F: Frame, w: number, l: number, h: number, [n, rows]: Pt) {
  const [cw, cl] = [w / n, l / rows]
  for (let i = 0; i < n; i++)
    for (let j = 0; j < rows; j++)
      columbarium(
        F.sub(-w / 2 + (i + 0.5) * cw, -l / 2 + (j + 0.5) * cl),
        cw - 0.3,
        cl - (rows > 1 ? 1.4 : 0),
        {
          kind: 'columbarium',
          stone: 'reticulate',
          h: h - ((i + j) % 2) * 0.35,
          roll: ((i * 3 + j * 5) % 10) / 10,
          cippi: false,
        } as RoadTomb,
        TOMB_STONE.reticulate,
      )
}
