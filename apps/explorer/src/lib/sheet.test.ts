import { describe, expect, it } from 'vitest'
import { settle, snapsFor, step } from './sheet.ts'

const LONG = snapsFor(90, 2000, 700)

describe('snapsFor', () => {
  it('rests a long sheet at its heading, half the room, and all of it', () => {
    expect(LONG).toEqual({ peek: 90, half: 350, full: 700 })
  })
  it('is never higher than its content', () => {
    expect(snapsFor(90, 400, 700)).toEqual({ peek: 90, half: 350, full: 400 })
    expect(snapsFor(90, 200, 700)).toEqual({ peek: 90, half: 200, full: 200 })
  })
  it('takes heights that show nearly the same as one', () => {
    expect(snapsFor(90, 370, 700)).toEqual({ peek: 90, half: 370, full: 370 })
    expect(snapsFor(90, 110, 700)).toEqual({ peek: 110, half: 110, full: 110 })
  })
})

describe('settle', () => {
  it('goes to the nearest height when let go still', () => {
    expect(settle(200, 0, LONG)).toBe('peek')
    expect(settle(300, 0, LONG)).toBe('half')
    expect(settle(600, 0, LONG)).toBe('full')
  })
  it('goes the way it was flicked', () => {
    expect(settle(360, 1.5, LONG)).toBe('full')
    expect(settle(340, -1, LONG)).toBe('peek')
  })
  it('closes when dragged or flicked under its heading', () => {
    expect(settle(30, 0, LONG)).toBe('closed')
    expect(settle(90, -1, LONG)).toBe('closed')
  })
})

describe('step', () => {
  it('steps up, then back to half', () => {
    expect(step('peek', LONG)).toBe('half')
    expect(step('half', LONG)).toBe('full')
    expect(step('full', LONG)).toBe('half')
  })
  it('opens a short sheet in one step', () => {
    const short = snapsFor(90, 200, 700)
    expect(step('peek', short)).toBe('half')
    expect(step('half', short)).toBe('peek')
  })
})
