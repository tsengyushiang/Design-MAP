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
function links(root: string, file: string): string[] {
  return allElements(fs.readFileSync(path.join(root, file), 'utf8')).flatMap((el) => {
    const href = el.tagName === 'a' ? attr(el, 'href') : undefined
    return href ? [path.posix.join(path.posix.dirname(file), decodeURIComponent(href.split(/[?#]/)[0]))] : []
  })
}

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

/** Screens no page of the specification links to. */
export function undescribed(root: string): Problem[] {
  const linked = new Set(specFiles(root).flatMap(({ file }) => links(root, file)))
  return screenNames(root)
    .map(screenPath)
    .filter((file) => !linked.has(file))
    .map((file) => ({ code: 'noSpec', params: { file } }))
}
