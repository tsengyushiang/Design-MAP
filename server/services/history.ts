import type { Version, VersionChange } from '../../shared/types.ts'
import { AppError } from '../lib/errors.ts'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { zipSync } from 'fflate'
import { listFiles, readJson, writeAtomic, writeJson } from '../lib/files.ts'
import { attr, bodyElements, signature, stripMapAttributes, textOf } from '../lib/html.ts'
import { componentNames, readPart, syncCopies } from './components.ts'

const versionsDir = (root: string) => path.join(root, '.map', 'versions')

export function versionRoot(root: string, number: number): string {
  const dir = path.join(versionsDir(root), String(Math.trunc(number)), 'files')
  if (!fs.existsSync(dir)) throw new AppError('versionNotFound')
  return dir
}

/** Versions saved by older releases have no list of changed files. */
type Meta = Omit<Version, 'files'> & { files?: string[] }

export function listVersions(root: string): Meta[] {
  const dir = versionsDir(root)
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .map((n) => readJson<Meta | null>(path.join(dir, n, 'meta.json'), null))
    .filter((v): v is Meta => v !== null)
    .sort((a, b) => a.number - b.number)
}

/** Files that were added, removed or changed. Without `before`, all of them. */
export function diffFiles(before: string | null, after: string): string[] {
  const read = (dir: string | null, file: string) =>
    dir && fs.existsSync(path.join(dir, file)) ? fs.readFileSync(path.join(dir, file)) : null
  return [...new Set([...listFiles(after), ...(before ? listFiles(before) : [])])].filter((file) => {
    const a = read(before, file)
    const b = read(after, file)
    return !a || !b || !a.equals(b)
  })
}

const filesCache = new Map<string, string[]>()

/** Every version with the files it changed. Saved versions never change, so old ones are cached. */
export function versionSummaries(root: string): Version[] {
  const versions = listVersions(root)
  return versions.map((version, i) => {
    if (version.files) return { ...version, files: version.files }
    const key = `${root}\0${version.number}\0${version.hash}`
    const before = i ? versionRoot(root, versions[i - 1].number) : null
    const files = filesCache.get(key) ?? diffFiles(before, versionRoot(root, version.number))
    filesCache.set(key, files)
    return { ...version, files }
  })
}

/** Screen name and file, in the feature layout or the one of earlier releases. */
function screenFiles(dir: string): [name: string, file: string][] {
  return listFiles(dir).flatMap((file): [string, string][] => {
    const match = /^(?:features\/([^/]+)\/\1|screens\/([^/]+))\.html$/.exec(file)
    return match ? [[match[1] ?? match[2], file]] : []
  })
}

interface Info {
  screen: string
  signature: string
  text: string
  rev?: string
}

function elements(dir: string): Map<string, Info> {
  const found = new Map<string, Info>()
  for (const [screen, file] of screenFiles(dir)) {
    for (const el of bodyElements(fs.readFileSync(path.join(dir, file), 'utf8'))) {
      const id = attr(el, 'data-map-id')
      if (!id) continue
      found.set(id, {
        screen,
        signature: signature(el),
        text: textOf(el).slice(0, 60),
        rev: attr(el, 'data-map-rev'),
      })
    }
  }
  return found
}

/** Saves a version when the files differ from the last one. */
export function commit(root: string, source: string, message?: string): Meta | null {
  const files = listFiles(root)
  const hash = createHash('sha256')
  for (const file of files)
    hash
      .update(`${file}\0`)
      .update(fs.readFileSync(path.join(root, file)))
      .update('\0')
  const digest = hash.digest('hex')
  const last = listVersions(root).at(-1)
  if (last?.hash === digest) return null

  const before = last ? elements(versionRoot(root, last.number)) : new Map<string, Info>()
  const requests = new Set<string>()
  for (const [id, info] of elements(root)) {
    const old = before.get(id)
    if (info.rev && (!old || old.rev !== info.rev || old.signature !== info.signature)) requests.add(info.rev)
  }
  const version = {
    number: (last?.number ?? 0) + 1,
    time: new Date().toISOString(),
    source,
    ...(message && { message }),
    requests: [...requests],
    hash: digest,
    files: diffFiles(last ? versionRoot(root, last.number) : null, root),
  }
  const dir = path.join(versionsDir(root), String(version.number))
  for (const file of files) writeAtomic(path.join(dir, 'files', file), fs.readFileSync(path.join(root, file)))
  writeJson(path.join(dir, 'meta.json'), version)
  writeAtomic(path.join(root, '.map', '.gitignore'), 'versions/\n')
  return version
}

/** What changed in a version, compared with the one before it. */
export function compare(root: string, number: number, base = number - 1): VersionChange {
  const after = versionRoot(root, number)
  const before = base > 0 ? versionRoot(root, base) : null
  const now = elements(after)
  const old = before ? elements(before) : new Map<string, Info>()
  const describe = (id: string, info: Info) => ({ id, screen: info.screen, text: info.text })
  const changed = [...now]
    .filter(([id, info]) => old.get(id)?.signature !== info.signature)
    .map(([id, info]) => describe(id, info))
  const removed = [...old].filter(([id]) => !now.has(id)).map(([id, info]) => describe(id, info))
  const files = diffFiles(before, after)
  const revs = [...now.values()].map((i) => i.rev)
  const screensIn = (dir: string) => screenFiles(dir).map(([name]) => name)
  const screens = screensIn(after)
  const previousScreens = before ? screensIn(before) : []
  return { number, base, screens, previousScreens, changed, removed, files, revs: revs.filter((r): r is string => !!r) }
}

export function restore(root: string, number: number) {
  const from = versionRoot(root, number)
  const keep = new Set(listFiles(from))
  for (const file of listFiles(root)) if (!keep.has(file)) fs.rmSync(path.join(root, file))
  for (const file of keep) writeAtomic(path.join(root, file), fs.readFileSync(path.join(from, file)))
}

/**
 * A file of a past version as it is shown now: components are one for all versions, so they
 * come from the design system, and the copies on the pages follow them.
 */
export function atCurrentComponents(system: string, dir: string, file: string): Buffer {
  if (file.startsWith('components/') && fs.existsSync(path.join(system, file))) {
    return fs.readFileSync(path.join(system, file))
  }
  const content = fs.readFileSync(path.join(dir, file))
  if (!/^features\/([^/]+)\/\1\.html$/.test(file)) return content
  const previous = new Map(componentNames(dir).map((name) => [name, readPart(dir, name, 'html')]))
  return Buffer.from(syncCopies(content.toString('utf8'), system, previous))
}

/** Zips the project files. Hidden entries (.map, .git) and the usage guide are left out. */
export function zipFolder(dir: string, { clean = false, system = '' } = {}): Uint8Array {
  const files: Record<string, Uint8Array> = {}
  for (const file of listFiles(dir).filter((f) => f !== 'map.json')) {
    const content = system ? atCurrentComponents(system, dir, file) : fs.readFileSync(path.join(dir, file))
    files[file] = clean && file.endsWith('.html') ? Buffer.from(stripMapAttributes(content.toString('utf8'))) : content
  }
  return zipSync(files)
}
