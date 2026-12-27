import * as THREE from 'three/webgpu'
import { Frame, PART } from './architecture.ts'
import { ALWAYS, type Builder, C, STONE } from './builder.ts'
import { athlete } from './statues.ts'

/**
 * Each: x, y, bearing it faces, form and ground, and the year it is made anew in marble if it
 * is, as the pipeline lays them (shrines.ts `SHRINE`, `renewed`).
 */
export type Shrine = [number, number, number, number, number, number?]
const FORM = { painted: 0, niche: 1, altar: 2, chapel: 3 }

const WHITE = new THREE.Color('#E9E2D2')
const RED = new THREE.Color('#A65443')
const OCHRE = new THREE.Color('#C39A55')
const GREEN = new THREE.Color('#6F7B4C')
const SKIN_TONE = new THREE.Color('#B98563')
const SNAKE = new THREE.Color('#8A6A3C')
const SHADE = new THREE.Color('#7C6C5A')
const ASH = new THREE.Color('#6C645B')

/**
 * The shrines of the crossroads, the Lares Compitales' (DESIGN.md §7.7). What is left of
 * those before Augustus is plain:
 *
 * - against a wall, a plastered masonry altar, and over it a painting of the two Lares
 *   and two snakes, or a niche: the "painted façades and/or masonry altars" of Pompeii,
 *   mostly later, and of Delos before 69 BCE (Stek 2009, 245–246, 256; Bakker 1994, 126–130);
 * - standing free, a square altar of travertine blocks, as the older one kept by
 *   S. Martino ai Monti, with the low wall and the column that the wardens of a
 *   neighbourhood put up at Ostia at the end of the Republic (Bakker 1994, 124);
 * - a chapel, the Compitum Acilium's in size and plan: a podium of 2.38 by 2.80 m, 1.40 m
 *   high, four steps, two columns and a cella behind them (Bakker 1994, 125). That is
 *   of 5 BCE and faced in travertine and marble; the older ones are stuccoed tufa.
 *
 * From its year of renewal (pipeline `renewed`) a shrine is marble: the chapel faced as the
 * Compitum Acilium was, the altar a marble one on travertine paving, as the vicus Aescleti's
 * (Digital Augustan Rome). The laurels carved on it are guessed for each.
 */
export function shrine(b: Builder, [x, y, bearing, form, ground, renewed]: Shrine) {
  const F = new Frame(b, x, y, bearing, ground)
  if (renewed === undefined) return built(F, form, false)
  b.dates = [ALWAYS[0], renewed - 1, 1, 0]
  built(F, form, false)
  b.dates = [renewed, ALWAYS[1], 1, 0]
  built(F, form, true)
  b.dates = ALWAYS
}

function built(F: Frame, form: number, marble: boolean) {
  if (form === FORM.chapel) return chapel(F, marble ? 'marble' : 'stucco')
  if (form === FORM.altar) return marble ? marbleAltar(F, 1.3) : standing(F)
  // Against its wall, which is at v = 0.
  const niche = form === FORM.niche
  altar(F, 0, 0.36, 0.92, 0.62, 0.95, marble ? STONE.marble.face : WHITE)
  if (marble) laurel(F, 0, 0.675, 0.2, 0.52)
  else F.box(-0.47, 0.47, 0.66, 0.69, 0.18, 0.62, RED, null)
  if (niche) {
    // A shallow niche in a stuccoed frame, its little gable, and the Lares in it.
    F.box(-0.62, 0.62, -0.05, 0.05, 1.25, 2.55, WHITE)
    F.box(-0.4, 0.4, 0.05, 0.07, 1.4, 2.2, SHADE, null)
    arc(F, 0, 0.071, 2.2, 0.4, SHADE)
    for (const s of [-1, 1])
      F.box(s * 0.52 - 0.08, s * 0.52 + 0.08, 0.05, 0.16, 1.25, 2.55, WHITE)
    F.box(-0.72, 0.72, -0.05, 0.24, 1.17, 1.27, WHITE, WHITE, true)
    F.box(-0.74, 0.74, -0.05, 0.26, 2.62, 2.7, WHITE, WHITE, true)
    F.tri([-0.74, 0.2, 2.7], [0.74, 0.2, 2.7], [0, 0.2, 3], WHITE)
    F.quad(
      [-0.74, -0.02, 2.7],
      [-0.74, 0.26, 2.7],
      [0, 0.26, 3.02],
      [0, -0.02, 3.02],
      C.roofTemple,
    )
    F.quad(
      [0, -0.02, 3.02],
      [0, 0.26, 3.02],
      [0.74, 0.26, 2.7],
      [0.74, -0.02, 2.7],
      C.roofTemple,
    )
    for (const s of [-1, 1]) lar(F, s * 0.17, 0.09, 1.42, 0.62, s)
    return
  }
  // The painting: white plaster in a red border, the Lares above and the snakes below.
  F.box(-1.12, 1.12, -0.05, 0.025, 0.1, 2.75, RED, RED)
  F.box(-1.03, 1.03, 0, 0.034, 0.18, 2.66, WHITE, null)
  F.box(-1.03, 1.03, 0, 0.042, 1.56, 1.6, RED, null)
  for (const s of [-1, 1]) {
    lar(F, s * 0.62, 0.05, 1.68, 0.84, s)
    snake(F, s)
  }
  // An altar painted between the Lares, and a garland over them.
  F.box(-0.13, 0.13, 0, 0.045, 1.66, 2, OCHRE, null)
  F.box(-0.18, 0.18, 0, 0.047, 2, 2.05, RED, null)
  const swag = (s0: number, s1: number) => {
    const N = 6
    for (let k = 0; k < N; k++) {
      const p = (i: number) => {
        const t = i / N
        return [s0 + (s1 - s0) * t, 2.6 - 0.16 * Math.sin(Math.PI * t)]
      }
      const [[u0, z0], [u1, z1]] = [p(k), p(k + 1)]
      flat(
        F,
        [
          [u0, z0 - 0.035],
          [u1, z1 - 0.035],
          [u1, z1 + 0.03],
          [u0, z0 + 0.03],
        ],
        0.046,
        GREEN,
      )
    }
  }
  swag(-1, 0)
  swag(0, 1)
}

