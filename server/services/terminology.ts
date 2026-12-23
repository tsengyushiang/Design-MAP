import fs from 'node:fs'
import { parseDocument } from 'yaml'
import type { Term } from '../../shared/types.ts'
import { AppError } from '../lib/errors.ts'
import { resolveInside, writeAtomic } from '../lib/files.ts'
import { defaultTerminology } from './templates.ts'

/** The words screens should use. Agents read this before writing text. */
export const TERMINOLOGY_FILE = 'terminology.yaml'

export function parseTerms(text: string): Term[] {
  const document = parseDocument(text)
  if (document.errors.length) throw new AppError('yaml', { detail: document.errors[0].message })
  const data: unknown = document.toJS() ?? {}
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new AppError('termsNotMap')
  }
  return Object.entries(data).map(([key, value]) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new AppError('termNeedsWord', { term: key })
    }
    const { avoid = [], note = '', ...words } = value as Record<string, unknown>
    if (!Array.isArray(avoid)) throw new AppError('avoidNotList', { term: key })
    return {
      key,
      words: Object.fromEntries(Object.entries(words).map(([language, word]) => [language, String(word)])),
      avoid: avoid.map(String),
      note: String(note),
    }
  })
}

export function readTerminology(root: string): string {
  const file = resolveInside(root, TERMINOLOGY_FILE)
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : defaultTerminology
}

export function saveTerminology(root: string, text: string) {
  parseTerms(text)
  writeAtomic(resolveInside(root, TERMINOLOGY_FILE), text)
}
