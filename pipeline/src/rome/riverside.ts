/**
 * The Tiber's banks round the model of Rome (DESIGN.md §7.7): the course its current
 * follows, and what grows beside it.
 *
 * What the sources give is in the river's record (`tiberis`, data/places/rome.yaml): the
 * bank runs from where the ground first slopes down to the water, and lay open to
 * whoever moored, dried nets or tied a rope to the trees that grew on it (Digest
 * 1.8.5, 43.12.3); reeds and poplars stood by the river (Vergil, _Aeneid_ 8.31–34), and
 * willow and reeds on its wet ground (Ovid, _Fasti_ 6.405–406). So fields stop at the top of
 * the bank, and between them and the water is grass, reeds and trees. How wide that
 * strip was and where each tree stood nobody recorded: both are generated.
 */
import { hash, noise, TREE, type Grid, type Tree } from './fields.ts'

type Pt = [number, number]

/** How far from the water the bank's trees and reeds stand, metres. */
const REEDS_M = [0.5, 5.5] as const
const TREES_M = [6, 19] as const
/**
 * How likely a clump of reeds is, of the `CLUMPS` tried in each of the bank's texels, and a
 * tree in a texel, where they grow thickest.
 */
const CLUMPS = 4
const REEDS = 0.95
const TREES = 0.2
/** The share of poplars among its trees; the rest are willows. */
const POPLARS = 0.22

const ALWAYS: [number, number] = [-100000, 100000]

/**
 * What stands on the banks: reeds in beds along the water's edge, willows and poplars
 * up the bank behind, thick in one stretch and thin in the next.
 */
export function bankPlants(
  g: Grid,
  /** Signed distance to the river, metres. */
  water: Float32Array,
  /** Whether a plant may stand at a point; `tree`, not only reeds. */
  free: (p: Pt, tree: boolean) => boolean,
): Tree[] {
  const plants: Tree[] = []
  for (let i = 0; i < water.length; i++) {
    const d = water[i]
    if (d < REEDS_M[0] || d > TREES_M[1]) continue
    const [c, r] = [i % g.width, Math.floor(i / g.width)]
    const at: Pt = [
      g.x0 + (c + 0.5 + (hash(c, r, 31) - 0.5) * 0.9) * g.texel,
      g.y1 - (r + 0.5 + (hash(c, r, 32) - 0.5) * 0.9) * g.texel,
    ]
    if (d < REEDS_M[1]) {
      const bed = rise(noise(at[0] / 85, at[1] / 85, 91), 0.45, 0.62)
      for (let k = 0; k < CLUMPS; k++) {
        const p: Pt = [
          at[0] + (hash(c + k * 7919, r, 38) - 0.5) * g.texel,
          at[1] + (hash(c + k * 7919, r, 39) - 0.5) * g.texel,
        ]
        if (hash(c + k * 7919, r, 33) > bed * REEDS || !free(p, false)) continue
        const size = 0.7 + hash(c + k * 7919, r, 34) * 0.6
        plants.push({ x: p[0], y: p[1], r: size, kind: TREE.reeds, years: ALWAYS })
      }
    } else if (d > TREES_M[0]) {
      const stand = 0.08 + rise(noise(at[0] / 130, at[1] / 130, 92), 0.45, 0.7)
      if (hash(c, r, 35) > stand * TREES || !free(at, true)) continue
      const poplar = hash(c, r, 36) < POPLARS
      plants.push({
        x: at[0],
        y: at[1],
        r: (poplar ? 3 : 2.4) + hash(c, r, 37) * 1.8,
        kind: poplar ? TREE.poplar : TREE.willow,
        years: ALWAYS,
      })
    }
  }
  return plants
}

/** Metres between the course's points, and how far each is averaged with its neighbours. */
const COURSE_STEP_M = 20
const COURSE_SMOOTH_M = 60
/** How far past the grid the course is kept, metres. */
const COURSE_PAST_M = 400

/**
 * The river's course over the grid, downstream, in even steps: the line the engine lays
 * the current's streaks along, and reads the bends from (engine river.ts).
 */
export function courseOver(line: Pt[], g: Grid): Pt[] {
  const inside = ([x, y]: Pt) =>
    x > g.x0 - COURSE_PAST_M &&
    x < g.x0 + g.width * g.texel + COURSE_PAST_M &&
    y < g.y1 + COURSE_PAST_M &&
    y > g.y1 - g.height * g.texel - COURSE_PAST_M
  const even: Pt[] = []
  let left = 0
  for (let k = 0; k + 1 < line.length; k++) {
    const [[ax, ay], [bx, by]] = [line[k], line[k + 1]]
    const L = Math.hypot(bx - ax, by - ay)
    let t = left
    for (; t < L; t += COURSE_STEP_M)
      even.push([ax + ((bx - ax) * t) / L, ay + ((by - ay) * t) / L])
    left = t - L
  }
  const first = even.findIndex(inside)
  if (first < 0) return []
  const last = even.findLastIndex(inside)
  const reach = Math.round(COURSE_SMOOTH_M / COURSE_STEP_M)
  return even.slice(first, last + 1).map((_, k) => {
    const near = even.slice(Math.max(0, first + k - reach), first + k + reach + 1)
    return [
      near.reduce((s, p) => s + p[0], 0) / near.length,
      near.reduce((s, p) => s + p[1], 0) / near.length,
    ]
  })
}

function rise(v: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
