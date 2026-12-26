import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { SystemItem } from '../../shared/types.ts'
import { config } from '../config.ts'
import { componentComments, listComments, withImplemented } from '../services/comments.ts'
import { readMap } from '../services/map.ts'
import { AppError } from '../lib/errors.ts'
import { attr, bodyElements, childElements, signature } from '../lib/html.ts'
import { screenNames, screenPath } from '../services/screens.ts'
import { isProject, projectRoot } from '../services/project.ts'
import { keepBefore, renderedFiles } from '../services/before.ts'
import { amendCall, listPrompts, recordCall, recordFailure } from '../services/prompts.ts'
import { guarded } from '../services/seen.ts'
import { isSystemFile } from '../services/system.ts'
import { changedSince, snapshot } from '../services/snapshot.ts'
import { closeTurns, withMessage } from '../services/turns.ts'
import { current, inProject, isOpen, notify, sync } from '../services/workspace.ts'
import { contextActions } from './context.ts'
import { define, type Action } from './define.ts'
import { designActions } from './design.ts'
import { systemActions } from './system.ts'
import { projectActions } from './project.ts'
import { reviewActions } from './review.ts'

export const actions: Record<string, Action> = {
  ...projectActions,
  ...designActions,
  ...systemActions,
  ...reviewActions,
  ...contextActions,
  // For the charts, which show the tools nobody called too. A call that only lists the projects
  // belongs to none, so it is never recorded and cannot be counted.
  list_tool_names: define('The tools agents can call, of those that are recorded', {}, () =>
    Object.keys(actions).filter((name) => actions[name].mcp && name !== 'list_projects'),
  ),
}

/** Tools that change nothing. */
const READS = /^(list_|get_|read_|check_)/

/** get_prompt reads too, but takes the comments it gives. */
export const onlyReads = (name: string) => READS.test(name) && name !== 'get_prompt'

/** Tools that name the project themselves. All others get a `project` argument from agents. */
const NAMED: Record<string, string> = { create_project: 'path', import_project: 'project' }
/** What can be done with a project that is not there yet. */
const BEFORE_IT_EXISTS = /^(create_project|import_project|get_context)$/

/** Reads of the design system, which need no project when they ask for it. */
export const SYSTEM_READS = /^(list_tokens|get_terminology|list_components|get_component)$/

/** Writes of the design system, which need no project either; they are recorded with the system. */
const SYSTEM_WRITES = /^(add_token|update_token|save_tokens|save_terminology|update_component|delete_component)$/
const writesSystem = (name: string, said: unknown) =>
  SYSTEM_WRITES.test(name) ||
  (name === 'create_component' && (said as { scope?: unknown } | undefined)?.scope === 'system')
/** Tools that can be called without naming a project. */
export const PROJECT_OPTIONAL = (name: string) =>
  SYSTEM_READS.test(name) || SYSTEM_WRITES.test(name) || name === 'create_component' || name === 'report_done'

/** The argument of a tool that says which project it is for, if it needs one. */
export const projectArgument = (name: string) => (name === 'list_projects' ? null : (NAMED[name] ?? 'project'))

/** The comments that show as implemented, on screens and on components. */
function implemented(root: string): string[] {
  try {
    const screens = withImplemented(
      root,
      listComments(root).filter((c) => !c.component),
    )
    return [...screens, ...componentComments(root), ...componentComments(config.systemDir)]
      .filter((c) => c.implemented)
      .map((c) => c.id)
  } catch {
    // A broken file says nothing of comments; it must not fail the call.
    return []
  }
}

/** The comments on the design system, by whether they still wait, and those carried out. */
function systemComments() {
  try {
    const all = componentComments(config.systemDir)
    return {
      waiting: all.filter((c) => c.status === 'open').map((c) => c.id),
      done: all.filter((c) => c.implemented).map((c) => c.id),
    }
  } catch {
    return { waiting: [], done: [] }
  }
}

/** Of each element on the screens: what it looks like, and which elements it holds. */
function screenElements(root: string) {
  const found = new Map<string, { look: string; held: string[] }>()
  for (const name of screenNames(root)) {
    for (const el of bodyElements(fs.readFileSync(path.join(root, screenPath(name)), 'utf8'))) {
      const id = attr(el, 'data-map-id')
      const held = childElements(el).flatMap((child) => attr(child, 'data-map-id') ?? [])
      if (id) found.set(id, { look: signature(el), held })
    }
  }
  return found
}

/** The elements added or changed, and those something was taken out of. */
function changedElements(before: ReturnType<typeof screenElements>, after: ReturnType<typeof screenElements>) {
  return [...after]
    .filter(([id, el]) => before.get(id)?.look !== el.look || before.get(id)!.held.some((child) => !after.has(child)))
    .map(([id]) => id)
    .slice(0, 300)
}

/** Arguments that ask a read for a part only. */
const NARROWING = ['element', 'screen', 'group', 'parts', 'detail']

/** Adds to the record of a call what is known once its answer is put together. */
export type Amend = (seen: Parameters<typeof amendCall>[2]) => void

