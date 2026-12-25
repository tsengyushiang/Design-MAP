export interface Shown {
  name: string
  variant?: string
}

/**
 * Every variant has its own address: `#components/<name>/<variant>` for one the project made,
 * with `system/` in front for one of the design system.
 */
export function componentHref({ name, variant = 'default' }: Shown, own: boolean) {
  return `#${own ? '' : 'system/'}components/${[name, variant].map(encodeURIComponent).join('/')}`
}

export function parseComponentHref(hash: string): Shown {
  const [name = '', variant = ''] = hash
    .replace(/^#(system\/)?components\/?/, '')
    .split('/')
    .map(decodeURIComponent)
  return { name, variant }
}

/** Listed above the components of the design system, and above a project's copies of them. */
export const SHEETS = ['~tokens', '~terminology'] as const

export type Sheet = (typeof SHEETS)[number]

export const isSheet = (name: string): name is Sheet => (SHEETS as readonly string[]).includes(name)

export const sheetLabel = (name: Sheet) => (name === '~tokens' ? 'tabs.tokens' : 'tabs.terminology')

/** Asked for in a project that has made no component of its own. */
export const NONE_OWN = '~own'
