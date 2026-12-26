import fs from 'node:fs'
import path from 'node:path'
import { unzipSync, zipSync } from 'fflate'
import type { Comment } from '../../shared/types.ts'
import { config } from '../config.ts'
import { AppError } from '../lib/errors.ts'
import { listFiles, resolveInside, writeAtomic } from '../lib/files.ts'
import { componentComments, restoreComponentComments } from './comments.ts'
import { componentDir, componentNames } from './components.ts'
import { createProject } from './project.ts'
import { normalizeSystem } from './system.ts'

/**
 * A whole project as one file, to keep or to move to another MAP: unlike the download for
 * delivery it also holds the steps, the comments and what was asked of agents, in `.map/`. The
 * comments on the design system go along, with the components they are on.
 */
const MARKER = '.map/export.json'
const FORMAT = 1
const SHARED = '.map/system.json'
/** What a file may unpack to, so that a small one cannot fill the disk. */
const MAX_BYTES = 500 * 1024 * 1024

/** What was asked of agents and what they called: the statistics and the history. */
const RECORDS = ['prompts.json', 'failures.json']

/** What the project file holds of the design system, which every project of a MAP shares. */
interface Shared {
  comments: Comment[]
  /** The files of the components commented on, for a system that lacks them. */
  components: Record<string, Record<string, string>>
}

function shared(system: string): Shared {
  const comments = componentComments(system)
  const names = new Set(componentNames(system))
  const commented = [...new Set(comments.map((c) => c.component!))].filter((name) => names.has(name))
  const files = (name: string) => {
    const dir = componentDir(system, name)
    return Object.fromEntries(
      listFiles(system, dir).map((f) => [f.slice(dir.length + 1), fs.readFileSync(path.join(system, f), 'base64')]),
    )
  }
  return { comments, components: Object.fromEntries(commented.map((name) => [name, files(name)])) }
}

/** Adds what the design system lacks. What it has is never written over. */
function restoreShared(system: string, { comments, components }: Shared) {
  const has = new Set(componentNames(system))
  const missing = Object.entries(components).filter(([name]) => !has.has(name) && /^[a-z0-9-]+$/.test(name))
  for (const [name, files] of missing) {
    for (const [file, content] of Object.entries(files)) {
      // The three files of a component, nothing that leads elsewhere in the system.
      if (!/^[a-z0-9-]+\.(html|css|js)$/.test(file)) continue
      writeAtomic(resolveInside(system, `components/${name}/${file}`), Buffer.from(content, 'base64'))
    }
  }
  if (missing.length) normalizeSystem(system)
  restoreComponentComments(system, comments)
}

export function exportProject(root: string, { records = true, system = config.systemDir } = {}): Uint8Array {
  const hidden = listFiles(path.join(root, '.map'))
    .filter((file) => !/^(versions\/|before\/|layout\.json$)/.test(file) && (records || !RECORDS.includes(file)))
    .map((file) => `.map/${file}`)
  const files: Record<string, Uint8Array> = {}
  for (const file of [...listFiles(root), ...hidden]) files[file] = fs.readFileSync(path.join(root, file))
  files[MARKER] = Buffer.from(JSON.stringify({ format: FORMAT }))
  const kept = shared(system)
  if (kept.comments.length) files[SHARED] = Buffer.from(JSON.stringify(kept))
  return zipSync(files)
}

function unpack(data: Uint8Array): [string, Uint8Array][] {
  let size = 0
  try {
    const files = unzipSync(data, {
      filter: (file) => {
        size += file.originalSize
        if (size > MAX_BYTES) throw new Error('too large')
        return !file.name.endsWith('/')
      },
    })
    return Object.entries(files)
  } catch {
    throw new AppError('badArchive')
  }
}

/** Makes a new project of an exported file. Everything is checked before anything is written. */
export function restoreProject(root: string, data: Uint8Array, system = config.systemDir) {
  const files = unpack(data)
  const names = files.map(([name]) => name)
  if (!names.includes(MARKER) || !names.some((name) => name.startsWith('features/'))) {
    throw new AppError('badArchive')
  }
  let kept: Shared | undefined
  try {
    const found = files.find(([name]) => name === SHARED)
    if (found) kept = JSON.parse(Buffer.from(found[1]).toString('utf8')) as Shared
    if (kept && !(Array.isArray(kept.comments) && kept.components)) throw new AppError('badArchive')
  } catch {
    throw new AppError('badArchive')
  }
  const placed = files.map(([name, content]) => ({
    // Only the records may be hidden.
    target: name.startsWith('.map/')
      ? resolveInside(path.join(root, '.map'), name.slice('.map/'.length))
      : resolveInside(root, name),
    content,
    name,
  }))
  // Refuses a name in use, as for a new project; what that one starts with makes way.
  createProject(root)
  fs.rmSync(root, { recursive: true, force: true })
  for (const { target, content, name } of placed) {
    if (name !== MARKER && name !== SHARED) writeAtomic(target, Buffer.from(content))
  }
  if (kept) restoreShared(system, kept)
}
