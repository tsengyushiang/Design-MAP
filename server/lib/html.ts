import { AppError } from './errors.ts'
import { randomBytes } from 'node:crypto'
import { parse, parseFragment, type DefaultTreeAdapterTypes as Tree } from 'parse5'

export type Element = Tree.Element

const SKIP = new Set(['script', 'style', 'template'])

export const newId = () => `el-${randomBytes(4).toString('hex')}`
export const attr = (el: Element, name: string) => el.attrs.find((a) => a.name === name)?.value
export const classes = (el: Element) => (attr(el, 'class') ?? '').split(/\s+/).filter(Boolean)
export const childElements = (node: Tree.ParentNode): Element[] =>
  node.childNodes.filter((n): n is Element => 'tagName' in n && !SKIP.has(n.tagName))

/** Every element under a node, in document order, the node itself included. */
export function descendants(el: Element): Element[] {
  return [el, ...childElements(el).flatMap(descendants)]
}

/** Every element of a document, style sheets, scripts and template contents included. */
export function allElements(source: string): Element[] {
  return [...allOf(source)]
}

/**
 * The same pages are parsed again and again, so what a source gave is kept. The trees are shared:
 * they are only read, changes are made to the source (see Edit).
 */
const KEPT = 6_000_000
function remembered<T>(make: (source: string) => T) {
  const made = new Map<string, T>()
  let size = 0
  return (source: string): T => {
    let found = made.get(source)
    if (found !== undefined) made.delete(source)
    else {
      found = make(source)
      size += source.length
    }
    made.set(source, found)
    for (const old of made.keys()) {
      if (size <= KEPT) break
      made.delete(old)
      size -= old.length
    }
    return found
  }
}

const allOf = remembered((source): Element[] => {
  const walk = (node: Tree.ParentNode): Element[] =>
    node.childNodes.flatMap((n) => {
      if (!('tagName' in n)) return []
      return [n, ...walk(n), ...('content' in n ? walk(n.content) : [])]
    })
  return walk(parse(source, { sourceCodeLocationInfo: true }))
})

const SHOWN_ATTRIBUTES = ['alt', 'aria-label', 'placeholder', 'title']

/** The words a person can read on a page: texts and the attributes that are shown. */
export function visibleTexts(source: string): string[] {
  return bodyElements(source).flatMap((el) => [
    textOf(el, false),
    ...SHOWN_ATTRIBUTES.map((name) => attr(el, name) ?? ''),
    el.tagName === 'input' && /^(button|submit|reset)$/i.test(attr(el, 'type') ?? '') ? (attr(el, 'value') ?? '') : '',
  ])
}

/** The elements of the body that exist in the source text. */
export function bodyElements(source: string): Element[] {
  return [...bodyOf(source)]
}

const bodyOf = remembered((source): Element[] => {
  const document = parse(source, { sourceCodeLocationInfo: true })
  const html = childElements(document).find((e) => e.tagName === 'html')
  const body = html && childElements(html).find((e) => e.tagName === 'body')
  return body ? descendants(body).filter((e) => e.sourceCodeLocation?.startTag) : []
})

export function fragmentRoot(source: string): Element {
  const roots = childElements(parseFragment(source, { sourceCodeLocationInfo: true }))
  if (roots.length !== 1) throw new AppError('componentOneRoot')
  return roots[0]
}

