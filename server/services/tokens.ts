import fs from 'node:fs'
import path from 'node:path'
import { isMap, parseDocument, stringify, type Document } from 'yaml'
import type { Token } from '../../shared/types.ts'
import { AppError } from '../lib/errors.ts'
import { listFiles, resolveInside, writeAtomic } from '../lib/files.ts'

/**
 * styles/tokens.yaml is what people edit. styles/tokens.css is generated from it.
 *
 *   color:
 *     primary: "#2563eb"     ->  --color-primary
 *     danger:                ->  --color-danger, with when to use it
 *       value: "#dc2626"
 *       description: Removing things
 *   fonts:
 *     My Font: ../assets/fonts/my-font.woff2
 */
export const YAML_FILE = 'styles/tokens.yaml'
const CSS_FILE = 'styles/tokens.css'
const GROUPS = ['color', 'font-family', 'font-size', 'font-weight', 'line-height', 'space', 'radius', 'shadow']
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/
const HEADER = '/* Generated from tokens.yaml. Edit that file instead. */'

interface Sheet {
  tokens: Token[]
  fonts: [family: string, url: string][]
}

/** Refuses values that could break out of a declaration. */
function checkValue(value: string): string {
  const trimmed = value.trim()
  const unbalanced = ['"', "'"].some((q) => (trimmed.split(q).length - 1) % 2 === 1)
  if (!trimmed || unbalanced || /[;{}<>\r\n\\]|\/\*/.test(trimmed)) {
    throw new AppError('badValue', { value: trimmed || '(empty)' })
  }
  return trimmed
}

/** `#` starts a comment in YAML, so colors written without quotes get them. */
const quoteColors = (text: string) => text.replace(/^(\s*[^\s#:][^:\n]*:[ \t]+)(#[0-9a-fA-F]{3,8})\b/gm, '$1"$2"')

/** The long form of a token: its value and when to use it. */
function isLong(data: unknown): data is { value: unknown; description?: unknown } {
  if (typeof data !== 'object' || data === null || !('value' in data)) return false
  const keys = Object.keys(data)
  return keys.every((key) => key === 'value' || key === 'description') && typeof data.value !== 'object'
}

function parseSheet(text: string): Sheet {
  const document = parseDocument(text)
  if (document.errors.length) throw new AppError('yaml', { detail: document.errors[0].message })
  const data: unknown = document.toJS() ?? {}
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new AppError('tokensNotMap')

  const sheet: Sheet = { tokens: [], fonts: [] }
  const add = (name: string, entry: unknown) => {
    if (!NAME.test(name)) throw new AppError('badTokenName', { name })
    const { value, description = '' } = isLong(entry) ? entry : { value: entry }
    if (typeof value !== 'string' && typeof value !== 'number') throw new AppError('singleValue', { name })
    if (typeof description === 'object' && description !== null) throw new AppError('singleValue', { name })
    if (sheet.tokens.some((t) => t.name === `--${name}`)) throw new AppError('duplicateToken', { name })
    const when = String(description ?? '').trim()
    sheet.tokens.push({ name: `--${name}`, value: checkValue(String(value)), ...(when && { description: when }) })
  }
  for (const [key, value] of Object.entries(data)) {
    if (key === 'fonts') {
      for (const [family, url] of Object.entries((value ?? {}) as Record<string, unknown>)) {
        if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,40}$/u.test(family)) throw new AppError('badFontName', { name: family })
        if (!/^\.\.\/assets\/[\w./-]+$/.test(String(url))) throw new AppError('fontOutsideAssets', { name: family })
        sheet.fonts.push([family, String(url)])
      }
    } else if (typeof value === 'object' && value !== null && !isLong(value)) {
      for (const [child, childValue] of Object.entries(value)) add(`${key}-${child}`, childValue)
    } else if (value !== null) {
      add(key, value)
    }
  }
  return sheet
}

function buildCss({ tokens, fonts }: Sheet): string {
  const declarations = tokens.map((t) => `  ${t.name}: ${t.value};`).join('\n')
  const faces = fonts.map(([family, url]) => `\n@font-face {\n  font-family: "${family}";\n  src: url("${url}");\n}\n`)
  return `${HEADER}\n:root {\n${declarations}\n}\n${faces.join('')}`
}

/** Where a token name lives in the YAML: in a group, or at the top level. */
function location(name: string): string[] {
  const bare = name.replace(/^--/, '')
  const group = GROUPS.find((g) => bare.startsWith(`${g}-`))
  return group ? [group, bare.slice(group.length + 1)] : [bare]
}

/** The YAML for a project that only has CSS. */
export function yamlFromCss(css: string): string {
  const data: Record<string, unknown> = {}
  for (const [, name, value] of css.matchAll(/(--[\w-]+)\s*:\s*([^;{}]+);/g)) {
    const [first, child] = location(name)
    if (child === undefined) data[first] = value.trim()
    else data[first] = { ...(data[first] as object), [child]: value.trim() }
  }
  const faces = [...css.matchAll(/font-family:\s*"([^"]+)";\s*src:\s*url\("([^"]+)"\)/g)]
  if (faces.length) data.fonts = Object.fromEntries(faces.map((m) => [m[1], m[2]]))
  return stringify(data)
}

