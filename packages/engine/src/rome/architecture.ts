import * as THREE from 'three/webgpu'
import { CAPITAL, hollowAbacus } from './capitals.ts'
import { BARE_TUFA, type Builder, C, CARVED, IN_FIELD, type Pt, SKIN } from './builder.ts'
import {
  athlete,
  amazon,
  draped,
  fighter,
  horse,
  kneeling,
  quadriga,
  reclining,
  matron,
  seated,
  spearman,
  winged,
} from './statues.ts'
import { TREE } from './trees.ts'
import {
  beam,
  beds,
  centering,
  COURSE,
  roundBeds,
  templeSiteRound,
  disc,
  lag,
  rafters,
  SITE_COLOURS,
  TEMPLE_WORKS,
  templeSite,
  type Works,
} from './works.ts'

/**
 * The architecture of the known buildings (DESIGN.md §7.7): a monument's own frame of
 * reference, the parts it is built of — columns of the four orders, entablatures,
 * pedimented roofs of tiles, flights of steps, arcades — and the building types
 * raised from them. What each monument is (its type, size, columns, stairs) is the
 * pipeline's (pipeline/src/rome/designs.ts, with its sources); this file only knows
 * how such a building is put together.
 *
 * Proportions not given by a design are Vitruvius' rules of thumb: a column's height
 * in lower diameters by its order (4.1.8, 4.7.2, and Roman practice for the
 * Corinthian), an entablature about a quarter of the column, and a pediment one
 * ninth of its width high (3.5.12).
 */

export type Order = 'tuscan' | 'doric' | 'ionic' | 'corinthian'

/**
 * A storey of an arcade (`Frame.arcade`): its height, the order of its half-columns
 * (none for a plain one), whether its bays are open arches or a blind wall — or, with
 * `lintel`, a colonnade under a flat entablature — and the width of its piers, and how
 * deep they are where they stand free before a gallery (as deep as it, without).
 */
export interface Storey {
  h: number
  order: Order | null
  open: boolean
  lintel?: boolean
  pier?: number
  deep?: number
  /** How high its arches are over its floor, where that is known; otherwise to its entablature. */
  arch?: number
}

/** A column's height in lower diameters, by order. */
const DIAMETERS: Record<Order, number> = { tuscan: 7, doric: 7.5, ionic: 9, corinthian: 10 }
/** An entablature's height as a share of its column's. */
export const ENTABLATURE = 0.24
/** A pediment's slope: its height a ninth of its width (Vitruvius 3.5.12). */
const PEDIMENT = 2 / 9
/** A step: its rise and its tread, metres. */
const RISE_M = 0.3
const TREAD_M = 0.36
/** The tread of a flight whose steps are counted, metres: they are lower, and so shallower. */
const COUNTED_TREAD_M = 0.3
/** How far past square, radians, a half-column runs into its pier: enough for its narrowest. */
const ENGAGED_IN = 0.25

/** What stands in and on a temple's front gable (`Temple.sculpture`). */
export type Sculpture =
  | 'shields'
  | 'jupiter'
  | 'amazons'
  | 'angles'
  | 'star'
  | 'tuscan'
  | 'mars'
  | 'concordia'
  | 'bells'

/** What a roof is covered with. Catulus' Capitol had gilded bronze tiles (Pliny, NH 33.57). */
export type Covering = 'tile' | 'gilt'

/** Colours of the parts that are not the building's stone. */
export const PART = {
  door: new THREE.Color('#5E4C3C'),
  /** The panels of a door's leaves, standing out of it. */
  panel: new THREE.Color('#7D6650'),
  dark: new THREE.Color('#6F6252'),
  gilt: new THREE.Color('#C8A45C'),
  /** Statues of white marble, and of painted terracotta. */
  statue: new THREE.Color('#F4F0E6'),
  terracotta: new THREE.Color('#B98560'),
  bronze: new THREE.Color('#7E6A4E'),
  /** A bronze portrait shield, and the silver of its portrait (Pliny, NH 35.4). */
  shield: new THREE.Color('#B58A4B'),
  silver: new THREE.Color('#D3CFC4'),
  water: new THREE.Color('#6F93A0'),
  garden: new THREE.Color('#8C9460'),
  earth: new THREE.Color('#A9976F'),
  timber: new THREE.Color('#9C7F62'),
  basalt: new THREE.Color('#8F8C86'),
  tufa: new THREE.Color('#CDB88E'),
  tufaGrey: new THREE.Color('#B7AB94'),
  brick: new THREE.Color('#B98A6C'),
  wood: new THREE.Color('#A48462'),
  scaffold: new THREE.Color('#A08868'),
}
for (const c of [PART.tufa, PART.tufaGrey]) BARE_TUFA.add(c)

/**
 * A monument's own axes: `u` across it, to the right as one faces its front; `v`
 * along it, towards its front; `z` up from its ground. The front faces `bearing`,
 * radians clockwise from north. Everything is built in these and handed to the
 * builder in plane metres.
 */
export class Frame {
  readonly f: Pt
  readonly r: Pt
  readonly b: Builder
  readonly cx: number
  readonly cy: number
  readonly bearing: number
  readonly base: number
  /** How far below its ground a monument's foundations and podium run, metres: further on a slope. */
  deep = 6
  constructor(b: Builder, cx: number, cy: number, bearing: number, base: number) {
    this.b = b
    this.cx = cx
    this.cy = cy
    this.bearing = bearing
    this.base = base
    this.f = [Math.sin(bearing), Math.cos(bearing)]
    this.r = [Math.cos(bearing), -Math.sin(bearing)]
  }

  /** A frame inside this one: centred at (u, v), its front turned `turn` radians clockwise. */
  sub(u: number, v: number, turn = 0, dz = 0) {
    const [x, y] = this.p(u, v)
    const F = new Frame(this.b, x, y, this.bearing + turn, this.base + dz)
    F.deep = this.deep + dz
    return F
  }

  /** A point of the plane in this frame: (u, v). */
  local(x: number, y: number): Pt {
    const [dx, dy] = [x - this.cx, y - this.cy]
    return [dx * this.r[0] + dy * this.r[1], dx * this.f[0] + dy * this.f[1]]
  }

  p(u: number, v: number): Pt {
    return [
      this.cx + this.r[0] * u + this.f[0] * v,
      this.cy + this.r[1] * u + this.f[1] * v,
    ]
  }

  /** A point for the builder: plane metres and height, then the surface's own coordinates. */
  q(u: number, v: number, z: number, ...s: number[]) {
    const [x, y] = this.p(u, v)
    return [x, y, z, ...s]
  }

  /** A triangle, in one colour or one at each corner. */
  tri(
    a: number[],
    b: number[],
    c: number[],
    col: THREE.Color | THREE.Color[],
    normals?: number[][],
  ) {
    this.b.tri(
      this.q(a[0], a[1], a[2], ...a.slice(3)),
      this.q(b[0], b[1], b[2], ...b.slice(3)),
      this.q(c[0], c[1], c[2], ...c.slice(3)),
      this.base,
      col,
      normals,
    )
  }

  quad(a: number[], b: number[], c: number[], d: number[], col: THREE.Color) {
    this.tri(a, b, c, col)
    this.tri(a, c, d, col)
  }

  /** A quad whose points carry surface coordinates (u, v, z, s1, s2, s3). */
  skinQuad(a: number[], b: number[], c: number[], d: number[], col: THREE.Color) {
    const w = (p: number[]) => this.q(p[0], p[1], p[2], ...p.slice(3))
    this.b.tri(w(a), w(b), w(c), this.base, col)
    this.b.tri(w(a), w(c), w(d), this.base, col)
  }

