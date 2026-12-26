import fs from 'node:fs'
import path from 'node:path'
import type { State } from '../../shared/types.ts'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { componentComments, listComments, withImplemented } from './comments.ts'
import { listComponents } from './components.ts'
import { dropHistory, pageRevisions, revisionOf, snapshot } from './snapshot.ts'
import { screensInSpec, specFiles } from './spec.ts'
import { avoidedWords } from './check.ts'
import { checkScreen, systemRules } from './compliance.ts'
import { isSeeded, seedSystem } from './seed.ts'
import { migrateProject, migrateSystem } from './migrate.ts'
import { refreshReadme } from './readme.ts'
import { adoptProject, normalizeSystem, ownComponents, unsynced, updateProject } from './system.ts'
import { describeElements, readMap } from './map.ts'
import { assertProject, isProject } from './project.ts'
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

const listeners = new Set<() => void>()

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const notify = () => listeners.forEach((listener) => listener())

/**
 * The project of the request or call being run. Every one names its own, so that nothing one person
 * or agent looks at moves what another sees or changes. Calls run one at a time.
 */
let named: string | null = null

export const isOpen = () => named !== null

export function current(): string {
  if (!named) throw new AppError('openFirst', {}, 409)
  return named
}

/** Runs on one project; null for none, or for one that is not there yet. */
export function inProject<T>(dir: string | null, run: () => T): T {
  const before = named
  named = dir
  try {
    return run()
  } finally {
    named = before
  }
}

const known = (name: string) => (listProjects().includes(name) ? path.join(config.dataDir, name) : null)

/** Runs a request of the app on the project its address names. */
export const viewing = <T>(name: string, run: () => T): T => inProject(known(name), run)

/** The folder of the project an address names, for reading its files. */
export const folderOf = (name: string) => known(name) ?? current()

/** What a request that names no project is shown. */
export const firstProject = () => listProjects()[0] ?? ''

/** Every project folder the server knows of. */
export const projectDirs = () => listProjects().map((name) => path.join(config.dataDir, name))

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
      inProject(project, sync)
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

/** Makes a project the call has created or filled the one it goes on with. */
export function enterProject(dir: string) {
  assertProject(dir)
  named = dir
  sync()
}

/** Removes a project with its history. */
export function deleteProject(name: string) {
  // Only a name the server itself lists, so nothing outside the data folder can be removed.
  const dir = known(name)
  if (!dir) throw new AppError('notFound', {}, 404)
  fs.rmSync(dir, { recursive: true, force: true })
  if (named === dir) named = null
}

export function listProjects(): string[] {
  const { dataDir } = config
  if (!fs.existsSync(dataDir)) return []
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
  const root = named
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
  const root = named
  const base = { projects: listProjects(), path: root, ...systemState() }
  if (!root) {
    const map = { start: '', screens: [], interactions: [] }
    const none = { projectComponents: [], projectComponentComments: [] }
    const empty = {
      violations: {},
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
  return {
    ...base,
    name: path.basename(root),
    map,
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
    ...screensInSpec(root),
    renames: renamesIn(records),
    prompts: withFailures(root, records)
      .slice(-100)
      .map((record, i, all) => (i < all.length - RECENT ? { ...record, calls: [] } : record)),
    failedAt: lastFailure(root)?.time ?? '',
    failure: lastFailure(root) ?? null,
  }
}
