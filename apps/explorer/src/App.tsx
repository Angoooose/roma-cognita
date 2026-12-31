import { useEffect } from 'react'
import { Approach } from '@/components/Approach.tsx'
import { DebugOverlay } from '@/components/DebugOverlay.tsx'
import { EventMarks } from '@/components/EventMarks.tsx'
import { EventsColumn } from '@/components/EventsColumn.tsx'
import { Inspector, useInspecting } from '@/components/Inspector.tsx'
import { MapView } from '@/components/MapView.tsx'
import { PersonPanel } from '@/components/PersonPanel.tsx'
import { PhoneShell } from '@/components/PhoneShell.tsx'
import { Search } from '@/components/Search.tsx'
import { Timeline } from '@/components/Timeline.tsx'
import { readParams } from '@/lib/params.ts'
import { usePhone } from '@/lib/phone.ts'
import { dismissSplash, splashProgress, startSplash } from '@/lib/splash.ts'
import { useEvents } from '@/eventsStore.ts'
import { usePeople } from '@/peopleStore.ts'
import { useExplorer } from '@/store.ts'

const params = readParams()
startSplash(params.year)

export function App() {
  const map = useExplorer((s) => s.map)
  const ready = map !== null
  const phone = usePhone()
  const loadPeople = usePeople((s) => s.load)
  const loadEvents = useEvents((s) => s.load)
  // Neither is needed for the first frame: fetch them once the map is up.
  useEffect(() => {
    if (!ready || params.bare) return
    loadPeople()
    loadEvents()
  }, [ready, loadPeople, loadEvents])
  useEffect(() => {
    if (map) dismissSplash(map)
  }, [map])
  return (
    <>
      <MapView
        camera={params.camera}
        debug={params.debug}
        forceWebGL={params.forceWebGL}
        onProgress={splashProgress}
        show={params.show}
        flyToShow={!params.cameraSet}
        year={params.year}
      />
      {ready && !params.bare && (
        <>
          {/* Over the map, under every panel. */}
          <Approach />
          <EventMarks keepView={params.cameraSet} />
          <Inspecting />
        </>
      )}
      {ready && !params.bare && phone && <PhoneShell form={phone} />}
      {ready && !params.bare && !phone && (
        <>
          {/* The left column: the title block, with the index and the legend, and beneath
              it, apart, whoever has been opened. */}
          <div className="pointer-events-none fixed top-4 bottom-4 left-4 z-10 flex flex-col items-start gap-3">
            <Search />
            <PersonPanel />
          </div>
          {/* The right column: the events, or their bar with what was inspected beneath. */}
          <div className="pointer-events-none fixed top-4 right-4 flex max-h-[calc(100vh-108px)] w-[330px] max-w-[calc(100vw-2rem)] flex-col gap-3">
            <EventsColumn />
            <Inspector />
          </div>
          <Timeline />
        </>
      )}
      {ready && params.debug && <DebugOverlay />}
    </>
  )
}

/** Reads the map's clicks and taps while the interface is up, whichever layout it takes. */
function Inspecting() {
  useInspecting()
  return null
}