/** Runs a call of an agent on the project it names, and records it under the message it came from. */
function runForAgent(
  name: string,
  args: unknown,
  parsed: object,
  run: () => unknown,
  recorded?: (amend: Amend) => void,
): unknown {
  const given = (args ?? {}) as Record<string, unknown>
  const { prompt, replyingTo } = given
  if (typeof prompt !== 'string' || !prompt.trim()) throw new AppError('promptNeeded')
  // Asked for on every call, empty or not, so that an agent has to think of it.
  if (typeof replyingTo !== 'string') throw new AppError('replyNeeded')
  const argument = projectArgument(name)
  const value = argument ? given[argument] : undefined
  const reads = SYSTEM_READS.test(name) && (parsed as { scope?: string }).scope === 'system'
  // Of the design system alone, named by no project.
  const ofSystem =
    !value &&
    (reads ||
      writesSystem(name, parsed) ||
      (name === 'report_done' &&
        listPrompts(config.systemDir).some(
          (r) => r.prompt === prompt && (r.replyingTo ?? '') === replyingTo.trim().slice(0, 4000),
        )))
  if (!ofSystem && argument && (typeof value !== 'string' || !value)) throw new AppError('projectNeeded', { argument })
  const dir = argument && !ofSystem ? projectRoot(config.dataDir, value as string) : null
  const exists = !!dir && isProject(dir)
  if (dir && !exists && !BEFORE_IT_EXISTS.test(name)) throw new AppError('noProject', { name: value as string }, 404)

  return inProject(exists ? dir : null, () => {
    const project = isOpen() ? current() : null
    // Where the record, and what the message has read, are kept.
    const home = project ?? (ofSystem ? config.systemDir : null)
    const before = project ? snapshot(project) : new Map<string, string>()
    const said = parsed as Record<string, unknown>
    const rendered = project && !READS.test(name) ? renderedFiles(project) : undefined
    const elements = project && !READS.test(name) ? screenElements(project) : undefined
    const statesOf = () =>
      name === 'set_states' && isOpen() ? (readMap(current()).states?.[said.screen as string] ?? []) : []
    const states = new Set(statesOf().map((state) => JSON.stringify(state)))
    // Looked up before the call too: a removed step is gone after it.
    const step = (id: unknown) =>
      isOpen() && name.endsWith('_interaction') ? readMap(current()).interactions.find((i) => i.id === id) : undefined
    const removed = step(said.id)
    // Several steps added at once are told as the first and how many more.
    let more = ''
    // What this call brings about, to be told with its message.
    const changes = !!home && !READS.test(name)
    const done = new Set(changes ? implemented(home) : [])
    // Also get_prompt, which takes comments, though it changes no file.
    const touches = !!home && (!READS.test(name) || name === 'get_prompt')
    const systemBefore = touches ? snapshot(config.systemDir) : undefined
    const commented = touches ? systemComments() : undefined
    const takeIn = () => void (isOpen() && !READS.test(name) && sync())
    let result: unknown
    if (home) {
      const message = JSON.stringify([prompt, replyingTo.trim()])
      result = guarded(message, home, name, said, run, takeIn)
    } else {
      result = run()
      takeIn()
    }
    // A project made by the call is there only now. Reading the system alone is not recorded.
    const root = isOpen() ? current() : ofSystem && !reads ? config.systemDir : null
    if (root) {
      const ids = (result as { ids?: string[] } | undefined)?.ids ?? []
      if (ids.length > 1) more = ` +${ids.length - 1}`
      const about = removed ?? step(ids[0] ?? (result as { interaction?: { id: string } } | undefined)?.interaction?.id)
      const several = Array.isArray(said.files) && name === 'read_file' ? (said.files as string[]) : undefined
      const target =
        several?.[0] ??
        ['file', 'screen', 'name', 'element', 'id'].map((k) => said[k]).find((v) => typeof v === 'string')
      // Both names, so that the app can follow what a person is looking at.
      const to = name === 'rename_screen' ? (said.to as string) : undefined
      const what = about
        ? {
            target: about.id,
            label: `${about.from}：${about.description || about.elementText || about.trigger}${more}`,
          }
        : name === 'report_done'
          ? { label: said.summary as string, ...(said.more === true && { more: true }) }
          : name === 'sync_design_system'
            ? { synced: (result as { changed: SystemItem[] }).changed }
            : {
                target: target as string | undefined,
                ...(to && { to, label: `${target as string} → ${to}` }),
                ...(several && several.length > 1 && { label: several.join(', ') }),
              }
      // Set only when the call was about the design system.
      let system: string[] | undefined
      if (systemBefore && commented) {
        const files = changedSince(systemBefore, config.systemDir).filter(isSystemFile)
        const now = systemComments()
        const taken = commented.waiting.some((id) => !now.waiting.includes(id))
        const handled = now.done.some((id) => !commented.done.includes(id))
        // Without a project the call can only be about the system, changed or not.
        if (files.length || taken || handled || (!project && writesSystem(name, parsed))) system = files
      }
      const altered = elements ? changedElements(elements, screenElements(root)) : []
      const declared = statesOf()
        .filter((state) => !states.has(JSON.stringify(state)))
        .map((state) => state.name)
      // The message's own turn tells it apart from the same words sent again later.
      const turn = typeof given.turn === 'string' ? given.turn : JSON.stringify([prompt, replyingTo.trim()])
      if (rendered && root === project)
        keepBefore(root, turn, rendered, { screen: said.screen as string, names: declared })
      const entry = recordCall(
        root,
        { prompt, replyingTo: replyingTo.trim(), turn: typeof given.turn === 'string' ? given.turn : undefined },
        name,
        what,
        root === config.systemDir ? [] : changedSince(before, root),
        changes ? [...new Set(implemented(root))].filter((id) => !done.has(id)) : [],
        system,
        {
          // As the agent gets it.
          size: (typeof result === 'string' ? result : JSON.stringify(result ?? null)).length,
          narrowed: READS.test(name) && NARROWING.some((key) => said[key] !== undefined && said[key] !== false),
          elements: altered,
          states: declared,
        },
      )
      recorded?.((seen) => amendCall(root, entry, seen))
      if (name === 'report_done' && !said.more) closeTurns(prompt, replyingTo)
    }
    return result
  })
}

