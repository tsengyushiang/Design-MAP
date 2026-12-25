import fs from 'node:fs'
import path from 'node:path'
import type { SystemItem } from '../../shared/types.ts'
import { listFiles, writeAtomic } from '../lib/files.ts'
import {
  componentDir,
  componentFile,
  componentNames,
  digestOf,
  INDEX_FILE,
  OWN_DIR,
  readPart,
  stampVersions,
} from './components.ts'
import { refreshReadme } from './readme.ts'
import { dropHistory } from './snapshot.ts'
import { migrateProject } from './migrate.ts'
import { componentsOn, demoDocument, demoNeeds, ensureReferences, isWholePage, linkable } from './pages.ts'
import { languageOf, screenNames, screenPath, syncScreens, writeIndex } from './screens.ts'
import { readTerminology, parseTerms, TERMINOLOGY_FILE } from './terminology.ts'
import { CSS_FILE, readBaseTokens, writeCss } from './tokens.ts'

/**
 * The design system: tokens, terminology, base styles, components and fonts. It is one folder. A project is given a copy when it is created and keeps it until it is
 * synced: what it is built and checked against is that copy. Components a project adds to it are
 * its own.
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

/** A project has been given its copy once it has the list of component versions. */
const hasCopy = (project: string) => fs.existsSync(path.join(project, INDEX_FILE))
/** The components the project made itself. */
export const ownComponents = (project: string) =>
  componentNames(project).filter((name) => componentDir(project, name).startsWith(`${OWN_DIR}/`))

/** Makes a component of the project's copy one of its own. */
function keep(project: string, name: string) {
  fs.mkdirSync(path.join(project, OWN_DIR), { recursive: true })
  fs.renameSync(path.join(project, 'components', name), path.join(project, OWN_DIR, name))
}

/** The components the screens of a project use. */
export const used = (project: string) => {
  const files = linkable(project)
  return new Set(
    screenNames(project).flatMap((screen) =>
      componentsOn(fs.readFileSync(path.join(project, screenPath(screen)), 'utf8'), files).map((c) => c.name),
    ),
  )
}

const componentOf = (file: string) => {
  const match = file === INDEX_FILE ? null : COMPONENT.exec(file)
  return match?.[1] ?? match?.[2]
}

/**
 * Gives a project the system as it is now and brings the copies of components on its screens up
 * to date. A component of the project's own stays, also when the system has one of the same
 * name by now; those names are returned. One the system no longer has becomes the project's own
 * while a screen uses it, so that no page breaks.
 */
export function applySystem(system: string, project: string): string[] {
  // What the screens were made from, before it is overwritten.
  const previous = new Map(componentNames(project).map((name) => [name, readPart(project, name, 'html')]))
  if (hasCopy(project)) {
    const still = new Set(componentNames(system))
    const own = new Set(ownComponents(project))
    for (const name of used(project)) if (!still.has(name) && !own.has(name)) keep(project, name)
  }
  const own = new Set(ownComponents(project))
  // The project numbers its components itself.
  const files = systemFiles(system).filter((f) => f !== INDEX_FILE && !own.has(componentOf(f) ?? ''))
  // The tokens style sheet of a project also holds its own values: made anew from the copy.
  for (const file of files.filter((f) => f !== CSS_FILE)) {
    const next = fs.readFileSync(path.join(system, file))
    if (!read(path.join(project, file))?.equals(next)) writeAtomic(path.join(project, file), next)
  }
  // What the system no longer has goes from the project too.
  for (const file of listFiles(project, 'components')) {
    if (file === INDEX_FILE || files.includes(file)) continue
    fs.rmSync(path.join(project, file))
    const folder = path.join(project, path.dirname(file))
    if (path.basename(folder) !== 'components' && !fs.readdirSync(folder).length) fs.rmdirSync(folder)
  }
  writeCss(project)
  normalizeSystem(project)
  syncScreens(project, project, previous)
  writeIndex(project)
  return componentNames(system).filter((name) => own.has(name))
}

/**
 * Gives a copy to a project of an earlier release, which followed the system all along. Returns
 * whether it did.
 */
export function adoptProject(system: string, project: string): boolean {
  if (hasCopy(project)) return false
  applySystem(system, project)
  return true
}

/** Brings a project of an earlier release up to date. */
export function updateProject(system: string, project: string) {
  dropHistory(project)
  migrateProject(project)
  adoptProject(system, project)
  refreshReadme(project)
}

/**
 * Links what each demo page needs and numbers the components that changed. One written as its
 * sections alone is made a whole page first; its number stays, as its copies are as they were.
 * `more` names files to link to a demo page by the name of its component.
 */
export function normalizeSystem(system: string, more: Record<string, string[]> = {}) {
  const files = linkable(system)
  const lang = languageOf(
    system,
    screenNames(system).map((id) => ({ id })),
  )
  const completed = new Map<string, string>()
  for (const name of componentNames(system)) {
    const file = path.join(system, componentFile(system, name, 'html'))
    const source = fs.readFileSync(file, 'utf8')
    let page = source
    let also = more[name] ?? []
    if (!isWholePage(source)) {
      completed.set(name, digestOf(system, name))
      page = demoDocument(source, name, lang)
      also = [...also, ...demoNeeds(page, system, files)]
    }
    const next = ensureReferences(page, files, componentDir(system, name), name, also)
    if (next !== source) writeAtomic(file, next)
  }
  stampVersions(system, completed)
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

type Contents = Record<SystemItem['kind'], Map<string, string>>

/** The things of the system or of a project's copy, by kind. */
export function contents(dir: string): Contents {
  const found = {
    token: new Map<string, string>(),
    term: new Map<string, string>(),
    component: new Map<string, string>(),
    font: new Map<string, string>(),
    styles: new Map<string, string>(),
  }
  for (const { name, value, description } of readBaseTokens(dir)) {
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

/** What differs between two states of the system, each as `contents` read it. */
export function systemItems(old: Contents, now: Contents): SystemItem[] {
  return (Object.keys(now) as SystemItem['kind'][]).flatMap((kind) => {
    const items = differences(kind, old[kind], now[kind])
    if (kind !== 'term') return items
    // People know a term by its word, not by its key.
    return items.map((item) => ({
      ...item,
      words: (JSON.parse((now.term.get(item.name) ?? old.term.get(item.name))!) as { words: Record<string, string> })
        .words,
    }))
  })
}

/** What a sync would bring to a project. */
export function unsynced(system: string, project: string): SystemItem[] {
  // A sync leaves what the project made under the same name, and the fonts the system dropped.
  const own = new Set(ownComponents(project))
  return systemItems(contents(project), contents(system)).filter(
    ({ kind, name, change }) => !(kind === 'component' && own.has(name)) && !(kind === 'font' && change === 'removed'),
  )
}
