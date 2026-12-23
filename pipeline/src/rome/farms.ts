/**
 * The farmhouses the generated ones round Rome are built as. No farmhouse of these years
 * within ten kilometres of the city could be read with its plan and measures, so the plans
 * and sizes are of the nearest ones excavated, in Etruria, the Ager Capenas and Apulia
 * (data/sources.yaml `rathbone-2008`, `rossiter-1977`). Which stood where is a guess, and
 * so is the mix: surveys of the country round Rome find about two farms to a villa.
 *
 * A farm is laid out in its own frame: `u` to the right along its front, `v` back from
 * its front, metres, from its front left corner. model.ts finds it a site.
 */
import { LOT_KIND, ROOF } from './city.ts'

type Pt = [number, number]
type Side = 'front' | 'right' | 'back' | 'left'

export type FarmKind = 'hut' | 'cottage' | 'yard' | 'court' | 'villa'

/** One building of a farm: a box, the side its doors are on, and how it is roofed. */
export interface FarmRange {
  box: [u0: number, u1: number, v0: number, v1: number]
  faces: Side
  h: number
  kind: number
  roof: number
}

export interface Farm {
  kind: FarmKind
  w: number
  l: number
  ranges: FarmRange[]
  /** Yard walls, each from one point to the next, and their height. */
  walls: [Pt, Pt, number][]
  /** Its yard's floor: a box. */
  yard?: [number, number, number, number]
  /** A pond in the yard "like a little fish pond" (Varro 1.13): its middle and radius. */
  pond?: [number, number, number]
  /** A round threshing floor outside, its middle and radius, and the straw stacks by it. */
  threshing?: [number, number, number]
  stacks: [number, number, number][]
  /** The most the ground may fall across it, metres. */
  fall: number
}

/** The share of each type: inferred. */
const MIX: [FarmKind, number][] = [
  ['cottage', 0.32],
  ['yard', 0.3],
  ['court', 0.24],
  ['villa', 0.14],
]

/** How far a porch reaches into the wall behind it, metres. */
export const PORCH_IN = 0.15

/** Cato's yard wall is five feet high under a coping of one (On Agriculture 15). */
const YARD_WALL = 1.78

export function farmKind(roll: number): FarmKind {
  let left = roll
  return MIX.find(([, share]) => (left -= share) < 0)?.[0] ?? 'cottage'
}

