import fs from 'node:fs'
import path from 'node:path'
import type { FileDiff, SystemItem, SystemVersion } from '../../shared/types.ts'
import { diffLines } from '../lib/diff.ts'
import { listFiles, readJson, writeAtomic, writeJson } from '../lib/files.ts'
import { commit, listVersions, restore, versionRoot } from './history.ts'
import { readTerminology, parseTerms, TERMINOLOGY_FILE } from './terminology.ts'
import { readTokens } from './tokens.ts'

/**
 * The design system: tokens, terminology, component styles, shared components and fonts.
 * It is one folder with its own history. Every project holds a copy of it, so that
 * previews and downloads need nothing else.
 */
export const STYLES_FILE = 'styles/components.css'
const SINGLE = ['styles/tokens.yaml', 'styles/tokens.css', STYLES_FILE, TERMINOLOGY_FILE]
const COMPONENT = /^components\/([^/]+)\.html$/
const FONT = /^assets\/fonts\//

/** Whether a project file is a copy that only the system may write. */
export function isSystemFile(file: string): boolean {
  const name = file.toLowerCase()
  return SINGLE.includes(name) || name.startsWith('components/') || FONT.test(name)
}

const systemFiles = (system: string) => listFiles(system).filter(isSystemFile)

const read = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file) : null)

/** Remembers what a project's copies were made from, so that they count as outdated, not edited. */
function keepBases(project: string, outdated: [name: string, source: string][]) {
  const file = path.join(project, 'components', 'components.json')
  const index = readJson<Record<string, { base: string }>>(file, {})
  const missing = outdated.filter(([name]) => !index[name])
  if (!missing.length) return
  writeJson(file, { ...index, ...Object.fromEntries(missing.map(([name, base]) => [name, { base }])) })
}

/** Makes a project's copies equal to the system. Returns whether anything changed. */
export function applySystem(system: string, project: string): boolean {
  const files = systemFiles(system)
  const changed = files.filter((file) => {
    const copy = read(path.join(project, file))
    return !copy || !copy.equals(fs.readFileSync(path.join(system, file)))
  })
  const outdated = changed.flatMap((file): [string, string][] => {
    const name = COMPONENT.exec(file)?.[1]
    const copy = read(path.join(project, file))
    return name && copy ? [[name, copy.toString('utf8')]] : []
  })
  keepBases(project, outdated)
  for (const file of changed) writeAtomic(path.join(project, file), fs.readFileSync(path.join(system, file)))
  // A component the system does not have cannot stay in a project.
  const extra = listFiles(project, 'components').filter((f) => COMPONENT.test(f) && !files.includes(f))
  for (const file of extra) fs.rmSync(path.join(project, file))
  return changed.length + extra.length > 0
}

/** Records the current state of a project, then brings its copies up to date as a second version. */
export function updateProject(system: string, project: string) {
  commit(project, listVersions(project).length ? 'external' : 'original')
  if (applySystem(system, project)) commit(project, 'system')
}

export const commitSystem = (system: string, source: string) => void commit(system, source)

/** Brings back an earlier state of the system, as a new version. */
export function restoreSystem(system: string, number: number) {
  restore(system, number)
  commit(system, 'restore')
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
    const component = COMPONENT.exec(file)?.[1]
    if (component) found.component.set(component, content())
    else if (FONT.test(file)) found.font.set(path.basename(file), content())
    else if (file === STYLES_FILE) found.styles.set('', content())
  }
  return found
}

/** Saved versions never change, so what they contain is worked out once. */
const itemsCache = new Map<string, SystemItem[]>()

export function systemVersions(system: string): SystemVersion[] {
  const versions = listVersions(system)
  return versions.map(({ number, time, source, hash }, i) => {
    const key = `${system}\0${number}\0${hash}`
    let items = itemsCache.get(key)
    if (!items) {
      const before = contents(i ? versionRoot(system, versions[i - 1].number) : null)
      const after = contents(versionRoot(system, number))
      // The first version is the starting point, not a list of additions.
      items = i
        ? (Object.keys(after) as SystemItem['kind'][]).flatMap((kind) => differences(kind, before[kind], after[kind]))
        : []
      itemsCache.set(key, items)
    }
    return { number, time, source, items }
  })
}

/** The files of the system that people write, so their lines can be compared. */
const isText = (file: string) =>
  ['styles/tokens.yaml', TERMINOLOGY_FILE, STYLES_FILE].includes(file) || COMPONENT.test(file)

/** The changed lines of a version, file by file, compared with the version before. */
export function systemDiff(system: string, number: number): FileDiff[] {
  const after = versionRoot(system, number)
  const earlier = listVersions(system)
    .filter((v) => v.number < number)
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
