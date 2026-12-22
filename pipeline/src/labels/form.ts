import type { Source, SourceRef } from '@roma-cognita/schema'
import type { Dataset } from '../load.ts'
import { passageUrl, workUrl } from '../passages/passage.ts'

/** A citation as the inspector prints it: the work, and the place in it. */
export const cite = (sources: Map<string, Source>) => (s: SourceRef) => ({
  id: s.source,
  citation: sources.get(s.source)?.citation ?? s.source,
  url: sources.get(s.source)?.url ?? workUrl(s.source),
  locator: s.locator,
  // The page a quote was read on, where there is one, before the link the locator builds.
  passage: s.url ?? passageUrl(s.source, s.locator),
})

/** How each part of a building is known, with the words it rests on, for the inspector. */
export const formParts = (p: Dataset['places'][number], sources: Map<string, Source>) =>
  p.form?.map((f) => ({
    part: f.part,
    known: f.known,
    guessed: f.guessed,
    years: [f.from?.year ?? p.from.year, f.to?.year ?? p.to.year],
    sources: f.sources.map((s) => ({
      ...cite(sources)(s),
      quote: s.quote,
      supports: s.supports,
    })),
  }))
