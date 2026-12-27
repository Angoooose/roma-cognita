/**
 * Ground that changes inside the map's years (pipeline dug.ts): patches of new heights
 * over the plate's one ground, each laid for its own years. The terrain, what is drawn on
 * it and what is picked on it all read the one set of heights this keeps, so a change
 * reaches them all at once.
 */
export interface GroundChange {
  id: string
  years: [number, number]
  col: number
  row: number
  width: number
  height: number
  /** Heights over the sea, centimetres, row by row from the north; 0 where it is as it was. */
  cm: number[]
}

/** Calls `each` with every texel a change moves, its index in a grid `across` wide, and its new height, metres. */
export function eachMoved(
  { col, row, width, height, cm }: GroundChange,
  across: number,
  each: (k: number, metres: number) => void,
) {
  for (let r = 0; r < height; r++)
    for (let c = 0; c < width; c++) {
      const z = cm[r * width + c]
      if (z) each((row + r) * across + col + c, z / 100)
    }
}

/** The plate's heights as they are in the year shown. */
export class DatedGround {
  private readonly was: Map<number, number>[]
  private laid: boolean[]
  private readonly heights: Float32Array
  private readonly across: number
  readonly changes: GroundChange[]

  /** Over `heights`, `across` a row, which it changes in place; `changes` the earliest first. */
  constructor(heights: Float32Array, across: number, changes: GroundChange[]) {
    this.heights = heights
    this.across = across
    this.changes = changes
    this.was = changes.map(() => new Map())
    this.laid = changes.map(() => false)
  }

  /**
   * Lays the ground of a year, telling `moved` of each texel that is not as it was; true
   * if any is.
   */
  show(year: number, moved: (k: number, metres: number) => void) {
    const now = this.changes.map(({ years: [a, z] }) => a <= year && year <= z)
    if (now.every((on, i) => on === this.laid[i])) return false
    const touched = new Set<number>()
    // Taken up the last first, so each uncovers what it was laid over.
    for (let i = this.changes.length - 1; i >= 0; i--) {
      for (const [k, z] of this.was[i]) {
        this.heights[k] = z
        touched.add(k)
      }
      this.was[i].clear()
    }
    this.changes.forEach((c, i) => {
      if (now[i])
        eachMoved(c, this.across, (k, z) => {
          this.was[i].set(k, this.heights[k])
          this.heights[k] = z
          touched.add(k)
        })
    })
    this.laid = now
    for (const k of touched) moved(k, this.heights[k])
    return true
  }
}
