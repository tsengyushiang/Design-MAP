import fs from 'node:fs'
import path from 'node:path'
import { STATES, STATUSES } from '../../shared/constants.ts'
import type { Comment, CommentRef, Frozen, Interaction, Locator } from '../../shared/types.ts'
import { AppError } from '../lib/errors.ts'
import { readJson, writeJson } from '../lib/files.ts'
import { attr, bodyElements, itemOf, signature, textOf } from '../lib/html.ts'
import { parsePage, readIndex, readPart } from './components.ts'
import { describeElements, readMap } from './map.ts'
import { screenNames, screenPath } from './screens.ts'
import { isSpecFile, pageOf, specFiles } from './spec.ts'
import { ownComponents } from './system.ts'
import { readTerminology } from './terminology.ts'
import { readTokens, readYaml } from './tokens.ts'

/**
 * Comments on screens and on the project's own components are kept by the project, those on the
 * components of the design system by the design system. The first letter of the ID tells which.
 */
const file = (root: string) => path.join(root, '.map', 'comments.json')
export const listComments = (root: string) =>
  // Earlier releases had more stages: under review before, and sent after.
  readJson<Comment[]>(file(root), []).map((c) =>
    c.status === 'sent' ? { ...c, status: 'resolved' } : c.status === 'draft' ? { ...c, status: 'open' } : c,
  )
const save = (root: string, comments: Comment[]) => writeJson(file(root), comments)

export const isComponentComment = (id: string) => id.startsWith('c')

/** The values of the design tokens a component's style uses. */
function tokensUsed(root: string, component: string): string {
  const used = new Set([...readPart(root, component, 'css').matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]))
  return JSON.stringify(readTokens(root).flatMap((t) => (used.has(t.name) ? [[t.name, t.value]] : [])))
}

/** What is commented on beside the components: the whole of the tokens or of the terminology. */
const SHEETS = {
  // Asked for before the project has a component of its own to comment on.
  '~own': {
    read: (root: string) => JSON.stringify(ownComponents(root)),
    what: 'Components of this project: make what is asked for with create_component',
  },
  '~tokens': { read: readYaml, what: 'Design tokens of the design system (add_token, update_token, save_tokens)' },
  '~terminology': { read: readTerminology, what: 'Terminology of the design system (save_terminology)' },
}
const sheetOf = (component: string) =>
  Object.hasOwn(SHEETS, component) ? SHEETS[component as keyof typeof SHEETS] : undefined

/** What a request about a component is measured against, to see that it was carried out. */
const baselineOf = (root: string, component: string) => sheetOf(component)?.read(root) ?? tokensUsed(root, component)

function find(comments: Comment[], id: string): Comment {
  const found = comments.find((c) => c.id === id)
  if (!found) throw new AppError('requestNotFound', { id })
  return found
}

const nextId = (comments: Comment[], prefix: string) =>
  `${prefix}${Math.max(0, ...comments.map((c) => Number(c.id.slice(1)))) + 1}`

/** How the elements carrying a request's ID look, or an empty string when none does. */
function markOf(root: string, screen: string, id: string): string {
  const page = path.join(root, pageOf(screen))
  if (!fs.existsSync(page)) return ''
  return bodyElements(fs.readFileSync(page, 'utf8'))
    .filter((el) => attr(el, 'data-map-rev') === id)
    .map(signature)
    .join('\n')
}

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
  view?: string
}

