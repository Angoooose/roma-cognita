import * as THREE from 'three/webgpu'
import { planTextures, planUniforms } from './shading.ts'
import { fieldUniforms, GROUND } from './fields.ts'
import type { Evidence } from './evidence.ts'
import { freeOnceUploaded, release } from '../uploaded.ts'
import { DatedGround, type GroundChange } from './dug.ts'
import type { PlateFrame } from '../terrain/meshWorker.ts'

/**
 * The plan of Rome (DESIGN.md §7.7): loads the board the model stands on (the
 * plate's fields and the smoothed ground, baked by `npm run rome -w pipeline`), finds
 * the monument under a point for picking, and says how close the camera may come.
 * The board is drawn by the terrain (shading.ts), the buildings by ModelLayer, the
 * names by the place and label layers, since every monument is a place.
 */
interface Outline {
  id: string
  years: [number, number]
  /** From which years its form is guessed or known, the earliest first. */
  forms: { from: number; guessed: boolean }[]
  /** Plane metres: polygons of rings, outer first. */
  rings: [number, number][][][]
  box: [number, number, number, number]
}

/** The smoothed ground in metres on the plate's grid as it is in the year shown (dug.ts), row 0 the north edge. */
export interface Ground {
  heights: Float32Array
  width: number
  height: number
  /** The grid's west and north edges, plane metres, and its texel. */
  x0: number
  y1: number
  texel: number
  /** What of it changes inside the map's years. */
  changes: GroundChange[]
}

/** Below this scale (m per CSS px) a click inside a monument's outline picks it. */
export const PLAN_MPP = 24

/** The camera's closest distance over the model, metres: near enough to see its doors and windows. */
const CLOSE_IN_M = 250

export class PlanLayer {
  private outlines: Outline[] = []
  private byId = new Map<string, Outline>()
  /** The plate's rectangle, plane metres: x0, y0, x1, y1. */
  private plate: [number, number, number, number] | null = null
  /** Round the plan's outlines, anticlockwise (`beyond`). */
  private hull: Pt[] = []
  /** The smoothed ground, for the model's own ground mesh (ModelLayer). */
  ground: Ground | null = null
  /** The same, by year, over the texture the shaders read. */
  private dated: DatedGround | null = null

