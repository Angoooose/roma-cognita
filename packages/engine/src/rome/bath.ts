import * as THREE from 'three/webgpu'
import { Frame, PART } from './architecture.ts'
import { type Builder, C, LOT, type Pt, ROOF, STONE } from './builder.ts'
import { mulberry32 } from './random.ts'

/**
 * A small bath of the generated city, laid out on its plot (pipeline city.ts `BATH`).
 * No bath of these years in Rome can be planned, so the parts come from elsewhere and
 * how they are put together is ours (DESIGN.md §7.7):
 *
 * - a row of shops on the street with the way in between them, as the baths on the
 *   Marble Plan have (the Balneum Surae, fragment 21);
 * - the warm room and the hot one side by side, so that "the same furnace should serve
 *   both", about a third as broad as they are long, with a niche for the washbowl
 *   (Vitruvius 5.10.1 and 4). Each is vaulted, some under a tiled roof on a timber frame, as
 *   at Fregellae, some with the masonry vault left to show (5.10.3);
 * - walls with "tiny chinks — you cannot call them windows", for "our ancestors did not
 *   think that one could have a hot bath except in darkness" (Seneca, Letters 86.4, 8);
 *   only the washbowl has its window over it (Vitruvius 5.10.4);
 * - on a plot with room, a round sweating room, as high to its dome as it is wide, with
 *   a hole in the crown and a bronze disc hung in it (5.10.5). The Republican Baths at
 *   Pompeii have one in a square block, and a round room of about 70 BCE from a private bath
 *   survives under the Via Sistina (Digital Augustan Rome, Balneum);
 * - behind, the furnace in its shed, its wood stacked in the yard, and a well, as the
 *   Republican Baths had.
 */
const PLASTER = [
  new THREE.Color('#E0D6C2'),
  new THREE.Color('#D9CBB0'),
  new THREE.Color('#D8BFA4'),
]
/** A vault's outside: lime mortar with pounded tile in it, weathered. */
const MORTAR = new THREE.Color('#C4AE9C')
const SOOT = new THREE.Color('#5A5048')
const LOGS = [new THREE.Color('#9A7E60'), new THREE.Color('#8A7056')]

/** The row of shops on the street, front to back, metres. */
const SHOPS_M = 5.4
/** The yard behind the hot rooms, at the least, metres. */
const YARD_M = 3.4
/** The narrowest hot room, and the widest, across, metres. */
const HALL_M: [number, number] = [4.6, 5.8]
/** The plot left beside the two hot rooms for the sweating room to stand on, metres. */
const ROUND_M = 6.2
const WALL_M = 0.5

