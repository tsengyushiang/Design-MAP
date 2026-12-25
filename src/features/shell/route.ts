import { AREAS, NEW_PROJECT, type Area, type PageInfo } from './pages.ts'

export interface Route {
  area: Area
  name: string
  page: PageInfo
  /** A new project is being made. */
  creating: boolean
  /** The address is one that was shared. */
  shared: boolean
}

/** The page named in the address: `#screens/...` or `#system/components`. */
export function routeOf(hash: string): Route {
  const [first = '', second = ''] = hash.slice(1).split('/')
  const area: Area = first === 'system' ? 'system' : 'project'
  const pages: Record<string, PageInfo> = AREAS[area]
  const wanted = area === 'system' ? second : first
  const name = Object.hasOwn(pages, wanted) ? wanted : Object.keys(pages)[0]
  return { area, name, page: pages[name], creating: `#${first}` === NEW_PROJECT, shared: first === 'share' }
}
