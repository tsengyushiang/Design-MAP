import fs from 'node:fs'
import path from 'node:path'
import { zipSync } from 'fflate'
import { stepCodes, stepWords } from '../../shared/steps.ts'
import { en } from '../../src/i18n/locales/en.ts'
import { zhHant } from '../../src/i18n/locales/zh-Hant.ts'
import { listFiles } from '../lib/files.ts'
import { attr, bodyElements, descendants, itemOf, textOf, type Element } from '../lib/html.ts'
import type { Interaction } from '../../shared/types.ts'
import { describeElements, readMap } from './map.ts'
import { languageOf, screenNames, screenPath } from './screens.ts'

/**
 * The download handed to developers: the project's files, with the steps written out to be read and
 * a README for them in place of the rules for agents. The project itself is not changed.
 */

const GENERATOR = '<meta name="generator" content="design-map-steps">'
const README_MARK = '<!-- design-map: download -->'

/** A file the download made up: an import of a downloaded folder leaves it out. */
export const madeForDownload = (file: string, content: string) =>
  file === 'README.md' ? content.startsWith(README_MARK) : content.includes(GENERATOR)

const TEXT = {
  en: {
    title: 'Interaction steps',
    step: 'Step',
    action: 'What is done',
    element: 'Element (data-map-key)',
    result: 'What happens',
    inside: '(In the “{{title}}” window) ',
    notes: 'Notes',
    none: 'No steps are recorded.',
    data: 'the steps as data',
    open: 'How to open',
    openText: 'Double-click index.html. No server and no build step are needed.',
    folders: 'What is in here',
    index: 'the list of screens',
    features: 'one folder for each screen, with its HTML, CSS and JavaScript',
    styles: 'design tokens and base styles',
    components: 'components of the design system',
    own: 'components this project made',
    assets: 'images and fonts',
    terms: 'the words the screens use',
    spec: 'the specification, starting at spec/index.html',
    tokens: 'Tokens',
    tokensText:
      'Colours, type and spacing are CSS variables in styles/tokens.css, made from styles/tokens.yaml and, for values of this project alone, styles/project-tokens.yaml. styles/base.css holds the global styles.',
    componentsTitle: 'Components',
    componentsText:
      'Each component is a folder with a demo page (<name>.html, which shows its variants), CSS and JavaScript. Screens hold copies of the markup and link the same CSS and JavaScript.',
    steps: 'Steps',
    stepsText:
      'STEPS lists what can be done on each screen, with the letters the design tool shows. map.json holds the same as data. An element is found by its data-map-key attribute (and data-map-item for one of several alike). The project JavaScript does not depend on data-map-* attributes.',
  },
  zh: {
    title: '操作步驟',
    step: '代號',
    action: '操作',
    element: '元素（data-map-key）',
    result: '結果',
    inside: '（在「{{title}}」視窗內）',
    notes: '備註',
    none: '沒有紀錄任何步驟。',
    data: '操作步驟的資料檔',
    open: '如何開啟',
    openText: '直接雙擊 index.html 即可，不需要伺服器，也不需要建置。',
    folders: '內容',
    index: '畫面清單',
    features: '每個畫面一個資料夾，含它的 HTML、CSS 與 JavaScript',
    styles: '設計變數與基本樣式',
    components: '設計規範的元件',
    own: '本專案自己做的元件',
    assets: '圖片與字型',
    terms: '畫面使用的用詞表',
    spec: '專案規格，從 spec/index.html 開始',
    tokens: '設計變數',
    tokensText:
      '顏色、字型與間距是 styles/tokens.css 裡的 CSS 變數，由 styles/tokens.yaml 與本專案自己的值（styles/project-tokens.yaml）產生。styles/base.css 是全域樣式。',
    componentsTitle: '元件',
    componentsText:
      '每個元件是一個資料夾，有示範頁（<name>.html，列出各種變體）、CSS 與 JavaScript。畫面上放的是複製的標記，並連到同一份 CSS 與 JavaScript。',
    steps: '操作步驟',
    stepsText:
      'STEPS 列出每個畫面可以做的操作，代號與設計工具上顯示的相同；map.json 是同樣內容的資料檔。元素用 data-map-key 屬性找（多個相同的項目再加 data-map-item）。專案的 JavaScript 不依賴 data-map-* 屬性。',
  },
}

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

/** Looks words up as the app does. */
const words =
  (dictionary: unknown) =>
  (key: string, values: Record<string, string> = {}) =>
    key
      .split('.')
      .reduce((at, part) => (at as Record<string, unknown>)[part], dictionary)!
      .toString()
      .replace(/\{\{(\w+)\}\}/g, (_all, name: string) => values[name] ?? '')

/** The title of the hidden window an element is in, or an empty string. */
function windowOf(element: Element) {
  let dialog: Element | undefined
  let hidden = false
  for (let node = element.parentNode; node && 'attrs' in node; node = node.parentNode) {
    if (!dialog && (/dialog/.test(attr(node, 'role') ?? '') || attr(node, 'data-component') === 'modal')) dialog = node
    hidden ||= attr(node, 'hidden') !== undefined
  }
  if (!dialog || !hidden) return ''
  const title = descendants(dialog).find((e) => attr(e, 'data-map-prop') === 'title' || /^h[1-6]$/.test(e.tagName))
  return (title ? textOf(title) : '') || attr(dialog, 'aria-label') || ''
}

