import { describe, expect, it } from 'vitest'
import { failures, get, isBotCheck } from '../src/passages/download.ts'

const url = 'https://example.org/text'
/** Answers each call with the next of these: a page, a status, or a dropped connection. */
const site = (...answers: (string | number | Error)[]) => {
  let calls = 0
  const fetcher = (async () => {
    const a = answers[Math.min(calls++, answers.length - 1)]
    if (a instanceof Error) throw a
    return typeof a === 'number' ? new Response('', { status: a }) : new Response(a)
  }) as typeof fetch
  return { opts: { fetcher, wait: 0 }, calls: () => calls }
}
const waiting = '<p>Please wait while your request is being verified...</p>'
const dropped = (code: string) =>
  Object.assign(new Error('fetch failed'), { cause: { code } })

describe('a download', () => {
  it.each([
    ['a busy site', 503],
    ['a dropped connection', dropped('ECONNRESET')],
    ['a browser check', waiting],
  ])('tries again after %s', async (_, first) => {
    const s = site(first, 'the text')
    const got = await get(url, s.opts)
    expect('body' in got && got.body.toString()).toBe('the text')
    expect(s.calls()).toBe(2)
  })

  it('says why when it gives up, and never throws', async () => {
    expect(await get(url, site(503).opts)).toEqual({ why: 'HTTP 503, 3 times' })
    expect(await get(url, site(waiting).opts)).toMatchObject({
      why: expect.stringContaining('browser check'),
    })
  })

  it('does not ask again where the answer will not change', async () => {
    for (const a of [404, dropped('CERT_HAS_EXPIRED')]) {
      const s = site(a)
      expect(await get(url, s.opts)).toHaveProperty('why')
      expect(s.calls()).toBe(1)
    }
  })
})

describe('a browser check', () => {
  it('is known by what it says, or by sending the browser elsewhere', () => {
    expect(isBotCheck(waiting)).toBe(true)
    expect(isBotCheck("<script>window.location.href='/redirect_X'</script>")).toBe(true)
    expect(isBotCheck('<p>In the year 180 kings began to rule in Edessa.</p>')).toBe(false)
  })
})

it('sums failures up by site and reason', () => {
  const why = 'HTTP 503, 3 times'
  expect(
    failures([
      { url: `${url}/1`, why },
      { url: `${url}/2`, why },
    ]),
  ).toMatch(/2 from example\.org: HTTP 503/)
})
