import * as THREE from 'three/webgpu'
import {
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  float,
  max,
  min,
  mix,
  positionGeometry,
  viewportUV,
  smoothstep,
  step,
  uniform,
  uv,
  vec3,
  vec4,
} from 'three/tsl'
import { FADE_MS } from '../politics/PoliticalLayer.ts'
import { loadFont, msdfInk, type FontData } from './msdf.ts'
import { placeUniforms } from './PlaceLayer.ts'

/**
 * Map lettering (DESIGN.md §7.5, §8.2), placed offline (pipeline/src/labels) and drawn
 * here as one mesh of glyph quads per typeface, from multi-channel distance-field
 * atlases:
 *
 * - land names in Cinzel capitals, dark ink with a faint paper halo;
 * - water names in EB Garamond italic, warm gold on the dark sea.
 *
 * Names are sized in metres, so they grow and shrink with what they name, the way a
 * printed map's lettering does; each fades in once it is big enough to read and out
 * again once it is too big to take in. A year change swaps the set of land names: each
 * name that comes or goes fades on its own, in step with the colours under it.
 */

interface Placement {
  /** `plan`: the hills and quarters of the plan of Rome (build/rome/names.json). */
  kind: 'land' | 'water' | 'plan'
  /** The polity a land name belongs to, and the atoms it names. */
  polity?: string
  atoms?: string[]
  font: string
  /** How it is inked (STYLES), when that is not the font's own style. */
  style?: string
  text: string
  years: [number, number][]
  path: [number, number][]
  capHeight: number
  tracking: number
}

/** How each typeface is inked. */
interface FaceStyle {
  ink: THREE.Color
  inkAlpha: number
  halo: THREE.Color
  haloAlpha: number
  /** Ink spread past the outline, px: a printer's gain for hairline faces. */
  gain: number
  /** Halo width, px (msdfInk's default 1.5 when unset). */
  haloPx?: number
  /** Cap heights, in screen pixels, over which names fade in and out. */
  /** Whether names set over this lettering cut it back (land names, not the seas). */
  knockout?: boolean
  /**
   * Set level on the screen about the middle of its path, not laid on the ground, with
   * capitals no higher than this, px.
   */
  uprightPx?: number
  fadeIn: [number, number]
  fadeOut: [number, number]
}

const STYLES: Record<string, FaceStyle> = {
  cinzel: {
    ink: new THREE.Color('#2A241E'),
    inkAlpha: 0.92,
    halo: new THREE.Color('#EDE6D6'),
    haloAlpha: 0.14,
    gain: 0.35,
    knockout: true,
    fadeIn: [7, 11],
    fadeOut: [80, 130],
  },
  // The plan of Rome's lettering: the hills in spaced capitals, the quarters in
  // italic, light type with a soft dark halo, since dark ink sinks into the model's
  // roofs. The monuments' names are stronger, so these stay behind
  // them. The plan is read in turns as the zoom comes in: the hills alone
  // (to about 2.5 m/px), then the quarters as the hills recede, then the monuments
  // (from 1.5 m/px, PlaceLayer's TIER_MPP) once the hills have gone.
  'plan-hill': {
    ink: new THREE.Color('#F3EBDA'),
    inkAlpha: 0.74,
    halo: new THREE.Color('#1B1612'),
    haloAlpha: 0.3,
    haloPx: 2.6,
    gain: 0.3,
    fadeIn: [4, 7],
    fadeOut: [18, 30],
  },
  // A quarter's name stands upright: laid on the ground it runs over the roofs, and a low
  // or turned view crushes it past reading. It goes as the view enters the quarter, when
  // the monuments' own names (PlaceLayer) take over.
  'plan-district': {
    ink: new THREE.Color('#F3EBDA'),
    inkAlpha: 0.95,
    halo: new THREE.Color('#1B1612'),
    haloAlpha: 0.6,
    haloPx: 2.2,
    gain: 0.3,
    uprightPx: 11,
    fadeIn: [8, 11],
    fadeOut: [30, 44],
  },
  'plan-street': {
    ink: new THREE.Color('#2A241E'),
    inkAlpha: 0.75,
    halo: new THREE.Color('#E5D9BE'),
    haloAlpha: 0.5,
    gain: 0.2,
    fadeIn: [5, 8],
    fadeOut: [60, 100],
  },
  'plan-water': {
    ink: new THREE.Color('#2F4F57'),
    inkAlpha: 0.8,
    halo: new THREE.Color('#9AB3B3'),
    haloAlpha: 0.3,
    gain: 0.2,
    fadeIn: [4, 7],
    fadeOut: [80, 140],
  },
  'garamond-italic': {
    ink: new THREE.Color('#C9A15A'),
    inkAlpha: 0.9,
    halo: new THREE.Color('#15233B'),
    haloAlpha: 0.35,
    gain: 0.25,
    fadeIn: [6, 9],
    fadeOut: [60, 100],
  },
}

