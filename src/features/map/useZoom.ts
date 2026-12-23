import { useEffect, useRef, useState, type RefObject } from 'react'

/** Below this the screens stop being readable, so fitting stops here and the map scrolls. */
const SMALLEST_FIT = 0.5
const LIMITS = { min: 0.25, max: 3 }
const STEP = 1.2

const clamp = (zoom: number) => Math.min(LIMITS.max, Math.max(LIMITS.min, zoom))

/** The size of the map: fitted to the width until the user chooses, also with Ctrl and the wheel. */
export function useZoom(box: RefObject<HTMLElement | null>, width: number) {
  const [space, setSpace] = useState(0)
  const [chosen, setChosen] = useState<number | null>(null)
  const fitted = space ? Math.max(SMALLEST_FIT, Math.min(1, space / width)) : 1
  const zoom = chosen ?? fitted
  const latest = useRef(zoom)
  latest.current = zoom
  const by = (factor: number) => setChosen(clamp(latest.current * factor))

  useEffect(() => {
    const element = box.current!
    const watch = new ResizeObserver(([entry]) => setSpace(entry.contentRect.width))
    watch.observe(element)
    // Not passive, so that the browser does not zoom the whole page as well.
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      latest.current = clamp(latest.current * (event.deltaY < 0 ? 1.1 : 1 / 1.1))
      setChosen(latest.current)
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => {
      watch.disconnect()
      element.removeEventListener('wheel', wheel)
    }
  }, [box])

  return { zoom, zoomIn: () => by(STEP), zoomOut: () => by(1 / STEP), fit: () => setChosen(null) }
}
