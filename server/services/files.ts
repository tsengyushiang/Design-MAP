import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { replaceExact, type Edit } from '../lib/edits.ts'
import { resolveInside, writeAtomic } from '../lib/files.ts'
import { attr, bodyElements, carryIds, classes, textOf } from '../lib/html.ts'
import { replaceInPage } from '../lib/plain.ts'
import type { Problem } from '../../shared/types.ts'
import { broken, checkProject, fileProblems, holding, messages, references, removedKeys } from './check.ts'
import { componentNames, writeComponent } from './components.ts'
import { assertFollowsSystem, assertNoNewRepeats, componentClasses, repeatedBlocks, systemRules } from './compliance.ts'
import { deleteScreenComments } from './comments.ts'
import { madeForDownload } from './delivery.ts'
import { locate, parseMap, readMap, stepProblems, writeMap } from './map.ts'
import { createProject, isProject, projectRoot } from './project.ts'
import { createScreen, deleteScreen, readScreen, screenNames, screenPath, syncScreens, writeIndex } from './screens.ts'
import { page } from './templates.ts'
import { isSpecFile, undescribed } from './spec.ts'
import { applySystem, BASE_FILE, isSystemFile, normalizeSystem } from './system.ts'
import { addFont, assertNoNewRootTokens, PROJECT_FILE } from './tokens.ts'
import { changeSystem, current, enterProject } from './workspace.ts'

/** The files of a project as agents read and write them. */
const TEXT_FILE = /\.(html|css|js|json|md|svg|yaml)$/i
const IMAGE = /\.(png|jpe?g|gif|webp|svg|ico|avif)$/i
const FONT = /\.(woff2?|ttf|otf)$/i

const NOT_HERE = 'This changed the design system, not this project: run sync_design_system if the user wants it here'

/** The path as it really is, however it was spelled. */
function place(root: string, file: string) {
  const target = resolveInside(root, file)
  return { target, relative: path.relative(root, target).replaceAll('\\', '/') }
}

const readIfThere = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')

/**
 * A new feature, from a template or with what is given: html is a whole page or the body of one.
 * The links to its CSS and JS are added either way.
 */
export function createFeature(name: string, { template, html, css, js }: Record<string, string | undefined>) {
  const root = current()
  const content = html === undefined || /<html[\s>]/i.test(html) ? html : page(name, html)
  // Refused before anything is made.
  if (css !== undefined) assertNoNewRootTokens(root, `features/${name}/${name}.css`, '', css)
  if (content !== undefined) {
    assertFollowsSystem(root, content)
    assertNoNewRepeats(root, '', content)
  }
  createScreen(root, name, content === undefined ? template : undefined)
  const file = screenPath(name)
  for (const [extension, source] of Object.entries({ css, js })) {
    if (source !== undefined) writeAtomic(path.join(root, `features/${name}/${name}.${extension}`), source)
  }
  const own = { css: `features/${name}/${name}.css`, js: `features/${name}/${name}.js` }
  if (content !== undefined) {
    const { warnings } = updateFile(file, content)
    const problems = js === undefined ? [] : messages(fileProblems(root, own.js))
    return { file, ...own, warnings: [...warnings, ...problems] }
  }
  syncScreens(root, root)
  // With its references: an agent that rewrites the page should know what it holds.
  return { file, ...own, content: readScreen(root, name) }
}

export function updateFile(file: string, content: string) {
  const root = current()
  const { target, relative } = place(root, file)
  // Base styles are part of the design system, which has no tool of their own.
  if (relative === BASE_FILE) {
    changeSystem((system) => writeAtomic(path.join(system, BASE_FILE), content))
    return { warnings: [NOT_HERE] }
  }
  if (isSystemFile(relative)) throw new AppError('systemFile', { file })
  if (relative.toLowerCase() === PROJECT_FILE) throw new AppError('projectTokensFile', { file })
  if (!TEXT_FILE.test(relative)) throw new AppError('textFileOnly')
  const isPage = /\.html$/i.test(relative)
  // The specification is prose about the screens, not one of them.
  const isScreen = isPage && !isSpecFile(relative)
  if (isScreen) assertFollowsSystem(root, content)
  const before = readIfThere(target)
  if (/\.css$/i.test(relative)) assertNoNewRootTokens(root, relative, before, content)
  if (/^features\/[^/]+\/[^/]+\.html$/.test(relative)) assertNoNewRepeats(root, before ?? '', content)
  const refs = holding(root, references(root))
  writeAtomic(target, isPage && before ? carryIds(before, content) : content)
  syncScreens(root, root)
  writeIndex(root)
  const problems: Problem[] = [
    ...removedKeys(relative, before, content),
    ...fileProblems(root, relative),
    // What was repeated before the write, which was let through.
    ...(/^features\/[^/]+\/[^/]+\.html$/.test(relative)
      ? repeatedBlocks(content, componentClasses(systemRules(root))).map((params) => ({
          code: 'repeatedBlock' as const,
          params,
        }))
      : []),
    ...(/^features\/[^/]+\/[^/]+\.html$/.test(relative)
      ? undescribed(root).filter((p) => p.params.file === relative)
      : []),
    ...broken(root, refs),
  ]
  if (relative === 'map.json') {
    problems.push(...parseMap(content).problems, ...[...stepProblems(root).values()].flat())
  }
  return { warnings: messages(problems) }
}

