import fs from 'node:fs'
import path from 'node:path'
import type { PendingChanges } from '../../shared/types.ts'
import { readJson, writeJson } from '../lib/files.ts'
import { diffFiles, listVersions, versionRoot } from './history.ts'
import { systemItems } from './system.ts'

/**
 * Changes to the design system apply at once, but become a version only when a person saves them,
 * with a sentence saying what they were. Agents suggest the sentence.
 */
const file = (system: string) => path.join(system, '.pending.json')

const summaries = (system: string) => readJson<string[]>(file(system), [])

export function addSummary(system: string, summary: string | undefined) {
  const text = summary?.trim()
  if (text && !summaries(system).includes(text)) writeJson(file(system), [...summaries(system), text])
}

export const clearSummaries = (system: string) => fs.rmSync(file(system), { force: true })

/** What has changed since the last version, or null. */
export function pendingChanges(system: string): PendingChanges | null {
  const latest = listVersions(system).at(-1)
  if (!latest) return null
  const saved = versionRoot(system, latest.number)
  if (!diffFiles(saved, system).length) return null
  const said = summaries(system)
  return { items: systemItems(saved, system), summaries: said }
}