export const labelUniforms = {
  /** Ground metres per CSS pixel at the target; the zoom fade keys on it. */
  metresPerPixel: uniform(1000),
  /**
   * The screen's rightward direction on the ground plane (the camera's heading):
   * each name is laid both ways, and shows the way that reads left to right.
   */
  right: uniform(new THREE.Vector2(1, 0)),
  enabled: uniform(1),
  /**
   * Knockouts: screen rectangles (u0, v0, u1, v1 in screen uv, v down) where land
   * lettering fades so a name set over it can be read — Rome over ITALIA. A printer
   * does the same, cutting the territory name back around the city.
   */
  knockout: [
    uniform(new THREE.Vector4(-1, -1, -1, -1)),
    uniform(new THREE.Vector4(-1, -1, -1, -1)),
  ],
}

/** Sets the knockouts from boxes in CSS px, y up; unused slots are cleared. */
export function setKnockouts(
  boxes: [number, number, number, number][],
  w: number,
  h: number,
) {
  labelUniforms.knockout.forEach((u, i) => {
    const b = boxes[i]
    if (b) u.value.set(b[0] / w, 1 - b[3] / h, b[2] / w, 1 - b[1] / h)
    else u.value.set(-1, -1, -1, -1)
  })
}

/** One typeface: its atlas, metrics, material and the mesh of its glyphs. */
class Face {
  mesh: THREE.Mesh | null = null
  /** Each name in the mesh and its run of vertices, for writing its fade. */
  runs: { p: Placement; start: number; count: number }[] = []
  readonly font: FontData
  readonly atlas: THREE.Texture
  readonly material: THREE.MeshBasicNodeMaterial
  constructor(font: FontData, atlas: THREE.Texture, style: FaceStyle) {
    this.font = font
    this.atlas = atlas
    this.material = createMaterial(font, atlas, style)
  }
}

export class LabelLayer {
  readonly group = new THREE.Group()
  private faces = new Map<string, Face>()
  private placements: Placement[] = []
  /**
   * Every name on the map or fading: how far it is shown (linear, 0 to 1), and whether
   * it is coming or going. A name turned round mid-fade carries on from where it is.
   */
  private fades = new Map<Placement, { at: number; to: 0 | 1 }>()
  private last = 0
  /** Glyph corners of the names on the map, plane metres, for other layers to avoid. */
  private glyphBoxes: {
    corners: [number, number][]
    capHeight: number
    style: string
    /** The point an upright name is set about: its corners are metres from there. */
    about?: [number, number]
  }[] = []

  async load() {
    const read = (url: string) =>
      fetch(url)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
    const [labels, plan] = await Promise.all([
      read('/labels/territories.json'),
      read('/rome/names.json'),
    ])
    if (!labels) return
    this.placements = [...labels.labels, ...(plan?.labels ?? [])]
    // One face per style: the plan's lettering shares atlases with the map's.
    const styles = new Map(this.placements.map((p) => [styleOf(p), p.font]))
    await Promise.all(
      [...styles].map(async ([style, font]) => {
        const face = await loadFace(style, font)
        if (face) this.faces.set(style, face)
      }),
    )
  }

  /**
   * A polity's names on the map, by the years they are shown: for search to list
   * when it is on the map, and to frame it. Paths are plane metres.
   */
  namesOf(polity: string): {
    text: string
    years: [number, number][]
    path: [number, number][]
    atoms: string[]
  }[] {
    return this.placements
      .filter((p) => p.kind === 'land' && p.polity === polity)
      .map((p) => ({ text: p.text, years: p.years, path: p.path, atoms: p.atoms ?? [] }))
  }

