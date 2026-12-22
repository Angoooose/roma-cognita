import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { stringify } from 'yaml'
import { readDataset } from '../src/load.ts'
import { checkDataset } from '../src/rules.ts'

type Row = Record<string, unknown>
const ok = { sources: [{ source: 'mrr' }], confidence: 'certain', review: 'draft' }
const names = (text: string) => [{ text, preferred: true }]
const roman = (month: number, day?: number, year = '49 BCE') => ({
  year,
  month,
  day,
  calendar: 'roman-republican',
})

/** A war, two events in it, and the claim one of them began. Passes clean. */
const base = () => ({
  sources: [{ id: 'mrr', kind: 'modern', citation: 'Broughton, MRR' }] as Row[],
  atoms: [
    {
      id: 'north',
      evidence: 'surveyed',
      construction: [{ method: 'box', bbox: [10, 44, 11, 45] }],
      ...ok,
    },
  ] as Row[],
  polities: [
    {
      id: 'urbs',
      kind: 'city-state',
      names: names('Urbs'),
      from: 'before 100 BCE',
      to: 'after 1 CE',
      ...ok,
    },
  ] as Row[],
  claims: [
    {
      atom: 'north',
      polity: 'urbs',
      relation: 'allied',
      from: '49 BCE',
      to: 'after 1 CE',
      startedBy: ['siege'],
      ...ok,
    },
  ] as Row[],
  places: [
    {
      id: 'caput',
      kind: 'settlement',
      location: [10.5, 44.5],
      names: names('Caput'),
      from: 'before 100 BCE',
      to: 'after 1 CE',
      ...ok,
    },
  ] as Row[],
  persons: [
    { id: 'caesar', names: names('Caesar'), dprr: 1, ...ok },
    { id: 'pompey', names: names('Pompey'), ...ok },
  ] as Row[],
  factions: [
    {
      id: 'caesarians',
      names: names('Caesarians'),
      from: '49 BCE',
      to: '45 BCE',
      ...ok,
    },
    {
      id: 'pompeians',
      names: names('Pompeians'),
      from: '49 BCE',
      to: '45 BCE',
      ...ok,
    },
  ] as Row[],
  events: [
    {
      id: 'war',
      kind: 'war',
      names: names('War'),
      summary: 'It happened.',
      from: '49 BCE',
      to: '45 BCE',
      parties: [
        { faction: 'caesarians', people: ['caesar'], role: 'commander', outcome: 'won' },
        { faction: 'pompeians', people: ['pompey'], role: 'commander', outcome: 'lost' },
      ],
      ...ok,
    },
    {
      id: 'march',
      kind: 'march',
      names: names('March'),
      summary: 'It happened.',
      from: roman(1, 11),
      partOf: ['war'],
      where: { at: [10.2, 44.2], confidence: 'uncertain' },
      ...ok,
    },
    {
      id: 'siege',
      kind: 'siege',
      names: names('Siege'),
      summary: 'It happened.',
      from: '49 BCE',
      partOf: ['war'],
      after: ['march'],
      where: { place: 'caput', confidence: 'certain' },
      parties: [{ polity: 'urbs', role: 'defender', outcome: 'lost' }],
      ...ok,
    },
  ] as Row[],
})

const dirs: string[] = []
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

function run(mutate: (f: ReturnType<typeof base>) => void = () => {}) {
  const f = base()
  mutate(f)
  const dir = mkdtempSync(join(tmpdir(), 'roma-cognita-events-'))
  dirs.push(dir)
  for (const [name, rows] of Object.entries(f))
    writeFileSync(join(dir, `${name}.yaml`), stringify(rows))
  mkdirSync(join(dir, 'geometry'))
  const ring = [
    [10, 44],
    [11, 44],
    [11, 45],
    [10, 45],
    [10, 44],
  ]
  writeFileSync(
    join(dir, 'geometry/atoms.geojson'),
    JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          id: 'north',
          properties: {},
          geometry: { type: 'Polygon', coordinates: [ring] },
        },
      ],
    }),
  )
  const { dataset, issues } = readDataset(dir)
  const all = [...issues, ...checkDataset(dataset)]
  const rules = (level: string) => all.filter((i) => i.level === level).map((i) => i.rule)
  return { dataset, all, errors: rules('error'), warnings: rules('warning') }
}

