import fs from 'node:fs'
import path from 'node:path'
import type { Problem, SpecFile } from '../../shared/types.ts'
import { listFiles } from '../lib/files.ts'
import { allElements, attr, textOf } from '../lib/html.ts'
import { screenNames, screenPath } from './screens.ts'

/**
 * The specification of a project: HTML pages in spec/, one for each screen or topic, linked to
 * each other and to the screens they describe. Agents write them in the same change as the pages;
 * people read them in the app and get them with the download.
 */
export const SPEC_DIR = 'spec'
const SPEC_INDEX = `${SPEC_DIR}/index.html`

export const isSpecFile = (file: string) => file.toLowerCase().startsWith(`${SPEC_DIR}/`)

/** The file a comment is on: a page of the specification is named by its path, a screen by its name. */
export const pageOf = (screen: string) => (isSpecFile(screen) ? screen : screenPath(screen))

/** Whether a path is where a screen would be. The specification may link to screens still to be made. */
export const isScreenPath = (file: string) => /^features\/([^/]+)\/\1\.html$/.test(file)

/** The files a page links to, from the root of the project. */
function anchors(root: string, file: string): { to: string; text: string }[] {
  return allElements(fs.readFileSync(path.join(root, file), 'utf8')).flatMap((el) => {
    const href = el.tagName === 'a' ? attr(el, 'href') : undefined
    if (!href) return []
    const to = path.posix.join(path.posix.dirname(file), decodeURIComponent(href.split(/[?#]/)[0]))
    return [{ to, text: textOf(el).trim() }]
  })
}
const links = (root: string, file: string) => anchors(root, file).map((a) => a.to)

/** The pages, the index first, each by its title. */
export function specFiles(root: string): SpecFile[] {
  return listFiles(root, SPEC_DIR)
    .filter((file) => file.endsWith('.html'))
    .sort((a, b) => Number(b === SPEC_INDEX) - Number(a === SPEC_INDEX) || a.localeCompare(b))
    .map((file) => {
      const title = allElements(fs.readFileSync(path.join(root, file), 'utf8')).find((el) => el.tagName === 'title')
      // An index links to everything: marking it would say nothing.
      const planned =
        path.posix.basename(file) !== 'index.html' &&
        links(root, file).some((to) => isScreenPath(to) && !fs.existsSync(path.join(root, to)))
      return {
        file,
        title: (title && textOf(title).trim()) || path.posix.basename(file, '.html'),
        ...(planned && { planned }),
      }
    })
}

/** The pages that link to a file, each as a problem to fix now that the file is gone. */
export function pagesLinking(root: string, target: string): Problem[] {
  return specFiles(root)
    .filter(({ file }) => links(root, file).includes(target))
    .map(({ file }) => ({ code: 'missingFile', params: { file, path: target } }))
}

/** The screens pages of the specification link to: the page of each, and those still to be made. */
export function screensInSpec(root: string) {
  const made = new Set(screenNames(root))
  const pages = specFiles(root).map(({ file }) => {
    const found = anchors(root, file).flatMap(({ to, text }) => {
      const name = /^features\/([^/]+)\/\1\.html$/.exec(to)?.[1]
      return name ? [{ name, text }] : []
    })
    return { file, screens: [...new Set(found.map((f) => f.name))], found }
  })
  const all = [...new Set(pages.flatMap((p) => p.screens))]
  const specOf: Record<string, string> = {}
  for (const name of all) {
    // The one named after it, or else the one about the fewest others. An index is about none.
    const about = (p: (typeof pages)[number]) => (path.posix.basename(p.file, '.html') === name ? 0 : p.screens.length)
    const found = pages
      .filter((p) => p.screens.includes(name) && path.posix.basename(p.file) !== 'index.html')
      .toSorted((a, b) => about(a) - about(b))[0]
    if (found) specOf[name] = found.file
  }
  // A screen not made yet has no title of its own: the words that link to it name it.
  const planned = all
    .filter((name) => !made.has(name))
    .map((id) => {
      const own = pages.filter((p) => p.file === specOf[id])
      const text = [...own, ...pages].flatMap((p) => p.found).find((f) => f.name === id && f.text)?.text
      return { id, title: text ?? id }
    })
  return { specOf, planned }
}

/** Pages named or titled after a screen that goes by another name now. */
export function pagesNamed(root: string, name: string): Problem[] {
  return specFiles(root)
    .filter(({ file, title }) => path.posix.basename(file, '.html') === name || title === name)
    .map(({ file }) => ({ code: 'specOldName', params: { file, name } }))
}

/** Screens no page of the specification links to. */
export function undescribed(root: string): Problem[] {
  const linked = new Set(specFiles(root).flatMap(({ file }) => links(root, file)))
  return screenNames(root)
    .map(screenPath)
    .filter((file) => !linked.has(file))
    .map((file) => ({ code: 'noSpec', params: { file } }))
}
