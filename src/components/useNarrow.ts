import { useSyncExternalStore } from 'react'

/** The window is so narrow that what stands side by side is stacked. As in app.css. */
const query = matchMedia('(max-width: 900px)')
const listen = (changed: () => void) => {
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}

export const useNarrow = () => useSyncExternalStore(listen, () => query.matches)
