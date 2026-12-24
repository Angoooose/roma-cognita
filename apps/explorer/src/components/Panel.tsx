import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { CardAction, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

/** What the panels of the right-hand column share: their heading, and how they cite. */

/** The column's width, and its gap from the edge, CSS px, for framing the map beside it. */
export const COLUMN = { width: 330, gap: 16 }

export function Header(props: {
  title: ReactNode
  standing: ReactNode
  onClose: () => void
}) {
  return (
    <CardHeader>
      <CardTitle>{props.title}</CardTitle>
      <CardDescription className="italic">{props.standing}</CardDescription>
      <CardAction>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={props.onClose}>
          <X />
        </Button>
      </CardAction>
    </CardHeader>
  )
}

/** A name that opens a place or a state, in the run of the text: as a person's does. */
export const NAME =
  'cursor-pointer text-left underline decoration-foreground/25 decoration-dotted underline-offset-[3px] transition-colors hover:text-primary hover:decoration-primary/60'

interface Cited {
  id?: string
  citation: string
  url?: string
  locator?: string
  passage?: string
}

/** A source's work, and the place in it after a comma. */
export function Cite({ s }: { s: Cited }) {
  return (
    <>
      <Link href={s.id ? `/sources#${s.id}` : s.url}>{s.citation}</Link>
      {s.locator && (
        <>
          ,{' '}
          <span className="figures text-muted-foreground">
            <Link href={s.passage}>{s.locator}</Link>
          </span>
        </>
      )}
    </>
  )
}

/**
 * The work's entry, or the passage cited in it, opened in a new tab so the map keeps its
 * place; plain text when there is no link.
 */
function Link({ href, children }: { href?: string; children: ReactNode }) {
  if (!href) return children
  return (
    <a className="underline underline-offset-2" href={href} target="_blank" rel="noopener">
      {children}
    </a>
  )
}
