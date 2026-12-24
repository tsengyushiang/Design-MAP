import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { resolveInside, writeAtomic } from '../lib/files.ts'
import { carryIds } from '../lib/html.ts'
import type { Problem } from '../../shared/types.ts'
import { broken, checkProject, fileProblems, messages, references, removedKeys } from './check.ts'
import { componentNames, writeComponent } from './components.ts'
import { assertFollowsSystem } from './compliance.ts'
import { deleteScreenComments } from './comments.ts'
import { locate, parseMap, readMap, stepProblems, writeMap } from './map.ts'
import { createProject, isProject, projectRoot } from './project.ts'
import { deleteScreen, screenNames, syncScreens, writeIndex } from './screens.ts'
import { applySystem, BASE_FILE, isSystemFile } from './system.ts'
import { addFont } from './tokens.ts'
import { changeSystem, current, openProject } from './workspace.ts'

/** The files of a project as agents read and write them. */
const TEXT_FILE = /\.(html|css|js|json|md|svg|yaml)$/i
const IMAGE = /\.(png|jpe?g|gif|webp|svg|ico|avif)$/i
const FONT = /\.(woff2?|ttf|otf)$/i

/** The path as it really is, however it was spelled. */
function place(root: string, file: string) {
  const target = resolveInside(root, file)
  return { target, relative: path.relative(root, target).replaceAll('\\', '/') }
}

const readIfThere = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')

/** The references that hold now, to tell afterwards which of them a write broke. */
function holding(root: string) {
  const all = references(root)
  const lost = new Set(broken(root, all).map((p) => JSON.stringify(p)))
  return all.filter((r) => broken(root, [r]).every((p) => !lost.has(JSON.stringify(p))))
}

export function updateFile(source: string, file: string, content: string, summary?: string) {
  const root = current()
  const { target, relative } = place(root, file)
  // Base styles are part of the design system, which has no tool of their own.
  if (relative === BASE_FILE) {
    changeSystem(source, summary, (system) => writeAtomic(path.join(system, BASE_FILE), content))
    return { warnings: [] }
  }
  if (isSystemFile(relative)) throw new AppError('systemFile', { file })
  if (!TEXT_FILE.test(relative)) throw new AppError('textFileOnly')
  const isPage = /\.html$/i.test(relative)
  if (isPage) assertFollowsSystem(config.systemDir, content)
  const before = readIfThere(target)
  const refs = holding(root)
  writeAtomic(target, isPage && before ? carryIds(before, content) : content)
  syncScreens(root, config.systemDir)
  writeIndex(root)
  const problems: Problem[] = [
    ...removedKeys(relative, before, content),
    ...fileProblems(root, relative),
    ...broken(root, refs),
  ]
  if (relative === 'map.json') {
    problems.push(...parseMap(content).problems, ...[...stepProblems(root).values()].flat())
  }
  return { warnings: messages(problems) }
}

export function deleteFile(file: string) {
  const root = current()
  const { target, relative } = place(root, file)
  if (isSystemFile(relative)) throw new AppError('systemFile', { file })
  if (!fs.existsSync(target) || !fs.statSync(target).isFile()) throw new AppError('notFound', {}, 404)
  const screen = /^features\/([^/]+)\/\1\.html$/.exec(relative)?.[1]
  if (screen) {
    deleteScreen(root, screen)
    deleteScreenComments(root, screen)
  } else {
    fs.rmSync(target)
    const folder = path.dirname(target)
    if (folder !== root && !fs.readdirSync(folder).length) fs.rmdirSync(folder)
  }
  writeIndex(root)
  const problems = Object.values(checkProject(config.systemDir, root)).flat()
  return { warnings: messages(problems.filter((p) => p.code === 'missingFile' || p.code === 'brokenReference')) }
}

export function uploadAsset(source: string, file: string, data: string, family?: string, summary?: string) {
  const root = current()
  const { target, relative } = place(root, file)
  if (FONT.test(relative)) {
    if (!family) throw new AppError('fontFamilyNeeded')
    changeSystem(source, summary, (system) => addFont(system, family, path.basename(relative), data))
    return { family }
  }
  if (isSystemFile(relative)) throw new AppError('systemFile', { file })
  if (!IMAGE.test(relative)) throw new AppError('assetFileOnly')
  writeAtomic(target, Buffer.from(data, 'base64'))
  return { file: relative }
}

export interface Import {
  project?: string
  files: { file: string; content: string }[]
  map?: unknown
  summary?: string
}

/**
 * Uploads a split project and its map at once. Everything is checked first: a path outside the
 * project or a design system file refuses the whole import. Problems with the map and with keys
 * do not: they come back as warnings.
 */
export function importProject(source: string, { project, files, map, summary }: Import) {
  const target = project ? projectRoot(config.dataDir, project) : current()
  const existing = isProject(target)
  const known = new Set(componentNames(config.systemDir))
  // Paths are checked against the folder before it exists, too.
  const entries = files.map(({ file, content }) => {
    const { relative } = place(target, file)
    const component = /^components\/([a-z0-9-]+)\/\1\.(html|css|js)$/.exec(relative)
    const added = component && !known.has(component[1]) ? { name: component[1], part: component[2] } : null
    if (!added && isSystemFile(relative)) throw new AppError('systemFile', { file })
    if (!TEXT_FILE.test(relative)) throw new AppError('textFileOnly')
    if (!added && /\.html$/i.test(relative)) assertFollowsSystem(config.systemDir, content)
    return { relative, content, added }
  })

  if (!existing) {
    createProject(target)
    applySystem(config.systemDir, target)
  }
  openProject(target)
  const root = current()

  const components = Map.groupBy(
    entries.filter((e) => e.added),
    (e) => e.added!.name,
  )
  if (components.size) {
    changeSystem(source, summary ?? `Add components: ${[...components.keys()].join(', ')}`, (system) => {
      for (const [name, parts] of components) {
        const content = (part: string) => parts.find((p) => p.added!.part === part)?.content
        writeComponent(system, name, { html: content('html') ?? '<div></div>', css: content('css'), js: content('js') })
      }
    })
  }

  const own = entries.filter((e) => !e.added && e.relative !== 'map.json')
  for (const { relative, content } of own) {
    const file = path.join(root, relative)
    const before = readIfThere(file)
    writeAtomic(file, before && /\.html$/i.test(relative) ? carryIds(before, content) : content)
  }
  // The placeholder screen of a new project makes way for the imported ones.
  const imported = own.some((e) => /^features\/([^/]+)\/\1\.html$/.test(e.relative))
  if (!existing && imported && !own.some((e) => e.relative === 'features/home/home.html')) {
    fs.rmSync(path.join(root, 'features/home'), { recursive: true, force: true })
  }
  syncScreens(root, config.systemDir)
  writeIndex(root)

  const problems: Problem[] = []
  const inline = map === undefined || typeof map === 'string' ? map : JSON.stringify(map)
  const text = inline ?? entries.find((e) => e.relative === 'map.json')?.content
  if (text !== undefined) {
    const parsed = parseMap(text)
    problems.push(...parsed.problems)
    writeAtomic(path.join(root, 'map.json'), JSON.stringify({ start: parsed.start, interactions: parsed.steps }))
    const read = readMap(root)
    writeMap(root, { start: read.start, interactions: read.interactions.map((step) => locate(root, step)) })
  }
  if (!readMap(root).interactions.length) problems.push({ code: 'noMap', params: {} })
  problems.push(...Object.values(checkProject(config.systemDir, root)).flat())
  return { project: path.basename(root), screens: screenNames(root), warnings: messages(problems) }
}
