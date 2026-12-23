import { AppError } from './errors.ts'
import { randomBytes } from 'node:crypto'
import { parse, parseFragment, type DefaultTreeAdapterTypes as Tree } from 'parse5'

export type Element = Tree.Element

const SKIP = new Set(['script', 'style', 'template'])
const MAP_ATTRIBUTES = new Set(['data-map-id', 'data-map-rev', 'data-map-component'])

export const newId = () => `el-${randomBytes(4).toString('hex')}`
export const attr = (el: Element, name: string) => el.attrs.find((a) => a.name === name)?.value
export const childElements = (node: Tree.ParentNode): Element[] =>
  node.childNodes.filter((n): n is Element => 'tagName' in n && !SKIP.has(n.tagName))

/** Every element under a node, in document order, the node itself included. */
export function descendants(el: Element): Element[] {
  return [el, ...childElements(el).flatMap(descendants)]
}

/** Every element of a document, style sheets and template contents included. */
export function allElements(source: string): Element[] {
  const walk = (node: Tree.ParentNode): Element[] =>
    node.childNodes.flatMap((n) => {
      if (!('tagName' in n)) return []
      return [n, ...walk(n), ...('content' in n ? walk(n.content) : [])]
    })
  return walk(parse(source))
}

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
  const document = parse(source, { sourceCodeLocationInfo: true })
  const html = childElements(document).find((e) => e.tagName === 'html')
  const body = html && childElements(html).find((e) => e.tagName === 'body')
  return body ? descendants(body).filter((e) => e.sourceCodeLocation?.startTag) : []
}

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

export const stripMapAttributes = (source: string) =>
  source.replace(/\s+data-map-(?:id|rev|component|prop)(?:="[^"]*")?/g, '')

/** What an element itself looks like, ignoring MAP attributes and its children. */
export function signature(el: Element): string {
  const attrs = el.attrs
    .filter((a) => !MAP_ATTRIBUTES.has(a.name))
    .map((a) => `${a.name}=${a.value}`)
    .sort()
  return JSON.stringify([el.tagName, attrs, textOf(el, false)])
}

/** The structure of a component or a copy of it. Content of props is left out. */
export function skeleton(el: Element): string {
  if (attr(el, 'data-map-prop') !== undefined) return signature({ ...el, childNodes: [] })
  return `${signature(el)}(${childElements(el).map(skeleton).join(',')})`
}