  /** A box between u0–u1, v0–v1 and z0–z1; its top in `top`, and its underside if `under`. */
  box(
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    z0: number,
    z1: number,
    col: THREE.Color,
    top: THREE.Color | null = col,
    under = false,
  ) {
    const c: [number, number][] = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ]
    for (let i = 0; i < 4; i++) {
      const [a, d] = [c[i], c[(i + 1) % 4]]
      this.quad([a[0], a[1], z0], [d[0], d[1], z0], [d[0], d[1], z1], [a[0], a[1], z1], col)
    }
    if (top) this.quad([u0, v0, z1], [u1, v0, z1], [u1, v1, z1], [u0, v1, z1], top)
    if (under) this.quad([u0, v0, z0], [u0, v1, z0], [u1, v1, z0], [u1, v0, z0], col)
  }

  /** A box centred at (u, v), `w` across and `d` along, turned `turn` radians clockwise. */
  obox(
    u: number,
    v: number,
    turn: number,
    w: number,
    d: number,
    z0: number,
    z1: number,
    col: THREE.Color,
    top: THREE.Color | null = col,
  ) {
    this.sub(u, v, turn).box(-w / 2, w / 2, -d / 2, d / 2, z0, z1, col, top)
  }

  /**
   * A court's floor at z over u0–u1 × v0–v1, in slabs whose rows run along v (`SKIN.paving`);
   * or a square's, laid `onEarth`, which goes down with the terrain (`IN_FIELD`).
   */
  paved(
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    z: number,
    col: THREE.Color,
    onEarth = false,
  ) {
    const look = this.b.look
    this.b.look = SKIN.paving * 10 + (onEarth ? IN_FIELD : 0)
    this.skinQuad(
      [u0, v0, z, u0, v0, 0],
      [u1, v0, z, u1, v0, 0],
      [u1, v1, z, u1, v1, 0],
      [u0, v1, z, u0, v1, 0],
      col,
    )
    this.b.look = look
  }

  /**
   * An upright drum or frustum of `sides`, radius r0 at z0 to r1 at z1, capped; shaded
   * `round`, and a round one with `flutes` all round it.
   */
  drum(
    u: number,
    v: number,
    r0: number,
    r1: number,
    z0: number,
    z1: number,
    sides: number,
    col: THREE.Color,
    cap: THREE.Color | null = col,
    a0 = 0,
    a1 = Math.PI * 2,
    round = false,
    flutes = 0,
  ) {
    const whole = a1 - a0 >= Math.PI * 2 - 1e-6
    const at = (k: number, r: number, z: number) => {
      const a = a0 + ((a1 - a0) * k) / sides
      const p = [u + Math.cos(a) * r, v + Math.sin(a) * r, z]
      // How many flutes round, and metres up a shaft how long (`SKIN.carved`).
      if (flutes) p.push((a / (Math.PI * 2)) * flutes, z - z0, z1 - z0)
      return p
    }
    // The way it faces at an edge, if its sides are shaded as one rounded surface.
    const out = (k: number) => {
      const a = a0 + ((a1 - a0) * k) / sides
      const [x, y] = [Math.cos(a), Math.sin(a)]
      const lean = (r0 - r1) / (z1 - z0)
      const l = Math.hypot(1, lean)
      return [
        (this.r[0] * x + this.f[0] * y) / l,
        (this.r[1] * x + this.f[1] * y) / l,
        lean / l,
      ]
    }
    for (let k = 0; k < sides; k++)
      if (round) {
        const [p, q, m, n] = [
          at(k, r0, z0),
          at(k + 1, r0, z0),
          at(k + 1, r1, z1),
          at(k, r1, z1),
        ]
        const [g, h] = [out(k), out(k + 1)]
        this.tri(p, q, m, col, [g, h, h])
        this.tri(p, m, n, col, [g, h, g])
      } else
        this.quad(at(k, r0, z0), at(k + 1, r0, z0), at(k + 1, r1, z1), at(k, r1, z1), col)
    if (cap)
      for (let k = 0; k < sides; k++)
        this.tri([u, v, z1], at(k, r1, z1), at(k + 1, r1, z1), cap)
    if (!whole && cap) {
      // The flat faces of a part-drum.
      this.quad([u, v, z0], at(0, r0, z0), at(0, r1, z1), [u, v, z1], col)
      this.quad([u, v, z0], at(sides, r0, z0), at(sides, r1, z1), [u, v, z1], col)
    }
  }

  /** A ring wall between radii r0 and r1 (inner, outer), z0 to z1, from angle a0 to a1. */
  ring(
    u: number,
    v: number,
    r0: number,
    r1: number,
    z0: number,
    z1: number,
    sides: number,
    col: THREE.Color,
    top: THREE.Color = col,
    a0 = 0,
    a1 = Math.PI * 2,
  ) {
    const at = (k: number, r: number, z: number) => {
      const a = a0 + ((a1 - a0) * k) / sides
      return [u + Math.cos(a) * r, v + Math.sin(a) * r, z]
    }
    for (let k = 0; k < sides; k++) {
      this.quad(at(k, r1, z0), at(k + 1, r1, z0), at(k + 1, r1, z1), at(k, r1, z1), col)
      this.quad(at(k, r0, z0), at(k + 1, r0, z0), at(k + 1, r0, z1), at(k, r0, z1), col)
      this.quad(at(k, r0, z1), at(k + 1, r0, z1), at(k + 1, r1, z1), at(k, r1, z1), top)
    }
    if (a1 - a0 < Math.PI * 2 - 1e-6)
      for (const k of [0, sides])
        this.quad(at(k, r0, z0), at(k, r1, z0), at(k, r1, z1), at(k, r0, z1), col)
  }

  /** A polygon in this frame (u, v), extruded from z0 to z1. */
  prism(
    ring: Pt[],
    z0: number,
    z1: number,
    col: THREE.Color,
    top: THREE.Color | null = col,
  ) {
    const r =
      ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
        ? ring
        : [...ring, ring[0]]
    for (let i = 0; i + 1 < r.length; i++)
      this.quad(
        [r[i][0], r[i][1], z0],
        [r[i + 1][0], r[i + 1][1], z0],
        [r[i + 1][0], r[i + 1][1], z1],
        [r[i][0], r[i][1], z1],
        col,
      )
    if (!top) return
    const pts = r.slice(0, -1).map(([x, y]) => new THREE.Vector2(x, y))
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(pts, []))
      this.tri(
        [pts[i].x, pts[i].y, z1],
        [pts[j].x, pts[j].y, z1],
        [pts[k].x, pts[k].y, z1],
        top,
      )
  }

  /**
   * A flight of `n` steps filling u0–u1 × v0–v1 from z0 to z1, rising away from its
   * foot on the side `foot` (+v: the foot is at v1, the steps climb towards v0). `n` is
   * worked out from the height where it is not given.
   */
  steps(
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    z0: number,
    z1: number,
    foot: '+v' | '-v' | '+u' | '-u',
    col: THREE.Color,
    n = Math.max(1, Math.round((z1 - z0) / RISE_M)),
  ) {
    for (let k = 0; k < n; k++) {
      const t = (k + 1) / n
      const z = z0 + (z1 - z0) * t
      // Each step a block from the back of the flight to its own nosing.
      if (foot === '+v')
        this.box(u0, u1, v0, v1 - (v1 - v0) * (k / n), z - (z1 - z0) / n, z, col)
      else if (foot === '-v')
        this.box(u0, u1, v0 + (v1 - v0) * (k / n), v1, z - (z1 - z0) / n, z, col)
      else if (foot === '+u')
        this.box(u0, u1 - (u1 - u0) * (k / n), v0, v1, z - (z1 - z0) / n, z, col)
      else this.box(u0 + (u1 - u0) * (k / n), u1, v0, v1, z - (z1 - z0) / n, z, col)
    }
    // Under the steps, down to the ground.
    this.box(u0, u1, v0, v1, z0 - 4, z0 + 0.01, col, null)
  }

  /** How deep a flight rising `h` is. */
  static flight(h: number) {
    return Math.max(1, Math.round(h / RISE_M)) * TREAD_M
  }

  /**
   * A column of `order`, `d` in lower diameter, standing on z0 and `h` high overall:
   * a base (none for the Doric and Tuscan's plain one), a tapering shaft and its
   * capital, of Vitruvius' proportions (capitals.ts) — an echinus and abacus for the
   * Tuscan and Doric, the scrolls for the Ionic, the bell of leaves for the Corinthian. An `engaged` one is a
   * half-column on a wall behind it (+v), whose buried side is not drawn.
   */
  column(
    u: number,
    v: number,
    d: number,
    z0: number,
    h: number,
    order: Order,
    col: THREE.Color,
    engaged = false,
    /** Its capital's stuff, where that is not its shaft's: bronze. */
    crown = col,
  ) {
    const r = d / 2
    // Engaged, the arc of it that stands out of the wall, its edges just inside.
    const sides = engaged ? 6 : 10
    const [a0, a1] = engaged
      ? [Math.PI - ENGAGED_IN, Math.PI * 2 + ENGAGED_IN]
      : [0, Math.PI * 2]
    const baseH = order === 'doric' ? 0 : r * 0.9
    const cap = CAPITAL[order]
    const top = z0 + h
    const s0 = z0 + baseH
    // The foot of the bell, or of the moulding under the abacus: the necking is the
    // shaft's own.
    const under = top - d * cap.abacus
    const s1 =
      order === 'tuscan' || order === 'doric' ? under - (d * cap.h) / 3 : top - d * cap.h
    const round = (r0: number, r1: number, a: number, b: number, c = col) =>
      this.drum(u, v, r0, r1, a, b, sides, c, null, a0, a1, true)
    if (baseH > 0) {
      this.box(
        u - r * 1.3,
        u + r * 1.3,
        v - r * 1.3,
        v + r * 1.3,
        z0,
        z0 + baseH * 0.45,
        col,
      )
      round(r * 1.18, r * 1.05, z0 + baseH * 0.45, s0)
    }
    // The shaft, tapering to five-sixths at the top (Vitruvius 3.3.12).
    if (this.b.fluted && order !== 'tuscan') {
      // Twenty flutes for the Doric, twenty-four for the others (4.3.9, 3.5.14).
      const n =
        typeof this.b.fluted === 'number' ? this.b.fluted : order === 'doric' ? 20 : 24
      const look = this.b.look
      this.b.look = SKIN.carved * 10 + (order === 'doric' ? CARVED.edged : CARVED.flutes)
      this.drum(u, v, r, r * 0.84, s0, s1, sides, col, null, a0, a1, true, n)
      this.b.look = look
    } else round(r, r * 0.84, s0, s1)
    // The capital's plain form; its carving is laid over it close in (capitals.ts).
    const half = d * cap.half
    if (order === 'corinthian') {
      round(d * 0.42, d * 0.45, s1, under, crown)
      const ring = hollowAbacus(half).map(([x, y]): Pt => [u + x, v + y])
      this.prism(ring, under, top, crown)
      const mid = [u, v, under]
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length]
        this.tri(mid, [p[0], p[1], under], [q[0], q[1], under], crown)
      })
    } else {
      if (order === 'ionic') {
        const [ex, ez] = CAPITAL.ionic.eye
        const R = d * CAPITAL.ionic.scroll * 0.88
        const [v0, v1] = [v - half + d * 0.09, v + half - d * 0.09]
        round(d * 0.42, d * 0.48, s1, under, crown)
        for (const s of [-1, 1]) {
          // The scrolls, a six-sided bolster from front to back.
          const at = (k: number, vv: number) => {
            const g = (k / 6) * Math.PI * 2
            return [u + s * d * ex + Math.cos(g) * R, vv, top - d * ez + Math.sin(g) * R]
          }
          for (let k = 0; k < 6; k++)
            this.quad(at(k, v0), at(k + 1, v0), at(k + 1, v1), at(k, v1), crown)
          for (const vv of [v0, v1])
            for (const k of [1, 2, 3, 4])
              this.tri(at(0, vv), at(k, vv), at(k + 1, vv), crown)
        }
      } else round(d * 0.42, half * 0.94, s1, under, crown)
      this.box(u - half, u + half, v - half, v + half, under, top, crown, crown, true)
    }
    this.b.capital(
      order,
      this.p(u, v),
      this.q(u, v, top)[2],
      this.base,
      [this.r[0] * d, this.r[1] * d],
      crown,
    )
  }

  /** A column's lower diameter for its height and order. */
  static diameter(h: number, order: Order) {
    return h / DIAMETERS[order]
  }

  /**
   * An entablature over the rectangle u0–u1 × v0–v1 from z: architrave, frieze and a
   * cornice standing out `over` beyond them. Returns the height of its top. `open`,
   * it is only its ring of blocks, not yet closed over by a roof (works.ts). With
   * `carve` it is dressed as its order's (Vitruvius 3.5.10–11, 4.3.4–6): three bands and
   * a row of dentils for the Ionic and Corinthian, pegs and triglyphs for the Doric.
   */
  entablature(
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    z: number,
    h: number,
    col: THREE.Color,
    over = h * 0.35,
    open = false,
    carve?: Carving,
  ) {
    const [a, f] = [h * 0.4, h * 0.33]
    const top = open ? null : col
    if (carve && carve.order !== 'tuscan') {
      const doric = carve.order === 'doric'
      const faces = (o: number, z0: number, z1: number, kind: number) =>
        this.carved(
          [u0 + o, u1 - o, v0 + o, v1 - o],
          z0,
          z1,
          col,
          kind,
          doric ? carve : null,
        )
      if (carve.plain) {
        this.box(u0, u1, v0, v1, z, z + a - 0.08, col, null)
        this.box(
          u0 - 0.06,
          u1 + 0.06,
          v0 - 0.06,
          v1 + 0.06,
          z + a - 0.08,
          z + a,
          col,
          col,
          true,
        )
        this.box(u0 + 0.04, u1 - 0.04, v0 + 0.04, v1 - 0.04, z + a, z + a + f, col, null)
      } else {
        faces(0, z, z + a, doric ? CARVED.pegs : CARVED.bands)
        faces(0.04, z + a, z + a + f, doric ? CARVED.triglyphs : CARVED.dentils)
      }
      // The bed under the cornice, and the cornice hung out over it.
      const [b, c] = [z + a + f, over * 0.4]
      this.box(u0 - c, u1 + c, v0 - c, v1 + c, b, b + h * 0.09, col, null, true)
      this.box(
        u0 - over,
        u1 + over,
        v0 - over,
        v1 + over,
        b + h * 0.09,
        z + h,
        col,
        top,
        true,
      )
      return z + h
    }
    this.box(u0, u1, v0, v1, z, z + a, col, top)
    this.box(u0 + 0.04, u1 - 0.04, v0 + 0.04, v1 - 0.04, z + a, z + a + f, col, top)
    this.box(u0 - over, u1 + over, v0 - over, v1 + over, z + a + f, z + h, col, top, true)
    return z + h
  }

  /**
   * The entablature over a ring of columns, from radius r0 out to the architrave's face
   * at r1: its courses are those of a straight one of the Ionic or Corinthian, three
   * bands, a row of dentils and the cornice, which stands out `over` beyond them; plain
   * for the Tuscan.
   */
  roundEntablature(
    r0: number,
    r1: number,
    z: number,
    h: number,
    over: number,
    sides: number,
    order: Order,
    col: THREE.Color,
  ) {
    const point = (k: number, r: number) => {
      const a = (k / sides) * Math.PI * 2
      return [Math.cos(a) * r, Math.sin(a) * r]
    }
    const face = (r: number, from: number, to: number, kind: number | null) => {
      const look = this.b.look
      if (kind !== null) this.b.look = SKIN.carved * 10 + kind
      const [side, H] = [2 * r * Math.sin(Math.PI / sides), to - from]
      for (let k = 0; k < sides; k++) {
        const [p, q] = [point(k, r), point(k + 1, r)]
        const [a, b] = [k * side, (k + 1) * side]
        if (kind === null)
          this.quad([...p, from], [...q, from], [...q, to], [...p, to], col)
        else
          this.skinQuad(
            [...p, from, a, 0, H],
            [...q, from, b, 0, H],
            [...q, to, b, H, H],
            [...p, to, a, H, H],
            col,
          )
      }
      this.b.look = look
    }
    /** What is seen from below between two radii. */
    const under = (a: number, b: number, at: number) => {
      for (let k = 0; k < sides; k++)
        this.quad(
          [...point(k + 1, a), at],
          [...point(k + 1, b), at],
          [...point(k, b), at],
          [...point(k, a), at],
          col,
        )
    }
    const carved = order === 'ionic' || order === 'corinthian'
    const [a, f] = [z + h * 0.4, z + h * 0.73]
    const bed = f + h * 0.09
    under(r0, r1, z)
    face(r1, z, a, carved ? CARVED.bands : null)
    face(r1 - 0.04, a, f, carved ? CARVED.dentils : null)
    under(r1 - 0.04, r1 + over * 0.4, f)
    face(r1 + over * 0.4, f, bed, null)
    under(r1 + over * 0.4, r1 + over, bed)
    face(r1 + over, bed, z + h, null)
    this.ring(0, 0, r0, r1 + over, z + h - 0.01, z + h, sides, col)
  }

  /**
   * The four upright faces of an entablature's course, carved as `kind` (`CARVED`): along
   * in metres, or in triglyphs from the first column's where `by` spaces them.
   */
  private carved(
    [u0, u1, v0, v1]: [number, number, number, number],
    z0: number,
    z1: number,
    col: THREE.Color,
    kind: number,
    by: Carving | null,
  ) {
    const look = this.b.look
    this.b.look = SKIN.carved * 10 + kind
    const h = z1 - z0
    const at = (x: number, from: [number, number] | undefined) =>
      by && from ? (x - from[0]) / (from[1] / 2) : x
    for (const v of [v0, v1]) {
      const [a, b] = [at(u0, by?.u), at(u1, by?.u)]
      this.skinQuad(
        [u0, v, z0, a, 0, h],
        [u1, v, z0, b, 0, h],
        [u1, v, z1, b, h, h],
        [u0, v, z1, a, h, h],
        col,
      )
    }
    for (const u of [u0, u1]) {
      const [a, b] = [at(v0, by?.v), at(v1, by?.v)]
      this.skinQuad(
        [u, v0, z0, a, 0, h],
        [u, v1, z0, b, 0, h],
        [u, v1, z1, b, h, h],
        [u, v0, z1, a, h, h],
        col,
      )
    }
    this.b.look = look
  }

  /**
   * A temple's door in a wall's face at `v`, `w` wide and `h` high from z: its frame and
   * the cornice over it (Vitruvius 4.6), and two shut leaves with their panels.
   */
  door(u: number, v: number, w: number, z: number, h: number, frame: THREE.Color) {
    const j = Math.max(0.22, w * 0.14)
    for (const s of [-1, 1]) {
      const [a, b] = [u + (s * w) / 2, u + s * (w / 2 + j)]
      this.box(Math.min(a, b), Math.max(a, b), v - 0.1, v + 0.14, z, z + h, frame)
    }
    this.box(
      u - w / 2 - j * 1.15,
      u + w / 2 + j * 1.15,
      v - 0.1,
      v + 0.16,
      z + h,
      z + h + j,
      frame,
    )
    this.box(
      u - w / 2 - j * 1.9,
      u + w / 2 + j * 1.9,
      v - 0.1,
      v + 0.5,
      z + h + j,
      z + h + j * 1.8,
      frame,
      frame,
      true,
    )
    const face = (
      a: number,
      b: number,
      z0: number,
      z1: number,
      out: number,
      c: THREE.Color,
    ) =>
      this.quad([a, v + out, z0], [b, v + out, z0], [b, v + out, z1], [a, v + out, z1], c)
    face(u - w / 2, u + w / 2, z, z + h, 0.03, PART.door)
    const leaf = w / 2
    const m = leaf * 0.16
    for (const s of [-1, 0])
      for (const [a, b] of [
        [0.05, 0.42],
        [0.47, 0.6],
        [0.65, 0.95],
      ])
        face(
          u + s * leaf + m,
          u + (s + 1) * leaf - m,
          z + h * a,
          z + h * b,
          0.06,
          PART.panel,
        )
    // Where the leaves meet.
    face(u - 0.03, u + 0.03, z, z + h, 0.07, PART.dark)
  }

  /**
   * The two slopes of a gabled roof with a square opening astride its ridge, `o` to each
   * side of its middle: whole at its ends, cut short beside the opening, whose sides go
   * down into the dark of the room.
   */
  private openRoof(
    P: (a: number, c: number, z: number, ...s: number[]) => number[],
    r: {
      a0: number
      a1: number
      am: number
      c0: number
      c1: number
      cm: number
      z: number
      rise: number
      run: number
      o: number
    },
    tiles: THREE.Color,
  ) {
    const { am, cm, z, run, o } = r
    const half = cm - r.c0
    const lip = z + r.rise * (1 - o / half)
    const [ridge, floor] = [z + r.rise, z - 0.2]
    for (const s of [-1, 1]) {
      const c = cm + s * half
      for (const [p, q, top, down, at] of [
        [r.a0, am - o, ridge, 0, cm],
        [am - o, am + o, lip, (run * o) / half, cm + s * o],
        [am + o, r.a1, ridge, 0, cm],
      ]) {
        const [f, g] = s < 0 ? [p, q] : [q, p]
        this.skinQuad(
          P(f, c, z, f - r.a0, run, run),
          P(g, c, z, g - r.a0, run, run),
          P(g, at, top, g - r.a0, down, run),
          P(f, at, top, f - r.a0, down, run),
          tiles,
        )
      }
    }
    const look = this.b.look
    this.b.look = SKIN.none
    for (const s of [-1, 1]) {
      this.quad(
        P(am - o, cm + s * o, floor),
        P(am + o, cm + s * o, floor),
        P(am + o, cm + s * o, lip),
        P(am - o, cm + s * o, lip),
        PART.dark,
      )
      const a = am + s * o
      this.quad(
        P(a, cm - o, floor),
        P(a, cm + o, floor),
        P(a, cm + o, lip),
        P(a, cm - o, lip),
        PART.dark,
      )
      this.tri(P(a, cm - o, lip), P(a, cm + o, lip), P(a, cm, ridge), PART.dark)
    }
    this.quad(
      P(am - o, cm - o, floor),
      P(am + o, cm - o, floor),
      P(am + o, cm + o, floor),
      P(am - o, cm + o, floor),
      PART.dark,
    )
    this.b.look = look
  }

  /**
   * A roof of tiles over u0–u1 × v0–v1 from its eaves at z, its ridge along `along`,
   * rising `pitch` in each metre. With `gable` its ends are pediments, the tympanum in
   * that colour set back behind a raking cornice; without, it is hipped.
   */
  roof(
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    z: number,
    opts: {
      along?: 'u' | 'v'
      pitch?: number
      tiles: THREE.Color
      /** The wall within the gable, where it is not the gable's own colour. */
      tympanum?: THREE.Color
      gable?: THREE.Color | null
      covering?: Covering
      seed?: number
      /** Whether blocks for ornaments stand on its gables: a temple's, unless it says not. */
      acroteria?: boolean
      /** An opening in a gabled roof, square, astride its middle: half its side, metres. */
      opening?: number
    },
  ) {
    const along = opts.along ?? (v1 - v0 >= u1 - u0 ? 'v' : 'u')
    const pitch = opts.pitch ?? PEDIMENT
    // Work in (a, c): a along the ridge, c across it.
    const [a0, a1, c0, c1] = along === 'v' ? [v0, v1, u0, u1] : [u0, u1, v0, v1]
    const P = (a: number, c: number, zz: number, ...s: number[]) =>
      along === 'v' ? [c, a, zz, ...s] : [a, c, zz, ...s]
    const half = (c1 - c0) / 2
    const rise = half * pitch
    const cm = (c0 + c1) / 2
    const hip = !opts.gable
    const e = hip ? Math.min(half, (a1 - a0) / 2) : 0
    const gilt = opts.covering === 'gilt'
    // Each roof's clay its own shade, as it was fired and has weathered.
    const own = (((this.cx * 0.37 + this.cy * 0.61) % 1) + 1) % 1
    const tiles = gilt
      ? PART.gilt
      : opts.tiles.clone().offsetHSL((own - 0.5) * 0.012, 0, (own - 0.5) * 0.05)
    const run = Math.hypot(half, rise)
    const len = a1 - a0
    const b = this.b
    const look = b.look
    b.look = SKIN.roof * 10 + (opts.seed ?? 0.5) * 0.9
    // The two slopes, tiled: along the eave `across`, from the ridge `down`.
    const o = hip ? 0 : (opts.opening ?? 0)
    const am = (a0 + a1) / 2
    if (o) this.openRoof(P, { a0, a1, am, c0, c1, cm, z, rise, run, o }, tiles)
    else {
      this.skinQuad(
        P(a0, c0, z, 0, run, run),
        P(a1, c0, z, len, run, run),
        P(a1 - e, cm, z + rise, len, 0, run),
        P(a0 + e, cm, z + rise, 0, 0, run),
        tiles,
      )
      this.skinQuad(
        P(a1, c1, z, len, run, run),
        P(a0, c1, z, 0, run, run),
        P(a0 + e, cm, z + rise, 0, 0, run),
        P(a1 - e, cm, z + rise, len, 0, run),
        tiles,
      )
    }
    // The ridge tiles, standing up along the top.
    if (len > 2 * e + 0.5) {
      b.look = SKIN.none
      const cap = tiles.clone().multiplyScalar(0.94)
      const [lo, hi] = [z + rise - 0.12, z + rise + 0.16]
      for (const [ra, rb] of o
        ? [
            [a0, am - o],
            [am + o, a1],
          ]
        : [[a0 + e, a1 - e]]) {
        for (const s of [-1, 1])
          this.quad(
            P(ra, cm + s * 0.3, lo),
            P(rb, cm + s * 0.3, lo),
            P(rb, cm + s * 0.1, hi),
            P(ra, cm + s * 0.1, hi),
            cap,
          )
        this.quad(
          P(ra, cm - 0.1, hi),
          P(rb, cm - 0.1, hi),
          P(rb, cm + 0.1, hi),
          P(ra, cm + 0.1, hi),
          cap,
        )
      }
      b.look = SKIN.roof * 10 + (opts.seed ?? 0.5) * 0.9
    }
    if (hip) {
      this.skinQuad(
        P(a0, c1, z, 0, run, run),
        P(a0, c0, z, half * 2, run, run),
        P(a0 + e, cm, z + rise, half, 0, run),
        P(a0 + e, cm, z + rise, half, 0, run),
        tiles,
      )
      this.skinQuad(
        P(a1, c0, z, 0, run, run),
        P(a1, c1, z, half * 2, run, run),
        P(a1 - e, cm, z + rise, half, 0, run),
        P(a1 - e, cm, z + rise, half, 0, run),
        tiles,
      )
      b.look = look
      return z + rise
    }
    b.look = look
    const g = opts.gable!
    // The pediments: the tympanum a little behind the raking cornice, which is the
    // roof's own edge thickened.
    for (const [a, inward] of [
      [a0, 1],
      [a1, -1],
    ] as const) {
      const t = a + inward * 0.35
      this.tri(
        P(t, c0 + 0.3, z),
        P(t, c1 - 0.3, z),
        P(t, cm, z + rise - 0.25),
        opts.tympanum ?? g,
      )
      // The raking cornice: a band under each slope's end.
      for (const [cc, cz] of [
        [c0, c0 + 0.001],
        [c1, c1 - 0.001],
      ]) {
        void cz
        this.quad(
          P(a, cc, z - 0.35),
          P(a, cm, z + rise - 0.35),
          P(a, cm, z + rise),
          P(a, cc, z),
          g,
        )
        // Its upturned edge, which the tiles stop against.
        const [k, up] = [a + inward * 0.4, 0.26]
        this.quad(
          P(a, cc, z),
          P(a, cm, z + rise),
          P(a, cm, z + rise + up),
          P(a, cc, z + up),
          g,
        )
        this.quad(
          P(k, cc, z),
          P(k, cm, z + rise),
          P(k, cm, z + rise + up),
          P(k, cc, z + up),
          g,
        )
        this.quad(
          P(a, cc, z + up),
          P(a, cm, z + rise + up),
          P(k, cm, z + rise + up),
          P(k, cc, z + up),
          g,
        )
        this.quad(P(a, cc, z), P(k, cc, z), P(k, cc, z + up), P(a, cc, z + up), g)
      }
    }
    // Acroteria: a block at the apex of each pediment and at its corners.
    for (const a of opts.acroteria === false ? [] : [a0 + 0.3, a1 - 0.3]) {
      const [x, y] = along === 'v' ? [cm, a] : [a, cm]
      this.box(x - 0.35, x + 0.35, y - 0.35, y + 0.35, z + rise - 0.1, z + rise + 0.9, g)
    }
    return z + rise
  }

  /**
   * A straight arcade from (u0, v) to (u1, v), its face towards -v, `depth` deep:
   * storeys of arches between piers, each pier with a half-column of the storey's
   * order on its face and an entablature over each storey. `open` storeys are
   * arches; closed ones are blind (a wall with the half-columns). Behind the arches
   * a vaulted gallery, its back wall in the dark of the building. While it is being
   * built (works.ts), `rising` dates each storey — `i` its index, from z to top — and,
   * with `centering`, the timber centering under its arches. `trim` is the stone of
   * its entablatures, where it differs from its walls'. Without `back`, what stands
   * behind it is the caller's to draw.
   */
  arcade(
    u0: number,
    u1: number,
    v: number,
    depth: number,
    z0: number,
    storeys: Storey[],
    bay: number,
    col: THREE.Color,
    inner: THREE.Color = PART.dark,
    rising?: (i: number, z: number, top: number, centering: boolean) => void,
    bay0 = 0,
    trim = col,
    back = true,
    corners = false,
  ) {
    const len = u1 - u0
    // Where another arcade meets it at its ends (`corners`), its piers there are only as
    // deep as they are wide, so that each looks through the other's arches.
    const deepAt = (u: number, pier: number) =>
      corners && Math.min(u - u0, u1 - u) < depth + 0.1 ? Math.min(pier, depth) : depth
    const n = Math.max(1, Math.round(len / bay))
    const B = len / n
    let z = z0
    for (const [i, s] of storeys.entries()) {
      rising?.(i, z, z + s.h, false)
      if (s.lintel) {
        // A colonnade: columns at each bay, the back wall behind, an entablature over.
        const ent = Math.min(1.4, s.h * 0.14)
        const d = Math.min(B * 0.3, Frame.diameter(s.h - ent, s.order ?? 'tuscan'))
        for (let k = 0; k <= n; k++)
          this.column(u0 + k * B, v + d * 0.7, d, z, s.h - ent, s.order ?? 'tuscan', col)
        if (back)
          this.box(u0, u1, v + depth - 0.6, v + depth, z, z + s.h - ent, inner, null)
        this.entablature(
          u0 - d * 0.6,
          u1 + d * 0.6,
          v,
          v + depth,
          z + s.h - ent,
          ent,
          trim,
          0.25,
        )
        z += s.h
        continue
      }
      const pier = s.pier ?? Math.min(B * 0.36, 2.6)
      const ent = s.order ? Math.min(1.6, s.h * 0.13) : 0.4
      const top = z + s.h
      const archTop = s.arch ? z + s.arch : top - ent - 0.35
      const span = B - pier
      const spring = Math.max(z + 0.8, archTop - span / 2)
      for (let k = 0; k < n; k++) {
        const ua = u0 + k * B
        // The pier between this bay and the last, and at the ends.
        const [da, db] = [s.deep ?? deepAt(ua, pier), s.deep ?? deepAt(u1, pier)]
        this.box(ua - pier / 2, ua + pier / 2, v, v + da, z, top - ent, col)
        if (k === n - 1)
          this.box(u1 - pier / 2, u1 + pier / 2, v, v + db, z, top - ent, col)
        const sa = ua + pier / 2
        const sb = ua + B - pier / 2
        if (s.open) {
          this.arch(
            sa,
            sb,
            v,
            s.deep ?? depth,
            spring,
            archTop,
            top - ent,
            col,
            inner,
            !back || !!s.deep,
          )
          // Centering under a third of the arches, a different third on each storey:
          // the sets moved along the arcade from bay to bay (works.ts `centering`).
          if (rising && (bay0 + k + i) % 3 === 0) {
            rising(i, z, top, true)
            centering(this, sa, sb, v, depth, spring, archTop)
            rising(i, z, top, false)
          }
          // The back wall and the gallery's vault behind the arches.
          if (back)
            this.quad(
              [sa, v + depth, z],
              [sb, v + depth, z],
              [sb, v + depth, top - ent],
              [sa, v + depth, top - ent],
              inner,
            )
        } else {
          this.box(sa, sb, v + 0.25, v + depth, z, top - ent, col)
          // A blind arch or a window in the wall.
          this.quad(
            [sa + span * 0.3, v + 0.24, spring - 0.6],
            [sb - span * 0.3, v + 0.24, spring - 0.6],
            [sb - span * 0.3, v + 0.24, spring + span * 0.25],
            [sa + span * 0.3, v + 0.24, spring + span * 0.25],
            inner,
          )
        }
      }
      // Half-columns on the piers' faces.
      if (s.order) {
        const d = Math.min(pier * 0.7, Frame.diameter(s.h - ent, s.order) * 1.1)
        for (let k = 0; k <= n; k++)
          this.column(u0 + k * B, v - d * 0.1, d, z, s.h - ent, s.order, col, true)
      }
      this.entablature(
        u0 - pier / 2,
        u1 + pier / 2,
        v - 0.1,
        v + depth,
        top - ent,
        ent,
        trim,
        0.25,
      )
      // The ceiling of the walk behind piers no deeper than `deep`.
      if (s.deep && s.open && !back)
        this.quad(
          [u0, v, top - ent],
          [u1, v, top - ent],
          [u1, v + depth, top - ent],
          [u0, v + depth, top - ent],
          inner,
        )
      z = top
    }
    return z
  }

  /**
   * One arch from sa to sb (along u) in a wall from v to v + depth: its spandrel up to
   * `top`, springing at `spring` to its crown at `crown`, and its soffit in `inner`.
   * Not `through`, a wall stands against its back, and that face is not drawn.
   */
  arch(
    sa: number,
    sb: number,
    v: number,
    depth: number,
    spring: number,
    crown: number,
    top: number,
    col: THREE.Color,
    inner: THREE.Color,
    through = true,
  ) {
    const N = 8
    const r = (sb - sa) / 2
    const rise = crown - spring
    const um = (sa + sb) / 2
    const pts = Array.from({ length: N + 1 }, (_, k) => {
      const a = Math.PI * (1 - k / N)
      return [um + Math.cos(a) * r, spring + Math.sin(a) * rise] as Pt
    })
    for (const vv of through ? [v, v + depth] : [v])
      for (let k = 0; k < N; k++) {
        const [p, q] = [pts[k], pts[k + 1]]
        this.quad([p[0], vv, p[1]], [q[0], vv, q[1]], [q[0], vv, top], [p[0], vv, top], col)
      }
    for (let k = 0; k < N; k++) {
      const [p, q] = [pts[k], pts[k + 1]]
      this.quad(
        [p[0], v, p[1]],
        [q[0], v, q[1]],
        [q[0], v + depth, q[1]],
        [p[0], v + depth, p[1]],
        inner,
      )
    }
  }

  /**
   * An arcade round an arc of radius `r` about (u, v), from angle a0 to a1 (radians,
   * from +u towards +v), its face outwards: one bay a chord, `depth` deep inwards.
   */
  arcadeArc(
    u: number,
    v: number,
    r: number,
    a0: number,
    a1: number,
    depth: number,
    z0: number,
    storeys: Storey[],
    bay: number,
    col: THREE.Color,
    rising?: (i: number, z: number, top: number, centering: boolean) => void,
  ) {
    const n = Math.max(2, Math.round((Math.abs(a1 - a0) * r) / bay))
    for (let k = 0; k < n; k++) {
      const [p, q] = [a0 + ((a1 - a0) * k) / n, a0 + ((a1 - a0) * (k + 1)) / n]
      const m = (p + q) / 2
      const chord = 2 * r * Math.sin(Math.abs(q - p) / 2)
      const d = r * Math.cos(Math.abs(q - p) / 2)
      // A bay's own frame: its front faces the centre, so its face is outwards.
      const S = this.sub(
        u + Math.cos(m) * d,
        v + Math.sin(m) * d,
        Math.atan2(-Math.cos(m), -Math.sin(m)),
      )
      S.arcade(
        -chord / 2 - 0.05,
        chord / 2 + 0.05,
        0,
        depth,
        z0,
        storeys,
        chord,
        col,
        undefined,
        rising,
        k,
      )
    }
  }

  /**
   * Seating that rises in a sector of a ring about (u, v), from radius r0 at z0 to r1
   * at z1, between angles a0 and a1: rows of stone seats in bands, divided by
   * gangways (`bands`) and by radial stairs (`stairs` of them), which are darker.
   */
  cavea(
    u: number,
    v: number,
    r0: number,
    r1: number,
    z0: number,
    z1: number,
    a0: number,
    a1: number,
    col: THREE.Color,
    opts: { rows?: number; stairs?: number; bands?: number } = {},
  ) {
    const rows = opts.rows ?? Math.max(4, Math.round((r1 - r0) / 1.6))
    const sides = Math.max(8, Math.round(((a1 - a0) * r1) / 6))
    const stairs = opts.stairs ?? Math.max(2, Math.round(sides / 3))
    const bands = opts.bands ?? 2
    const at = (a: number, r: number, z: number) => [
      u + Math.cos(a) * r,
      v + Math.sin(a) * r,
      z,
    ]
    const lighter = col.clone().multiplyScalar(1.04)
    const shade = col.clone().multiplyScalar(0.8)
    for (let j = 0; j < rows; j++) {
      const t0 = j / rows
      const t1 = (j + 1) / rows
      const ra = r0 + (r1 - r0) * t0
      const rb = r0 + (r1 - r0) * t1
      const za = z0 + (z1 - z0) * t0
      const zb = z0 + (z1 - z0) * t1
      // A gangway every so many rows: a wider, level tread.
      const walk = bands > 0 && j > 0 && j % Math.round(rows / (bands + 1)) === 0
      for (let k = 0; k < sides; k++) {
        const [p, q] = [a0 + ((a1 - a0) * k) / sides, a0 + ((a1 - a0) * (k + 1)) / sides]
        // The riser and the seat.
        this.quad(at(p, ra, za), at(q, ra, za), at(q, ra, zb), at(p, ra, zb), shade)
        this.quad(
          at(p, ra, zb),
          at(q, ra, zb),
          at(q, rb, zb),
          at(p, rb, zb),
          walk ? lighter : col,
        )
      }
    }
    // Radial stairs: darker strips up the seating, a little proud of it.
    for (let s = 1; s < stairs; s++) {
      const a = a0 + ((a1 - a0) * s) / stairs
      const w = 0.7 / ((r0 + r1) / 2)
      for (let j = 0; j < rows; j++) {
        const t1 = (j + 1) / rows
        const rb = r0 + (r1 - r0) * t1
        const ra = r0 + (r1 - r0) * (j / rows)
        const zb = z0 + (z1 - z0) * t1 + 0.05
        this.quad(
          at(a - w, ra, zb),
          at(a + w, ra, zb),
          at(a + w, rb, zb),
          at(a - w, rb, zb),
          shade,
        )
      }
    }
    // The fill under the seating, down to the ground.
    for (let k = 0; k < sides; k++) {
      const [p, q] = [a0 + ((a1 - a0) * k) / sides, a0 + ((a1 - a0) * (k + 1)) / sides]
      this.quad(at(p, r1, z0 - 4), at(q, r1, z0 - 4), at(q, r1, z1), at(p, r1, z1), shade)
    }
  }

  /** A tree at (u, v): a holm oak, a cypress or an umbrella pine (the builder's). */
  tree(u: number, v: number, r: number, kind: 'oak' | 'cypress' | 'pine' | 'plane', z = 0) {
    const [x, y] = this.p(u, v)
    // On a terrace it is as high over the ground as the terrace is.
    const of = kind === 'cypress' ? TREE.cypress : kind === 'pine' ? TREE.pine : TREE.oak
    this.b.tree(of, x, y, r, this.base, this.q(u, v, z)[2])
  }
}

