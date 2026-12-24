import { expect, it } from 'vitest'
import { MapCamera } from '../src/camera/MapCamera.ts'

const HELD_AT = 100_000

/** A camera looking down on (0, 0), and a way to scroll it with the pointer at a pixel. */
function camera(distance: number) {
  const on = new Map<string, (e: unknown) => void>()
  const el = {
    clientHeight: 800,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 800 }),
    addEventListener: (k: string, f: (e: unknown) => void) => on.set(k, f),
  }
  const view = new MapCamera(el as unknown as HTMLElement, {
    x: 0,
    y: 0,
    distance,
    pitch: 0,
  })
  const scroll = (deltaY: number, clientX = 400, clientY = 400) =>
    on.get('wheel')!({ deltaY, clientX, clientY, preventDefault() {} })
  view.hold = { at: () => HELD_AT, to: 20_000 }
  return { view, scroll }
}
/** Runs the flight under way to its end. */
const land = (view: MapCamera) => view.step(performance.now() + 10_000)

it('slows to a stop where it is held, and goes on once released', () => {
  const { view, scroll } = camera(1_000_000)
  for (let i = 0; i < 60; i++) scroll(-60)
  expect(view.state.distance).toBeGreaterThanOrEqual(HELD_AT)
  expect(view.state.distance).toBeLessThan(HELD_AT * 1.1)
  expect(view.isHeld).toBe(true)
  view.release()
  land(view)
  expect(view.state.distance).toBeCloseTo(20_000, 0)
  expect(view.isHeld).toBe(false)
})

it('keeps the ground under the pointer there as it goes on', () => {
  const { view, scroll } = camera(1_000_000)
  for (let i = 0; i < 60; i++) scroll(-60, 600, 300)
  const before = view.ground(600, 300)!
  view.release()
  view.step(performance.now() + 600)
  land(view)
  const after = view.ground(600, 300)!
  expect(after.distanceTo(before)).toBeLessThan(1)
})

it('forgets where it was going when the reader zooms out again', () => {
  const { view, scroll } = camera(120_000)
  for (let i = 0; i < 10; i++) scroll(-60)
  scroll(60)
  expect(view.isHeld).toBe(false)
  const { distance } = view.state
  view.release()
  expect(view.step(performance.now())).toBe(false)
  expect(view.state.distance).toBe(distance)
})

it('flies as near as it may, and the rest of the way once released', () => {
  const { view } = camera(1_000_000)
  view.flyTo({ x: 5000, y: 0, distance: 6000 })
  expect(view.isHeld).toBe(false)
  land(view)
  expect(view.state.distance).toBeCloseTo(HELD_AT, 0)
  expect(view.isHeld).toBe(true)
  view.release()
  land(view)
  expect([view.state.x, Math.round(view.state.distance)]).toEqual([5000, 6000])
})
