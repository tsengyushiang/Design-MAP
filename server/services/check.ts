import fs from 'node:fs'
import path from 'node:path'
import type { Comment, Interaction, Problem } from '../../shared/types.ts'
import { errorMessage } from '../../shared/errors.ts'
import { listFiles, readJson } from '../lib/files.ts'
import { allElements, attr, bodyElements, isInteractive, itemOf, textOf, type Element } from '../lib/html.ts'
import { componentNames, parsePage, readPart, templateOf, componentDir, componentFile } from './components.ts'
import { avoidedOn, checkScreen, systemRules, repeatedBlocks, componentClasses } from './compliance.ts'
import { readMap, stepProblems } from './map.ts'
import { screenNames, screenPath } from './screens.ts'
import { rootTokens } from './tokens.ts'
import { isScreenPath, isSpecFile, pageOf, SPEC_DIR, specFiles, undescribed } from './spec.ts'

/** Problems an agent should fix. They never stop a write. */
export const messages = (problems: Problem[]) => problems.map((p) => errorMessage(p.code, p.params))

const read = (root: string, file: string) => {
  const full = path.join(root, file)
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : ''
}

const words = (el: Element) => textOf(el).slice(0, 30) || attr(el, 'type') || attr(el, 'class') || ''

/** The copy of a component an element is in: keys only have to be unique inside it. */
function scopeOf(el: Element): string {
  for (let node: Element['parentNode'] = el; node && 'attrs' in node; node = node.parentNode) {
    if (attr(node, 'data-map-component') !== undefined)
      return attr(node, 'data-map-id') ?? attr(node, 'data-map-component')!
    // Each variant of a demo page is on its own.
    if (attr(node, 'data-variant') !== undefined) return attr(node, 'data-variant')!
  }
  return ''
}

function keyProblems(file: string, source: string): Problem[] {
  const problems: Problem[] = []
  const seen = new Set<string>()
  const ids = new Set<string>()
  for (const el of bodyElements(source)) {
    const id = attr(el, 'id')
    if (id && ids.has(id)) problems.push({ code: 'duplicateId', params: { file, id } })
    if (id) ids.add(id)
    const key = attr(el, 'data-map-key')
    if (key === undefined) {
      if (isInteractive(el)) problems.push({ code: 'missingKey', params: { file, tag: el.tagName, text: words(el) } })
      continue
    }
    const full = `${scopeOf(el)}\0${itemOf(el)}\0${key}`
    if (seen.has(full)) problems.push({ code: 'duplicateKey', params: { file, key } })
    seen.add(full)
  }
  return problems
}

