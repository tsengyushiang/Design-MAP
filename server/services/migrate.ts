import fs from 'node:fs'
import path from 'node:path'
import { listFiles, readJson, writeAtomic, writeJson } from '../lib/files.ts'
import {
  applyEdits,
  attr,
  bodyElements,
  descendants,
  fragmentRoot,
  inner,
  setAttribute,
  textOf,
  type Edit,
} from '../lib/html.ts'
import { addKeys, componentFile, componentNames, render, type Parts } from './components.ts'
import { writeMap } from './map.ts'
import {
  demoPage,
  linkStyles,
  modalScript,
  modalStyles,
  modalVariants,
  projectFiles,
  type DemoVariant,
} from './templates.ts'
import type { Comment, Interaction } from '../../shared/types.ts'

/**
 * Projects and design systems made by earlier releases had one style sheet, components as
 * single files, screens/ and clicks that only the preview simulated. These turn them into
 * folders with real CSS and JavaScript.
 */
const OLD_STYLES = 'styles/components.css'
const BASE = 'styles/base.css'

/** Top-level rules of a style sheet, comments left out. */
export function rules(css: string): string[] {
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

const firstClass = (rule: string) => /\.(-?[_a-zA-Z][\w-]*)/.exec(rule.slice(0, rule.indexOf('{')))?.[1]

/** `.input` belongs to the field, and `.button-danger` to the button. */
function componentOf(name: string, all: Set<string>): string {
  if (name === 'input') return 'field'
  const prefix = name.split('-')[0]
  const found = prefix !== name && all.has(prefix) ? prefix : name
  return found
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/** What the built-in components look like. Others are shown as a box with their class. */
const SHAPES: Record<string, string> = {
  button: '<button class="button" type="button" data-map-key="button" data-map-prop="label">Button</button>',
  tab: '<button class="button tab" type="button" aria-selected="true" data-map-key="tab" data-map-prop="label">Tab</button>',
  field:
    '<label class="field"><span data-map-prop="label">Name</span> <input class="input" type="text" data-map-key="input"></label>',
  card: '<section class="card" data-map-prop="content"><p>Content</p></section>',
  table:
    '<table class="table" data-map-prop="rows"><tr><th>Name</th><th>Email</th></tr><tr data-map-item="alex"><td>Alex</td><td>alex@example.com</td></tr></table>',
}

function variantsOf(name: string, css: string): DemoVariant[] {
  const shape = SHAPES[name] ?? `<div class="${name}" data-map-prop="content">${name}</div>`
  const modifiers = [...new Set([...css.matchAll(new RegExp(`\\.${name}-([\\w-]+)`, 'g'))].map((m) => m[1]))]
  return [
    { id: 'default', title: 'Default', template: shape, extra: [] },
    ...modifiers.map((m) => ({
      id: m,
      title: m[0].toUpperCase() + m.slice(1),
      template: shape.replace(/class="([^"]*)"/, `class="$1 ${name}-${m}"`),
      extra: [],
    })),
  ]
}

/** Creates a component that the system does not have yet. */
export function addComponent(system: string, name: string, variants: DemoVariant[], parts: Parts) {
  const file = (e: 'html' | 'css' | 'js') => path.join(system, componentFile(system, name, e))
  if (fs.existsSync(file('html'))) return
  const description = parts.description ?? ''
  writeAtomic(
    file('html'),
    demoPage(name, { description, stateKeys: name === 'modal' ? { open: 'open' } : {}, variants }),
  )
  if (parts.css) writeAtomic(file('css'), parts.css)
  if (parts.js) writeAtomic(file('js'), parts.js)
}

/** Splits one style sheet into the base styles and a folder for each component. */
export function splitStyles(system: string, css: string) {
  const all = rules(css)
  const firsts = new Set(all.flatMap((r) => firstClass(r) ?? []))
  const groups = new Map<string, string[]>()
  const base: string[] = []
  for (const rule of all) {
    const name = firstClass(rule)
    const component = name ? componentOf(name, firsts) : ''
    if (component) groups.set(component, [...(groups.get(component) ?? []), rule])
    else base.push(rule)
  }
  writeAtomic(path.join(system, BASE), `${base.join('\n\n')}\n`)
  for (const [name, own] of groups) {
    const styles = `${own.join('\n\n')}\n`
    addComponent(system, name, variantsOf(name, styles), { css: styles })
  }
}

/** Base styles of earlier releases leave links in the browser's colours. */
function colourLinks(system: string): boolean {
  const file = path.join(system, BASE)
  if (!fs.existsSync(file)) return false
  const css = fs.readFileSync(file, 'utf8')
  // Whoever styles links already keeps what they wrote.
  const styled = rules(css).some((r) =>
    r
      .slice(0, r.indexOf('{'))
      .split(',')
      .some((selector) => /^\s*a(:[\w-]+)*\s*$/.test(selector)),
  )
  if (styled) return false
  writeAtomic(file, `${css.trimEnd()}\n\n${linkStyles}`)
  return true
}

/** Returns whether the system had to be changed. */
export function migrateSystem(system: string): boolean {
  let changed = false
  const flat = listFiles(system, 'components').filter((f) => /^components\/[^/]+\.html$/.test(f))
  // Flat components first: their markup is the real one, not a guess from the styles.
  for (const file of flat) {
    const name = path.basename(file, '.html')
    const template = addKeys(fs.readFileSync(path.join(system, file), 'utf8').trim())
    addComponent(system, name, [{ id: 'default', title: 'Default', template, extra: [] }], {})
    fs.rmSync(path.join(system, file))
    changed = true
  }
  const old = path.join(system, OLD_STYLES)
  if (fs.existsSync(old)) {
    const css = fs.readFileSync(old, 'utf8')
    splitStyles(system, css)
    // A component that came as a file has no styles of its own yet.
    for (const name of componentNames(system)) {
      const own = path.join(system, componentFile(system, name, 'css'))
      const mine = rules(css).filter((r) => componentOf(firstClass(r) ?? '', new Set()) === name)
      if (!fs.existsSync(own) && mine.length) writeAtomic(own, `${mine.join('\n\n')}\n`)
    }
    fs.rmSync(old)
    changed = true
  }
  if (!componentNames(system).includes('modal')) {
    addComponent(system, 'modal', modalVariants, {
      description: 'A dialog over the page. Every modal uses it.',
      css: modalStyles,
      js: modalScript,
    })
    changed = true
  }
  return colourLinks(system) || changed
}

/* ---- Projects ---- */

interface OldStep {
  id: string
  from: string
  element: string
  type: string
  to: string
  targets?: string[]
  description?: string
}

interface OldMap {
  start?: string
  screens?: { id: string; kind: string }[]
  interactions?: OldStep[]
}

const REGIONS = ['hide', 'show', 'toggle']

/** What the preview used to do for a click, as the script of a feature. */
function script(actions: Record<string, [string, string[]][]>): string {
  return `/* Interactions of this feature. */
(function () {
  var BLOCKS = ${JSON.stringify(actions)}

  document.addEventListener('click', function (event) {
    var link = event.target.closest('[data-href]')
    if (link) {
      event.preventDefault()
      location.href = link.getAttribute('data-href')
      return
    }
    var trigger = event.target.closest('[data-action]')
    if (!trigger) return
    if (trigger.classList.contains('tab')) {
      Array.prototype.forEach.call(trigger.parentElement.querySelectorAll(':scope > .tab'), function (tab) {
        tab.setAttribute('aria-selected', String(tab === trigger))
      })
    }
    var steps = BLOCKS[trigger.getAttribute('data-action')] || []
    steps.forEach(function (step) {
      step[1].forEach(function (name) {
        var block = document.querySelector('[data-block="' + name + '"]')
        if (block) block.hidden = step[0] === 'hide' || (step[0] === 'toggle' && !block.hidden)
      })
    })
  })
})()
`
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')

const rewrite = (source: string, screens: string[]) =>
  source
    .replace(/[ \t]*<link[^>]*href="\.\.\/styles\/components\.css"[^>]*>\n?/g, '')
    .replace(/(href|src)="\.\.\/(styles|assets|components)\//g, '$1="../../$2/')
    .replace(/href="(?:\.\.\/screens\/)?([^"/#?]+)\.html/g, (all, name: string) =>
      screens.includes(decodeURIComponent(name)) ? `href="../${name}/${name}.html` : all,
    )

/** A modal that used to be a screen of its own, as a copy of the modal component. */
function modalFrom(screen: string, source: string, id: string): string {
  const elements = bodyElements(source)
  const main = elements.find((e) => e.tagName === 'main') ?? elements[0]
  const heading = descendants(main).find((e) => /^h[1-3]$/.test(e.tagName))
  let body = inner(source, main)
  if (heading)
    body = body.replace(
      source.slice(heading.sourceCodeLocation!.startOffset, heading.sourceCodeLocation!.endOffset),
      '',
    )
  const title = heading ? inner(source, heading) : screen
  const close = `<button class="button button-secondary" type="button" data-close data-map-key="close">Close</button>`
  const filled = `<div><h2 data-map-prop="title">${title}</h2><div data-map-prop="body">${body}</div><div data-map-prop="actions">${close}</div></div>`
  return render(
    modalVariants[0].template,
    { name: 'modal', version: 0 },
    { source: filled, el: fragmentRoot(filled) },
  ).replace('id="example-modal"', `id="${id}"`)
}

/** Keys for everything that can be acted on. */
function keyPage(source: string): string {
  const elements = bodyElements(source)
  const used = new Set(elements.flatMap((e) => attr(e, 'data-map-key') ?? []))
  const edits: Edit[] = []
  for (const el of elements) {
    const acts =
      ['button', 'select', 'textarea', 'input', 'summary'].includes(el.tagName) ||
      (el.tagName === 'a' && attr(el, 'href') !== undefined) ||
      attr(el, 'data-action') !== undefined ||
      attr(el, 'data-open') !== undefined
    if (!acts || attr(el, 'data-map-key') !== undefined || attr(el, 'type') === 'hidden') continue
    const base = slug(textOf(el) || attr(el, 'name') || '').slice(0, 20) || el.tagName
    let key = base
    for (let n = 2; used.has(key); n++) key = `${base}-${n}`
    used.add(key)
    edits.push(setAttribute(source, el, 'data-map-key', key))
  }
  return applyEdits(source, edits)
}

export const needsMigration = (project: string) => fs.existsSync(path.join(project, 'screens'))

/** Moves a project of an earlier release to feature folders. Returns whether it did. */
export function migrateProject(project: string): boolean {
  if (!needsMigration(project)) return false
  const oldMap = readJson<OldMap>(path.join(project, 'map.json'), {})
  const links = oldMap.interactions ?? []
  const names = listFiles(project, 'screens').flatMap((f) => /^screens\/([^/]+)\.html$/.exec(f)?.[1] ?? [])
  const read = (name: string) => fs.readFileSync(path.join(project, 'screens', `${name}.html`), 'utf8')
  // A modal that something opens moves into the screens that open it.
  const modals = names.filter(
    (n) =>
      oldMap.screens?.find((s) => s.id === n)?.kind === 'modal' &&
      links.some((l) => l.type === 'open-modal' && l.to === n && l.from !== n),
  )
  const screens = names.filter((n) => !modals.includes(n))
  const steps: Interaction[] = []
  /** Modal screen to the screen that holds it, and the element that now stands for it. */
  const moved = new Map<string, { screen: string; root: string }>()

  for (const name of screens) {
    let source = rewrite(read(name), screens)
    const opened = new Map<string, string>()
    const pending = [name]
    const mine: OldStep[] = []
    // The screen and every modal it opens, and those they open.
    for (let i = 0; i < pending.length; i++) {
      for (const link of links.filter((l) => l.from === pending[i])) {
        mine.push(link)
        if (link.type !== 'open-modal' || !modals.includes(link.to) || pending.includes(link.to)) continue
        pending.push(link.to)
        const id = `modal-${slug(link.to)}`
        const modal = modalFrom(link.to, rewrite(read(link.to), screens), id)
        const root = attr(fragmentRoot(modal), 'data-map-id')!
        const at = source.lastIndexOf('</body>')
        source = `${source.slice(0, at)}  ${modal}\n${source.slice(at)}`
        opened.set(link.to, root)
        if (!moved.has(link.to)) moved.set(link.to, { screen: name, root })
      }
    }

    const actions: Record<string, [string, string[]][]> = {}
    const blocks = new Map<string, string>()
    const mark = (elementId: string, attribute: string, value: string) => {
      const el = bodyElements(source).find((e) => attr(e, 'data-map-id') === elementId)
      if (el) source = applyEdits(source, [setAttribute(source, el, attribute, value)])
      return el
    }
    const grouped = Map.groupBy(mine, (l) => (REGIONS.includes(l.type) ? l.element : l.id))
    for (const group of grouped.values()) {
      const [first] = group
      const base = { id: first.id, from: name, element: first.element, trigger: 'click' as const, notes: '', order: 0 }
      if (REGIONS.includes(first.type)) {
        actions[first.id] = REGIONS.flatMap((type) =>
          group
            .filter((l) => l.type === type)
            .map((l): [string, string[]] => [
              type,
              (l.targets ?? []).map((target) => {
                const block = blocks.get(target) ?? `b${blocks.size + 1}`
                blocks.set(target, block)
                mark(target, 'data-block', block)
                return block
              }),
            ]),
        )
        mark(first.element, 'data-action', first.id)
        const description = first.description || `Changes what is shown`
        steps.push({ ...base, type: 'update', to: name, description })
      } else if (opened.has(first.to)) {
        mark(first.element, 'data-open', `modal-${slug(first.to)}`)
        const description = first.description || `The ${first.to} dialog opens`
        steps.push({ ...base, type: 'open-modal', to: name, target: opened.get(first.to), description })
      } else if (screens.includes(first.to)) {
        const href = `../${encodeURIComponent(first.to)}/${encodeURIComponent(first.to)}.html`
        const el = bodyElements(source).find((e) => attr(e, 'data-map-id') === first.element)
        mark(first.element, el?.tagName === 'a' ? 'href' : 'data-href', href)
        steps.push({ ...base, type: 'navigate', to: first.to, description: first.description || `Opens ${first.to}` })
      }
    }
    source = keyPage(source)
    const folder = path.join(project, 'features', name)
    writeAtomic(path.join(folder, `${name}.html`), source)
    const needsScript = Object.keys(actions).length || source.includes('data-href=')
    if (needsScript) writeAtomic(path.join(folder, `${name}.js`), script(actions))
  }

  // Comments follow their elements into the screen that now holds them.
  const file = path.join(project, '.map', 'comments.json')
  const comments = readJson<Comment[]>(file, [])
  if (comments.length) {
    const next = comments.map((c) => {
      const home = moved.get(c.screen)
      const refs = c.refs?.map((r) => ({ ...r, screen: moved.get(r.screen)?.screen ?? r.screen }))
      if (!home) return { ...c, ...(refs && { refs }) }
      return {
        ...c,
        screen: home.screen,
        ...(c.whole && { elementId: home.root, whole: false }),
        ...(refs && { refs }),
      }
    })
    writeJson(file, next)
  }

  const start = screens.includes(oldMap.start ?? '') ? oldMap.start! : screens.includes('home') ? 'home' : screens[0]
  writeMap(project, { start, interactions: steps.map((s, i) => ({ ...s, order: i + 1 })) })
  const readme = path.join(project, 'README.md')
  if (fs.existsSync(readme) && fs.readFileSync(readme, 'utf8').startsWith('# Rules for agents')) {
    writeAtomic(readme, projectFiles['README.md'])
  }
  fs.rmSync(path.join(project, 'screens'), { recursive: true })
  fs.rmSync(path.join(project, OLD_STYLES), { force: true })
  fs.rmSync(path.join(project, 'components'), { recursive: true, force: true })
  return true
}
