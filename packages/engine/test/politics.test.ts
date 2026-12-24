import { beforeEach, expect, it } from 'vitest'
import {
  type ClaimKind,
  PoliticalLayer,
  politicsTables,
  politicsUniforms,
} from '../src/politics/PoliticalLayer.ts'
import { powerColour } from '../src/politics/palette.ts'
import { toHalf } from '../src/terrain/half.ts'

const end = (year: number) => ({ year, text: String(year) })
const all = { from: end(-132), to: end(-26) }
const claim = (atom: string, polity: string, more: object = {}) => ({
  atom,
  polity,
  relation: 'independent',
  confidence: 'certain',
  review: 'draft',
  sources: [],
  ...all,
  ...more,
})
const polity = (id: string) => ({
  id,
  name: id,
  kind: 'state',
  confidence: 'certain',
  sources: [],
  ...all,
})

/** Labels 1 to 5, in this order: a claim of each kind, and land with none. */
const DATA = {
  window: [-132, -26],
  sea: 9,
  atoms: ['italia', 'asia', 'galatia', 'dacia', 'bare'].map((id) => ({
    id,
    evidence: id === 'galatia' ? 'schematic' : 'derived',
    confidence: 'certain',
  })),
  polities: ['rome', 'asia', 'galatia', 'dacia'].map(polity),
  claims: [
    claim('italia', 'rome'),
    claim('asia', 'asia', { relation: 'province' }),
    claim('galatia', 'galatia', { relation: 'client' }),
    claim('dacia', 'dacia', { confidence: 'uncertain', to: end(-50) }),
    claim('dacia', 'rome', { from: end(-49) }),
  ],
  relations: [
    { polity: 'asia', type: 'province-of', of: 'rome', ...all },
    { polity: 'galatia', type: 'client-of', of: 'rome', ...all },
  ],
  sources: {},
}

let layer: PoliticalLayer
let now = 0
/** Runs the map's frames until every change is done. */
const settle = () => {
  for (let i = 0; i < 200; i++) if (!layer.tick((now += 16))) return
  throw new Error('never came to rest')
}
/** The atoms thinned. */
const thinned = () =>
  DATA.atoms
    .filter((_, k) => politicsTables.mix.data[(k + 1) * 4 + 1] === toHalf(1))
    .map((a) => a.id)
const fill = (label: number) => [
  ...politicsTables.to.data.subarray(label * 4, label * 4 + 4),
]

beforeEach(() => {
  layer = new PoliticalLayer()
  Object.assign(layer, { data: DATA })
  const inner = layer as unknown as { polityIndex: Map<string, number> }
  DATA.polities.forEach((p, k) => inner.polityIndex.set(p.id, k + 1))
  layer.setYear(-60)
  settle()
})

it('draws a power and its provinces in one colour, and a doubtful claim as solid as any', () => {
  expect(fill(2)).toEqual(fill(1))
  expect(fill(3).slice(0, 3)).not.toEqual(fill(1).slice(0, 3))
  expect(fill(1)[3]).toBe(toHalf(1))
  expect(fill(4)[3]).toBe(toHalf(1))
  expect(fill(5)[3]).toBe(toHalf(0))
})

it.each<[ClaimKind, string[]]>([
  ['rome', ['galatia', 'dacia']],
  ['client', ['italia', 'asia', 'dacia']],
  ['other', ['italia', 'asia', 'galatia']],
  ['uncertain', ['italia', 'asia', 'galatia']],
  ['schematic', ['italia', 'asia', 'dacia']],
])('shows %s alone, and lets it go', (kind, others) => {
  layer.showKind(kind)
  settle()
  expect(thinned()).toEqual(others)
  expect(politicsUniforms.thinning.value).toBe(1)
  expect(politicsUniforms.showing.value).toBe(1)
  expect(layer.holdFills).toBe(1)
  layer.showKind(null)
  settle()
  expect(thinned()).toEqual([])
  expect(politicsUniforms.thinning.value).toBe(0)
  expect(politicsUniforms.showing.value).toBe(0)
  expect(layer.holdFills).toBe(0)
})

it('keeps showing a kind when ground changes hands', () => {
  layer.showKind('rome')
  settle()
  layer.setYear(-40, { animate: true })
  settle()
  expect(thinned()).toEqual(['galatia'])
})

it('gives every other power a blue or a sea-green', () => {
  for (const id of ['dacia', 'thracia', 'rhodus', 'olba', 'lycia', 'noricum', 'parthia']) {
    const { h } = powerColour(id).getHSL({ h: 0, s: 0, l: 0 })
    expect(h * 360).toBeGreaterThan(170)
    expect(h * 360).toBeLessThan(230)
  }
})
