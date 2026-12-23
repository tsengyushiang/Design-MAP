import { AppError } from './errors.ts'
import fs from 'node:fs'
import path from 'node:path'

/** Writes to a temporary file first, so a crash never leaves half a file. */
export function writeAtomic(file: string, content: string | Uint8Array) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(temp, content)
  fs.renameSync(temp, file)
}

/** The fallback also covers a file broken by an outside edit. */
export function readJson<T>(file: string, fallback: T): T {
  if (!fs.existsSync(file)) return fallback
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T
  } catch (error) {
    console.error(`${file}:`, (error as Error).message)
    return fallback
  }
}

export const writeJson = (file: string, value: unknown) => writeAtomic(file, `${JSON.stringify(value, null, 2)}\n`)

/** Turns a project-relative path into a full one. Refuses hidden and outside paths. */
export function resolveInside(root: string, relative: string): string {
  const target = path.resolve(root, relative)
  const fromRoot = path.relative(path.resolve(root), target)
  if (!fromRoot || path.isAbsolute(fromRoot) || fromRoot.split(path.sep).some((p) => p.startsWith('.'))) {
    throw new AppError('outsideProject')
  }
  // A link must not lead out of the project either.
  if (fs.existsSync(target)) {
    const real = path.relative(fs.realpathSync(root), fs.realpathSync(target))
    if (real.startsWith('..') || path.isAbsolute(real)) throw new AppError('outsideProject')
  }
  return target
}

/** Every project file, without hidden entries and links. Sorted, with forward slashes. */
export function listFiles(root: string, dir = ''): string[] {
  const full = path.join(root, dir)
  if (!fs.existsSync(full)) return []
  return fs
    .readdirSync(full, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith('.') && entry.name !== 'node_modules')
    .flatMap((entry) => {
      const relative = dir ? `${dir}/${entry.name}` : entry.name
      if (entry.isDirectory()) return listFiles(root, relative)
      return entry.isFile() ? [relative] : []
    })
    .sort()
}
