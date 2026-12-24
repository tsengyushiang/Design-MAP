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