/** How an entablature is dressed: its order, and where its first column stands and how far apart they are, across and along. */
export interface Carving {
  order: Order
  /** Its frieze left uncarved, and no pegs under it. */
  plain?: boolean
  u: [number, number]
  v: [number, number]
}

/** A flight up to a front platform from its side (`stairs: 'corners'`): how far it runs in, and how wide. */
const CORNER_FLIGHT = [3.4, 3.1]

/** How high a temple's door is, as a share of its columns. */
const DOOR_H = 0.7

// --- the building types --------------------------------------------------------------------

/**
 * A temple as the designs describe it (pipeline designs.ts `TempleDesign`), `w` across
 * its podium and `l` along it, its front at +l/2.
 */
export interface Temple {
  plan: 'peripteral' | 'sine-postico' | 'prostyle' | 'pseudoperipteral' | 'in-antis'
  /**
   * Columns across the front, and down each flank, counting the corners: all that stand
   * there, so where there are none behind (sine postico) the last is a bay short of the back.
   */
  front: number
  flank?: number
  /** Rows of columns in the porch, counting the front; default 2 (prostyle) or 1. */
  porch?: number
  /**
   * How far apart its porch's rows stand, and the inner one from the cella, metres, where
   * that is known; otherwise as far as its front columns.
   */
  porchGap?: number
  /** How far in from its podium's edge its columns' lines stand, and the front line from its steps, where known. */
  margin?: number
  brow?: number
  /** How wide the front's middle bay is, centre to centre, where it is wider than the rest. */
  middle?: number
  /** Whether the porch's inner rows are full rows (an Italic temple's deep porch), not only at the sides. */
  fullPorch?: boolean
  order: Order
  column: number
  /** A second ring of columns within the first, all round the cella. */
  dipteral?: boolean
  /** Its columns' lower diameter, where it is known; otherwise by their height and order. */
  diameter?: number
  /**
   * Whether its columns are fluted: they are unless known to be plain; the Tuscan's never.
   * A number is how many flutes they are known to have.
   */
  fluted?: boolean | number
  podium: number
  /**
   * Steps on all four sides, this high in all, standing out round its footprint: under
   * its podium, or with a `podium` of 0 all it stands on (a Greek temple's).
   */
  crepis?: number
  /**
   * front: a flight across the front; lateral: flights either side of a front platform;
   * corners: flights in from the sides at the platform's two front corners; none.
   */
  stairs: 'front' | 'lateral' | 'corners' | 'none'
  /**
   * Its cella on the lines of its columns, as Roman temples with a ring were laid out:
   * its side walls behind the second columns of the front and running on past its door
   * as antae, and between them and the front this many rows of a column each side,
   * leaving the way to the door open. Its back wall runs right across where no columns
   * stand behind it.
   */
  inner?: number
  /** How far a prostyle temple's side walls run on past its door towards the porch, metres. */
  antae?: number
  /** How far its front flight runs out, metres, where that is known. */
  flight?: number
  /** How many steps its front flight has, where that is known, counting any now `buried`. */
  steps?: number
  /**
   * A block standing in the middle of its flight, across, and how high; and how many steps
   * go up from its top.
   */
  block?: [number, number, number?]
  /** The colour of its podium's facing and steps, where it is known to differ from what stands on it. */
  baseColour?: string
  /** Its columns carry wooden beams, not blocks of stone (Vitruvius 3.3.5, of the widest spacing). */
  beams?: boolean
  /** Flat pilasters along its side walls, and a band carved with garlands over them (Bibulus's tomb). */
  pilasters?: number
  /** Its frieze left plain, where the order's would be carved. */
  plainFrieze?: boolean
  /** Its entablature's height, metres, where it is known. */
  entablature?: number
  /** With no stairs at its front, a flight up to its floor from the ground on its left: across from its edge, and wide. */
  sideFlight?: [number, number]
  /** A small free-standing column before it: across, along from its front, and high. */
  pillar?: [number, number, number]
  /** How much of the front the flight takes (the Temple of Saturn's was a third). */
  stairWidth?: number
  /** The depth of the platform before the porch (a speakers' tribunal), metres, and its height. */
  platform?: number
  platformH?: number
  /** A round niche in the platform's front (the altar of the Divus Julius). */
  niche?: number
  cellae?: number
  /** The cella's own width across, where it is not the columns' (a transverse cella). */
  cellaWidth?: number
  /** Its cella's depth, metres, from its back wall to its door's, where that is known. */
  cellaDepth?: number
  apse?: boolean
  /** Windows in a crosswise cella's front, one each side of the porch: how wide, how high. */
  windows?: [number, number]
  covering?: Covering
  /** A chariot group on the apex of the pediment (the Capitol's). */
  quadriga?: boolean
  /**
   * What stood in and on its pediment: gilt `shields` on the tympanum; or `jupiter`
   * enthroned between two figures lying down, armed men standing up the slopes, a pair
   * of horses at each corner, and ornaments hung between the four middle columns (the
   * Capitol's, on the denarii of Petillius); the battle of the Greeks and the `amazons`
   * in marble (Sosius's temple of Apollo); marble statues at its `angles` (the Palatine
   * Apollo's); `mars` between gods and Rome's founder, with a Victory at each corner (the
   * Avenger's); a gilt `star` (the deified Julius's); or `tuscan` figures of terracotta
   * standing on its peak and corners (Ceres').
   */
  sculpture?: Sculpture
  /** A precinct wall round it, across and along, metres. */
  precinct?: [number, number]
  /** A grove round it, across and along: trees inside its precinct. */
  grove?: [number, number]
  /** A terrace it stands on, across and along, its height, and its centre from the temple's. */
  terrace?: [number, number, number, number, number]
  /**
   * How wide its porch's columns spread, where narrower than its podium. Before a cella
   * wider than that (`cellaWidth`) and of a known depth, the podium narrows with the porch
   * and each has a roof of its own, the cella's across.
   */
  porchWidth?: number
  /** An altar before its steps, this far in front of the podium, metres. */
  altar?: number
  /**
   * An altar known by its own size: across, along and high, `at` metres before the
   * foot of its steps (as they first were, for one whose foot is `buried`), and the low
   * platform it stands on, across and along.
   */
  ara?: { at: number; size: [number, number, number]; platform?: [number, number] }
  /**
   * How much of its podium lies under ground raised since it was built, metres: the
   * podium stays where it stood, and its flight loses its lowest steps.
   */
  buried?: number
  /** No half-columns along the back of a pseudoperipteral cella, only down its sides. */
  plainBack?: boolean
  /** Inside a peripteral ring, a cella on the line of a second ring, as half-columns on its walls. */
  engaged?: boolean
  /** A court in front of it, across and along, framed by porticoes (Apollo's on the Palatine). */
  forecourt?: {
    w: number
    l: number
    h: number
    order: Order
    colour?: string
    /** How wide a gateway opens through the middle of its front, metres. */
    gate?: number
    /** Whether it is built out on a slope, on retaining walls (`quadriporticus`). */
    raised?: boolean
    /** The colour of its back wall, where that is not the temple's stone. */
    wall?: string
  }
  /**
   * While it is being built (works.ts): which flank its crane stands on (default the
   * right), and whether there is room for a yard before its front (default yes).
   */
  works?: { crane?: 'left' | 'right'; yard?: boolean }
}

