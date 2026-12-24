import type { EventDate, EventEntry, EventsIndex, EventSource } from '@roma-cognita/schema'
import { formatSpan, formatYear } from './year.ts'

/** How a mark says where: at this spot, somewhere near it, or the place itself in doubt. */
export type Spot = 'at' | 'near' | 'doubt'

export function spotOf(e: EventEntry): Spot | null {
  if (!e.where) return null
  if (e.where.confidence === 'uncertain') return 'doubt'
  return e.where.near ? 'near' : 'at'
}

/** What happened, read from build/events (pipeline/src/events/build.ts). */
export class Events {
  readonly all: EventEntry[]
  private byId: Map<string, EventEntry>
  private grounds: EventsIndex['grounds']

  constructor(index: EventsIndex) {
    this.all = index.events
    this.byId = new Map(index.events.map((e) => [e.id, e]))
    this.grounds = index.grounds
  }

  static async load() {
    const res = await fetch('/events/events.json')
    if (!res.ok) throw new Error(`events.json: HTTP ${res.status}`)
    return new Events(await res.json())
  }

  get(id: string) {
    return this.byId.get(id)
  }

  /** What to list for a year: what happened in it, and the wars it fell in the course of. */
  inYear(year: number) {
    const on = this.all.filter((e) => covers(e, year))
    return { events: on.filter((e) => !background(e)), background: on.filter(background) }
  }

  /**
   * A year's list under the wars its events were fought in: each war with what of it fell
   * in the year, those that merely ran on after them, then what was part of no war.
   */
  yearByWar(year: number): WarGroup[] {
    const { events, background: wars } = this.inYear(year)
    const groups = new Map<string, WarGroup>()
    const loose: EventEntry[] = []
    for (const e of events) {
      const war = this.root(e)
      if (war === e) loose.push(e)
      else {
        const g = groups.get(war.id) ?? { war, events: [] }
        groups.set(war.id, g)
        g.events.push(e)
      }
    }
    for (const war of wars)
      if (this.root(war) === war && !groups.has(war.id))
        groups.set(war.id, { war, events: [] })
    // A war with a place of its own heads its events rather than standing among the others.
    const others = loose.filter((e) => !groups.has(e.id))
    const out = [...groups.values()].sort(
      (a, b) => Number(!a.events.length) - Number(!b.events.length),
    )
    return others.length ? [...out, { events: others }] : out
  }

  /** The outermost war an event was part of, or the event itself. */
  private root(e: EventEntry): EventEntry {
    const parent = e.partOf.map((id) => this.get(id)).find(Boolean)
    return parent ? this.root(parent) : e
  }

  /** How many events each year has, for the timeline. */
  counts(): Map<number, number> {
    const out = new Map<number, number>()
    for (const e of this.all) {
      if (background(e)) continue
      for (let y = e.from.year; y <= e.to.year; y++) out.set(y, (out.get(y) ?? 0) + 1)
    }
    return out
  }

  /** Everything an event is made of, its parts' parts too, in order. */
  parts(id: string): EventEntry[] {
    const within = (e: EventEntry): boolean =>
      e.partOf.some((p) => p === id || !!(this.get(p) && within(this.get(p)!)))
    return this.all.filter(within)
  }

  before(e: EventEntry) {
    return e.after.flatMap((id) => this.get(id) ?? [])
  }

  following(e: EventEntry) {
    return this.all.filter((f) => f.after.includes(e.id))
  }

  /** What began and ended a claim: its atom, holder and first year tell it apart. */
  moved(claim: { atom: string; polity: string; from: { year: number } }) {
    const g = this.grounds.find(
      (g) =>
        g.atom === claim.atom && g.polity === claim.polity && g.from === claim.from.year,
    )
    const read = (ids: string[] = []) => ids.flatMap((id) => this.get(id) ?? [])
    return { startedBy: read(g?.startedBy), endedBy: read(g?.endedBy) }
  }
}

export interface WarGroup {
  /** None for what was part of no war. */
  war?: EventEntry
  events: EventEntry[]
}

export const covers = (e: EventEntry, year: number) =>
  e.from.year <= year && year <= e.to.year

/** A war fought over many places is what a year's events are part of, not one of them. */
export const background = (e: EventEntry) => e.kind === 'war' && !e.where

