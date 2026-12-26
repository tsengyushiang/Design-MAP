import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { AppError } from '../lib/errors.ts'
import { listFiles, readJson, resolveInside, writeAtomic, writeJson } from '../lib/files.ts'
import {
  allElements,
  applyEdits,
  attr,
  bodyElements,
  childElements,
  classes,
  descendants,
  fragmentRoot,
  inner,
  isInteractive,
  named,
  newId,
  outer,
  setAttribute,
  textOf,
  type Edit,
  type Element,
} from '../lib/html.ts'
import { select } from '../lib/select.ts'
import type { ComponentInfo } from '../../shared/types.ts'
import { demoPage, type DemoVariant } from './templates.ts'

/**
 * A component is a folder, components/<name>/ or project-components/<name>/, with a demo page that opens on its own, and its
 * CSS and JS. The demo page declares the variants: <section data-variant="...">. In it, the
 * element with data-component="<name>", or else the first one, is what pages copy.
 */
export const INDEX_FILE = 'components/components.json'
/** Components a project made for itself. Those of the design system, and its copy, are in components/. */
export const OWN_DIR = 'project-components'
type Index = Record<string, { version: number; hash: string }>

export function checkName(name: string): string {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name ?? '')) throw new AppError('badComponentName')
  return name
}

/** The folder of a component, from the root of the project or of the design system. */
export const componentDir = (root: string, name: string) =>
  fs.existsSync(path.join(root, OWN_DIR, checkName(name), `${name}.html`)) ? `${OWN_DIR}/${name}` : `components/${name}`

export const componentFile = (root: string, name: string, extension: 'html' | 'css' | 'js') =>
  `${componentDir(root, name)}/${name}.${extension}`

export const readIndex = (root: string) => readJson<Index>(path.join(root, INDEX_FILE), {})

export const componentNames = (root: string): string[] =>
  ['components', OWN_DIR].flatMap((dir) =>
    listFiles(root, dir).flatMap((f) => /^[^/]+\/([^/]+)\/\1\.html$/.exec(f)?.[1] ?? []),
  )

export function readPart(root: string, name: string, extension: 'html' | 'css' | 'js'): string {
  const file = resolveInside(root, componentFile(root, name, extension))
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
}

export interface Parsed {
  description: string
  /** A state of the component's own, such as open, to the data-map-key that is clicked to reach it. */
  stateKeys: Record<string, string>
  variants: DemoVariant[]
}

const rootOfSection = (section: Element, name: string) =>
  descendants(section)
    .slice(1)
    .find((el) => attr(el, 'data-component') === name) ?? childElements(section)[0]

export function parsePage(source: string, name: string): Parsed {
  const meta = allElements(source).filter((el) => el.tagName === 'meta')
  const stateKeys = Object.fromEntries(
    meta.flatMap((el) => {
      const state = /^state:(.+)$/.exec(attr(el, 'name') ?? '')?.[1]
      return state ? [[state, attr(el, 'content') ?? '']] : []
    }),
  )
  const described = meta.find((el) => attr(el, 'name') === 'description')
  const variants = bodyElements(source)
    .filter((el) => el.tagName === 'section' && attr(el, 'data-variant') !== undefined)
    .flatMap((section) => {
      const id = attr(section, 'data-variant')!
      const root = rootOfSection(section, name)
      if (!root) return []
      const clean = (html: string) =>
        html.replace(/\s+data-map-(?:id|rev|component|component-version|variant)="[^"]*"/g, '')
      const extra = childElements(section)
        .filter((el) => el !== root)
        .map((el) => clean(outer(source, el)))
      const title = attr(section, 'data-title') || id
      return [{ id, title, template: clean(outer(source, root)), extra }]
    })
  return { description: (described && attr(described, 'content')) || '', stateKeys, variants }
}

export function readComponent(root: string, name: string): Parsed {
  const source = readPart(root, name, 'html')
  if (!source) throw new AppError('componentNotFound', {}, 404)
  return parsePage(source, name)
}