export function temple(
  F: Frame,
  t: Temple,
  w: number,
  l: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  const deep = -F.deep
  // While it is being built, each part goes up in its own years (works.ts).
  const W = F.b.works
  const S = TEMPLE_WORKS
  const stage = (
    share: [number, number],
    rise: [number, number] | null = null,
    end?: number,
  ) => W?.stage(F.b, share, rise, end)
  // Rebuilt, what survived stands from the first year (works.ts `kept`).
  W?.follow(TEMPLE_WORKS)
  const kept = (share: [number, number]) => !!W?.survived(share)
  stage(S.ground)
  if (t.terrace) {
    const [tw, tl, th, du, dv] = t.terrace
    F.box(du - tw / 2, du + tw / 2, dv - tl / 2, dv + tl / 2, deep, th, C.tufa)
    F = F.sub(0, 0, 0, th)
  }
  const ground = t.baseColour ? new THREE.Color(t.baseColour) : face
  if (t.crepis) {
    const n = Math.max(2, Math.round(t.crepis / 0.25))
    for (let k = 0; k < n; k++) {
      const o = (n - k) * TREAD_M
      const z = (t.crepis * (k + 1)) / n
      F.box(
        -w / 2 - o,
        w / 2 + o,
        -l / 2 - o,
        l / 2 + o,
        k ? z - t.crepis / n : deep,
        z,
        ground,
      )
    }
    F = F.sub(0, 0, 0, t.crepis)
  }
  const P = t.podium
  const H = t.column
  const D = Math.min(t.diameter ?? Frame.diameter(H, t.order), w / (t.front * 1.9))
  const margin = t.margin ?? D * 0.85
  const back = -l / 2
  // The stairs take the front of the footprint, cut into the podium between its cheeks.
  const plat = t.platform ?? 0
  const ph = Math.min(P, t.platformH ?? P)
  // Its steps, all of them and those over the ground, and how far those run out.
  const tall = P + (t.buried ?? 0)
  const shown = t.steps ? Math.round((t.steps * P) / tall) : undefined
  const flight = (h: number, n?: number) => (n ? n * COUNTED_TREAD_M : Frame.flight(h))
  const stairD =
    t.stairs === 'front' ? (t.flight ?? Math.min(l * 0.3, flight(P, shown))) : 0
  const lost = t.buried && stairD ? flight(tall, t.steps) - stairD : 0
  const front = l / 2 - lost
  const podFront = front - stairD
  // The podium: a plinth, the die and a crowning moulding. Going up, it is its core,
  // poured in lifts with a bed at every course; faced, moulded and stepped at the end.
  const face0 = face
  // Where the podium narrows to its porch, before a cella set crosswise.
  const across =
    t.cellaDepth && t.porchWidth && (t.cellaWidth ?? 0) > t.porchWidth
      ? back + 0.6 + t.cellaDepth
      : null
  const wf = across === null ? w : t.porchWidth!
  let core = false
  const podium = (v0: number, v1: number, h: number, flush: boolean, wide = w) => {
    if (h <= 0) return
    const m = wide / 2
    if (core) {
      F.box(-m, m, v0, v1, deep, h, SITE_COLOURS.core)
      stage(S.base, [0, P], S.base[1])
      beds(F, -m, m, v0, v1, 0, h, SITE_COLOURS.core)
      stage(S.base, [0, P], S.facing[0])
      return
    }
    // A plinth and its moulding, the die, and a crown that steps out to the floor.
    const course = (out: number, z0: number, z1: number) =>
      F.box(-m - out, m + out, v0 - out, v1 + (flush ? 0 : out), z0, z1, face)
    course(0.26, deep, 0.42)
    course(0.13, 0.42, 0.62)
    course(0, 0.62, h - 0.5)
    course(0.13, h - 0.5, h - 0.32)
    course(0.27, h - 0.32, h)
  }
  for (const pass of W && !kept(S.base) ? ['core', 'faced'] : ['faced']) {
    core = pass === 'core'
    face = core ? SITE_COLOURS.core : ground
    if (core) stage(S.base, [0, P], S.facing[0])
    else stage(kept(S.base) ? S.base : S.facing)
    if (plat && ph < P) {
      // A lower platform before the temple, and a flight up from it to the porch.
      podium(back, front - plat, P, true)
      const run = Math.min(plat * 0.6, Frame.flight(P - ph))
      if (t.stairs === 'corners') {
        // The platform between its corners, and a flight in each, up from the side.
        const [out, deepC] = CORNER_FLIGHT
        podium(front - plat, front - deepC, ph, true)
        F.box(-w / 2 + out, w / 2 - out, front - deepC, front, deep, ph, face)
        for (const s of [-1, 1] as const)
          F.steps(
            s < 0 ? -w / 2 : w / 2 - out,
            s < 0 ? -w / 2 + out : w / 2,
            front - deepC,
            front,
            0,
            ph,
            s < 0 ? '-u' : '+u',
            face,
          )
      } else podium(front - plat, front, ph, false)
      const wide = w * (t.stairs === 'corners' ? 0.38 : 0.3)
      F.steps(-wide, wide, front - plat, front - plat + run, ph, P, '+v', face)
    } else if (across === null) podium(back, podFront, P, stairD > 0)
    else {
      podium(back, across, P, false)
      podium(across, podFront, P, stairD > 0, wf)
    }
    if (t.niche && !core) {
      // A dark half-round in the platform's face, where the altar stood.
      F.drum(
        0,
        front + 0.05,
        t.niche,
        t.niche,
        0.6,
        ph - 0.5,
        10,
        PART.dark,
        face,
        Math.PI,
        Math.PI * 2,
      )
    }
    if (t.stairs === 'front') {
      const sw = (wf * (t.stairWidth ?? 1)) / 2
      const cheek = Math.min(1.6, wf * 0.07)
      F.box(-wf / 2, -sw + cheek, podFront, front, deep, P - 0.45, face)
      F.box(sw - cheek, wf / 2, podFront, front, deep, P - 0.45, face)
      if (t.block) {
        // Two flights, either side of a block that stands a little out before them.
        const [bw, bh, over] = t.block
        F.steps(-sw + cheek, -bw / 2, podFront, front, 0, P, '+v', face, shown)
        F.steps(bw / 2, sw - cheek, podFront, front, 0, P, '+v', face, shown)
        const top = shown && over ? (stairD * over) / shown : Frame.flight(P - bh)
        F.steps(-bw / 2, bw / 2, podFront, podFront + top, bh, P, '+v', face, over)
        F.box(-bw / 2, bw / 2, podFront, front + 0.3, deep, bh, face)
        F.box(-bw / 2 - 0.14, bw / 2 + 0.14, front - 0.4, front + 0.44, deep, 0.32, face)
        F.box(-bw / 2 - 0.1, bw / 2 + 0.1, front - 0.4, front + 0.4, bh - 0.2, bh, face)
      } else F.steps(-sw + cheek, sw - cheek, podFront, front, 0, P, '+v', face, shown)
    } else if (t.stairs === 'lateral') {
      // Flights up either side of the front platform, climbing towards the back.
      const sw = Math.min(3.5, Math.max(2, plat * 0.4))
      const run = Math.min(plat || 6, Frame.flight(ph))
      for (const s of [-1, 1]) {
        const u0 = s < 0 ? -w / 2 - sw : w / 2
        F.steps(u0, u0 + sw, front - run, front, 0, ph, '+v', face)
      }
    }
  }
  face = face0
  if (t.sideFlight && t.stairs === 'none') {
    const [at, wide] = t.sideFlight
    const v1 = podFront - at
    stage(kept(S.base) ? S.base : S.facing)
    F.steps(-w / 2 - Frame.flight(P), -w / 2, v1 - wide, v1, 0, P, '-u', face)
  }
  // The columns.
  const colFront = front - stairD - plat - (t.brow ?? margin)
  const iw = (t.porchWidth ?? w) - 2 * margin
  const nF = t.front
  // Between antae, a bay beyond the columns at each end too.
  const antis = t.plan === 'in-antis'
  const s = iw / (antis ? nF + 1 : nF - 1)
  // Its bays, the middle one as wide as is known and the rest sharing what is left.
  const bay = t.middle ? (iw - t.middle) / (nF - 2) : s
  const us = Array.from({ length: nF }, (_, i) =>
    t.middle
      ? i < nF / 2
        ? -iw / 2 + bay * i
        : iw / 2 - bay * (nF - 1 - i)
      : -iw / 2 + s * (antis ? i + 1 : i),
  )
  const cols: Pt[] = us.map((u) => [u, colFront])
  const peripteral = t.plan === 'peripteral' || t.plan === 'sine-postico'
  const rows = t.porch ?? (peripteral || antis ? 1 : 2)
  // Before a cella whose depth is known, the porch's rows share what that leaves.
  const known = t.cellaDepth ? back + 0.3 + t.cellaDepth : null
  const gap =
    t.porchGap ??
    (known !== null && !peripteral && rows > 1
      ? (colFront - D * 0.9 - known) / (rows - 1)
      : s)
  for (let j = 1; j < rows; j++) {
    const vv = colFront - gap * j
    if (t.fullPorch)
      for (const u of us.slice(peripteral ? 1 : 0, peripteral ? -1 : undefined))
        cols.push([u, vv])
    else if (!peripteral) cols.push([us[0], vv], [us[nF - 1], vv])
  }
  if (t.inner)
    for (let j = 1; j <= t.inner; j++)
      for (const u of [us[1], us[nF - 2]]) cols.push([u, colFront - s * j])
  let cellaFront: number
  let colBack = back + margin
  if (peripteral) {
    // None behind, the last stands a bay short of the back, whose line is counted here.
    const nL = t.flank
      ? t.flank + (t.plan === 'sine-postico' ? 1 : 0)
      : Math.round((colFront - colBack) / s) + 1
    const sl = (colFront - colBack) / (nL - 1)
    for (let j = 1; j < nL; j++) {
      const vv = colFront - sl * j
      if (t.plan === 'sine-postico' && j === nL - 1) break
      cols.push([us[0], vv], [us[nF - 1], vv])
    }
    if (t.plan === 'peripteral') for (const u of us.slice(1, -1)) cols.push([u, colBack])
    if (t.dipteral) {
      for (let j = 1; j < nL - 1; j++)
        for (const u of [us[1], us[nF - 2]]) cols.push([u, colFront - sl * j])
      for (const j of [1, nL - 2])
        for (const u of us.slice(2, -2)) cols.push([u, colFront - sl * j])
    }
    // The pronaos: a third of the colonnade's length, or two bays, or the porch's rows.
    cellaFront =
      colFront - Math.max(2 * sl, (colFront - colBack) * 0.3, s * (rows - 1) + D * 1.2)
    if (t.dipteral) cellaFront = colFront - sl * 3
    if (t.plan === 'sine-postico') colBack = back
    if (t.engaged) cellaFront = colFront - sl * rows + D * 0.5
  } else {
    cellaFront = t.porchGap ? colFront - gap * rows : colFront - s * (rows - 1) - D * 0.9
    cellaFront -= t.antae ?? 0
    if (antis) cellaFront = colFront - s
    colBack = back
  }
  F.b.fluted = t.fluted ?? true
  cols.forEach(([u, v], i) => {
    if (W) {
      // Raised drum by drum, some ahead of others; a bed on each drum laid.
      const behind = P - lag(i) * H * 0.4
      if (!kept(S.walls)) {
        stage(S.walls, [behind, P + H], S.walls[1])
        for (let z = behind + COURSE; z < P + H - D; z += COURSE)
          if (z > P + D * 0.45)
            disc(F, u, v, (D / 2) * (1 - 0.16 * ((z - P) / H)), z, 10, face)
      }
      stage(S.walls, [behind, P + H])
    }
    F.column(u, v, D, P, H, t.order, face)
  })
  // The cella, its walls in line with the outer columns (or inside the peristyle),
  // with a dark doorway in its front.
  const peri = t.plan === 'peripteral'
  // On its columns' lines, its door one bay behind its antae.
  const antae = t.inner ? colFront - s * (t.inner + 1) : 0
  if (t.inner) cellaFront = antae - s
  if (known !== null) cellaFront = peri ? known + colBack - back + s * 0.55 : known
  // Its walls on the very lines of its columns, half of each standing out of them.
  const onLines = t.plan === 'pseudoperipteral' && t.margin !== undefined
  const cw =
    t.cellaWidth ??
    (t.engaged || t.inner
      ? iw - s * 2
      : peri
        ? iw - s * (t.dipteral ? 3.1 : 1.1)
        : t.plan === 'sine-postico'
          ? iw - s * 0.9
          : onLines
            ? iw
            : iw + D)
  const cb =
    t.engaged || (t.inner && peri)
      ? colBack + s
      : peri
        ? colBack + s * (t.dipteral ? 1.55 : 0.55)
        : onLines
          ? back + margin
          : back + 0.3
  const cellae = t.cellae ?? 1
  const doors = Array.from({ length: cellae }, (_, k) => {
    const du = cw / cellae
    return [-cw / 2 + du * (k + 0.5), Math.min(du * 0.35, H * DOOR_H * 0.48)]
  })
  if (W && !kept(S.walls)) cellaWalls(F, W, [-cw / 2, cw / 2, cb, cellaFront], P, H, doors)
  const cellaDone = kept(S.walls) ? S.walls : S.facing
  stage(cellaDone)
  F.box(-cw / 2, cw / 2, cb, cellaFront, P, P + H, shade)
  // With no columns behind, its back wall runs on to the columns' lines and closes them.
  if (t.plan === 'sine-postico' && !t.inner && !t.engaged)
    for (const e of [-1, 1]) {
      const [a, b] = [(e * cw) / 2, e * (iw / 2 + D * 0.42)]
      F.box(Math.min(a, b), Math.max(a, b), cb, cb + D * 0.7, P, P + H, shade)
    }
  /** Its side walls run on from its front to v = `end`, each closed by a pillar with a foot and a cap. */
  const wings = (end: number) => {
    for (const e of [-1, 1]) {
      const [a, b] = [e * (cw / 2 - 0.75), (e * cw) / 2]
      F.box(Math.min(a, b), Math.max(a, b), cellaFront, end, P, P + H, shade)
      // The anta, a pillar at its end with a foot and a cap.
      const [m, half] = [e * (cw / 2 - 0.375), D * 0.46]
      F.box(m - half, m + half, end - half, end + half, P, P + H, face)
      for (const [z0, z1] of [
        [P, P + D * 0.4],
        [P + H - D * 0.35, P + H],
      ])
        F.box(
          m - half - 0.1,
          m + half + 0.1,
          end - half - 0.1,
          end + half + 0.1,
          z0,
          z1,
          face,
        )
    }
  }
  if (t.antae) wings(cellaFront + t.antae)
  if (antis) wings(colFront)
  if (t.pilasters) pilasters(F, t.pilasters, cw / 2, cb, colFront, D, P, H, face)
  if (t.inner) {
    wings(antae)
    if (!peri) {
      F.box(-iw / 2 - D / 2, iw / 2 + D / 2, cb, cb + 0.8, P, P + H, shade)
      for (const u of [us[0], us[nF - 1]])
        F.box(u - D / 2, u + D / 2, cb, cb + D * 1.1, P, P + H, face)
    }
  }
  if (t.plan === 'pseudoperipteral') {
    stage(S.walls, [P, P + H])
    // Half-columns engaged in the cella's walls.
    const nL = Math.max(3, Math.round((cellaFront - cb) / gap) + 1)
    for (let j = onLines ? 0 : 1; j < nL; j++) {
      const vv = cellaFront - ((cellaFront - cb) * j) / (nL - 1)
      F.column(-cw / 2, vv, D, P, H, t.order, face)
      F.column(cw / 2, vv, D, P, H, t.order, face)
    }
    if (!t.plainBack)
      for (const u of us.slice(1, -1)) F.column(u, cb, D, P, H, t.order, face)
  }
  if (t.engaged) {
    stage(S.walls, [P, P + H])
    const n = Math.max(2, Math.round((cellaFront - cb) / s))
    for (const [S1, len, bays] of [
      [F.sub(cw / 2, (cb + cellaFront) / 2, -Math.PI / 2), cellaFront - cb, n],
      [F.sub(-cw / 2, (cb + cellaFront) / 2, Math.PI / 2), cellaFront - cb, n],
      [F.sub(0, cb, 0), cw, nF - 3],
    ] as [Frame, number, number][])
      for (let k = 0; k <= bays; k++)
        S1.column(-len / 2 + (len * k) / bays, 0, D * 0.9, P, H, t.order, face, true)
  }
  F.b.fluted = false
  stage(S.walls, [P, P + H])
  // Standing out past the back of the podium, it goes down to the ground.
  if (t.apse)
    F.drum(0, cb, cw * 0.28, cw * 0.28, deep, P + H, 12, shade, shade, Math.PI, Math.PI * 2)
  stage(cellaDone)
  for (const [uc, dw] of doors) {
    F.door(uc, cellaFront, dw, P, H * DOOR_H, face)
  }
  if (t.windows && across !== null) {
    const [ww, wh] = t.windows
    const z0 = P + H * 0.3
    for (const e of [-1, 1]) {
      const u = (e * (iw / 2 + D + cw / 2)) / 2
      const pane = (r: number, v: number, col: THREE.Color) =>
        F.quad(
          [u - ww / 2 - r, v, z0 - r],
          [u + ww / 2 + r, v, z0 - r],
          [u + ww / 2 + r, v, z0 + wh + r],
          [u - ww / 2 - r, v, z0 + wh + r],
          col,
        )
      pane(0.45, cellaFront + 0.04, face)
      pane(0, cellaFront + 0.08, PART.dark)
      for (let k = 1; k < 4; k++) {
        const x = u - ww / 2 + (ww * k) / 4
        F.box(x - 0.06, x + 0.06, cellaFront, cellaFront + 0.14, z0, z0 + wh, PART.bronze)
      }
    }
  }
  // Entablature round the columns, and the roof.
  const ext = D * 0.65
  const [eu, ef] = [
    across === null ? Math.max(iw / 2 + ext, cw / 2 + 0.3) : iw / 2 + ext,
    colFront + ext,
  ]
  const eb = peri ? colBack - ext : onLines ? cb - ext : cb
  const E = t.entablature ?? Math.max(1, H * ENTABLATURE)
  if (W && !kept(S.upper)) {
    // Set block by block, open over the cella until the roof closes it.
    stage(S.upper, [P + H, P + H + E], S.roof[0])
    F.entablature(-eu, eu, eb, ef, P + H, E, face, E * 0.35, true)
    if (across !== null)
      F.entablature(
        -cw / 2 - 0.3,
        cw / 2 + 0.3,
        cb - 0.3,
        cellaFront + 0.3,
        P + H,
        E,
        face,
        E * 0.35,
        true,
      )
    stage(S.roof)
  }
  // Its triglyphs stand over the columns and halfway between them.
  const deepBays = Math.max(1, Math.round((colFront - eb) / s))
  const upper = t.beams ? C.timber : face
  const z = F.entablature(-eu, eu, eb, ef, P + H, E, upper, E * 0.35, false, {
    order: t.order,
    plain: t.plainFrieze,
    u: [us[0], s],
    v: [
      colFront,
      peripteral
        ? (colFront - colBack) /
          Math.max(
            1,
            cols.filter(([u]) => u === us[0]).length - (t.plan === 'peripteral' ? 1 : 0),
          )
        : (colFront - eb) / deepBays,
    ],
  })
  // The tiles laid from the eaves up, over the timbers.
  stage(S.roof, [z, z + (eu + 0.45) * PEDIMENT + 1])
  // A cella set crosswise has its own roof, its ridge across and as high as the porch's,
  // which runs back into it.
  let rb = eb - 0.45
  if (across !== null) {
    const [a, b, c] = [cw / 2 + 0.3, cb - 0.3, cellaFront + 0.3]
    F.entablature(-a, a, b, c, P + H, E, face, E * 0.35, false, {
      order: t.order,
      plain: true,
      u: [us[0], s],
      v: [colFront, s],
    })
    const half = (c - b) / 2 + 0.45
    F.roof(-a - 0.45, a + 0.45, b - 0.45, c + 0.45, z, {
      along: 'u',
      pitch: Math.max(PEDIMENT, ((eu + 0.45) * PEDIMENT + 0.1) / half),
      tiles: C.roofTemple,
      gable: face,
      covering: t.covering,
    })
    rb = (b + c) / 2
  }
  const apex = F.roof(-eu - 0.45, eu + 0.45, rb, ef + 0.45, z, {
    along: 'v',
    tiles: C.roofTemple,
    gable: face,
    // In the shadow of its cornice, so that marble figures stand out from marble.
    tympanum: t.sculpture === 'amazons' ? face.clone().multiplyScalar(0.55) : undefined,
    covering: t.covering,
  })
  if (W && !kept(S.roof)) {
    stage(S.roof, null, S.finish[0])
    rafters(F, -eu - 0.45, eu + 0.45, eb - 0.45, ef + 0.45, z, apex)
  }
  stage(S.finish)
  if (t.quadriga) {
    // A chariot of four on the front apex, on a block over the ridge.
    const q = t.sculpture === 'jupiter' || t.sculpture === 'shields' ? 2.1 : 1.5
    const k = q / 1.5
    F.box(-1.7 * k, 1.7 * k, ef - 4 * k, ef - 0.1, apex - 1.2 * k, apex + 0.15, face)
    quadriga(F.sub(0, ef - 2.1 * k), apex + 0.15, q, PART.bronze)
  }
  if (t.sculpture)
    pediment(F, t.sculpture, {
      eu,
      ef,
      z,
      apex,
      us,
      colFront,
      D,
      top: P + H,
      H,
      face,
      wing: across === null ? undefined : [cw / 2, cellaFront],
      stair: [wf / 2 - 0.9, (podFront + front) / 2, P - 0.45],
    })
  stage(S.facing)
  if (t.pillar) {
    pillar(F, t.pillar, front)
  }
  if (t.altar) {
    const aw = Math.min(8, w * 0.3)
    const v = front + t.altar
    F.box(-aw / 2 - 0.3, aw / 2 + 0.3, v - 1.8, v + 1.8, deep, 0.4, face)
    F.box(-aw / 2, aw / 2, v - 1.5, v + 1.5, 0.4, 1.5, face)
    F.box(-aw / 2 - 0.15, aw / 2 + 0.15, v - 1.65, v + 1.65, 1.3, 1.6, face)
  }
  if (t.ara) {
    const { at, size, platform } = t.ara
    const v = l / 2 + at
    if (platform) {
      const [pw, pl] = platform
      F.box(-pw / 2, pw / 2, v - pl / 2, v + pl / 2, deep, 0.3, C.tufa)
    }
    stoneAltar(F, 0, v, platform ? 0.3 : 0.1, size)
  }
  if (t.forecourt) {
    // Porticoes round a court before the temple, open towards it.
    const fc = t.forecourt
    stage(S.walls, [0, fc.h + 3])
    const Fc = F.sub(0, front + fc.l / 2, 0)
    const colour = fc.colour ? new THREE.Color(fc.colour) : face
    quadriporticus(Fc, fc.w, fc.l, {
      depth: 5,
      h: fc.h,
      order: fc.order,
      face: colour,
      shade: fc.wall ? new THREE.Color(fc.wall) : shade,
      court: C.travertine,
      sides: [true, true, false, true],
      gate: fc.gate,
      raised: fc.raised,
      seed: 0.52,
    })
  }
  if (t.precinct) {
    stage(S.base, [0, 3.2])
    precinctWall(F, t.precinct, Math.min(6, w * 0.5))
  }
  if (t.grove) {
    // Planted last.
    stage(S.facing)
    grove(F, t.grove, w, back)
  }
  if (W)
    templeSite(
      F,
      {
        w,
        l,
        podium: P,
        top: z,
        cella: [-cw / 2, cw / 2, cb, cellaFront],
        column: D,
        face,
        crane: t.works?.crane === 'left' ? -1 : 1,
        yard: t.works?.yard,
      },
      W,
    )
}