// --- dates ---------------------------------------------------------------------------

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

const day = (d: EventDate, short = false) => {
  if (!d.month) return ''
  const month = MONTHS[d.month - 1]
  return `${d.day ? `${d.day} ` : ''}${short ? month.slice(0, 3) : month}`
}

/** `4–5 January`, `9 March – 2 April`; within one year, so without it. */
function days(e: EventEntry, short = false) {
  const [a, b] = [day(e.from, short), day(e.to, short)]
  if (!a || a === b) return b
  if (!b) return a
  if (e.from.month === e.to.month) return e.from.day ? `${e.from.day}–${b}` : `to ${b}`
  return `${a} – ${b}`
}

/**
 * When it was, beside its name in a year's list, where the year is already said; nothing
 * where no day is known, which is most of them. `short` cuts the months to three letters.
 */
export function whenIn(e: EventEntry, year: number, short = false) {
  if (background(e)) return formatSpan([e.from.year, e.to.year])
  if (e.from.year !== e.to.year) {
    const last = day(e.to, short)
    if (year === e.to.year) return last ? `until ${last}` : `from ${1 - e.from.year}`
    return `to ${last ? `${last} ` : ''}${1 - e.to.year}`
  }
  return days(e, short)
}

/**
 * The line under a name in a year's list: the day, and the place unless the name already
 * says it. Empty where neither is known.
 */
export function whenWhere(e: EventEntry, year: number) {
  const place = e.where?.name && e.name.includes(e.where.name) ? '' : whereIs(e)
  return cap([whenIn(e, year), place].filter(Boolean).join(' · '))
}

/** `near Utica`, `Roma`, `perhaps near Aesernia`; `place in doubt` for a doubtful point. */
export function whereIs(e: EventEntry) {
  const spot = spotOf(e)
  if (!e.where?.name) return spot === 'doubt' ? 'place in doubt' : ''
  return `${WHERE[spot!]}${e.where.name}`
}

/** What goes before a place's name, by how surely the event was there. */
export const WHERE: Record<Spot, string> = {
  at: '',
  near: 'near ',
  doubt: 'perhaps near ',
}

/** When it was, in full: `9 August 48 BCE`, `48 BCE to 27 March 47 BCE`. */
export function whenFull(e: EventEntry) {
  if (e.from.year !== e.to.year) {
    if (!e.from.month && !e.to.month) return formatSpan([e.from.year, e.to.year])
    return `${e.from.text} to ${e.to.text}`
  }
  const d = days(e)
  if (!d) return e.from.text
  // `February to 21 February` said without the month twice over.
  if (d.startsWith('to '))
    return `${day(e.from)} ${formatYear(e.from.year)}, ending on the ${ordinal(e.to.day!)}`
  return `${d} ${formatYear(e.from.year)}`
}

function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd']
  return `${n}${s[((n % 100) - 20) % 10] ?? s[n % 100] ?? s[0]}`
}

// --- who took part -------------------------------------------------------------------

export interface Participant {
  name: string
  id?: EventEntry['parties'][number]['people'][number]['id']
  /** The state they acted for, or the state itself where nobody is named. */
  polity?: { id: string; name: string }
  uncertain: boolean
  note?: string
}

type Outcome = NonNullable<EventEntry['parties'][number]['outcome']>

export interface Side {
  /** What they are called together: a side in a Roman quarrel, or what each did. */
  name?: string
  /** The one state all of them acted for, said once rather than under each. */
  polity?: { id: string; name: string }
  outcome?: Outcome
  who: Participant[]
}

const FOUGHT = new Set<EventEntry['kind']>(['war', 'revolt', 'battle', 'siege', 'march'])

/**
 * Who took part, in the groups the panel heads. Where it was fought, by side and how it
 * went for them, the winners first; otherwise by what each did (`Died`).
 */
