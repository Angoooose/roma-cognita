import { describe, expect, it } from 'vitest'
import { projection } from '@roma-cognita/world'
import {
  areaAt,
  AREAS,
  EXCAVATED_HOUSES,
  excavatedHouses,
  PALATINE_TOP_M,
  profileAt,
} from '../src/rome/areas.ts'
import { layCity, LOT_KIND, type CityInput } from '../src/rome/city.ts'
import { loadDataset } from '../src/load.ts'

type Pt = [number, number]
const plane = (lon: number, lat: number) => projection.forward(lon, lat) as Pt
/** A small seeded generator, 0 to 1. */
const seeded = (n: number) => () => (n = (n * 16807) % 2147483647) / 2147483647
const far = () => Infinity

describe('the areas of the city', () => {
  it('puts a hill in its own area', () => {
    const places = new Map(loadDataset().places.map((p) => [p.id, p]))
    for (const [id, area] of [
      ['subura', 'subura'],
      ['carinae', 'carinae'],
      ['mons-aventinus', 'aventine'],
      ['mons-caelius', 'caelian'],
      ['velabrum', 'velabrum'],
      ['velia-roma', 'velia'],
    ])
      expect(areaAt(plane(...places.get(id)!.location)).id).toBe(area)
  })

  it('has one profile for each area, each a share and a range', () => {
    expect(new Set(AREAS.map((a) => a.id)).size).toBe(AREAS.length)
    for (const a of AREAS) {
      expect(a.storeys[0]).toBeLessThanOrEqual(a.storeys[1])
      for (const share of [a.open, a.trees, a.great?.share ?? 0]) {
        expect(share).toBeGreaterThanOrEqual(0)
        expect(share).toBeLessThan(1)
      }
    }
  })

  it('has no flats behind the houses on the Palatine’s top, and warehouses by the river', () => {
    const palatine = plane(12.487, 41.8887)
    expect(profileAt(palatine, PALATINE_TOP_M + 10, far).gardens).toBe(true)
    expect(profileAt(palatine, PALATINE_TOP_M - 10, far).gardens).toBeUndefined()
    const aventine = plane(12.4797, 41.8845)
    expect(profileAt(aventine, 14, () => 100).warehouses).toBe(true)
    expect(profileAt(aventine, 40, () => 100).warehouses).toBeUndefined()
  })
})

describe('the excavated houses', () => {
  it('are all placed inside the city, once each', () => {
    const found = excavatedHouses()
    expect(found.map((h) => h.investigation)).toEqual(EXCAVATED_HOUSES)
    for (const { at } of found) expect(at.every(Number.isFinite)).toBe(true)
  })

  it('each have a great house on or beside them', () => {
    const site: Pt = [60, 90]
    const input: CityInput = {
      circuit: [
        [0, 0],
        [200, 0],
        [200, 200],
        [0, 200],
      ],
      gates: [],
      streets: [],
      forum: [[100, 100]],
      squares: [],
      pieces: [],
      monuments: [],
      at: () => 40,
      slopeAt: () => 0,
      wet: () => false,
      // No great houses of the area's own.
      profileAt: () => ({
        ...AREAS.find((a) => a.id === 'oppian')!,
        great: undefined,
        small: 0,
      }),
      houses: [site],
      rand: seeded(7),
    }
    const city = layCity(input)
    const plot = city.sited.get(site)
    expect(plot).toBeTruthy()
    const away = Math.min(...plot!.map((q) => Math.hypot(q[0] - site[0], q[1] - site[1])))
    expect(away).toBeLessThan(40)
    expect(
      city.lots.filter((l) => l.kind === LOT_KIND.house && l.whole === plot),
    ).not.toHaveLength(0)
  })
})
