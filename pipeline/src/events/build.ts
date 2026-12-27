/**
 * Bakes data/events for the app:
 *
 * - `build/events/events.json`: every event in the order it happened, with where to mark
 *   it, who took part, and its passages with their links; and the claims whose ground an
 *   event moved. The shape is `EventsIndex` in packages/schema.
 *
 * It reads heights from Mapterhorn (lib/dem.ts), so its first run needs the network.
 *
 *   npm run events -w pipeline
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type {
  EventDate,
  EventEntry,
  EventPlace,
  EventsIndex,
  EventSource,
  HistoricalEvent,
  LonLat,
} from '@roma-cognita/schema'
import { projection } from '@roma-cognita/world'
import { lonLatToPixel, readDem } from '../lib/dem.ts'
import { loadDataset, ROOT_DIR } from '../load.ts'
import { passageUrl, workUrl } from '../passages/passage.ts'
import { inOrder } from './order.ts'

const OUT = join(ROOT_DIR, 'build/events')
/** The zoom heights are read at, as for settlements (labels/build.ts): ~100 m texels. */
const ELEVATION_Z = 10

const data = loadDataset()
const persons = new Map(data.persons.map((p) => [p.id, p]))
const factions = new Map(data.factions.map((f) => [f.id, f]))
const places = new Map(data.places.map((p) => [p.id, p]))
const works = new Map(data.sources.map((s) => [s.id, s]))

const preferred = (names: { text: string; preferred?: boolean }[]) =>
  (names.find((n) => n.preferred) ?? names[0]).text

/** What a place, feature or polity was called in `year`. */
function nameOf(kind: string, id: string, year: number) {
  const names = data.names.filter((n) => n.target.kind === kind && n.target.id === id)
  const chosen = names.filter((n) => n.preferred)
  const name =
    chosen.find((n) => n.from.year <= year && year <= n.to.year) ?? chosen[0] ?? names[0]
  if (!name) throw new Error(`${kind} ${id} has no name`)
  return name.text
}

async function heightAt([lon, lat]: LonLat) {
  const r = await readDem({ west: lon, east: lon, south: lat, north: lat }, ELEVATION_Z)
  const [px, py] = lonLatToPixel(ELEVATION_Z, lon, lat)
  const h = r.data[Math.floor(py - r.y0) * r.width + Math.floor(px - r.x0)]
  return Math.max(0, Math.round(h))
}

async function placed(e: HistoricalEvent): Promise<EventPlace | undefined> {
  const w = e.where
  // A river has no one spot to mark, so an event at a feature is listed without one.
  if (!w || w.feature) return undefined
  const id = w.place ?? w.near
  const at = w.at ?? places.get(id!)!.location
  const [x, y] = projection.forward(...at)
  return {
    near: w.near ? true : undefined,
    name: id && nameOf('place', id, e.from.year),
    place: id,
    x: Math.round(x),
    y: Math.round(y),
    z: await heightAt(at),
    confidence: w.confidence,
    note: w.note,
  }
}

const date = (d: HistoricalEvent['from']): EventDate => ({
  year: d.year,
  month: d.month,
  day: d.day,
  text: d.text,
})

/** What a person was called in `year`: a name with dates holds within them, over one without. */
function personName(id: string, year: number) {
  const { names } = persons.get(id)!
  const dated = names.find(
    (n) =>
      n.preferred &&
      (n.from || n.to) &&
      (!n.from || n.from.year <= year) &&
      (!n.to || year <= n.to.year),
  )
  return dated?.text ?? preferred(names)
}

/** The fields a passage may support, in the words the panel prints: `for the date`. */
function inWords(field: string): string | undefined {
  switch (field) {
    case 'from':
    case 'to':
      return 'the date'
    case 'where':
      return 'the place'
    case 'outcome':
      return 'the outcome'
    case 'parties':
    case 'people':
    case 'role':
      return 'who took part'
    case 'faction':
      return 'their side'
    case 'partOf':
      return 'the war it was part of'
    default:
      return undefined
  }
}

/** Every passage once, the event's and then its parties', with all it was cited for. */
function sourcesOf(e: HistoricalEvent): EventSource[] {
  const out = new Map<string, EventSource>()
  const add = (s: HistoricalEvent['sources'][number], backs: (string | undefined)[]) => {
    const key = `${s.source}|${s.locator}|${s.quote}`
    let entry = out.get(key)
    if (!entry) {
      entry = {
        id: s.source,
        citation: works.get(s.source)?.citation ?? s.source,
        url: works.get(s.source)?.url ?? workUrl(s.source),
        locator: s.locator,
        passage: s.url ?? passageUrl(s.source, s.locator),
        quote: s.quote,
        backs: [],
      }
      out.set(key, entry)
    }
    for (const b of backs) if (b && !entry.backs.includes(b)) entry.backs.push(b)
  }
  for (const s of e.sources)
    add(
      s,
      (s.supports ?? []).map((f) => inWords(f)),
    )
  for (const p of e.parties) {
    // A party's passage is for the people in it, or the state where it names nobody.
    const who = p.people.length
      ? p.people.map((id) => personName(id, e.from.year))
      : p.polity
        ? [nameOf('polity', p.polity, e.from.year)]
        : []
    for (const s of p.sources ?? []) add(s, s.supports?.length ? who : [])
  }
  return [...out.values()]
}

async function entry(e: HistoricalEvent): Promise<EventEntry> {
  const name = preferred(e.names)
  const roman = [e.from, e.to].some((d) => d.month && d.calendar === 'roman-republican')
  return {
    id: e.id,
    kind: e.kind,
    name,
    names: e.names.map((n) => n.text).filter((t) => t !== name),
    summary: e.summary,
    from: date(e.from),
    to: date(e.to),
    romanCalendar: roman || undefined,
    partOf: e.partOf,
    after: e.after,
    where: await placed(e),
    prominence: e.prominence ?? 4,
    confidence: e.confidence,
    parties: e.parties.map((p) => ({
      faction: p.faction && preferred(factions.get(p.faction)!.names),
      polity: p.polity
        ? { id: p.polity, name: nameOf('polity', p.polity, e.from.year) }
        : undefined,
      role: p.role,
      outcome: p.outcome,
      people: p.people.map((id) => {
        const { dprr } = persons.get(id)!
        return {
          name: personName(id, e.from.year),
          id: dprr ? (`dprr:${dprr}` as const) : undefined,
        }
      }),
      confidence: p.confidence ?? e.confidence,
      note: p.note,
    })),
    note: e.note,
    sources: sourcesOf(e),
  }
}

const ordered = inOrder(
  data.events.map((e) => ({
    id: e.id,
    year: e.from.year,
    date: e.from.month ? e.from.month * 100 + (e.from.day ?? 0) : null,
    after: e.after,
    event: e,
  })),
)
const index: EventsIndex = {
  events: [],
  grounds: data.claims
    .filter((c) => c.startedBy.length || c.endedBy.length)
    .map((c) => ({
      atom: c.atom,
      polity: c.polity,
      from: c.from.year,
      to: c.to.year,
      startedBy: c.startedBy,
      endedBy: c.endedBy,
    })),
}
for (const { event } of ordered) index.events.push(await entry(event))

mkdirSync(OUT, { recursive: true })
writeFileSync(join(OUT, 'events.json'), JSON.stringify(index))
const marked = index.events.filter((e) => e.where).length
console.log(
  `${index.events.length} events, ${marked} on the map, ${index.grounds.length} claims they moved`,
)
for (const e of index.events)
  console.log(`  ${e.from.text.padEnd(22)} ${e.name}${e.where ? '' : ' (no place)'}`)
