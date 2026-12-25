import type { Rename } from '../../../shared/types.ts'

/** The name a screen goes by now. The renames are in the order they were made. */
export function renamed(renames: Rename[], name: string): string {
  // The latest rename of this name, then what was done to the new one since.
  let found = renames.findLast((r) => r.from === name)
  let now = name
  while (found) {
    now = found.to
    const at = found.time
    found = renames.find((r) => r.time > at && r.from === now)
  }
  return now
}
