import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { writeAtomic } from '../lib/files.ts'
import { agentReadme, RULES_MARK } from './templates.ts'

/** SHA-1 of the whole README of earlier releases, which had no marks around the rules. */
const EARLIER = new Set([
  '42e56fda860dccf695ad5d7e199601c51b6e2984',
  '92bec32104863b99d5a788f77568c1857828573a',
  '07d061174321a261784db4e7098b5fa0fd22da42',
  '3da2d99eddffc73b6809c392904e1b677b978ef7',
  'dac24f86468466054ff80faccc610ae0b5125a3a',
])

const sha1 = (text: string) => createHash('sha1').update(text).digest('hex')

/**
 * A README that holds the rules for agents, with the rules as they are now. What the project added
 * stays. Null for one someone wrote from scratch.
 */
export function withCurrentRules(content: string): string | null {
  const text = content.replaceAll('\r\n', '\n')
  if (!text.startsWith('# Rules for agents')) return null
  const current = agentReadme.slice(agentReadme.indexOf(RULES_MARK.begin)).trimEnd()
  const begin = text.indexOf(RULES_MARK.begin)
  const end = text.indexOf(RULES_MARK.end, begin)
  if (begin >= 0 && end >= 0) return text.slice(0, begin) + current + text.slice(end + RULES_MARK.end.length)
  // The longest beginning an earlier release wrote: what follows it was added by the project.
  for (let at = text.length; at > 0; at = text.lastIndexOf('\n', at - 2) + 1) {
    if (!EARLIER.has(sha1(text.slice(0, at)))) continue
    const added = text.slice(at).trim()
    return added ? `${agentReadme}\n${added}\n` : agentReadme
  }
  // Rules that were changed by hand cannot be told from what was added: all of it is kept.
  const old = text.slice(text.indexOf('\n') + 1).trim()
  return `${agentReadme}\n## Earlier text of this file\n\nThe rules above replace any older ones here.\n\n${old}\n`
}

/** Brings the rules in a project's README up to date. */
export function refreshReadme(project: string) {
  const file = path.join(project, 'README.md')
  if (!fs.existsSync(file)) return
  const content = fs.readFileSync(file, 'utf8')
  const next = withCurrentRules(content)
  if (next !== null && next !== content) writeAtomic(file, next)
}
