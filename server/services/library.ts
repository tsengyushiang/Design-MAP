import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { replaceExact, type Edit } from '../lib/edits.ts'
import { writeAtomic } from '../lib/files.ts'
import type { Problem } from '../../shared/types.ts'
import { broken, componentProblems, holding, messages, references, templateKeys } from './check.ts'
import { assertFollowsSystem } from './compliance.ts'
import { assertNoNewRootTokens } from './tokens.ts'
import { deleteComment, listComments } from './comments.ts'
import {
  addKeys,
  checkName,
  componentDir,
  componentFile,
  componentNames,
  copiesIn,
  insertCopy,
  isMarkup,
  listComponents,
  parsePage,
  readPart,
  takeElement,
  writeComponent,
  type Parts,
  type Place,
} from './components.ts'
import { readScreen, screenFile, screenNames, screenPath, syncScreens } from './screens.ts'
import { allElements, attr } from '../lib/html.ts'
import { normalizeSystem, ownComponents, used } from './system.ts'
import { changeSystem, current, isOpen } from './workspace.ts'

/**
 * What agents do with components. A project has the ones it was given by the design system and
 * the ones it made itself. Which of the two a name stands for decides what a change touches.
 */
const system = () => config.systemDir

/** Whether the open project made this component. */
export const isOwn = (name: string) => isOpen() && ownComponents(current()).includes(name)

/** Every component the project can use, or those of the design system. */
export function components(scope?: string) {
  if (scope === 'system' || !isOpen()) return listComponents(system(), null)
  const own = new Set(ownComponents(current()))
  return listComponents(current(), current()).map((c) => ({ ...c, from: own.has(c.name) ? 'project' : 'system' }))
}

export type Part = 'html' | 'css' | 'js'

export function getComponent(name: string, scope?: string, parts?: Part[]) {
  const dir = scope !== 'system' && isOpen() && componentNames(current()).includes(name) ? current() : system()
  const html = readPart(dir, name, 'html')
  if (!html) throw new AppError('componentNotFound', {}, 404)
  // Asked for parts, nothing else comes along: that is the point of asking.
  if (parts?.length) return { name, ...Object.fromEntries(parts.map((part) => [part, readPart(dir, name, part)])) }
  const [info] = listComponents(dir, isOpen() ? current() : null).filter((c) => c.name === name)
  return { ...info, html, css: readPart(dir, name, 'css'), js: readPart(dir, name, 'js') }
}

export function createComponent(input: Parts & { name: string; screen?: string; elementId?: string; scope?: string }) {
  const { name, screen, elementId } = input
  const shared = input.scope === 'system'
  checkName(name)
  if (componentNames(system()).includes(name) || (isOpen() && componentNames(current()).includes(name))) {
    throw new AppError('componentExists')
  }
  let { html } = input
  // Before the screen it is made from is touched.
  if (input.css !== undefined) {
    assertNoNewRootTokens(shared ? system() : current(), `${name}.css`, '', input.css)
  }
  // What the screen it is made on links: what it needs can be more than its markup tells.
  let links: string[] = []
  if (screen && elementId) {
    // The element it is made from becomes its first copy.
    if (shared) throw new AppError('invalidInput', { detail: 'html for a component of the design system' })
    const source = readScreen(current(), screen)
    links = [...source.matchAll(/(?:href|src)="\.\.\/\.\.\/((?:project-)?components\/[^"]+)"/g)].map((m) => m[1])
    const taken = takeElement(source, elementId, name)
    html ??= taken.template
    writeAtomic(screenFile(current(), screen), taken.page)
  }
  if (html === undefined) throw new AppError('invalidInput', { detail: 'html, or screen and elementId' })
  if (shared) changeSystem((dir) => writeComponent(dir, name, { ...input, html }))
  else {
    writeComponent(current(), name, { ...input, html }, true)
    normalizeSystem(current(), { [name]: links })
    syncScreens(current(), current())
  }
  const dir = shared ? system() : current()
  return { name, scope: shared ? 'system' : 'project', warnings: messages(componentProblems(dir, name)) }
}

/** Keys for a component written before there were any, so that the change can follow them. */
function addMissingKeys(dir: string, name: string) {
  const page = readPart(dir, name, 'html')
  const next = parsePage(page, name).variants.reduce(
    (html, v) => html.replace(v.template, () => addKeys(v.template)),
    page,
  )
  if (next !== page) writeAtomic(path.join(dir, componentFile(dir, name, 'html')), next)
}