/**
 * Flat pilasters `n` to a side along a tomb's flanks, `half` out from its middle, from v0 to
 * v1, and in the frieze over them garlands hung between ox skulls, a rosette over each.
 */
function pilasters(
  F: Frame,
  n: number,
  half: number,
  v0: number,
  v1: number,
  D: number,
  P: number,
  H: number,
  face: THREE.Color,
) {
  const [wide, len] = [D * 0.95, v1 - v0]
  const E = Math.max(1, H * ENTABLATURE)
  const dim = face.clone().multiplyScalar(0.86)
  for (const e of [-1, 1]) {
    // In a frame that looks out from the wall, along it across.
    const S = F.sub(e * half, (v0 + v1) / 2, (e * Math.PI) / 2)
    const at = (k: number) => (-len + wide) / 2 + ((len - wide) * k) / (n - 1)
    for (let k = 0; k < n; k++) {
      const u = at(k)
      S.box(u - wide / 2, u + wide / 2, -0.1, 0.1, P, P + H, face)
      S.box(u - wide / 2 - 0.07, u + wide / 2 + 0.07, -0.1, 0.17, P, P + 0.2, face)
      S.box(u - wide / 2 - 0.07, u + wide / 2 + 0.07, -0.1, 0.17, P + H - 0.2, P + H, face)
    }
    // The frieze's face, as `entablature` sets it over the wall.
    const [z, v] = [P + H + E * 0.4, 0.3]
    const f = E * 0.33
    const m = (n - 1) * 2
    const lap = (k: number) => -len / 2 + (len * k) / m
    for (let k = 0; k <= m; k++) {
      const u = lap(k)
      S.box(u - 0.07, u + 0.07, v, v + 0.05, z + f * 0.5, z + f * 0.92, dim)
      S.box(u - 0.035, u + 0.035, v, v + 0.05, z + f * 0.3, z + f * 0.5, dim)
      if (k === m) break
      const [a, b, N] = [u + 0.07, lap(k + 1) - 0.07, 6]
      const p = (i: number) => [
        a + ((b - a) * i) / N,
        v + 0.02,
        z + f * (0.8 - 0.5 * Math.sin((Math.PI * i) / N)),
      ]
      for (let i = 0; i < N; i++) beam(S, p(i), p(i + 1), 0.07, dim)
      const c = (a + b) / 2
      S.box(c - 0.05, c + 0.05, v, v + 0.05, z + f * 0.66, z + f * 0.92, dim)
    }
  }
}

