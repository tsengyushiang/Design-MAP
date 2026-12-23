import fs from 'node:fs'
import path from 'node:path'
import { AppError } from '../lib/errors.ts'
import { listFiles, resolveInside, writeAtomic } from '../lib/files.ts'
import { addIds, applyEdits, attr, bodyElements, setAttribute } from '../lib/html.ts'
import { readMap, setKind, writeMap } from './map.ts'
import { builtInTemplates, page } from './templates.ts'

export const screenNames = (root: string): string[] =>
  listFiles(root, 'screens')
    .filter((f) => /^screens\/[^/]+\.html$/.test(f))
    .map((f) => f.slice(8, -5))

/** Adds missing element IDs to every screen. IDs are unique in the project. */
export function ensureIds(root: string) {
  const seen = new Set<string>()
  for (const name of screenNames(root)) {
    const file = path.join(root, 'screens', `${name}.html`)
    const source = fs.readFileSync(file, 'utf8')
    const next = addIds(source, seen)
    if (next !== source) writeAtomic(file, next)
  }
}

function checkName(name: string): string {
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,60}$/u.test(name)) {
    throw new AppError('badName')
  }
  return name
}

export const screenFile = (root: string, name: string) => resolveInside(root, `screens/${checkName(name)}.html`)

function existing(file: string): string {
  if (!fs.existsSync(file)) throw new AppError('screenNotFound', {}, 404)
  return file
}

function vacant(file: string): string {
  if (fs.existsSync(file)) throw new AppError('nameUsed')
  return file
}

const withoutIds = (source: string) => source.replace(/\s+data-map-(?:id|rev)="[^"]*"/g, '')

/** Screen name to the data-map-ids that start hidden. */
export function hiddenElements(root: string): Record<string, string[]> {
  return Object.fromEntries(
    screenNames(root).map((name) => {
      const source = fs.readFileSync(path.join(root, 'screens', `${name}.html`), 'utf8')
      const hidden = bodyElements(source).filter((e) => attr(e, 'hidden') !== undefined)
      return [name, hidden.flatMap((e) => attr(e, 'data-map-id') ?? [])]
    }),
  )
}

/** Sets whether a block is hidden until an interaction shows it. Plain HTML: the hidden attribute. */
export function setHidden(root: string, screen: string, elementId: string, hidden: boolean) {
  const file = existing(screenFile(root, screen))
  const source = fs.readFileSync(file, 'utf8')
  const element = bodyElements(source).find((e) => attr(e, 'data-map-id') === elementId)
  if (!element) throw new AppError('elementNotOnScreen', {}, 404)
  if (element.tagName === 'body') throw new AppError('bodyNotHidden')
  const present = element.sourceCodeLocation!.attrs?.hidden
  if (hidden === !!present) return
  const edit = present
    ? // The space before the attribute goes with it.
      { start: present.startOffset - 1, end: present.endOffset, text: '' }
    : setAttribute(source, element, 'hidden', '')
  writeAtomic(file, applyEdits(source, [edit]))
}

export const templateNames = (root: string) => [
  ...Object.keys(builtInTemplates),
  ...listFiles(root, 'templates').map((f) => f.slice(10, -5)),
]

export function createScreen(root: string, name: string, kind = 'page', template = 'blank') {
  const file = vacant(screenFile(root, name))
  const custom = resolveInside(root, `templates/${checkName(template)}.html`)
  if (fs.existsSync(custom)) writeAtomic(file, fs.readFileSync(custom, 'utf8'))
  else if (Object.hasOwn(builtInTemplates, template)) writeAtomic(file, page(name, builtInTemplates[template]))
  else throw new AppError('templateNotFound', {}, 404)
  setKind(root, name, kind)
}

export function saveTemplate(root: string, screen: string, name: string) {
  if (Object.hasOwn(builtInTemplates, name)) throw new AppError('nameUsed')
  const source = fs.readFileSync(existing(screenFile(root, screen)), 'utf8')
  writeAtomic(vacant(resolveInside(root, `templates/${checkName(name)}.html`)), withoutIds(source))
}

export function duplicateScreen(root: string, name: string, to: string) {
  const source = fs.readFileSync(existing(screenFile(root, name)), 'utf8')
  // The copy gets its own IDs, so comments stay with the original.
  writeAtomic(vacant(screenFile(root, to)), withoutIds(source))
  setKind(root, to, readMap(root).screens.find((s) => s.id === name)?.kind)
}

export function renameScreen(root: string, name: string, to: string) {
  const map = readMap(root)
  fs.renameSync(existing(screenFile(root, name)), vacant(screenFile(root, to)))
  if (map.start === name) map.start = to
  for (const screen of map.screens) {
    if (screen.id === name) Object.assign(screen, { id: to, file: `screens/${to}.html` })
  }
  for (const link of map.interactions) {
    if (link.from === name) link.from = to
    if (link.to === name) link.to = to
  }
  writeMap(root, map)
}

export function deleteScreen(root: string, name: string) {
  if (screenNames(root).length === 1) throw new AppError('lastScreen')
  const map = readMap(root)
  fs.rmSync(existing(screenFile(root, name)))
  map.screens = map.screens.filter((s) => s.id !== name)
  map.interactions = map.interactions.filter((i) => i.from !== name && i.to !== name)
  if (map.start === name) map.start = screenNames(root)[0]
  writeMap(root, map)
}
