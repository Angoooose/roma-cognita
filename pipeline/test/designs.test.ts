import { projection } from '@roma-cognita/world'
import { expect, it } from 'vitest'
import { loadDataset } from '../src/load.ts'
import { DEFAULT_TEMPLE, DESIGNS, designFootprints, formsOf } from '../src/rome/designs.ts'
import { firstBeyond, rowOf } from '../src/rome/model.ts'
import { ROADS } from '../src/rome/roads.ts'

const BUILT = ['columns', 'capitals', 'walls']

const guessedIn = (id: string, year: number) =>
  formsOf(DESIGNS[id])
    .filter((f) => f.from <= year)
    .pop()!.guessed

it('knows a form by default, and guesses the typical temple', () => {
  expect(guessedIn('aedes-castoris', -62)).toBe(false)
  expect(guessedIn('basilica-sempronia', -62)).toBe(true)
  expect(formsOf(DEFAULT_TEMPLE)[0].guessed).toBe(true)
})

it('follows a building whose later form is known and whose earlier one is not', () => {
  expect(guessedIn('aedes-portuni', -90)).toBe(true)
  expect(guessedIn('aedes-portuni', -62)).toBe(false)
})

it('marks as guessed every building whose own note says its form is not known', () => {
  const says =
    /\b(its|and its|and) (size and )?form (is|are) (not known|unknown)|its form not known/i
  for (const [id, d] of Object.entries(DESIGNS))
    if (says.test(d.why.slice(0, 260)))
      expect(
        formsOf(d).some((f) => f.guessed),
        id,
      ).toBe(true)
})

it('calls a building’s form known only where its parts say something stood known on its base', () => {
  for (const p of loadDataset().places) {
    const design = DESIGNS[p.id]
    if (!p.form || !design) continue
    const starts = [p.from.year, ...p.form.map((f) => f.from?.year ?? p.from.year)]
    for (const year of [...starts, ...formsOf(design).map((f) => f.from)]) {
      if (year < p.from.year || year > p.to.year) continue
      const now = p.form.filter(
        (f) => (f.from?.year ?? year) <= year && year <= (f.to?.year ?? year),
      )
      // What is only ground, a pavement or a basin, is known by it.
      const built = now.filter((f) => BUILT.includes(f.part))
      const known = (built.length ? built : now).some((f) => f.known)
      expect(guessedIn(p.id, year), `${p.id} in ${1 - year} BCE`).toBe(!known)
    }
  }
})

it('holds the ground a building stands on at first, where that is not its site, until it moves', () => {
  const old = firstBeyond(DESIGNS['curia-hostilia'])!
  expect(old.to).toBe(-79)
  // Behind Sulla's curia, which is 27 m deep.
  expect(Math.min(...old.box.map(([, v]) => v))).toBeLessThan(-27 / 2)
  // Concord's first temple was smaller, and stood inside its site.
  expect(firstBeyond(DESIGNS['aedes-concordiae'])).toBeUndefined()
})

it('stands the older curia beside the Basilica Porcia, not in it', () => {
  const rings = new Map(
    designFootprints(new Map(loadDataset().places.map((p) => [p.id, p]))).map((f) => [
      f.id,
      f.ring.slice(0, 4),
    ]),
  )
  // In the curia's own frame; both face south, so their sides are parallel.
  const curia = rings.get('curia-hostilia')!
  const mid = [0, 1].map((k) => curia.reduce((s, p) => s + p[k], 0) / 4)
  const [a, b] = curia
  const w = Math.hypot(b[0] - a[0], b[1] - a[1])
  const across = [(b[0] - a[0]) / w, (b[1] - a[1]) / w]
  const porcia = rings
    .get('basilica-porcia')!
    .map((p) => (p[0] - mid[0]) * across[0] + (p[1] - mid[1]) * across[1])
  const old = firstBeyond(DESIGNS['curia-hostilia'])!.box.map(([u]) => u)
  expect(Math.min(...porcia) - Math.max(...old)).toBeGreaterThan(0.5)
})

it('lays a row of houses along its line, on its left, none over the next', () => {
  let k = 0
  const draw = () => (k = (k * 16807 + 11) % 2147483647) / 2147483647
  const row = rowOf([0, 0], [60, 0], [8, 10], draw)
  expect(row.length).toBeGreaterThan(4)
  let end = 0
  for (const [a, b, c, d] of row) {
    expect(a[0]).toBeGreaterThanOrEqual(end)
    expect(b[0] - a[0]).toBeGreaterThan(5)
    expect(c[1]).toBe(d[1])
    expect(c[1]).toBeGreaterThanOrEqual(8)
    end = b[0]
  }
  expect(end).toBeLessThanOrEqual(60)
  expect(end).toBeGreaterThan(52)
})

