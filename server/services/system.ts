import fs from 'node:fs'
import path from 'node:path'
import type { FileDiff, SystemItem, SystemVersion } from '../../shared/types.ts'
import { diffLines } from '../lib/diff.ts'
import { listFiles, writeAtomic } from '../lib/files.ts'
import { componentNames, INDEX_FILE, readPart, stampVersions } from './components.ts'
import { commit, listVersions, restore, versionRoot } from './history.ts'
import { migrateProject, migrateSystem } from './migrate.ts'
import { ensureReferences } from './pages.ts'
import { syncScreens, writeIndex } from './screens.ts'
import { readTerminology, parseTerms, TERMINOLOGY_FILE } from './terminology.ts'
import { readTokens } from './tokens.ts'

/**
 * The design system: tokens, terminology, base styles, components and fonts. It is one folder
 * with its own history. Every project holds a copy of it, so that previews and downloads need
 * nothing else.
 */
export const BASE_FILE = 'styles/base.css'
/** The single style sheet of earlier releases. Still recognised in old versions. */
const OLD_STYLES = 'styles/components.css'
const SINGLE = ['styles/tokens.yaml', 'styles/tokens.css', BASE_FILE, OLD_STYLES, TERMINOLOGY_FILE]
const FONT = /^assets\/fonts\//
const COMPONENT = /^components\/(?:([^/]+)\/|([^/]+)\.html$)/

/** Whether a project file is a copy that only the system may write. */
export function isSystemFile(file: string): boolean {
  const name = file.toLowerCase()
  return SINGLE.includes(name) || name.startsWith('components/') || FONT.test(name)
}

const systemFiles = (system: string) => listFiles(system).filter(isSystemFile)

const read = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file) : null)

/**
 * Makes a project's copies equal to the system, and brings the copies of components on its
 * screens up to date.
 */
export function applySystem(system: string, project: string) {
  // What the screens were made from, before it is overwritten.
  const previous = new Map(componentNames(project).map((name) => [name, readPart(project, name, 'html')]))
  const files = systemFiles(system)
  for (const file of files) {
    const next = fs.readFileSync(path.join(system, file))
    if (!read(path.join(project, file))?.equals(next)) writeAtomic(path.join(project, file), next)
  }
  // A component the system does not have cannot stay in a project.
  for (const file of listFiles(project, 'components').filter((f) => !files.includes(f))) {
    fs.rmSync(path.join(project, file))
  }
  syncScreens(project, system, previous)
  writeIndex(project)
}

/** Records the current state of a project, then brings it up to date as a second version. */
export function updateProject(system: string, project: string) {
  commit(project, listVersions(project).length ? 'external' : 'original')
  if (migrateProject(project)) commit(project, 'migrate')
  applySystem(system, project)
  commit(project, 'system')
}

/** Links what each demo page needs and numbers the components that changed. */
export function normalizeSystem(system: string) {
  for (const name of componentNames(system)) {
    const file = path.join(system, `components/${name}/${name}.html`)
    const source = fs.readFileSync(file, 'utf8')
    const next = ensureReferences(source, system, `components/${name}`, name)
    if (next !== source) writeAtomic(file, next)
  }
  stampVersions(system)
}

export function commitSystem(system: string, source: string, message?: string) {
  normalizeSystem(system)
  commit(system, source, message)
}

/** Brings back the files of an earlier state of the system. */
export function restoreSystem(system: string, number: number) {
  restore(system, number)
  migrateSystem(system)
}

/** What differs between two sets of named things. */
function differences(kind: SystemItem['kind'], before: Map<string, string>, after: Map<string, string>): SystemItem[] {
  const names = [...new Set([...before.keys(), ...after.keys()])]
  return names.flatMap((name) => {
    if (before.get(name) === after.get(name)) return []
    const change = !before.has(name) ? 'added' : !after.has(name) ? 'removed' : 'changed'
    return [{ kind, name, change }]
  })
}

/** The things of one saved state, by kind. */
function contents(dir: string | null): Record<SystemItem['kind'], Map<string, string>> {
  const found = {
    token: new Map<string, string>(),
    term: new Map<string, string>(),
    component: new Map<string, string>(),
    font: new Map<string, string>(),
    styles: new Map<string, string>(),
  }
  if (!dir) return found
  for (const { name, value, description } of readTokens(dir)) {
    found.token.set(name.slice(2), JSON.stringify([value, description]))
  }
  for (const term of parseTerms(readTerminology(dir))) found.term.set(term.key, JSON.stringify(term))
  for (const file of listFiles(dir)) {
    const content = () => fs.readFileSync(path.join(dir, file), 'base64')
    const match = file === INDEX_FILE ? null : COMPONENT.exec(file)
    const component = match?.[1] ?? match?.[2]
    if (component) found.component.set(component, `${found.component.get(component) ?? ''}${content()}`)
    else if (FONT.test(file)) found.font.set(path.basename(file), content())
    else if (file === BASE_FILE || file === OLD_STYLES) found.styles.set('', content())
  }
  return found
}

/** What differs between two states of the system. */
export function systemItems(before: string | null, after: string): SystemItem[] {
  const old = contents(before)
  const now = contents(after)
  return (Object.keys(now) as SystemItem['kind'][]).flatMap((kind) => differences(kind, old[kind], now[kind]))
}

/** Saved versions never change, so what they contain is worked out once. */
const itemsCache = new Map<string, SystemItem[]>()

export function systemVersions(system: string): SystemVersion[] {
  const versions = listVersions(system)
  return versions.map(({ number, time, source, hash, message }, i) => {
    const key = `${system}\0${number}\0${hash}`
    let items = itemsCache.get(key)
    if (!items) {
      // The first version is the starting point, not a list of additions.
      items = i ? systemItems(versionRoot(system, versions[i - 1].number), versionRoot(system, number)) : []
      itemsCache.set(key, items)
    }
    return { number, time, source, ...(message && { message }), items }
  })
}

/** The files of the system that people write, so their lines can be compared. */
const isText = (file: string) =>
  [...SINGLE.filter((f) => f !== 'styles/tokens.css')].includes(file) ||
  (file !== INDEX_FILE && /^components\/.+\.(html|css|js)$/.test(file))

/**
 * The changed lines of a version, file by file, compared with the version before. Version 0 is
 * what is not saved yet.
 */
export function systemDiff(system: string, number: number): FileDiff[] {
  const after = number ? versionRoot(system, number) : system
  const earlier = listVersions(system)
    .filter((v) => !number || v.number < number)
    .at(-1)
  if (!earlier) return []
  const before = versionRoot(system, earlier.number)
  const text = (dir: string, file: string) => read(path.join(dir, file))?.toString('utf8') ?? ''
  const files = [...new Set([...listFiles(before), ...listFiles(after)])].filter(isText).sort()
  return files.flatMap((file) => {
    const lines = diffLines(text(before, file), text(after, file))
    return lines.length ? [{ file, lines }] : []
  })
}