export function bath(
  b: Builder,
  q: Pt[],
  h: number,
  ground: number,
  tone: number,
  tiles: THREE.Color,
) {
  const rand = mulberry32(Math.floor(tone * 1e6) + 11)
  const [f0, f1, b1, b0] = q
  const W = Math.hypot(f1[0] - f0[0], f1[1] - f0[1])
  const D = Math.min(
    Math.hypot(b0[0] - f0[0], b0[1] - f0[1]),
    Math.hypot(b1[0] - f1[0], b1[1] - f1[1]),
  )
  const flip = rand() < 0.5
  /** A point `s` metres across the plot and `t` back from the street; the plan is mirrored on half. */
  const at = (s: number, t: number): Pt => {
    const k = (flip ? W - s : s) / W
    const m = t / D
    const side = (f: Pt, r: Pt): Pt => [f[0] + (r[0] - f[0]) * m, f[1] + (r[1] - f[1]) * m]
    const [l, r] = [side(f0, b0), side(f1, b1)]
    return [l[0] + (r[0] - l[0]) * k, l[1] + (r[1] - l[1]) * k]
  }
  /** A room's corners as a lot's: its front to the street. */
  const room = (s0: number, s1: number, t0: number, t1: number): Pt[] =>
    flip
      ? [at(s1, t0), at(s0, t0), at(s0, t1), at(s1, t1)]
      : [at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)]
  const seed = Math.floor(tone * 900) / 1000
  const plaster = PLASTER[Math.floor(rand() * PLASTER.length)]
  /** A wall kept without windows (ModelLayer `wallPaint`). */
  const blind = LOT.yard + seed
  // Everything but the lots is drawn in the plot's own axes: u across, v towards the street.
  const bearing = Math.atan2(f1[1] - f0[1], -(f1[0] - f0[0]))
  const [mx, my] = at(W / 2, D / 2)
  const F = new Frame(b, mx, my, bearing, ground)
  const uv = (s: number, t: number) => F.local(...at(s, t))
  const boxed = (
    s0: number,
    s1: number,
    t0: number,
    t1: number,
    z0: number,
    z1: number,
    col: THREE.Color,
    top: THREE.Color | null = col,
  ) => {
    const [p, r] = [uv(s0, t0), uv(s1, t1)]
    F.box(
      Math.min(p[0], r[0]),
      Math.max(p[0], r[0]),
      Math.min(p[1], r[1]),
      Math.max(p[1], r[1]),
      z0,
      z1,
      col,
      top,
    )
  }

  // The shops on the street.
  b.look = LOT.flats + seed
  b.lot(room(0, W, 0, SHOPS_M), h, ground, plaster, tiles, ROOF.along)

  // The two hot rooms, the warm one towards the middle of the plot, the hot one by its side wall.
  const wide = Math.max(HALL_M[0], Math.min(HALL_M[1], (W - ROUND_M) / 2))
  const end = Math.min(D - YARD_M, SHOPS_M + wide * 3)
  const masonry = rand() < 0.5
  const halls: [number, number, number][] = [
    [W - wide * 2, W - wide, 5],
    [W - wide, W, 5.8],
  ]
  for (const [s0, s1, high] of halls) {
    const corners = room(s0, s1, SHOPS_M, end)
    b.look = blind
    if (!masonry) b.lot(corners, high, ground, plaster, tiles, ROOF.across, 0.34, 0.2)
    else vaulted(b, corners, high, ground, plaster)
  }
  b.look = 0
  // The chinks: high in the outer side wall and the back walls.
  const slit = (s: number, t: number, z: number, across: boolean, wideM = 0.14) =>
    across
      ? boxed(s - wideM, s + wideM, t - 0.02, t + 0.03, z, z + 0.62, PART.dark, null)
      : boxed(s - 0.03, s + 0.03, t - wideM, t + wideM, z, z + 0.62, PART.dark, null)
  const n = Math.max(2, Math.round((end - SHOPS_M) / 3.4))
  for (let i = 0; i < n; i++) slit(W, SHOPS_M + ((end - SHOPS_M) * (i + 0.5)) / n, 4, false)
  for (const k of [0.3, 0.7]) slit(W - wide * 2 + wide * k, end, 3.6, true)

  // The hot room's niche for its washbowl, half round, its half dome and its window.
  const [nu, nv] = uv(W - wide / 2, end)
  const nr = Math.min(1.7, wide / 2 - 0.7)
  const roof = masonry ? MORTAR : tiles
  F.drum(nu, nv, nr, nr, -4, 3.9, 10, plaster, null, Math.PI, Math.PI * 2, true)
  dome(F, nu, nv, nr + 0.12, 3.9, nr * 0.7, roof, 0, Math.PI, 10)
  boxed(
    W - wide / 2 - 0.3,
    W - wide / 2 + 0.3,
    end + nr - 0.1,
    end + nr + 0.04,
    2.5,
    3.3,
    PART.dark,
    null,
  )

  // The sweating room, in its square block beside them.
  const spare = W - wide * 2
  const across = Math.min(spare, 7.6, end - SHOPS_M)
  const round = spare >= ROUND_M - 0.01
  if (round) {
    const r = across / 2 - WALL_M
    const [c0, t0] = [spare - across, SHOPS_M]
    // As high to its spring as it is wide; its square block stops lower, the drum rising out of it.
    const spring = Math.min(6.2, r * 2)
    const block = spring - 1.3
    b.look = blind
    b.lot(room(c0, spare, t0, t0 + across), block, ground, plaster, MORTAR, ROOF.flat)
    b.look = 0
    const [u, v] = uv((c0 + spare) / 2, t0 + across / 2)
    F.drum(u, v, r + 0.3, r + 0.3, block, spring, 20, plaster, MORTAR, 0, Math.PI * 2, true)
    // A string of tile under the dome, then the dome up to its open eye.
    F.ring(u, v, r, r + 0.42, spring - 0.14, spring + 0.04, 20, STONE.stucco.shade)
    dome(F, u, v, r + 0.28, spring, r * 0.72, MORTAR, 0.42)
    const eye = spring + r * 0.72 * Math.sqrt(1 - (0.42 / (r + 0.28)) ** 2)
    F.ring(u, v, 0.42, 0.62, eye - 0.1, eye + 0.1, 12, STONE.stucco.shade)
    F.drum(u, v, 0.4, 0.4, eye - 0.06, eye - 0.02, 12, SOOT)
    F.drum(u, v, 0.27, 0.27, eye - 0.02, eye + 0.05, 10, PART.bronze)
    if (across < end - SHOPS_M) slit((c0 + spare) / 2, t0 + across, block - 1.3, true)
  }

  // The yard: its wall, trodden earth and the furnace's shed against the warm rooms.
  const wallH = 2.4
  const coping = C.yardWall
  boxed(0, W, D - 0.35, D, -4, wallH, plaster, coping)
  boxed(0, 0.35, SHOPS_M, D - 0.35, -4, wallH, plaster, coping)
  boxed(W - 0.35, W, end, D - 0.35, -4, wallH, plaster, coping)
  boxed(0.35, W - 0.35, SHOPS_M, D - 0.35, -0.6, 0.06, C.yard)
  // Its roof falls away from the hall; the stoke hole under it, black with smoke.
  const [g0, g1] = [W - wide * 2 + 0.2, W - wide - 0.1]
  const deep = Math.min(2.6, D - end - 0.5)
  if (deep > 1.6) {
    const [a, z] = [end, end + deep]
    const p = (s: number, t: number, zz: number, ...x: number[]) => [...uv(s, t), zz, ...x]
    const slope = [
      p(g0, a, 3.3, 0, 0, deep),
      p(g1, a, 3.3, g1 - g0, 0, deep),
      p(g1, z, 2.5, g1 - g0, deep, deep),
      p(g0, z, 2.5, 0, deep, deep),
    ]
    b.look = 30 + LOT.back
    if (flip) F.skinQuad(slope[0], slope[1], slope[2], slope[3], tiles)
    else F.skinQuad(slope[3], slope[2], slope[1], slope[0], tiles)
    b.look = 0
    for (const s of [g0 + 0.12, g1 - 0.12])
      boxed(s - 0.1, s + 0.1, z - 0.3, z - 0.1, -1, 2.5, C.timber)
    boxed((g0 + g1) / 2 - 0.9, (g0 + g1) / 2 + 0.9, a - 0.01, a + 0.03, 0, 2.7, SOOT, null)
    boxed(
      (g0 + g1) / 2 - 0.35,
      (g0 + g1) / 2 + 0.35,
      a - 0.01,
      a + 0.06,
      0.1,
      0.9,
      new THREE.Color('#2E2925'),
      null,
    )
  }
  // The furnace's wood, stacked along the back wall, and the well.
  const stack = Math.min(5, W - wide * 2 - 1.4 + 3)
  for (let i = 0; i < 3; i++) {
    const s = 0.8 + (i * stack) / 3
    boxed(
      s,
      s + stack / 3 - 0.12,
      D - 1.5,
      D - 0.45,
      0,
      1.1 + rand() * 0.6,
      LOGS[i % 2],
      LOGS[(i + 1) % 2],
    )
  }
  if (spare > 3 && D - SHOPS_M - (round ? across : 0) > 5) {
    const [u, v] = uv(1.9, D - 3)
    F.ring(u, v, 0.45, 0.72, 0, 0.75, 12, STONE.travertine.face)
    F.drum(u, v, 0.46, 0.46, 0, 0.3, 12, PART.water)
  }
}

