import { Vector3 } from 'three/webgpu'
import { expect, it } from 'vitest'
import { ModelLayer } from '../src/rome/ModelLayer.ts'
import { sun } from '../src/rome/sun.ts'

it('keeps a shadow request until drawn and reuses it only for the same ground and year', () => {
  const model = new ModelLayer()
  const target = new Vector3(-612000, 239000, 0)
  const fit = (width = 500, scale = 0.35) => model.fit(target, width, scale)
  fit()
  fit()
  expect(sun.shadow.needsUpdate).toBe(true)

  // Three clears the request after drawing the shadow.
  sun.shadow.needsUpdate = false
  fit()
  expect(sun.shadow.needsUpdate).toBe(false)

  model.setYear(14)
  fit()
  expect(sun.shadow.needsUpdate).toBe(true)
  sun.shadow.needsUpdate = false
  target.x += 10
  fit()
  expect(sun.shadow.needsUpdate).toBe(true)
  sun.shadow.needsUpdate = false
  fit(600)
  expect(sun.shadow.needsUpdate).toBe(true)
  sun.shadow.needsUpdate = false
  fit(600, 0.6)
  expect(sun.shadow.needsUpdate).toBe(true)
  model.dispose()
})
