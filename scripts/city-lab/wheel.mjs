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
  console.log('ready')
  const focused = process.argv.includes('--fast')
  for (const name of focused ? ['fast'] : ['fast', 'bursts', 'boundary', 'gentle']) {
    for (const enabled of focused
      ? [true, false, false, true]
      : process.argv[3] === 'reverse'
        ? [false, true]
        : [true, false]) {
      const before = await backgroundGpu()
      await p.mouse.move(844, 504)
      const r = await p.evaluate(
        async ([enabled, name]) => {
          const { view, renderer, miniature } = map,
            q = renderer.backend.device.queue
          const wait = (t) => new Promise((r) => setTimeout(r, t))
          cityLab.enabled = enabled
          const km = name === 'boundary' ? 2.35 : 5
          Object.assign(view.state, home, { distance: km * 1000 })
          view.apply()
          await wait(1500)
          await q.onSubmittedWorkDone()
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
          const a = rows.filter((r) => r.t < start + duration && r.last && r.end)
          // Durations run to the WebGPU completion callback, in milliseconds.
          const quant = (arr, k = 0.95) =>
            Math.round(arr.sort((x, y) => x - y)[Math.floor((arr.length - 1) * k)])
          const gaps = a.slice(1).map((r, i) => r.end - a[i].end)
          if (!a.length) throw Error('No completed frames')
          return {
            movingFps: +(a.filter((r, i) => !i || r.d !== a[i - 1].d).length / 4.5).toFixed(
              1,
            ),
            events,
            worstInputGap: Math.round(worstInputGap),
            lit: a.filter((r) => r.lit).length,
            used: cityLab.reused - old,
            full: a.filter((r) => !r.used).length,
            repairs: cityLab.opts.repairs?.map((v, i) => v - initial[i]),
            lag: quant(a.map((r) => r.end - r.last)),
            gap: quant(gaps),
            worst: quant(gaps, 1),
            settle: Math.round(rows.at(-1).end - last),
            range: [Math.min(...a.map((r) => r.d)), Math.max(...a.map((r) => r.d))].map(
              Math.round,
            ),
          }
        },
        [enabled, name],
      )
      const after = await backgroundGpu()
      console.log(
        name,
        enabled,
        JSON.stringify({ ...r, backgroundGpuPct: { before, after } }),
      )
    }
  }
} finally {
  await browser.close()
}