export function layFarm(kind: FarmKind, rand: () => number, fit?: Pt): Farm {
  const between = (a: number, b: number) => a + (b - a) * rand()
  const farm: Farm = { kind, w: 0, l: 0, ranges: [], walls: [], stacks: [], fall: 1.3 }
  const range = (
    box: FarmRange['box'],
    faces: Side,
    h: number,
    roof: number = ROOF.along,
    k: number = LOT_KIND.suburb,
  ) => farm.ranges.push({ box, faces, h, kind: k, roof })
  const size = (w: number, l: number) => {
    farm.w = Math.min(w, fit?.[0] ?? w)
    farm.l = Math.min(l, fit?.[1] ?? l)
    return [farm.w, farm.l]
  }

  if (kind === 'hut') {
    // A shed in the fields: one room of clay walls under a steep thatched roof, 7 by 6 or
    // 8 by 8 m where one was dug (Bowes 2011).
    const [w, l] = size(between(4.5, 7), between(4, 5.5))
    range([0, w, 0, l], 'front', between(1.9, 2.2), ROOF.hip, LOT_KIND.hut)
  } else if (kind === 'cottage') {
    // One range, a plain rectangle: 11 by 5 m with two doors on the Monte Forco ridge,
    // 9 by 4 m round Sutrium, with "a home-made lean-to" outside (Rathbone 2008).
    const [w, l] = size(between(9, 12), between(4.4, 5.6))
    range([0, w, 0, l], 'front', between(2.7, 3.2))
    if (rand() < 0.6) {
      const right = rand() < 0.5
      const d = between(2.4, 3.2)
      if (right) range([w, w + d, 0.4, l - 0.4], 'left', 1.7, ROOF.lean)
      else range([-d, 0, 0.4, l - 0.4], 'right', 1.7, ROOF.lean)
    }
  } else if (kind === 'yard') {
    // "A row of domestic rooms, perhaps with a second storey, was flanked by a part-roofed
    // court for stabling animals and storage", 9–12 by 15 m or more, near Luna (Rathbone).
    const [w, l] = size(between(14, 18), between(13, 17))
    const d = between(5, 5.8)
    const h = between(2.9, 3.3)
    const v = l - d
    if (rand() < 0.45) {
      // Rooms over one end of the row.
      const cut = w * between(0.35, 0.5)
      const [a, b] = rand() < 0.5 ? [h + 2.7, h] : [h, h + 2.7]
      range([0, cut, v, l], 'front', a)
      range([cut, w, v, l], 'front', b)
    } else range([0, w, v, l], 'front', h)
    const left = rand() < 0.5
    const s = between(3.6, 4.4)
    if (left) range([0, s, 0.3, v], 'right', 2.4)
    else range([w - s, w, 0.3, v], 'left', 2.4)
    farm.yard = [0, w, 0, v]
    const gate = left ? (s + w) / 2 : (w - s) / 2
    farm.walls.push([[0, 0], [gate - 1.5, 0], YARD_WALL])
    farm.walls.push([[gate + 1.5, 0], [w, 0], YARD_WALL])
    farm.walls.push(left ? [[w, 0], [w, v], YARD_WALL] : [[0, 0], [0, v], YARD_WALL])
  } else if (kind === 'court') {
    // Two long ranges either side of a narrow court, one with a second storey: 22.6 by
    // 17.3 m at Sambuco near Blera; 21 by 19 m at Posta Crusta (Rossiter; Rathbone).
    const [w, l] = size(between(17, 20), between(20, 23.5))
    const a = between(5.8, 6.6)
    const b = between(5.2, 6)
    const d = between(5, 5.8)
    const h = between(3, 3.4)
    const [hl, hr] = rand() < 0.5 ? [h + 2.8, h] : [h, h + 2.8]
    range([0, a, 0, l], 'right', hl)
    range([w - b, w, 0, l], 'left', hr)
    range([a, w - b, l - d, l], 'front', h - 0.3)
    farm.yard = [a, w - b, 0, l - d]
    const m = (a + w - b) / 2
    farm.walls.push([[a, 0.3], [m - 1.4, 0.3], 2.5], [[m + 1.4, 0.3], [w - b, 0.3], 2.5])
    farm.pond = [m, (l - d) * 0.62, 0.9]
  } else {
    // A square of ranges round a court, 36 by 35.5 m at Selvasecca near Blera, with a long
    // barn on one side; its best rooms behind a porch along the front.
    const [w, l] = size(between(29, 36), between(27, 34))
    const f = between(7, 8)
    const s = between(6, 7)
    const barn = between(7, 8)
    const h = between(3.7, 4.2)
    const p = 2.8
    farm.fall = 2.4
    range([0, w, p, p + f], 'front', h + 0.9)
    // The porch's own back wall is just inside the house's, whose doors show.
    farm.ranges.push({
      box: [0, w, 0, p + PORCH_IN],
      faces: 'back',
      h: 2.9,
      kind: LOT_KIND.walk,
      roof: ROOF.lean,
    })
    range([0, s, p + f, l - barn], 'right', h - 0.4)
    range([w - s, w, p + f, l - barn], 'left', h - 0.4)
    range([0, w, l - barn, l], 'front', h)
    // Pigeons were kept "in turribus" (Varro 3.3.6): a few have a tower.
    if (rand() < 0.3) {
      const t = 5.2
      const u = rand() < 0.5 ? 0 : w - t
      range([u, u + t, l, l + t], 'back', 8.4, ROOF.hip)
    }
    farm.yard = [s, w - s, p + f, l - barn]
    farm.pond = [w / 2, (p + f + l - barn) / 2, 1.7]
  }

  // "The threshing floor should be on high ground", "preferably round" (Varro 1.51), with
  // the straw stacked beside it.
  const { w, l } = farm
  const share = { hut: 0, cottage: 0.3, yard: 0.6, court: 0.85, villa: 0.9 }[kind]
  if (!fit && rand() < share) {
    const r = kind === 'cottage' ? between(2.8, 3.6) : between(4, 5.6)
    const s = rand() < 0.5 ? -1 : 1
    const u = s < 0 ? -r - 5 : w + r + 5
    const v = l * between(0.3, 0.8)
    farm.threshing = [u, v, r]
    farm.stacks.push([u + s * (r + 2.6), v + between(-1, 2), between(1.5, 2)])
    if (rand() < 0.5) farm.stacks.push([u + between(-1, 1), v + r + 2.8, between(1.3, 1.8)])
  }
  return farm
}

/**
 * A range's corners as a lot has them: from the front left of the side its doors are on,
 * counter-clockwise, `v` back from the farm's front.
 */
export function rangeCorners({ box: [u0, u1, v0, v1], faces }: FarmRange): Pt[] {
  const c: Pt[] = [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1],
  ]
  const first = { front: 0, right: 1, back: 2, left: 3 }[faces]
  return [0, 1, 2, 3].map((k) => c[(first + k) % 4])
}