it('keeps the houses on a rebuilt temple’s ground off its old court and lanes, and on its site', () => {
  const ids = Object.keys(DESIGNS).filter((id) => DESIGNS[id].before?.rows.length)
  expect(ids).toEqual(
    expect.arrayContaining(['aedes-dianae-aventinensis', 'aedes-minervae-aventinensis']),
  )
  for (const id of ids) {
    const d = DESIGNS[id]
    const { size, at } = (d as unknown as { yard: { size: number[]; at: number } }).yard
    const [w, l] = d.size!
    const houses = d.before!.rows.flatMap(([a, b, depth]) => rowOf(a, b, depth, () => 0.99))
    for (const ring of houses) {
      const [us, vs] = [0, 1].map((i) => ring.map((p) => p[i]))
      const [u0, u1, v0, v1] = [
        Math.min(...us),
        Math.max(...us),
        Math.min(...vs),
        Math.max(...vs),
      ]
      expect(u0, id).toBeGreaterThanOrEqual(-w / 2 - 0.1)
      expect(u1, id).toBeLessThanOrEqual(w / 2 + 0.1)
      expect(v0, id).toBeGreaterThanOrEqual(-l / 2 - 0.1)
      expect(v1, id).toBeLessThanOrEqual(l / 2 + d.approach! + 0.1)
      const inCourt =
        u1 > -size[0] / 2 &&
        u0 < size[0] / 2 &&
        v1 > at - size[1] / 2 &&
        v0 < at + size[1] / 2
      expect(inCourt, id).toBe(false)
      for (const lane of d.before!.lanes)
        for (let i = 1; i < lane.length; i++)
          for (let t = 0; t <= 1; t += 0.05) {
            const [u, v] = [0, 1].map(
              (k) => lane[i - 1][k] + (lane[i][k] - lane[i - 1][k]) * t,
            )
            expect(u > u0 && u < u1 && v > v0 && v < v1, `${id} ${u} ${v}`).toBe(false)
          }
    }
  }
})

it('stands the Horrea Galbana behind the street and Galba’s tomb, on its own line', () => {
  const rings = new Map(
    designFootprints(new Map(loadDataset().places.map((p) => [p.id, p]))).map((f) => [
      f.id,
      f.ring.slice(0, 4),
    ]),
  )
  const horrea = rings.get('horrea-galbana')!
  const [a, b, , d] = horrea
  const span = (p: number[], q: number[]) => Math.hypot(q[0] - p[0], q[1] - p[1])
  /** How far a point lies outside it. */
  const outside = (p: number[]) => {
    const along = (q: number[]) =>
      ((p[0] - a[0]) * (q[0] - a[0]) + (p[1] - a[1]) * (q[1] - a[1])) / span(a, q)
    const [u, v] = [along(b), along(d)]
    return Math.max(-u, u - span(a, b), -v, v - span(a, d))
  }
  for (const c of rings.get('sepulcrum-sulpicii-galbae')!)
    expect(outside(c)).toBeGreaterThan(3)
  // The street between it and the great hall, 8 m from the hall's back.
  const hall = rings.get('porticus-aemilia')!
  const [p, q] = hall
  const mid = [0, 1].map((k) => hall.reduce((s, c) => s + c[k], 0) / 4)
  const across = (c: number[]) =>
    Math.abs(
      ((c[0] - mid[0]) * (q[1] - p[1]) - (c[1] - mid[1]) * (q[0] - p[0])) / span(p, q),
    )
  for (const c of horrea) expect(across(c)).toBeGreaterThan(30 + 8 + 4)
  const turn = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.atan2(q[1] - p[1], q[0] - p[0])
  const off = Math.abs(((((turn * 180) / Math.PI) % 90) + 135) % 90) - 45
  expect(Math.abs(off)).toBeGreaterThan(13)
  expect(Math.abs(off)).toBeLessThan(16)
})

it('keeps Metellus’s statues in their places, before the temples, in Octavia’s portico', () => {
  type Statues = {
    at: number[]
    atLocal?: number[]
    size: number[]
    bearing: number
    outward?: { depth: number }
    horsemen: { at: number[]; rows: number[]; h: number }
    statues?: { at: number[] }[]
    phases?: { statues?: { at: number[] }[] }[]
  }
  const [old, young] = ['porticus-metelli', 'porticus-octaviae'].map(
    (id) => DESIGNS[id] as unknown as Statues,
  )
  expect(young.at).toEqual(old.at)
  // How far before the shared point each is: the old one's court lies behind its front.
  const [o, y] = [-old.outward!.depth / 2, -young.atLocal![1]]
  expect(young.horsemen.at[1] + y).toBeCloseTo(old.horsemen.at[1] + o, 1)
  const cornelia = old.phases!.find((p) => p.statues)!.statues![0]
  expect(young.statues![0].at[0]).toBeCloseTo(cornelia.at[0], 1)
  expect(young.statues![0].at[1] + y).toBeCloseTo(cornelia.at[1] + o, 1)
  const back =
    young.horsemen.at[1] + y - (young.horsemen.rows.length * young.horsemen.h * 2.2) / 2
  const b = (old.bearing * Math.PI) / 180
  for (const id of ['aedes-iovis-statoris-metelli', 'aedes-iunonis-reginae-metelli']) {
    const { at, size } = DESIGNS[id] as unknown as Statues
    const before =
      (at[0] - old.at[0]) * 82850 * Math.sin(b) + (at[1] - old.at[1]) * 111070 * Math.cos(b)
    expect(back).toBeGreaterThan(before + size[1] / 2 + 3)
  }
})

it('runs the Via Flaminia past the tomb of Bibulus, not under it', () => {
  const places = new Map(loadDataset().places.map((p) => [p.id, p]))
  const { ring } = designFootprints(places).find((d) => d.id === 'sepulcrum-bibuli')!
  const stops = ROADS.find((r) => r.id === 'via-flaminia')!.lines[0]
  const line = stops.flatMap((s) => {
    const at = s.at ?? s.to
    return at ? [projection.forward(...at)] : []
  })
  const off = ring.flatMap(([x, y]) =>
    line.slice(1).map((b, i) => {
      const a = line[i]
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)
      const u = Math.max(0, Math.min(1, t))
      return Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy)
    }),
  )
  // Half the width a road is drawn (plate.ts `ROAD_HALF_M`), and a verge.
  expect(Math.min(...off)).toBeGreaterThan(5.5)
})