/** The markup of one variant. An unknown variant is the first one. */
export function templateOf(parsed: Parsed, variant?: string): string {
  const found = parsed.variants.find((v) => v.id === variant) ?? parsed.variants[0]
  if (!found) throw new AppError('componentNotFound', {}, 404)
  return found.template
}

/** Classes a component's CSS defines: the first class of each selector. */
export function ownedClasses(css: string): string[] {
  // Split at the braces: matching "text before a brace" by expression takes quadratic time.
  const parts = css.replace(/\/\*[\s\S]*?\*\//g, '').split(/([{}])/)
  const selectors = parts.filter((_part, i) => parts[i + 1] === '{')
  const first = selectors.flatMap((list) => list.split(',').flatMap((s) => /\.(-?[_a-zA-Z][\w-]*)/.exec(s)?.[1] ?? []))
  return [...new Set(first)]
}

/** The states that change how a component looks. */
export function statesOf(css: string, parsed: Parsed): string[] {
  const found = [
    /:hover/.test(css) && 'hover',
    /:focus/.test(css) && 'focus',
    /:active/.test(css) && 'active',
    /:disabled|\[disabled\]/.test(css) && 'disabled',
  ].filter((s): s is string => !!s)
  return ['default', ...found, ...Object.keys(parsed.stateKeys)]
}

const elementsOf = (copy: Element): Element[] => [
  copy,
  ...childElements(copy).flatMap((child) =>
    // Content of props and copies of other components are not this component's.
    attr(child, 'data-map-component') !== undefined ? [] : elementsOf(child),
  ),
]

const own = (copy: Element | undefined, key: string | undefined) =>
  key === undefined || !copy ? undefined : elementsOf(copy).find((el) => attr(el, 'data-map-key') === key)

/** Pairs template children with the children of a copy: by key, then in order among the same tag. */
function pair(template: Element[], copyRoot: Element | undefined, children: Element[]): (Element | undefined)[] {
  const byKey = template.map((t) => own(copyRoot, attr(t, 'data-map-key')))
  const used = new Set(byKey)
  return template.map((t, i) => {
    if (byKey[i]) return byKey[i]
    const next = children.find((c) => !used.has(c) && c.tagName === t.tagName)
    used.add(next)
    return next
  })
}

interface Meta {
  name: string
  version: number
  variant?: string
}

/**
 * The markup of one copy: the template, with what the copy may keep. IDs, the content of props,
 * and attributes and classes the page added (as `base`, the earlier template, tells apart).
 */
export function render(template: string, meta: Meta, copy?: { source: string; el: Element }, base?: string): string {
  const edits: Edit[] = []
  const top = fragmentRoot(template)
  const baseTop = base ? fragmentRoot(base) : undefined

  const walk = (t: Element, c: Element | undefined, b: Element | undefined, root: boolean) => {
    // The parser adds elements the source leaves out, such as <tbody>: there is nothing to mark.
    const set = (name: string, value: string) => {
      if (t.sourceCodeLocation) edits.push(setAttribute(template, t, name, value))
    }
    for (const { name, value } of c?.attrs ?? []) {
      if (/^data-map-(component|component-version|variant)$/.test(name)) continue
      const wanted = attr(t, name)
      const before = b && attr(b, name)
      if (name === 'class') {
        const kept = classes(c!).filter((x) => !(b && classes(b).includes(x)) && !classes(t).includes(x))
        if (kept.length) set(name, [...classes(t), ...kept].join(' '))
      } else if (name === 'data-map-key') {
        if (wanted === undefined) set(name, value)
      } else if (name.startsWith('data-map-') && name !== 'data-map-prop') {
        set(name, value)
      } else if (wanted !== value) {
        const added = wanted === undefined && before === undefined
        const changedHere = before !== undefined && before !== value
        if (added || changedHere) set(name, value)
      }
    }
    if (!c || !attr(c, 'data-map-id')) set('data-map-id', newId())
    if (root) {
      set('data-map-component', meta.name)
      set('data-map-component-version', String(meta.version))
      if (meta.variant && meta.variant !== 'default') set('data-map-variant', meta.variant)
    }
    const prop = attr(t, 'data-map-prop')
    if (prop !== undefined) {
      const filled = copy && elementsOf(copy.el).find((el) => attr(el, 'data-map-prop') === prop)
      if (filled) {
        const { startTag, endTag } = t.sourceCodeLocation!
        if (endTag)
          edits.push({ start: startTag!.endOffset, end: endTag.startOffset, text: inner(copy.source, filled) })
        return
      }
    }
    const children = childElements(t)
    const olds = pair(children, copy?.el, c ? childElements(c) : [])
    const bases = pair(children, baseTop, b ? childElements(b) : [])
    children.forEach((child, i) => walk(child, olds[i], bases[i], false))
  }

  walk(top, copy?.el, baseTop, true)
  const result = applyEdits(template, edits)
  return outer(result, fragmentRoot(result))
}

/** Whether a copy no longer has the structure and words of its component. */
export function differs(copy: Element, template: string): boolean {
  const match = (t: Element, c: Element): boolean => {
    if (t.tagName !== c.tagName || classes(t).some((x) => !classes(c).includes(x))) return false
    if (attr(t, 'data-map-prop') !== undefined) return true
    const a = childElements(t)
    const b = childElements(c)
    return textOf(t, false) === textOf(c, false) && a.length === b.length && a.every((child, i) => match(child, b[i]))
  }
  return !match(fragmentRoot(template), copy)
}

export const copiesIn = (source: string) => bodyElements(source).filter((el) => attr(el, 'data-map-component'))

/**
 * Brings the copies on a page up to the components. A copy is written again when its component
 * changed, or when it is not marked with the current version.
 */
export function syncCopies(source: string, system: string, previous: Map<string, string>): string {
  const index = readIndex(system)
  const names = new Set(componentNames(system))
  const done = new Set<string>()
  let page = source
  for (;;) {
    // Inner copies first: the outer one takes over their new markup with its props.
    const copy = copiesIn(page)
      .reverse()
      .find((el) => {
        const id = attr(el, 'data-map-id') ?? ''
        return !done.has(id) && names.has(attr(el, 'data-map-component')!)
      })
    if (!copy) return page
    const name = attr(copy, 'data-map-component')!
    done.add(attr(copy, 'data-map-id') ?? '')
    const version = index[name]?.version ?? 1
    const now = readPart(system, name, 'html')
    const before = previous.get(name)
    if ((!before || before === now) && attr(copy, 'data-map-component-version') === String(version)) continue
    const variant = attr(copy, 'data-map-variant')
    const template = templateOf(parsePage(now, name), variant)
    const base = before ? templateOf(parsePage(before, name), variant) : template
    const next = render(template, { name, version, variant }, { source: page, el: copy }, base)
    const { startOffset, endOffset } = copy.sourceCodeLocation!
    page = applyEdits(page, [{ start: startOffset, end: endOffset, text: next }])
  }
}

/** Tells whether a component changed. */
export function digestOf(root: string, name: string): string {
  const hash = createHash('sha256')
  for (const extension of ['html', 'css', 'js'] as const) hash.update(`${readPart(root, name, extension)}\0`)
  return hash.digest('hex')
}

/**
 * Gives every element of the component versions that changed a new number. `completed` holds what
 * demo pages were before they were only made whole: those keep theirs.
 */
export function stampVersions(system: string, completed = new Map<string, string>()) {
  const old = readIndex(system)
  const next: Index = {}
  for (const name of componentNames(system)) {
    const digest = digestOf(system, name)
    const before = old[name]
    next[name] =
      before?.hash === digest
        ? before
        : before && before.hash === completed.get(name)
          ? { version: before.version, hash: digest }
          : { version: (before?.version ?? 0) + 1, hash: digest }
  }
  if (JSON.stringify(old) !== JSON.stringify(next)) writeJson(path.join(system, INDEX_FILE), next)
}

/** Adds a key to every element of a template that can be acted on and has none. */
export function addKeys(template: string): string {
  const root = fragmentRoot(template)
  const all = descendants(root)
  const used = new Set(all.flatMap((el) => attr(el, 'data-map-key') ?? []))
  const edits: Edit[] = []
  for (const el of all) {
    if (!isInteractive(el) || attr(el, 'data-map-key') !== undefined) continue
    const words = attr(el, 'data-map-prop') ?? (attr(el, 'data-close') !== undefined ? 'close' : textOf(el))
    const slug = words
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 20)
    const base = slug || el.tagName
    let key = base
    for (let n = 2; used.has(key); n++) key = `${base}-${n}`
    used.add(key)
    edits.push(setAttribute(template, el, 'data-map-key', key))
  }
  return applyEdits(template, edits)
}

