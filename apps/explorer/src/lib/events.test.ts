import type { EventEntry } from '@roma-cognita/schema'
import { describe, expect, it } from 'vitest'
import {
  Events,
  evidence,
  naming,
  restsOn,
  sides,
  spotOf,
  whenFull,
  whenIn,
  whenWhere,
  whereIs,
} from './events.ts'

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

  it('lists a year under the outermost war, then what was part of none', () => {
    const law = event('law', { kind: 'law', from: nile.from, to: nile.to })
    const other = event('other', { kind: 'war', from: war.from, to: war.to })
    const placed = event('placed', { kind: 'war', where: at, from: nile.from, to: nile.to })
    const siege = event('siege', { partOf: ['placed'], from: nile.from, to: nile.to })
    const all = new Events({
      events: [law, other, war, egypt, nile, placed, siege],
      grounds: [],
    })
    expect(all.yearByWar(-46)).toEqual([
      { war, events: [egypt, nile] },
      { war: placed, events: [siege] },
      { war: other, events: [] },
      { events: [law] },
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
  it('says the day in a list, or nothing where none is known', () => {
    expect(whenIn(event('a', { from: on(9, 8), to: on(9, 8) }), -47)).toBe('9 August')
    expect(whenIn(event('a', { from: on(4, 1), to: on(5, 1) }), -47)).toBe('4–5 January')
    expect(whenIn(event('a', { from: on(27, 1), to: on(3, 2) }), -47)).toBe(
      '27 January – 3 February',
    )
    expect(whenIn(event('a', { from: on(undefined, 2), to: on(21, 2) }), -47)).toBe(
      'to 21 February',
    )
    expect(whenIn(event('a'), -47)).toBe('')
    expect(whenIn(event('a', { from: on(9, 8), to: on(9, 8) }), -47, true)).toBe('9 Aug')
  })

  it('says the day and the place under a name, but no place the name gives', () => {
    const utica = { ...at, near: true as const, name: 'Utica' }
    const when = { from: on(9, 8), to: on(9, 8) }
    expect(whenWhere(event('a', { where: utica, ...when }), -47)).toBe(
      '9 August · near Utica',
    )
    expect(whenWhere(event('a', { where: utica }), -47)).toBe('Near Utica')
    expect(whenWhere(event('a', { where: utica, name: 'Death at Utica' }), -47)).toBe('')
    expect(whenWhere(event('a'), -47)).toBe('')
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

  const said = (e: EventEntry) =>
    sides(e).map((s) => [s.outcome, s.name ?? s.polity?.name, s.who.map((w) => w.name)])

  it('gives a side one outcome for all on it, and the winners first', () => {
    const e = event('a', {
      parties: [
        party({ faction: 'Caesarians', outcome: 'lost', people: [{ name: 'Caesar' }] }),
        party({ faction: 'Caesarians', people: [{ name: 'Antony' }] }),
        party({ outcome: 'lost', polity: { id: 'g', name: 'Galatia' } }),
        party({ faction: 'Pompeians', outcome: 'won', people: [{ name: 'Pompey' }] }),
      ],
    })
    expect(said(e)).toEqual([
      ['won', 'Pompeians', ['Pompey']],
      ['lost', 'Caesarians', ['Caesar', 'Antony']],
      ['lost', 'Galatia', []],
    ])
  })

  it('heads a side by its state only where all of it acted for that state', () => {
    const e = event('a', {
      parties: [
        party({ outcome: 'won', people: [{ name: 'Caesar' }] }),
        party({
          outcome: 'won',
          polity: { id: 'e', name: 'Aegyptus' },
          people: [{ name: 'Cleopatra' }],
        }),
      ],
    })
    expect(said(e)).toEqual([['won', undefined, ['Caesar', 'Cleopatra']]])
    expect(sides(e)[0].who[1].polity?.name).toBe('Aegyptus')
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
    expect(said(e)).toEqual([
      ['won', 'Roma', ['Caesar']],
      ['lost', 'Britanni', []],
      [undefined, 'Envoy', ['Commius']],
      [undefined, 'Suffered', ['Mandubii']],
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
    expect(sides(e).map((s) => s.name)).toEqual(['Died', 'Acting'])
  })

  it('says once the state all of a side acted for', () => {
    const roma = { id: 'r', name: 'Roma' }
    const people = [{ name: 'Gracchus' }, { name: 'Scaevola' }]
    const law = event('a', {
      kind: 'law',
      parties: [
        party({ role: 'agent', polity: roma, people }),
        party({ role: 'recipient', polity: roma }),
      ],
    })
    const [acting, concerning] = sides(law)
    expect(acting.polity).toEqual(roma)
    expect(acting.who.map((w) => w.polity)).toEqual([undefined, undefined])
    expect(concerning.polity).toBeUndefined()
    expect(concerning.who[0].name).toBe('Roma')
  })

  it('says only of people, and only of a death, that they died', () => {
    const asia = party({ role: 'victim', polity: { id: 'a', name: 'Asia' } })
    const cinna = party({ role: 'victim', people: [{ name: 'Cinna' }] })
    expect(sides(event('a', { kind: 'death', parties: [asia] }))[0].name).toBe('Suffered')
    expect(sides(event('a', { kind: 'law', parties: [cinna] }))[0].name).toBe('Suffered')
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

  it('says how surely it was at the place it names', () => {
    const utica = { ...at, name: 'Utica' }
    const doubt = { confidence: 'uncertain' as const }
    expect(whereIs(event('a', { where: utica }))).toBe('Utica')
    expect(whereIs(event('a', { where: { ...utica, near: true } }))).toBe('near Utica')
    expect(whereIs(event('a', { where: { ...utica, ...doubt } }))).toBe(
      'perhaps near Utica',
    )
    expect(whereIs(event('a', { where: { ...at, ...doubt } }))).toBe('place in doubt')
    expect(whereIs(event('a', { where: at }))).toBe('')
  })

  it('sorts its passages by what each was read for', () => {
    const [a, b, c] = [[], ['the date', 'Caesar'], ['Caesar', 'Pompey', 'Cato']].map(
      (backs, i) => ({ id: i ? 'x' : 'y', citation: 'X', backs }),
    )
    const e = event('a', {
      sources: [a, b, c],
      where: { ...at, note: 'Nobody says.' },
      romanCalendar: true,
    })
    expect(evidence(e).map((x) => [x.title, x.notes.length, x.sources])).toEqual([
      ['What happened', 0, [a]],
      ['The date', 1, [b]],
      ['The place', 1, []],
      ['Who took part', 0, [b, c]],
    ])
    expect(naming(a)).toBe('')
    expect(naming(b)).toBe('for Caesar')
    expect(naming(c)).toBe('for Caesar, Pompey and Cato')
    expect(restsOn(e)).toBe('Certain · 3 passages from 2 works')
  })
})