/** A square altar with its base and crown, a rolled end at each side of the top, and its ashes. */
function altar(
  F: Frame,
  u: number,
  v: number,
  w: number,
  d: number,
  h: number,
  col: THREE.Color,
) {
  const [a, c] = [w / 2, d / 2]
  const slab = (o: number, z0: number, z1: number) =>
    F.box(u - a - o, u + a + o, v - c - o, v + c + o, z0, z1, col, col, true)
  F.box(u - a, u + a, v - c, v + c, -0.6, h, col)
  slab(0.06, -0.6, 0.14)
  slab(0.04, h - 0.16, h - 0.09)
  slab(0.09, h - 0.09, h)
  for (const s of [-1, 1]) {
    const e = u + s * (a + 0.01)
    F.box(e - 0.07, e + 0.07, v - c - 0.06, v + c + 0.06, h, h + 0.09, col)
  }
  F.box(u - a * 0.5, u + a * 0.5, v - c * 0.6, v + c * 0.6, h, h + 0.03, ASH)
}

/** One of the Lares: a short tunic flying out, an arm up with the drinking horn, the other out. */
function lar(F: Frame, u: number, v: number, z: number, h: number, s: number) {
  const at = (x: number, y: number): [number, number] => [u + x * s * h, z + y * h]
  const part = (pts: [number, number][], col: THREE.Color, lift = 0) =>
    flat(
      F,
      pts.map(([x, y]) => at(x, y)),
      v + lift,
      col,
    )
  part(
    [
      [-0.09, 0],
      [-0.03, 0],
      [0.0, 0.36],
      [-0.08, 0.36],
    ],
    SKIN_TONE,
  )
  part(
    [
      [0.07, 0.03],
      [0.13, 0.03],
      [0.08, 0.36],
      [0, 0.36],
    ],
    SKIN_TONE,
  )
  part(
    [
      [-0.17, 0.32],
      [0.17, 0.32],
      [0.08, 0.6],
      [-0.08, 0.6],
    ],
    RED,
    0.004,
  )
  part(
    [
      [-0.09, 0.58],
      [0.09, 0.58],
      [0.1, 0.8],
      [-0.1, 0.8],
    ],
    RED,
    0.004,
  )
  part(
    [
      [0.08, 0.72],
      [0.24, 0.9],
      [0.2, 0.95],
      [0.06, 0.8],
    ],
    SKIN_TONE,
    0.006,
  )
  part(
    [
      [-0.08, 0.76],
      [-0.26, 0.6],
      [-0.22, 0.56],
      [-0.07, 0.68],
    ],
    SKIN_TONE,
    0.006,
  )
  part(
    [
      [-0.05, 0.82],
      [0.05, 0.82],
      [0.05, 0.96],
      [-0.05, 0.96],
    ],
    SKIN_TONE,
    0.006,
  )
}