  async load() {
    const meta = await fetch('/rome/plan.json')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
    if (!meta) return
    const [fields, ground] = await Promise.all([
      Promise.all([0, 1, 2].map((i) => loadField(`/rome/plate-${i}.png`))),
      loadGround('/rome/ground.png'),
    ])
    if (fields.some((t) => !t) || !ground) return
    fields.forEach((t, i) => (planTextures.plate[i].value = t!))
    planTextures.ground.value = ground.texture
    const pl = meta.plate
    this.ground = {
      heights: ground.heights,
      width: pl.width,
      height: pl.height,
      x0: pl.x0,
      y1: pl.y0 + pl.height * pl.texel,
      texel: pl.texel,
      changes: pl.changes ?? [],
    }
    this.dated = new DatedGround(ground.heights, pl.width, this.ground.changes)
    this.frame = {
      x0: pl.x0,
      y1: pl.y0 + pl.height * pl.texel,
      texel: pl.texel,
      width: pl.width,
      height: pl.height,
      reachClamp: pl.reachClamp,
      changes: this.ground.changes,
    }
    planUniforms.plateOrigin.value.set(pl.x0, pl.y0 + pl.height * pl.texel)
    planUniforms.plateSize.value.set(pl.width * pl.texel, pl.height * pl.texel)
    planUniforms.plateTexels.value.set(pl.width, pl.height)
    planUniforms.streetClamp.value = pl.streetClamp
    if (pl.laterWaysFrom !== undefined) planUniforms.laterWaysFrom.value = pl.laterWaysFrom
    if (pl.square) {
      planUniforms.squareClamp.value = pl.square.clamp
      planUniforms.squareAxis.value.set(pl.square.axis[0], pl.square.axis[1])
      const trav = pl.square.paving.find(
        (ph: { stone: string }) => ph.stone === 'travertine',
      )
      if (trav) planUniforms.travertineFrom.value = trav.from
    }
    planUniforms.plateClamps.value.set(0, pl.cityClamp, pl.riverClamp, pl.reachClamp)
    // The country (fields.ts): its reach and clamps, and the recorded grounds' years.
    const fl = pl.fields
    fieldUniforms.reach.value = fl.reach
    fieldUniforms.edgeClamp.value = fl.edgeClamp
    fieldUniforms.laneClamp.value = fl.laneClamp
    const slots = fieldUniforms.grounds.array as THREE.Vector4[]
    const angles = fieldUniforms.groundAngles.array as number[]
    fl.grounds.forEach(
      (
        g: {
          kind: keyof typeof GROUND
          years: [number, number]
          prior: number
          angle: number
        },
        k: number,
      ) => {
        slots[k + 1].set(g.years[0], g.years[1], g.prior, GROUND[g.kind])
        angles[k + 1] = g.angle
      },
    )
    this.plate = [pl.x0, pl.y0, pl.x0 + pl.width * pl.texel, pl.y0 + pl.height * pl.texel]
    this.outlines = meta.outlines.map((o: Omit<Outline, 'box'>) => {
      const pts = o.rings.flat(2)
      return {
        id: o.id,
        years: o.years,
        // A browser may still hold a plan.json baked without them.
        forms: o.forms ?? [],
        rings: o.rings,
        box: [
          Math.min(...pts.map((p) => p[0])),
          Math.min(...pts.map((p) => p[1])),
          Math.max(...pts.map((p) => p[0])),
          Math.max(...pts.map((p) => p[1])),
        ],
      }
    })
    for (const o of this.outlines) if (!this.byId.has(o.id)) this.byId.set(o.id, o)
    // Not the recorded grounds, some of which reach out past what the plate's own hull is
    // drawn round (pipeline plate.ts), so this one lies within that.
    const grounds = new Set(fl.grounds.map((g: { id: string }) => g.id))
    this.hull = convexHull(
      this.outlines.filter((o) => !grounds.has(o.id)).flatMap((o) => o.rings.flat(2)),
    )
    planUniforms.loaded.value = 1
  }

  /** Lays the ground of a year; true if it is not the last one's. */
  setYear(year: number) {
    const texture = planTextures.ground.value as THREE.DataTexture
    const half = texture.image.data as unknown as Uint16Array
    const moved = this.dated?.show(year, (k, metres) => {
      half[k] = THREE.DataUtils.toHalfFloat(metres)
    })
    if (moved) texture.needsUpdate = true
    return !!moved
  }

  /**
   * How far a plane point lies beyond everything on the plan, metres: at least as far as
   * the plate's own reach has it (shading.ts `reachAt`). Infinity while there is no plan.
   */
  beyond(x: number, y: number) {
    const h = this.hull
    if (h.length < 3) return Infinity
    let [d, outside] = [Infinity, false]
    for (let i = 0; i < h.length; i++) {
      const [[ax, ay], [bx, by]] = [h[i], h[(i + 1) % h.length]]
      const [ux, uy] = [bx - ax, by - ay]
      if (ux * (y - ay) - uy * (x - ax) < 0) outside = true
      const t = ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy)
      const k = Math.min(1, Math.max(0, t))
      d = Math.min(d, Math.hypot(x - ax - ux * k, y - ay - uy * k))
    }
    return outside ? d : 0
  }

  /**
   * How close the camera may come over a plane point: CLOSE_IN_M over the plate,
   * whose model holds up to ~1 m/px where the terrain's texels do not, easing back to
   * `normal` over the first 1.5 km outside it.
   */
  minDistanceAt(x: number, y: number, normal: number) {
    if (!this.plate) return normal
    const [x0, y0, x1, y1] = this.plate
    const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1))
    const t = Math.min(1, d / 1500)
    return CLOSE_IN_M + (normal - CLOSE_IN_M) * t * t * (3 - 2 * t)
  }

  /** The plate's grid, once loaded. */
  frame: PlateFrame | null = null

  /**
   * Whether a plane point is inside a monument's outline, in any year; undefined where
   * it has no outline on the plan.
   */
  covers(id: string, x: number, y: number): boolean | undefined {
    const o = this.byId.get(id)
    if (!o) return undefined
    return (
      x >= o.box[0] &&
      x <= o.box[2] &&
      y >= o.box[1] &&
      y <= o.box[3] &&
      o.rings.some((poly) => poly.reduce((c, ring) => c !== inRing(x, y, ring), false))
    )
  }

  /** How the form of a recorded thing on the plan is known in `year`; undefined off it. */
  formOf(id: string, year: number): Evidence | undefined {
    const now = this.byId
      .get(id)
      ?.forms.filter((f) => f.from <= year)
      .pop()
    return now && (now.guessed ? 'guessed' : 'known')
  }

  /** The id of the monument standing at a plane point in `year`, smallest first. */
  pick(x: number, y: number, year: number): string | null {
    const hits = this.outlines.filter(
      (o) =>
        o.years[0] <= year &&
        year <= o.years[1] &&
        x >= o.box[0] &&
        x <= o.box[2] &&
        y >= o.box[1] &&
        y <= o.box[3] &&
        o.rings.some((poly) => poly.reduce((c, ring) => c !== inRing(x, y, ring), false)),
    )
    const size = (o: Outline) => (o.box[2] - o.box[0]) * (o.box[3] - o.box[1])
    return hits.sort((a, b) => size(a) - size(b))[0]?.id ?? null
  }
}

