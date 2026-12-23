import { page } from '../services/templates.ts'

const WORDS = {
  en: { components: 'Shared components', none: 'No shared components yet.' },
  'zh-Hant': { components: '共用元件', none: '還沒有共用元件。' },
}

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')

/** A screen that shows the shared components, so that no project is needed to see them. */
export function componentsPage(components: [name: string, source: string][], language: string): string {
  const w = WORDS[language === 'zh-Hant' ? 'zh-Hant' : 'en']
  const shared = components.map(([name, source]) => `<h3>${escape(name)}</h3><div>${source}</div>`).join('')
  const library = `<section class="card"><h2>${w.components}</h2>${shared || `<p>${w.none}</p>`}</section>`
  return page('Components', `<main>${library}</main>`)
}