export interface Parts {
  html?: string
  css?: string
  js?: string
  description?: string
}

/** A full demo page is taken as it is. A single element replaces the default variant. */
function nextPage(name: string, parts: Parts, current: Parsed | null): string | null {
  const { html, description } = parts
  if (html !== undefined && /data-variant\s*=/.test(html)) return html
  if (html === undefined && description === undefined) return null
  const template = html === undefined ? undefined : outer(html, fragmentRoot(html))
  let variants = current?.variants ?? []
  if (template !== undefined) {
    variants = variants.length
      ? variants.map((v, i) => (i ? v : { ...v, template }))
      : [{ id: 'default', title: 'Default', template, extra: [] }]
  }
  return demoPage(name, {
    description: description ?? current?.description ?? '',
    stateKeys: current?.stateKeys ?? {},
    variants,
  })
}

/**
 * Writes a component to the design system, or with `own` to a project as one of its own. Parts
 * that are not given stay as they are.
 */
export function writeComponent(system: string, name: string, parts: Parts, own = false) {
  const existing = readPart(system, name, 'html')
  const page = nextPage(name, parts, existing ? parsePage(existing, name) : null)
  const dir = existing ? componentDir(system, name) : `${own ? OWN_DIR : 'components'}/${checkName(name)}`
  const file = (extension: string) => `${dir}/${name}.${extension}`
  if (page !== null) {
    if (!parsePage(page, name).variants.length) throw new AppError('componentOneRoot')
    writeAtomic(resolveInside(system, file('html')), page)
  } else if (!existing) {
    throw new AppError('componentNotFound', {}, 404)
  }
  for (const extension of ['css', 'js'] as const) {
    const content = parts[extension]
    if (content !== undefined) writeAtomic(resolveInside(system, file(extension)), content)
  }
}

