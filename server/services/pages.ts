import fs from 'node:fs'
import path from 'node:path'
import { allElements, applyEdits, attr, bodyElements, classes } from '../lib/html.ts'
import { componentFile, componentNames, ownedClasses, readPart } from './components.ts'

/**
 * Feature pages and component demo pages are both two folders deep, so both reach the shared
 * files with ../../. Every reference is relative: the files work when double-clicked.
 */
const STYLES = ['styles/tokens.css', 'styles/base.css']

const resolve = (folder: string, reference: string) => path.posix.join(folder, reference.split(/[?#]/)[0])

/** What linking needs to know of the files of a project, read once for all of its pages. */
export function linkable(project: string) {
  const known = new Map<string, boolean>()
  const has = (file: string) => {
    let found = known.get(file)
    if (found === undefined) known.set(file, (found = fs.existsSync(path.join(project, file))))
    return found
  }
  const components = componentNames(project).map((name) => ({
    name,
    classes: ownedClasses(readPart(project, name, 'css')),
    css: componentFile(project, name, 'css'),
    js: componentFile(project, name, 'js'),
  }))
  return { has, components }
}

export type Linkable = ReturnType<typeof linkable>

/** Whether a file is written as a page, and not only as the sections of a demo page. */
export const isWholePage = (source: string) => /<(!doctype|html|head|body)\b/i.test(source)

/** A demo page around sections written by themselves, for the links to be added to. */
export function demoDocument(source: string, name: string, lang: string): string {
  const metas = source.match(/<meta\b[^>]*>/gi) ?? []
  const body = metas.reduce((left, meta) => left.replace(meta, ''), source).trim()
  const head = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    ...metas,
  ]
  return `<!doctype html>\n<html lang="${lang}">\n<head>\n  ${head.join('\n  ')}\n  <title>${name}</title>\n</head>\n<body>\n${body}\n</body>\n</html>\n`
}

/**
 * The files of the components a demo page needs beyond those its classes tell of: named by
 * data-component, or whose style or script looks for a data- attribute of the page, as one that
 * draws icons does.
 */
export function demoNeeds(source: string, project: string, { components }: Linkable): string[] {
  const attrs = bodyElements(source).flatMap((el) => el.attrs)
  const named = new Set(attrs.filter((a) => a.name === 'data-component').map((a) => a.value))
  const data = attrs
    .map((a) => a.name)
    .filter((a) => a.startsWith('data-') && !/^data-(map-|component$|variant$|title$)/.test(a))
  const read = (file: string) => {
    const full = path.join(project, file)
    return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : ''
  }
  return components
    .filter((c) => {
      if (named.has(c.name)) return true
      const code = read(c.css) + read(c.js)
      return data.some((a) => new RegExp(`\\[${a}(?![\\w-])`).test(code))
    })
    .flatMap((c) => [c.css, c.js])
}

/** The components a page uses: as a marked copy, or by writing a class that is theirs. */
export function componentsOn(source: string, { components }: Linkable) {
  const elements = bodyElements(source)
  const written = new Set(elements.flatMap(classes))
  const copies = new Set(elements.flatMap((el) => attr(el, 'data-map-component') ?? []))
  return components.filter((c) => copies.has(c.name) || c.classes.some((x) => written.has(x)))
}

/**
 * Adds the links a page is missing: the tokens, the base styles, the CSS and JS of the
 * components it uses, and its own. Drops links to shared files that are gone.
 */
export function ensureReferences(
  source: string,
  files: Linkable,
  folder: string,
  name: string,
  /** Files of components to link too, which nothing on the page tells of. */
  also: string[] = [],
): string {
  const used = componentsOn(source, files)
  const wanted = files.components.filter((c) => used.includes(c) || also.includes(c.css) || also.includes(c.js))
  const { has } = files
  const ownCss = `${folder}/${name}.css`
  const ownJs = `${folder}/${name}.js`
  const css = [...STYLES, ...wanted.map((c) => c.css)].filter((f) => f !== ownCss && has(f))
  const js = wanted.map((c) => c.js).filter((f) => f !== ownJs && has(f))

  const all = allElements(source).filter((el) => el.sourceCodeLocation)
  const links = all.filter((el) => el.tagName === 'link' && /\bstylesheet\b/i.test(attr(el, 'rel') ?? ''))
  const scripts = all.filter((el) => el.tagName === 'script' && attr(el, 'src') !== undefined)
  const linked = new Set(links.map((el) => resolve(folder, attr(el, 'href') ?? '')))
  const loaded = new Set(scripts.map((el) => resolve(folder, attr(el, 'src') ?? '')))

  const gone = [...links, ...scripts].filter((el) => {
    const target = resolve(folder, attr(el, 'href') ?? attr(el, 'src') ?? '')
    return /^(styles|components|project-components)\//.test(target) && !has(target)
  })
  const edits = gone.map((el) => {
    const { startOffset, endOffset } = el.sourceCodeLocation!
    // The whole line goes, its indentation too, or it would pile up on the next tag.
    const line = source.lastIndexOf('\n', startOffset) + 1
    const start = source.slice(line, startOffset).trim() ? startOffset : line
    return { start, end: endOffset + (source[endOffset] === '\n' ? 1 : 0), text: '' }
  })

  const head = all.find((el) => el.tagName === 'head')
  const headEnd = head?.sourceCodeLocation?.endTag?.startOffset
  if (headEnd !== undefined) {
    const to = (file: string) => (file.startsWith(`${folder}/`) ? path.posix.basename(file) : `../../${file}`)
    // Before the page's own style sheet, so that the page has the last word.
    const mine = links.find((el) => resolve(folder, attr(el, 'href') ?? '') === ownCss)
    const styles = [...css, ...(has(ownCss) ? [ownCss] : [])].filter((f) => !linked.has(f))
    const shared = styles.filter((f) => f !== ownCss)
    const tag = (file: string) => `<link rel="stylesheet" href="${to(file)}">\n  `
    if (mine && shared.length) {
      const at = mine.sourceCodeLocation!.startOffset
      edits.push({ start: at, end: at, text: shared.map(tag).join('') })
    }
    const late = [
      ...(mine ? [] : styles.map(tag)),
      ...[...js, ...(has(ownJs) ? [ownJs] : [])]
        .filter((f) => !loaded.has(f))
        .map((f) => `<script src="${to(f)}" defer></script>\n  `),
    ]
    if (late.length) edits.push({ start: headEnd, end: headEnd, text: `  ${late.join('').trimEnd()}\n` })
  }
  return applyEdits(source, edits)
}
