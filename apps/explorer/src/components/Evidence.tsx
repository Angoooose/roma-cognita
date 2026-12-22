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

const HOUSES = [
  [1, 9],
  [9, 5],
  [17, 10],
]

export function EvidenceIcon({ kind }: { kind: Evidence }) {
  if (kind === 'generated')
    return (
      <svg width="26" height="22" viewBox="0 0 26 22" className="shrink-0" aria-hidden>
        {HOUSES.map(([x, y]) => (
          <g key={x} stroke="#A08D76" strokeWidth="0.8">
            <rect x={x} y={y} width="8" height={20 - y} fill="#DED3BE" />
            <rect x={x} y={y - 3} width="8" height="3" fill="#B8957F" />
          </g>
        ))}
      </svg>
    )
  const guessed = kind === 'guessed'
  const [fill, stroke] = guessed ? ['#EDE6D6', '#8A4B32'] : ['#C96F4A', '#5E2F1E']
  return (
    <svg width="26" height="22" viewBox="0 0 26 22" className="shrink-0" aria-hidden>
      <g stroke={stroke} strokeDasharray={guessed ? '2 1.5' : undefined}>
        <path d="M2 8.5 13 2 24 8.5Z" fill={fill} />
        <rect x="4" y="8.5" width="18" height="9" fill={guessed ? fill : '#F6F1E6'} />
        {!guessed && <path d="M7 9v8M11 9v8M15 9v8M19 9v8" />}
        <path d="M2 19.5h22" strokeWidth="1.6" />
      </g>
    </svg>
  )
}
