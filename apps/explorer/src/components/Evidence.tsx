import type { Evidence } from '@roma-cognita/engine'
import {
  BUILDING_BOX,
  GuessedTemple,
  Houses,
  Temple,
} from '@/components/icons/buildings.tsx'
import { cn } from '@/lib/utils'

/**
 * How what stands in the model of Rome is known, in the words the legend and the
 * inspector share (DESIGN.md §7.7): a building drawn from its remains or the texts, one
 * drawn by guess, dashed as the map's doubt is, and the generated houses.
 */
export const EVIDENCE: { kind: Evidence; title: string; line: string }[] = [
  { kind: 'known', title: 'Known form', line: 'Drawn from its remains or from texts' },
  {
    kind: 'guessed',
    title: 'Form guessed',
    line: 'It existed, but its looks are our guess',
  },
  {
    kind: 'generated',
    title: 'Generated',
    line: 'Houses, shops, small baths, shrines and fields: typical, not recorded',
  },
]

const DRAWING = { known: Temple, guessed: GuessedTemple, generated: Houses }

/**
 * The three as one set, from one viewpoint and in one light: a temple; the same temple
 * with its form only dashed in, on a podium as solid as the first's, since it did stand
 * there; and a street of houses. `width` is in px: below 40 the columns close up.
 */
export function EvidenceIcon(props: {
  kind: Evidence
  width?: number
  className?: string
}) {
  const { kind, width = 48, className } = props
  const Drawing = DRAWING[kind]
  return (
    <svg
      width={width}
      height={(width * BUILDING_BOX.height) / BUILDING_BOX.width}
      viewBox={`0 0 ${BUILDING_BOX.width} ${BUILDING_BOX.height}`}
      fill="none"
      strokeLinejoin="round"
      className={cn('shrink-0', className)}
      aria-hidden
    >
      <Drawing />
    </svg>
  )
}
