/** Addresses of the Screens page: `#screens/<screen>/<element id>/<element text>`. */
export function screenHref(screen: string, element?: string, text = '') {
  const parts = element ? [screen, element, text] : [screen]
  return `#screens/${parts.map(encodeURIComponent).join('/')}`
}

export function parseScreenHref(hash: string) {
  const [page, screen = '', element = '', text = ''] = hash.slice(1).split('/').map(decodeURIComponent)
  return page === 'screens' ? { screen, element, text } : { screen: '', element: '', text: '' }
}
