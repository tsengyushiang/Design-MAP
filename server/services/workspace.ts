import fs from 'node:fs'
import path from 'node:path'
import type { State } from '../../shared/types.ts'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { writeAtomic } from '../lib/files.ts'
import { componentComments, listComments, withHandled } from './comments.ts'
import { listComponents } from './components.ts'
import { commit, versionSummaries } from './history.ts'
import { checkScreen, systemRules } from './compliance.ts'
import { isSeeded, seedSystem } from './seed.ts'
import { migrateProject, migrateSystem } from './migrate.ts'
import { applySystem, commitSystem, normalizeSystem, restoreSystem, systemVersions, updateProject } from './system.ts'
import { addSummary, clearSummaries, pendingChanges } from './pending.ts'
import { describeElements, readMap } from './map.ts'
import { assertProject, isProject, projectRoot } from './project.ts'
import { hiddenElements, screenNames, screenPath, syncScreens, writeIndex } from './screens.ts'
import { parseTerms, readTerminology } from './terminology.ts'
import { readTokens, readYaml } from './tokens.ts'
import { listRounds } from './rounds.ts'
import { listPrompts, readBrief } from './prompts.ts'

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
    // What happened while the project was not being watched is recorded first.
    if (dir && dir !== root) {
      commit(dir, 'original')
      sync('external')
    }
    return run()
  } finally {
    named = undefined
  }
}

/** Every project folder the server knows of. */
export function projectDirs(): string[] {
  const { dataDir } = config
  const listed = dataDir ? listProjects().map((name) => path.join(dataDir, name)) : []
  return root && !listed.includes(root) ? [...listed, root] : listed
}

/**
 * Adds element IDs and links, and records a version if anything changed. Then the copies of the
 * design system are brought up to date, which is a version of its own.
 */
export function sync(source: string) {
  const project = current()
  if (migrateProject(project)) commit(project, 'migrate')
  syncScreens(project, config.systemDir)
  writeIndex(project)
  commit(project, source)
  applySystem(config.systemDir, project)
  commit(project, 'system')
}

/**
 * Puts the design system together the first time, or brings one of an earlier release up to
 * date, and hands it to every project.
 */
export function prepareSystem() {
  const system = config.systemDir
  if (isSeeded(system)) {
    if (migrateSystem(system)) commitSystem(system, 'migrate')
  } else {
    const all = projectDirs()
    const first = all.find((dir) => path.basename(dir) === config.seedProject)
    seedSystem(system, first ? [first, ...all.filter((dir) => dir !== first)] : all)
  }
  publish()
}

function publish() {
  for (const project of projectDirs()) {
    try {
      updateProject(config.systemDir, project)
    } catch (error) {
      console.error(`Design system not copied to ${project}:`, error)
    }
  }
}

/** Agents say what they changed, for the person who saves it as a version. */
export function requireSummary(source: string, summary?: string) {
  if (source === 'mcp' && !summary?.trim()) throw new AppError('summaryNeeded')
}

/** Changes the design system and updates every project. It becomes a version when a person saves it. */
export function changeSystem(source: string, summary: string | undefined, change: (system: string) => void) {
  requireSummary(source, summary)
  // What the request already wrote to the open project is recorded as its own.
  const dir = active()
  if (dir) commit(dir, source)
  change(config.systemDir)
  normalizeSystem(config.systemDir)
  addSummary(config.systemDir, summary)
  publish()
}

export function saveSystemVersion(message: string) {
  if (!message.trim()) throw new AppError('messageNeeded')
  const pending = pendingChanges(config.systemDir)
  if (!pending) return
  commitSystem(config.systemDir, pending.summaries.length ? 'mcp' : 'app', message.trim())
  clearSummaries(config.systemDir)
}

/** Goes back to the last saved version. */
export function discardSystemChanges() {
  const latest = systemVersions(config.systemDir).at(-1)
  if (!latest) return
  restoreSystem(config.systemDir, latest.number)
  clearSummaries(config.systemDir)
  publish()
}

/** An earlier version comes back as a change to be saved. Unsaved changes are not written over. */
export function restoreSystemVersion(source: string, number: number, summary?: string) {
  if (pendingChanges(config.systemDir)) throw new AppError('saveFirst', {}, 409)
  changeSystem(source, summary, (system) => restoreSystem(system, number))
}

export function openProject(next: string) {
  assertProject(next)
  // A project an agent makes or names does not take over what the app shows, unless nothing is shown.
  if (named !== undefined) {
    named = next
    commit(next, 'original')
    sync('map')
    if (root) return
  }
  watcher?.close()
  root = next
  commit(root, 'original')
  sync('map')
  watcher = fs.watch(root, { recursive: true }, (_event, file) => {
    if (String(file).startsWith('.map')) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      try {
        sync('external')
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

function orEmptyText(read: () => string): string {
  try {
    return read()
  } catch {
    return ''
  }
}

/** The design system is there whether or not a project is open. */
function systemState() {
  const system = config.systemDir
  return {
    tokens: orEmpty(() => readTokens(system)),
    tokensYaml: orEmptyText(() => readYaml(system)),
    terms: orEmpty(() => parseTerms(readTerminology(system))),
    terminologyYaml: readTerminology(system),
    systemVersions: systemVersions(system),
    systemPending: pendingChanges(system),
    components: orEmpty(() => listComponents(system, root)),
    componentComments: componentComments(system),
  }
}

/** Screen name to what on it goes against the design system. */
function violations(project: string) {
  const rules = systemRules(config.systemDir)
  return Object.fromEntries(
    screenNames(project).flatMap((name) => {
      const problems = orEmpty(() => checkScreen(fs.readFileSync(path.join(project, screenPath(name)), 'utf8'), rules))
      return problems.length ? [[name, problems]] : []
    }),
  )
}

export function getState(): State {
  const base = { dataDir: config.dataDir, projects: listProjects(), path: root, ...systemState() }
  if (!root) {
    const map = { start: '', screens: [], interactions: [] }
    const empty = { violations: {}, hidden: {}, comments: [], versions: [], rounds: [], brief: '', prompts: [] }
    return { ...base, name: '', map, ...empty }
  }
  const versions = versionSummaries(root)
  return {
    ...base,
    name: path.basename(root),
    map: describeElements(root, readMap(root)),
    violations: violations(root),
    hidden: hiddenElements(root),
    comments: withHandled(root, listComments(root), versions),
    versions,
    rounds: listRounds(root),
    brief: readBrief(root),
    prompts: listPrompts(root).slice(-100),
  }
}