/** Relative references that lead nowhere, and what only works behind a server. */
function referenceProblems(root: string, file: string, source: string): Problem[] {
  const problems: Problem[] = []
  for (const el of allElements(source)) {
    if (el.tagName === 'script' && attr(el, 'type') === 'module') {
      problems.push({ code: 'needsServer', params: { file, what: 'type="module"' } })
    }
    const value = attr(el, 'src') ?? (['a', 'link'].includes(el.tagName) ? attr(el, 'href') : undefined)
    // A link may lead out; what a page is made of has to be here.
    if (value && el.tagName !== 'a' && OUTSIDE.test(value)) {
      problems.push({ code: 'externalResource', params: { file, path: value } })
    }
    if (!value || /^(#|[a-z][a-z0-9+.-]*:)/i.test(value)) continue
    if (value.startsWith('/')) {
      problems.push({ code: 'absolutePath', params: { file, path: value } })
      continue
    }
    const target = path.posix.join(path.posix.dirname(file), decodeURIComponent(value.split(/[?#]/)[0]))
    // The specification may describe a screen before it is made.
    if (isSpecFile(file) && isScreenPath(target)) continue
    if (target.startsWith('..') || !fs.existsSync(path.join(root, target))) {
      problems.push({ code: 'missingFile', params: { file, path: value } })
    }
  }
  return problems
}

function scriptProblems(file: string, source: string): Problem[] {
  const problems: Problem[] = []
  const server = /\bfetch\s*\(|^\s*import\s|\bimport\s*\(/m.exec(source)
  if (server) problems.push({ code: 'needsServer', params: { file, what: server[0].trim() } })
  // Markup the script builds.
  for (const [tag, name] of source.matchAll(/<(button|a|input|select|textarea)\b[^<>]*>/g)) {
    if (!tag.includes('data-map-key')) problems.push({ code: 'missingKey', params: { file, tag: name, text: '' } })
  }
  return problems
}

/** What is wrong with one file of a project or of the design system. */
export function fileProblems(root: string, file: string): Problem[] {
  const source = read(root, file)
  if (isSpecFile(file)) return file.endsWith('.html') ? referenceProblems(root, file, source) : []
  if (file.endsWith('.html')) return [...keyProblems(file, source), ...referenceProblems(root, file, source)]
  if (file.endsWith('.css')) return [...tokenProblems(root, file, source), ...styleProblems(file, source)]
  return file.endsWith('.js') ? scriptProblems(file, source) : []
}

const OUTSIDE = /^(https?:)?\/\//i

/** Images, fonts and style sheets a style sheet takes from elsewhere. */
function styleProblems(file: string, source: string): Problem[] {
  const found = source.matchAll(/(?:url\(\s*["']?|@import\s+["'])((?:https?:)?\/\/[^"')\s]+)/gi)
  return [...found].map(([, path]) => ({ code: 'externalResource', params: { file, path } }))
}

/** Tokens a style sheet of the project's own gives new values, which its token values are for. */
function tokenProblems(root: string, file: string, source: string): Problem[] {
  if (!/^(features|project-components)\//.test(file)) return []
  const names = rootTokens(root, source)
  return names.length ? [{ code: 'rootToken', params: { file, names: names.join(', ') } }] : []
}

/** The keys a file declares, in markup or in the markup its script builds. */
export function keysIn(source: string): Set<string> {
  return new Set([...source.matchAll(/data-map-key=\\?["']([^"'\\$]+)/g)].map((m) => m[1]))
}

export function removedKeys(file: string, before: string, after: string): Problem[] {
  const kept = keysIn(after)
  return [...keysIn(before)].filter((k) => !kept.has(k)).map((key) => ({ code: 'removedKey', params: { file, key } }))
}

export interface Reference {
  what: string
  screen: string
  id: string
}

/** Every element that a comment or a step of a project points at. */
export function references(root: string): Reference[] {
  const comments = readJson<Comment[]>(path.join(root, '.map', 'comments.json'), []).filter(
    // Comments on the project's components point at no screen.
    (c) => c.status !== 'resolved' && !c.component,
  )
  const steps: Interaction[] = readMap(root).interactions
  return [
    ...comments.flatMap((c) => [
      { what: `Comment ${c.id}`, screen: c.screen, id: c.elementId },
      ...(c.refs ?? []).map((r) => ({ what: `Comment ${c.id}`, screen: r.screen, id: r.id })),
    ]),
    ...steps.flatMap((s) => [
      { what: `Step ${s.id}`, screen: s.from, id: s.element },
      ...(s.target ? [{ what: `Step ${s.id}`, screen: s.from, id: s.target }] : []),
    ]),
  ]
}

const idsOn = (root: string, screen: string) =>
  new Set(bodyElements(read(root, pageOf(screen))).map((e) => attr(e, 'data-map-id')))

/** The references among `list` that hold now, to tell afterwards which of them a write broke. */
export function holding(root: string, list: Reference[]): Reference[] {
  const ids = new Map<string, Set<string | undefined>>()
  return list.filter(({ screen, id }) => {
    if (!ids.has(screen)) ids.set(screen, idsOn(root, screen))
    return ids.get(screen)!.has(id)
  })
}

/** The references among `list` whose element is no longer there. */
export function broken(root: string, list: Reference[]): Problem[] {
  const ids = new Map<string, Set<string | undefined>>()
  return list.flatMap(({ what, screen, id }) => {
    if (!ids.has(screen)) ids.set(screen, idsOn(root, screen))
    return ids.get(screen)!.has(id)
      ? []
      : [{ code: 'brokenReference' as const, params: { what, file: pageOf(screen) } }]
  })
}

/** Links to another screen and modal openers that the map says nothing about. */
function missingSteps(root: string, screen: string, steps: Interaction[]): Problem[] {
  const file = screenPath(screen)
  return bodyElements(read(root, file)).flatMap((el) => {
    const leads = /\.html/.test(attr(el, 'href') ?? '') || attr(el, 'data-open') !== undefined
    const key = attr(el, 'data-map-key')
    const item = itemOf(el)
    const covered = steps.some(
      (s) =>
        s.from === screen &&
        (s.element === attr(el, 'data-map-id') || (!!key && s.key === key && (!s.item || s.item === item))),
    )
    const where = item ? ` (data-map-item="${item}")` : ''
    return leads && !covered ? [{ code: 'noStep' as const, params: { file, text: words(el), item: where } }] : []
  })
}

/** Everything wrong with a project, by screen or component. Those without problems are left out. */
export function checkProject(system: string, root: string): Record<string, Problem[]> {
  const rules = systemRules(system)
  const map = readMap(root)
  const steps = stepProblems(root, map)
  const refs = references(root)
  const found: [string, Problem[]][] = screenNames(root).map((name) => {
    const own = listFiles(root, `features/${name}`).filter((f) => /\.(html|js|css)$/.test(f))
    return [
      name,
      [
        // Named with its file here: these are read for the whole project at once.
        ...checkScreen(read(root, screenPath(name)), rules).map((p) =>
          p.code === 'screenAvoidedWord'
            ? { code: 'avoidedWord' as const, params: { file: screenPath(name), ...p.params } }
            : p,
        ),
        ...repeatedBlocks(read(root, screenPath(name)), componentClasses(rules)).map((found) => ({
          code: 'repeatedBlock' as const,
          params: found,
        })),
        ...own.flatMap((f) => fileProblems(root, f)),
        ...map.interactions.filter((i) => i.from === name).flatMap((i) => steps.get(i.id) ?? []),
        ...missingSteps(root, name, map.interactions),
        ...broken(
          root,
          refs.filter((r) => r.screen === name),
        ),
      ],
    ]
  })
  // Steps and references to screens that are gone.
  const screens = new Set(screenNames(root))
  found.push([
    'map.json',
    [
      ...map.interactions.filter((i) => !screens.has(i.from)).flatMap((i) => steps.get(i.id) ?? []),
      ...broken(
        root,
        refs.filter((r) => !screens.has(r.screen) && !isSpecFile(r.screen)),
      ),
    ],
  ])
  for (const name of componentNames(root)) {
    const files = [componentFile(root, name, 'html'), componentFile(root, name, 'js'), componentFile(root, name, 'css')]
    found.push([componentDir(root, name), files.flatMap((f) => fileProblems(root, f))])
  }
  found.push([
    SPEC_DIR,
    [
      ...specFiles(root).flatMap((s) => [
        ...fileProblems(root, s.file),
        ...avoidedOn(read(root, s.file), rules).map((found) => ({
          code: 'avoidedWord' as const,
          params: { file: s.file, ...found },
        })),
      ]),
      ...undescribed(root),
      ...broken(
        root,
        refs.filter((r) => isSpecFile(r.screen)),
      ),
    ],
  ])
  return Object.fromEntries(found.filter(([, problems]) => problems.length))
}

/** Problems of one component: its files, and keys two elements of a variant share. */
export function componentProblems(system: string, name: string): Problem[] {
  return ['html', 'js', 'css'].flatMap((e) => fileProblems(system, `${componentDir(system, name)}/${name}.${e}`))
}

export const templateKeys = (system: string, name: string) => {
  const page = readPart(system, name, 'html')
  if (!page) return new Set<string>()
  const parsed = parsePage(page, name)
  return keysIn(parsed.variants.map((v) => templateOf(parsed, v.id)).join('') + readPart(system, name, 'js'))
}

/** The words to avoid that the pages of a project show, by its copy of the terminology. */
export function avoidedWords(root: string) {
  const rules = systemRules(root)
  const files = [...screenNames(root).map(screenPath), ...specFiles(root).map((s) => s.file)]
  return files.flatMap((file) => avoidedOn(read(root, file), rules).map((found) => ({ file, ...found })))
}
