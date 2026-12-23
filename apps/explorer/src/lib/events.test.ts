import type { EventEntry } from '@roma-cognita/schema'
import { describe, expect, it } from 'vitest'
import { backing, Events, sides, spotOf, whatWhere, whenFull, whenIn } from './events.ts'

const y48 = { year: -47, text: '48 BCE' }
const event = (id: string, over: Partial<EventEntry> = {}): EventEntry => ({
  id,
  kind: 'battle',
  name: id,
  names: [],
  summary: 'It happened.',
  from: y48,
  to: y48,
  partOf: [],
  after: [],
  prominence: 2,
  confidence: 'certain',
  parties: [],
  sources: [],
  ...over,
})
const on = (day: number | undefined, month: number, year = -47) => ({
  year,
  month,
  day,
  text: `${day ? `${day} ` : ''}month ${month}, ${1 - year} BCE`,
})
const at = { x: 0, y: 0, z: 0, confidence: 'certain' as const }

describe('a year of events', () => {
  const war = event('war', {
    kind: 'war',
    from: { year: -48, text: '49 BCE' },
    to: { year: -44, text: '45 BCE' },
  })
  const egypt = event('egypt', {
    kind: 'war',
    where: at,
    partOf: ['war'],
    to: { year: -46, text: '47 BCE' },
  })
  const nile = event('nile', {
    partOf: ['egypt'],
    from: { year: -46, text: '47 BCE' },
    to: { year: -46, text: '47 BCE' },
  })
  const events = new Events({
    events: [war, egypt, nile],
    grounds: [
      { atom: 'a', polity: 'p', from: -45, to: -44, startedBy: ['nile'], endedBy: [] },
    ],
  })

  it('keeps a war without a place of its own apart', () => {
    const { events: list, background } = events.inYear(-46)
    expect(list).toEqual([egypt, nile])
    expect(background).toEqual([war])
  })

  it('counts an event in every year it ran, and no such war', () => {
    expect([...events.counts()]).toEqual([
      [-47, 1],
      [-46, 2],
    ])
  })

  it("finds a war's parts, and theirs", () => {
    expect(events.parts('war')).toEqual([egypt, nile])
  })

  it('finds what began a claim by its first year', () => {
    const claim = { atom: 'a', polity: 'p', from: { year: -45 } }
    expect(events.moved(claim).startedBy).toEqual([nile])
    expect(events.moved({ ...claim, from: { year: -60 } }).startedBy).toEqual([])
  })
})

describe('when it was', () => {
  it('says the day in a list, or that none is known', () => {
    expect(whenIn(event('a', { from: on(9, 8), to: on(9, 8) }), -47)).toBe('9 August')
    expect(whenIn(event('a', { from: on(4, 1), to: on(5, 1) }), -47)).toBe('4–5 January')
    expect(whenIn(event('a', { from: on(27, 1), to: on(3, 2) }), -47)).toBe(
      '27 January – 3 February',
    )
    expect(whenIn(event('a', { from: on(undefined, 2), to: on(21, 2) }), -47)).toBe(
      'to 21 February',
    )
    expect(whenIn(event('a'), -47)).toBe('no day known')
  })

  it('says which way an event ran on from the year shown', () => {
    const e = event('a', { to: on(27, 3, -46) })
    expect(whenIn(e, -47)).toBe('to 27 March 47')
    expect(whenIn(e, -46)).toBe('until 27 March')
  })

  it('gives the full date once', () => {
    expect(whenFull(event('a', { from: on(4, 1), to: on(5, 1) }))).toBe(
      '4–5 January 48 BCE',
    )
    expect(whenFull(event('a', { from: on(undefined, 2), to: on(21, 2) }))).toBe(
      'February 48 BCE, ending on the 21st',
    )
    expect(whenFull(event('a'))).toBe('48 BCE')
  })
})

describe('who took part', () => {
  const party = (over: Partial<EventEntry['parties'][number]>) => ({
    role: 'commander' as const,
    people: [],
    confidence: 'certain' as const,
    ...over,
  })

  it('heads a side with how it went, for all on it', () => {
    const e = event('a', {
      parties: [
        party({ faction: 'Caesarians', outcome: 'lost', people: [{ name: 'Caesar' }] }),
        party({ faction: 'Caesarians', people: [{ name: 'Antony' }] }),
        party({ outcome: 'lost', polity: { id: 'g', name: 'Galatia' } }),
      ],
    })
    expect(sides(e).map((s) => [s.title, s.who.map((w) => w.name)])).toEqual([
      ['Caesarians · lost', ['Caesar', 'Antony']],
      ['Also lost', ['Galatia']],
    ])
  })

  it('gives no outcome to one of no side', () => {
    const e = event('a', {
      parties: [
        party({ outcome: 'won', polity: { id: 'r', name: 'Roma' } }),
        party({ polity: { id: 'r', name: 'Roma' }, people: [{ name: 'Caesar' }] }),
        party({ outcome: 'lost', polity: { id: 'b', name: 'Britanni' } }),
        party({ role: 'envoy', people: [{ name: 'Commius' }] }),
        party({ role: 'victim', polity: { id: 'm', name: 'Mandubii' } }),
      ],
    })
    expect(sides(e).map((s) => [s.title, s.who.map((w) => w.name)])).toEqual([
      ['Won', ['Roma', 'Caesar']],
      ['Lost', ['Britanni']],
      ['Envoy', ['Commius']],
      ['Suffered', ['Mandubii']],
    ])
  })

  it('groups what was not fought by what each did', () => {
    const e = event('a', {
      kind: 'death',
      parties: [
        party({ role: 'victim', people: [{ name: 'Pompey' }] }),
        party({ role: 'agent', people: [{ name: 'Achillas' }] }),
      ],
    })
    expect(sides(e).map((s) => s.title)).toEqual(['Died', 'Acting'])
  })

  it('says only of people, and only of a death, that they died', () => {
    const asia = party({ role: 'victim', polity: { id: 'a', name: 'Asia' } })
    const cinna = party({ role: 'victim', people: [{ name: 'Cinna' }] })
    expect(sides(event('a', { kind: 'death', parties: [asia] }))[0].title).toBe('Suffered')
    expect(sides(event('a', { kind: 'law', parties: [cinna] }))[0].title).toBe('Suffered')
  })
})

describe('where it was, and what for', () => {
  it('tells a spot from somewhere near it, and either from a place in doubt', () => {
    expect(spotOf(event('a'))).toBeNull()
    expect(spotOf(event('a', { where: at }))).toBe('at')
    expect(spotOf(event('a', { where: { ...at, near: true } }))).toBe('near')
    expect(
      spotOf(event('a', { where: { ...at, near: true, confidence: 'uncertain' } })),
    ).toBe('doubt')
  })

  it('names the place where there is one', () => {
    expect(
      whatWhere(event('a', { where: { ...at, near: true, name: 'Utica' } })).what,
    ).toBe('Battle near')
    expect(whatWhere(event('a', { where: at }))).toEqual({ what: 'Battle' })
  })

  it('lists what a passage backs', () => {
    const s = { id: 'x', citation: 'X' }
    expect(backing({ ...s, backs: [] })).toBe('')
    expect(backing({ ...s, backs: ['the date'] })).toBe('for the date')
    expect(backing({ ...s, backs: ['A', 'B', 'C'] })).toBe('for A, B and C')
  })
})
