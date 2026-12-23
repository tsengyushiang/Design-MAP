import { AREAS, type Area, type PageInfo } from './pages.ts'

export interface Route {
  area: Area
  name: string
  page: PageInfo
}

/** Addresses the system pages had before they got their own area. */
const MOVED: Record<string, string> = {
  tokens: 'tokens',
  terminology: 'terminology',
  components: 'components',
  changes: 'history',
}

/** The page named in the address: `#screens/...` or `#system/tokens`. */
export function routeOf(hash: string): Route {
  const [first = '', second = ''] = hash.slice(1).split('/')
  const moved = Object.hasOwn(MOVED, first) ? MOVED[first] : undefined
  const area: Area = first === 'system' || moved ? 'system' : 'project'
  const pages: Record<string, PageInfo> = AREAS[area]
  const wanted = moved ?? (area === 'system' ? second : first)
  const name = Object.hasOwn(pages, wanted) ? wanted : Object.keys(pages)[0]
  return { area, name, page: pages[name] }
}