export function readYaml(root: string): string {
  const file = resolveInside(root, YAML_FILE)
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8')
  return yamlFromCss(fs.readFileSync(resolveInside(root, CSS_FILE), 'utf8'))
}

export const readTokens = (root: string): Token[] => parseSheet(readYaml(root)).tokens
export const readFonts = (root: string) => parseSheet(readYaml(root)).fonts

/** Refuses to drop a token that screens or styles still use, in the system or in a project. */
function checkRemoved(root: string, next: Token[], users: string[]) {
  const names = new Set(next.map((t) => t.name))
  let before: Token[] = []
  try {
    before = readTokens(root)
  } catch {
    // The stored file is broken: saving a good one must still work.
  }
  const removed = before.filter((t) => !names.has(t.name))
  if (!removed.length) return
  const sources = users.flatMap((dir) =>
    listFiles(dir)
      .filter((f) => /\.(css|html)$/.test(f) && f !== CSS_FILE)
      .map((f) => [dir === root ? f : `${path.basename(dir)}/${f}`, fs.readFileSync(path.join(dir, f), 'utf8')]),
  )
  // Tokens may refer to each other, too.
  sources.push([YAML_FILE, next.map((t) => t.value).join('\n')])
  for (const { name } of removed) {
    const reference = new RegExp(`var\\(\\s*${name}(?![\\w-])`)
    const used = sources.filter(([, content]) => reference.test(content)).map(([file]) => file)
    if (used.length) throw new AppError('tokenInUse', { name, files: used.join(', ') })
  }
}

/** Saves the YAML and regenerates the CSS. */
export function saveYaml(root: string, text: string, users = [root]) {
  const yaml = quoteColors(text)
  const sheet = parseSheet(yaml)
  checkRemoved(root, sheet.tokens, users)
  writeAtomic(resolveInside(root, YAML_FILE), yaml)
  writeAtomic(resolveInside(root, CSS_FILE), buildCss(sheet))
}

/** Changes the YAML in place, keeping its comments and order. */
function edit(root: string, change: (document: Document) => void) {
  const document = parseDocument(readYaml(root))
  change(document)
  saveYaml(root, document.toString())
}

const isGroup = (node: unknown) => isMap(node) && !isLong(node.toJSON())

/** Writes a group out as single names, so that its own name is free for a value. */
function flatten(document: Document, group: string) {
  const node = document.get(group, true)
  if (!isMap(node) || !isGroup(node)) return
  for (const { key, value } of node.items) document.set(`${group}-${String(key)}`, value)
  document.delete(group)
}

/** Writes a value, keeping the description unless a new one is given. An empty one removes it. */
function setEntry(document: Document, at: string[], value: string, description?: string) {
  const node = document.getIn(at, true)
  if (isMap(node)) {
    node.set('value', value)
    if (description) node.set('description', description)
    else if (description === '') node.delete('description')
  } else {
    document.setIn(at, description ? document.createNode({ value, description }) : value)
  }
}

export interface TokenChange {
  name: string
  value: string
  description?: string
}

/** Changes several tokens, all or none. */
export function writeTokens(root: string, changes: TokenChange[]) {
  const known = new Set(readTokens(root).map((token) => token.name))
  const checked = changes.map(({ name, value, description }) => {
    if (!known.has(name)) throw new AppError('tokenNotFound', { name }, 404)
    return { name, value: checkValue(value), description: description?.trim() }
  })
  edit(root, (document) => {
    for (const { name, value, description } of checked) {
      const keys = location(name)
      setEntry(document, document.hasIn(keys) ? keys : [name.slice(2)], value, description)
    }
  })
}

export const writeToken = (root: string, name: string, value: string, description?: string) =>
  writeTokens(root, [{ name, value, description }])

export function addToken(root: string, name: string, value: string, description?: string) {
  if (!name.startsWith('--') || !NAME.test(name.slice(2))) throw new AppError('tokenNameExample')
  if (readTokens(root).some((t) => t.name === name)) throw new AppError('tokenExists')
  const next = checkValue(value)
  edit(root, (document) => {
    const keys = location(name)
    if (keys.length === 1) flatten(document, keys[0])
    // A top-level value with the group's name would block the group.
    const flat = keys.length > 1 && document.has(keys[0]) && !isGroup(document.get(keys[0], true))
    setEntry(document, flat ? [name.slice(2)] : keys, next, description?.trim())
  })
}

export function addFont(root: string, family: string, filename: string, data: string) {
  const match = /\.(woff2|woff|ttf|otf)$/i.exec(filename)
  if (!match) throw new AppError('fontFileType')
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,40}$/u.test(family)) throw new AppError('fontNameNeeded')
  const slug =
    family
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `font-${Date.now()}`
  const relative = `assets/fonts/${slug}.${match[1].toLowerCase()}`
  if (fs.existsSync(path.join(root, relative))) throw new AppError('fontExists')
  writeAtomic(path.join(root, relative), Buffer.from(data, 'base64'))
  addToken(root, `--font-family-${slug}`, `"${family}", sans-serif`)
  addFontEntry(root, family, `../${relative}`)
}

export function addFontEntry(root: string, family: string, url: string) {
  edit(root, (document) => {
    if (!isMap(document.get('fonts', true))) document.set('fonts', document.createNode({}))
    document.setIn(['fonts', family], url)
  })
}
