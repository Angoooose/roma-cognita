import { X } from 'lucide-react'
import { type ComponentProps, createContext, type ReactNode, useContext } from 'react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'

/** What the panels share: their frame, their heading, and how they cite. */

/**
 * Set inside the phone's sheet (Sheet.tsx), to what closes it. A panel there is only its
 * content: the sheet is its paper, scrolls it, and closes with everything under it.
 */
const SheetClose = createContext<(() => void) | null>(null)
export const InSheet = SheetClose.Provider
export const useInSheet = () => useContext(SheetClose) !== null

/** What a panel's close button does: the panel's own closing, or the sheet's. */
export const useClose = (own: () => void) => useContext(SheetClose) ?? own

/** A panel's card, over the map. */
export function Plate({ children, ...props }: ComponentProps<typeof Card>) {
  return useInSheet() ? children : <Card {...props}>{children}</Card>
}

/** The part of a panel that scrolls. */
export function Scroll({ children, ...props }: ComponentProps<typeof ScrollArea>) {
  return useInSheet() ? (
    <div>{children}</div>
  ) : (
    <ScrollArea {...props}>{children}</ScrollArea>
  )
}

/** Keeps a panel's heading, and its way out, in view as the sheet scrolls under it. */
export const STAYS = 'phone:sticky phone:top-0 phone:z-30 phone:bg-card'

/** The column's width, and its gap from the edge, CSS px, for framing the map beside it. */
export const COLUMN = { width: 330, gap: 16 }

export function Header(props: {
  title: ReactNode
  standing: ReactNode
  onClose: () => void
}) {
  const close = useClose(props.onClose)
  return (
    <CardHeader data-sheet-heading className={cn(STAYS, 'phone:pb-2')}>
      <CardTitle>{props.title}</CardTitle>
      <CardDescription className="italic">{props.standing}</CardDescription>
      <CardAction>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={close}>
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