describe('events', () => {
  it('pass clean when every link holds', () => {
    expect(run().all).toEqual([])
  })

  it('account for a polity no claim draws', () => {
    const people = {
      ...base().polities[0],
      id: 'gens',
      kind: 'people',
      names: names('Gens'),
    }
    const undrawn = run((f) => f.polities.push(people)).warnings
    expect(undrawn).toEqual(['undrawn-polity'])
    const named = run((f) => {
      f.polities.push(people)
      f.events[1].parties = [{ polity: 'gens', role: 'defender' }]
    })
    expect(named.all).toEqual([])
  })

  it('end when they began unless they say otherwise', () => {
    const march = run().dataset.events.find((e) => e.id === 'march')!
    expect(march.to).toBe(march.from)
    expect(run((f) => (f.events[1].from = 'before 49 BCE')).errors).toContain('schema')
  })

  it('flatten their parties into a row a person', () => {
    const { participations } = run().dataset
    expect(participations).toHaveLength(3)
    expect(participations[0]).toMatchObject({
      event: 'war',
      person: 'caesar',
      faction: 'caesarians',
      outcome: 'won',
      confidence: 'certain',
      sources: [{ source: 'mrr' }],
    })
    expect(participations[2]).toMatchObject({ event: 'siege', polity: 'urbs' })
  })

  it.each([
    ['missing-event', (f) => (f.events[1].partOf = ['nowhere'])],
    ['missing-event', (f) => (f.events[1].after = ['nowhere'])],
    ['missing-event', (f) => (f.claims[0].startedBy = ['nowhere'])],
    ['missing-place', (f) => (f.events[2].where = { near: 'x', confidence: 'certain' })],
    [
      'missing-feature',
      (f) => (f.events[2].where = { feature: 'x', confidence: 'certain' }),
    ],
    [
      'missing-person',
      (f) => (f.events[2].parties = [{ people: ['nobody'], role: 'agent' }]),
    ],
    [
      'missing-faction',
      (f) => (f.events[2].parties = [{ faction: 'none', role: 'agent' }]),
    ],
    ['missing-polity', (f) => (f.events[2].parties = [{ polity: 'none', role: 'agent' }])],
    ['event-loop', (f) => (f.events[0].partOf = ['siege'])],
    ['event-loop', (f) => (f.events[1].after = ['siege'])],
    ['after-contradicted', (f) => (f.events[2].from = roman(1, 7))],
    ['end-before-start', (f) => (f.events[1].to = roman(1, 7))],
    ['caused-open-end', (f) => (f.claims[0].from = 'before 49 BCE')],
    ['duplicate-dprr', (f) => (f.persons[1].dprr = 1)],
    ['missing-source', (f) => partySources(f, [{ source: 'none' }])],
  ] as [string, (f: ReturnType<typeof base>) => void][])('fail on %s', (rule, mutate) => {
    expect(run(mutate).errors).toContain(rule)
  })

  it('need exactly one place, and a party somebody', () => {
    for (const where of [
      { confidence: 'certain' },
      { place: 'caput', at: [10, 44], confidence: 'certain' },
    ])
      expect(run((f) => (f.events[2].where = where)).errors).toContain('schema')
    expect(run((f) => (f.events[2].parties = [{ role: 'agent' }])).errors).toContain(
      'schema',
    )
  })

  it.each([
    ['outside-event', (f) => (f.events[2].from = '44 BCE')],
    ['cause-year', (f) => (f.claims[0].from = '47 BCE')],
    [
      'two-sides',
      (f) =>
        (f.events[2].parties = [
          { faction: 'caesarians', people: ['caesar'], role: 'attacker' },
          { faction: 'pompeians', people: ['caesar'], role: 'defender' },
        ]),
    ],
    ['unused-person', (f) => (f.events[0].parties = [])],
    ['unused-faction', (f) => (f.events[0].parties = [])],
    ['ended-and-succeeded', (f) => succeed(f)],
  ] as [string, (f: ReturnType<typeof base>) => void][])('warn on %s', (rule, mutate) => {
    expect(run(mutate).warnings).toContain(rule)
  })

  it('let a polity be in the event that ended it, the year after its last', () => {
    const last = (to: string) =>
      run((f) => {
        f.polities.push({ ...f.polities[0], id: 'regnum', names: names('Regnum'), to })
        const parties = f.events[2].parties as Row[]
        parties.push({ polity: 'regnum', role: 'recipient' })
      }).warnings
    expect(last('50 BCE')).not.toContain('outside-polity')
    expect(last('51 BCE')).toContain('outside-polity')
  })

  it('let an event end a claim the year after its last', () => {
    const { all } = run((f) => {
      f.claims[0] = {
        ...f.claims[0],
        from: 'before 60 BCE',
        to: '50 BCE',
        startedBy: [],
        endedBy: ['siege'],
      }
    })
    expect(all).toEqual([])
  })
})

function partySources(f: ReturnType<typeof base>, sources: Row[]) {
  const parties = f.events[0].parties as Row[]
  parties[0].sources = sources
}

function succeed(f: ReturnType<typeof base>) {
  const c = f.claims[0]
  f.claims = [
    { ...c, from: 'before 60 BCE', to: '49 BCE', startedBy: [], endedBy: ['siege'] },
    { ...c, from: '48 BCE', startedBy: [] },
  ]
}
