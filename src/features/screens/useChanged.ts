import { useEffect } from 'react'

/** Per project: what had changed when it was first loaded, and when each place was last looked at. */
const loaded = new Map<string, string>()
const seen = new Map<string, string>()

/** When a folder (ending in "/") or a file was last changed, or an empty string. */
function changedAt(changed: Record<string, string>, place: string): string {
  if (!place.endsWith('/')) return changed[place] ?? ''
  return Object.entries(changed).reduce(
    (last, [file, time]) => (time > last && file.startsWith(place) ? time : last),
    '',
  )
}

/** Tells which places were changed by an agent and not opened since. */
export function useChanged(project: string | null, changed: Record<string, string>, open: string) {
  const name = project ?? ''
  // What is older than the first look is no news.
  if (!loaded.has(name)) loaded.set(name, Object.values(changed).sort().at(-1) ?? '')
  const opened = changedAt(changed, open)
  useEffect(() => {
    if (opened) seen.set(`${name}\0${open}`, opened)
  }, [name, open, opened])
  return (place: string) =>
    place !== open && changedAt(changed, place) > (seen.get(`${name}\0${place}`) ?? loaded.get(name)!)
}