/** A column standing by itself: across, how far out from a temple's `front`, and how high. */
export function pillar(F: Frame, [u, out, h]: [number, number, number], front: number) {
  const v = front + out
  F.drum(u, v, 1.1, 1.1, -F.deep, 0.3, 16, C.travertine)
  F.drum(u, v, 0.8, 0.8, 0.3, 0.6, 16, C.travertine)
  F.column(u, v, h / 7, 0.6, h, 'tuscan', C.travertine)
}

/** A precinct's wall of tufa, across and along, with a gap `gate` wide in its front. */
export function precinctWall(F: Frame, [pw, pl]: [number, number], gate: number) {
  const [T, h, deep] = [0.7, 3.2, -F.deep]
  F.box(-pw / 2, pw / 2, -pl / 2, -pl / 2 + T, deep, h, C.tufa)
  F.box(-pw / 2, -pw / 2 + T, -pl / 2, pl / 2, deep, h, C.tufa)
  F.box(pw / 2 - T, pw / 2, -pl / 2, pl / 2, deep, h, C.tufa)
  F.box(-pw / 2, -gate / 2, pl / 2 - T, pl / 2, deep, h, C.tufa)
  F.box(gate / 2, pw / 2, pl / 2 - T, pl / 2, deep, h, C.tufa)
}

/** Trees in the ground round a temple `w` wide, clear of it from its `back` and of its front. */
export function grove(F: Frame, [gw, gl]: [number, number], w: number, back: number) {
  let k = 0
  for (let v = -gl / 2 + 4; v < gl / 2 - 3; v += 7)
    for (let u = -gw / 2 + 4; u < gw / 2 - 3; u += 7) {
      k++
      if (Math.abs(u) < w / 2 + 3 && v > back - 3) continue
      F.tree(
        u + ((k * 37) % 5) - 2,
        v + ((k * 53) % 5) - 2,
        2.6 + (k % 3) * 0.5,
        k % 4 ? 'oak' : 'cypress',
      )
    }
}

/** A temple's sculpture (`Temple.sculpture`), its front gable from `z` to `apex`, `eu` half across. */
export function pediment(
  F: Frame,
  kind: Sculpture,
  at: {
    eu: number
    ef: number
    z: number
    apex: number
    us: number[]
    colFront: number
    D: number
    top: number
    H: number
    face: THREE.Color
    /** A crosswise cella's front corner, and the block at a flight's side: across, along, high. */
    wing?: [number, number]
    stair?: [number, number, number]
  },
) {
  const { eu, ef, z, apex, us, colFront, D, top, H, face } = at
  const rise = apex - z
  if (kind === 'shields') {
    const r0 = rise * 0.27
    for (const k of [-2, -1, 0, 1, 2]) {
      const r = r0 * (1 - Math.abs(k) * 0.24)
      const [u, h] = [k * r0 * 2.5, z + 0.35 + r]
      // A disc and its boss, on the tympanum.
      for (const [q, v] of [
        [r, ef + 0.24],
        [r * 0.3, ef + 0.4],
      ])
        for (let i = 0; i < 16; i++) {
          const p = (j: number, vv: number) => {
            const g = (j / 16) * Math.PI * 2
            return [u + Math.cos(g) * q, vv, h + Math.sin(g) * q]
          }
          F.tri([u, v + 0.06, h], p(i, v), p(i + 1, v), PART.gilt)
          F.quad(p(i, v), p(i + 1, v), p(i + 1, ef), p(i, ef), PART.gilt)
        }
    }
    return
  }
  const v = ef + 0.62
  if (kind === 'star') {
    // Eight rays, ridged down the middle, round a boss.
    const [h, r] = [z + rise * 0.4, rise * 0.34]
    const at = (g: number, q: number, out: number) => [
      Math.sin(g) * q,
      ef + out,
      h + Math.cos(g) * q,
    ]
    for (let i = 0; i < 8; i++) {
      const g = (i / 8) * Math.PI * 2
      const tip = at(g, i % 2 ? r * 0.78 : r, 0.12)
      for (const s of [-1, 1]) {
        const foot = at(g + (s * Math.PI) / 8, r * 0.3, 0.12)
        F.tri(at(g, r * 0.2, 0.34), foot, tip, PART.gilt)
        F.tri([0, ef + 0.4, h], at(g, r * 0.2, 0.34), foot, PART.gilt)
      }
    }
    return
  }
  if (kind === 'angles' || kind === 'tuscan') {
    const marble = kind === 'angles'
    const col = marble ? PART.statue : PART.terracotta
    const tall = marble ? 2.2 : 1.7
    for (const s of marble ? [-1, 1] : [-1, 0, 1]) {
      const u = s * (eu - 0.35)
      const base = s ? z + 0.7 : apex + 0.35
      F.box(u - 0.45, u + 0.45, ef - 0.55, ef + 0.35, s ? z - 0.1 : apex - 0.5, base, face)
      draped(F, u, ef - 0.1, base, s ? tall : tall * 1.15, col, 'plain')
    }
    return
  }
  if (kind === 'bells') {
    // Hung along the gable's edges.
    const n = 6
    for (const e of [-1, 1])
      for (let k = 0; k < n; k++) {
        const u = e * eu * (0.08 + (0.86 * k) / (n - 1))
        const h = z + rise * (1 - Math.abs(u) / (eu + 0.45)) - 0.5
        F.drum(u, ef + 0.55, 0.05, 0.05, h, h + 0.3, 6, PART.bronze, null)
        F.drum(u, ef + 0.55, 0.24, 0.1, h - 0.42, h, 8, PART.bronze)
      }
    return
  }
  if (kind === 'concordia') {
    const col = PART.gilt
    const stand = (u: number, h: number, foot: number) =>
      F.box(u - 0.55, u + 0.55, ef - 1.1, ef + 0.15, foot - 1, h, face)
    // Concord on the peak between Tiberius and Drusus, and each again on the slopes.
    F.box(-2.1, 2.1, ef - 1.2, ef + 0.15, apex - 0.6, apex + 0.4, face)
    draped(F, 0, ef - 0.5, apex + 0.4, 2.7, col, 'plain')
    for (const e of [-1, 1] as const) {
      spearman(F, e * 1.3, ef - 0.5, apex + 0.4, 2.6, col, e > 0)
      const u = e * eu * 0.55
      const h = z + rise * (1 - Math.abs(u) / (eu + 0.45)) + 0.6
      stand(u, h, h - 0.4)
      spearman(F, u, ef - 0.5, h, 2.6, col, e < 0)
      if (at.wing) {
        const [x, v1] = [e * (at.wing[0] - 0.6), at.wing[1] - 0.5]
        F.box(x - 0.7, x + 0.7, v1 - 0.8, v1 + 0.5, z - 0.1, z + 1, face)
        winged(F, x, v1 - 0.1, z + 1, 3, col)
      }
      if (at.stair) {
        // Mercury on one side of the steps and Hercules on the other.
        const [x, v1, h1] = at.stair
        F.box(e * x - 0.8, e * x + 0.8, v1 - 0.8, v1 + 0.8, h1, h1 + 1, face)
        spearman(F, e * x, v1, h1 + 1, 3, PART.bronze, e > 0)
      }
    }
    return
  }
  if (kind === 'mars') {
    // Mars in the middle, leaning on his spear; on his right Venus, Romulus as a herdsman
    // seated on a stone and the Palatine; on his left Fortune, Roma seated and the Tiber.
    const col = PART.statue
    const room = (u: number) => rise * (1 - Math.abs(u) / (eu + 0.45)) - 0.25
    const on = (f: number) => f * eu
    spearman(F, 0, v, z, room(0) * 0.86, col, false)
    draped(F, on(0.17), v, z, room(on(0.2)) * 0.9, col, 'sceptre')
    draped(F, on(-0.17), v, z, room(on(0.2)) * 0.9, col, 'plain')
    seated(F, on(0.36), v - 0.1, z, room(on(0.4)) * 0.92, col, 'hercules')
    matron(F, on(-0.36), v - 0.1, z, room(on(0.4)) * 0.92, col)
    for (const s of [-1, 1] as const) {
      reclining(F, on(0.62 * s), v, z, room(on(0.55)) * 1.7, -s as 1 | -1, col)
      // The Victories, on square blocks over the corners.
      const u = s * (eu - 0.5)
      F.box(u - 0.6, u + 0.6, ef - 0.9, ef + 0.35, z - 0.1, z + 1.1, face)
      winged(F, u, ef - 0.3, z + 1.1, 3, PART.gilt)
    }
    return
  }
  if (kind === 'amazons') {
    // Minerva in the middle; Hercules, Theseus and Victory beside her; then the Amazons
    // on their horses, a man on his knee, and the fallen in the corners. A statue's
    // height is the room under the slope over it.
    const col = PART.statue
    const room = (u: number) => rise * (1 - Math.abs(u) / (eu + 0.45)) - 0.22
    const on = (f: number) => f * eu
    draped(F, 0, v, z, room(0) * 0.92, col, 'arms')
    fighter(F, on(0.16), v, z, room(on(0.16)) * 0.85, -1, col, true)
    winged(F, on(-0.115), v - 0.12, z + 0.12, room(on(-0.15)) * 0.86, col)
    fighter(F, on(-0.25), v + 0.05, z, room(on(-0.27)) * 0.9, 1, col)
    for (const f of [0.35, -0.43])
      amazon(
        F.sub(on(f), v, (-Math.sign(f) * Math.PI) / 2),
        z,
        room(on(Math.abs(f) + 0.02)) * 0.55,
        col,
      )
    kneeling(F, on(0.51), v, z, room(on(0.53)) * 1.2, 1, col)
    reclining(F, on(0.68), v, z, room(on(0.6)) * 1.6, -1, col)
    reclining(F, on(-0.62), v, z, room(on(-0.54)) * 1.6, 1, col)
    return
  }
  seated(F, 0, v - 0.1, z, rise * 0.76, PART.gilt, 'jupiter')
  for (const s of [-1, 1] as const) {
    // Heads to the middle, where the gable is high.
    reclining(F, s * rise * 1.25, v, z, rise * 1.15, -s as 1 | -1, PART.gilt)
    const up = (u: number) => z + rise * (1 - Math.abs(u) / (eu + 0.45))
    for (const t of [0.36, 0.62]) {
      const u = s * eu * t
      F.box(u - 0.45, u + 0.45, ef - 0.95, ef - 0.05, up(u) - 0.3, up(u) + 0.45, face)
      spearman(F, u, ef - 0.5, up(u) + 0.45, 2.5, PART.bronze, s < 0)
    }
    // Half-horses, stepping out of a block at the corner.
    const u = s * (eu - 1)
    const [a, b] = [u - s * 0.7, u + s * 1.4].sort((x, y) => x - y)
    F.box(a, b, ef - 2.1, ef + 0.1, z - 0.1, z + 0.75, face)
    const [p, q] = [u - s * 0.7, u + s * 0.12].sort((x, y) => x - y)
    F.box(p, q, ef - 2.1, ef + 0.1, z + 0.75, z + 2.5, face)
    for (const dv of [0.45, 1.5]) {
      const S = F.sub(u, ef - dv, (s * Math.PI) / 2)
      horse(S, z + 0.75, 1.75, PART.bronze, 'pacing', false, true)
    }
  }
  // Strings of ornaments from the architrave between the four middle columns.
  const m = us.length / 2
  for (const k of [-2, -1, 0]) {
    const u = (us[m + k] + us[m + k + 1]) / 2
    const n = 7
    for (let i = 0; i < n; i++) {
      const last = i === n - 1
      const r = D * (last ? 0.17 : 0.09)
      const h = top - (H * 0.5 * (i + 1)) / n
      F.drum(u, colFront, r * 0.4, r, h - r, h, 6, PART.gilt, null)
      F.drum(u, colFront, r, r * 0.4, h, h + r, 6, PART.gilt)
      F.box(
        u - 0.03,
        u + 0.03,
        colFront - 0.03,
        colFront + 0.03,
        h,
        h + (H * 0.5) / n,
        PART.bronze,
        null,
      )
    }
  }
}

