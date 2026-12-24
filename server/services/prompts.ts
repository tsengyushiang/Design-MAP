import fs from 'node:fs'
import path from 'node:path'
import type { PromptRecord } from '../../shared/types.ts'
import { readJson, writeAtomic, writeJson } from '../lib/files.ts'
import { diffFiles, listVersions, versionRoot } from './history.ts'
import { isSystemFile } from './system.ts'

/**
 * What people typed to their agents, and what came of each message. The server only sees tool
 * calls, so an agent passes the message with every one of them; calls with the same message
 * belong together. Which tools ran and which files changed is what the server saw.
 */

/** The same words after this long are a new message. */
const IDLE = 2 * 60 * 60 * 1000

const file = (root: string) => path.join(root, '.map', 'prompts.json')
const briefFile = (root: string) => path.join(root, '.map', 'brief.md')

export const listPrompts = (root: string) => readJson<PromptRecord[]>(file(root), [])

export const readBrief = (root: string) =>
  fs.existsSync(briefFile(root)) ? fs.readFileSync(briefFile(root), 'utf8') : ''

export const writeBrief = (root: string, brief: string) => writeAtomic(briefFile(root), brief)

export const latestVersion = (root: string) => listVersions(root).at(-1)?.number ?? 0

/** Adds one call, and what it changed since the version before it, to the message it came from. */
export function recordCall(
  root: string,
  { prompt, replyingTo }: { prompt: string; replyingTo: string },
  tool: string,
  { target, label }: { target?: string; label?: string },
  before: number,
) {
  const records = listPrompts(root)
  const now = new Date()
  const last = records.at(-1)
  const lastUsed = last && Date.parse(last.calls.at(-1)?.time ?? last.time)
  // The same short answer to another question is another message.
  const same =
    last?.prompt === prompt && (!replyingTo || !last.replyingTo || last.replyingTo === replyingTo.slice(0, 4000))
  const record =
    last && same && now.getTime() - lastUsed! < IDLE
      ? records.pop()!
      : { id: `p${now.getTime().toString(36)}`, time: now.toISOString(), prompt, calls: [], files: [] as string[] }
  if (replyingTo) record.replyingTo = replyingTo.slice(0, 4000)
  const after = latestVersion(root)
  // A new project is given copies of the design system: nobody asked for those changes.
  const copies = /^(create_project|import_project)$/.test(tool)
  const changed = (
    after > before ? diffFiles(before ? versionRoot(root, before) : null, versionRoot(root, after)) : []
  ).filter((name) => !copies || !isSystemFile(name))
  record.calls = [
    ...record.calls,
    {
      time: now.toISOString(),
      tool,
      ...(target && { target }),
      ...(label && { label }),
      ...(changed.length && { files: changed }),
    },
  ].slice(-300)
  if (changed.length) {
    record.files = [...new Set([...record.files, ...changed])].sort()
  }
  writeJson(file(root), [...records, record])
}