  /** Shows the names of `year`; with `animate`, those that come or go fade. */
  setYear(year: number, animate: boolean) {
    const next = new Set(
      this.placements.filter((p) => p.years.some(([a, b]) => a <= year && year <= b)),
    )
    for (const [p, f] of this.fades) {
      if (next.has(p)) f.to = 1
      else if (animate) f.to = 0
      else this.fades.delete(p)
    }
    for (const p of next) if (!this.fades.has(p)) this.fades.set(p, { at: 0, to: 1 })
    if (!animate) for (const f of this.fades.values()) f.at = 1
    this.last = performance.now()
    this.build()
  }

  /** Advances the names' fades; true while any is still running. */
  tick(now: number) {
    const step = (now - this.last) / FADE_MS
    this.last = now
    let running = false
    let gone = false
    for (const [p, f] of this.fades) {
      if (f.at === f.to) continue
      f.at = f.to ? Math.min(1, f.at + step) : Math.max(0, f.at - step)
      if (f.at === 0 && f.to === 0) {
        this.fades.delete(p)
        gone = true
      }
      running = true
    }
    if (!running) return false
    if (gone) this.build()
    else this.writeFades()
    return true
  }

  /** Rebuilds the glyph meshes for the names on the map or fading. */
  private build() {
    this.glyphBoxes = []
    for (const [name, face] of this.faces) {
      const positions: number[] = []
      const uvs: number[] = []
      const caps: number[] = []
      const reads: number[] = []
      const offsets: number[] = []
      const upright = STYLES[name].uprightPx !== undefined
      const index: number[] = []
      face.runs = []
      for (const [p, f] of this.fades) {
        if (styleOf(p) !== name) continue
        const start = positions.length / 3
        // Laid left to right along its path, and again right to left for a view
        // turned round, each with the direction it reads in.
        const [a, b] = [p.path[0], p.path[p.path.length - 1]]
        const along = Math.sign(b[0] - a[0]) || 1
        const dir = [(b[0] - a[0]) * along, (b[1] - a[1]) * along]
        const about: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        for (const back of upright ? [false] : [false, true]) {
          for (const laid of layout(face.font, p, back)) {
            const q = upright
              ? laid.map(([x, y, u, v]) => [x - about[0], y - about[1], u, v])
              : laid
            if (f.to === 1 && !back)
              this.glyphBoxes.push({
                corners: q.map(([x, y]) => [x, y]),
                capHeight: p.capHeight,
                style: styleOf(p),
                about: upright ? about : undefined,
              })
            const base = positions.length / 3
            for (const [x, y, u, v] of q) {
              if (upright) positions.push(about[0], about[1], 0)
              else positions.push(x, y, 0)
              offsets.push(x, y)
              uvs.push(u, v)
              caps.push(p.capHeight)
              reads.push(...(upright ? [0, 0] : back ? [-dir[0], -dir[1]] : dir))
            }
            index.push(base, base + 1, base + 2, base, base + 2, base + 3)
          }
        }
        face.runs.push({ p, start, count: positions.length / 3 - start })
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
      if (upright) g.setAttribute('offset', new THREE.Float32BufferAttribute(offsets, 2))
      g.setAttribute('capHeight', new THREE.Float32BufferAttribute(caps, 1))
      g.setAttribute('reads', new THREE.Float32BufferAttribute(reads, 2))
      g.setAttribute(
        'fade',
        new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3), 1),
      )
      g.setIndex(index)
      if (face.mesh) {
        face.mesh.geometry.dispose()
        face.mesh.geometry = g
      } else {
        face.mesh = new THREE.Mesh(g, face.material)
        face.mesh.frustumCulled = false
        face.mesh.renderOrder = 10
        this.group.add(face.mesh)
      }
    }
    this.writeFades()
  }

  /** Writes each name's fade, eased, into its vertices. */
  private writeFades() {
    for (const face of this.faces.values()) {
      const attr = face.mesh?.geometry.getAttribute('fade') as
        THREE.BufferAttribute | undefined
      if (!attr) continue
      const a = attr.array as Float32Array
      for (const { p, start, count } of face.runs) {
        const t = this.fades.get(p)?.at ?? 0
        a.fill(t * t * (3 - 2 * t), start, start + count)
      }
      attr.needsUpdate = true
    }
  }

  /**
   * Screen boxes (CSS px, y up) of every glyph legible at this zoom, so settlement
   * names can keep off them.
   */
  obstacles(
    camera: THREE.PerspectiveCamera,
    w: number,
    h: number,
    mpp: number,
  ): [number, number, number, number][] {
    const out: [number, number, number, number][] = []
    const v = new THREE.Vector3()
    for (const g of this.glyphBoxes) {
      const style = STYLES[g.style]
      const px = g.capHeight / mpp
      if (!style || px < style.fadeIn[0] || px > style.fadeOut[1]) continue
      let x0 = Infinity
      let y0 = Infinity
      let x1 = -Infinity
      let y1 = -Infinity
      const scale = Math.min(1 / mpp, (style.uprightPx ?? Infinity) / g.capHeight)
      for (const [x, y] of g.corners) {
        v.set(...(g.about ?? [x, y]), 0).project(camera)
        const sx = ((v.x + 1) / 2) * w + (g.about ? x * scale : 0)
        const sy = ((v.y + 1) / 2) * h + (g.about ? y * scale : 0)
        x0 = Math.min(x0, sx)
        y0 = Math.min(y0, sy)
        x1 = Math.max(x1, sx)
        y1 = Math.max(y1, sy)
      }
      if (x1 < 0 || y1 < 0 || x0 > w || y0 > h) continue
      out.push([x0, y0, x1, y1])
    }
    return out
  }

  dispose() {
    for (const f of this.faces.values()) {
      f.mesh?.geometry.dispose()
      f.material.dispose()
      f.atlas.dispose()
    }
  }
}

