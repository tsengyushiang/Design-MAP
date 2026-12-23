import fs from 'node:fs'
import path from 'node:path'
import { parseDocument } from 'yaml'
import { listFiles, resolveInside, writeAtomic } from '../lib/files.ts'
import { commitSystem, STYLES_FILE } from './system.ts'
import { projectFiles } from './templates.ts'
import { parseTerms, readTerminology, TERMINOLOGY_FILE } from './terminology.ts'
import { addFontEntry, addToken, readFonts, readTokens, readYaml, saveYaml, yamlFromCss } from './tokens.ts'

const MARKER = 'styles/tokens.yaml'

export const isSeeded = (system: string) => fs.existsSync(path.join(system, MARKER))

const readText = (dir: string, file: string, fallback: string) => {
  const full = path.join(dir, file)
  return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : fallback
}

/** A broken file in one project must not stop the others from being taken over. */
function attempt(what: string, change: () => void) {
  try {
    change()
  } catch (error) {
    console.error(`Not taken into the design system: ${what}:`, (error as Error).message)
  }
}

/** Top-level rules of a style sheet, comments left out. */
function rules(css: string): string[] {
  const found: string[] = []
  let depth = 0
  let start = 0
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) {
      found.push(text.slice(start, i + 1).trim())
      start = i + 1
    }
  }
  return found
}

const classes = (rule: string) => [...rule.slice(0, rule.indexOf('{')).matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)]

/** Adds the rules that style classes the system does not know yet. */
function mergeStyles(system: string, project: string) {
  const styles = readText(system, STYLES_FILE, '')
  const known = new Set(rules(styles).flatMap((r) => classes(r).map((m) => m[1])))
  const added = rules(readText(project, STYLES_FILE, '')).filter((r) => classes(r).some((m) => !known.has(m[1])))
  if (added.length) writeAtomic(path.join(system, STYLES_FILE), `${styles.trimEnd()}\n\n${added.join('\n\n')}\n`)
}

function mergeTokens(system: string, project: string) {
  const known = new Set(readTokens(system).map((t) => t.name))
  for (const { name, value, description } of readTokens(project)) {
    if (!known.has(name)) attempt(name, () => addToken(system, name, value, description))
  }
  const fonts = new Set(readFonts(system).map(([family]) => family))
  for (const [family, url] of readFonts(project)) {
    if (fonts.has(family)) continue
    attempt(family, () => {
      const file = url.replace(/^\.\.\//, '')
      writeAtomic(resolveInside(system, file), fs.readFileSync(resolveInside(project, file)))
      addFontEntry(system, family, url)
    })
  }
}

function mergeTerms(system: string, project: string) {
  const document = parseDocument(readTerminology(system))
  const known = new Set(parseTerms(readTerminology(system)).map((t) => t.key))
  const theirs = parseDocument(readTerminology(project))
  const added = parseTerms(readTerminology(project)).filter((t) => !known.has(t.key))
  if (!added.length) return
  for (const { key } of added) document.set(key, theirs.get(key, true))
  writeAtomic(path.join(system, TERMINOLOGY_FILE), document.toString())
}

function mergeComponents(system: string, project: string) {
  for (const file of listFiles(project, 'components').filter((f) => f.endsWith('.html'))) {
    const target = path.join(system, file)
    if (!fs.existsSync(target)) writeAtomic(target, fs.readFileSync(path.join(project, file)))
  }
}

/**
 * Puts the system together from existing projects. The first one wins: the others only add
 * what it does not have, so that their screens keep working.
 */
export function seedSystem(system: string, projects: string[]) {
  const [base, ...others] = projects
  const from = base ?? system
  writeAtomic(path.join(system, STYLES_FILE), readText(from, STYLES_FILE, projectFiles[STYLES_FILE]))
  writeAtomic(path.join(system, TERMINOLOGY_FILE), readTerminology(from))
  if (base) {
    for (const file of listFiles(base, 'assets/fonts')) {
      writeAtomic(path.join(system, file), fs.readFileSync(path.join(base, file)))
    }
    mergeComponents(system, base)
  }
  saveYaml(system, base ? readYaml(base) : yamlFromCss(projectFiles['styles/tokens.css']))
  for (const project of others) {
    attempt(`${project} tokens`, () => mergeTokens(system, project))
    attempt(`${project} styles`, () => mergeStyles(system, project))
    attempt(`${project} terminology`, () => mergeTerms(system, project))
    attempt(`${project} components`, () => mergeComponents(system, project))
  }
  commitSystem(system, 'seed')
}
