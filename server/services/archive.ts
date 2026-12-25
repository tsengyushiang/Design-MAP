import fs from 'node:fs'
import path from 'node:path'
import { unzipSync, zipSync } from 'fflate'
import { AppError } from '../lib/errors.ts'
import { listFiles, resolveInside, writeAtomic } from '../lib/files.ts'
import { createProject } from './project.ts'

/**
 * A whole project as one file, to keep or to move to another MAP: unlike the download for
 * delivery it also holds the steps, the comments and what was asked of agents, in `.map/`.
 */
const MARKER = '.map/export.json'
const FORMAT = 1
/** What a file may unpack to, so that a small one cannot fill the disk. */
const MAX_BYTES = 500 * 1024 * 1024

/** What was asked of agents and what they called: the statistics and the history. */
const RECORDS = ['prompts.json', 'failures.json']

export function exportProject(root: string, { records = true } = {}): Uint8Array {
  const hidden = listFiles(path.join(root, '.map'))
    .filter((file) => !file.startsWith('versions/') && (records || !RECORDS.includes(file)))
    .map((file) => `.map/${file}`)
  const files: Record<string, Uint8Array> = {}
  for (const file of [...listFiles(root), ...hidden]) files[file] = fs.readFileSync(path.join(root, file))
  files[MARKER] = Buffer.from(JSON.stringify({ format: FORMAT }))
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
export function restoreProject(root: string, data: Uint8Array) {
  const files = unpack(data)
  const names = files.map(([name]) => name)
  if (!names.includes(MARKER) || !names.some((name) => name.startsWith('features/'))) {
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
  for (const { target, content, name } of placed) if (name !== MARKER) writeAtomic(target, Buffer.from(content))
}
