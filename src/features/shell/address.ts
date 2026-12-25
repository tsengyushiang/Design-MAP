/**
 * The address says which project a page shows: #p/<project>/screens. Links inside the app leave
 * it out, and it is filled in, so a copied address leads others to the same place.
 */
const PREFIX = /^#p\/([^/]+)\/?(.*)$/

let viewing: string | null = null

/** An address without its project. */
export const unprefixed = (hash: string) => {
  const match = PREFIX.exec(hash)
  return match ? `#${match[2]}` : hash
}

/** The address without its project, which is remembered. */
export function readAddress(): string {
  const match = PREFIX.exec(location.hash)
  if (!match) return location.hash
  viewing = decodeURIComponent(match[1])
  return unprefixed(location.hash)
}

/** The project this page shows, if it has one yet. */
export const viewed = () => viewing

export const screenHref = (screen: string) => `#screens/${encodeURIComponent(screen)}`

/** The screen a #screens address names, "" when it names none, null when it is another page's. */
export function screenInAddress(): string | null {
  const match = /^#screens(?:\/(.*))?$/.exec(readAddress())
  return match ? decodeURIComponent(match[1] ?? '') : null
}

/**
 * Keeps the screen shown in the address, so that loading it again shows the same. A `visit`, from one
 * screen to another, is a step that Back returns from.
 */
export function nameScreen(screen: string, visit = false) {
  const named = screenInAddress()
  if (named === null || named === screen) return
  const rest = screenHref(screen).slice(1)
  const address = viewing ? projectHref(viewing, rest) : `#${rest}`
  if (visit && named) history.pushState(null, '', address)
  else history.replaceState(null, '', address)
}

export const projectHref = (name: string, rest = 'overview') => `#p/${encodeURIComponent(name)}/${rest}`

/** The address that is handed to others. */
export const shareHref = (name: string) => `#share/${encodeURIComponent(name)}`

/** Puts the project into an address that lacks it. The design system and a new project have none. */
export function fillAddress(name: string) {
  const rest = location.hash.slice(1)
  if (PREFIX.test(location.hash) || /^(system|new|share)\b/.test(rest)) return
  viewing = name
  history.replaceState(null, '', projectHref(name, rest || 'overview'))
}

/** To the project opened last, as when the one shown is gone. */
export function leaveProject() {
  viewing = null
  location.hash = '#overview'
}
