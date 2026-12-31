/**
 * Draws the baked tiles (bake.mts) with the city's own material, holding only those the
 * view needs, and measures how a phone gets on with it. What it finds is shown on the page
 * and sent to serve.mjs, a line at a time, so that a page the phone kills has still said
 * how far it got.
 */
import * as THREE from 'three/webgpu'
import { attribute, positionLocal, texture, uniform, vec2, vec3 } from 'three/tsl'
// `material` is let out of its module by vite.config.ts.
import { material, modelUniforms } from '../../packages/engine/src/rome/ModelLayer.ts'
import {
  openness,
  planTextures,
  planUniforms,
} from '../../packages/engine/src/rome/shading.ts'
import { terrainUniforms } from '../../packages/engine/src/terrain/material.ts'

const query = new URLSearchParams(location.search)
const num = (name: string, or: number) => Number(query.get(name) ?? or)
/** Device pixels per CSS pixel drawn at the most, the shadow map's side, and the MB of tiles held. */
const DPR = Math.min(devicePixelRatio, num('dpr', 2))
const SHADOW = num('shadow', 2048)
const BUDGET = num('budget', 300) * 1e6
/** The side of the cells each level's corners were merged in, metres (lod.ts `CELLS_M`). */
const CELLS = [0, 0.8, 3.2]
/** How many pixels such a cell may cover. */
const CELL_PX = num('cell', 1)
const FAR_PX_M = 1.25
const FOV = 30
const session = Math.random().toString(36).slice(2, 8)

const $ = (id: string) => document.getElementById(id)!
const log = (what: string, of: object = {}) =>
  fetch('/log', {
    method: 'POST',
    keepalive: true,
    body: JSON.stringify({ session, at: Math.round(performance.now()), what, ...of }),
  }).catch(() => {})
addEventListener('error', (e) => log('error', { message: e.message }))
addEventListener('unhandledrejection', (e) => log('error', { message: String(e.reason) }))

interface Level {
  file: string
  bytes: number
  runs: {
    name: string
    type: string
    itemSize: number
    normalized?: boolean
    at: number
    n: number
  }[]
  index: { type: string; at: number; n: number }
  now: number
}
interface Tile {
  k: number
  levels: (Level | null)[]
  box: THREE.Box3
  held: (Held | undefined)[]
}
interface Held {
  mesh: THREE.Mesh
  bytes: number
  used: number
}

const get = async (name: string) => (await fetch(`/tiles/${name}`)).arrayBuffer()
const manifest = await (await fetch('/tiles/manifest.json')).json()

const renderer = new THREE.WebGPURenderer({
  antialias: !query.has('rough'),
  forceWebGL: query.has('webgl'),
})
renderer.setPixelRatio(DPR)
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.setClearColor('#e9dfc8')
await renderer.init()
document.body.prepend(renderer.domElement)
const queue: GPUQueue | undefined = (renderer.backend as any).device?.queue
;(renderer.backend as any).device?.lost.then((e: GPUDeviceLostInfo) =>
  log('gpu lost', { message: e.message }),
)

const scene = new THREE.Scene()
const sun = new THREE.DirectionalLight('#FFEDD4', 3.24)
sun.castShadow = SHADOW > 0
sun.shadow.mapSize.set(SHADOW || 1, SHADOW || 1)
sun.shadow.bias = -0.0004
sun.shadow.normalBias = 0.6
sun.shadow.radius = 3
sun.shadow.autoUpdate = false
const sky = new THREE.HemisphereLight('#E2E8EE', '#D6C09C', 1.52)
sky.position.set(-0.4, 0.4, 1)
scene.add(sun, sun.target, sky)
const SUN = new THREE.Vector3(-0.572, 0.572, 0.588).normalize()

// The ground: its heights for the shading, as the plan's, and a mesh of them.
const g = manifest.ground
const heights = new Uint16Array(await get('ground'))
const half = new Uint16Array(heights.length)
for (let i = 0; i < half.length; i++)
  half[i] = THREE.DataUtils.toHalfFloat(heights[i] / 100)
