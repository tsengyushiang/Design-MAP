import fs from 'node:fs'
import path from 'node:path'
import { STATES, STATUSES } from '../../shared/constants.ts'
import type { Comment, CommentRef, Frozen, Interaction, Locator, Version } from '../../shared/types.ts'
import { AppError } from '../lib/errors.ts'
import { readJson, writeJson } from '../lib/files.ts'
import { attr, bodyElements, textOf } from '../lib/html.ts'
import { parsePage, readIndex, readPart } from './components.ts'
import { listVersions } from './history.ts'
import { describeElements, readMap } from './map.ts'
import { startRound } from './rounds.ts'
import { screenNames, screenPath } from './screens.ts'

/** Comments on screens are kept by the project, those on components by the design system. */
const file = (root: string) => path.join(root, '.map', 'comments.json')
export const listComments = (root: string) => readJson<Comment[]>(file(root), [])
const save = (root: string, comments: Comment[]) => writeJson(file(root), comments)

export const isComponentComment = (id: string) => id.startsWith('c')

function find(comments: Comment[], id: string): Comment {
  const found = comments.find((c) => c.id === id)
  if (!found) throw new AppError('requestNotFound', { id })
  return found
}

const nextId = (comments: Comment[], prefix: string) =>
  `${prefix}${Math.max(0, ...comments.map((c) => Number(c.id.slice(1)))) + 1}`

const latestVersion = (root: string) => listVersions(root).at(-1)?.number ?? 1

function checkState(state: string | undefined, known: readonly string[] = STATES): string {
  const states = (state || 'default').split(' ').filter(Boolean)
  if (states.some((s) => !known.includes(s))) throw new AppError('unknownState')
  return states.join(' ') || 'default'
}

export interface NewComment {
  screen?: string
  /** Left out for a request about the whole screen, or for new screens. */
  elementId?: string
  item?: string
  key?: string
  selector?: string
  /** Text of an element that JavaScript made. */
  text?: string
  comment: string
  state?: string
  frozen?: Frozen
  viewport?: string
  reference?: string
  refs?: CommentRef[]
  step?: string
}

export function addComment(root: string, input: NewComment): Comment {
  let { screen = '', elementId, item, key, selector } = input
  if (input.step) {
    const step = readMap(root).interactions.find((i) => i.id === input.step)
    if (!step) throw new AppError('interactionNotFound', {}, 404)
    screen = step.from
    ;({ element: elementId, item, key, selector } = step)
  }
  if (!screenNames(root).includes(screen)) throw new AppError('screenNotFound')
  const elements = bodyElements(fs.readFileSync(path.join(root, screenPath(screen)), 'utf8'))
  // The first element of the body is the body itself.
  const element = elementId ? elements.find((e) => attr(e, 'data-map-id') === elementId) : elements[0]
  const anchor = element && attr(element, 'data-map-id')
  // A step may point at something that is gone. The comment about the step still stands.
  if (!anchor && !input.step) throw new AppError('elementNotOnScreen')
  const inside = !!(item || key || selector)
  const whole = !input.step && !inside && element === elements[0]
  if (!input.comment?.trim()) throw new AppError('emptyComment')
  const comments = listComments(root)
  const comment: Comment = {
    id: nextId(comments, 'r'),
    time: new Date().toISOString(),
    screen,
    elementId: anchor ?? elementId ?? '',
    ...(item && { item }),
    ...(key && { key }),
    ...(selector && { selector }),
    elementText: whole ? '' : (input.text ?? (element && !inside ? textOf(element) : '')).slice(0, 60),
    ...(whole && { whole }),
    ...(input.step && { step: input.step }),
    state: checkState(input.state),
    ...(input.frozen && { frozen: input.frozen }),
    version: latestVersion(root),
    viewport: input.viewport || '1440x900',
    comment: input.comment.trim(),
    status: 'draft',
    ...(input.reference && { reference: input.reference }),
    ...(input.refs?.length && { refs: input.refs }),
  }
  save(root, [...comments, comment])
  return comment
}

export interface NewComponentComment {
  component: string
  variant?: string
  state?: string
  elementId?: string
  frozen?: Frozen
  refs?: CommentRef[]
  key?: string
  selector?: string
  text?: string
  comment: string
  viewport?: string
}

/** A request about a component, seen as one of its variants in one state. */
export function addComponentComment(system: string, input: NewComponentComment): Comment {
  const source = readPart(system, input.component, 'html')
  if (!source) throw new AppError('componentNotFound', {}, 404)
  const parsed = parsePage(source, input.component)
  if (!input.comment?.trim()) throw new AppError('emptyComment')
  const comments = listComments(system)
  const comment: Comment = {
    id: nextId(comments, 'c'),
    time: new Date().toISOString(),
    screen: '',
    elementId: input.elementId ?? '',
    component: input.component,
    variant: input.variant || parsed.variants[0]?.id || 'default',
    ...(input.key && { key: input.key }),
    ...(input.selector && { selector: input.selector }),
    elementText: (input.text ?? '').slice(0, 60),
    state: checkState(input.state, [...STATES, ...Object.keys(parsed.stateKeys)]),
    version: readIndex(system)[input.component]?.version ?? 1,
    viewport: input.viewport || '1440x900',
    comment: input.comment.trim(),
    status: 'draft',
    ...(input.frozen && { frozen: input.frozen }),
    ...(input.refs?.length && { refs: input.refs }),
  }
  save(system, [...comments, comment])
  return comment
}

