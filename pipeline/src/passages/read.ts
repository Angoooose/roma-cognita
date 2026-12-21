/**
 * Prints a passage of an ancient text as the validator reads it, so a quote can be
 * copied from exactly what is checked. The locator is written as a citation's is.
 *
 *   npm run passages:read -w pipeline -- appian 'BC 2.35'
 *   npm run passages:read -w pipeline -- cassius-dio 41.4 6   (and the five after it)
 *
 * Reads the pages passages:fetch cached. Each passage is headed by its anchor.
 */
import { existsSync, readFileSync } from 'node:fs'
import { htmlText } from '../quotes.ts'
import { anchors, pageFile } from './fetch.ts'
import { findAnchor, pageIndex, work } from './passage.ts'

const [source, locator, count = '1'] = process.argv.slice(2)
if (!source || !locator)
  throw new Error('usage: passages:read -- <source> <locator> [count]')
const found = work(source, locator)
if (!found?.ref) throw new Error(`${source} ${locator}: no such work or reference`)
const { w, key, ref } = found
if (!existsSync(pageFile(key)))
  throw new Error(`${key} is not downloaded: npm run passages:fetch -w pipeline`)
const first = findAnchor(pageIndex(key)?.refs ?? [], ref, w)
if (!first) throw new Error(`${source} ${locator}: no passage there`)
const blocks = anchors(readFileSync(pageFile(key), 'utf8'), w)
const at = blocks.findIndex((b) => b.id === first)
if (at < 0) throw new Error(`${key} has changed since passages:fetch; fetch it again`)
for (const b of blocks.slice(at, at + Number(count)))
  console.log(
    `[${b.id}] ${htmlText(b.text).replace(/\s+/g, ' ').replace(/^\s*>/, '').trim()}\n`,
  )
