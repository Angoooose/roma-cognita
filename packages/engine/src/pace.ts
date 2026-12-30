/** What the GPU is to draw a frame in while the map moves, ms: a 60 Hz refresh with a little to spare. */
const TARGET_MS = 13.5
/**
 * The least of the screen's pixels a side a moving frame is drawn at: one to a CSS pixel on a
 * fine screen, and most of them on one that has no more than that.
 */
export const leastOn = (pixelRatio: number) => Math.min(0.75, Math.max(0.5, 1 / pixelRatio))
/** How long after the camera last moved the map is drawn whole again, ms: past the gap between two turns of a wheel. */
const REST_MS = 300
/** The share of a frame's time that its size does not change: its vertices, its shadows. */
const FIXED = 0.25
/** Sizes go by steps of this, so the picture does not breathe with every frame's timing. */
const STEP = 0.05
/** How many frames are timed before the size changes. */
const TIMED = 4

/**
 * How finely the map is drawn as it moves. Nearly all that a frame of the city costs is the
 * shading of its pixels, so where the GPU cannot keep up with the screen, a moving frame is
 * drawn at fewer of them and scaled up (rome/miniature.ts), by as much as its time calls
 * for; a map at rest is always drawn whole. The size found is where the next move starts.
 */
export class Pace {
  private share = 0.75
  private least = 0.75
  private movedAt = -Infinity
  private lastDone = -Infinity
  private times: number[] = []

  /** The camera moved. */
  moved(now: number) {
    this.movedAt = now
  }

  /** Whether the camera is on the move. */
  moving(now: number) {
    return now - this.movedAt < REST_MS
  }

  /** The share of the screen's pixels a side to draw a frame at. */
  scale(now: number, pixelRatio: number) {
    this.least = leastOn(pixelRatio)
    return this.moving(now) ? Math.max(this.least, this.share) : 1
  }

  /** The GPU finished a frame, at `scale`, that it was given at `given`. */
  drawn(scale: number, given: number, done: number) {
    const ms = done - Math.max(given, this.lastDone)
    this.lastDone = done
    if (scale !== this.share) return
    this.times.push(ms)
    if (this.times.length < TIMED) return
    // The middle one: a frame that waited for an upload says nothing of its size.
    const [, a, b] = this.times.sort((x, y) => x - y)
    this.times = []
    const mid = (a + b) / 2
    if (mid > TARGET_MS * 0.8 && mid < TARGET_MS * 1.1) return
    const left = (TARGET_MS / mid - FIXED) / (1 - FIXED)
    const next = scale * Math.sqrt(Math.max(0, left))
    // Down as far as it needs, at once; back up a step at a time.
    const to = next > scale ? scale + STEP : Math.floor(next / STEP + 1e-6) * STEP
    this.share = Math.min(1, Math.max(this.least, Math.round(to / STEP) * STEP))
  }
}