const styleOf = (p: Placement) => p.style ?? p.font

async function loadFace(name: string, font: string): Promise<Face | null> {
  const style = STYLES[name]
  if (!style) return null
  const loaded = await loadFont(font)
  return loaded ? new Face(loaded.font, loaded.atlas, style) : null
}

/**
 * Glyph quads for one placement, in plane metres: [x, y, u, v] × 4 per glyph.
 * Each glyph is centred on the path at its own arc length and turned to the path's
 * tangent there, which is how lettering follows a curve without shearing.
 */
function layout(
  f: FontData,
  p: Placement,
  back = false,
): [number, number, number, number][][] {
  const em = p.capHeight / (f.capPx / f.size)
  const k = em / f.size // metres per atlas pixel
  const cps = [...p.text].map((c) => c.codePointAt(0)!)
  // Total advance, to centre the text on the path.
  let width = 0
  for (let i = 0; i < cps.length; i++) {
    width += (f.chars.get(cps[i])?.xadvance ?? f.size * 0.6) * k
    if (i + 1 < cps.length)
      width += (f.kerning.get(`${cps[i]},${cps[i + 1]}`) ?? 0) * k + p.tracking * em
  }
  // Paths are baked left to right; if one ever is not, lay it the other way rather
  // than print a name upside down. `back` lays it right to left, for a view turned
  // round.
  const ltr = p.path[p.path.length - 1][0] < p.path[0][0] ? [...p.path].reverse() : p.path
  const pts = back ? [...ltr].reverse() : ltr
  const path = arcLength(pts)
  let pen = (path.total - width) / 2
  // The path runs through the middle of the capitals: baseline is half a cap below.
  const mid = f.base - f.capPx / 2
  const quads: [number, number, number, number][][] = []
  for (let i = 0; i < cps.length; i++) {
    const g = f.chars.get(cps[i])
    const adv = (g?.xadvance ?? f.size * 0.6) * k
    if (g && g.width > 0) {
      const cx = pen + (g.xoffset + g.width / 2) * k
      const [px, py, tx, ty] = path.at(cx)
      const nx = -ty
      const ny = tx
      const hw = (g.width / 2) * k
      const top = (mid - g.yoffset) * k
      const bottom = (mid - g.yoffset - g.height) * k
      const corner = (
        dx: number,
        up: number,
        u: number,
        v: number,
      ): [number, number, number, number] => [
        px + tx * dx + nx * up,
        py + ty * dx + ny * up,
        u / f.scaleW,
        v / f.scaleH,
      ]
      quads.push([
        corner(-hw, bottom, g.x, g.y + g.height),
        corner(hw, bottom, g.x + g.width, g.y + g.height),
        corner(hw, top, g.x + g.width, g.y),
        corner(-hw, top, g.x, g.y),
      ])
    }
    pen += adv
    if (i + 1 < cps.length)
      pen += (f.kerning.get(`${cps[i]},${cps[i + 1]}`) ?? 0) * k + p.tracking * em
  }
  return quads
}

