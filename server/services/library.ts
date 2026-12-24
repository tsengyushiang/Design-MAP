import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { writeAtomic } from '../lib/files.ts'
import type { Problem } from '../../shared/types.ts'
import { broken, componentProblems, messages, references, templateKeys } from './check.ts'
import { listComments } from './comments.ts'
import {
  addKeys,
  componentFile,
  componentNames,
  insertCopy,
  listComponents,
  parsePage,
  readPart,
  takeElement,
  writeComponent,
  type Parts,
} from './components.ts'
import { readScreen, screenFile, syncScreens } from './screens.ts'
import { allElements, attr } from '../lib/html.ts'
import { changeSystem, current, isOpen, projectDirs, requireSummary } from './workspace.ts'

/** What agents do with components: each change goes to the design system, and every project follows. */
const system = () => config.systemDir

export function getComponent(name: string) {
  const html = readPart(system(), name, 'html')
  if (!html) throw new AppError('componentNotFound', {}, 404)
  const [info] = listComponents(system(), isOpen() ? current() : null).filter((c) => c.name === name)
  return { ...info, html, css: readPart(system(), name, 'css'), js: readPart(system(), name, 'js') }
}

const exists = (name: string) => componentNames(system()).includes(name)

export function createComponent(
  source: string,
  input: Parts & { name: string; screen?: string; elementId?: string; summary?: string },
) {
  const { name, screen, elementId, summary } = input
  // Asked before the screen is touched.
  requireSummary(source, summary)
  componentFile(name, 'html')
  if (exists(name)) throw new AppError('componentExists')
  let { html } = input
  if (screen && elementId) {
    // The element it is made from becomes its first copy.
    const taken = takeElement(readScreen(current(), screen), elementId, name)
    html ??= taken.template
    writeAtomic(screenFile(current(), screen), taken.page)
  }
  if (html === undefined) throw new AppError('invalidInput', { detail: 'html, or screen and elementId' })
  changeSystem(source, summary, (dir) => writeComponent(dir, name, { ...input, html }))
  return { name, warnings: messages(componentProblems(system(), name)) }
}

/** Keys for a component written before there were any, so that the change can follow them. */
function keyFirst(source: string, name: string, summary?: string) {
  const page = readPart(system(), name, 'html')
  const next = parsePage(page, name).variants.reduce(
    (html, v) => html.replace(v.template, () => addKeys(v.template)),
    page,
  )
  if (next !== page)
    changeSystem(source, summary, (dir) => writeAtomic(path.join(dir, componentFile(name, 'html')), next))
}

export function updateComponent(source: string, name: string, parts: Parts, summary?: string) {
  if (!exists(name)) throw new AppError('componentNotFound', {}, 404)
  keyFirst(source, name, summary)
  const keys = templateKeys(system(), name)
  // What comments and steps point at now, to tell which of it the change removes.
  const before = projectDirs()
    .filter((dir) => fs.existsSync(dir))
    .map((dir) => {
      const all = references(dir)
      return { dir, held: all.filter((r) => !broken(dir, [r]).length) }
    })
  changeSystem(source, summary, (dir) => writeComponent(dir, name, parts))

  const kept = templateKeys(system(), name)
  const file = `components/${name}`
  const problems: Problem[] = [
    ...[...keys].filter((k) => !kept.has(k)).map((key) => ({ code: 'removedKey' as const, params: { file, key } })),
    ...componentProblems(system(), name),
    ...before.flatMap(({ dir, held }) =>
      broken(dir, held).map((p) => ({
        ...p,
        params: { ...p.params, what: `${path.basename(dir)}: ${p.params.what}` },
      })),
    ),
    ...listComments(system())
      .filter((c) => c.component === name && c.status !== 'resolved' && c.key && !kept.has(c.key))
      .map((c) => ({ code: 'brokenReference' as const, params: { what: `Comment ${c.id}`, file } })),
  ]
  const copies = isOpen() ? (listComponents(system(), current()).find((c) => c.name === name)?.copies.length ?? 0) : 0
  return { name, updated: copies, warnings: messages(problems) }
}

export function insertComponent(name: string, screen: string, variant?: string, words?: Record<string, string>) {
  if (!exists(name)) throw new AppError('componentNotFound', {}, 404)
  const known = new Set(allElements(readScreen(current(), screen)).flatMap((el) => attr(el, 'data-map-id') ?? []))
  const copy = insertCopy(readScreen(current(), screen), system(), name, variant, words)
  writeAtomic(screenFile(current(), screen), copy.page)
  syncScreens(current(), system())
  // What was added, so that it can be named without reading the page again.
  const elements = allElements(readScreen(current(), screen)).flatMap((el) => {
    const elementId = attr(el, 'data-map-id')
    const key = attr(el, 'data-map-key')
    return elementId && key && !known.has(elementId) ? [{ elementId, key }] : []
  })
  return { name, screen, ...(copy.id && { id: copy.id }), elements }
}