const groundTex = new THREE.DataTexture(
  half,
  g.width,
  g.height,
  THREE.RedFormat,
  THREE.HalfFloatType,
)
groundTex.minFilter = groundTex.magFilter = THREE.LinearFilter
groundTex.needsUpdate = true
planTextures.ground.value = groundTex
planUniforms.plateOrigin.value.set(g.x0, g.y1)
planUniforms.plateSize.value.set(g.width * g.texel, g.height * g.texel)
planUniforms.plateTexels.value.set(g.width, g.height)
planUniforms.loaded.value = planUniforms.flatten.value = planUniforms.meshShown.value = 1
planUniforms.under.value = 0.1
planUniforms.pixelRatio.value = DPR
modelUniforms.grow.value = 1
modelUniforms.year.value = planUniforms.year.value = manifest.year
const VEX = terrainUniforms.verticalExaggeration.value
const land = new THREE.PlaneGeometry(1, 1, 299, 299)
for (let i = 0, p = land.attributes.position; i < p.count; i++) {
  const [u, v] = [p.getX(i) + 0.5, 0.5 - p.getY(i)]
  const at = Math.round(v * (g.height - 1)) * g.width + Math.round(u * (g.width - 1))
  const h = (heights[at] / 100 - 0.3) * VEX
  p.setXYZ(i, g.x0 + u * g.width * g.texel, g.y1 - v * g.height * g.texel, h)
}
land.computeVertexNormals()
const landMesh = new THREE.Mesh(
  land,
  new THREE.MeshStandardNodeMaterial({ color: '#C9B48D', roughness: 1 }),
)
landMesh.receiveShadow = true
scene.add(landMesh)

const s = manifest.shade
const shadeTex = new THREE.DataTexture(
  new Uint8Array(await get('shade')),
  s.nx,
  s.ny,
  THREE.RGFormat,
)
shadeTex.minFilter = shadeTex.magFilter = THREE.LinearFilter
shadeTex.needsUpdate = true
type F = THREE.Node<'float'>
const occlusion = {
  at: (x: F, y: F, up: F, near = 0.35, far = 0.3) =>
    openness(
      texture(
        shadeTex,
        vec2(x, y)
          .sub(vec2(s.x0, s.y0))
          .div(vec2(s.nx * s.cell, s.ny * s.cell)),
      ),
      up,
      near,
      far,
    ),
}
const viewM = uniform(1000)
// In place of the city's paint, one colour, to tell what the paint costs.
const plain =
  query.has('plain') && new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide })
if (plain)
  plain.positionNode = positionLocal.add(vec3(0, 0, attribute('ground', 'float').mul(VEX)))
const near = plain || material(occlusion, viewM, { whole: true })
const far = plain || material(occlusion, viewM, { whole: true, far: true })

const tiles: Tile[] = manifest.tiles.map((t: any) => ({
  ...t,
  box: new THREE.Box3(new THREE.Vector3(...t.min), new THREE.Vector3(...t.max)),
  // Those with nothing standing in the year shown are left out.
  levels: t.levels.map((l: Level | null) => (l?.now ? l : null)),
  held: [],
}))
let [holding, most, fetched, loads] = [0, 0, 0, 0]
let shadowDue = true
const KINDS = {
  Float32Array,
  Float16Array: (globalThis as any).Float16Array ?? Uint16Array,
  Int16Array,
  Uint16Array,
  Uint32Array,
} as Record<string, any>

/** The arrays go once they are on the GPU: a tile is held there and not here as well. */
const landed: { geometry: THREE.BufferGeometry; frames: number }[] = []
function letGo() {
  for (const l of [...landed]) {
    if (++l.frames < 3) continue
    landed.splice(landed.indexOf(l), 1)
    for (const a of [...Object.values(l.geometry.attributes), l.geometry.index!]) {
      const b = a as THREE.BufferAttribute
      b.array = new (b.array.constructor as Uint8ArrayConstructor)(0)
    }
  }
}

function meshOf(level: Level, data: ArrayBuffer) {
  const geometry = new THREE.BufferGeometry()
  let bytes = 0
  for (const r of level.runs) {
    const a = new THREE.BufferAttribute(
      new KINDS[r.type](data, r.at, r.n),
      r.itemSize,
      r.normalized,
    )
    if (r.type === 'Float16Array' && !(globalThis as any).Float16Array)
      (a as any).isFloat16BufferAttribute = true
    geometry.setAttribute(r.name, a)
    // Three shorts are drawn as four.
    bytes +=
      r.type === 'Int16Array' && r.itemSize === 3 ? (r.n / 3) * 8 : a.array.byteLength
  }
  const index = new KINDS[level.index.type](data, level.index.at, level.index.n)
  geometry.setIndex(new THREE.BufferAttribute(index, 1))
  geometry.setDrawRange(0, level.now)
  bytes += index.byteLength
  const mesh = new THREE.Mesh(geometry, near)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.visible = false
  return { mesh, bytes, used: performance.now() }
}

