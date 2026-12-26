import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { STEP_TYPES, TRIGGERS } from '../../shared/constants.ts'
import type { Interaction, Problem, ScreenState, SiteMap } from '../../shared/types.ts'
import { AppError } from '../lib/errors.ts'
import { listFiles, writeJson } from '../lib/files.ts'
import { allElements, attr, bodyElements, descendants, itemOf, named, textOf } from '../lib/html.ts'
import { screenNames, screenPath } from './screens.ts'

/**
 * map.json is the usage guide: ordered steps that say where to act and what comes of it.
 * The project's JavaScript does the work; the map only records it.
 */
const step = z.object({
  id: z.string().optional(),
  from: z.string(),
  element: z.string().default(''),
  item: z.string().optional(),
  key: z.string().optional(),
  selector: z.string().optional(),
  trigger: z.enum(TRIGGERS).default('click'),
  keyName: z.string().optional(),
  type: z.enum(STEP_TYPES).default('update'),
  to: z.string().optional(),
  target: z.string().optional(),
  description: z.string().default(''),
  notes: z.string().default(''),
  order: z.number().optional(),
})

export type StepInput = z.input<typeof step>

const refs = z.array(z.string().min(1)).optional()
const actions = z
  .array(z.union([z.string().min(1), z.object({ fill: z.string().min(1), value: z.string() })]))
  .optional()
export const screenState = z.object({
  name: z.string().trim().min(1).max(40),
  click: actions,
  show: refs,
  hide: refs,
  // Both go in the address of the preview, which has a limit.
  storage: z
    .record(z.string(), z.unknown())
    .refine((s) => JSON.stringify(s).length <= 4000, 'storage of a state is at most 4000 characters')
    .optional(),
  hash: z.string().max(200).optional(),
})

const storedMap = z.object({
  start: z.string().optional(),
  interactions: z.array(z.unknown()).default([]),
  states: z.unknown().optional(),
})

/** Reads a map as far as it can. What cannot be read is reported, not refused. */
export function parseMap(text: string): {
  start?: string
  steps: z.output<typeof step>[]
  states?: Record<string, ScreenState[]>
  problems: Problem[]
} {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { steps: [], problems: [{ code: 'mapNotJson', params: {} }] }
  }
  const parsed = storedMap.safeParse(data)
  if (!parsed.success) {
    return { steps: [], problems: [{ code: 'invalidMap', params: { detail: z.prettifyError(parsed.error) } }] }
  }
  const problems: Problem[] = []
  const steps = parsed.data.interactions.flatMap((entry, i) => {
    const one = step.safeParse(entry)
    if (one.success) return [one.data]
    problems.push({ code: 'invalidMap', params: { detail: `step ${i + 1}: ${z.prettifyError(one.error)}` } })
    return []
  })
  const states = z.record(z.string(), z.array(screenState)).optional().safeParse(parsed.data.states)
  if (!states.success) {
    problems.push({ code: 'invalidMap', params: { detail: `states: ${z.prettifyError(states.error)}` } })
  }
  return { start: parsed.data.start, steps, states: states.data, problems }
}

const nextId = (used: (string | undefined)[]) => `i${Math.max(0, ...used.map((id) => Number(id?.slice(1)) || 0)) + 1}`

/** Fills in what a stored step may leave out: its ID, order and the screen it stays on. */
function complete(steps: z.output<typeof step>[]): Interaction[] {
  const done: Interaction[] = []
  for (const [i, entry] of steps.entries()) {
    const id = entry.id ?? nextId([...done.map((s) => s.id), ...steps.map((s) => s.id)])
    const to = entry.type === 'navigate' ? (entry.to ?? entry.from) : entry.from
    done.push({ ...entry, id, to, order: entry.order ?? i + 1 })
  }
  return done.sort((a, b) => a.order - b.order)
}

/** What a screen says in <meta name="map:group">. */
function groupOf(source: string): string {
  const meta = allElements(source).find((el) => el.tagName === 'meta' && attr(el, 'name') === 'map:group')
  return ((meta && attr(meta, 'content')) || '')
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean)
    .join('/')
}