/** Replaces parts of a file, all or nothing, and then is a write like any other. */
export function editFile(file: string, edits: Edit[]) {
  const root = current()
  const { target, relative } = place(root, file)
  const base = relative === BASE_FILE
  if (!base && isSystemFile(relative)) throw new AppError('systemFile', { file })
  if (!TEXT_FILE.test(relative)) throw new AppError('textFileOnly')
  // Base styles are written to the design system, so that is the file that is edited.
  const source = base ? path.join(config.systemDir, BASE_FILE) : target
  if (!fs.existsSync(source) || !fs.statSync(source).isFile()) throw new AppError('noFile', { file }, 404)
  const before = fs.readFileSync(source, 'utf8')
  const isPage = /\.html$/i.test(relative)
  const content = isPage ? replaceInPage(before, edits, file) : replaceExact(before, edits, file)
  const result = updateFile(file, content)
  // Said, so that no ID goes unnoticed: what pointed at it points at nothing now.
  const removed = isPage ? gone(before, fs.readFileSync(source, 'utf8')) : []
  return { ...result, ...(removed.length && { removed }) }
}

/** The elements of a page that are no more, by tag, key or class, and text. */
function gone(before: string, after: string): string[] {
  const kept = new Set(bodyElements(after).map((el) => attr(el, 'data-map-id')))
  return bodyElements(before).flatMap((el) => {
    const id = attr(el, 'data-map-id')
    if (!id || kept.has(id)) return []
    const name = attr(el, 'data-map-key') ?? classes(el)[0]
    const words = textOf(el).slice(0, 30)
    return [`${el.tagName}${name ? ` ${name}` : ''} (${id})${words ? ` "${words}"` : ''}`]
  })
}

export function deleteFile(file: string) {
  const root = current()
  const { target, relative } = place(root, file)
  if (isSystemFile(relative)) throw new AppError('systemFile', { file })
  if (relative.toLowerCase() === PROJECT_FILE) throw new AppError('projectTokensFile', { file })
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
  const problems = Object.values(checkProject(root, root)).flat()
  return { warnings: messages(problems.filter((p) => p.code === 'missingFile' || p.code === 'brokenReference')) }
}

export function uploadAsset(file: string, data: string, family?: string) {
  const root = current()
  const { target, relative } = place(root, file)
  if (FONT.test(relative)) {
    if (!family) throw new AppError('fontFamilyNeeded')
    changeSystem((system) => addFont(system, family, path.basename(relative), data))
    return { family, warnings: [NOT_HERE] }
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
}

/**
 * Uploads a split project and its map at once. Everything is checked first: a path outside the
 * project or a design system file refuses the whole import. Problems with the map and with keys
 * do not: they come back as warnings.
 */
export function importProject({ project, files, map }: Import) {
  const target = project ? projectRoot(config.dataDir, project) : current()
  const existing = isProject(target)
  // A project that is not there yet will be given the design system as it is.
  const rules = existing ? target : config.systemDir
  const known = new Set(componentNames(rules))
  // Paths are checked against the folder before it exists, too.
  // What a download wrote for developers is not part of the project.
  const given = files.filter(({ file, content }) => !madeForDownload(file, content))
  const entries = given.map(({ file, content }) => {
    const { relative } = place(target, file)
    const component = /^(?:project-)?components\/([a-z0-9-]+)\/\1\.(html|css|js)$/.exec(relative)
    const added = component && !known.has(component[1]) ? { name: component[1], part: component[2] } : null
    if (!added && isSystemFile(relative)) throw new AppError('systemFile', { file })
    if (relative.toLowerCase() === PROJECT_FILE) throw new AppError('projectTokensFile', { file })
    if (!TEXT_FILE.test(relative)) throw new AppError('textFileOnly')
    if (/\.css$/i.test(relative)) {
      assertNoNewRootTokens(rules, relative, existing ? readIfThere(path.join(target, relative)) : '', content)
    }
    if (!added && /\.html$/i.test(relative) && !isSpecFile(relative)) assertFollowsSystem(rules, content)
    return { relative, content, added }
  })

  if (!existing) {
    createProject(target)
    applySystem(config.systemDir, target)
  }
  enterProject(target)
  const root = current()

  const components = Map.groupBy(
    entries.filter((e) => e.added),
    (e) => e.added!.name,
  )
  for (const [name, parts] of components) {
    const content = (part: string) => parts.find((p) => p.added!.part === part)?.content
    writeComponent(root, name, { html: content('html') ?? '<div></div>', css: content('css'), js: content('js') }, true)
  }
  if (components.size) normalizeSystem(root)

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
    // So does the page that described it.
    if (!own.some((e) => e.relative === 'spec/index.html'))
      fs.rmSync(path.join(root, 'spec/index.html'), { force: true })
  }
  syncScreens(root, root)
  writeIndex(root)

  const problems: Problem[] = []
  const inline = map === undefined || typeof map === 'string' ? map : JSON.stringify(map)
  const text = inline ?? entries.find((e) => e.relative === 'map.json')?.content
  if (text !== undefined) {
    const parsed = parseMap(text)
    problems.push(...parsed.problems)
    writeAtomic(
      path.join(root, 'map.json'),
      JSON.stringify({ start: parsed.start, interactions: parsed.steps, states: parsed.states }),
    )
    const read = readMap(root)
    writeMap(root, { ...read, interactions: read.interactions.map((step) => locate(root, step)) })
  }
  if (!readMap(root).interactions.length) problems.push({ code: 'noMap', params: {} })
  problems.push(...Object.values(checkProject(root, root)).flat())
  return { project: path.basename(root), screens: screenNames(root), warnings: messages(problems) }
}