/**
 * A cella's walls while they go up: four walls of peperino in stretches, each
 * rising a course at a time a little ahead of or behind the next, as walls are
 * raised; a gap for each door, bridged by its lintel. They come down for the
 * finished cella at the facing (`temple`).
 */
function cellaWalls(
  F: Frame,
  W: Works,
  [u0, u1, v0, v1]: [number, number, number, number],
  P: number,
  H: number,
  doors: number[][],
) {
  const S = TEMPLE_WORKS
  const T = Math.min(1.2, (u1 - u0) * 0.12)
  const col = SITE_COLOURS.peperino
  let n = 0
  // A stretch of wall over a0–a1 along one side, from z0.
  const stretch = (
    box: (a: number, b: number) => number[],
    a0: number,
    a1: number,
    z0 = P,
  ) => {
    const k = Math.max(1, Math.round((a1 - a0) / 3.5))
    for (let i = 0; i < k; i++) {
      const [a, b] = [a0 + ((a1 - a0) * i) / k, a0 + ((a1 - a0) * (i + 1)) / k]
      const [bu0, bu1, bv0, bv1] = box(a, b)
      // Racked: each stretch a little behind or ahead of the last, never far.
      const behind = P - H * 0.3 * (0.5 + 0.5 * Math.sin(++n * 1.3 + lag(n) * 0.8))
      W.stage(F.b, S.walls, [behind, P + H], S.walls[1])
      beds(F, bu0, bu1, bv0, bv1, behind, P + H, col, z0)
      W.stage(F.b, S.walls, [behind, P + H], S.facing[0])
      F.box(bu0, bu1, bv0, bv1, z0, P + H, col)
    }
  }
  const across = (v: number) => (a: number, b: number) => [a, b, v - T, v]
  stretch((a, b) => [u0, u0 + T, a, b], v0, v1)
  stretch((a, b) => [u1 - T, u1, a, b], v0, v1)
  stretch((a, b) => [a, b, v0, v0 + T], u0 + T, u1 - T)
  // The front, round its doors.
  let a = u0 + T
  for (const [uc, dw] of doors) {
    stretch(across(v1), a, uc - dw / 2)
    stretch(across(v1), uc - dw / 2, uc + dw / 2, P + H * 0.72)
    a = uc + dw / 2
  }
  stretch(across(v1), a, u1 - T)
}

/**
 * An altar of peperino in the Republican form of the Largo Argentina's: a block between
 * a stepped foot and a crown that flares out over it, `size` across, along and high.
 */
export function stoneAltar(
  F: Frame,
  u: number,
  v: number,
  z: number,
  [a, b, h]: [number, number, number],
) {
  const at = (k: number, z0: number, z1: number) =>
    F.box(
      u - a / 2 + k,
      u + a / 2 - k,
      v - b / 2 + k,
      v + b / 2 - k,
      z + z0 * h - (z0 ? 0 : 0.4),
      z + z1 * h,
      C.peperino,
    )
  at(0, 0, 0.09)
  at(0.1, 0.09, 0.2)
  at(0.2, 0.2, 0.8)
  at(0.1, 0.8, 0.9)
  at(0, 0.9, 1)
}

/** A round temple (a tholos): a round podium, a ring of columns round a round cella, a conical roof. */
export interface Tholos {
  /** While it is being built: which flank its crane stands on (works.ts; default the right). */
  works?: { crane?: 'left' | 'right' }
  columns: number
  order: Order
  column: number
  /** Whether its columns are fluted, as a temple's (`Temple.fluted`). */
  fluted?: boolean | number
  podium: number
  /**
   * Whether the ring of columns stands on steps all round (Greek) or on a podium with a
   * front flight (Roman); and how many there are, where that is known.
   */
  crepis?: boolean
  steps?: number
  /** Its round cella's width, metres, where that is known. */
  cella?: number
  covering?: Covering
  /** Walls built between the columns, closing the ring (Temple B's later state). */
  walled?: boolean
  /** A long podium the round temple stands on, across and along, and its height. */
  platform?: [number, number, number]
  /** The height of a statue on the peak of its roof, a draped figure with a sceptre and a dish. */
  statue?: number
  /** Whether ornaments stand up round its eaves, one over each column. */
  antefixes?: boolean
  /** A porch before its door, across and out from the podium, its flight between cheeks. */
  porch?: [number, number]
  /** A second skin round its podium, this much wider all round. */
  skirt?: number
  /**
   * Two long bases for statues, one either side of its porch: across, along and high,
   * and how many naked men of bronze stand on each.
   */
  bases?: { size: [number, number, number]; at: [number, number]; statues: number }
}

export function tholos(
  F0: Frame,
  t: Tholos,
  radius: number,
  face: THREE.Color,
  shade: THREE.Color,
) {
  // While it is being built, each part goes up in its own years (works.ts), as a
  // temple's do: the podium or steps cored then faced, the cella's round wall and the
  // ring of columns drum by drum, the round entablature, the cone of the roof over
  // its radial rafters.
  const W = F0.b.works
  const S = TEMPLE_WORKS
  W?.follow(S)
  const stage = (
    share: [number, number],
    rise: [number, number] | null = null,
    end?: number,
  ) => W?.stage(F0.b, share, rise, end)
  const kept = (share: [number, number]) => !!W?.survived(share)
  const cored = !!W && !kept(S.base)
  stage(S.ground)
  let F = F0
  // Where the temple stands in F0: its centre, and its ground's height there.
  let [cu, cv, cz] = [0, 0, 0]
  if (t.platform) {
    // A long podium with a flight across its front; the temple towards its back.
    const [pw, pl, ph] = t.platform
    const run = Frame.flight(ph)
    if (cored) {
      stage(S.base, [0, ph], S.facing[0])
      F0.box(-pw / 2, pw / 2, -pl / 2, pl / 2 - run, -F0.deep, ph, SITE_COLOURS.core)
      stage(S.base, [0, ph], S.base[1])
      beds(F0, -pw / 2, pw / 2, -pl / 2, pl / 2 - run, 0, ph, SITE_COLOURS.core)
    }
    stage(kept(S.base) ? S.base : S.facing)
    F0.box(-pw / 2, pw / 2, -pl / 2, pl / 2 - run, -F0.deep, ph, face)
    F0.steps(-pw / 2, pw / 2, pl / 2 - run, pl / 2, 0, ph, '+v', face)
    ;[cu, cv, cz] = [0, -pl / 2 + radius + 1.5, ph]
    F = F0.sub(cu, cv, 0, ph)
  }
  const P = t.podium
  const H = t.column
  // Its floor's radius: on steps all round, the top one's.
  const treads = t.crepis ? (t.steps ?? Math.max(2, Math.round(P / RISE_M))) : 0
  const R = radius - Math.max(0, treads - 1) * TREAD_M
  const D = Math.min(Frame.diameter(H, t.order), (2 * Math.PI * R) / (t.columns * 2.4))
  // Rising: heights in its own frame, which stands on its platform's top, as the
  // shader measures them (Builder `rise`).
  const up = (z0: number, z1: number): [number, number] => [z0, z1]
  if (cored) {
    stage(S.base, up(0, P), S.facing[0])
    F.drum(0, 0, R, R, -F.deep, P, 24, SITE_COLOURS.core)
    stage(S.base, up(0, P), S.base[1])
    for (let z = COURSE; z < P - 0.05; z += COURSE)
      disc(F, 0, 0, R, z, 24, SITE_COLOURS.core)
  }
  stage(kept(S.base) ? S.base : S.facing)
  if (t.crepis) {
    const n = treads
    for (let k = 0; k < n; k++) {
      const rr = R + (n - 1 - k) * TREAD_M
      F.drum(0, 0, rr, rr, k === 0 ? -F.deep : (P * k) / n, (P * (k + 1)) / n, 24, face)
    }
  } else {
    F.drum(0, 0, R + 0.2, R + 0.2, -F.deep, 0.6, 24, face)
    F.drum(0, 0, R, R, 0.6, P - 0.4, 24, face)
    F.drum(0, 0, R + 0.25, R + 0.25, P - 0.4, P, 24, face)
    if (t.skirt) F.drum(0, 0, R + t.skirt, R + t.skirt, -F.deep, P - 0.7, 24, face)
    const run = t.steps ? t.steps * COUNTED_TREAD_M : Frame.flight(P)
    if (t.porch) {
      const [pw, out] = t.porch
      const cheek = 1.3
      const v1 = R + out
      F.box(-pw / 2, pw / 2, 0, v1, -F.deep, P - 0.02, face)
      F.box(-pw / 2 - 0.2, pw / 2 + 0.2, R * 0.6, v1 + 0.2, P - 0.4, P - 0.01, face)
      for (const s of [-1, 1]) {
        const u = s * (pw / 2 - cheek / 2)
        F.box(u - cheek / 2, u + cheek / 2, v1, v1 + run, -F.deep, P - 0.4, face)
      }
      F.steps(-pw / 2 + cheek, pw / 2 - cheek, v1, v1 + run, 0, P, '+v', face, t.steps)
    } else F.steps(-R * 0.45, R * 0.45, R - 0.8, R + run, 0, P, '+v', face)
  }
  if (t.bases) {
    const [bw, bl, bh] = t.bases.size
    const n = t.bases.statues
    for (const s of [-1, 1]) {
      const [u, v] = [s * t.bases.at[0], t.bases.at[1]]
      F.box(u - bw / 2, u + bw / 2, v - bl / 2, v + bl / 2, -F.deep, 0.35, face)
      F.box(
        u - bw / 2 + 0.15,
        u + bw / 2 - 0.15,
        v - bl / 2 + 0.15,
        v + bl / 2 - 0.15,
        0.35,
        bh - 0.25,
        face,
      )
      F.box(u - bw / 2, u + bw / 2, v - bl / 2, v + bl / 2, bh - 0.25, bh, face)
      for (let k = 0; k < n; k++)
        athlete(
          F,
          u + bw * ((k + 0.5) / n - 0.5),
          v,
          bh,
          1.85,
          PART.bronze,
          k + (s > 0 ? n : 0),
        )
    }
  }
  const rc = R - D * 0.9
  F.b.fluted = t.fluted ?? true
  for (let k = 0; k < t.columns; k++) {
    // A bay, not a column, before the door.
    const a = Math.PI / 2 + ((k + 0.5) / t.columns) * Math.PI * 2
    const [u, v] = [Math.cos(a) * rc, Math.sin(a) * rc]
    if (W) {
      // Raised drum by drum, some ahead of others; a bed on each drum laid.
      const behind = P - lag(k) * H * 0.4
      if (!kept(S.walls)) {
        stage(S.walls, up(behind, P + H), S.walls[1])
        for (let z = behind + COURSE; z < P + H - D; z += COURSE)
          if (z > P + D * 0.45)
            disc(F, u, v, (D / 2) * (1 - 0.16 * ((z - P) / H)), z, 10, face)
      }
      stage(S.walls, up(behind, P + H))
    }
    // Its base and capital turned to face out from the middle.
    F.sub(u, v, Math.PI / 2 - a).column(0, 0, D, P, H, t.order, face)
  }
  F.b.fluted = false
  // The cella's round wall, a course at a time, a bed on each.
  const rCella = t.walled ? rc - D * 0.3 : t.cella ? t.cella / 2 : rc - D * 1.6
  if (W && !kept(S.walls)) {
    stage(S.walls, up(P, P + H), S.walls[1])
    roundBeds(F, 0, 0, rCella - 0.9, rCella, P, P + H, 20, shade)
  }
  stage(S.walls, up(P, P + H))
  F.drum(0, 0, rCella, rCella, P, P + H, 20, shade, W && !kept(S.upper) ? null : shade)
  F.door(0, rCella, Math.min(2.4, rCella * 0.7), P, H * DOOR_H, face)
  const E = Math.max(0.8, H * ENTABLATURE * 0.9)
  stage(S.upper, up(P + H, P + H + E))
  // The architrave's face over the shafts' edge, the cornice out under the eaves.
  F.roundEntablature(
    rCella - 0.2,
    rc + D * 0.45,
    P + H,
    E,
    D * 0.45,
    Math.max(32, t.columns * 2),
    t.order,
    face,
  )
  const tiles = t.covering === 'gilt' ? PART.gilt : C.roofTemple
  const eaves = P + H + E
  const apex = eaves + (rc + D) * 0.42
  // The cone of tiles from the eaves up, over its rafters.
  stage(S.roof, up(eaves, apex))
  const [eave, sides] = [rc + D * 0.95, 32]
  const run = Math.hypot(eave - 0.4, apex - eaves)
  const look = F.b.look
  F.b.look = SKIN.roof * 10 + 0.45 * 0.9
  for (let k = 0; k < sides; k++) {
    // The rows of tiles narrow together towards the peak.
    const on = (j: number, r: number, z: number, down: number) => {
      const a = (j / sides) * Math.PI * 2
      return [Math.cos(a) * r, Math.sin(a) * r, z, a * eave, down, run]
    }
    F.skinQuad(
      on(k, eave, eaves, run),
      on(k + 1, eave, eaves, run),
      on(k + 1, 0.4, apex, 0),
      on(k, 0.4, apex, 0),
      tiles,
    )
  }
  F.b.look = look
  if (W && !kept(S.roof)) {
    stage(S.roof, null, S.finish[0])
    const rr = rc + D * 0.85
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      const foot = [Math.cos(a) * rr, Math.sin(a) * rr, eaves - 0.1]
      beam(F, foot, [0, 0, apex - 0.3], 0.22, SITE_COLOURS.timber)
      const b = (((k + 1) % 12) / 12) * Math.PI * 2
      beam(
        F,
        foot,
        [Math.cos(b) * rr, Math.sin(b) * rr, eaves - 0.1],
        0.2,
        SITE_COLOURS.timber,
      )
    }
  }
  stage(S.finish)
  if (t.statue) {
    F.drum(0, 0, 0.75, 0.6, apex - 0.35, apex + 0.3, 12, face)
    draped(F, 0, 0, apex + 0.3, t.statue, face, 'sceptre')
  } else F.drum(0, 0, 0.5, 0.2, apex - 0.2, apex + 1, 6, face)
  if (t.antefixes)
    for (let k = 0; k < t.columns; k++) {
      // Each an S, out from the eaves, up, and out again at its tip.
      const a = Math.PI / 2 + ((k + 0.5) / t.columns) * Math.PI * 2
      const on = (r: number, z: number) => [Math.cos(a) * r, Math.sin(a) * r, eaves + z]
      const r = rc + D * 0.8
      beam(F, on(r, -0.05), on(r + 0.24, 0.2), 0.3, tiles)
      beam(F, on(r + 0.24, 0.14), on(r + 0.13, 0.5), 0.26, tiles)
      beam(F, on(r + 0.12, 0.46), on(r + 0.38, 0.64), 0.2, tiles)
    }
  if (!W) return
  // The site round it: the scaffold round the colonnade, the crane leaning over the
  // cella's wall, the yard before its steps.
  const side = t.works?.crane === 'left' ? -1 : 1
  const front =
    cv + R + (t.platform ? t.platform[1] / 2 - radius - 1.5 + 1 : Frame.flight(P)) + 1.2
  templeSiteRound(
    F0,
    {
      centre: [cu, cv],
      radius: R,
      base: cz,
      podium: cz + P,
      top: cz + P + H + E,
      cella: rCella,
      column: D,
      face,
      side,
      yard: front,
      platform: t.platform,
    },
    W,
  )
}

