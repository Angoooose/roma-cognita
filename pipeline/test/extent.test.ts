import { describe, expect, it } from 'vitest'
import { projection } from '@roma-cognita/world'
import {
  AGAINST_WALL,
  builtFrom,
  fillTo,
  looseAt,
  missedBy,
  shareIn,
  WALL_DECAY,
  type Curve,
} from '../src/rome/extent.ts'
import { SUBURBS } from '../src/rome/model.ts'
import { patchGround } from '../src/rome/dug.ts'

type Pt = [number, number]
const at = (lon: number, lat: number) => looseAt(projection.forward(lon, lat) as Pt)?.id
const CURVE: Curve = [
  [-132, 0.2],
  [-49, 0.4],
  [13, 0.5],
]
const plots = Array.from({ length: 400 }, (_, i) => ({
  size: 60 + ((i * 37) % 90),
  key: (i * 0.618034) % 1,
}))
const whole = plots.reduce((t, b) => t + b.size, 0) / 0.7

describe('how far the city was built up', () => {
  it('fills to its share in every year, and not past it', () => {
    const years = fillTo(plots, whole, CURVE)
    expect(missedBy(plots, years, whole, CURVE)).toBeLessThan(0.005)
    for (const year of [-100, -70, -20]) {
      const built = plots.reduce(
        (t, b, i) => ((years[i] ?? 99) <= year ? t + b.size : t),
        0,
      )
      expect(built / whole).toBeCloseTo(shareIn(CURVE, year), 1)
    }
  })

  it('shows a share there is no room for', () => {
    const few = plots.slice(0, 60)
    expect(missedBy(few, fillTo(few, whole, CURVE), whole, CURVE)).toBeGreaterThan(0.3)
  })

  it('does not make up elsewhere for what is lost again', () => {
    const some = plots.map((b, i) => ({ ...b, passing: i % 4 === 0 }))
    const lasting = some.reduce((t, b) => (b.passing ? t : t + b.size), 0)
    const years = fillTo(some, lasting / 0.7, CURVE)
    expect(missedBy(some, years, lasting / 0.7, CURVE)).toBeLessThan(0.005)
    expect(some.some((b, i) => b.passing && years[i] !== null)).toBe(true)
  })

  it('has shares that only grow', () => {
    for (const c of [
      AGAINST_WALL.inner,
      AGAINST_WALL.outer,
      WALL_DECAY.merlons,
      WALL_DECAY.parapet,
      WALL_DECAY.broken,
      ...SUBURBS.map((q) => q.roofed),
    ])
      for (let i = 1; i < c.length; i++) expect(c[i][1]).toBeGreaterThanOrEqual(c[i - 1][1])
    // No parapet goes before its merlons, and none of either while the wall was manned.
    for (const [year, share] of WALL_DECAY.parapet)
      expect(share).toBeLessThanOrEqual(shareIn(WALL_DECAY.merlons, year))
    for (const [year, share] of WALL_DECAY.broken)
      expect(share).toBeLessThanOrEqual(shareIn(WALL_DECAY.parapet, year))
    expect(shareIn(WALL_DECAY.merlons, -81)).toBe(0)
    expect(builtFrom(CURVE, 0.6)).toBeNull()
  })

  it('keeps the suburbs looser than the loosest hill, and most of their growth Augustan', () => {
    expect(SUBURBS.map((q) => q.id)).toContain('esquiline-south')
    for (const { roofed } of SUBURBS) {
      expect(shareIn(roofed, 13)).toBeLessThan(0.3)
      const late = shareIn(roofed, 13) - shareIn(roofed, -27)
      expect(late).toBeGreaterThan(shareIn(roofed, -27) - shareIn(roofed, -132))
    }
  })

  it('loosens the hills and leaves the crowded quarters', () => {
    expect(at(12.4965, 41.8999)).toBe('viminal-crest')
    expect(at(12.494, 41.9031)).toBe('quirinal-north')
    expect(at(12.489, 41.8792)).toBe('little-aventine')
    // The shops on the street over the Caelian.
    expect(at(12.49952, 41.88679)).toBe('caelian-east')
    for (const [lon, lat] of [
      [12.4925, 41.8952],
      [12.4965, 41.8968],
      [12.4812, 41.8893],
      [12.4815, 41.883],
    ])
      expect(at(lon, lat)).toBeUndefined()
  })
})

describe('ground filled within the window', () => {
  it('is a patch over its own texels only', () => {
    const g = { x0: 0, y1: 40, width: 10, height: 10, texel: 4 }
    const cells = new Map([
      [23, 5],
      [35, 6],
    ])
    const p = patchGround(g, 'ditch', [-26, 0], cells, (_, v) => v / 2)
    expect([p.col, p.row, p.width, p.height]).toEqual([3, 2, 3, 2])
    expect(p.cm).toEqual([250, 0, 0, 0, 0, 300])
  })
})