/** As a person meets them: the start, what its links lead to, and so on; then the rest. */
function inOrder<S extends { id: string }>(screens: S[], start: string, steps: Interaction[]): S[] {
  const byId = new Map(screens.map((s) => [s.id, s]))
  const reached = new Set(byId.has(start) ? [start] : [])
  // A set keeps its order, and what is added while it is walked is walked too.
  for (const from of reached) {
    for (const step of steps) {
      if (step.from === from && step.type === 'navigate' && byId.has(step.to)) reached.add(step.to)
    }
  }
  return [...[...reached].map((id) => byId.get(id)!), ...screens.filter((s) => !reached.has(s.id))]
}

function titleOf(source: string): string {
  const title = allElements(source).find((el) => el.tagName === 'title')
  return title ? textOf(title).trim() : ''
}

export function readMap(root: string): SiteMap {
  const file = path.join(root, 'map.json')
  const stored = fs.existsSync(file) ? parseMap(fs.readFileSync(file, 'utf8')) : parseMap('{}')
  const names = screenNames(root)
  const start = names.includes(stored.start ?? '') ? stored.start! : names.includes('home') ? 'home' : (names[0] ?? '')
  const interactions = complete(stored.steps)
  const screens = names.map((id) => {
    const source = fs.readFileSync(path.join(root, screenPath(id)), 'utf8')
    const group = groupOf(source)
    return { id, file: screenPath(id), title: titleOf(source) || id, ...(group && { group }) }
  })
  const states = Object.fromEntries(Object.entries(stored.states ?? {}).filter(([id]) => names.includes(id)))
  return {
    start,
    screens: inOrder(screens, start, interactions),
    interactions,
    ...(Object.keys(states).length && { states }),
  }
}

export function writeMap(root: string, { start, interactions, states }: Omit<SiteMap, 'screens'>) {
  // What is only worked out for people is not stored.
  const derived = ['elementTag', 'elementText', 'itemText', 'toTitle', 'broken']
  const stored = interactions.map((i) => Object.fromEntries(Object.entries(i).filter(([k]) => !derived.includes(k))))
  const kept = states && Object.keys(states).length ? { states } : {}
  writeJson(path.join(root, 'map.json'), { start, interactions: stored, ...kept })
}

/**
 * Declares the states of a screen. They take the place of those it had, or with merge join them: one
 * of the same name replaces, a new name goes last. `remove` drops by name, and on its own or beside
 * states keeps the rest, unless mode says replace.
 */
