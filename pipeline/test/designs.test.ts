import { expect, it } from 'vitest'
import { DEFAULT_TEMPLE, DESIGNS, formsOf } from '../src/rome/designs.ts'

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
  expect(guessedIn('aedes-concordiae', -130)).toBe(true)
  expect(guessedIn('aedes-concordiae', -62)).toBe(false)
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
