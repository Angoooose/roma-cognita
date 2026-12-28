// How long the map takes to draw, for finding what costs and checking what a change saves.
//
//   npm run perf -- [view…] [options]
//
// A view is a name from VIEWS below (default: all of them), or `name=<query>` as for
// `npm run shot`. The map draws nothing while it is still, so each view is measured as it
// moves: turned a little and slid a little each frame, back and forth. What is reported,
// in milliseconds a frame (medians over the rounds):
//
//   frame   how often a frame can be drawn, the page's work and the GPU's together
//   cpu     the page's own part of it: choosing what to draw and encoding it
//   draws   draw calls and triangles sent, shadows and all
//   passes  (--passes) the GPU's time in each render pass, by the size of what it draws to
//
//   --against <dir>   measure another checkout too, by turns with this one, and compare.
//                     A fanless Mac slows as it warms: two runs one after the other do
//                     not compare, two measured by turns do
//   --rounds <n>      how many times each view is measured (default: 5)
//   --frames <n>      how many frames each time (default: 40)
//   --size <w>x<h>    the window in CSS px (default: 1440x860, a MacBook Air's)
//   --scale <n>       device pixels per CSS px (default: 2)
//   --year <year>     for views that don't set one
//   --passes          time the GPU's passes, each frame alone: `frame` is then slower than
//                     without, where the page works on the next as the GPU draws the last
//   --turn            turn the camera about a fixed point without sliding it
//   --flights         fly the camera through FLIGHTS in real time instead, and report how
//                     many animation intervals fit a 60 Hz refresh and how many exceed 25 ms
//   --webgl           the WebGL2 fallback rather than WebGPU
//   --json <file>     write the numbers there too
//   --list            print the named views
//
// It starts its own dev server from each checkout and draws in the installed Google
// Chrome (or $CHROME_PATH), headless, on the machine's own GPU. Close what else is
// busy, and compare runs only from the same machine and power source.

import path from 'node:path'
import { writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = path.resolve(import.meta.dirname, '..')

/** From the whole city to a street in it, and two of the map beyond, for its share. */
const VIEWS = {
  latium: 'at=12.6,41.85&km=90',
  approach: 'at=12.487,41.892&km=14&pitch=30',
  whole: 'at=12.4870,41.8930&km=5&pitch=45&heading=20',
  city: 'at=12.4990,41.8990&km=1.1&pitch=55&heading=20',
  plan: 'at=12.4930,41.8950&km=0.45&pitch=0',
  subura: 'at=12.4950,41.8960&km=0.32&pitch=55&heading=20',
  forum: 'at=12.4855,41.8925&km=0.3&pitch=55&heading=330',
  capitol: 'at=12.4828,41.8935&km=0.3&pitch=50&heading=200',
  'campus-martius': 'at=12.4760,41.8990&km=0.6&pitch=55&heading=0',
  street: 'at=12.48336,41.89266&km=0.12&pitch=50&heading=40',
}

/** Camera moves a reader makes: seconds, and the view at each end ([lon, lat, km, pitch, heading]). */
const FLIGHTS = {
  'whole in': [5, [12.487, 41.893, 18, 45, 20], [12.487, 41.893, 2.5, 45, 20]],
  'whole out': [5, [12.487, 41.893, 2.5, 45, 20], [12.487, 41.893, 18, 45, 20]],
  'whole zoom': [4, [12.487, 41.893, 6.3, 45, 20], [12.487, 41.893, 4.9, 45, 20]],
  'whole turn': [5, [12.487, 41.893, 5, 45, 20], [12.487, 41.893, 5, 45, 150]],
  'zoom in': [4, [12.4855, 41.8925, 60, 0, 0], [12.4855, 41.8925, 0.3, 55, -30]],
  'zoom out': [4, [12.4855, 41.8925, 0.3, 55, -30], [12.4855, 41.8925, 60, 0, 0]],
  'pan across': [5, [12.478, 41.899, 0.6, 55, 20], [12.5, 41.886, 0.6, 55, 20]],
  'turn round': [5, [12.4855, 41.8925, 0.4, 55, 0], [12.4855, 41.8925, 0.4, 55, 179]],
}

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    against: { type: 'string' },
    rounds: { type: 'string', default: '5' },
    frames: { type: 'string', default: '40' },
    size: { type: 'string', default: '1440x860' },
    scale: { type: 'string', default: '2' },
    year: { type: 'string' },
    passes: { type: 'boolean', default: false },
    turn: { type: 'boolean', default: false },
    flights: { type: 'boolean', default: false },
    webgl: { type: 'boolean', default: false },
    json: { type: 'string' },
    list: { type: 'boolean', default: false },
  },
})