/** How high a portico's entablature is over columns `h` high. */
export const porticoEaves = (h: number) => Math.max(0.8, h * 0.18)
/**
 * How high the wall behind a portico `depth` deep with columns `h` high stands, so that
 * its lean-to roof, lying on the wall, falls to the colonnade at about ten degrees.
 */
export const porticoWall = (h: number, depth: number) =>
  h + 0.4 + porticoEaves(h) + (depth + 1.4) * 0.18

/** A way through a wall: where its middle is along it, how wide, how high. */
export type Way = [at: number, w: number, h: number]

/**
 * A wall from `u0` to `u1` and `top` high as the pieces its ways leave: along it from and
 * to, and up it from, over 0 where the piece lies over a way.
 */
export function wallPieces(u0: number, u1: number, top: number, ways: Way[]) {
  const pieces: [number, number, number][] = []
  let u = u0
  for (const [at, w, h] of [...ways].sort((p, q) => p[0] - q[0])) {
    const [a, b] = [Math.max(u0, at - w / 2), Math.min(u1, at + w / 2)]
    if (b <= a) continue
    if (a > u) pieces.push([u, a, 0])
    if (h < top) pieces.push([a, b, h])
    u = b
  }
  if (u1 > u) pieces.push([u, u1, 0])
  return pieces
}

/**
 * The dressed stone round a wall's ways, a little proud of both its faces, `v0` to `v1`,
 * and their sills where the floor inside is raised, `sill` high.
 */
export function surrounds(
  F: Frame,
  ways: Way[],
  [v0, v1]: [number, number],
  col: THREE.Color,
  sill = 0,
) {
  for (const [at, w, h] of ways) {
    const t = 0.18 + w * 0.05
    const [a, b, c, e] = [at - w / 2, at + w / 2, v0 - 0.1, v1 + 0.1]
    F.box(a - t, a, c, e, -F.deep, h, col)
    F.box(b, b + t, c, e, -F.deep, h, col)
    F.box(a - t, b + t, c, e, h, h + t * 1.2, col, col, true)
    if (sill) F.box(a, b, c, v1, -F.deep, sill, col)
  }
}

/**
 * A court surrounded by porticoes: `w` × `l`, its colonnades `depth` deep and `h`
 * high facing in, a back wall round the outside; `sides` says which sides have one
 * (front, right, back, left; +v first, clockwise). `double` doubles the colonnade.
 */
export function quadriporticus(
  F: Frame,
  w: number,
  l: number,
  opts: {
    depth: number
    h: number
    order: Order
    face: THREE.Color
    shade: THREE.Color
    court?: THREE.Color | null
    sides?: [boolean, boolean, boolean, boolean]
    /** Two aisles deep, a row of columns down the middle: every side, or its flanks alone. */
    double?: boolean | 'flanks'
    wall?: number
    spacing?: number
    seed?: number
    /** Where on its right side a building stands against the wall, with no portico: from and to, along v. */
    gap?: [number, number]
    /** How wide a gateway opens through the middle of its front, metres. */
    gate?: number
    /** How wide its back wall opens in the middle, onto a building behind it, metres. */
    door?: number
    /** Whether its paving lies almost level with the ground, on a side with no portico. */
    flush?: boolean
    /** Curtains hung in the bays of its colonnades. */
    hangings?: THREE.Color
    /**
     * Whether it stands on a terrace: below the court its wall is a retaining wall of
     * squared tufa, standing out under a moulding.
     */
    raised?: boolean
    /**
     * While it is being built (works.ts): dates each part before it is built — the
     * court's paving, and for side `i` its enclosure wall, its colonnade's floor, its
     * columns and entablature, its roof — with the heights each rises between.
     */
    stage?: (
      part: 'court' | 'wall' | 'floor' | 'colonnade' | 'roof',
      i: number,
      z0: number,
      z1: number,
    ) => void
  },
) {
  const { depth, h, order, face, shade } = opts
  const sides = opts.sides ?? [true, true, true, true]
  const wall = opts.wall ?? porticoWall(h, depth)
  const at = opts.stage ?? (() => {})
  at('court', -1, 0, 0.25)
  if (opts.court !== null)
    F.box(
      -w / 2,
      w / 2,
      -l / 2,
      l / 2,
      -F.deep,
      opts.flush ? 0.1 : 0.25,
      opts.court ?? face,
    )
  const D = Frame.diameter(h, order)
  const sp = opts.spacing ?? Math.max(3, D * 4.5)
  // Each side in its own frame: facing inwards, its back wall at the outside.
  const frames: [Frame, number][] = [
    [F.sub(0, l / 2, Math.PI), w],
    [F.sub(w / 2, 0, -Math.PI / 2), l],
    [F.sub(0, -l / 2, 0), w],
    [F.sub(-w / 2, 0, Math.PI / 2), l],
  ]
  frames.forEach(([S, len], i) => {
    if (!sides[i]) return
    // In the side's frame the court is towards +v, the back wall at v = 0. The right
    // side runs from the back (-u) to the front, the left from the front to the back.
    at('wall', i, 0, wall)
    const [a, b] = [-len / 2, len / 2]
    // Its columns are set in from an end where it meets another portico, not from an
    // open one: `a` is the end towards the side before it, `b` towards the one after.
    const [inA, inB] = [sides[(i + 1) % 4], sides[(i + 3) % 4]]
    // The wall stands outside the court's line, so at such an end it runs on to the
    // corner; its top is just under the tiles lying over it.
    const [w0, w1] = [a - (inA ? 0.9 : 0), b + (inB ? 0.9 : 0)]
    const g = ((i === 0 && opts.gate) || (i === 2 && opts.door) || 0) / 2
    const foot = opts.raised ? 0.25 : -S.deep
    if (g) {
      S.box(w0, -g, -0.9, 0, foot, wall - 0.14, shade)
      S.box(g, w1, -0.9, 0, foot, wall - 0.14, shade)
      S.box(-g, g, -0.9, 0, h * 0.92, wall - 0.14, shade, shade, true)
    } else S.box(w0, w1, -0.9, 0, foot, wall - 0.14, shade)
    if (opts.raised) {
      const T = PART.tufa
      S.box(w0 - 0.4, w1 + 0.4, -1.3, 0, -S.deep, -0.35, T)
      S.box(w0 - 0.6, w1 + 0.6, -1.5, 0, -0.35, 0.25, face)
    }
    // Its colonnade, in two runs where a building stands between them.
    const gap = i === 1 ? opts.gap : undefined
    const runs: [number, number, boolean, boolean][] = gap
      ? [
          [a, gap[0], inA, false],
          [gap[1], b, false, inB],
        ]
      : [[a, b, inA, inB]]
    for (const [from, to, meetsA, meetsB] of runs) run(S, i, from, to, meetsA, meetsB)
  })
  function run(S: Frame, i: number, a: number, b: number, inA: boolean, inB: boolean) {
    at('floor', i, 0, 0.4)
    S.box(a, b, 0, depth, -0.2, 0.4, face)
    const E = porticoEaves(h)
    at('colonnade', i, 0.4, h + 0.4 + E)
    const twofold = opts.double === 'flanks' ? i % 2 === 1 : opts.double
    const rows = twofold ? [depth * 0.45, depth - D] : [depth - D]
    const ua = a + (inA ? depth - D : D)
    const ub = b - (inB ? depth - D : D)
    for (const vv of rows) {
      let n = Math.max(2, Math.round((ub - ua - 2 * D) / sp))
      // Before a gateway the middle is a bay, not a column.
      if (((i === 0 && opts.gate) || (i === 2 && opts.door)) && n % 2 === 0) n++
      for (let k = 0; k <= n; k++) {
        const u = ua + ((ub - ua) * k) / n
        S.column(u, vv, D, 0.4, h, order, face)
        if (opts.hangings && k < n)
          hanging(S, u + D * 0.45, u + (ub - ua) / n - D * 0.45, vv, h + 0.4, opts.hangings)
      }
    }
    S.entablature(
      ua - D * 0.2,
      ub + D * 0.2,
      depth - D * 1.6,
      depth - D * 0.4,
      h + 0.4,
      E,
      face,
      0.2,
    )
    // A lean-to of tiles from the back wall down over the colonnade, mitred into the
    // next one where they meet.
    const z0 = h + 0.4 + E
    at('roof', i, z0, wall + 0.1)
    const look = S.b.look
    S.b.look = SKIN.roof * 10 + (opts.seed ?? 0.3) * 0.9
    const down = depth + 1.4
    const [ra, rb] = [a - (inA ? 1.1 : 0.2), b + (inB ? 1.1 : 0.2)]
    const [ea, eb] = [inA ? ra + down : ra, inB ? rb - down : rb]
    S.skinQuad(
      [ra, -1.1, wall + 0.1, 0, 0, down],
      [rb, -1.1, wall + 0.1, rb - ra, 0, down],
      [eb, depth + 0.3, z0, eb - ra, down, down],
      [ea, depth + 0.3, z0, ea - ra, down, down],
      C.roofTemple,
    )
    S.b.look = look
    for (const [u, meets] of [
      [a, inA],
      [b, inB],
    ] as const)
      if (!meets) S.tri([u, 0, z0], [u, depth, z0], [u, 0, wall], shade)
  }
}

/**
 * A curtain hung between two columns from under their architrave, gathered up to
 * either side: a swag, deep at the columns and shallow in the middle.
 */
function hanging(
  F: Frame,
  u0: number,
  u1: number,
  v: number,
  top: number,
  col: THREE.Color,
) {
  const N = 6
  const drop = (k: number) => 0.7 + 1.9 * Math.abs((2 * k) / N - 1) ** 2.2
  const out = (k: number) => v + (k % 2 ? 0.09 : -0.09)
  for (let k = 0; k < N; k++) {
    const [a, b] = [u0 + ((u1 - u0) * k) / N, u0 + ((u1 - u0) * (k + 1)) / N]
    F.quad(
      [a, out(k), top - drop(k)],
      [b, out(k + 1), top - drop(k + 1)],
      [b, out(k + 1), top],
      [a, out(k), top],
      col,
    )
  }
}

/**
 * A hall under a tiled roof: its walls `h` high in `face` round u0–u1 × v0–v1, a
 * doorway on its front (+v) and small windows high in its sides.
 */
export function hall(
  F: Frame,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z0: number,
  h: number,
  face: THREE.Color,
  opts: {
    roof?: 'gable' | 'hip' | 'flat'
    door?: number
    windows?: number
    along?: 'u' | 'v'
    pitch?: number
    acroteria?: boolean
    /** Called before its roof is built, to date it while it is being built (works.ts). */
    roofing?: (z: number) => void
  } = {},
) {
  F.box(
    u0,
    u1,
    v0,
    v1,
    Math.min(z0 - 6, -F.deep),
    z0 + h,
    face,
    opts.roof === 'flat' ? face : null,
  )
  if (opts.door) {
    const dw = opts.door
    F.quad(
      [-dw / 2, v1 + 0.03, z0],
      [dw / 2, v1 + 0.03, z0],
      [dw / 2, v1 + 0.03, z0 + Math.min(h * 0.6, dw * 2.2)],
      [-dw / 2, v1 + 0.03, z0 + Math.min(h * 0.6, dw * 2.2)],
      PART.door,
    )
  }
  const nw = opts.windows ?? 0
  for (let k = 0; k < nw; k++) {
    const v = v0 + ((v1 - v0) * (k + 0.5)) / nw
    for (const [u, du] of [
      [u0 - 0.03, 0],
      [u1 + 0.03, 0],
    ] as const) {
      void du
      F.quad(
        [u, v - 0.7, z0 + h * 0.62],
        [u, v + 0.7, z0 + h * 0.62],
        [u, v + 0.7, z0 + h * 0.86],
        [u, v - 0.7, z0 + h * 0.86],
        PART.dark,
      )
    }
  }
  opts.roofing?.(z0 + h)
  if (opts.roof !== 'flat')
    F.roof(u0 - 0.4, u1 + 0.4, v0 - 0.4, v1 + 0.4, z0 + h, {
      along: opts.along,
      tiles: C.roofTemple,
      gable: opts.roof === 'hip' ? null : face,
      pitch: opts.pitch,
      acroteria: opts.acroteria,
    })
}