/**
 * Flags unresolved requests that an agent has worked on: an element on their screen carries
 * the request ID, and it got it in a version made after the request. The version check keeps
 * a reused ID from matching the mark of a deleted request.
 */
export function withHandled(root: string, comments: Comment[], versions: Pick<Version, 'number' | 'requests'>[]) {
  const marks = new Map<string, Set<string | undefined>>()
  const marksOn = (screen: string) => {
    let found = marks.get(screen)
    if (!found) {
      const page = path.join(root, screenPath(screen))
      const source = fs.existsSync(page) ? fs.readFileSync(page, 'utf8') : ''
      found = new Set(bodyElements(source).map((e) => attr(e, 'data-map-rev')))
      marks.set(screen, found)
    }
    return found
  }
  return comments.map((c) => {
    const handled =
      c.status !== 'resolved' &&
      c.status !== 'draft' &&
      marksOn(c.screen).has(c.id) &&
      versions.some((v) => v.number > c.version && v.requests.includes(c.id))
    return handled ? { ...c, handled } : c
  })
}

/** A component request counts as worked on once the component has a newer version. */
export function componentComments(system: string): Comment[] {
  const index = readIndex(system)
  return listComments(system).map((c) =>
    c.status !== 'resolved' && c.status !== 'draft' && (index[c.component!]?.version ?? 0) > c.version
      ? { ...c, handled: true }
      : c,
  )
}

export function updateComment(root: string, id: string, change: { comment?: string; status?: string }) {
  const comments = listComments(root)
  const comment = find(comments, id)
  if (change.status !== undefined) {
    if (!(STATUSES as readonly string[]).includes(change.status))
      throw new AppError('badStatus', { statuses: STATUSES.join(', ') })
    comment.status = change.status
    delete comment.told
  }
  const text = change.comment?.trim()
  const reworded = !!text && text !== comment.comment
  if (text) comment.comment = text
  // Reopening or rewording asks again: only work done from now on counts as handling it.
  // Rewording a draft does not submit it.
  if ((reworded && comment.status !== 'draft') || change.status === 'open') {
    delete comment.told
    comment.status = 'open'
    comment.version = comment.component ? (readIndex(root)[comment.component]?.version ?? 1) : latestVersion(root)
  }
  save(root, comments)
  return comment
}

export const deleteComment = (root: string, id: string) =>
  save(
    root,
    listComments(root).filter((c) => c.id !== id),
  )

const element = (at: Locator | { id: string; item?: string; key?: string; selector?: string }, text = '') =>
  [
    `data-map-id="${at.id}"`,
    at.item && `data-map-item="${at.item}"`,
    at.key && `data-map-key="${at.key}"`,
    at.selector && `selector "${at.selector}" (may be inaccurate)`,
  ]
    .filter(Boolean)
    .join(' ') + (text ? ` ("${text}")` : '')

/** One step of the usage guide, as a sentence. */
export function stepText(step: Interaction): string {
  const action = step.trigger === 'keypress' ? `press ${step.keyName ?? 'a key'} on` : step.trigger
  const at = element({ id: step.element, item: step.item, key: step.key, selector: step.selector }, step.elementText)
  const result =
    step.type === 'navigate'
      ? `opens ${screenPath(step.to)}`
      : step.type === 'open-modal'
        ? `opens the modal data-map-id="${step.target}"`
        : 'changes the screen'
  return `${step.id}: ${action} ${at}: ${result}${step.description ? `. ${step.description}` : ''}${step.notes ? ` (${step.notes})` : ''}`
}

function request(c: Comment, steps: Interaction[]): string {
  const step = c.step ? steps.find((s) => s.id === c.step) : undefined
  const about = c.whole
    ? 'About: the whole screen'
    : step
      ? `About: step ${stepText(step)}`
      : `Element: ${element({ id: c.elementId, item: c.item, key: c.key, selector: c.selector }, c.elementText)}, state: ${c.state}`
  const trail = c.frozen?.trail.length
    ? `\nSeen after clicking: ${c.frozen.trail.map((t) => element(t, t.text)).join(', then ')}`
    : ''
  const refs = (c.refs ?? []).map((r) => `\n[${r.label}] is data-map-id="${r.id}" in ${screenPath(r.screen)}`).join('')
  const match = c.reference ? `\nMatch the element: data-map-id="${c.reference}"` : ''
  return `Request ${c.id} (viewport ${c.viewport})\n${about}${trail}\nChange: ${c.comment}${refs}${match}`
}

