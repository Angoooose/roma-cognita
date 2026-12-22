/** What ordering needs of an event. `date` is null where only the year is known. */
export interface Dated {
  id: string
  year: number
  /** The day it began, as a number that sorts within its year. */
  date: number | null
  after: string[]
}

/**
 * Events in the order they happened, as far as the sources tell. Years come first, and
 * nothing comes before what it is recorded as `after`. Within that, a day of its own
 * places an event; one without is placed right behind the last dated event it followed,
 * or else right before the first that followed it. One with neither goes to the end of
 * its year, where its place says nothing.
 */
export function inOrder<T extends Dated>(events: T[]): T[] {
  const byId = new Map(events.map((e) => [e.id, e]))
  const following = new Map<string, T[]>()
  for (const e of events)
    for (const id of e.after) following.set(id, [...(following.get(id) ?? []), e])
  const same = (e: T, others: T[]) => others.filter((o) => o.year === e.year)

  /** The latest day known to come before it, itself included. */
  const since = (e: T): number =>
    e.date ??
    Math.max(
      -Infinity,
      ...same(
        e,
        e.after.flatMap((id) => byId.get(id) ?? []),
      ).map(since),
    )
  /** The earliest day known to come after it. */
  const until = (e: T): number =>
    Math.min(Infinity, ...same(e, following.get(e.id) ?? []).map((f) => f.date ?? until(f)))
  const key = (e: T) => {
    const lo = since(e)
    return lo > -Infinity ? lo : until(e) - 0.5
  }

  const left = [...events]
    .map((e, i) => ({ e, i, key: key(e) }))
    .sort((a, b) => a.e.year - b.e.year || (a.key === b.key ? a.i - b.i : a.key - b.key))
  const out: T[] = []
  const done = new Set<string>()
  while (left.length) {
    const k = left.findIndex(({ e }) =>
      e.after.every((id) => done.has(id) || !byId.has(id)),
    )
    // The validator refuses a circle; were there one, take the first rather than hang.
    const [{ e }] = left.splice(Math.max(0, k), 1)
    done.add(e.id)
    out.push(e)
  }
  return out
}
