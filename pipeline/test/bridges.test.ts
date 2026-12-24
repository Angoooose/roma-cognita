import { describe, expect, it } from 'vitest'
import { type BridgeSite, deckProfile, endsOf, landings } from '../src/rome/bridges.ts'
import { DESIGNS } from '../src/rome/designs.ts'

type Pt = [number, number]
const straight = (a: Pt, b: Pt): Pt[] => [a, b]
const never = () => false

describe('a bridge’s approaches', () => {
  it('come down to the height of the bank at each end', () => {
    const deck = deckProfile(DESIGNS['pons-cestius'], [5, 2], [true, false])
    expect(deck.z[0]).toBeCloseTo(5, 1)
    expect(deck.z[deck.z.length - 1]).toBeCloseTo(2, 1)
  })

  it('end past the strand on a natural bank', () => {
    const deck = deckProfile(DESIGNS['pons-cestius'], [9, 9])
    expect(-deck.from).toBeGreaterThanOrEqual(deck.water / 2 + 18)
    expect(deck.from + deck.z.length - 1).toBeGreaterThanOrEqual(deck.water / 2 + 18)
  })

  it('are met at their ends, one on each bank', () => {
    const site: BridgeSite = {
      id: 'pons-aemilius',
      centre: [100, 200],
      axis: [1, 0],
      water: 135,
      moved: 0,
    }
    const [a, b] = endsOf(site, DESIGNS['pons-aemilius'], () => 2)
    expect(a.end[0]).toBeGreaterThan(100 + 135 / 2)
    expect(b.end[0]).toBeLessThan(100 - 135 / 2)
    expect(a.end[1]).toBeCloseTo(200)
  })
})

describe('the way from a bridge’s end', () => {
  const end: Pt = [0, 0]
  it('goes to the nearest street', () => {
    const near: Pt[] = [
      [-50, 40],
      [50, 40],
    ]
    const far: Pt[] = [
      [-50, -90],
      [50, -90],
    ]
    expect(landings([{ end }], [far, near], never, never, straight)).toEqual([
      [end, [0, 40]],
    ])
  })

  it('does not go to a street across the river', () => {
    const over: Pt[] = [
      [-50, 40],
      [50, 40],
    ]
    const back: Pt[] = [
      [-50, -90],
      [50, -90],
    ]
    const river = ([, y]: Pt) => y > 10 && y < 30
    expect(landings([{ end }], [over, back], river, never, straight)[0][1][1]).toBe(-90)
  })

  it('joins a street where nothing stands on it, a point of no length in its line', () => {
    const street: Pt[] = [
      [-50, 40],
      [-50, 40],
      [50, 40],
    ]
    const built = ([x]: Pt) => Math.abs(x) < 20
    const [way] = landings([{ end }], [street], never, built, straight)
    expect(Math.abs(way[1][0])).toBeGreaterThanOrEqual(20)
    expect(way[1][1]).toBe(40)
  })

  it('is not drawn where a street comes to the end itself', () => {
    const street: Pt[] = [
      [0, 5],
      [0, 90],
    ]
    expect(landings([{ end }], [street], never, never, straight)).toEqual([])
  })
})
