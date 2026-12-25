/**
 * The address says which project a page shows: #p/<project>/screens. Links inside the app leave
 * it out, and it is filled in, so a copied address leads others to the same place.
 */
const PREFIX = /^#p\/([^/]+)\/?(.*)$/

let viewing: string | null = null

/** The address without its project, which is remembered. */
export function readAddress(): string {
  const match = PREFIX.exec(location.hash)
  if (!match) return location.hash
  viewing = decodeURIComponent(match[1])
  return `#${match[2]}`
}

/** The project this page shows, if it has one yet. */
export const viewed = () => viewing

export const projectHref = (name: string, rest = 'screens') => `#p/${encodeURIComponent(name)}/${rest}`

/** The address that is handed to others. */
export const shareHref = (name: string) => `#share/${encodeURIComponent(name)}`

/** Puts the project into an address that lacks it. The design system and a new project have none. */
export function fillAddress(name: string) {
  const rest = location.hash.slice(1)
  if (PREFIX.test(location.hash) || /^(system|new|share)\b/.test(rest)) return
  viewing = name
  history.replaceState(null, '', projectHref(name, rest || 'screens'))
}

/** To the project opened last, as when the one shown is gone. */
export function leaveProject() {
  viewing = null
  location.hash = '#screens'
}
