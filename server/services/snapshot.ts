import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { zipSync } from 'fflate'
import { listFiles } from '../lib/files.ts'
import { stripMapAttributes } from '../lib/html.ts'

/**
 * No earlier states of a project or of the design system are kept, to save space. What a change
 * did is told by looking before and after it.
 */
export type Snapshot = Map<string, string>

export const snapshot = (root: string): Snapshot =>
  new Map(
    listFiles(root).map((file) => [
      file,
      createHash('sha1')
        .update(fs.readFileSync(path.join(root, file)))
        .digest('hex'),
    ]),
  )

/** Files that were added, removed or changed since. */
export function changedSince(before: Snapshot, root: string): string[] {
  const after = snapshot(root)
  return [...new Set([...before.keys(), ...after.keys()])].filter((f) => before.get(f) !== after.get(f)).sort()
}

const digest = (files: [string, string][]) => createHash('sha1').update(JSON.stringify(files)).digest('hex')

/** Differs whenever a file does. */
export const revisionOf = (root: string, files = snapshot(root)) => digest([...files])

/** What every page is shown with. */
const SHARED = /^(styles|components|project-components|assets|fonts)\//

/**
 * For each page, differs only when what it is shown with does: its file, the shared files and, for
 * a screen, everything in its feature folder.
 */
export function pageRevisions(files: Snapshot, pages: string[]): Record<string, string> {
  const all = [...files]
  const shared = all.filter(([file]) => SHARED.test(file))
  return Object.fromEntries(
    pages.map((page) => {
      const folder = /^features\/[^/]+\//.exec(page)?.[0]
      const own = all.filter(([file]) => (folder ? file.startsWith(folder) : file === page))
      return [page, digest([...shared, ...own])]
    }),
  )
}

/** What earlier releases kept goes, to free the space. */
export const dropHistory = (root: string) =>
  fs.rmSync(path.join(root, '.map', 'versions'), { recursive: true, force: true })

/** Zips the project files. Hidden entries (.map, .git) and the usage guide are left out. */
export function zipFolder(dir: string, { clean = false } = {}): Uint8Array {
  const files: Record<string, Uint8Array> = {}
  for (const file of listFiles(dir).filter((f) => f !== 'map.json')) {
    const content = fs.readFileSync(path.join(dir, file))
    files[file] = clean && file.endsWith('.html') ? Buffer.from(stripMapAttributes(content.toString('utf8'))) : content
  }
  return zipSync(files)
}
