/**
 * Downloads one text for the quote check, giving a site that is briefly down or busy
 * another chance. What still can't be had comes back as a reason rather than an
 * exception, so one bad page never ends a run that has others to fetch.
 */
import { userAgent } from '../agent.ts'

export type Download = { body: Buffer; type: string } | { why: string }

/**
 * A page that asks a browser to prove itself, sent in place of the text. Kept, it would
 * fail every quote from that text; refused, they are reported as not checked. The page
 * is short, so a real text that happens to use the words is not taken for one.
 */
export function isBotCheck(html: string): boolean {
  const text = html.replace(/<(script|style)\b[\s\S]*?<\/\1>|<[^>]*>/gi, ' ').trim()
  return (
    text.length < 2000 &&
    (/request is being verified|requires JS enabled|enable JavaScript and cookies|checking your browser/i.test(
      text,
    ) ||
      // Nothing to read, only a script that sends a browser somewhere else.
      (!text && /location\.(href|reload)/.test(html)))
  )
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Whether asking again could help: the site is busy or down, not refusing. */
const passing = (status: number) => status === 429 || status >= 500

export async function get(
  url: string,
  { tries = 3, wait = 2000, fetcher = fetch as typeof fetch } = {},
): Promise<Download> {
  let why = ''
  for (let n = 0; n < tries; n++) {
    if (n) await pause(wait * 2 ** (n - 1))
    try {
      const res = await fetcher(url, {
        headers: { 'User-Agent': userAgent() },
        signal: AbortSignal.timeout(60_000),
      })
      if (!res.ok) {
        why = `HTTP ${res.status}`
        if (passing(res.status)) continue
        return { why }
      }
      const body = Buffer.from(await res.arrayBuffer())
      if (body.length > 100_000 || !isBotCheck(body.toString('utf8')))
        return { body, type: res.headers.get('content-type') ?? '' }
      why = 'the site answered with a browser check, not the text'
    } catch (err) {
      const e = err as Error & { cause?: { code?: string } }
      why = e.cause?.code ?? e.message
      // The site's own certificate is bad: asking again changes nothing.
      if (/CERT/.test(why)) return { why: `the site's certificate is not valid (${why})` }
    }
  }
  return { why: `${why}, ${tries} times` }
}

/** What couldn't be fetched, by site and reason, for the end of a run. */
export function failures(failed: { url: string; why: string }[]): string {
  const groups = new Map<string, string[]>()
  for (const { url, why } of failed) {
    const k = `${new URL(url).host}: ${why}`
    groups.set(k, [...(groups.get(k) ?? []), url])
  }
  return [...groups]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([k, urls]) => `  ${urls.length} from ${k}\n    e.g. ${urls[0]}`)
    .join('\n')
}
