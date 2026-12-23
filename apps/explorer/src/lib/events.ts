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

const day = (d: EventDate) =>
  d.month ? `${d.day ? `${d.day} ` : ''}${MONTHS[d.month - 1]}` : ''

/** `4–5 January`, `9 March – 2 April`; within one year, so without it. */
function days(e: EventEntry) {
  const [a, b] = [day(e.from), day(e.to)]
  if (!a || a === b) return b
  if (!b) return a
  if (e.from.month === e.to.month) return e.from.day ? `${e.from.day}–${b}` : `to ${b}`
  return `${a} – ${b}`
}

/** When it was, beside its name in a year's list, where the year is already said. */
export function whenIn(e: EventEntry, year: number) {
  if (background(e)) return formatSpan([e.from.year, e.to.year])
  if (e.from.year !== e.to.year) {
    const short = 1 - e.to.year
    if (year === e.to.year)
      return day(e.to) ? `until ${day(e.to)}` : `from ${1 - e.from.year}`
    return `to ${day(e.to) ? `${day(e.to)} ` : ''}${short}`
  }
  return days(e) || 'no day known'
}

/** The day on a mark's plate; nothing where none is known. */
export function onPlate(e: EventEntry, year: number) {
  const when = whenIn(e, year)
  return when === 'no day known' ? '' : when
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

export interface Side {
  title: string
  who: Participant[]
}

const FOUGHT = new Set<EventEntry['kind']>(['war', 'revolt', 'battle', 'siege', 'march'])

/**
 * Who took part, in the groups the panel heads. Where it was fought, by side and how it
 * went for them (`Caesarians · won`); otherwise by what each did (`Died`).
 */
export function sides(e: EventEntry): Side[] {
  const fought = FOUGHT.has(e.kind)
  // Some of a side may have no outcome of their own: they share their side's. One who
  // is of no side that has an outcome (an envoy, a people caught between) won and lost nothing.
  const sideOf = (p: EventEntry['parties'][number]) => p.faction ?? p.polity?.id
  const fates = new Map(
    e.parties.flatMap((p) => (p.outcome && sideOf(p) ? [[sideOf(p), p.outcome]] : [])),
  )
  const out = new Map<string, Participant[]>()
  for (const p of e.parties) {
    const title = fought ? sideTitle(p, p.outcome ?? fates.get(sideOf(p))) : did(e.kind, p)
    const who = out.get(title) ?? []
    out.set(title, who)
    const shared = {
      polity: p.polity,
      uncertain: p.confidence === 'uncertain',
      note: p.note,
    }
    if (p.people.length) who.push(...p.people.map((x) => ({ ...x, ...shared })))
    else if (p.polity) who.push({ ...shared, name: p.polity.name })
    else if (p.faction) who.push({ ...shared, polity: undefined, name: p.faction })
  }
  return [...out]
    .map(([title, who]) => ({ title, who }))
    .map((s, _, all) => {
      // Allies of no Roman side, beside one that met the same end.
      const beside = all.some((o) => o.title.endsWith(` · ${s.title.toLowerCase()}`))
      return beside ? { ...s, title: `Also ${s.title.toLowerCase()}` } : s
    })
}

function sideTitle(
  { faction, role }: Pick<EventEntry['parties'][number], 'faction' | 'role'>,
  outcome?: string,
) {
  if (faction) return outcome ? `${faction} · ${outcome}` : faction
  if (outcome) return cap(outcome)
  if (role === 'victim') return 'Suffered'
  return role === 'envoy' ? 'Envoy' : 'Took part'
}

function did(
  kind: EventEntry['kind'],
  { role, people }: Pick<EventEntry['parties'][number], 'role' | 'people'>,
) {
  // A people that lost many, or a man a law fell on, did not die of it.
  if (role === 'victim') return kind === 'death' && people.length ? 'Died' : 'Suffered'
  if (role === 'recipient') return 'Concerning'
  return 'Acting'
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/** What a passage was cited for, as the panel says under it: `for the date and the place`. */
export function backing(s: EventSource) {
  if (!s.backs.length) return ''
  const [last, ...rest] = [...s.backs].reverse()
  return rest.length ? `for ${rest.reverse().join(', ')} and ${last}` : `for ${last}`
}

/** What it was and where, under its name: `Battle near`, then the place. */
export function whatWhere(e: EventEntry): { what: string; name?: string; place?: string } {
  const kind = cap(e.kind)
  if (!e.where?.name) return { what: kind }
  return {
    what: `${kind} ${e.where.near ? 'near' : 'at'}`,
    name: e.where.name,
    place: e.where.place,
  }
}