if (opts.list) {
  for (const [name, query] of Object.entries(VIEWS)) console.log(name.padEnd(16), query)
  process.exit(0)
}

const views = (positionals.length ? positionals : Object.keys(VIEWS)).map((arg) => {
  if (arg in VIEWS) return { name: arg, query: VIEWS[arg] }
  const [name, ...rest] = arg.split('=')
  if (rest.length > 1) return { name, query: rest.join('=') }
  console.error(`No view called "${arg}". Named views:`, Object.keys(VIEWS).join(', '))
  process.exit(1)
})
const [width, height] = opts.size.split('x').map(Number)
const [rounds, frames] = [Number(opts.rounds), Number(opts.frames)]

/** A dev server from a checkout, with its own packages. */
async function serve(root, port) {
  const vite = createRequire(path.join(root, 'package.json')).resolve('vite')
  const { createServer } = await import(pathToFileURL(vite).href)
  const server = await createServer({
    root: path.join(root, 'apps/explorer'),
    configFile: path.join(root, 'apps/explorer/vite.config.ts'),
    logLevel: 'error',
    server: { port, strictPort: false },
  })
  await server.listen()
  return { close: () => server.close(), url: server.resolvedUrls.local[0] }
}

/** In the page, before it loads: gives every render pass its timers, and reads them. */
function timePasses() {
  const request = GPUAdapter.prototype.requestDevice
  let device,
    set,
    resolve,
    used = 0,
    names = [],
    open = false
  const MAX = 4096
  GPUAdapter.prototype.requestDevice = async function (d = {}) {
    device = await request.call(this, {
      ...d,
      requiredFeatures: [...new Set([...(d.requiredFeatures ?? []), 'timestamp-query'])],
    })
    set = device.createQuerySet({ type: 'timestamp', count: MAX })
    resolve = device.createBuffer({ size: MAX * 8, usage: 0x0200 | 0x0004 })
    return device
  }
  const size = new WeakMap()
  const view = GPUTexture.prototype.createView
  GPUTexture.prototype.createView = function (...a) {
    const v = view.apply(this, a)
    size.set(v, this)
    return v
  }
  const begin = GPUCommandEncoder.prototype.beginRenderPass
  GPUCommandEncoder.prototype.beginRenderPass = function (d) {
    if (open && used + 2 <= MAX && !d.timestampWrites) {
      const colour = d.colorAttachments?.[0]
      const t = size.get(colour?.view ?? d.depthStencilAttachment?.view)
      const shadow = !colour || (t?.format === 'bgra8unorm' && t.width === t.height)
      const kind = shadow ? 'shadow' : t?.sampleCount > 1 ? 'scene' : 'screen'
      names.push(`${kind} ${t?.width}x${t?.height}`)
      const at = used
      used += 2
      d = {
        ...d,
        timestampWrites: {
          querySet: set,
          beginningOfPassWriteIndex: at,
          endOfPassWriteIndex: at + 1,
        },
      }
    }
    return begin.call(this, d)
  }
  window.passes = {
    start() {
      ;[used, names, open] = [0, [], true]
    },
    async stop() {
      open = false
      if (!used) return {}
      const read = device.createBuffer({ size: used * 8, usage: 0x0008 | 0x0001 })
      const e = device.createCommandEncoder()
      e.resolveQuerySet(set, 0, used, resolve, 0)
      e.copyBufferToBuffer(resolve, 0, read, 0, used * 8)
      device.queue.submit([e.finish()])
      await read.mapAsync(1)
      const at = new BigUint64Array(read.getMappedRange())
      const out = {}
      names.forEach((n, i) => {
        out[n] = (out[n] ?? 0) + Number(at[i * 2 + 1] - at[i * 2]) / 1e6
      })
      read.destroy()
      return out
    },
  }
}

