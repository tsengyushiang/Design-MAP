import fs from 'node:fs'
import path from 'node:path'
import { AppError } from '../lib/errors.ts'
import { listFiles, resolveInside, writeAtomic } from '../lib/files.ts'
import { addIds, attr, bodyElements } from '../lib/html.ts'
import { componentNames, syncCopies } from './components.ts'
import { readMap, writeMap } from './map.ts'
import { ensureReferences, linkable } from './pages.ts'
import { builtInTemplates, page } from './templates.ts'

/** A screen is a feature: features/<name>/<name>.html, with its own CSS and JS. */
export const screenPath = (name: string) => `features/${name}/${name}.html`

export const screenNames = (root: string): string[] =>
  listFiles(root, 'features').flatMap((f) => /^features\/([^/]+)\/\1\.html$/.exec(f)?.[1] ?? [])

export function checkName(name: string): string {
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,60}$/u.test(name)) throw new AppError('badName')
  return name
}

export const screenFile = (root: string, name: string) => resolveInside(root, screenPath(checkName(name)))

export function readScreen(root: string, name: string): string {
  const file = screenFile(root, name)
  if (!fs.existsSync(file)) throw new AppError('screenNotFound', {}, 404)
  return fs.readFileSync(file, 'utf8')
}

/** Adds missing element IDs to every screen. IDs are unique in the project. */
export function ensureIds(root: string) {
  const seen = new Set<string>()
  // Pages of the specification are commented on like screens are.
  const pages = [...screenNames(root).map(screenPath), ...listFiles(root, 'spec').filter((f) => f.endsWith('.html'))]
  for (const page of pages) {
    const source = fs.readFileSync(path.join(root, page), 'utf8')
    const next = addIds(source, seen)
    if (next !== source) writeAtomic(path.join(root, page), next)
  }
}

/**
 * Brings every screen's component copies and links up to date. `previous` holds the demo pages
 * the copies were made from, when the components have just changed.
 */
export function syncScreens(root: string, system: string, previous = new Map<string, string>()) {
  ensureIds(root)
  const copies = componentNames(system).length > 0
  const files = linkable(root)
  for (const name of screenNames(root)) {
    const source = fs.readFileSync(screenFile(root, name), 'utf8')
    const synced = copies && source.includes('data-map-component') ? syncCopies(source, system, previous) : source
    const next = ensureReferences(synced, files, `features/${name}`, name)
    if (next !== source) writeAtomic(screenFile(root, name), next)
  }
  ensureIds(root)
}

const GENERATOR = '<meta name="generator" content="design-map-index">'

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')

/** The screens as the app lists them; by name alone when the map cannot be read. */
function listed(root: string) {
  try {
    return readMap(root).screens
  } catch {
    return screenNames(root).map((id) => ({ id, title: id }))
  }
}

/** The language the project is written in: that of its first screen which says one. */
export function languageOf(root: string, screens: { id: string }[]) {
  for (const { id } of screens) {
    const found = /<html\b[^>]*\slang="([^"]+)"/i.exec(fs.readFileSync(screenFile(root, id), 'utf8'))
    if (found) return found[1]
  }
  return 'en'
}

/** The entry point lists the features. One written by hand is left alone. */
export function writeIndex(root: string) {
  const file = path.join(root, 'index.html')
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  if (current && !current.includes(GENERATOR)) return
  const screens = listed(root)
  const lang = languageOf(root, screens)
  const links = screens
    .map(({ id, title }) => {
      const to = `features/${encodeURIComponent(id)}/${encodeURIComponent(id)}.html`
      return `      <li><a href="${to}">${escape(title)}</a></li>`
    })
    .join('\n')
  const spec = fs.existsSync(path.join(root, 'spec/index.html'))
    ? `\n    <p><a href="spec/index.html">${/^zh/i.test(lang) ? '專案規格' : 'Specification'}</a></p>`
    : ''
  const next = page(
    path.basename(root),
    `  <main class="card">\n    <h1>${path.basename(root)}</h1>\n    <ul>\n${links}\n    </ul>${spec}\n  </main>`,
  )
    .replace('<html lang="en">', () => `<html lang="${escape(lang)}">`)
    .replace(
      '  <title>',
      `  ${GENERATOR}\n  <link rel="stylesheet" href="styles/tokens.css">\n  <link rel="stylesheet" href="styles/base.css">\n  <link rel="stylesheet" href="components/card/card.css">\n  <title>`,
    )
  if (next !== current) writeAtomic(file, next)
}