/** Walls round a room and a barrel vault of mortared rubble over it, from its front to its back. */
function vaulted(b: Builder, q: Pt[], h: number, ground: number, wall: THREE.Color) {
  const [f0, f1, b1, b0] = q
  // The walls as any lot's, a flat roof under the vault.
  b.lot(q, h, ground, wall, MORTAR, ROOF.flat)
  const look = b.look
  b.look = 0
  const N = 8
  const w = Math.hypot(f1[0] - f0[0], f1[1] - f0[1])
  const rise = w * 0.3
  // A flat arc, drawn from the wall's edge to the wall's edge.
  const at = (f: Pt, r: Pt, k: number) => {
    const a = Math.PI * (1 - k / N)
    const x = (1 + Math.cos(a)) / 2
    return [f[0] + (r[0] - f[0]) * x, f[1] + (r[1] - f[1]) * x, h + Math.sin(a) * rise]
  }
  const u: Pt = [(f1[0] - f0[0]) / w, (f1[1] - f0[1]) / w]
  const facing = (k: number) => {
    const a = Math.PI * (1 - k / N)
    const [x, z] = [Math.cos(a) / (w / 2), Math.sin(a) / rise]
    const l = Math.hypot(x, z)
    return [(u[0] * x) / l, (u[1] * x) / l, z / l]
  }
  for (let k = 0; k < N; k++) {
    const [p, r, s, t] = [
      at(f0, f1, k),
      at(f0, f1, k + 1),
      at(b0, b1, k + 1),
      at(b0, b1, k),
    ]
    const [m, n] = [facing(k), facing(k + 1)]
    b.tri(p, r, s, ground, MORTAR, [m, n, n])
    b.tri(p, s, t, ground, MORTAR, [m, n, m])
    // The two ends under it.
    const [fm, bm] = [
      [(f0[0] + f1[0]) / 2, (f0[1] + f1[1]) / 2, h],
      [(b0[0] + b1[0]) / 2, (b0[1] + b1[1]) / 2, h],
    ]
    b.tri(fm, r, p, ground, wall)
    b.tri(bm, t, s, ground, wall)
  }
  b.look = look
}