/** The element of a step, and the key that names it. */
function elementOf(elements: Element[], step: Interaction) {
  const at = elements.find((e) =>
    step.key
      ? attr(e, 'data-map-key') === step.key && (!step.item || itemOf(e) === step.item)
      : attr(e, 'data-map-id') === step.element,
  )
  // What a script builds has a static parent here, whose key is not that of the item.
  const own = at && (!step.item || itemOf(at) === step.item)
  return { at, key: step.key || (own ? attr(at, 'data-map-key') : undefined) }
}

/** The map with the letter and the key of each step, as the page of steps has them. */
function exportedMap(root: string) {
  const { start, interactions, states } = readMap(root)
  const elements = new Map(
    screenNames(root).map((name) => [name, bodyElements(fs.readFileSync(path.join(root, screenPath(name)), 'utf8'))]),
  )
  const steps = interactions.map((step) => {
    const code = stepCodes(interactions, step.from).get(step.id)
    const { key } = elementOf(elements.get(step.from) ?? [], step)
    return { code, ...step, ...(key && { key }) }
  })
  return `${JSON.stringify({ start, interactions: steps, states }, null, 2)}\n`
}

function stepsPage(root: string, lang: string) {
  const zh = /^zh/i.test(lang)
  const text = TEXT[zh ? 'zh' : 'en']
  const t = words(zh ? zhHant : en)
  const { screens, interactions } = describeElements(root, readMap(root))
  const sections = screens.flatMap((screen) => {
    const codes = stepCodes(interactions, screen.id)
    if (!codes.size) return []
    const elements = bodyElements(fs.readFileSync(path.join(root, screen.file), 'utf8'))
    const rows = [...codes].map(([id, code]) => {
      const step = interactions.find((i) => i.id === id)!
      const { action, expected } = stepWords(step, t)
      const { at, key } = elementOf(elements, step)
      const inside = at && windowOf(at)
      const element = [key, step.item && `data-map-item="${step.item}"`].filter(Boolean).join(' ')
      const cells = [
        code,
        (inside ? text.inside.replace('{{title}}', inside) : '') + action,
        element,
        expected,
        step.notes,
      ]
      return `<tr>${cells.map((c) => `<td>${escape(c ?? '')}</td>`).join('')}</tr>`
    })
    const head = [text.step, text.action, text.element, text.result, text.notes]
    return [
      `<h2><a href="${encodeURI(screen.file)}">${escape(screen.title)}</a></h2>
<table>
<tr>${head.map((h) => `<th>${escape(h)}</th>`).join('')}</tr>
${rows.join('\n')}
</table>`,
    ]
  })
  return `<!doctype html>
<html lang="${escape(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${GENERATOR}
  <link rel="stylesheet" href="styles/tokens.css">
  <link rel="stylesheet" href="styles/base.css">
  <title>${text.title}</title>
  <style>
    table { border-collapse: collapse; }
    th, td { padding: 6px 14px; border-bottom: 1px solid #ddd; text-align: left; vertical-align: top; }
  </style>
</head>
<body>
<main>
<h1>${text.title}</h1>
${sections.join('\n') || `<p>${text.none}</p>`}
</main>
</body>
</html>
`
}

function readme(root: string, lang: string, stepsFile: string, hasMap: boolean) {
  const text = TEXT[/^zh/i.test(lang) ? 'zh' : 'en']
  const has = (name: string) => fs.existsSync(path.join(root, name))
  const folders = [
    ['index.html', text.index],
    ['features/', text.features],
    ['styles/', text.styles],
    ['components/', text.components],
    ['project-components/', text.own],
    ['assets/', text.assets],
    ['terminology.yaml', text.terms],
    ['spec/', text.spec],
  ].filter(([name]) => has(name))
  return `${README_MARK}
# ${path.basename(root)}

## ${text.open}

${text.openText}

## ${text.folders}

${[...folders, [stepsFile, text.title], ...(hasMap ? [['map.json', text.data]] : [])].map(([name, what]) => `- \`${name}\`: ${what}`).join('\n')}

## ${text.tokens}

${text.tokensText}

## ${text.componentsTitle}

${text.componentsText.replace('<name>.html', '`<name>.html`')}

## ${text.steps}

${(hasMap ? text.stepsText : text.stepsText.replace(/(map\.json holds the same as data\. |；map\.json 是同樣內容的資料檔)/, '')).replace('STEPS', stepsFile)}
`
}

/** Zips the project for delivery. Hidden entries (.map, .git) are left out. */
export function zipFolder(dir: string): Uint8Array {
  const files: Record<string, Uint8Array> = {}
  for (const file of listFiles(dir)) files[file] = fs.readFileSync(path.join(dir, file))
  const screens = readMap(dir).screens
  const lang = screens.length ? languageOf(dir, screens) : 'en'
  // A page of the project's own keeps its name.
  const stepsFile = files['steps.html'] ? 'interaction-steps.html' : 'steps.html'
  files[stepsFile] = Buffer.from(stepsPage(dir, lang))
  if (files['map.json'] || readMap(dir).interactions.length) files['map.json'] = Buffer.from(exportedMap(dir))
  if (files['index.html']) {
    const link = `<p><a href="${stepsFile}">${TEXT[/^zh/i.test(lang) ? 'zh' : 'en'].title}</a></p>`
    const index = Buffer.from(files['index.html']).toString('utf8')
    const end = index.includes('</main>') ? '</main>' : '</body>'
    files['index.html'] = Buffer.from(index.replace(end, () => `  ${link}\n  ${end}`))
  }
  // A README someone wrote for the project stays; the rules for agents are not for developers.
  const own = files['README.md'] && Buffer.from(files['README.md']).toString('utf8')
  if (!own || own.startsWith('# Rules for agents'))
    files['README.md'] = Buffer.from(readme(dir, lang, stepsFile, 'map.json' in files))
  return zipSync(files)
}