export function addComment(root: string, input: NewComment): Comment {
  let { screen = '', elementId, item, key, selector } = input
  if (input.step) {
    const step = readMap(root).interactions.find((i) => i.id === input.step)
    if (!step) throw new AppError('interactionNotFound', {}, 404)
    screen = step.from
    ;({ element: elementId, item, key, selector } = step)
  }
  const known = isSpecFile(screen) ? specFiles(root).map((s) => s.file) : screenNames(root)
  if (!known.includes(screen)) throw new AppError('screenNotFound')
  const elements = bodyElements(fs.readFileSync(path.join(root, pageOf(screen)), 'utf8'))
  // The first element of the body is the body itself.
  const element = elementId ? elements.find((e) => attr(e, 'data-map-id') === elementId) : elements[0]
  const anchor = element && attr(element, 'data-map-id')
  // A step may point at something that is gone. The comment about the step still stands.
  if (!anchor && !input.step) throw new AppError('elementNotOnScreen')
  const inside = !!(key || selector || (item && (!element || itemOf(element) !== item)))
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
    ...(input.view && { view: input.view }),
    state: checkState(input.state),
    ...(input.frozen && { frozen: input.frozen }),
    // A mark left by an earlier request of the same ID must not count.
    baseline: markOf(root, input.screen ?? '', nextId(comments, 'r')),
    viewport: input.viewport || '1440x900',
    comment: input.comment.trim(),
    status: 'open',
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
export function addComponentComment(system: string, input: NewComponentComment, prefix = 'c'): Comment {
  const sheet = sheetOf(input.component)
  const source = sheet ? '' : readPart(system, input.component, 'html')
  if (!sheet && !source) throw new AppError('componentNotFound', {}, 404)
  const parsed = parsePage(source, input.component)
  if (!input.comment?.trim()) throw new AppError('emptyComment')
  const comments = listComments(system)
  const comment: Comment = {
    id: nextId(comments, prefix),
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
    baseline: baselineOf(system, input.component),
    viewport: input.viewport || '1440x900',
    comment: input.comment.trim(),
    status: 'open',
    ...(input.frozen && { frozen: input.frozen }),
    ...(input.refs?.length && { refs: input.refs }),
  }
  save(system, [...comments, comment])
  return comment
}

/**
 * Adds the comments of another design system, as a project file carries them. One that is here
 * already stays as it is here. What was carried out stays so; what still waits is measured against
 * this system as it is now.
 */
export function restoreComponentComments(system: string, saved: Comment[]) {
  const comments = listComments(system)
  const same = (a: Comment, b: Comment) => a.time === b.time && a.component === b.component && a.comment === b.comment
  const added = saved.filter((c) => c.component && !comments.some((own) => same(own, c)))
  if (!added.length) return
  const index = readIndex(system)
  for (const { implemented, ...comment } of added) {
    const id = comments.some((c) => c.id === comment.id) ? nextId(comments, 'c') : comment.id
    const measured = implemented
      ? // Nothing equals it, so it goes on showing as carried out.
        { baseline: '' }
      : { version: index[comment.component!]?.version, baseline: baselineOf(system, comment.component!) }
    comments.push({ ...comment, id, ...measured })
  }
  save(system, comments)
}

export function updateComment(root: string, id: string, change: { status?: string }) {
  const comments = listComments(root)
  const comment = find(comments, id)
  if (change.status !== undefined) {
    if (!(STATUSES as readonly string[]).includes(change.status))
      throw new AppError('badStatus', { statuses: STATUSES.join(', ') })
    comment.status = change.status
    delete comment.told
    if (change.status === 'resolved') comment.resolvedAt = new Date().toISOString()
    else delete comment.resolvedAt
  }
  // Sending it again asks again: only work done from now on counts as carrying it out.
  if (change.status === 'open') {
    delete comment.told
    comment.status = 'open'
    delete comment.resolvedAt
    if (comment.component) {
      comment.version = readIndex(root)[comment.component]?.version ?? 1
      comment.baseline = baselineOf(root, comment.component)
    } else comment.baseline = markOf(root, comment.screen, comment.id)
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
  const refs = (c.refs ?? []).map((r) => `\n[${r.label}] is data-map-id="${r.id}" in ${pageOf(r.screen)}`).join('')
  const match = c.reference ? `\nMatch the element: data-map-id="${c.reference}"` : ''
  const view = c.view ? `\nScreen state: "${c.view}" (see set_states, get_map)` : ''
  return `Request ${c.id} (viewport ${c.viewport})\n${about}${view}${trail}\nChange: ${c.comment}${refs}${match}`
}

const REMINDER = `Rules:
- This whole message is the "prompt": send it with your first tool call, then pass the "turn" that call returns.
- Change only what is listed.
- Interactions are real JavaScript in the feature or component. Pages must still work when double-clicked.
- Keep data-map-id and data-map-key. Give new interactive elements a data-map-key, and repeated items a data-map-item.
- Set data-map-rev="<request id>" on changed or new elements.
- When an interaction is added, changed or removed, update the map (add_interaction, update_interaction, delete_interaction).
- A new screen: create_screen, link to it, and add its steps. A change to a component: update_component.
- Update the pages of spec/ that describe what changed, in the same go.
- Use the words in terminology.yaml and the existing tokens and components. Ask before creating new ones.
- Fix the warnings that writing returns.
- When all of it is done, call report_done with one line of what was done, in the user's language.
- Do not try the result out yourself, in a browser or by running it: the user checks it in the app.`

/** A place in a request about a component. */
const placed = (r: CommentRef) =>
  `\n[${r.label}] is ${r.key ? `data-map-key="${r.key}"` : r.selector ? `selector "${r.selector}"` : 'the whole variant'} in ${r.screen}`

/** The text handed to an agent. The requests in it are marked as sent. */
/** `pasted`: a person will give the text to an agent, rather than the agent reading it itself. */
export function getPrompt(root: string | null, system: string, ids?: string[], pasted = true): string {
  const project = root ? listComments(root) : []
  const shared = listComments(system)
  const all = [...project, ...shared]
  const chosen = ids?.length ? ids.map((id) => find(all, id)) : all.filter((c) => c.status === 'open')
  if (!chosen.length) throw new AppError('noOpenRequests')
  const onScreens = chosen.filter((c) => !c.component)
  const steps = root && onScreens.length ? describeElements(root, readMap(root)).interactions : []

  const blocks = [...new Set(onScreens.map((c) => c.screen))].map((screen) => {
    const requests = onScreens.filter((c) => c.screen === screen).map((c) => request(c, steps))
    const guide = steps.filter((s) => s.from === screen).map((s) => `- ${stepText(s)}`)
    const flow = guide.length ? `\n\nSteps on this screen (from map.json):\n${guide.join('\n')}` : ''
    return `${isSpecFile(screen) ? 'Specification page' : 'Screen'}: ${pageOf(screen)}\n\n${requests.join('\n\n')}${flow}`
  })
  for (const c of chosen.filter((c) => c.component)) {
    const at = [c.key && `data-map-key="${c.key}"`, c.selector && `selector "${c.selector}"`].filter(Boolean)
    const sheet = sheetOf(c.component!)
    const where = isComponentComment(c.id)
      ? `components/${c.component}/ (of the design system)`
      : `project-components/${c.component}/ (of this project)`
    blocks.push(
      `${sheet ? sheet.what : `Component: ${where}`}\n\nRequest ${c.id} (viewport ${c.viewport})\nVariant: ${c.variant}, state: ${c.state}${at.length ? `\nElement: ${at.join(' ')}` : ''}${c.elementText ? ` ("${c.elementText}")` : ''}\nChange: ${c.comment}${(c.refs ?? []).map(placed).join('')}`,
    )
  }

  const fresh = chosen.filter((c) => c.status === 'open')
  for (const [dir, list] of [
    [root, project],
    [system, shared],
  ] as const) {
    let changed = false
    for (const c of list) {
      if (!fresh.some((f) => f.id === c.id)) continue
      // Taken now: sending it again asks once more.
      c.status = 'resolved'
      c.resolvedAt = new Date().toISOString()
      changed = true
    }
    if (dir && changed) save(dir, list)
  }
  const heading = root ? `Project: ${path.basename(root)} (pass it as "project" to every tool)\n\n` : ''
  // Read through MCP, the text is not what the user typed, so it is not the prompt of the calls.
  const rules = pasted ? REMINDER : REMINDER.replace(/^- This whole message is.*\n/m, '')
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

/** Comments no agent has taken yet. */
export const waiting = (root: string | null, system: string) =>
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

/**
 * Says which requests the project shows as carried out: an element on their screen carries the
 * request ID and is not as it was when asked.
 */
export function withImplemented(root: string, comments: Comment[]): Comment[] {
  return comments.map((c) => {
    const mark = markOf(root, c.screen, c.id)
    return mark && mark !== c.baseline ? { ...c, implemented: true } : c
  })
}

/**
 * A component request counts as carried out once the component has a newer version, or a design
 * token it uses has another value.
 */
export function componentComments(root: string): Comment[] {
  const index = readIndex(root)
  return listComments(root)
    .filter((c) => c.component)
    .map((c) =>
      (index[c.component!]?.version ?? 0) > (c.version ?? 0) ||
      (c.baseline !== undefined && baselineOf(root, c.component!) !== c.baseline)
        ? { ...c, implemented: true }
        : c,
    )
}
