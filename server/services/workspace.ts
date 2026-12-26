import fs from 'node:fs'
import path from 'node:path'
import type { State } from '../../shared/types.ts'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { writeAtomic } from '../lib/files.ts'
import { componentComments, listComments, withImplemented } from './comments.ts'
import { listComponents } from './components.ts'
import { readBefore } from './before.ts'
import { layoutProblems, madeOf, notCovered } from './layoutResults.ts'
import { dropHistory, pageRevisions, revisionOf, snapshot } from './snapshot.ts'
import { screensInSpec, specFiles } from './spec.ts'
import { avoidedWords } from './check.ts'
import { checkScreen, systemRules } from './compliance.ts'
import { isSeeded, seedSystem } from './seed.ts'
import { migrateProject, migrateSystem } from './migrate.ts'
import { refreshReadme } from './readme.ts'
import { adoptProject, normalizeSystem, ownComponents, unsynced, updateProject } from './system.ts'
import { describeElements, readMap } from './map.ts'
import { assertProject, isProject, projectRoot } from './project.ts'
import { screenNames, screenPath, syncScreens, writeIndex } from './screens.ts'
import { parseTerms, readTerminology } from './terminology.ts'
import { readTokens } from './tokens.ts'
import {
  lastChanged,
  lastFailure,
  lastSystemFailure,
  listPrompts,
  renamesIn,
  systemRecords,
  withFailures,
} from './prompts.ts'

/** The project that is open. One at a time, shared by the app and agents. */
let root: string | null = null
let watcher: fs.FSWatcher | null = null
let timer: NodeJS.Timeout | undefined
const listeners = new Set<() => void>()

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const notify = () => listeners.forEach((listener) => listener())

/**
 * An agent names the project of every call, so that what the app happens to show never decides
 * what it changes. Undefined outside such a call.
 */
let named: string | null | undefined

const active = () => (named === undefined ? root : named)

export const isOpen = () => active() !== null

export function current(): string {
  const dir = active()
  if (!dir) throw new AppError('openFirst', {}, 409)
  return dir
}

/** Runs one call of an agent on the project it named; null when that is not there yet. */
export function inProject<T>(dir: string | null, run: () => T): T {
  named = dir
  try {
    // What happened while the project was not being watched is taken in first.
    if (dir && dir !== root) sync()
    return run()
  } finally {
    named = undefined
  }
}

/**
 * Runs a request of the app on the project its address names, so that what one person looks at
 * does not move what another sees. A name that is not there leaves no project open.
 */
export function viewing<T>(name: string, run: () => T): T {
  const known = listProjects().includes(name)
  return inProject(known ? path.join(config.dataDir!, name) : null, run)
}

/** Every project folder the server knows of. */
export function projectDirs(): string[] {
  const { dataDir } = config
  const listed = dataDir ? listProjects().map((name) => path.join(dataDir, name)) : []
  return root && !listed.includes(root) ? [...listed, root] : listed
}

/** Adds element IDs and links, and gives a project of an earlier release its copy. */
export function sync() {
  const project = current()
  migrateProject(project)
  normalizeSystem(project)
  syncScreens(project, project)
  writeIndex(project)
  adoptProject(config.systemDir, project)
  refreshReadme(project)
}

/**
 * Puts the design system together the first time, or brings one of an earlier release up to
 * date. Projects of earlier releases are given their copy.
 */
export function prepareSystem() {
  const system = config.systemDir
  if (isSeeded(system)) {
    if (migrateSystem(system)) normalizeSystem(system)
  } else {
    const all = projectDirs()
    const first = all.find((dir) => path.basename(dir) === config.seedProject)
    seedSystem(system, first ? [first, ...all.filter((dir) => dir !== first)] : all)
  }
  dropHistory(system)
  for (const project of projectDirs()) {
    try {
      updateProject(system, project)
    } catch (error) {
      console.error(`Design system not copied to ${project}:`, error)
    }
  }
}

/** Changes the design system. Projects take the change over when they are synced. */
export function changeSystem(change: (system: string) => void) {
  change(config.systemDir)
  normalizeSystem(config.systemDir)
}

export function openProject(next: string) {
  assertProject(next)
  // A project an agent makes or names does not take over what the app shows, unless nothing is shown.
  if (named !== undefined) {
    named = next
    sync()
    if (root) return
  }
  watcher?.close()
  root = next
  sync()
  watcher = fs.watch(root, { recursive: true }, (_event, file) => {
    if (String(file).startsWith('.map')) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      try {
        // Removed from outside: writing its index again would bring back an empty folder.
        if (root && isProject(root)) sync()
        notify()
      } catch (error) {
        console.error('Sync failed:', error)
      }
    }, 300)
  })
  watcher.on('error', (error) => console.error('Watch failed:', error))
  if (config.dataDir) writeAtomic(path.join(config.dataDir, '.current'), path.basename(root))
}