/** A dome (or part of one, from angle a0 to a1) of radius r and `rise`, cut off round an eye. */
export function dome(
  F: Frame,
  u: number,
  v: number,
  r: number,
  z: number,
  rise: number,
  col: THREE.Color,
  eye: number,
  turn = Math.PI * 2,
  sides = 20,
) {
  const RINGS = 5
  const from = turn < Math.PI * 1.5 ? Math.PI : 0
  const last = Math.acos(eye / r)
  /** A point of it, `k` rings up and `j` sides round, and the way it faces there. */
  const at = (j: number, k: number) => {
    const [a, e] = [from + (turn * j) / sides, (last * k) / RINGS]
    const [x, y, up] = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)]
    const n = [x / r, y / r, up / rise]
    const l = Math.hypot(...n)
    return {
      p: [u + x * r, v + y * r, z + up * rise],
      n: [
        (F.r[0] * n[0] + F.f[0] * n[1]) / l,
        (F.r[1] * n[0] + F.f[1] * n[1]) / l,
        n[2] / l,
      ],
    }
  }
  for (let k = 0; k < RINGS; k++)
    for (let j = 0; j < sides; j++) {
      const [a, b, c, d] = [at(j, k), at(j + 1, k), at(j + 1, k + 1), at(j, k + 1)]
      F.tri(a.p, b.p, c.p, col, [a.n, b.n, c.n])
      F.tri(a.p, c.p, d.p, col, [a.n, c.n, d.n])
    }
}