function existing(root: string, name: string): string {
  const folder = path.dirname(screenFile(root, name))
  if (!screenNames(root).includes(name)) throw new AppError('screenNotFound', {}, 404)
  return folder
}

function vacant(root: string, name: string): string {
  const folder = path.dirname(screenFile(root, name))
  if (fs.existsSync(folder)) throw new AppError('nameUsed')
  return folder
}

export function createScreen(root: string, name: string, template = 'blank') {
  vacant(root, name)
  if (!Object.hasOwn(builtInTemplates, template)) throw new AppError('templateNotFound', {}, 404)
  const folder = `features/${name}`
  writeAtomic(screenFile(root, name), page(name, builtInTemplates[template]))
  writeAtomic(resolveInside(root, `${folder}/${name}.css`), `/* Styles only this feature uses. */\n`)
  writeAtomic(resolveInside(root, `${folder}/${name}.js`), `/* Interactions only this feature has. */\n`)
}

/** The folder's own files are named after it, and its page refers to them. */
function renameOwnFiles(folder: string, from: string, to: string) {
  for (const extension of ['html', 'css', 'js']) {
    const file = path.join(folder, `${from}.${extension}`)
    if (fs.existsSync(file)) fs.renameSync(file, path.join(folder, `${to}.${extension}`))
  }
  const html = path.join(folder, `${to}.html`)
  const source = fs.readFileSync(html, 'utf8')
  const next = source.replaceAll(`"${from}.css"`, `"${to}.css"`).replaceAll(`"${from}.js"`, `"${to}.js"`)
  if (next !== source) writeAtomic(html, next)
}

export function renameScreen(root: string, name: string, to: string) {
  const map = readMap(root)
  const from = existing(root, name)
  const folder = vacant(root, to)
  fs.renameSync(from, folder)
  renameOwnFiles(folder, name, to)
  // Links from other features and from the specification follow.
  const linking = [...listFiles(root, 'features'), ...listFiles(root, 'spec')]
  for (const file of linking.filter((f) => /\.(html|js)$/.test(f))) {
    const full = path.join(root, file)
    const source = fs.readFileSync(full, 'utf8')
    const next = source
      .replaceAll(`../${name}/${name}.html`, `../${to}/${to}.html`)
      .replaceAll(`features/${name}/${name}.html`, `features/${to}/${to}.html`)
    if (next !== source) writeAtomic(full, next)
  }
  if (map.start === name) map.start = to
  for (const step of map.interactions) {
    if (step.from === name) step.from = to
    if (step.to === name) step.to = to
  }
  writeMap(root, map)
}

export function deleteScreen(root: string, name: string) {
  if (screenNames(root).length === 1) throw new AppError('lastScreen')
  const map = readMap(root)
  fs.rmSync(existing(root, name), { recursive: true })
  map.interactions = map.interactions.filter((i) => i.from !== name && i.to !== name)
  if (map.start === name) map.start = screenNames(root)[0]
  writeMap(root, map)
}

/** Screen name to the data-map-ids that start hidden. */
export function hiddenElements(root: string): Record<string, string[]> {
  return Object.fromEntries(
    screenNames(root).map((name) => {
      const hidden = bodyElements(fs.readFileSync(screenFile(root, name), 'utf8')).filter(
        (e) => attr(e, 'hidden') !== undefined,
      )
      return [name, hidden.flatMap((e) => attr(e, 'data-map-id') ?? [])]
    }),
  )
}