export function sides(e: EventEntry): Side[] {
  const fought = FOUGHT.has(e.kind)
  // Some of a side may have no outcome of their own: they share their side's. One who
  // is of no side that has an outcome (an envoy, a people caught between) won and lost nothing.
  const sideOf = (p: EventEntry['parties'][number]) => p.faction ?? p.polity?.id
  const fates = new Map(
    e.parties.flatMap((p) => (p.outcome && sideOf(p) ? [[sideOf(p), p.outcome]] : [])),
  )
  const out = new Map<string, Side>()
  for (const p of e.parties) {
    const outcome = fought ? (p.outcome ?? fates.get(sideOf(p))) : undefined
    const name = fought ? (p.faction ?? (outcome ? undefined : part(p))) : did(e.kind, p)
    const key = `${name}|${outcome}`
    const side = out.get(key) ?? { name, outcome, who: [] }
    out.set(key, side)
    const shared = {
      polity: p.polity,
      uncertain: p.confidence === 'uncertain',
      note: p.note,
    }
    if (p.people.length) side.who.push(...p.people.map((x) => ({ ...x, ...shared })))
    else if (p.polity) side.who.push({ ...shared, name: p.polity.name })
    // A side nobody is named for is said by its heading.
    else if (p.faction && p.note) side.who.push({ ...shared, name: p.faction })
  }
  const rank = (s: Side) => (s.outcome === 'won' ? 0 : s.outcome === 'lost' ? 1 : 2)
  return [...out.values()].map(underOneState).sort((a, b) => rank(a) - rank(b))
}

/**
 * Where all of a side acted for one state, it is the side's rather than each one's. A side
 * with no name is headed by it, so the state does not stand among its own people as well.
 */
function underOneState(s: Side): Side {
  const polity = s.who[0]?.polity
  const shared = polity && s.who.every((w) => w.polity?.id === polity.id && !w.uncertain)
  if (!shared || (s.name && s.who.some((w) => w.name === polity.name))) return s
  const who = s.who
    .filter((w) => w.name !== polity.name)
    .map((w) => ({ ...w, polity: undefined }))
  return { ...s, polity, who }
}

/** The part played by one of no side, in a thing that was fought. */
const part = ({ role }: Pick<EventEntry['parties'][number], 'role'>) =>
  role === 'victim' ? 'Suffered' : role === 'envoy' ? 'Envoy' : 'Took part'

function did(
  kind: EventEntry['kind'],
  { role, people }: Pick<EventEntry['parties'][number], 'role' | 'people'>,
) {
  // A people that lost many, or a man a law fell on, did not die of it.
  if (role === 'victim') return kind === 'death' && people.length ? 'Died' : 'Suffered'
  if (role === 'recipient') return 'Concerning'
  return 'Acting'
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// --- how we know -----------------------------------------------------------------------

/** The passages for one thing said of an event, with what our notes add to them. */
export interface Evidence {
  title: string
  notes: string[]
  sources: EventSource[]
}

const DATE = 'the date'
const PLACE = 'the place'

/**
 * An event's passages by what each was read for: what happened, the date, the place and
 * who took part. One that backs several is under each.
 */
export function evidence(e: EventEntry): Evidence[] {
  const of = (test: (s: EventSource) => boolean) => e.sources.filter(test)
  const notes = (...n: (string | undefined)[]) => n.filter((x): x is string => !!x)
  const calendar = 'The day is by the Roman calendar of the time.'
  return [
    {
      title: 'What happened',
      notes: notes(e.note),
      sources: of((s) => !s.backs.length),
    },
    {
      title: 'The date',
      notes: notes(e.romanCalendar && calendar),
      sources: of((s) => s.backs.includes(DATE)),
    },
    {
      title: 'The place',
      notes: notes(e.where?.note),
      sources: of((s) => s.backs.includes(PLACE)),
    },
    {
      title: 'Who took part',
      notes: notes(...e.parties.map((p) => p.note)),
      sources: of((s) => s.backs.some((b) => b !== DATE && b !== PLACE)),
    },
  ].filter((x) => x.notes.length || x.sources.length)
}

/** Whom a passage names, as the panel says under it: `for Caesar and Mark Antony`. */
export function naming(s: EventSource) {
  const who = s.backs.filter((b) => b !== DATE && b !== PLACE)
  if (!who.length) return ''
  const last = who.at(-1)
  return who.length > 1 ? `for ${who.slice(0, -1).join(', ')} and ${last}` : `for ${last}`
}

/** `Certain · 20 passages from 7 works`. */
export function restsOn(e: EventEntry) {
  const works = new Set(e.sources.map((s) => s.id)).size
  return `${cap(e.confidence)} · ${count(e.sources.length, 'passage')} from ${count(works, 'work')}`
}

export const count = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`