/** A snake painted on the wall, its coils rising towards the altar. */
function snake(F: Frame, s: number) {
  const N = 14
  const p = (k: number) => {
    const t = k / N
    return [s * (0.98 - t * 0.4), 0.4 + t * 0.85 + Math.sin(t * Math.PI * 4) * 0.02, t]
  }
  for (let k = 0; k < N; k++) {
    const [u0, z0, t0] = p(k)
    const [u1, z1, t1] = p(k + 1)
    const w = (t: number) => 0.02 + 0.05 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.85))
    const wave = (t: number) => Math.sin(t * Math.PI * 5) * 0.13
    const [a, c] = [u0 + wave(t0), u1 + wave(t1)]
    flat(
      F,
      [
        [a - w(t0), z0],
        [c - w(t1), z1],
        [c + w(t1), z1],
        [a + w(t0), z0],
      ],
      0.044,
      SNAKE,
    )
  }
  const [u, z] = p(N)
  flat(
    F,
    [
      [u - 0.09, z - 0.02],
      [u + 0.09, z - 0.02],
      [u + 0.04, z + 0.12],
      [u - 0.04, z + 0.12],
    ],
    0.046,
    RED,
  )
}

/** A convex shape painted on the wall at `v`, its points (u, z). */
function flat(F: Frame, pts: number[][], v: number, col: THREE.Color) {
  let area = 0
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]
    area += p[0] * q[1] - q[0] * p[1]
  })
  // Seen from the street (+v), u runs to the left: the way round that faces out.
  const r = area < 0 ? pts : [...pts].reverse()
  for (let i = 1; i + 1 < r.length; i++)
    F.tri([r[0][0], v, r[0][1]], [r[i][0], v, r[i][1]], [r[i + 1][0], v, r[i + 1][1]], col)
}

/** Half a disc on the wall, the top of a niche. */
function arc(F: Frame, u: number, v: number, z: number, r: number, col: THREE.Color) {
  const pts: number[][] = []
  for (let k = 0; k <= 8; k++) {
    const a = (Math.PI * k) / 8
    pts.push([u + Math.cos(a) * r, z + Math.sin(a) * r])
  }
  flat(F, pts, v, col)
}

function standing(F: Frame) {
  const { face, shade } = STONE.travertine
  const paving = PART.tufaGrey
  F.box(-1.3, 1.3, -1.3, 1.3, -1, 0.14, paving)
  altar(F.sub(0, 0.1, 0, 0.14), 0, 0, 1.15, 1.15, 1.1, face)
  // The low wall round its back and sides, rubble under plaster with a stone coping.
  for (const [u0, u1, v0, v1] of [
    [-1.3, 1.3, -1.3, -1.06],
    [-1.3, -1.06, -1.06, 0.5],
    [1.06, 1.3, -1.06, 0.5],
  ]) {
    F.box(u0, u1, v0, v1, 0, 0.72, C.yardWall)
    F.box(u0 - 0.04, u1 + 0.04, v0 - 0.04, v1 + 0.04, 0.72, 0.82, shade, shade, true)
  }
  // The column, behind it in the corner.
  F.box(-1.28, -0.72, -1.28, -0.72, 0, 0.9, shade)
  F.column(-1, -1, 0.34, 0.9, 2.35, 'tuscan', face)
}

/** A twig of laurel carved on an altar's face at `v`, from z up `h`. */
function laurel(F: Frame, u: number, v: number, z: number, h: number) {
  const col = STONE.marble.shade
  F.box(u - 0.012, u + 0.012, v, v + 0.02, z, z + h, col, null)
  for (let k = 0; k < 5; k++)
    for (const s of [-1, 1]) {
      const y = z + h * (0.12 + k * 0.17)
      flat(
        F,
        [
          [u, y],
          [u + s * 0.1, y + 0.03],
          [u + s * 0.17, y + 0.12],
          [u + s * 0.06, y + 0.09],
        ],
        v + 0.018,
        col,
      )
    }
}

/** A marble altar on a square of travertine paving, `half` to a side, laurel carved on its front. */
function marbleAltar(F: Frame, half: number) {
  const { face, shade } = STONE.travertine
  F.box(-half, half, -half, half, -1, 0.12, face, shade)
  F.box(-0.78, 0.78, -0.66, 0.66, 0.12, 0.3, STONE.marble.shade)
  altar(F.sub(0, 0, 0, 0.3), 0, 0, 1.1, 0.86, 1.08, STONE.marble.face)
  for (const s of [-1, 1]) laurel(F, s * 0.26, 0.435, 0.56, 0.56)
}

/** A shrine with a record of its own (pipeline designs/city.ts). */
export interface Compitum {
  form: 'chapel' | 'altar' | 'mercury' | 'old'
}

/**
 * - `chapel`: the Compitum Acilium.
 * - `altar`: the vicus Aescleti's, its altar on its paving before a small chapel.
 * - `mercury`: by S. Martino ai Monti, a podium faced in marble; behind it the base of a statue
 *   of Mercury; and behind that the old altar of travertine, `old` alone before.
 */
