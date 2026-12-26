import { expect, it } from 'vitest'
import { loadDataset } from '../src/load.ts'
import { DEFAULT_TEMPLE, DESIGNS, designFootprints, formsOf } from '../src/rome/designs.ts'
import { firstBeyond } from '../src/rome/model.ts'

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