const coming = new Set<string>()
async function load(tile: Tile, l: number) {
  const level = tile.levels[l]!
  if (coming.has(level.file)) return
  coming.add(level.file)
  try {
    const data = await get(level.file)
    fetched += data.byteLength
    loads++
    const held = meshOf(level, data)
    held.mesh.geometry.boundingBox = tile.box
    held.mesh.geometry.boundingSphere = tile.box.getBoundingSphere(new THREE.Sphere())
    tile.held[l] = held
    scene.add(held.mesh)
    landed.push({ geometry: held.mesh.geometry, frames: 0 })
    holding += held.bytes
    most = Math.max(most, holding)
    shadowDue = true
  } finally {
    coming.delete(level.file)
  }
}
function drop(tile: Tile, l: number) {
  const held = tile.held[l]!
  scene.remove(held.mesh)
  held.mesh.geometry.dispose()
  holding -= held.bytes
  tile.held[l] = undefined
}

const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 10, 20000)
camera.up.set(0, 0, 1)
const frustum = new THREE.Frustum()
const eyeTo = new THREE.Vector3()
const COARSEST = CELLS.length - 1

/** What the view needs: of each tile in it the coarsest level whose cells do not show. */
function choose(stale = 4) {
  frustum.setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    ),
  )
  const now = performance.now()
  const perPx = (2 * Math.tan((FOV * Math.PI) / 360)) / (innerHeight * DPR)
  const wanted: { tile: Tile; l: number; away: number }[] = []
  for (const tile of tiles) {
    for (const h of tile.held) if (h) h.mesh.visible = false
    if (!frustum.intersectsBox(tile.box)) continue
    const away = tile.box.distanceToPoint(eyeTo.copy(camera.position))
    const pxM = Math.max(away, 1) * perPx
    let l = COARSEST
    while (l > 0 && (!tile.levels[l] || CELLS[l] > pxM * CELL_PX)) l--
    // Until it has come, the nearest there is to it.
    const best = [
      l,
      ...CELLS.map((_, i) => i).sort((a, b) => Math.abs(a - l) - Math.abs(b - l)),
    ].find((i) => tile.held[i])
    if (best !== undefined) {
      const h = tile.held[best]!
      h.mesh.visible = true
      h.mesh.material = pxM > FAR_PX_M ? far : near
      h.used = now
    }
    if (tile.levels[l] && !tile.held[l]) wanted.push({ tile, l, away })
  }
  wanted.sort((a, b) => a.away - b.away)
  for (const w of wanted.slice(0, Math.max(0, stale - coming.size))) load(w.tile, w.l)
  if (holding > BUDGET) {
    const old = tiles
      .flatMap((tile) => tile.held.map((h, l) => ({ tile, l, h })))
      .filter(({ h }) => h && now - h.used > 500)
      .sort((a, b) => a.h!.used - b.h!.used)
    for (const o of old) {
      if (holding <= BUDGET) break
      drop(o.tile, o.l)
    }
  }
  return wanted.length
}

/** The view: where it looks (round the model's origin), from how far, how steeply and which way. */
const view = { x: -450, y: 150, away: 1500, pitch: 50, heading: 20 }
const groundAt = (x: number, y: number) => {
  const i = Math.min(g.width - 1, Math.max(0, Math.round((x - g.x0) / g.texel)))
  const j = Math.min(g.height - 1, Math.max(0, Math.round((g.y1 - y) / g.texel)))
  return (heights[j * g.width + i] / 100) * VEX
}
let lift = groundAt(view.x, view.y)
const fitted = { x: NaN, y: 0, half: 0 }
function look() {
  const [p, h] = [(view.pitch * Math.PI) / 180, (view.heading * Math.PI) / 180]
  lift += (groundAt(view.x, view.y) - lift) * 0.1
  camera.position.set(
    view.x - Math.sin(h) * Math.sin(p) * view.away,
    view.y - Math.cos(h) * Math.sin(p) * view.away,
    lift + Math.cos(p) * view.away,
  )
  camera.lookAt(view.x, view.y, lift)
  camera.near = Math.max(2, view.away * 0.05)
  camera.far = view.away * 8
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  viewM.value = view.away
  const half = Math.min(1400, view.away * 0.6)
  const moved = Math.hypot(view.x - fitted.x, view.y - fitted.y)
  if (!(moved < half * 0.15) || Math.abs(half / fitted.half - 1) > 0.1 || shadowDue) {
    Object.assign(fitted, { x: view.x, y: view.y, half })
    shadowDue = false
    sun.target.position.set(view.x, view.y, lift)
    sun.position.copy(sun.target.position).addScaledVector(SUN, 2500)
    const c = sun.shadow.camera
    c.left = c.bottom = -half
    c.right = c.top = half
    c.near = 100
    c.far = 5000
    c.updateProjectionMatrix()
    sun.shadow.needsUpdate = true
  }
}

