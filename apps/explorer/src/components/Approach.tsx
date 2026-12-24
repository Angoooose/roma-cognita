import { useExplorer } from '@/store.ts'
import './approach.css'

/**
 * A line at the foot of the map while the zoom in on Rome waits for the city to be ready
 * (RomeMap `onHold`), which it seldom has to. The page may be busy meanwhile: the line
 * comes and goes by its opacity alone, which the browser keeps going without it.
 */
export function Approach() {
  const on = useExplorer((s) => s.approaching)
  return (
    <>
      <p className="approach" data-on={on || undefined} aria-hidden>
        Loading Rome…
      </p>
      <div className="sr-only" role="status">
        {on && 'Loading Rome'}
      </div>
    </>
  )
}