function createMaterial(f: FontData, atlas: THREE.Texture, style: FaceStyle) {
  const mat = new THREE.MeshBasicNodeMaterial()
  mat.transparent = true
  mat.depthTest = false
  mat.depthWrite = false
  mat.side = THREE.DoubleSide
  // Its two faces are never both seen: one draw, and one shader, for the pair.
  mat.forceSinglePass = true
  if (style.uprightPx !== undefined) {
    const scale = min(
      float(1).div(labelUniforms.metresPerPixel),
      float(style.uprightPx).div(attribute('capHeight', 'float')),
    )
    const clip = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(positionGeometry, 1))
    const px = attribute('offset', 'vec2').mul(scale).mul(2).div(placeUniforms.viewport)
    mat.vertexNode = vec4(clip.xy.add(px.mul(clip.w)), clip.z, clip.w)
  }

  const { ink, halo } = msdfInk(f, atlas, uv(), style.gain, style.haloAlpha, style.haloPx)

  const capPx = attribute('capHeight', 'float').div(labelUniforms.metresPerPixel)
  const zoom = smoothstep(style.fadeIn[0], style.fadeIn[1], capPx).mul(
    float(1).sub(smoothstep(style.fadeOut[0], style.fadeOut[1], capPx)),
  )
  const year = attribute('fade', 'float')
  // Of a name's two layings, the one that reads left to right on screen.
  const upright = step(0, attribute('reads', 'vec2').dot(labelUniforms.right))

  mat.colorNode = mix(
    vec3(style.halo.r, style.halo.g, style.halo.b),
    vec3(style.ink.r, style.ink.g, style.ink.b),
    ink,
  )
  // Inside a knockout, land lettering drops to a ghost; soft over a few pixels.
  let knocked: THREE.Node<'float'> = float(0)
  if (style.knockout) {
    for (const k of labelUniforms.knockout) {
      const r = k as unknown as THREE.Node<'vec4'>
      const soft = float(0.004)
      const inside = smoothstep(r.x.sub(soft), r.x, viewportUV.x)
        .mul(float(1).sub(smoothstep(r.z, r.z.add(soft), viewportUV.x)))
        .mul(smoothstep(r.y.sub(soft), r.y, viewportUV.y))
        .mul(float(1).sub(smoothstep(r.w, r.w.add(soft), viewportUV.y)))
      knocked = max(knocked, inside)
    }
  }
  mat.opacityNode = max(ink.mul(style.inkAlpha), halo)
    .mul(float(1).sub(knocked.mul(0.72)))
    .mul(zoom)
    .mul(year)
    .mul(upright)
    .mul(labelUniforms.enabled)
  return mat
}

/** A polyline with arc-length lookup: position and unit tangent at distance s along it. */
function arcLength(pts: [number, number][]) {
  const cum = [0]
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const total = cum[cum.length - 1]
  return {
    total,
    at(s: number): [number, number, number, number] {
      // Past the ends, continue along the end tangents: a long name overhangs straight.
      let i = 1
      while (i < cum.length - 1 && cum[i] < s) i++
      const seg = cum[i] - cum[i - 1] || 1
      const t = (s - cum[i - 1]) / seg
      const [ax, ay] = pts[i - 1]
      const [bx, by] = pts[i]
      const tx = (bx - ax) / seg
      const ty = (by - ay) / seg
      // Smooth the tangent across vertices by blending with the neighbouring segment.
      let sx = tx
      let sy = ty
      if (t < 0.5 && i > 1) {
        const [cx, cy] = pts[i - 2]
        const l = cum[i - 1] - cum[i - 2] || 1
        const w = 0.5 - t
        sx = tx * (1 - w) + ((ax - cx) / l) * w
        sy = ty * (1 - w) + ((ay - cy) / l) * w
      } else if (t > 0.5 && i < pts.length - 1) {
        const [cx, cy] = pts[i + 1]
        const l = cum[i + 1] - cum[i] || 1
        const w = t - 0.5
        sx = tx * (1 - w) + ((cx - bx) / l) * w
        sy = ty * (1 - w) + ((cy - by) / l) * w
      }
      const n = Math.hypot(sx, sy) || 1
      return [ax + (bx - ax) * t, ay + (by - ay) * t, sx / n, sy / n]
    },
  }
}