export function textOf(node: Tree.Node, deep = true): string {
  if ('value' in node) return node.value
  if (!('childNodes' in node)) return ''
  const children = deep ? node.childNodes : node.childNodes.filter((n) => 'value' in n)
  return children
    .map((n) => textOf(n, deep))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export interface Edit {
  start: number
  end: number
  text: string
}

export function applyEdits(source: string, edits: Edit[]): string {
  return [...edits]
    .sort((a, b) => b.start - a.start || b.end - a.end)
    .reduce((s, e) => s.slice(0, e.start) + e.text + s.slice(e.end), source)
}

/** An edit that adds or replaces one attribute, leaving the rest of the source as it is. */
export function setAttribute(source: string, el: Element, name: string, value: string): Edit {
  const location = el.sourceCodeLocation!
  const existing = location.attrs?.[name]
  const text = `${name}="${value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"`
  if (existing) return { start: existing.startOffset, end: existing.endOffset, text }
  const tag = location.startTag!
  const close = source[tag.endOffset - 2] === '/' ? 2 : 1
  const at = tag.endOffset - close
  return { start: at, end: at, text: ` ${text}` }
}

export const outer = (source: string, el: Element) =>
  source.slice(el.sourceCodeLocation!.startOffset, el.sourceCodeLocation!.endOffset)

export function inner(source: string, el: Element): string {
  const { startTag, endTag } = el.sourceCodeLocation!
  return startTag && endTag ? source.slice(startTag.endOffset, endTag.startOffset) : ''
}

/** Elements a person can act on. Each needs a data-map-key. */
export function isInteractive(el: Element): boolean {
  const tag = el.tagName
  if (tag === 'button' || tag === 'select' || tag === 'textarea' || tag === 'summary') return true
  if (tag === 'input') return attr(el, 'type') !== 'hidden'
  if (tag === 'a') return attr(el, 'href') !== undefined
  return ['onclick', 'data-open', 'data-action', 'data-tab'].some((name) => attr(el, name) !== undefined)
}

/** The data value of the repeated item an element is part of. */
export function itemOf(el: Element): string {
  for (let node: Tree.Node | null = el; node && 'attrs' in node; node = node.parentNode) {
    const item = attr(node, 'data-map-item')
    if (item !== undefined) return item
  }
  return ''
}

/** The elements a name stands for: a data-map-id, a data-map-key, or "key[item]" for one repeated row. */
export function named(elements: Element[], ref: string): Element[] {
  const byId = elements.filter((e) => attr(e, 'data-map-id') === ref)
  if (byId.length) return byId
  const [, key, item] = /^([^[\]]+)\[([^\]]+)\]$/.exec(ref) ?? [ref, ref]
  return elements.filter((e) => attr(e, 'data-map-key') === key && (item === undefined || itemOf(e) === item))
}

/** What names an element across rewrites: its key, inside its item. Empty without a key. */
export function keyOf(el: Element): string {
  const key = attr(el, 'data-map-key')
  return key ? `${itemOf(el)}\0${key}` : ''
}

/** Gives every element an ID that is unique in `seen`. */
export function addIds(source: string, seen: Set<string>): string {
  const edits: Edit[] = []
  for (const el of bodyElements(source)) {
    let id = attr(el, 'data-map-id')
    if (!id || seen.has(id)) {
      id = newId()
      edits.push(setAttribute(source, el, 'data-map-id', id))
    }
    seen.add(id)
  }
  return applyEdits(source, edits)
}

/**
 * Gives elements of a rewritten page the IDs they had: found by key, or else by looking
 * exactly like one element that no longer has its ID anywhere.
 */
export function carryIds(before: string, after: string): string {
  const old = bodyElements(before)
  const next = bodyElements(after)
  const taken = new Set(next.flatMap((el) => attr(el, 'data-map-id') ?? []))
  const byKey = new Map<string, string>()
  const byLook = new Map<string, string[]>()
  for (const el of old) {
    const id = attr(el, 'data-map-id')
    if (!id || taken.has(id)) continue
    const key = keyOf(el)
    if (key) byKey.set(key, id)
    const look = signature(el)
    byLook.set(look, [...(byLook.get(look) ?? []), id])
  }
  const edits: Edit[] = []
  for (const el of next) {
    if (attr(el, 'data-map-id')) continue
    const id = byKey.get(keyOf(el)) ?? byLook.get(signature(el))?.[0]
    if (!id || taken.has(id)) continue
    taken.add(id)
    edits.push(setAttribute(after, el, 'data-map-id', id))
  }
  return applyEdits(after, edits)
}

/** What an element itself looks like, ignoring MAP attributes and its children. */
export function signature(el: Element): string {
  const attrs = el.attrs
    .filter((a) => !a.name.startsWith('data-map-'))
    .map((a) => `${a.name}=${a.value}`)
    .sort()
  return JSON.stringify([el.tagName, attrs, textOf(el, false)])
}