/** Removes a project with its history. If it was open, another one is opened. */
export function deleteProject(name: string) {
  const { dataDir } = config
  // Only a name the server itself lists, so nothing outside the data folder can be removed.
  if (!dataDir || !listProjects().includes(name)) throw new AppError('notFound', {}, 404)
  const dir = path.join(dataDir, name)
  const wasOpen = root === dir
  if (wasOpen) {
    watcher?.close()
    clearTimeout(timer)
    root = null
    fs.rmSync(path.join(dataDir, '.current'), { force: true })
  }
  fs.rmSync(dir, { recursive: true, force: true })
  if (named === dir) named = null
  const next = listProjects()[0]
  if (wasOpen && next) openProject(path.join(dataDir, next))
}

/** Opens the project that was open before a restart. */
export function openLast() {
  if (!config.dataDir) return
  const marker = path.join(config.dataDir, '.current')
  if (!fs.existsSync(marker)) return
  try {
    openProject(projectRoot(config.dataDir, fs.readFileSync(marker, 'utf8')))
  } catch (error) {
    console.error('Could not reopen the last project:', error)
  }
}

export function listProjects(): string[] {
  const { dataDir } = config
  if (!dataDir || !fs.existsSync(dataDir)) return []
  return fs.readdirSync(dataDir).filter((n) => !n.startsWith('.') && isProject(path.join(dataDir, n)))
}

/** A file broken by an outside edit must not take the whole app down. */
function orEmpty<T>(read: () => T[]): T[] {
  try {
    return read()
  } catch {
    return []
  }
}

/** Records the state holds with their calls. */
const RECENT = 10

/** The design system is there whether or not a project is open. */
function systemState() {
  const root = active()
  const system = config.systemDir
  return {
    tokens: orEmpty(() => readTokens(system)),
    terms: orEmpty(() => parseTerms(readTerminology(system))),
    systemRevision: revisionOf(system),
    components: orEmpty(() => listComponents(system, root)),
    componentComments: componentComments(system),
    systemPrompts: orEmpty(() => systemRecords([config.systemDir, ...projectDirs()]).slice(-30)),
    systemFailure: lastSystemFailure([config.systemDir, ...projectDirs()]) ?? null,
  }
}

/** Screen name to what on it goes against the design system. */
function violations(project: string) {
  const rules = systemRules(project)
  return Object.fromEntries(
    screenNames(project).flatMap((name) => {
      const problems = orEmpty(() => checkScreen(fs.readFileSync(path.join(project, screenPath(name)), 'utf8'), rules))
      return problems.length ? [[name, problems]] : []
    }),
  )
}

export function getState(): State {
  const root = active()
  const base = { dataDir: config.dataDir, projects: listProjects(), path: root, ...systemState() }
  if (!root) {
    const map = { start: '', screens: [], interactions: [] }
    const none = { projectComponents: [], projectComponentComments: [] }
    const empty = {
      violations: {},
      layout: {},
      uncovered: {},
      comments: [],
      revision: '',
      pageRevisions: {},
      spec: [],
      prompts: [],
      changed: {},
      specOf: {},
      planned: [],
      renames: [],
      behind: [],
      avoided: [],
      failedAt: '',
      failure: null,
      ...none,
    }
    return { ...base, name: '', map, ...empty }
  }
  const files = snapshot(root)
  const spec = specFiles(root)
  const records = listPrompts(root)
  const pages = [...screenNames(root).map(screenPath), ...spec.map((s) => s.file)]
  const map = describeElements(root, readMap(root))
  const revisions = pageRevisions(files, pages)
  const made = madeOf(screenNames(root), map.states, revisions)
  return {
    ...base,
    name: path.basename(root),
    map,
    layout: layoutProblems(root, made),
    uncovered: notCovered(root, made),
    violations: violations(root),
    comments: withImplemented(
      root,
      listComments(root).filter((c) => !c.component),
    ),
    // Everything the project has: what it made and its copy of the design system's.
    projectComponents: orEmpty(() => {
      const own = new Set(ownComponents(root!))
      return listComponents(root!, root).map((c) => ({ ...c, from: own.has(c.name) ? 'project' : 'system' }) as const)
    }),
    projectComponentComments: componentComments(root),
    revision: revisionOf(root, files),
    behind: orEmpty(() => unsynced(config.systemDir, root!)),
    avoided: orEmpty(() => avoidedWords(root!)),
    pageRevisions: revisions,
    spec,
    // The calls are most of it, and only those of the latest are looked at: the history asks for all.
    changed: lastChanged(records),
    lastChange: readBefore(root),
    ...screensInSpec(root),
    renames: renamesIn(records),
    prompts: withFailures(root, records)
      .slice(-100)
      .map((record, i, all) => (i < all.length - RECENT ? { ...record, calls: [] } : record)),
    failedAt: lastFailure(root)?.time ?? '',
    failure: lastFailure(root) ?? null,
  }
}
