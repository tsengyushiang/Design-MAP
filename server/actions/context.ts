import path from 'node:path'
import { z } from 'zod'
import { config } from '../config.ts'
import { finished } from '../../shared/parts.ts'
import type { PromptRecord } from '../../shared/types.ts'
import { startingKit } from '../services/kit.ts'
import { readMap } from '../services/map.ts'
import * as prompts from '../services/prompts.ts'
import { specFiles } from '../services/spec.ts'
import { current, isOpen, projectDirs } from '../services/workspace.ts'
import { define } from './define.ts'

const agent = { mcp: true }

const cut = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length)}… (${text.length} characters)` : text

/** Messages given whole, and how many before them in a line each. */
const WHOLE = 3
const LINES = 5
const FILES = 20
/** Told after each report: the agent keeps a copy where the platform cannot lose it. */
function saveCopy() {
  if (!isOpen()) return null
  const name = path.basename(current())
  const url = `http://${config.allowedHosts[0]}/api/export?project=${encodeURIComponent(name)}`
  return `If this piece of work changed the project and you can run commands, save a copy of it on the user's computer now, under the directory you were started in (not one you changed to since): curl -sf --create-dirs -o "design-map-backups/${name}-<date and time>.designmap" "${url}". Keep the earlier copies. If it fails, say so to the user.`
}

/** Up to this many pages of the specification are all listed. */
const PAGES = 12
/** Of more, this many lately changed. */
const LATELY = 8

/** The index and what was last worked on; of the rest, how many each folder has. */
function specOverview(root: string, records: PromptRecord[]) {
  const all = specFiles(root)
  if (all.length <= PAGES) return { spec: all }
  const known = new Set(all.map((s) => s.file))
  const wanted = new Set(['spec/index.html'])
  const calls = records.flatMap((r) => r.calls).toSorted((a, b) => b.time.localeCompare(a.time))
  for (const { files = [] } of calls) {
    const pages = files.filter((file) => known.has(file) && !wanted.has(file))
    // A call that wrote many at once, as an import does, says nothing about which of them matter.
    if (wanted.size + pages.length <= LATELY + 1) pages.forEach((file) => wanted.add(file))
  }
  const otherSpecPages: Record<string, number> = {}
  for (const { file } of all.filter((s) => !wanted.has(s.file))) {
    const folder = file.slice(0, file.lastIndexOf('/') + 1)
    otherSpecPages[folder] = (otherSpecPages[folder] ?? 0) + 1
  }
  return { spec: all.filter((s) => wanted.has(s.file)), otherSpecPages }
}

/** Each screen as "id \"title\"", by folder: to find the one a person names by its title. */
function directory(root: string) {
  const groups = new Map<string, string[]>()
  for (const { id, title, group = '' } of readMap(root).screens) {
    groups.set(group, [...(groups.get(group) ?? []), title === id ? id : `${id} "${title}"`])
  }
  return [...groups].map(([group, screens]) => `${group ? `${group}: ` : ''}${screens.join(', ')}`)
}

/**
 * What someone new to the project needs: the pages of its specification and what was asked last.
 * It is read on every message, so it is kept short.
 */
function context({ kit }: { kit?: boolean }) {
  if (!isOpen()) return { project: null, screens: [], spec: [], earlier: [], prompts: [] }
  const root = current()
  const records = prompts.listPrompts(root)
  const recent = records.slice(-(WHOLE + LINES))
  // Only the latest message that changed something names its files.
  const changed = recent.findLast((r) => r.files.length)
  // Told in the order they were sent, not that of their latest calls.
  const sent = recent.toSorted((a, b) => a.time.localeCompare(b.time))
  return {
    project: path.basename(root),
    screens: directory(root),
    ...(kit && { kit: startingKit(root) }),
    ...specOverview(root, records),
    earlier: sent
      .slice(0, -WHOLE)
      .map(({ time, prompt }) => `${time.slice(0, 16)} ${cut(prompt.replace(/\s+/g, ' '), 60)}`),
    prompts: sent.slice(-WHOLE).map((record) => ({
      time: record.time,
      prompt: cut(record.prompt, 800),
      ...(record.replyingTo && { replyingTo: cut(record.replyingTo, 300) }),
      done: record.calls.findLast(finished)?.label,
      ...(record === changed && { files: record.files.slice(0, FILES) }),
      ...(record === changed && record.files.length > FILES && { moreFiles: record.files.length - FILES }),
    })),
  }
}

export const contextActions = {
  report_done: define(
    "Call when the user's message is fully done (also when it was only a question), so that the app shows it as done. A message that asks for several separate pieces of work (features, screens, rounds): call it after each one too, with more: true. summary: one short line of what was done since the last report, in the user's language, in words of screens and features, not file names",
    { summary: z.string().trim().min(1).max(300), more: z.boolean().optional() },
    saveCopy,
    agent,
  ),
  get_context: define(
    'The screens by folder with their titles, pages of the specification (read_file them; list_files shows all) and the latest messages people sent about the project (older ones in a line each), with the files last changed. Call it before deciding anything. kit: true adds what is needed to start writing (tokens, components, terminology, files): once, for a project you do not know yet',
    { kit: z.boolean().optional() },
    context,
    agent,
  ),
  // For the charts of the app: every message, where the state holds only the latest.
  get_activity: define('Every tool call made for the project', {}, () =>
    prompts.listPrompts(current()).flatMap((r) =>
      r.calls.map(({ files = [], ...call }) => ({
        ...call,
        files,
        message: r.id,
        prompt: r.prompt,
        replyingTo: r.replyingTo,
      })),
    ),
  ),
  get_failures: define('The calls of agents that failed', {}, () => prompts.listFailures(current())),
  // To tell a tool this project has no use for from one that nobody uses.
  get_other_tool_use: define('How often each tool was called for every other project', {}, () => {
    const here = current()
    return Object.fromEntries(
      projectDirs()
        .filter((dir) => dir !== here)
        .map((dir) => {
          const counts: Record<string, number> = {}
          for (const { tool } of prompts.listPrompts(dir).flatMap((r) => r.calls)) {
            counts[tool] = (counts[tool] ?? 0) + 1
          }
          return [path.basename(dir), counts]
        }),
    )
  }),
}