const settled = () => {
  const map = window.map
  if (!map || document.getElementById('splash')) return false
  return map.idle && map.model.ready && map.prewarmed
}

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: 'chrome' }),
  headless: true,
  args: [
    '--ignore-gpu-blocklist',
    '--enable-unsafe-webgpu',
    '--enable-webgpu-developer-features',
    '--use-angle=metal',
    // Uncapped, to see how much faster than the display it could go; flights are not.
    ...(opts.flights ? [] : ['--disable-gpu-vsync', '--disable-frame-rate-limit']),
  ],
})

const servers = []
const results = {}
try {
  const roots = [['this', ROOT]]
  if (opts.against) roots.unshift(['against', path.resolve(opts.against)])
  const sides = []
  for (const [i, [name, root]] of roots.entries()) {
    const server = await serve(root, 5310 + i)
    servers.push(server)
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: Number(opts.scale),
    })
    page.on('pageerror', (e) => console.error(`${name}: page error:`, e.message))
    if (opts.passes) await page.addInitScript(timePasses)
    const params = new URLSearchParams(VIEWS.whole)
    params.set('bare', '1')
    if (opts.year) params.set('year', opts.year)
    if (opts.webgl) params.set('webgl', '1')
    await page.goto(new URL(`/?${params}`, server.url).href)
    await page.waitForFunction(settled, null, { timeout: 120_000, polling: 250 })
    // Only what is asked for is drawn: the page's own frames would run in between.
    if (!opts.flights) await page.evaluate(() => map.renderer.setAnimationLoop(null))
    sides.push({ name, page })
  }

  if (opts.flights) await fly(sides)
  else await measure(sides)
  if (opts.json) await writeFile(opts.json, JSON.stringify(results, null, 2))
} finally {
  await browser.close()
  for (const s of servers) await s.close()
}
process.exit(0)

/** In the page: puts the camera at a view and draws until all of it is there. */
async function settleAt(query) {
  const p = new URLSearchParams(query)
  const [lon, lat] = p.get('at').split(',').map(Number)
  const at = map.view.constructor.fromLonLat(
    lon,
    lat,
    Number(p.get('km')),
    Number(p.get('pitch') ?? 0),
    Number(p.get('heading') ?? 0),
  )
  Object.assign(map.view.state, at)
  map.view.apply()
  let still = 0
  for (const t0 = performance.now(); still < 20 && performance.now() - t0 < 60_000;) {
    map.tick()
    await new Promise((r) => setTimeout(r, 16))
    still = map.idle ? still + 1 : 0
  }
}

/**
 * In the page: draws `frames` frames as the view sways, one to each of the browser's own
 * animation frames, uncapped (three draws its shadow and its passes once in each, so
 * several drawn in one would leave most of the work out). With `alone`, each is waited
 * for before the next, so a pass's time is its own and not its wait for the frame before.
 */
async function sway([frames, alone, turn]) {
  const { view, renderer } = map
  const home = { ...view.state }
  const queue = renderer.backend.device?.queue
  const step = (i) => {
    const a = Math.sin((i / frames) * Math.PI * 2)
    view.state.heading = home.heading + a * 3
    if (!turn) {
      view.state.x = home.x + a * home.distance * 0.03
      view.state.y = home.y + a * home.distance * 0.02
    }
    view.apply()
    map.tick()
  }
  const next = () => new Promise(requestAnimationFrame)
  // Two frames in flight at the most: one drawn while the next is worked out.
  const flying = []
  const drawn = async () => {
    flying.push(queue?.onSubmittedWorkDone())
    if (flying.length >= (alone ? 1 : 2)) await flying.shift()
  }
  for (let i = -8; i < 0; i++) {
    await next()
    step(i)
    await drawn()
  }
  let [cpu, draws, triangles] = [0, 0, 0]
  const info = renderer.info
  window.passes?.start()
  await Promise.all(flying)
  const t0 = performance.now()
  for (let i = 0; i < frames; i++) {
    await next()
    const t = performance.now()
    step(i)
    cpu += performance.now() - t
    draws += info.render.drawCalls
    triangles += info.render.triangles
    await drawn()
  }
  await Promise.all(flying)
  const ms = performance.now() - t0
  const passes = (await window.passes?.stop()) ?? {}
  for (const k in passes) passes[k] /= frames
  Object.assign(view.state, home)
  view.apply()
  return {
    frame: ms / frames,
    cpu: cpu / frames,
    draws: draws / frames,
    triangles: triangles / frames,
    passes,
  }
}

