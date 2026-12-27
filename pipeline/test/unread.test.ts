import { describe, expect, it } from 'vitest'
import { UNREAD_FROM, WINDOW } from '@roma-cognita/world'
import { loadDataset, readDataset, unread } from '../src/load.ts'

describe('the city past the year its sources are read to', () => {
  const raw = readDataset().dataset
  const loaded = loadDataset()
  const find = (d: { places: { id: string }[] }, id: string) =>
    d.places.find((p) => p.id === id) as (typeof loaded.places)[number]

  it('carries what still stood on to the last year', () => {
    const [was, now] = [raw, loaded].map((d) => find(d as never, 'clivus-victoriae'))
    expect(unread(was.to)).toBe(true)
    expect(now.to.year).toBe(WINDOW[1])
  })

  it('leaves what ended, and what has been read further, as they are', () => {
    expect(find(loaded as never, 'palus-caprae').to.year).toBe(-25)
    expect(find(raw as never, 'stagnum-agrippae').to.year).toBe(WINDOW[1])
  })

  it('does not carry on works still going on then', () => {
    for (const p of loaded.places)
      for (const c of p.condition)
        if (p.within === 'roma' && c.value === 'under construction' && unread(c.to))
          expect(c.to.year).toBe(UNREAD_FROM)
  })
})
