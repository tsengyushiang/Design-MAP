export interface Shown {
  name: string
  variant?: string
}

/** Every variant has its own address: `#system/components/<name>/<variant>`. */
export function componentHref({ name, variant = 'default' }: Shown) {
  return `#system/components/${[name, variant].map(encodeURIComponent).join('/')}`
}

export function parseComponentHref(hash: string): Shown {
  const [, , name = '', variant = ''] = hash.slice(1).split('/').map(decodeURIComponent)
  return { name, variant }
}
