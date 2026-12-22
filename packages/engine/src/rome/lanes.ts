/**
 * The lanes of the generated city (pipeline city.ts), as a field of how far a point of
 * the ground lies from the middle of the nearest: the trodden earth between the houses
 * is worn along them (shading.ts). The paved streets are the plate's.
 */
export interface LaneField {
  /** Metres to the nearest lane's middle, 0–255 over 0–`LANE_CLAMP_M`; rows run north. */
  data: Uint8Array
  /** Its south-west corner, plane metres, and its size in texels. */
  x0: number
  y0: number
  nx: number
  ny: number
}

/** A texel's side, metres: the narrowest lane is 3 m wide. */
export const LANE_TEXEL_M = 2
export const LANE_CLAMP_M = 12

/** How near its middle a lane's houses stand, about, metres: the side of the squares they are counted in. */
const BESIDE_M = 4
/** The longest gap between the houses along a lane it is still worn across, metres. */
const GAP_M = 24
/** How far apart it is looked for whether a lane has houses, metres. */
const STEP_M = 3

/**
 * The stretches of the lanes with houses beside them: none are worn across a market or
 * another open ground, where the city's plan has lanes but nothing is built on them.
 * `houses` are their walls, each side from one corner to the next, plane metres.
 */
export function builtLanes(
  lanes: number[][][],
  houses: Iterable<[number[], number[]]>,
): number[][][] {
  const cell = (v: number) => Math.floor(v / BESIDE_M)
  const key = (x: number, y: number) => x * 2 ** 24 + y
  const built = new Set<number>()
  for (const [a, b] of houses) {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / BESIDE_M))
    for (let s = 0; s <= n; s++) {
      const [x, y] = [0, 1].map((c) => cell(a[c] + ((b[c] - a[c]) * s) / n))
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) built.add(key(x + i, y + j))
    }
  }
  const out: number[][][] = []
  for (const l of lanes) {
    let run: number[][] = []
    // The points since the last with a house by it, and how far they reach.
    let gap: number[][] = []
    let reach = 0
    const end = () => {
      if (run.length > 1) out.push(run)
      run = []
      gap = []
      reach = 0
    }
    for (let k = 0; k + 1 < l.length; k++) {
      const [a, b] = [l[k], l[k + 1]]
      const L = Math.hypot(b[0] - a[0], b[1] - a[1])
      const n = Math.max(1, Math.ceil(L / STEP_M))
      for (let s = k ? 1 : 0; s <= n; s++) {
        const p = [a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n]
        reach += L / n
        if (built.has(key(cell(p[0]), cell(p[1])))) {
          if (run.length && reach > GAP_M) end()
          run.push(...gap, p)
          gap = []
          reach = 0
        } else if (run.length) gap.push(p)
      }
    }
    end()
  }
  return out
}

export function laneField(lanes: number[][][]): LaneField {
  const [T, R] = [LANE_TEXEL_M, LANE_CLAMP_M]
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const l of lanes)
    for (const [x, y] of l) {
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    }
  if (x0 > x1) return { data: new Uint8Array([255]), x0: 0, y0: 0, nx: 1, ny: 1 }
  // Its edge is out of every lane's reach, so it can be held on past it.
  x0 -= R + T
  y0 -= R + T
  const nx = Math.ceil((x1 + R + T - x0) / T)
  const ny = Math.ceil((y1 + R + T - y0) / T)
  const data = new Uint8Array(nx * ny).fill(255)
  for (const l of lanes)
    for (let k = 0; k + 1 < l.length; k++) {
      const [[ax, ay], [bx, by]] = [l[k], l[k + 1]]
      const [dx, dy] = [bx - ax, by - ay]
      const L2 = dx * dx + dy * dy || 1
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - x0) / T))
      const i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + R - x0) / T))
      const j0 = Math.max(0, Math.floor((Math.min(ay, by) - R - y0) / T))
      const j1 = Math.min(ny - 1, Math.ceil((Math.max(ay, by) + R - y0) / T))
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const [px, py] = [x0 + (i + 0.5) * T - ax, y0 + (j + 0.5) * T - ay]
          const t = Math.max(0, Math.min(1, (px * dx + py * dy) / L2))
          const d = Math.hypot(px - dx * t, py - dy * t)
          const v = Math.round((d / R) * 255)
          if (v < data[j * nx + i]) data[j * nx + i] = v
        }
    }
  return { data, x0, y0, nx, ny }
}