/** Marks an element of a page as the first copy of a component, and returns its markup. */
export function takeElement(page: string, elementId: string, name: string) {
  const element = bodyElements(page).find((e) => attr(e, 'data-map-id') === elementId)
  if (!element) throw new AppError('elementNotOnScreen', {}, 404)
  if (element.tagName === 'body') throw new AppError('wholePage')
  const clean = outer(page, element).replace(/\s+data-map-(?:id|rev|component|component-version|variant)="[^"]*"/g, '')
  return {
    template: addKeys(clean),
    page: applyEdits(page, [setAttribute(page, element, 'data-map-component', name)]),
  }
}

/** Attributes that name another element by its id. */
const POINTERS = ['id', 'for', 'data-open', 'data-tab', 'aria-controls', 'aria-labelledby', 'aria-describedby']

/**
 * Gives the ids of a copy names the page does not use, so that copies never act on each other. A
 * demo page's "example-" is left out: the copy is not an example.
 */
function ownIds(copy: string, page: string): string {
  const taken = new Set(allElements(page).flatMap((el) => attr(el, 'id') ?? []))
  const renamed = new Map<string, string>()
  const elements = descendants(fragmentRoot(copy))
  for (const id of elements.flatMap((el) => attr(el, 'id') ?? [])) {
    const base = id.replace(/^example-/, '')
    let next = base
    for (let n = 2; taken.has(next); n++) next = `${base}-${n}`
    if (next === id) {
      taken.add(id)
      continue
    }
    taken.add(next)
    renamed.set(id, next)
  }
  const edits = elements.flatMap((el) =>
    el.attrs.flatMap(({ name, value }) => {
      const next = POINTERS.includes(name)
        ? renamed.get(value)
        : name === 'href' && value.startsWith('#') && renamed.has(value.slice(1))
          ? `#${renamed.get(value.slice(1))}`
          : undefined
      return next ? [setAttribute(copy, el, name, next)] : []
    }),
  )
  return applyEdits(copy, edits)
}