/** How bright the picture is, 0 to 255: far darker on one device than another, its shadows are wrong. */
let lightDue: ((of: number) => void) | null = null
function brightness() {
  lightDue = null
  const small = new OffscreenCanvas(32, 32)
  const ctx = small.getContext('2d')!
  ctx.drawImage(renderer.domElement, 0, 0, 32, 32)
  const px = ctx.getImageData(0, 0, 32, 32).data
  return Math.round(px.reduce((sum, v, i) => (i % 4 === 3 ? sum : sum + v), 0) / 3072)
}

let [last, inFlight] = [0, 0]
let frames: number[] = []
let gpu: number[] = []
let cpu: number[] = []
let draws = 0
let script: ((now: number) => void) | null = null
let missing = 0
let triangles = 0
function frame(now: number) {
  requestAnimationFrame(frame)
  if (inFlight > 2) return
  const began = performance.now()
  script?.(now)
  look()
  missing = choose()
  renderer.info.reset?.()
  renderer.render(scene, camera)
  if (lightDue) lightDue(brightness())
  triangles = renderer.info.render.triangles
  draws = renderer.info.render.drawCalls
  cpu.push(performance.now() - began)
  letGo()
  if (last) frames.push(now - last)
  last = now
  if (queue) {
    inFlight++
    const sent = performance.now()
    queue.onSubmittedWorkDone().then(() => {
      inFlight--
      gpu.push(performance.now() - sent)
    })
  }
}

const mb = (n: number) => Math.round(n / 1e6)
const at = (list: number[], share: number) =>
  Math.round([...list].sort((a, b) => a - b)[Math.floor((list.length - 1) * share)] ?? 0)
const told = () => ({
  fps: Math.round(
    (1000 * frames.length) /
      Math.max(
        1,
        frames.reduce((a, b) => a + b, 0),
      ),
  ),
  p95: at(frames, 0.95),
  worst: at(frames, 1),
  gpu: at(gpu, 0.5),
  cpu: at(cpu, 0.5),
  draws,
  holdingMB: mb(holding),
  mostMB: mb(most),
  unpackedMB: mb(fetched),
  loads,
  missing,
  Mtris: +(triangles / 1e6).toFixed(2),
})
const line = (name: string, r: ReturnType<typeof told>) =>
  `${name}: ${r.fps} fps, slow ${r.p95} ms, worst ${r.worst} ms, ${r.holdingMB} MB`

const device = {
  graphics: queue ? 'WebGPU' : 'WebGL',
  secure: isSecureContext,
  agent: navigator.userAgent,
  screen: `${innerWidth}×${innerHeight} at ${devicePixelRatio}, drawn at ${DPR}`,
  shadow: SHADOW,
  budgetMB: mb(BUDGET),
}
const said: string[] = [`${device.graphics}, ${device.screen}`]
const say = (text?: string) => {
  if (text) said.push(text)
  $('status').textContent = said.join('\n')
}

const before = localStorage.getItem('running')
if (before) say(`The last run ended early: ${before}`)
if (before) log('last run ended early', { before })
localStorage.removeItem('running')