async function measure(sides) {
  const median = (a) => a.toSorted((x, y) => x - y)[Math.floor(a.length / 2)]
  for (const { name, query } of views) {
    for (const s of sides) await s.page.evaluate(settleAt, query)
    const runs = Object.fromEntries(sides.map((s) => [s.name, []]))
    for (let r = 0; r < rounds; r++)
      // Turn about, and the other first each time.
      for (const s of r % 2 ? sides.toReversed() : sides)
        runs[s.name].push(await s.page.evaluate(sway, [frames, opts.passes, opts.turn]))
    results[name] = {}
    for (const [side, all] of Object.entries(runs)) {
      const of = (k) => median(all.map((r) => r[k]))
      const passes = {}
      for (const k of Object.keys(all[0].passes))
        passes[k] = median(all.map((r) => r.passes[k] ?? 0))
      const r = {
        frame: of('frame'),
        cpu: of('cpu'),
        draws: of('draws'),
        triangles: of('triangles'),
        passes,
      }
      results[name][side] = r
      const was = results[name].against
      const change =
        side === 'this' && was
          ? `  ${((r.frame / was.frame - 1) * 100).toFixed(0).padStart(4)}%`
          : ''
      console.log(
        `${name.padEnd(15)} ${opts.against ? side.padEnd(8) : ''}` +
          `frame ${r.frame.toFixed(1).padStart(6)} ms  cpu ${r.cpu.toFixed(1).padStart(5)} ms  ` +
          `${r.draws.toFixed(0).padStart(5)} draws  ${(r.triangles / 1e6).toFixed(2)} M tris${change}`,
      )
      for (const [k, ms] of Object.entries(passes).sort((a, b) => b[1] - a[1]))
        if (ms > 0.05) console.log(`    ${k.padEnd(24)} ${ms.toFixed(2).padStart(7)} ms`)
    }
  }
}

/** In the page: flies the camera from one view to another over `s` seconds, in real time. */
async function flight([s, from, to]) {
  const { view } = map
  const at = (t) => {
    const e = t * t * (3 - 2 * t)
    const mix = (i) => from[i] + (to[i] - from[i]) * e
    const km = Math.exp(Math.log(from[2]) + Math.log(to[2] / from[2]) * e)
    Object.assign(
      view.state,
      view.constructor.fromLonLat(mix(0), mix(1), km, mix(3), mix(4)),
    )
    view.apply()
  }
  at(0)
  await new Promise((r) => setTimeout(r, 2500))
  const gaps = []
  await new Promise((over) => {
    let [first, last] = [0, 0]
    const next = (now) => {
      if (!first) first = now
      else gaps.push(now - last)
      last = now
      const t = Math.min(1, (now - first) / 1000 / s)
      at(t)
      if (t < 1) requestAnimationFrame(next)
      else over()
    }
    requestAnimationFrame(next)
  })
  return gaps
}

async function fly(sides) {
  for (const [name, path] of Object.entries(FLIGHTS)) {
    const all = Object.fromEntries(sides.map((s) => [s.name, []]))
    for (let r = 0; r < rounds; r++)
      for (const s of r % 2 ? sides.toReversed() : sides) {
        await s.page.bringToFront()
        all[s.name].push(...(await s.page.evaluate(flight, path)))
      }
    results[name] = {}
    for (const [side, gaps] of Object.entries(all)) {
      const sorted = gaps.toSorted((a, b) => a - b)
      const pc = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]
      const r = {
        fps: (1000 * gaps.length) / gaps.reduce((a, b) => a + b, 0),
        // Animation timestamps are rounded, so a 60 Hz tick can read 16.7 ms.
        onTime: gaps.filter((g) => g <= 16.8).length / gaps.length,
        p95: pc(0.95),
        worst: pc(1),
        late: gaps.filter((g) => g > 25).length / gaps.length,
      }
      results[name][side] = r
      console.log(
        `${name.padEnd(12)} ${opts.against ? side.padEnd(8) : ''}` +
          `${r.fps.toFixed(0).padStart(3)} fps  60 Hz ${(r.onTime * 100).toFixed(0).padStart(3)}%  95% within ${r.p95.toFixed(0).padStart(3)} ms  ` +
          `worst ${r.worst.toFixed(0).padStart(4)} ms  late ${(r.late * 100).toFixed(0).padStart(3)}%`,
      )
    }
  }
}