/**
 * Keeps a failed call with the project it named, or with the open one when it named none, so that
 * people can see where their agent got stuck.
 */
function keepFailure(name: string, args: unknown, error: unknown) {
  // The message was not passed as asked, or the server was restarted: the agent sends it again and
  // nothing is stuck.
  if (error instanceof AppError && /^(unknownTurn|promptNeeded|replyNeeded)$/.test(error.code)) return
  try {
    const argument = projectArgument(name)
    const value = argument ? (args as Record<string, unknown> | undefined)?.[argument] : undefined
    let root: string | null = null
    try {
      if (typeof value === 'string' && value) root = projectRoot(config.dataDir, value)
    } catch {
      // A name that cannot be a project.
    }
    if (!value && writesSystem(name, args)) root = config.systemDir
    // One that names a project which is not there belongs to none: not to the one that is open.
    else if (value && !(root && isProject(root))) return
    else if (!value) root = isOpen() ? current() : null
    if (!root) return
    const said = error instanceof Error ? error.message : String(error)
    // Errors other than ours can name folders of the server.
    recordFailure(root, args, name, error instanceof AppError ? said : said.replace(/'\/[^']*'/g, '…'))
    notify()
  } catch (failed) {
    console.error('Could not keep a failed call:', failed)
  }
}

/**
 * A client with an earlier list of the tools sends what it does not know of as text: an object or
 * a list written as JSON is taken as what it says.
 */
function decoded(name: string, args: unknown): unknown {
  if (!Object.hasOwn(actions, name) || !args || typeof args !== 'object') return args
  const { properties = {} } = z.toJSONSchema(actions[name].input, { io: 'input' }) as {
    properties?: Record<string, { type?: string; anyOf?: { type?: string }[] }>
  }
  const next = { ...(args as Record<string, unknown>) }
  for (const [key, { type, anyOf }] of Object.entries(properties)) {
    const value = next[key]
    const nested = [type, ...(anyOf ?? []).map((a) => a.type)].some((t) => t === 'object' || t === 'array')
    if (type === 'boolean' && (value === 'true' || value === 'false')) next[key] = value === 'true'
    if (!nested || typeof value !== 'string') continue
    try {
      const found: unknown = JSON.parse(value)
      if (found && typeof found === 'object') next[key] = found
    } catch {
      // Left as it is, to be refused or taken as text.
    }
  }
  return next
}

/** Runs one action for the app or an agent, and keeps what an agent could not do. */
export function runAction(
  name: string,
  args: unknown,
  source: 'app' | 'mcp',
  recorded?: (amend: Amend) => void,
): unknown {
  let given = args
  try {
    if (source === 'mcp') given = decoded(name, withMessage(args))
    return perform(name, given, source, recorded)
  } catch (error) {
    if (source === 'mcp') keepFailure(name, given, error)
    throw error
  }
}

/** Runs the action, then records what it changed. */
function perform(name: string, args: unknown, source: 'app' | 'mcp', recorded?: (amend: Amend) => void): unknown {
  const action = Object.hasOwn(actions, name) ? actions[name] : undefined
  if (!action || (source === 'mcp' && !action.mcp)) throw new AppError('unknownAction', {}, 404)
  const parsed = action.input.safeParse(args ?? {})
  if (!parsed.success) throw new AppError('invalidInput', { detail: z.prettifyError(parsed.error) })
  const run = () => action.run(parsed.data as never, source)
  const result = source === 'mcp' ? runForAgent(name, args, parsed.data, run, recorded) : run()
  // What the app only looks up changes nothing: telling of it would have every tab read again.
  if (source === 'mcp' || !onlyReads(name)) {
    if (source === 'app' && isOpen()) sync()
    // The design system can change with no project open.
    notify()
  }
  return result ?? null
}
