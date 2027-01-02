import { expect, it } from 'vitest'
import { EDGE_CLAMP_M, type FieldsInput, LAND, layFields } from '../src/rome/fields.ts'

/** Flat open country, 1.2 km a side, with one road across it, and any monuments and earth roads given. */
function country(monuments: FieldsInput['monuments'] = [], ways: FieldsInput['ways'] = []) {
  const grid = { x0: 0, y1: 1200, width: 300, height: 300, texel: 4 }
  const n = grid.width * grid.height
  const flat = (v: number) => new Float32Array(n).fill(v)
  const input: FieldsInput = {
    grid,
    smooth: flat(50),
    water: flat(16),
    city: flat(48),
    reach: flat(0),
    roadDist: flat(100),
    roads: [
      [
        [0, 300],
        [1200, 700],
      ],
    ],
    circuit: [
      [-900, 0],
      [-800, 0],
      [-800, 100],
      [-900, 0],
    ],
    riverRings: [
      [
        [-3000, 0],
        [-2900, 0],
        [-2900, 100],
        [-3000, 0],
      ],
    ],
    waterLevel: 10,
    monuments,
    ways,
    built: [],
    markets: [],
    open: [],
    foot: [],
    worn: [],
    grounds: [],
    rock: [],
  }
  const { rgba, plotAt } = layFields(input)
  return {
    ...grid,
    plot: (i: number) =>
      plotAt([((i % 300) + 0.5) * 4, 1200 - (Math.floor(i / 300) + 0.5) * 4]).key,
    open: (i: number) => rgba[i * 4] >> 4 === LAND.open,
    hedge: (i: number) => ((rgba[i * 4 + 2] - 128) / 127) * EDGE_CLAMP_M,
  }
}

it('crosses from one plot to the next only on the line between them', () => {
  // A signed distance changes no faster than the ground is crossed; the lanes' wander
  // stretches it by up to about two thirds. A field that jumped from clamp to clamp would change by 12 m.
  const { width, height, texel, hedge } = country()
  let crossings = 0
  let steepest = 0
  for (let r = 0; r + 1 < height; r++)
    for (let c = 0; c + 1 < width; c++) {
      const i = r * width + c
      for (const j of [i + 1, i + width]) {
        if (hedge(i) * hedge(j) >= 0) continue
        crossings++
        steepest = Math.max(steepest, Math.abs(hedge(i) - hedge(j)))
      }
    }
  expect(crossings).toBeGreaterThan(1000)
  expect(steepest).toBeLessThan(texel * 2)
})

it('leaves a scrap of a plot too small for the grid to the hedge', () => {
  const { width, height, hedge, plot } = country()
  const plots = new Map<string, number[]>()
  for (let i = 0; i < width * height; i++)
    plots.set(plot(i), [...(plots.get(plot(i)) ?? []), i])
  const small = [...plots.values()].filter((texels) => texels.length <= 3)
  expect(small.length).toBeGreaterThan(5)
  for (const texels of small) for (const i of texels) expect(hedge(i)).toBe(0)
  for (const texels of plots.values())
    if (texels.length > 20) expect(texels.some((i) => hedge(i) !== 0)).toBe(true)
})

it('leaves no scrap of a plot beside the open ground that cuts it', () => {
  // Turned, so its edges cut plots every way.
  const { open, plot, width, height, texel } = country([
    [
      [500, 700],
      [640, 760],
      [580, 900],
      [440, 840],
      [500, 700],
    ],
  ])
  const plots = new Map<string, { open: number; left: number }>()
  for (let i = 0; i < width * height; i++) {
    const p = plots.get(plot(i)) ?? { open: 0, left: 0 }
    p[open(i) ? 'open' : 'left']++
    plots.set(plot(i), p)
  }
  const cut = [...plots.values()].filter((p) => p.open && p.left)
  expect(cut.length).toBeGreaterThan(3)
  for (const { left } of cut) expect(left * texel ** 2).toBeGreaterThanOrEqual(400)
})

it('works no plot on a road of earth, and leaves the plots beside it', () => {
  const line: [number, number][] = [
    [300, 200],
    [600, 620],
    [900, 1000],
  ]
  const { open, hedge } = country([], [{ line, half: 8 }])
  const at = (x: number, y: number) => Math.floor((1200 - y) / 4) * 300 + Math.floor(x / 4)
  for (let k = 0; k + 1 < line.length; k++)
    for (let t = 0; t <= 1; t += 0.02) {
      const [x, y] = [0, 1].map((c) => line[k][c] + (line[k + 1][c] - line[k][c]) * t)
      expect(open(at(x, y))).toBe(true)
      expect(Math.abs(hedge(at(x, y)))).toBeGreaterThan(EDGE_CLAMP_M - 0.1)
    }
  expect(open(at(300, 620))).toBe(false)
  expect(open(at(800, 620))).toBe(false)
})