export function setStates(
  root: string,
  screen: string,
  states: ScreenState[] | undefined,
  { mode, remove = [] }: { mode?: 'replace' | 'merge'; remove?: string[] } = {},
) {
  if (!states && !remove.length) throw new AppError('invalidInput', { detail: 'give states or remove' })
  const given = states ?? []
  if (!screenNames(root).includes(screen)) throw new AppError('screenNotFound', {}, 404)
  if (new Set(given.map((s) => s.name)).size !== given.length) {
    throw new AppError('invalidInput', { detail: 'two states of one screen cannot share a name' })
  }
  const map = readMap(root)
  const earlier = map.states?.[screen] ?? []
  const merge = (mode ?? (remove.length ? 'merge' : 'replace')) === 'merge'
  const joined = merge
    ? [
        ...earlier.map((old) => given.find((s) => s.name === old.name) ?? old),
        ...given.filter((s) => !earlier.some((old) => old.name === s.name)),
      ]
    : given
  const next = joined.filter((s) => !remove.includes(s.name))
  const all = { ...map.states, [screen]: next }
  if (!next.length) delete all[screen]
  writeMap(root, { ...map, states: all })
  const elements = elementsOf(root, screen)
  const made = scriptKeys(root, screen)
  const unknown = remove.filter((name) => !joined.some((s) => s.name === name))
  const missing = given.flatMap(({ name, click = [], show = [], hide = [] }) =>
    [...click.map((c) => (typeof c === 'string' ? c : c.fill)), ...show, ...hide]
      .filter((ref) => !named(elements, ref).length && !made.has(ref.replace(/\[.*$/, '')))
      .map((ref) => `State "${name}": nothing on the screen or in its scripts is "${ref}"`),
  )
  const removed = earlier.map((s) => s.name).filter((name) => !next.some((s) => s.name === name))
  const warnings = [...unknown.map((name) => `No state "${name}" to remove`), ...missing]
  return { screen, states: next.map((s) => s.name), ...(removed.length && { removed }), warnings }
}

export function setStart(root: string, name: string) {
  if (!screenNames(root).includes(name)) throw new AppError('screenNotFound', {}, 404)
  writeMap(root, { ...readMap(root), start: name })
}

function elementsOf(root: string, screen: string) {
  const file = path.join(root, screenPath(screen))
  return fs.existsSync(file) ? bodyElements(fs.readFileSync(file, 'utf8')) : []
}

/** The keys that JavaScript of a screen and of components puts on the elements it makes. */
function scriptKeys(root: string, screen: string): Set<string> {
  const files = [...listFiles(root, `features/${screen}`), ...listFiles(root, 'components')]
  return new Set(
    files
      .filter((f) => f.endsWith('.js'))
      .flatMap((f) =>
        [...fs.readFileSync(path.join(root, f), 'utf8').matchAll(/data-map-key=\\?["']([^"'\\$]+)/g)].map((m) => m[1]),
      ),
  )
}

/** An element given by data-map-id or by key, as its data-map-id. Null when neither is there. */
function findElement(elements: ReturnType<typeof bodyElements>, ref: string): string | null {
  const found =
    elements.find((e) => attr(e, 'data-map-id') === ref) ?? elements.find((e) => attr(e, 'data-map-key') === ref)
  return (found && attr(found, 'data-map-id')) || null
}

/**
 * Agents name elements by key, as they do not know the IDs. Turns keys into IDs. For an element
 * that JavaScript makes, the ID is that of its static parent, and the key stays.
 */
export function locate(root: string, entry: Interaction): Interaction {
  const elements = elementsOf(root, entry.from)
  const next = { ...entry }
  let direct = findElement(elements, entry.element)
  const body = elements[0] ? (attr(elements[0], 'data-map-id') ?? '') : ''
  // A repeated element is named by its key and the data-map-item it is in: its ID may be unknown.
  const named = elements.find((e) => attr(e, 'data-map-id') === direct)
  const wanted = entry.key ?? (named ? attr(named, 'data-map-key') : entry.element)
  const alike = wanted ? elements.filter((e) => attr(e, 'data-map-key') === wanted) : []
  const match = entry.item ? alike.find((e) => itemOf(e) === entry.item) : undefined
  if (match) {
    next.element = attr(match, 'data-map-id')!
    delete next.key
    if (entry.target) next.target = findElement(elements, entry.target) ?? entry.target
    return next
  }
  // There are such elements, but none in that item, and no script makes one: left as given, so
  // that it is reported rather than pointed at another item's.
  if (entry.item && alike.some((e) => itemOf(e)) && !scriptKeys(root, entry.from).has(wanted!)) {
    if (!named) direct = null
  }
  const key = entry.key ?? (direct ? undefined : entry.element)
  if (entry.key || (!direct && key && scriptKeys(root, entry.from).has(key))) {
    next.key = key
    const anchor = findElement(elements, entry.element)
    if (anchor) next.element = anchor
    else if (body && (!entry.element || entry.element === key)) next.element = body
    // A static element found by its key needs no locator of its own.
    const fixed = entry.item ? undefined : elements.find((e) => attr(e, 'data-map-key') === key)
    if (fixed && (!anchor || anchor === attr(fixed, 'data-map-id'))) {
      next.element = attr(fixed, 'data-map-id')!
      delete next.key
    }
  } else if (direct) {
    next.element = direct
  }
  // A static element inside a repeated item: the step says which.
  const found = next.key ? undefined : elements.find((e) => attr(e, 'data-map-id') === next.element)
  if (found && !entry.item && itemOf(found)) next.item = itemOf(found)
  if (entry.target) next.target = findElement(elements, entry.target) ?? entry.target
  return next
}

/** Each screen and its scripts are read once, however many steps are on it. */
function once<T>(read: (screen: string) => T) {
  const found = new Map<string, T>()
  return (screen: string) => {
    let value = found.get(screen)
    if (value === undefined) found.set(screen, (value = read(screen)))
    return value
  }
}

/** What is wrong with each step. A step without problems is left out. */
export function stepProblems(root: string, map = readMap(root)): Map<string, Problem[]> {
  const screens = new Set(map.screens.map((s) => s.id))
  const found = new Map<string, Problem[]>()
  const elementsOn = once((screen) => elementsOf(root, screen))
  const keysOn = once((screen) => scriptKeys(root, screen))
  for (const i of map.interactions) {
    const problems: Problem[] = []
    const report = (code: Problem['code'], screen: string, element = '') =>
      problems.push({ code, params: { step: i.id, screen, element } })
    if (!screens.has(i.from)) report('stepScreen', i.from)
    else {
      const elements = elementsOn(i.from)
      const ids = new Set(elements.map((e) => attr(e, 'data-map-id')))
      const name = `${i.key ?? i.element}${i.item ? ` (data-map-item="${i.item}")` : ''}`
      const at = elements.find((e) => attr(e, 'data-map-id') === i.element)
      const elsewhere = !!i.item && !i.key && !!at && !!itemOf(at) && itemOf(at) !== i.item
      if (!at || elsewhere) report('stepElement', i.from, name)
      else if (i.key && !keysOn(i.from).has(i.key) && !elements.some((e) => attr(e, 'data-map-key') === i.key))
        report('stepElement', i.from, name)
      if (i.target && !ids.has(i.target)) report('stepTarget', i.from, i.target)
      if (!screens.has(i.to)) report('stepScreen', i.to)
    }
    if (problems.length) found.set(i.id, problems)
  }
  return found
}

/** What tells a repeated item from the others: its heading, or else its first words. */
function itemText(elements: ReturnType<typeof bodyElements>, item: string): string {
  const row = elements.find((e) => attr(e, 'data-map-item') === item)
  if (!row) return ''
  const inside = descendants(row)
  const heading = inside.find((e) => /^h[1-6]$/.test(e.tagName))
  const first = heading ? textOf(heading) : inside.map((e) => textOf(e, false)).find(Boolean)
  return (first ?? '').slice(0, 30)
}

/** Adds the tag and text of each step's element, and marks broken steps. */
export function describeElements(root: string, map: SiteMap): SiteMap {
  const problems = stepProblems(root, map)
  const elementsOn = once((screen) => elementsOf(root, screen))
  const interactions = map.interactions.map((i) => {
    const elements = elementsOn(i.from)
    const element = i.key
      ? elements.find((e) => attr(e, 'data-map-key') === i.key && (!i.item || itemOf(e) === i.item))
      : elements.find((e) => attr(e, 'data-map-id') === i.element)
    return {
      ...i,
      elementTag: element?.tagName ?? '',
      // What the element is called, as an icon or a count says nothing. A field has no text of its own,
      // and that of a list of choices is all of them.
      elementText: !element
        ? ''
        : (
            attr(element, 'aria-label') || (/^(select|input|textarea)$/.test(element.tagName) ? '' : textOf(element))
          ).slice(0, 60),
      ...(i.item && { itemText: itemText(elements, i.item) }),
      ...(i.type === 'navigate' && { toTitle: map.screens.find((s) => s.id === i.to)?.title ?? i.to }),
      broken: problems.has(i.id),
    }
  })
  return { ...map, interactions }
}

/** Adds or changes a step. A problem with it is returned, not refused. */
export function saveInteraction(root: string, input: Partial<StepInput>) {
  const map = readMap(root)
  const old = map.interactions.find((i) => i.id === input.id)
  if (input.id && !old) throw new AppError('interactionNotFound', {}, 404)
  const given = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined))
  // A new element replaces the whole locator of the old one.
  const previous =
    old && given.element !== undefined ? { ...old, item: undefined, key: undefined, selector: undefined } : old
  const parsed = step.safeParse({ ...previous, ...given })
  if (!parsed.success) throw new AppError('invalidInput', { detail: z.prettifyError(parsed.error) })
  const data = parsed.data
  if (!screenNames(root).includes(data.from)) throw new AppError('screenNotFound', {}, 404)
  const order = data.order ?? Math.max(0, ...map.interactions.map((i) => i.order)) + 1
  const to = data.type === 'navigate' ? (data.to ?? data.from) : data.from
  const next = locate(root, { ...data, id: old?.id ?? nextId(map.interactions.map((i) => i.id)), to, order })
  if (next.type !== 'open-modal') delete next.target
  const interactions = old ? map.interactions.map((i) => (i.id === old.id ? next : i)) : [...map.interactions, next]
  writeMap(root, { ...map, interactions })
  return { interaction: next, problems: stepProblems(root).get(next.id) ?? [] }
}

export function deleteInteraction(root: string, id: string) {
  const map = readMap(root)
  writeMap(root, { ...map, interactions: map.interactions.filter((i) => i.id !== id) })
}
