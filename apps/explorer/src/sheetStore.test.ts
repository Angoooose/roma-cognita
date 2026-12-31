import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('location', new URL('http://localhost/'))
vi.stubGlobal('history', { state: null, replaceState() {} })

const { useSheet } = await import('./sheetStore.ts')
const { useExplorer } = await import('./store.ts')
const { usePeople } = await import('./peopleStore.ts')

const inspected = () => ({ kind: 'generated' }) as const
const tap = (x: number) =>
  useExplorer.setState({ inspected: inspected(), selection: { by: 'point', x, y: 0 } })
const go = (id: string) =>
  useExplorer.setState({
    inspected: inspected(),
    selection: { by: 'ref', ref: { kind: 'polity', id } },
  })

describe('the sheet', () => {
  beforeEach(() => useSheet.getState().closeAll())

  it('shows the heading alone for a tap, and half for what the map flies to', () => {
    tap(1)
    expect(useSheet.getState()).toMatchObject({ stack: ['inspector'], snap: 'peek' })
    go('asia')
    expect(useSheet.getState().snap).toBe('half')
  })

  it('keeps its height from one tap to the next', () => {
    tap(1)
    useSheet.getState().setSnap('half')
    tap(2)
    expect(useSheet.getState().snap).toBe('half')
  })

  it('goes back from a person to the place they were opened from', () => {
    go('asia')
    usePeople.getState().open('dprr:1')
    expect(useSheet.getState().stack).toEqual(['inspector', 'person'])
    useSheet.getState().back()
    expect(useSheet.getState().stack).toEqual(['inspector'])
    expect(usePeople.getState().person).toBeNull()
  })

  it('leaves a person on top when the year moves the place beneath', () => {
    go('asia')
    usePeople.getState().open('dprr:1')
    useExplorer.setState({ inspected: inspected() })
    expect(useSheet.getState().stack.at(-1)).toBe('person')
  })

  it('puts the legend away for whatever is opened next', () => {
    useSheet.getState().openLegend()
    tap(3)
    expect(useSheet.getState().stack).toEqual(['inspector'])
  })
})
