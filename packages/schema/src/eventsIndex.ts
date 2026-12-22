/**
 * What happened, as baked into build/events/events.json, shared by the pipeline that
 * writes it (pipeline/src/events/build.ts) and the app that lists and marks it
 * (apps/explorer).
 *
 * Everything here is derived from data/. People carry only their name and the id the
 * people layer files them under, so the file stays apart from DPRR's CC BY-NC data.
 * There are no zod schemas: the pipeline is the only writer.
 *
 * Years are astronomical (1 BCE = 0, 63 BCE = −62), like everywhere else in the project.
 */
import type { Confidence } from './common.ts'
import type { EventKind, PartyRole } from './entities.ts'
import type { PersonId } from './people.ts'
import type { Year } from './time.ts'

export interface EventsIndex {
  /** Every event, in the order it happened as far as the sources tell. */
  events: EventEntry[]
  /** The claims whose ground an event moved, in or out. */
  grounds: EventGround[]
}

/** One end of an event: the year, and the day where the sources give one. */
export interface EventDate {
  year: Year
  month?: number
  day?: number
  /** As a citation writes it: `9 August 48 BCE`, `c. 81 BCE`. */
  text: string
}

export interface EventEntry {
  id: string
  kind: EventKind
  name: string
  /** Every other name it goes by, for search to match. */
  names: string[]
  summary: string
  from: EventDate
  to: EventDate
  /** The day is by the Roman calendar of the time, not the Julian one. */
  romanCalendar?: true
  partOf: string[]
  after: string[]
  where?: EventPlace
  /** 1 (named at every scale) … 4 (close in). */
  prominence: number
  confidence: Confidence
  parties: EventParty[]
  note?: string
  sources: EventSource[]
}

/** Where to mark it, in plane metres. Left out, the sources put it nowhere. */
export interface EventPlace {
  /** `near` a place rather than at it. */
  near?: true
  /** The settlement or water it was at or near; none for a bare point. */
  name?: string
  /** The settlement's id, where there is one to go to. */
  place?: string
  x: number
  y: number
  /** The ground under it, metres. */
  z: number
  /** Of the place, not of the event: that Munda was fought is certain, and where is not. */
  confidence: Confidence
  note?: string
}

export interface EventParty {
  /** The side it was on in a Roman quarrel, by name: `Caesarians`. */
  faction?: string
  polity?: { id: string; name: string }
  role: PartyRole
  outcome?: 'won' | 'lost' | 'indecisive'
  /** `id` where the people layer has them. */
  people: { name: string; id?: PersonId }[]
  confidence: Confidence
  note?: string
}

/** A passage an event rests on, with its work's citation. */
export interface EventSource {
  id: string
  citation: string
  url?: string
  locator?: string
  passage?: string
  quote?: string
  /** What of the event it states, in words: `the date`, `the place`, `Mark Antony`. */
  backs: string[]
}

export interface EventGround {
  atom: string
  polity: string
  /** The claim's first and last years, to tell it from the polity's others on the ground. */
  from: Year
  to: Year
  startedBy: string[]
  endedBy: string[]
}