type Pt = [number, number]

/** The convex hull of some points, anticlockwise (Andrew's monotone chain). */
function convexHull(points: Pt[]): Pt[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (pts: Pt[]) => {
    const out: Pt[] = []
    for (const p of pts) {
      while (out.length > 1) {
        const [a, b] = out.slice(-2)
        if ((b[0] - a[0]) * (p[1] - a[1]) > (b[1] - a[1]) * (p[0] - a[0])) break
        out.pop()
      }
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}

function inRing(x: number, y: number, ring: [number, number][]) {
  let c = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

/** Rows of the ground decoded at a time. */
const STRIP = 256

async function bitmapOf(url: string) {
  const res = await fetch(url)
  if (!res.ok) return null
  return createImageBitmap(await res.blob(), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  })
}

/** A field image: data, not colour — no colour management, no premultiplication. */
async function loadField(url: string) {
  try {
    const bitmap = await bitmapOf(url)
    if (!bitmap) return null
    const tex = freeOnceUploaded(new THREE.Texture(bitmap))
    tex.colorSpace = THREE.NoColorSpace
    tex.flipY = false
    tex.premultiplyAlpha = false
    tex.minFilter = THREE.LinearFilter
    tex.magFilter = THREE.LinearFilter
    tex.generateMipmaps = false
    tex.needsUpdate = true
    return tex
  } catch {
    return null
  }
}

/**
 * The smoothed ground: centimetres over two bytes, decoded here into a half-float
 * texture of metres, since interpolating the two bytes separately would terrace it.
 */
async function loadGround(url: string) {
  try {
    const bitmap = await bitmapOf(url)
    if (!bitmap) return null
    const { width, height } = bitmap
    const heights = new Float32Array(width * height)
    const h = new Uint16Array(heights.length)
    // A strip at a time: whole, its pixels would be held three times over.
    const canvas = new OffscreenCanvas(width, Math.min(height, STRIP))
    const ctx = canvas.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true })!
    ctx.globalCompositeOperation = 'copy'
    for (let top = 0; top < height; top += STRIP) {
      const rows = Math.min(STRIP, height - top)
      ctx.drawImage(bitmap, 0, -top)
      const px = ctx.getImageData(0, 0, width, rows).data
      for (let i = 0, k = top * width; i < rows * width; i++, k++) {
        heights[k] = (px[i * 4] * 256 + px[i * 4 + 1]) / 100
        h[k] = THREE.DataUtils.toHalfFloat(heights[k])
      }
      release(px)
    }
    bitmap.close()
    const tex = new THREE.DataTexture(
      h,
      width,
      height,
      THREE.RedFormat,
      THREE.HalfFloatType,
    )
    tex.colorSpace = THREE.NoColorSpace
    tex.minFilter = tex.magFilter = THREE.LinearFilter
    tex.generateMipmaps = false
    tex.needsUpdate = true
    return { texture: tex, heights }
  } catch {
    return null
  }
}
