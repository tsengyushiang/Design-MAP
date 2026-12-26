import fs from 'node:fs'
import path from 'node:path'
import { finished } from '../../shared/parts.ts'
import type { ChangeKind, Changes } from '../../shared/types.ts'
import { attr, bodyElements, childElements, signature } from '../lib/html.ts'
import { beforeFiles, readBefore } from './before.ts'
import { readMap } from './map.ts'
import { listPrompts } from './prompts.ts'
import { screenNames, screenPath } from './screens.ts'

/**
 * What the last message changed, told from the files alone: nothing is rendered, so that asking
 * costs little. What a change of a shared file looks like is not known, only which screens use it.
 */

/** The files pages share. */
const SHARED = /^(styles|components|project-components|assets|fonts)\//

/**
 * The IDs of the elements that are new (not what is inside them), whose words or attributes differ,
 * or that held one that is gone.
 */
export function changedElements(was: string, now: string): string[] {
  const read = (source: string) =>
    new Map(
      bodyElements(source).flatMap((el) => {
        const id = attr(el, 'data-map-id')
        const held = childElements(el).flatMap((child) => attr(child, 'data-map-id') ?? [])
        return id ? [[id, { look: signature(el), held }] as const] : []
      }),
    )
  const [before, after] = [read(was), read(now)]
  const found = [...after].filter(
    ([id, el]) => before.get(id)?.look !== el.look || before.get(id)!.held.some((child) => !after.has(child)),
  )
  const inside = new Set(found.flatMap(([id, el]) => (before.has(id) ? [] : el.held)))
  // In document order, so what is inside a new element follows it.
  for (const [id, el] of after) if (inside.has(id)) el.held.forEach((child) => inside.add(child))
  return found.map(([id]) => id).filter((id) => !inside.has(id))
}

const text = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')

/** How a source names a file: by its last folder too, as components share their file names. */
const named = (source: string, file: string) => {
  const name = file.split('/').slice(-2).join('/')
  return source.includes(name) || source.includes(encodeURI(name))
}

/** Which of the shared files a screen is shown with, by its own files and what they link. */
function uses(root: string, screen: string, shared: string[]) {
  const folder = path.join(root, path.dirname(screenPath(screen)))
  const own = fs.existsSync(folder)
    ? fs
        .readdirSync(folder)
        .filter((file) => /\.(html|css|js)$/.test(file))
        .map((file) => text(path.join(folder, file)))
        .join('\n')
    : ''
  // A style sheet or script names images and fonts in turn.
  const linked = [...own.matchAll(/(?:href|src)="(?:\.\.\/)*([^"]+\.(?:css|js))"/g)]
    .map(([, file]) => text(path.join(root, file)))
    .join('\n')
  return shared.filter((file) => named(own, file) || named(linked, file))
}

/** When the message was sent and what its agent said it did. */
function message(root: string) {
  const turn = readBefore(root)?.turn
  const record = listPrompts(root).findLast((r) => r.turn === turn)
  const summary = record?.calls.findLast(finished)?.label
  return { ...(record && { time: record.time }), ...(summary && { summary }) }
}

/** The screens the last message that changed any has changed, or may have. */
export function changedScreens(root: string): Changes {
  const before = readBefore(root)
  if (!before) return { screens: [], unchanged: 0 }
  const declared = readMap(root).states ?? {}
  const touched = Object.keys(before.files)
  const shared = touched.filter((file) => SHARED.test(file))
  const all = screenNames(root)
  const screens = all.flatMap((screen) => {
    const page = screenPath(screen)
    const made = before.files[page] === false
    const added = (declared[screen] ?? []).filter((s) => before.states[screen]?.includes(s.name))
    const what = new Set<ChangeKind>()
    let elements: string[] = []
    if (!made) {
      const folder = `${path.posix.dirname(page)}/`
      for (const file of touched.filter((f) => f.startsWith(folder) && f !== page)) {
        what.add(file.endsWith('.css') ? 'style' : file.endsWith('.js') ? 'script' : 'content')
      }
      if (before.files[page]) {
        const [was, now] = [text(path.join(beforeFiles(root), page)), text(path.join(root, page))]
        elements = changedElements(was, now)
        const plain = (source: string) => source.replace(/ data-map-[a-z-]+="[^"]*"/g, '')
        if (elements.length || plain(was) !== plain(now)) what.add('content')
      }
      if (uses(root, screen, shared).length) what.add('shared')
    }
    if (!made && !what.size && !added.length) return []
    const states = [{ name: '' }, ...added.map(({ name }) => ({ name, ...(!made && { added: true }) }))]
    return [
      {
        screen,
        ...(made && { made }),
        what: [...what],
        states: states.map((s) => ({ ...s, ...(elements.length && { elements }) })),
      },
    ]
  })
  return { screens, unchanged: all.length - screens.length, ...message(root) }
}
