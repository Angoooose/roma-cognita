import type { Evidence } from '@roma-cognita/engine'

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
    line: 'Houses, lanes and fields to fit the period',
  },
]

// The model's own colours, in the ink the map's marks are engraved in.
const INK = '#5E2F1E'
const TILE = '#C96F4A'
const WALL = '#F6F1E6'

/**
 * The three as one set, on the same steps: a temple; the same temple with its form only
 * dashed in, on ground as solid as the first's, since it did stand there; and a street
 * of houses. Each dash is drawn where it falls, so that the corners are always closed.
 */
export function EvidenceIcon({ kind }: { kind: Evidence }) {
  return (
    <svg width="30" height="24" viewBox="0 0 30 24" className="shrink-0" aria-hidden>
      <g stroke={INK} fill="none" strokeLinejoin="round" strokeLinecap="round">
        {kind === 'known' && (
          <>
            <path d="M6.5 9.5h17v10h-17Z" fill={WALL} stroke="none" />
            <path d="M3 9.5 15 2.5 27 9.5Z" fill={TILE} />
            <path
              d="M6.5 10v9M12.2 10v9M17.8 10v9M23.5 10v9"
              strokeWidth="2"
              strokeLinecap="butt"
            />
          </>
        )}
        {kind === 'guessed' && (
          <>
            <path d="M6.5 9.5h17v10h-17Z" fill={WALL} stroke="none" />
            <path d="M3 9.5 15 2.5 27 9.5Z" fill={TILE} fillOpacity="0.22" stroke="none" />
            <path d="M5.2 8.2 3 9.5H5.6M12.8 3.8 15 2.5 17.2 3.8M24.8 8.2 27 9.5H24.4" />
            <path d="M7.9 6.65 10.1 5.35M22.1 6.65 19.9 5.35M8.8 9.5h2.6M13.7 9.5h2.6M18.6 9.5h2.6" />
            <path d="M6.5 12v2M6.5 16.5v2M23.5 12v2M23.5 16.5v2" />
          </>
        )}
        {kind === 'generated' ? (
          <>
            <path d="M11 8.5h9V22h-9ZM3 15h8v7H3ZM20 13.5h7V22h-7Z" fill="#EFE6D3" />
            <path
              d="M9.8 8.5 11.8 4.5h7.4l2 4ZM1.8 15 3.6 11.5H11V15ZM20 13.5V10h6.4l1.8 3.5Z"
              fill="#D9A183"
            />
            <path
              d="M13.8 11.2v1.3M17.2 11.2v1.3M13.8 15v1.3M17.2 15v1.3M23.6 16.2v1.3"
              strokeWidth="1.3"
            />
            <path d="M15.5 19.2V22M7 18.6V22" strokeWidth="1.8" strokeLinecap="butt" />
            <path d="M1.5 22h27" strokeWidth="1.3" />
          </>
        ) : (
          <path d="M4 19.5h22M2.5 22h25" strokeWidth="1.3" />
        )}
      </g>
    </svg>
  )
}
