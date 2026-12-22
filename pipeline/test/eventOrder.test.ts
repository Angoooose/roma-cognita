import { describe, expect, it } from 'vitest'
import { type Dated, inOrder } from '../src/events/order.ts'

const e = (id: string, year: number, date: number | null, ...after: string[]): Dated => ({
  id,
  year,
  date,
  after,
})
const ids = (events: Dated[]) => inOrder(events).map((x) => x.id)

describe('the order of events', () => {
  it('goes by year, then day', () => {
    expect(ids([e('c', -46, 406), e('b', -47, 809), e('a', -47, 104)])).toEqual([
      'a',
      'b',
      'c',
    ])
  })

  it('puts an undated event behind the dated one it followed', () => {
    expect(
      ids([e('death', -47, null, 'battle'), e('late', -47, 1200), e('battle', -47, 809)]),
    ).toEqual(['battle', 'death', 'late'])
  })

  it('puts an undated event before the dated one that followed it', () => {
    expect(
      ids([
        e('zela', -46, 802, 'queen'),
        e('queen', -46, null, 'nile'),
        e('nile', -46, null),
      ]),
    ).toEqual(['nile', 'queen', 'zela'])
  })

  it('leaves what nothing places to the end of its year', () => {
    expect(ids([e('x', -47, null), e('a', -47, 104), e('next', -46, 101)])).toEqual([
      'a',
      'x',
      'next',
    ])
  })

  it('never puts an event before one it came after', () => {
    expect(ids([e('b', -47, 100, 'a'), e('a', -47, 200)])).toEqual(['a', 'b'])
  })
})