/** A word with a closing tag, or an element that has none, is HTML; "<name>" alone is not. */
export const isMarkup = (word: string) => /<\/[a-z][\w-]*\s*>|<(br|hr|img|input)\b[^<>]*>/i.test(word)

/** What makes a button do something. */
const ACTIONS = ['data-close', 'data-open', 'data-tab', 'data-action']

/** Refuses words that would take away what a person can act on. */
function keepControls(copy: string, part: Element, name: string, next: string) {
  const controls = (elements: Element[]) => elements.filter(isInteractive)
  const before = controls(descendants(part).slice(1))
  if (!before.length) return
  const after = controls(allElements(next))
  const lost = before.filter(
    (old) =>
      !after.length ||
      ACTIONS.some((a) => attr(old, a) !== undefined && !after.some((el) => attr(el, a) !== undefined)),
  )
  if (lost.length) throw new AppError('wordsDrop', { name, lost: lost.map((el) => outer(copy, el)).join(' ') })
}

/**
 * Replaces placeholder content: of the parts marked data-map-prop, or of a copy that is one
 * element. HTML goes in as markup, anything else as text.
 */
function withWords(copy: string, words: Record<string, string>): string {
  const root = fragmentRoot(copy)
  const edits = [root, ...descendants(root)].flatMap((el) => {
    const prop = attr(el, 'data-map-prop')
    const text = prop ? words[prop] : el === root && !childElements(el).length ? words.text : undefined
    // An image has no content: what is given for it is its source.
    if (el.tagName === 'img') {
      return text === undefined || !el.sourceCodeLocation ? [] : [setAttribute(copy, el, 'src', text)]
    }
    const { startTag, endTag } = el.sourceCodeLocation ?? {}
    if (text === undefined || !startTag || !endTag) return []
    keepControls(copy, el, prop || 'text', text)
    const safe = isMarkup(text) ? text : text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    return [{ start: startTag.endOffset, end: endTag.startOffset, text: safe }]
  })
  return applyEdits(copy, edits)
}

/** Names the copy itself, unlike any other element of the page, so that steps can point at it. */
function ownKey(copy: string, page: string, name: string): string {
  const top = fragmentRoot(copy)
  if (attr(top, 'data-map-key') !== undefined) return copy
  const taken = new Set(allElements(page).flatMap((el) => attr(el, 'data-map-key') ?? []))
  for (const el of descendants(top)) taken.add(attr(el, 'data-map-key') ?? '')
  const base = attr(top, 'id') ?? name
  let key = base
  for (let n = 2; taken.has(key); n++) key = `${base}-${n}`
  return applyEdits(copy, [setAttribute(copy, top, 'data-map-key', key)])
}

/** Where a copy goes: inside an element (start, end) or beside it (before, after). */
export interface Place {
  into?: string
  position?: 'start' | 'end' | 'before' | 'after'
}

