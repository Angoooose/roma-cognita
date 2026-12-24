import { describe, expect, it } from 'vitest'
import { Frame } from '../src/rome/architecture.ts'
import { Builder } from '../src/rome/builder.ts'
import { theatreFooting } from '../src/rome/marcellus.ts'
import { Works } from '../src/rome/works.ts'

const YEARS = Array.from({ length: 18 }, (_, i) => -43 + i)
const RIM = Array.from({ length: 40 }, (_, i) => {
  const a = Math.PI * (1 + i / 39)
  const [x, y] = [Math.cos(a), Math.sin(a)]
  return [x * 64, 15 + y * 64, x, y, 0, 0, 1, 3, 3 + x]
})

/** Every corner it draws, by the year it is drawn for. */
function built(works: Works | null) {
  const b = new Builder(0, 0)
  b.works = works
  const by = new Map<number, number[][]>()
  const tri = b.tri.bind(b)
  b.tri = (...t: Parameters<Builder['tri']>) => {
    for (let y = b.dates[0]; y <= b.dates[1]; y++)
      (by.get(y) ?? by.set(y, []).get(y)!).push(t[0], t[1], t[2])
    tri(...t)
  }
  theatreFooting(new Frame(b, 0, 0, 0, 15.6), {
    rim: RIM,
    pit: { r: 64, v: 15, bank: 5 },
  })
  return by
}

describe('the foundations of the Theatre of Marcellus', () => {
  const by = built(new Works(-43, -26, -43, -26))

  it('are there in every year from 44 to 27 BCE', () => {
    expect([...by.keys()].sort((a, b) => a - b)).toEqual(YEARS)
    for (const at of by.values()) expect(at.flat().every(Number.isFinite)).toBe(true)
  })

  it('have engines standing over them only in the year Caesar was at work', () => {
    const top = (y: number) => Math.max(...by.get(y)!.map((p) => p[2]))
    expect(top(-43)).toBeGreaterThan(6)
    // Nothing but what is laid and heaped up, and the ground round the pit.
    for (const y of YEARS.slice(1)) expect(top(y), `${1 - y} BCE`).toBeLessThan(6.3)
  })

  it('keep to their budget of triangles in every year', () => {
    for (const y of YEARS) expect(by.get(y)!.length / 3, `${1 - y} BCE`).toBeLessThan(18000)
  })
})