/** Writes the parts and says what of the earlier keys and comments the change lost. */
function rewrite(dir: string, name: string, parts: Parts, write: (change: (dir: string) => void) => void) {
  const before = templateKeys(dir, name)
  write((target) => {
    addMissingKeys(target, name)
    writeComponent(target, name, parts)
  })
  const kept = templateKeys(dir, name)
  const file = componentDir(dir, name)
  const problems: Problem[] = [
    ...[...before].filter((k) => !kept.has(k)).map((key) => ({ code: 'removedKey' as const, params: { file, key } })),
    ...componentProblems(dir, name),
    ...listComments(dir)
      .filter((c) => c.component === name && c.status !== 'resolved' && c.key && !kept.has(c.key))
      .map((c) => ({ code: 'brokenReference' as const, params: { what: `Comment ${c.id}`, file } })),
  ]
  return problems
}

/** Parts given whole, with the edits of the others applied to them as they are now. */
function edited(name: string, { edits, ...parts }: Parts & { edits?: (Edit & { part: Part })[] }): Parts {
  if (!edits?.length) return parts
  const dir = isOwn(name) ? current() : system()
  if (!componentNames(dir).includes(name)) throw new AppError('componentNotFound', {}, 404)
  for (const part of new Set(edits.map((e) => e.part))) {
    if (parts[part] !== undefined)
      throw new AppError('invalidInput', { detail: `${part} whole or edits of it, not both` })
    const own = edits.filter((e) => e.part === part)
    parts[part] = replaceExact(readPart(dir, name, part), own, `${name}.${part}`)
  }
  return parts
}

export function updateComponent(name: string, input: Parts & { edits?: (Edit & { part: Part })[] }) {
  const parts = edited(name, input)
  if (parts.css !== undefined) {
    const dir = isOwn(name) ? current() : system()
    assertNoNewRootTokens(dir, `${name}.css`, readPart(dir, name, 'css'), parts.css)
  }
  if (isOwn(name)) {
    const root = current()
    // What steps and comments on the screens point at now, to tell which of it the change removes.
    const all = references(root)
    const held = holding(root, all)
    const previous = new Map([[name, readPart(root, name, 'html')]])
    const problems = rewrite(root, name, parts, (change) => {
      change(root)
      normalizeSystem(root)
      syncScreens(root, root, previous)
    })
    problems.push(...broken(root, held))
    // Only marked copies were written again.
    const copies = screenNames(root)
      .flatMap((screen) => copiesIn(fs.readFileSync(path.join(root, screenPath(screen)), 'utf8')))
      .filter((el) => attr(el, 'data-map-component') === name).length
    return { name, scope: 'project', updated: copies, warnings: messages(problems) }
  }
  if (!componentNames(system()).includes(name)) throw new AppError('componentNotFound', {}, 404)
  const problems = rewrite(system(), name, parts, (change) => changeSystem(change))
  const next = isOpen()
    ? ['This changed the design system, not this project: run sync_design_system if the user wants it here']
    : []
  return { name, scope: 'system', warnings: [...messages(problems), ...next] }
}

export function insertComponent(
  name: string,
  screen: string,
  {
    variant,
    words,
    attributes,
    ...place
  }: Place & { variant?: string; words?: Record<string, string>; attributes?: Record<string, string> } = {},
) {
  const root = current()
  if (!componentNames(root).includes(name)) throw new AppError('componentNotFound', {}, 404)
  // HTML among the words follows the same rules as a screen.
  for (const word of Object.values(words ?? {}).filter(isMarkup)) assertFollowsSystem(root, word)
  const known = new Set(allElements(readScreen(root, screen)).flatMap((el) => attr(el, 'data-map-id') ?? []))
  const copy = insertCopy(readScreen(root, screen), root, name, variant, words, place, attributes)
  writeAtomic(screenFile(root, screen), copy.page)
  syncScreens(root, root)
  // What was added, so that it can be named without reading the page again.
  const elements = allElements(readScreen(root, screen)).flatMap((el) => {
    const elementId = attr(el, 'data-map-id')
    const key = attr(el, 'data-map-key')
    return elementId && key && !known.has(elementId) ? [{ elementId, key }] : []
  })
  return { name, screen, ...(copy.id && { id: copy.id }), elements }
}

/**
 * Removes a component. One of the design system leaves the projects that have it alone: at the
 * next sync it goes, or becomes the project's own where a screen still uses it.
 */
export function deleteComponent(name: string) {
  const own = isOwn(name)
  const dir = own ? current() : system()
  if (!componentNames(dir).includes(name)) throw new AppError('componentNotFound', {}, 404)
  const remove = (target: string) =>
    fs.rmSync(path.join(target, componentDir(target, name)), { recursive: true, force: true })
  if (own) {
    if (used(dir).has(name)) throw new AppError('invalidInput', { detail: `a screen uses ${name}` })
    remove(dir)
    normalizeSystem(dir)
  } else changeSystem(remove)
  for (const c of listComments(dir).filter((c) => c.component === name)) deleteComment(dir, c.id)
  return { name, scope: own ? 'project' : 'system' }
}
