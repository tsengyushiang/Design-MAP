import { AppError } from '../lib/errors.ts'
import fs from 'node:fs'
import path from 'node:path'
import { listFiles, readJson, resolveInside, writeAtomic, writeJson } from '../lib/files.ts'
import {
  applyEdits,
  attr,
  bodyElements,
  childElements,
  descendants,
  fragmentRoot,
  inner,
  newId,
  outer,
  setAttribute,
  skeleton,
  textOf,
  type Edit,
  type Element,
} from '../lib/html.ts'
import { screenNames } from './screens.ts'

/** `base` is the component source the copies were last updated from. */
type Index = Record<string, { base: string }>

const indexFile = (root: string) => path.join(root, 'components', 'components.json')
const readIndex = (root: string) => readJson<Index>(indexFile(root), {})

function componentFile(root: string, name: string) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name ?? '')) throw new AppError('badComponentName')
  return resolveInside(root, `components/${name}.html`)
}

/** A component source that can be shared: one element, no JavaScript. */
export function checkComponent(name: string, html: string, root: string) {
  componentFile(root, name)
  fragmentRoot(html)
  if (/<script|\son\w+\s*=/i.test(html)) throw new AppError('componentHasScript')
}

export function getComponent(root: string, name: string): string {
  const file = componentFile(root, name)
  if (!fs.existsSync(file)) throw new AppError('componentNotFound')
  return fs.readFileSync(file, 'utf8')
}

const screenPath = (root: string, screen: string) => path.join(root, 'screens', `${screen}.html`)

function copies(root: string, name: string) {
  return screenNames(root).flatMap((screen) => {
    const source = fs.readFileSync(screenPath(root, screen), 'utf8')
    return bodyElements(source)
      .filter((el) => attr(el, 'data-map-component') === name)
      .map((el) => ({ screen, source, el, id: attr(el, 'data-map-id') ?? '' }))
  })
}

export function listComponents(root: string) {
  const index = readIndex(root)
  return listFiles(root, 'components')
    .filter((f) => f.endsWith('.html'))
    .map((f) => {
      const name = f.slice(11, -5)
      const source = getComponent(root, name)
      const base = index[name]?.base ?? source
      return {
        name,
        outdated: source !== base,
        copies: copies(root, name).map((c) => ({
          screen: c.screen,
          id: c.id,
          text: textOf(c.el).slice(0, 60),
          edited: skeleton(c.el) !== skeleton(fragmentRoot(base)),
        })),
      }
    })
}

/** The component source filled with the props and IDs of an existing copy. */
function render(name: string, template: string, copy?: { source: string; el: Element }): string {
  const props = new Map<string, string>()
  if (copy) {
    for (const el of descendants(copy.el)) {
      const prop = attr(el, 'data-map-prop')
      if (prop !== undefined) props.set(prop, inner(copy.source, el))
    }
  }
  const edits: Edit[] = []
  const walk = (el: Element, old: Element | undefined, root: boolean) => {
    edits.push(setAttribute(template, el, 'data-map-id', (old && attr(old, 'data-map-id')) || newId()))
    if (root) {
      edits.push(setAttribute(template, el, 'data-map-component', name))
      const rev = old && attr(old, 'data-map-rev')
      if (rev) edits.push(setAttribute(template, el, 'data-map-rev', rev))
    }
    const prop = attr(el, 'data-map-prop')
    if (prop !== undefined && props.has(prop)) {
      const { startTag, endTag } = el.sourceCodeLocation!
      if (endTag) edits.push({ start: startTag!.endOffset, end: endTag.startOffset, text: props.get(prop)! })
      return
    }
    const before = old ? childElements(old) : []
    childElements(el).forEach((child, i) =>
      walk(child, before[i]?.tagName === child.tagName ? before[i] : undefined, false),
    )
  }
  const top = fragmentRoot(template)
  walk(top, copy?.el, true)
  return outer(applyEdits(template, edits), fragmentRoot(applyEdits(template, edits)))
}

/** Makes a component out of an element on a screen. */
export function createComponent(root: string, screen: string, elementId: string, name: string) {
  const file = componentFile(root, name)
  if (fs.existsSync(file)) throw new AppError('componentExists')
  if (!screenNames(root).includes(screen)) throw new AppError('screenNotFound')
  const source = fs.readFileSync(screenPath(root, screen), 'utf8')
  const element = bodyElements(source).find((e) => attr(e, 'data-map-id') === elementId)
  if (!element) throw new AppError('elementNotOnScreen')
  if (element.tagName === 'body') throw new AppError('wholePage')
  const clean = outer(source, element).replace(/\s+data-map-(?:id|rev|component)="[^"]*"/g, '')
  writeAtomic(file, `${clean}\n`)
  writeAtomic(screenPath(root, screen), applyEdits(source, [setAttribute(source, element, 'data-map-component', name)]))
  writeJson(indexFile(root), { ...readIndex(root), [name]: { base: `${clean}\n` } })
}

/** Adds a copy at the end of a screen's main element, or of its body. */
export function insertComponent(root: string, name: string, screen: string) {
  const template = getComponent(root, name)
  if (!screenNames(root).includes(screen)) throw new AppError('screenNotFound')
  const source = fs.readFileSync(screenPath(root, screen), 'utf8')
  const all = bodyElements(source)
  const target = all.find((e) => e.tagName === 'main') ?? all[0]
  const at = target?.sourceCodeLocation?.endTag?.startOffset
  if (at === undefined) throw new AppError('noPlaceForComponent')
  writeAtomic(
    screenPath(root, screen),
    applyEdits(source, [{ start: at, end: at, text: `${render(name, template)}\n` }]),
  )
}

/**
 * Updates every copy to the component source. Copies edited by hand are only
 * overwritten when their ID is listed in `overwrite`.
 */
export function updateComponent(root: string, name: string, html?: string, overwrite: string[] = []) {
  const index = readIndex(root)
  const current = getComponent(root, name)
  const base = index[name]?.base ?? current
  const template = html ?? current
  checkComponent(name, template, root)
  const expected = skeleton(fragmentRoot(base))
  const all = copies(root, name)
  const skipped = all.filter((c) => skeleton(c.el) !== expected && !overwrite.includes(c.id))
  for (const screen of new Set(all.map((c) => c.screen))) {
    const source = all.find((c) => c.screen === screen)!.source
    const edits = all
      .filter((c) => c.screen === screen && !skipped.includes(c))
      .map((c) => ({
        start: c.el.sourceCodeLocation!.startOffset,
        end: c.el.sourceCodeLocation!.endOffset,
        text: render(name, template, c),
      }))
    writeAtomic(screenPath(root, screen), applyEdits(source, edits))
  }
  writeAtomic(componentFile(root, name), template)
  writeJson(indexFile(root), { ...index, [name]: { base: template } })
  return {
    updated: all.length - skipped.length,
    skipped: skipped.map((c) => ({ screen: c.screen, id: c.id, current: outer(c.source, c.el), expected: template })),
  }
}
