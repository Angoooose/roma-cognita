// Replay changing ctrl+wheel deltas on the canvas, including an off-center
// pinch, sparse events, and repeated crossings of the distance cutoff.
// Run with the city lab server listening on the given port (default 5326).
import { execFileSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'
// Sample outside the timed gesture to avoid counting the test's own draws.
async function backgroundGpu() {
  if (process.platform !== 'darwin') return null
  const samples = []
  for (let i = 0; i < 4; i++) {
    await delay(i ? 500 : 1200)
    const info = execFileSync('ioreg', ['-r', '-c', 'IOAccelerator', '-d', '1'], {
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
    })
    const match = info.match(/"Device Utilization %"\s*=\s*(\d+)/)
    if (!match) return null
    samples.push(Number(match[1]))
  }
  return samples
}

// Apple GPU clients expose cumulative Metal time per command queue. Compare
// only clients that survive the sample window and keep Chrome's GPU separate.
function gpuSnapshot() {
  if (process.platform !== 'darwin') return null
  try {
    const info = execFileSync('ioreg', ['-r', '-c', 'AGXDeviceUserClient', '-d', '1'], {
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
    })
    const clients = new Map()
    for (const block of info.split('+-o')) {
      const id = block.match(/class AGXDeviceUserClient, id (0x[\da-f]+)/)?.[1]
      const pid = Number(block.match(/"IOUserClientCreator" = "pid (\d+),/)?.[1])
      const queues = [...block.matchAll(/"accumulatedGPUTime"=(\d+)/g)]
      if (id && pid && queues.length)
        clients.set(id, { pid, time: queues.reduce((sum, m) => sum + BigInt(m[1]), 0n) })
    }
    return clients.size ? { clients, at: performance.now() } : null
  } catch {
    return null
  }
}
function gpuDelta(start, end, gpuPid) {
  if (!start || !end || !gpuPid) return null
  const totals = new Map()
  let churn = 0
  for (const [id, { pid, time }] of end.clients) {
    const old = start.clients.get(id)
    if (!old || old.pid !== pid || time < old.time) {
      churn++
      continue
    }
    totals.set(pid, (totals.get(pid) ?? 0) + Number(time - old.time) / 1e6)
  }
  for (const id of start.clients.keys()) if (!end.clients.has(id)) churn++
  if (!totals.has(gpuPid)) return null
  const chrome = totals.get(gpuPid)
  totals.delete(gpuPid)
  const others = [...totals].sort((a, b) => b[1] - a[1])
  return {
    windowMs: Math.round(end.at - start.at),
    chromeMs: Math.round(chrome),
    otherMs: Math.round(others.reduce((sum, [, ms]) => sum + ms, 0)),
    topOther: others
      .slice(0, 3)
      .filter(([, ms]) => ms >= 1)
      .map(([pid, ms]) => [pid, Math.round(ms)]),
    churn,
  }
}
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
})
try {
  const p = await browser.newPage({
    viewport: { width: 1440, height: 860 },
    deviceScaleFactor: 2,
  })
  p.on('pageerror', (e) => console.log('error', e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 160))
  })
  await p.goto(
    'http://127.0.0.1:' +
      (process.argv[2] || 5326) +
      '/?at=12.487,41.893&km=5&pitch=45&heading=20&year=14CE',
  )
  await p.waitForFunction(
    () =>
      window.map?.idle &&
      map.prewarmed &&
      map.model.ready &&
      !document.getElementById('splash'),
    null,
    { timeout: 120000 },
  )
  await p.evaluate(() => {
    window.home = { ...map.view.state }
  })
  const cdp = await browser.newBrowserCDPSession()
  let start, gpuTime
  await p.exposeFunction('startGpuSample', () => {
    start = gpuSnapshot()
  })
  await p.exposeFunction('endGpuSample', async () => {
    const end = gpuSnapshot()
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo')
    gpuTime = gpuDelta(start, end, processInfo.find((p) => p.type === 'GPU')?.id)
  })
  console.log('ready')
  const compareJoin = process.argv.includes('--join')
  const focused = compareJoin || process.argv.includes('--fast')
  for (const name of focused ? ['fast'] : ['fast', 'bursts', 'boundary', 'gentle']) {
    for (const enabled of focused
      ? [true, false, false, true]
      : process.argv[3] === 'reverse'
        ? [false, true]
        : [true, false]) {
      const before = await backgroundGpu()
      await p.mouse.move(844, 504)
      const r = await p.evaluate(
        async ([enabled, name, compareJoin]) => {
          const { view, renderer, miniature } = map,
            q = renderer.backend.device.queue
          const wait = (t) => new Promise((r) => setTimeout(r, t))
          cityLab.enabled = compareJoin || enabled
          cityLab.opts.join = !compareJoin || enabled
          const km = name === 'boundary' ? 2.35 : 5
          Object.assign(view.state, home, { distance: km * 1000 })
          view.apply()
          await wait(1500)
          await q.onSubmittedWorkDone()
          await window.startGpuSample()
          const joined = cityLab.joined,
            allocations = cityLab.joinedAllocations
          const rows = []
          let last = 0,
            worstInputGap = 0
          const orig = miniature.render,
            old = cityLab.reused
          const initial = cityLab.opts.repairs?.slice() ?? [0, 0, 0, 0]
          miniature.render = function () {
            const row = {
              t: performance.now(),
              last,
              d: view.state.distance,
              lit: !!this.lit.value,
            }
            orig.call(this)
            rows.push(row)
            row.used = this.finishMotion
            q.onSubmittedWorkDone().then(() => (row.end = performance.now()))
          }
          // The same time-based input curve drives both renderers.
          const duration = 4500,
            period = name === 'gentle' ? 2300 : 1100,
            amp = name === 'gentle' ? 0.18 : name === 'boundary' ? 0.21 : 0.54
          const start = performance.now()
          let prev = 0,
            events = 0
          await new Promise((resolve) => {
            const tick = () => {
              const t = performance.now() - start
              const burst = name === 'bursts'
              let x = amp * Math.sin((2 * Math.PI * t) / period)
              if (burst) x = 0.27 * Math.sin((Math.floor(t / 65) * 65 * 2 * Math.PI) / 1700)
              if (t >= duration) {
                resolve()
                return
              }
              if (x !== prev) {
                const now = performance.now()
                worstInputGap = Math.max(worstInputGap, now - (last || start))
                last = now
                events++
                renderer.domElement.dispatchEvent(
                  new WheelEvent('wheel', {
                    deltaY: (x - prev) * 100,
                    ctrlKey: true,
                    clientX: 844,
                    clientY: 504,
                    bubbles: true,
                    cancelable: true,
                  }),
                )
                prev = x
              }
              setTimeout(tick, 8)
            }
            tick()
          })
          await wait(500)
          await q.onSubmittedWorkDone()
          miniature.render = orig
          await window.endGpuSample()
          const a = rows.filter((r) => r.t < start + duration && r.last && r.end)
          // Durations run to the WebGPU completion callback, in milliseconds.
          const quant = (arr, k = 0.95) =>
            Math.round(arr.sort((x, y) => x - y)[Math.floor((arr.length - 1) * k)])
          const moving = a.filter((r, i) => !i || r.d !== a[i - 1].d)
          const gaps = moving.slice(1).map((r, i) => r.end - moving[i].end)
          const draws = moving.slice(1).map((r, i) => r.t - moving[i].t)
          if (moving.length < 2) throw Error('Too few completed zoom frames')
          return {
            joined: cityLab.joined - joined,
            allocations: cityLab.joinedAllocations - allocations,
            movingFps: +(moving.length / (duration / 1000)).toFixed(1),
            drawGap: quant(draws),
            over50ms: gaps.filter((ms) => ms > 50).length,
            events,
            worstInputGap: Math.round(worstInputGap),
            lit: a.filter((r) => r.lit).length,
            used: cityLab.reused - old,
            full: a.filter((r) => !r.used).length,
            repairs: cityLab.opts.repairs?.map((v, i) => v - initial[i]),
            lag: quant(moving.map((r) => r.end - r.last)),
            gap: quant(gaps),
            worst: quant(gaps, 1),
            settle: Math.round(rows.at(-1).end - last),
            range: [Math.min(...a.map((r) => r.d)), Math.max(...a.map((r) => r.d))].map(
              Math.round,
            ),
          }
        },
        [enabled, name, compareJoin],
      )
      const after = await backgroundGpu()
      console.log(
        name,
        compareJoin ? (enabled ? 'joined' : 'separate') : enabled,
        JSON.stringify({ ...r, gpuTime, backgroundGpuPct: { before, after } }),
      )
    }
  }
} finally {
  await browser.close()
}