const REMINDER = `Rules:
- Pass this whole message as "prompt" in every tool call.
- Change only what is listed.
- Interactions are real JavaScript in the feature or component. Pages must still work when double-clicked.
- Keep data-map-id and data-map-key. Give new interactive elements a data-map-key, and repeated items a data-map-item.
- Set data-map-rev="<request id>" on changed or new elements.
- When an interaction is added, changed or removed, update the map (add_interaction, update_interaction, delete_interaction).
- A new screen: create_screen, link to it, and add its steps. A change to a component: update_component.
- Use the words in terminology.yaml and the existing tokens and components. Ask before creating new ones.
- Fix the warnings that writing returns. The user says when a request is done; you cannot.`

/** A place in a request about a component. */
const placed = (r: CommentRef) =>
  `\n[${r.label}] is ${r.key ? `data-map-key="${r.key}"` : r.selector ? `selector "${r.selector}"` : 'the whole variant'} in ${r.screen}`

/** The text handed to an agent. The requests in it are marked as sent. */
/** `pasted`: a person will give the text to an agent, rather than the agent reading it itself. */
export function getPrompt(root: string | null, system: string, ids?: string[], pasted = true): string {
  const project = root ? listComments(root) : []
  const shared = listComments(system)
  const all = [...project, ...shared]
  const asked = ids?.length ? ids.map((id) => find(all, id)) : all.filter((c) => c.status === 'open')
  const chosen = asked.filter((c) => c.status !== 'draft')
  if (!chosen.length) throw new AppError('noOpenRequests')
  const version = root ? latestVersion(root) : 0
  const onScreens = chosen.filter((c) => !c.component)
  const steps = root && onScreens.length ? describeElements(root, readMap(root)).interactions : []

  const blocks = [...new Set(onScreens.map((c) => c.screen))].map((screen) => {
    const requests = onScreens.filter((c) => c.screen === screen).map((c) => request(c, steps))
    const guide = steps.filter((s) => s.from === screen).map((s) => `- ${stepText(s)}`)
    const flow = guide.length ? `\n\nSteps on this screen (from map.json):\n${guide.join('\n')}` : ''
    return `Screen: ${screenPath(screen)} (version ${version})\n\n${requests.join('\n\n')}${flow}`
  })
  for (const c of chosen.filter((c) => c.component)) {
    const at = [c.key && `data-map-key="${c.key}"`, c.selector && `selector "${c.selector}"`].filter(Boolean)
    blocks.push(
      `Component: components/${c.component}/ (version ${c.version})\n\nRequest ${c.id} (viewport ${c.viewport})\nVariant: ${c.variant}, state: ${c.state}${at.length ? `\nElement: ${at.join(' ')}` : ''}${c.elementText ? ` ("${c.elementText}")` : ''}\nChange: ${c.comment}${(c.refs ?? []).map(placed).join('')}`,
    )
  }

  // Sending something new starts a version. Copying sent requests again does not.
  const fresh = chosen.filter((c) => c.status === 'open')
  if (root && fresh.length) {
    const requests = fresh.map((c) => ({
      id: c.id,
      screen: c.component ? `components/${c.component}` : c.screen,
      text: c.comment,
    }))
    startRound(root, version, requests)
  }
  for (const [dir, list] of [
    [root, project],
    [system, shared],
  ] as const) {
    let changed = false
    for (const c of list) {
      if (!fresh.some((f) => f.id === c.id)) continue
      c.status = 'sent'
      changed = true
    }
    if (dir && changed) save(dir, list)
  }
  const heading = root ? `Project: ${path.basename(root)} (pass it as "project" to every tool)\n\n` : ''
  // Read through MCP, the text is not what the user typed, so it is not the prompt of the calls.
  const rules = pasted ? REMINDER : REMINDER.replace(/^- Pass this whole message.*\n/m, '')
  return `${heading}${blocks.join('\n\n')}\n\n${rules}`
}

export const renameCommentScreen = (root: string, from: string, to: string) =>
  save(
    root,
    listComments(root).map((c) => (c.screen === from ? { ...c, screen: to } : c)),
  )

export function deleteScreenComments(root: string, screen: string) {
  const comments = listComments(root)
  const kept = comments.filter((c) => c.screen !== screen)
  if (kept.length !== comments.length) save(root, kept)
}

/** Submitted comments no agent has taken yet. */
export const submitted = (root: string | null, system: string) =>
  [...(root ? listComments(root) : []), ...listComments(system)].filter((c) => c.status === 'open')

/** How many of them an agent has not heard of. It hears of each once. */
export function announce(root: string, system: string): number {
  let count = 0
  for (const dir of [root, system]) {
    const list = listComments(dir)
    const fresh = list.filter((c) => c.status === 'open' && !c.told)
    fresh.forEach((c) => (c.told = true))
    if (fresh.length) save(dir, list)
    count += fresh.length
  }
  return count
}
