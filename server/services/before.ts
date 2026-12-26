import fs from 'node:fs'
import path from 'node:path'
import type { LastChange } from '../../shared/types.ts'
import { listFiles, readJson, writeAtomic, writeJson } from '../lib/files.ts'

/**
 * How the screens were before the last message that changed them, so that 「全部狀態」 can compare
 * each state and show both. It is no history: only the files that message changed, as they were,
 * and the next one that changes any takes their place. Nothing restores from it.
 */
const DIR = '.map/before'
/** The files pages are shown with. */
const RENDERED = /^(features|styles|components|project-components|assets|fonts)\//

export const beforeFiles = (root: string) => path.join(root, DIR, 'files')

interface Manifest extends LastChange {
  /** The message these are of. */
  turn: string
}

export const readBefore = (root: string): Manifest | undefined =>
  readJson<Manifest | undefined>(path.join(root, DIR, 'manifest.json'), undefined)

export const renderedFiles = (root: string): Map<string, Buffer> =>
  new Map(
    listFiles(root)
      .filter((file) => RENDERED.test(file))
      .map((file) => [file, fs.readFileSync(path.join(root, file))]),
  )

/**
 * Takes note of what a call changed. `before` is what the files held ahead of it, `declared` the
 * states it declared anew. A call that did neither leaves what was kept.
 */
export function keepBefore(
  root: string,
  turn: string,
  before: Map<string, Buffer>,
  declared: { screen: string; names: string[] },
) {
  const after = renderedFiles(root)
  const changed = [...new Set([...before.keys(), ...after.keys()])].filter((file) => {
    const [was, is] = [before.get(file), after.get(file)]
    return !was || !is || !was.equals(is)
  })
  if (!changed.length && !declared.names.length) return
  let kept = readBefore(root)
  if (kept?.turn !== turn) {
    fs.rmSync(path.join(root, DIR), { recursive: true, force: true })
    kept = { turn, files: {}, states: {} }
  }
  for (const file of changed) {
    // The first call of the message to touch it has it as it was.
    if (Object.hasOwn(kept.files, file)) continue
    const was = before.get(file)
    kept.files[file] = !!was
    if (was) writeAtomic(path.join(beforeFiles(root), file), was)
  }
  if (declared.names.length) {
    kept.states[declared.screen] = [...new Set([...(kept.states[declared.screen] ?? []), ...declared.names])]
  }
  writeJson(path.join(root, DIR, 'manifest.json'), kept)
}