export function compitum(F: Frame, d: Compitum) {
  if (d.form === 'chapel') return chapel(F, 'marble')
  if (d.form === 'altar') {
    marbleAltar(F.sub(0, 1.5), 1.45)
    return chapel(F.sub(0, -1.7), 'marble')
  }
  const { face, shade } = STONE.travertine
  const back = F.sub(0, -3.1)
  back.box(-0.95, 0.95, -0.95, 0.95, -1, 0.12, shade)
  altar(back.sub(0, 0, 0, 0.12), 0, 0, 1.25, 1.25, 1.05, face)
  if (d.form === 'old') return
  const { face: white, shade: grey } = STONE.marble
  // The podium, 4 by 5 m, with a step round it.
  F.box(-2.2, 2.2, -0.7, 4.2, -1, 0.18, shade)
  F.box(-2, 2, -0.5, 4, 0.18, 1, white, grey)
  F.box(-2.08, 2.08, -0.58, 4.08, 0.86, 1, white, grey, true)
  // Mercury on his base, looking out over it.
  F.box(-0.52, 0.52, -1.85, -0.95, -1, 0.2, grey)
  F.box(-0.42, 0.42, -1.75, -1.05, 0.2, 1.7, white, grey)
  F.box(-0.5, 0.5, -1.83, -0.97, 1.7, 1.84, white, grey, true)
  athlete(F, 0, -1.4, 1.84, 1.75, white, 0)
}

function chapel(F: Frame, stone: 'stucco' | 'marble' = 'stucco') {
  const { face, shade } = STONE[stone]
  const [w, d, h] = [2.38 / 2, 2.8, 1.4]
  // From the back of the podium at v0 to its front at v1; the steps before it, between two cheeks.
  const [v0, v1] = [-2, -2 + d]
  const foot = v1 + 1.25
  F.box(-w, w, v0, v1, -1, h, face, shade)
  F.box(-w - 0.06, w + 0.06, v0 - 0.06, v1 + 0.06, -1, 0.16, PART.tufaGrey, PART.tufaGrey)
  F.box(-w - 0.07, w + 0.07, v0 - 0.07, v1 + 0.07, h - 0.13, h, face, shade, true)
  const n = 4
  for (let k = 0; k < n; k++)
    F.box(
      -0.72,
      0.72,
      v1,
      foot - ((foot - v1) * k) / n,
      k ? (h * k) / (n + 1) : -0.5,
      (h * (k + 1)) / (n + 1),
      shade,
    )
  for (const s of [-1, 1])
    F.box(
      s < 0 ? -w : 0.72,
      s < 0 ? -0.72 : w,
      v1,
      foot - 0.35,
      -0.5,
      h * 0.72,
      face,
      shade,
    )
  // The cella, more wide than deep, open at the front, with the two Lares inside.
  const cella = v0 + 1.56
  const top = h + 2.15
  F.box(-w + 0.06, w - 0.06, v0 + 0.06, v0 + 0.26, h, top, face, null)
  for (const s of [-1, 1])
    F.box(
      s < 0 ? -w + 0.06 : w - 0.26,
      s < 0 ? -w + 0.26 : w - 0.06,
      v0 + 0.26,
      cella,
      h,
      top,
      face,
      null,
    )
  F.box(-w + 0.26, w - 0.26, v0 + 0.26, v0 + 0.29, h + 0.02, top, RED, null)
  F.box(-w + 0.3, w - 0.3, v0 + 0.29, v0 + 0.62, h, h + 0.5, face, shade)
  for (const s of [-1, 1]) figure(F, s * 0.38, v0 + 0.46, h + 0.5, 0.82)
  for (const s of [-1, 1])
    F.column(s * (w - 0.24), v1 - 0.22, 0.27, h, 2.15, 'tuscan', face)
  F.entablature(-w + 0.05, w - 0.05, v0 + 0.05, v1 - 0.05, top, 0.36, face, 0.14)
  F.roof(-w, w, v0, v1, top + 0.36, {
    along: 'v',
    tiles: C.roofTemple,
    gable: face,
    pitch: 0.3,
    acroteria: false,
  })
}

/** A bronze Lar a few feet high, in the round. */
function figure(F: Frame, u: number, v: number, z: number, h: number) {
  F.drum(u, v, h * 0.07, h * 0.06, z, z + h * 0.36, 6, PART.bronze, null)
  F.drum(
    u,
    v,
    h * 0.17,
    h * 0.08,
    z + h * 0.32,
    z + h * 0.58,
    8,
    PART.bronze,
    null,
    0,
    Math.PI * 2,
    true,
  )
  F.drum(
    u,
    v,
    h * 0.08,
    h * 0.11,
    z + h * 0.58,
    z + h * 0.8,
    8,
    PART.bronze,
    PART.bronze,
    0,
    Math.PI * 2,
    true,
  )
  F.drum(u, v, h * 0.05, h * 0.05, z + h * 0.8, z + h * 0.97, 6, PART.bronze)
}
