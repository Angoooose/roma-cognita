// Launch the lab server and compare both rendering paths in the same tab.
import { chromium } from 'playwright-core'
import { server } from './preview.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const out = process.argv[2]
if (out) await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-angle=metal'],
})
const errors = []
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 860 },
    deviceScaleFactor: 2,
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const settle = () =>
    page.waitForFunction(
      () =>
        window.map?.idle &&
        map.prewarmed &&
        map.model.ready &&
        !map.miniature.finishMotion &&
        !document.getElementById('splash'),
      null,
      { timeout: 120000, polling: 150 },
    )
  await page.goto(
    server.resolvedUrls.local[0] +
      '?bare=1&year=14CE&km=5&pitch=45&heading=20&at=12.487,41.893',
  )
  await settle()
  assert.equal(await page.evaluate(() => map.backend), 'WebGPU')
  const switchMode = async (enabled) => {
    if ((await page.evaluate(() => cityLab.enabled)) !== enabled)
      await page.keyboard.press('Shift+KeyR')
    await settle()
    assert.equal(await page.evaluate(() => cityLab.enabled), enabled)
  }
  const shot = async (name) => {
    if (out) await page.screenshot({ path: path.join(out, name + '.png') })
  }
  // Warm the shaders for both distance extremes before the measured runs.
  for (const km of [18, 2.5, 5]) {
    await page.evaluate((k) => {
      map.view.state.distance = k * 1000
      map.view.apply()
    }, km)
    await settle()
  }
  for (let round = 0; round < 2; round++) {
    for (const enabled of round ? [false, true] : [true, false]) {
      await switchMode(enabled)
      await page.evaluate(() => {
        Object.assign(map.view.state, { distance: 6300, heading: 20 })
        map.view.apply()
      })
      await settle()
      const result = await page.evaluate(runCamera)
      console.log(JSON.stringify({ enabled, round, ...result }))
      assert.equal(result.reused > 0, enabled)
      await settle()
      if (!round) await shot(enabled ? 'rest-lab' : 'rest-reference')
    }
  }
  assert.deepEqual(errors.slice(0, 3), [])
} finally {
  await browser.close()
  await server.close()
}

async function runCamera() {
  const { miniature, view, renderer } = map
  const q = renderer.backend.device.queue
  const original = miniature.render
  const before = cityLab.reused
  const results = {}
  let rows = [],
    event
  // Timestamp updates in the same clock as the promise callbacks. Include all work
  // submitted through the miniature pass. This measures no display scanout.
  miniature.render = function () {
    const row = { event, start: performance.now() }
    original.call(this)
    row.submitted = performance.now()
    rows.push(row)
    q.onSubmittedWorkDone().then(() => {
      row.end = performance.now()
    })
  }
  const pct = (a, p) =>
    +a.toSorted((x, y) => x - y)[Math.floor((a.length - 1) * p)].toFixed(1)
  const frame = () => new Promise((r) => requestAnimationFrame(r))
  try {
    for (const [name, km, heading, ms] of [
      ['short', 4.9, 20, 3500],
      ['turn', 5, 140, 5000],
      ['out', 18, 140, 4500],
      ['in', 2.5, 140, 5500],
    ]) {
      const home = { ...view.state }
      rows = []
      let events = 0
      const first = await frame()
      let now = first
      while (true) {
        const u = Math.min(1, (now - first) / ms),
          t = u * u * (3 - 2 * u)
        event = performance.now()
        events++
        view.state.distance = home.distance * Math.pow((km * 1000) / home.distance, t)
        view.state.heading = home.heading + (heading - home.heading) * t
        view.apply()
        if (u === 1) break
        now = await frame()
      }
      const end = event
      // Allow the final input and the exact resting frame to complete.
      await frame()
      while (map.dirty || miniature.finishMotion) await frame()
      await q.onSubmittedWorkDone()
      const samples = rows.filter((r) => r.event != null && r.event < end && r.end != null)
      const gaps = samples.slice(1).map((r, i) => r.end - samples[i].end)
      results[name] = {
        frames: samples.length,
        events,
        fps: +((1000 * samples.length) / (now - first)).toFixed(2),
        wait95: pct(
          samples.map((r) => r.end - r.event),
          0.95,
        ),
        gap95: pct(gaps, 0.95),
        worst: pct(gaps, 1),
        over33: gaps.filter((t) => t > 33.5).length,
        settle: +(performance.now() - end).toFixed(1),
      }
    }
  } finally {
    miniature.render = original
  }
  return { results, reused: cityLab.reused - before }
}