/** Moves the view for `seconds`, and tells how that went. */
function move(
  name: string,
  seconds: number,
  to: Partial<typeof view>,
  there = (t: number) => t,
) {
  return new Promise<void>((done) => {
    const from = { ...view }
    const start = performance.now()
    ;[frames, gpu, cpu, last] = [[], [], [], 0]
    script = () => {
      const t = Math.min(1, (performance.now() - start) / 1000 / seconds)
      const k = there(t)
      for (const key of Object.keys(to) as (keyof typeof view)[])
        view[key] =
          key === 'away'
            ? from.away * (to.away! / from.away) ** k
            : from[key] + (to[key]! - from[key]) * k
      if (t < 1) return
      script = null
      const r = told()
      say(line(name, r))
      log('part', { name, ...r })
      done()
    }
  })
}
const settled = async (limit = 20000) => {
  const start = performance.now()
  await new Promise((r) => setTimeout(r, 200))
  while ((missing || coming.size) && performance.now() - start < limit)
    await new Promise((r) => setTimeout(r, 50))
  return Math.round(performance.now() - start)
}

log('start', device)
look()
await renderer.compileAsync(scene, camera)
requestAnimationFrame(frame)
const first = await settled()
say(`First view: ${(performance.now() / 1000).toFixed(1)} s from opening`)
const ready = Math.round(performance.now())
const light = await new Promise<number>((done) => {
  // Called from inside a frame: the canvas is empty outside one.
  lightDue = done
})
log('first view', { ms: ready, loading: first, light, ...told() })
$('run').removeAttribute('disabled')
$('limit').removeAttribute('disabled')

const busy = (on: boolean) => {
  for (const id of ['run', 'limit']) ($(id) as HTMLButtonElement).disabled = on
}
async function run() {
  busy(true)
  localStorage.setItem('running', 'in the one-minute test')
  const beat = setInterval(() => log('beat', told()), 1000)
  const ease = (t: number) => t * t * (3 - 2 * t)
  for (const round of [1, 2]) {
    const n = (name: string) => `${name} ${round}`
    await move(n('Zoom in'), 6, { away: 260, x: -430, y: 160, pitch: 60 }, ease)
    say(`  sharp after ${await settled()} ms`)
    await move(n('Streets'), 7, { x: -1000, y: 400, heading: 80 }, ease)
    await move(
      n('Zoom out'),
      6,
      { away: 3000, x: -600, y: 200, pitch: 40, heading: 20 },
      ease,
    )
    await move(n('Pan'), 5, { x: -200, y: 500, away: 1500 }, ease)
    await move(n('Back'), 4, { x: -450, y: 150, pitch: 50 }, ease)
  }
  clearInterval(beat)
  log('done', { said, ...told() })
  say('Done. The results are on the Mac.')
  localStorage.removeItem('running')
  busy(false)
}

/** Holds ever more tiles, drawn once each so that they are really there, until the phone gives out. */
async function limit() {
  busy(true)
  const extra: Held[] = []
  let held = 0
  const all = tiles
    .flatMap((t) => (t.levels[0] ? [t.levels[0]] : []))
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 12)
  const data = await Promise.all(all.map((l) => get(l.file)))
  for (let i = 0; held < num('most', 3000) * 1e6; i++) {
    const h = meshOf(all[i % all.length], data[i % data.length].slice(0))
    h.mesh.visible = true
    h.mesh.geometry.setDrawRange(0, 3)
    scene.add(h.mesh)
    landed.push({ geometry: h.mesh.geometry, frames: 0 })
    extra.push(h)
    held += h.bytes
    const now = `${mb(held)} MB of tiles besides the view's ${mb(holding)}`
    localStorage.setItem('running', now)
    await log('held', { heldMB: mb(held), viewMB: mb(holding) })
    said.splice(1, said.length, `Holding ${now}`)
    say()
    await new Promise((r) => setTimeout(r, 250))
  }
  say(`Reached ${mb(held)} MB without giving out.`)
  log('limit not reached', { heldMB: mb(held) })
  localStorage.removeItem('running')
}
$('run').onclick = run
$('limit').onclick = limit
Object.assign(window, { test: { run, limit, view, settled, told, tiles } })
// Each of a list of settings in turn (`tries=dpr=1;webgl;shadow=0`), standing still and moving.
if (query.has('tries')) {
  const [now, ...rest] = query.get('tries')!.split(';')
  await settled()
  await move(`still ${location.search}`, 2, {})
  await move(`pan ${location.search}`, 3, { x: -200, y: 500 })
  log('tried', { now })
  if (rest.length)
    location.replace(`/?${rest[0].replaceAll(',', '&')}&tries=${rest.join(';')}`)
  else say('Every setting tried.')
}
// Both tests by themselves, for a phone whose page is opened from the Mac.
if (query.has('auto')) {
  await run()
  if (query.get('auto') === 'both') await limit()
}
