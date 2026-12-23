import fs from 'node:fs'
import path from 'node:path'
import type { State } from '../../shared/types.ts'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { readJson, writeAtomic, writeJson } from '../lib/files.ts'
import { listComments, withHandled } from './comments.ts'
import { listComponents } from './components.ts'
import { commit, versionSummaries } from './history.ts'
import { checkScreens, systemRules } from './compliance.ts'
import { isSeeded, seedSystem } from './seed.ts'
import { applySystem, commitSystem, systemVersions, updateProject } from './system.ts'
import { describeElements, readMap } from './map.ts'
import { assertProject, projectRoot } from './project.ts'
import { ensureIds, hiddenElements, templateNames } from './screens.ts'
import { parseTerms, readTerminology } from './terminology.ts'
import { readTokens, readYaml } from './tokens.ts'
import { listRounds } from './rounds.ts'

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

export const isOpen = () => root !== null

export function current(): string {
  if (!root) throw new AppError('openFirst', {}, 409)
  return root
}

/** Every project folder the server knows of. */
export function projectDirs(): string[] {
  const { dataDir } = config
  const named = dataDir ? listProjects().map((name) => path.join(dataDir, name)) : []
  return root && !named.includes(root) ? [...named, root] : named
}

/**
 * Adds element IDs and records a version if anything changed. Then the copies of the design
 * system are brought up to date, which is a version of its own.
 */
export function sync(source: string) {
  ensureIds(current())
  commit(current(), source)
  if (applySystem(config.systemDir, current())) commit(current(), 'system')
}

/** Puts the design system together the first time, and hands it to every project. */
export function prepareSystem() {
  const system = config.systemDir
  if (isSeeded(system)) return
  const all = projectDirs()
  const first = all.find((dir) => path.basename(dir) === config.seedProject)
  seedSystem(system, first ? [first, ...all.filter((dir) => dir !== first)] : all)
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

/** Changes the design system, records its version and updates every project. */
export function changeSystem(source: string, change: (system: string) => void) {
  // What the request already wrote to the open project is recorded as its own.
  if (root) commit(root, source)
  change(config.systemDir)
  commitSystem(config.systemDir, source)
  publish()
}

export function openProject(next: string) {
  assertProject(next)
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
  return fs.readdirSync(dataDir).filter((n) => fs.existsSync(path.join(dataDir, n, 'screens')))
}

const allowedFile = () => path.join(current(), '.map', 'allowed.json')
const readAllowed = () => readJson<string[]>(allowedFile(), [])

/** Records whether a style variant is accepted as a suggestion to ignore. */
export function setAllowed(signature: string, allowed: boolean) {
  const rest = readAllowed().filter((s) => s !== signature)
  writeJson(allowedFile(), allowed ? [...rest, signature] : rest)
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
    systemComponents: [...systemRules(system).components.keys()],
  }
}

export function getState(): State {
  const base = { dataDir: config.dataDir, projects: listProjects(), path: root, ...systemState() }
  if (!root) {
    const map = { start: '', screens: [], interactions: [] }
    const empty = {
      violations: {},
      hidden: {},
      templates: [],
      comments: [],
      components: [],
      versions: [],
      rounds: [],
      allowed: [],
    }
    return { ...base, name: '', map, ...empty }
  }
  const versions = versionSummaries(root)
  return {
    ...base,
    name: path.basename(root),
    map: describeElements(root, readMap(root)),
    violations: checkScreens(config.systemDir, root),
    hidden: hiddenElements(root),
    templates: templateNames(root),
    comments: withHandled(root, listComments(root), versions),
    components: listComponents(root),
    versions,
    rounds: listRounds(root),
    allowed: readAllowed(),
  }
}
