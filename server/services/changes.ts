import path from 'node:path'
import { finished } from '../../shared/parts.ts'
import { stateQuery } from '../../shared/state.ts'
import type { ChangedState, Changes } from '../../shared/types.ts'
import { connect, pageAddress } from './browser.ts'
import { readBefore } from './before.ts'
import { readMap } from './map.ts'
import { listPrompts } from './prompts.ts'
import { screenNames, screenPath } from './screens.ts'
import { revisionOf } from './snapshot.ts'

/** Files whose content the rendering of a page does not tell, only their name. */
const BINARY = /\.(png|jpe?g|gif|webp|avif|ico|svg|woff2?|ttf|otf)$/i

/**
 * One element as the preview tells it: its key and that of its parent, what it holds, how it looks,
 * and where it is inside its parent.
 */
export type Item = [key: string, parent: string, content: string, looks: string, place: string]

/** As the app does in 「全部狀態」: the script of the preview tells how the page renders when asked. */
const print = (files: string[]) => `new Promise((done) => {
  addEventListener('message', ({ data }) => { if (data?.type === 'print') done([data.print, data.uses, data.items]) })
  postMessage({ map: true, print: ${JSON.stringify(files)}, detail: true }, '*')
})`

/**
 * The keys of the elements that render differently: new ones (not what is inside them), those whose
 * words or looks differ, and what held one that is gone. Where nothing but places differ, those
 * that moved inside their parent.
 */
export function differing(was: Item[], now: Item[]): string[] {
  const before = new Map(was.map((item) => [item[0], item]))
  const after = new Map(now.map((item) => [item[0], item]))
  const added = new Set(now.filter(([key]) => !before.has(key)).map(([key]) => key))
  const found = new Set(added)
  const said = new Set<string>()
  for (const [key, , content, looks] of now) {
    const old = before.get(key)
    if (!old) continue
    if (old[2] !== content) said.add(key)
    if (old[2] !== content || old[3] !== looks) found.add(key)
  }
  for (const [key, parent] of was) if (!after.has(key) && after.has(parent)) found.add(parent)
  if (!found.size) {
    for (const item of now) if (before.get(item[0])?.[4] !== item[4]) found.add(item[0])
  }
  if (found.size > 1) found.delete('body')
  return [...found].filter((key) => {
    for (let up = after.get(key)?.[1]; up && up !== 'body'; up = after.get(up)?.[1]) {
      // What only takes on the looks of one around it is framed with that one.
      if (added.has(up) || (found.has(up) && !said.has(key) && !added.has(key))) return false
    }
    return true
  })
}

async function compare(root: string): Promise<Changes> {
  const before = readBefore(root)
  const result: Changes = { screens: [], unchanged: 0, failed: 0 }
  if (!before) return result
  const project = path.basename(root)
  const declared = readMap(root).states ?? {}
  const browser = await connect()
  try {
    const screens = await Promise.all(
      screenNames(root).map(async (screen) => {
        const made = before.files[screenPath(screen)] === false
        // What lies in another screen's folder shows nothing here.
        const touched = Object.keys(before.files).filter(
          (file) => !file.startsWith('features/') || file.startsWith(`features/${screen}/`),
        )
        const assets = touched.filter((file) => BINARY.test(file))
        const states = await Promise.all(
          [{ name: '' }, ...(declared[screen] ?? [])].map(async (state): Promise<ChangedState | undefined> => {
            const { name } = state
            if (made) return { name }
            const added = !!before.states[screen]?.includes(name)
            // A state declared anew shows nothing new where the screen is as it was.
            if (!touched.length) return added ? { name, added, same: true } : undefined
            const query = name ? stateQuery(state) : ''
            try {
              const [now, was] = (await Promise.all(
                ['', '~before/'].map((dir) =>
                  browser.visit(pageAddress(project, dir + screenPath(screen), query), print(assets)),
                ),
              )) as [string, boolean, Item[]][]
              if (now[0] === was[0] && !now[1] && !was[1]) return added ? { name, added, same: true } : undefined
              return { name, ...(added && { added }), elements: differing(was[2], now[2]) }
            } catch (error) {
              console.error(`Not compared: ${screen} ${name}`, error)
              result.failed++
              return undefined
            }
          }),
        )
        return { screen, made, all: states.length, states: states.filter((s) => s !== undefined) }
      }),
    )
    const total = screens.reduce((sum, s) => sum + s.all, 0)
    result.screens = screens
      .filter((s) => s.states.length)
      .map(({ screen, made, states }) => ({ screen, ...(made && { made }), states }))
    result.unchanged = total - result.failed - result.screens.reduce((sum, s) => sum + s.states.length, 0)
  } finally {
    browser.close()
  }
  return result
}

/** Comparing takes the browser a while: kept until something differs. */
const known = new Map<string, { of: string; result: Promise<Changes> }>()

/** When the message was sent and what its agent said it did, which may come after the comparing. */
function message(root: string) {
  const turn = readBefore(root)?.turn
  const record = listPrompts(root).findLast((r) => r.turn === turn)
  const summary = record?.calls.findLast(finished)?.label
  return { ...(record && { time: record.time }), ...(summary && { summary }) }
}

/** The screens and states that render differently than before the last message that changed any. */
export async function changedScreens(root: string): Promise<Changes> {
  const of = `${revisionOf(root)} ${JSON.stringify(readBefore(root))}`
  let entry = known.get(root)
  if (entry?.of !== of) {
    entry = { of, result: compare(root) }
    known.set(root, entry)
    // One that did not work, wholly or in part, is tried again when asked.
    const forget = () => known.get(root) === entry && known.delete(root)
    entry.result.then((r) => r.failed && forget(), forget)
  }
  return { ...(await entry.result), ...message(root) }
}