/** The offset in a page where a copy goes. into: a data-map-id, a data-map-key or a CSS selector. */
function placeIn(page: string, { into, position = 'end' }: Place): number {
  const all = bodyElements(page)
  const beside = position === 'before' || position === 'after'
  let target = all.find((e) => e.tagName === 'main') ?? all[0]
  if (into !== undefined) {
    let found = named(all, into)
    if (!found.length) found = select(all, into)
    if (!found.length) throw new AppError('elementNotOnScreen', {}, 404)
    if (found.length > 1) {
      const ids = found.map((e) => attr(e, 'data-map-id')).join(', ')
      throw new AppError('invalidInput', { detail: `into names ${found.length} elements (${ids}): give one` })
    }
    target = found[0]
  } else if (beside) throw new AppError('invalidInput', { detail: `position ${position} needs into` })
  const { startOffset, endOffset, startTag, endTag } = target?.sourceCodeLocation ?? {}
  // Nothing goes beside the body, or into an element that holds nothing, as an image.
  const at = beside
    ? target.tagName === 'body'
      ? undefined
      : position === 'before'
        ? startOffset
        : endOffset
    : position === 'start'
      ? endTag && startTag?.endOffset
      : endTag?.startOffset
  if (at === undefined) throw new AppError('noPlaceForComponent')
  return at
}

/** Attributes the caller may not put on a copy: MAP and the component keep them. */
const KEPT_ATTRIBUTES = /^(id|class|style|on.*|data-map-(id|rev|component|component-version|variant|prop))$/

function withAttributes(copy: string, attributes: Record<string, string>): string {
  return Object.entries(attributes).reduce((source, [name, value]) => {
    if (!/^[a-z][a-z0-9-]*$/.test(name) || KEPT_ATTRIBUTES.test(name)) {
      throw new AppError('invalidInput', { detail: `the attribute ${name} cannot be set` })
    }
    // One at a time, as each moves what comes after it.
    return applyEdits(source, [setAttribute(source, fragmentRoot(source), name, value)])
  }, copy)
}

/**
 * Adds a copy at the end of a page's main element, or of its body, or where place says. Returns
 * the page and the copy's id attribute, which what opens it has to name.
 */
export function insertCopy(
  page: string,
  system: string,
  name: string,
  variant?: string,
  words: Record<string, string> = {},
  place: Place = {},
  attributes: Record<string, string> = {},
) {
  const template = templateOf(readComponent(system, name), variant)
  const at = placeIn(page, place)
  const version = readIndex(system)[name]?.version ?? 1
  const filled = withWords(render(template, { name, version, variant }), words)
  const copy = ownKey(withAttributes(addKeys(ownIds(filled, page)), attributes), page, name)
  return { page: applyEdits(page, [{ start: at, end: at, text: `${copy}\n` }]), id: attr(fragmentRoot(copy), 'id') }
}

/**
 * Whether an element is a copy of a component: marked as one, or written by hand with its name or
 * a class of its outermost element.
 */
function copyTest(name: string, parsed: Parsed, css: string) {
  const root = parsed.variants.length ? fragmentRoot(templateOf(parsed)) : null
  const own = new Set(ownedClasses(css))
  const outer = root ? classes(root).filter((c) => own.has(c)) : []
  return (el: Element) => {
    const marked = attr(el, 'data-map-component')
    if (marked) return marked === name
    return attr(el, 'data-component') === name || classes(el).some((c) => outer.includes(c))
  }
}

/** Every component of the system, with its copies in a project. */
export function listComponents(system: string, project: string | null): ComponentInfo[] {
  const index = readIndex(system)
  const pages = project
    ? listFiles(project, 'features').flatMap((f) => {
        const screen = /^features\/([^/]+)\/\1\.html$/.exec(f)?.[1]
        return screen ? [{ screen, elements: bodyElements(fs.readFileSync(path.join(project, f), 'utf8')) }] : []
      })
    : []
  return componentNames(system).map((name) => {
    const parsed = parsePage(readPart(system, name, 'html'), name)
    const css = readPart(system, name, 'css')
    const isCopy = copyTest(name, parsed, css)
    return {
      name,
      version: index[name]?.version ?? 1,
      description: parsed.description,
      classes: ownedClasses(css),
      variants: parsed.variants.map(({ id, title }) => ({ id, title })),
      states: statesOf(css, parsed),
      copies: pages.flatMap(({ screen, elements }) =>
        elements.filter(isCopy).map((el) => ({
          screen,
          id: attr(el, 'data-map-id') ?? '',
          text: textOf(el).slice(0, 60),
          variant: attr(el, 'data-map-variant'),
        })),
      ),
    }
  })
}
